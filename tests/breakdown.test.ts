import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { buildSection, type Section } from "@/server/analytics";
import { names, PICKUP, readFilter } from "@/server/breakdown";
import { changeBonus } from "@/server/bonus";
import { approveExchange, completeExchange, requestExchange } from "@/server/exchanges";
import { savePromo } from "@/server/promo";
import { lastDays } from "@/server/reports";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); await receive(f.storeA, f.v1, 20, 80_000); await receive(f.storeB, f.v2, 20, 50_000); });
const week = lastDays(7);
const rowsOf = (s: Section, title: string) => s.tables.find((x) => x.title === title)!.rows;
const kpi = (s: Section, name: string) => s.kpis.find((k) => k.name === name)!.value;

describe("qayerda nima sotildi", () => {
  beforeEach(async () => {
    const [size] = await db.insert(t.attributes).values({ slug: "razmer", name: "Razmer" }).returning();
    const [s, m] = await db.insert(t.attributeValues).values([{ attributeId: size!.id, value: "S" }, { attributeId: size!.id, value: "M" }]).returning();
    await db.insert(t.variantValues).values([{ variantId: f.v1, attributeId: size!.id, valueId: s!.id }, { variantId: f.v2, attributeId: size!.id, valueId: m!.id }]);
    const [away] = await db.insert(t.deliveryZones).values({ name: "Viloyatlar", price: 25_000 }).returning();
    await deliver(f, (await order(f, { items: [{ variantId: f.v1, qty: 3 }], expectedTotal: 385_000 })).id);
    await deliver(f, (await order(f, { items: [{ variantId: f.v2, qty: 1 }], zoneId: away!.id, region: "Samarqand viloyati", district: "Urgut tumani", phone: "90 123 45 68" })).id);
  });

  it("har kesimda yig'indi umumiy savdoga teng, tartib ham, foyda ham to'g'ri", async () => {
    const s = await buildSection("qayerda", week);
    expect([kpi(s, "Sotilgan tovar"), kpi(s, "Savdo"), kpi(s, "Foyda"), kpi(s, "Topshirilgan buyurtma")]).toEqual([4, 480_000, 190_000, 2]);
    expect(rowsOf(s, "Eng ko'p ketayotgan tovarlar")).toEqual([["Ko'ylak", 4, 480_000, 190_000, expect.closeTo(39.58, 1), 2]]);
    expect(rowsOf(s, "Qaysi razmer ko'p ketyapti").map((r) => r.slice(0, 4))).toEqual([["S", 3, 360_000, 120_000], ["M", 1, 120_000, 70_000]]);
    expect(rowsOf(s, "Qayerga sotildi").map((r) => r.slice(0, 3))).toEqual([["Toshkent shahri", 3, 360_000], ["Samarqand viloyati", 1, 120_000]]);
    expect(rowsOf(s, "Qaysi tumanga, qaysi do'kondan").map((r) => r.slice(0, 4))).toEqual([["Toshkent shahri", "Yunusobod tumani", "A", 3], ["Samarqand viloyati", "Urgut tumani", "B", 1]]);
    expect(rowsOf(s, "Kim sotdi").map((r) => r.slice(0, 2))).toEqual([["Egasi", 4]]);
    expect(rowsOf(s, "Qaysi yo'l bilan sotildi").map((r) => r.slice(0, 2))).toEqual([["Saytdan", 4]]);
    expect(rowsOf(s, "Har do'konda ko'p ketgani").map((r) => r.slice(0, 3))).toEqual([["A", "Ko'ylak", 3], ["B", "Ko'ylak", 1]]);
  });

  it("filtrlar qo'shilib ishlaydi, noto'g'ri qiymat e'tiborsiz qoladi", async () => {
    const list = await names();
    const only = await buildSection("qayerda", week, readFilter({ joy: "Samarqand viloyati", dokon: String(f.storeB), xodim: String(f.owner.id), kanal: "site", tartib: "savdo" }, list));
    expect(kpi(only, "Savdo")).toBe(120_000);
    expect(kpi(await buildSection("qayerda", week, readFilter({ joy: PICKUP }, list)), "Savdo")).toBe(0);
    expect(readFilter({ joy: "Marsda", dokon: "99", xodim: "x", kanal: "ad:7", tartib: "boshqa" }, list)).toEqual({ tartib: "soni" });
  });

  it("qaytarilgan tovar o'z joyidan ayiriladi", async () => {
    const [row] = await db.select().from(t.orderItems).where(eq(t.orderItems.variantId, f.v1));
    const [o] = await db.select().from(t.orders).where(eq(t.orders.id, row!.orderId));
    const id = await requestExchange({ actor: f.owner, orderId: o!.id }, { orderItemId: row!.id, qty: 1, newVariantId: null, reason: "Nuqsoni bor", storeId: f.storeA, byCourier: false });
    await approveExchange(f.owner, id);
    await completeExchange(f.owner, id, { restock: true, paidWith: "cash" });
    const s = await buildSection("qayerda", week);
    expect(rowsOf(s, "Qayerga sotildi")[0]!.slice(0, 3)).toEqual(["Toshkent shahri", 2, 240_000]);
    expect(kpi(s, "Topshirilgan buyurtma")).toBe(2);
  });
});

it("bonus va promo bo'limi: chegirma, bonus, foyda va kim nima qilgani", async () => {
  await savePromo(f.owner, null, { code: "yangi10", kind: "percent", value: 10, maxDiscount: null, minTotal: 0, startsOn: null, endsOn: null, totalLimit: null, perCustomer: 1, firstOnly: false, withSale: true, isActive: true, note: "" });
  await deliver(f, (await order(f, { promoCode: "YANGI10", expectedTotal: 133_000 })).id);
  await deliver(f, (await order(f)).id);
  const s = await buildSection("bonus", week);
  expect(kpi(s, "Promo-kod chegirmasi")).toBe(12_000);
  // 108 000 dan 3 200, 120 000 dan 3 600
  expect(kpi(s, "Mijozlardagi bonus")).toBe(6_800);
  expect(rowsOf(s, "Promo-kodlar natijasi")).toEqual([["YANGI10", 1, 1, 1, 12_000, 108_000, 28_000]]);
  expect(rowsOf(s, "Savdo va foydaga ta'siri")).toEqual([
    ["Chegirmasiz, bonussiz", 1, 120_000, 120_000, 0, 40_000, expect.closeTo(33.3, 1), 40_000],
    ["Promo-kod bilan", 1, 108_000, 108_000, 12_000, 28_000, expect.closeTo(25.9, 1), 40_000],
  ]);
  const [customer] = await db.select().from(t.customers);
  await changeBonus(f.owner, customer!.id, 5_000, "Sovg'a");
  const people = await buildSection("xodimlar", week);
  expect(rowsOf(people, "Kim nima qildi")).toEqual(expect.arrayContaining([
    ["Egasi", "Buyurtma", "Buyurtmani tasdiqladi", 2], ["Kuryer", "Buyurtma", "Buyurtmani topshirdi", 2], ["Egasi", "Mijoz", "Mijoz bonusini o'zgartirdi", 1], ["Egasi", "Promo-kod", "Promo-kodni saqladi", 1],
  ]));
});
