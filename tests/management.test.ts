import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { addDays, tashkentDay } from "@/lib/format";
import { acceptCash, courierOwes } from "@/server/cash";
import { createCategory, listDiscounts, removeDiscount, reprice, saveZone } from "@/server/marketing";
import { assignCourier, changeStatus, quoteCart } from "@/server/orders";
import { createStaff, resetPassword, setStaffActive, updateStaff } from "@/server/people";
import { buildSection } from "@/server/analytics";
import { lastDays, salesByDay, sumSales } from "@/server/reports";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); await receive(f.storeA, f.v1, 10, 80_000); });

describe("kuryerdagi pul", () => {
  it("mijozdan olingan naqd pul kuryer qarzi bo'ladi, kam topshirsa farqi qoladi", async () => {
    await deliver(f, (await order(f)).id);
    expect(await courierOwes(f.courier.id)).toBe(145_000);
    const give = (amount: number, note = "") => acceptCash(f.sellerA, { courierId: f.courier.id, storeId: f.storeA, amount, note });
    await expect(give(200_000)).rejects.toThrow("faqat");
    await expect(give(100_000)).rejects.toThrow("Sababini");
    expect(await give(100_000, "Qaytim yetmadi")).toBe(45_000);
    expect(await give(45_000)).toBe(0);
    await expect(give(1)).rejects.toThrow("yo'q");
  });

  it("bir vaqtda ikki kishi qabul qilsa, pul bir marta yoziladi", async () => {
    await deliver(f, (await order(f)).id);
    const both = await Promise.allSettled([1, 2].map(() => acceptCash(f.owner, { courierId: f.courier.id, storeId: f.storeA, amount: 145_000, note: "" })));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await courierOwes(f.courier.id)).toBe(0);
  });

  it("operator topshirildi deb belgilasa ham, pul kuryerda. Karta va boshqa do'kon hisobga kirmaydi", async () => {
    const { id } = await order(f);
    await changeStatus(f.owner, id, "confirmed");
    await assignCourier(f.owner, id, f.courier.id);
    for (const to of ["picked", "in_transit", "delivered"] as const) await changeStatus(f.owner, id, to);
    expect(await courierOwes(f.courier.id)).toBe(145_000);
    await deliver(f, (await order(f, { paymentMethod: "card" })).id);
    expect(await courierOwes(f.courier.id)).toBe(145_000);
    await expect(acceptCash(f.sellerB, { courierId: f.courier.id, storeId: f.storeA, amount: 145_000, note: "" })).rejects.toThrow("o'z do'koningizda");
    await expect(acceptCash(f.courier, { courierId: f.courier.id, storeId: f.storeA, amount: 145_000, note: "" })).rejects.toThrow();
  });
});

describe("chegirma", () => {
  const set = (percent: number, from = "", until = "") => reprice(f.owner, { productIds: [f.productId], kind: "sale", unit: "percent", value: percent, from, until });
  const price = async () => (await quoteCart([{ variantId: f.v1, qty: 1 }]))[0]!.price;

  it("narx mingga yaxlitlanadi va narx tarixiga yoziladi", async () => {
    await set(33);
    expect(await price()).toBe(80_000);
    const history = await db.select().from(t.priceHistory).where(eq(t.priceHistory.variantId, f.v1));
    expect(history.at(-1)).toMatchObject({ newSalePrice: 80_000, staffId: f.owner.id });
    await removeDiscount(f.owner, f.productId);
    expect(await price()).toBe(120_000);
  });

  it("ertadan boshlansa, bugun narx o'zgarmaydi. Oxirgi kuni hali ishlaydi", async () => {
    const today = tashkentDay();
    await set(50, addDays(today, 1), addDays(today, 5));
    expect(await price()).toBe(120_000);
    expect(await listDiscounts()).toHaveLength(1);
    await set(50, today, today);
    expect(await price()).toBe(60_000);
    await expect(set(50, today, addDays(today, -1))).rejects.toThrow("Tugash");
  });

  it("faqat egasi qo'yadi", async () => {
    await expect(reprice(f.sellerA, { productIds: [f.productId], kind: "sale", unit: "percent", value: 10, from: "", until: "" })).rejects.toThrow();
  });
});

describe("xodimlar", () => {
  const person = { fullName: "Madina", phone: "", role: "seller" as const, storeId: null as number | null };

  it("login takrorlanmaydi, do'kon xodimiga do'kon kerak", async () => {
    await expect(createStaff(f.owner, { ...person, login: "madina" })).rejects.toThrow("do'konini");
    const { password } = await createStaff(f.owner, { ...person, storeId: f.storeA, login: "Madina" });
    expect(password.length).toBeGreaterThanOrEqual(10);
    await expect(createStaff(f.owner, { ...person, storeId: f.storeA, login: "madina" })).rejects.toThrow("band");
    await expect(createStaff(f.sellerA, { ...person, storeId: f.storeA, login: "boshqa" })).rejects.toThrow();
  });

  it("kirish yopilsa, parol yoki lavozim o'zgarsa, xodim hamma qurilmadan chiqadi", async () => {
    const open = () => db.insert(t.staffSessions).values({ tokenHash: crypto.randomUUID(), staffId: f.sellerA.id, expiresAt: new Date(Date.now() + 1e9) });
    const count = async () => (await db.select().from(t.staffSessions)).length;
    await open(); await setStaffActive(f.owner, f.sellerA.id, false); expect(await count()).toBe(0);
    await open(); await resetPassword(f.owner, f.sellerA.id); expect(await count()).toBe(0);
    await open(); await updateStaff(f.owner, f.sellerA.id, { ...person, role: "operator" }); expect(await count()).toBe(0);
    await expect(setStaffActive(f.owner, f.owner.id, false)).rejects.toThrow("O'zingizning");
  });
});

describe("hisobot", () => {
  it("faqat topshirilgan tovar puli va tannarxi yoziladi", async () => {
    await deliver(f, (await order(f, { items: [{ variantId: f.v1, qty: 2 }], expectedTotal: 265_000 })).id);
    await order(f);
    const week = lastDays(7);
    const days = await salesByDay(week);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ day: tashkentDay(), revenue: 240_000, cost: 160_000, orders: 1 });
    expect(sumSales(days)).toEqual({ revenue: 240_000, cost: 160_000, orders: 1 });
    expect((await buildSection("savdo", week)).tables[0]!.rows.map((r) => r.slice(0, 2))).toEqual([["A", 240_000], ["B", 0]]);
    expect((await buildSection("tovarlar", week)).tables[0]!.rows[0]!.slice(0, 2)).toEqual(["Ko'ylak", 2]);
  });
});

describe("sozlamalar", () => {
  it("hududda kunlar teskari yozilmaydi, yangi tur o'xshash turdan qoidani oladi", async () => {
    const zone = { name: "Samarqand", price: 40_000, freeFrom: null, daysMin: 3, daysMax: 2, isActive: true };
    await expect(saveZone(f.owner, null, zone)).rejects.toThrow();
    await saveZone(f.owner, null, { ...zone, daysMax: 4 });
    const [like] = await db.insert(t.categories).values({ slug: "ichki", name: "Ichki kiyim", parentId: f.categoryId, returnPolicy: "defect_only" }).returning();
    await createCategory(f.owner, { name: "Paypoq", parentId: f.categoryId, likeId: like!.id });
    const [made] = await db.select().from(t.categories).where(eq(t.categories.name, "Paypoq"));
    expect(made).toMatchObject({ parentId: f.categoryId, returnPolicy: "defect_only" });
  });
});
