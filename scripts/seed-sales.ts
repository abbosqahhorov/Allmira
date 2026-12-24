/**
 * Namunaning uchinchi qismi: oxirgi 8 kunlik savdo. Boshqaruvdagi hisobot va ro'yxatlar bo'sh turmasin.
 * Buyurtmalar saytdagi oddiy yo'l bilan ochiladi (qoldiq va tannarx to'g'ri chiqadi), keyin sanasi orqaga suriladi.
 * Bir marta ishlaydi: namuna mijozlarning raqami +998 90 000 00 bilan boshlanadi.
 */
import "./env";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, like } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { addDays, tashkentDay } from "../src/lib/format";
import { REGIONS } from "../src/lib/regions";
import { acceptCash, listCourierCash } from "../src/server/cash";
import { assignCourier, changeStatus, deliveryPrice, placeOrder, quoteCart } from "../src/server/orders";

if (process.argv.includes("--sinov") && process.env.NAMUNA !== "1") process.exit(0);

const PHONE = "+9989000000";
const PEOPLE = ["Dilfuza", "Sevara", "Nodira", "Kamola", "Umida", "Madina", "Zarina", "Gulnora", "Shahnoza", "Feruza", "Aziza", "Laylo"];
/** Hudud bitta tumanga bog'lanmagan bo'lsa, namuna buyurtmalar shu joylarga tarqaladi */
const AWAY = ["Toshkent shahri", "Samarqand viloyati", "Toshkent shahri", "Farg'ona viloyati"];
/** Necha kun oldin, tovarlar, oxirgi holat. "do'kon": o'zi olib ketgan */
type Plan = [daysAgo: number, slugs: string[], end: "delivered" | "failed" | "in_transit" | "picked" | "confirmed" | "new", pickup?: boolean];
const PLAN: Plan[] = [
  [7, ["jun-palto"], "delivered"], [7, ["keng-jinsi-shim"], "delivered", true],
  [6, ["atlas-koylak"], "delivered"], [6, ["issiq-kurtka"], "delivered"], [6, ["baxmal-koylak"], "delivered", true],
  [5, ["ikki-qismli-kostyum"], "delivered"], [5, ["toqilgan-sviter"], "delivered"],
  [4, ["jun-palto", "keng-jinsi-shim"], "delivered"], [4, ["issiq-kombinezon"], "delivered"], [4, ["issiq-kurtka"], "delivered"], [4, ["atlas-koylak"], "delivered", true],
  [3, ["issiq-kurtka", "baxmal-koylak"], "delivered"], [3, ["ikki-qismli-kostyum"], "delivered"], [3, ["keng-jinsi-shim"], "delivered"],
  [2, ["baxmal-koylak"], "delivered"], [2, ["issiq-kombinezon"], "delivered"],
  [1, ["jun-palto"], "delivered"], [1, ["atlas-koylak"], "delivered"], [1, ["keng-jinsi-shim"], "failed"],
  [0, ["issiq-kurtka"], "delivered"], [0, ["ikki-qismli-kostyum"], "delivered", true],
  [0, ["baxmal-koylak"], "in_transit"], [0, ["issiq-kombinezon"], "picked"], [0, ["jun-palto"], "confirmed"], [0, ["keng-jinsi-shim"], "new"], [0, ["atlas-koylak"], "new"],
];
const PATH = ["confirmed", "picked", "in_transit", "delivered"] as const;

async function main() {
  const [done] = await db.select({ id: t.orders.id }).from(t.orders).where(like(t.orders.customerPhone, `${PHONE}%`)).limit(1);
  const people = await db.select().from(t.staff).where(eq(t.staff.isActive, true)).orderBy(asc(t.staff.id));
  const owner = people.find((p) => p.role === "owner"), courier = people.find((p) => p.role === "courier" && p.fullName.startsWith("Namuna"));
  const [zone] = await db.select().from(t.deliveryZones).where(eq(t.deliveryZones.isActive, true)).orderBy(asc(t.deliveryZones.sort)).limit(1);
  const place = (n: number) => {
    const region = zone!.region || AWAY[n % AWAY.length]!, districts = REGIONS[region]!;
    return { region, district: zone!.district || districts[n % districts.length]! };
  };
  if (done || !owner || !courier || !zone) return;

  const slugs = [...new Set(PLAN.flatMap(([, list]) => list))];
  const variants = await db
    .select({ id: t.productVariants.id, slug: t.products.slug })
    .from(t.productVariants)
    .innerJoin(t.products, eq(t.products.id, t.productVariants.productId))
    .where(and(inArray(t.products.slug, slugs), eq(t.productVariants.isActive, true)));
  const stores = await db.select({ id: t.stores.id }).from(t.stores).where(eq(t.stores.isActive, true)).orderBy(asc(t.stores.sort));

  const [ad] = await db.insert(t.adLinks).values({ name: "Namuna: qishki to'plam posti", channel: "Instagram", code: "namuna-qish", spend: 600_000 }).onConflictDoNothing().returning();
  let day = PLAN[0]![0];
  for (const [n, [daysAgo, list, end, pickup]] of PLAN.entries()) {
    // Kun almashganda kuryer pulni topshiradi. Bugungisi qo'lida qoladi
    if (daysAgo !== day) { await handOver(day); day = daysAgo; }
    const items: { variantId: number; qty: number }[] = [];
    let storeId: number | null = null;
    // Namuna savdo oxirgi donani olib qo'ymasin: kamida 3 ta bor variant tanlanadi
    for (const slug of list) {
      const lines = await quoteCart(variants.filter((v) => v.slug === slug).map((v) => ({ variantId: v.id, qty: 1 })));
      const has = (l: { availableByStore: Record<number, number> }, id: number) => (l.availableByStore[id] ?? 0) >= 3;
      // Bitta buyurtma bitta do'kondan yig'iladi. Do'konlar navbat bilan
      const order: number[] = storeId ? [storeId] : stores.map((_, i) => stores[(n + i) % stores.length]!.id);
      const place = order.find((id) => lines.some((l) => has(l, id)));
      const line = place && lines.find((l) => has(l, place));
      if (!line) continue;
      storeId = place;
      items.push({ variantId: line.variantId, qty: 1 });
    }
    if (!items.length) continue;
    const total = (await quoteCart(items)).reduce((sum, l) => sum + l.lineTotal, 0);
    const phone = `${PHONE}${String(1 + (n % PEOPLE.length)).padStart(2, "0")}`;
    const { id } = await placeOrder({
      checkoutKey: randomUUID(), items: pickup ? items.slice(0, 1) : items, name: PEOPLE[n % PEOPLE.length]!, phone, comment: "Namuna buyurtma",
      deliveryType: pickup ? "pickup" : "delivery", zoneId: pickup ? null : zone.id, address: pickup ? "" : "Namuna ko'chasi, 1-uy", landmark: "", ...(pickup ? {} : place(n)),
      deliveryDate: pickup ? null : addDays(tashkentDay(), zone.daysMin), storeId: pickup ? storeId : null,
      paymentMethod: n % 3 === 2 ? "card" : "cash", giftWrap: false, expectedTotal: total + (pickup ? 0 : deliveryPrice(zone, total)),
    }, { ip: "namuna", staffId: owner.id, source: n % 4 === 1 ? "phone" : "site", adCode: ad && n % 5 === 0 ? ad.code : null });

    if (end !== "new") {
      const last = end === "failed" ? "in_transit" : end;
      for (const to of pickup ? (["confirmed", "picked", "ready", "delivered"] as const) : PATH.slice(0, PATH.indexOf(last) + 1)) {
        if (to === "picked" && !pickup) await assignCourier(owner, id, courier.id);
        const [row] = to === "delivered" && pickup ? await db.select({ code: t.orders.pickupCode }).from(t.orders).where(eq(t.orders.id, id)) : [];
        await changeStatus(to === "delivered" && !pickup ? courier : owner, id, to, { pickupCode: row?.code ?? undefined });
      }
      if (end === "failed") await changeStatus(courier, id, "failed", { note: "Mijoz telefonni ko'tarmadi" });
    }
    await shift(id, daysAgo, n);
  }
  console.log("Namuna savdo tayyor");

  /** Qadamlar orasi 20–60 daqiqa. Bugungi buyurtmalar hozirgi vaqtdan oldin tugaydi */
  async function shift(orderId: number, daysAgo: number, n: number) {
    const events = await db.select({ id: t.orderEvents.id }).from(t.orderEvents).where(eq(t.orderEvents.orderId, orderId)).orderBy(asc(t.orderEvents.id));
    const step = (20 + (n * 13) % 40) * 60_000;
    const last = daysAgo ? new Date(`${addDays(tashkentDay(), -daysAgo)}T${14 + (n % 6)}:20:00+05:00`).getTime() : Date.now() - (3 + (n % 5) * 4) * 60_000;
    const times = events.map((_, i) => new Date(last - (events.length - 1 - i) * step));
    for (const [i, e] of events.entries()) await db.update(t.orderEvents).set({ createdAt: times[i]! }).where(eq(t.orderEvents.id, e.id));
    await db.update(t.orders).set({
      createdAt: times[0]!, statusAt: times.at(-1)!, ...(daysAgo && { deliveryDate: addDays(tashkentDay(), -daysAgo) }),
    }).where(eq(t.orders.id, orderId));
    await db.update(t.payments).set({ paidAt: times.at(-1)! }).where(and(eq(t.payments.orderId, orderId), eq(t.payments.status, "paid")));
  }

  async function handOver(daysAgo: number) {
    const owes = (await listCourierCash()).find((c) => c.id === courier!.id)?.owes ?? 0;
    if (owes <= 0) return;
    await acceptCash(owner!, { courierId: courier!.id, storeId: stores[0]!.id, amount: owes, note: "" });
    const [last] = await db.select({ id: t.cashHandovers.id }).from(t.cashHandovers).orderBy(asc(t.cashHandovers.id)).then((r) => r.slice(-1));
    await db.update(t.cashHandovers).set({ createdAt: new Date(`${addDays(tashkentDay(), -daysAgo)}T20:40:00+05:00`) }).where(eq(t.cashHandovers.id, last!.id));
  }
}
await main();
process.exit(0);
