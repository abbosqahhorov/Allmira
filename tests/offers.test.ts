import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { bonusEntries, customers, exchanges, orderItems, orders, payments, productVariants } from "@/db/schema";
import { bonusFor, bonusLimit, promoDiscount, settle, splitOffers, spread } from "@/lib/offers";
import { tashkentDay } from "@/lib/format";
import { buildSection } from "@/server/analytics";
import { bonusBalance, changeBonus, getBonusRules, saveBonusRules } from "@/server/bonus";
import { approveExchange, completeExchange, orderProfit, requestExchange } from "@/server/exchanges";
import { changeStatus } from "@/server/orders";
import { savePromo, type PromoInput } from "@/server/promo";
import { lastDays, salesByDay, sumSales } from "@/server/reports";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";
import { placeOrder } from "@/server/orders";

let f: Fixture;
beforeEach(async () => {
  f = await fixture();
  await receive(f.storeA, f.v1, 20, 50_000);
  await receive(f.storeA, f.v2, 20, 50_000);
});

const promo = (over: Partial<PromoInput> = {}) => savePromo(f.owner, null, {
  code: "yangi10", kind: "percent", value: 10, maxDiscount: null, minTotal: 0, startsOn: null, endsOn: null, totalLimit: null, perCustomer: null,
  firstOnly: false, withSale: false, isActive: true, note: "", ...over,
});
const row = async (id: number) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!;
const today = () => lastDays(1);
/** Kirgan xaridor sifatida */
const own = (customerId: number, over: Partial<Parameters<typeof placeOrder>[0]>) => placeOrder({
  checkoutKey: randomUUID(), items: [{ variantId: f.v1, qty: 1 }], name: "Malika", phone: "90 123 45 67", deliveryType: "pickup", zoneId: null, address: "", landmark: "",
  deliveryDate: null, storeId: f.storeA, paymentMethod: "cash", giftWrap: false, comment: "", expectedTotal: 120_000, ...over,
}, { ip: "10.0.0.2", customerId });

describe("hisob", () => {
  it("bo'lingan ulushlar yig'indisi aniq chiqadi va qatordan oshmaydi", () => {
    for (const [total, weights] of [[1000, [333, 333, 334]], [7, [1, 1, 1, 100]], [103, [1, 1, 1, 100]], [0, [5, 5]], [50, [0, 100, 0]]] as [number, number[]][]) {
      const parts = spread(total, weights);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      parts.forEach((p, i) => { expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(weights[i]!); });
    }
  });
  it("promo chegirmadagi tovarga tushmaydi, egasi ruxsat bersa tushadi", () => {
    const lines = [{ price: 100_000, regularPrice: 100_000, lineTotal: 100_000 }, { price: 80_000, regularPrice: 100_000, lineTotal: 80_000 }];
    const ten = { kind: "percent" as const, value: 10, maxDiscount: null, withSale: false };
    expect(promoDiscount(ten, lines)).toBe(10_000);
    expect(promoDiscount({ ...ten, withSale: true }, lines)).toBe(18_000);
    expect(promoDiscount({ ...ten, withSale: true, maxDiscount: 5000 }, lines)).toBe(5000);
    expect(promoDiscount({ ...ten, kind: "sum", value: 500_000 }, lines)).toBe(100_000);
    expect(splitOffers(lines, ten, 10_000, 17_000).map((x) => [x.promoOff, x.bonusOff])).toEqual([[10_000, 9000], [0, 8000]]);
  });
  it("bonus minglab sarflanadi, yuzlab yig'iladi", () => {
    const rules = { on: true, percent: 3, share: 30, days: 365, review: 0 };
    expect([bonusLimit(rules, 120_000, 1_000_000), bonusLimit(rules, 120_000, 3600), bonusLimit({ ...rules, on: false }, 120_000, 9000)]).toEqual([36_000, 3000, 0]);
    expect([bonusFor(rules, 123_456), bonusFor(rules, -5)]).toEqual([3700, 0]);
  });
  it("qaytarishda pul pul bo'lib, bonus bonus bo'lib qaytadi", () => {
    const sold = { qty: 2, promoOff: 20_000, bonusOff: 40_000 };
    expect(settle(sold, 1, 100_000, null)).toEqual({ promoOff: 0, bonusOff: 0, bonusBack: 20_000, difference: -70_000 });
    expect(settle(sold, 1, 100_000, 130_000)).toEqual({ promoOff: 10_000, bonusOff: 20_000, bonusBack: 0, difference: 30_000 });
    expect(settle(sold, 1, 100_000, 15_000)).toEqual({ promoOff: 10_000, bonusOff: 5000, bonusBack: 15_000, difference: -70_000 });
  });
});

describe("promo-kod", () => {
  it("jamini kamaytiradi, savdo va foydadan ayiriladi", async () => {
    await promo();
    const { id } = await order(f, { promoCode: " Yangi10 ", expectedTotal: 133_000 });
    expect(await row(id)).toMatchObject({ promoDiscount: 12_000, total: 133_000 });
    await deliver(f, id);
    expect(sumSales(await salesByDay(today()))).toMatchObject({ revenue: 108_000, cost: 50_000 });
    expect(await orderProfit(id)).toBe(58_000);
    expect((await db.select().from(payments).where(eq(payments.orderId, id)))[0]!.amount).toBe(133_000);
  });
  it("noto'g'ri, muddati o'tgan, kichik xarid va chegirmadagi tovarni rad etadi", async () => {
    await expect(order(f, { promoCode: "yoq" })).rejects.toThrow("Bunday promo-kod yo'q");
    await promo({ code: "eski", endsOn: "2020-01-01" });
    await expect(order(f, { promoCode: "eski" })).rejects.toThrow("muddati tugagan");
    await promo({ code: "katta", minTotal: 500_000 });
    await expect(order(f, { promoCode: "katta" })).rejects.toThrow("dan boshlab ishlaydi");
    await promo({ code: "oddiy" });
    await db.update(productVariants).set({ salePrice: 100_000 }).where(eq(productVariants.id, f.v1));
    await expect(order(f, { promoCode: "oddiy" })).rejects.toThrow("chegirmadagi tovarlarga ishlamaydi");
  });
  it("chegaralar: jami soni, bir mijozga, birinchi xarid. Bekor qilingani hisobdan chiqadi", async () => {
    await promo({ code: "bitta", totalLimit: 1 });
    const { id } = await order(f, { promoCode: "bitta", expectedTotal: 133_000 });
    await expect(order(f, { promoCode: "bitta", expectedTotal: 133_000, phone: "901112233" })).rejects.toThrow("Bu promo-kod tugadi");
    await changeStatus(f.owner, id, "cancelled", { note: "sinov" });
    await order(f, { promoCode: "bitta", expectedTotal: 133_000, phone: "901112233" });
    await promo({ code: "har1", perCustomer: 1 });
    await order(f, { promoCode: "har1", expectedTotal: 133_000 });
    await expect(order(f, { promoCode: "har1", expectedTotal: 133_000 })).rejects.toThrow("ishlatib bo'lgansiz");
    await promo({ code: "birinchi", firstOnly: true });
    await expect(order(f, { promoCode: "birinchi", expectedTotal: 133_000 })).rejects.toThrow("birinchi xarid");
  });
  it("oxirgi kodni bir vaqtda ikki kishi ololmaydi", async () => {
    await promo({ code: "oxirgi", totalLimit: 1 });
    const both = await Promise.allSettled(["901112233", "901112234"].map((phone) => order(f, { promoCode: "oxirgi", expectedTotal: 133_000, phone })));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("ruxsatsiz xodim kod ocholmaydi", async () => {
    await expect(savePromo(f.sellerA, null, { code: "abc", kind: "sum", value: 1, maxDiscount: null, minTotal: 0, startsOn: null, endsOn: null, totalLimit: null, perCustomer: null, firstOnly: false, withSale: false, isActive: true, note: "" })).rejects.toThrow("ruxsatingiz yo'q");
  });
});

describe("bonus", () => {
  it("topshirilganda yig'iladi, keyingi xaridda sarflanadi, bekor qilinsa qaytadi", async () => {
    const first = await order(f);
    const { customerId } = await row(first.id);
    expect(await bonusBalance(customerId)).toBe(0);
    await deliver(f, first.id);
    expect(await bonusBalance(customerId)).toBe(3600);
    const next = await own(customerId, { useBonus: true, expectedTotal: 117_000 });
    expect(await row(next.id)).toMatchObject({ bonusUsed: 3000, total: 117_000 });
    expect(await bonusBalance(customerId)).toBe(600);
    await changeStatus(f.owner, next.id, "cancelled", { note: "sinov" });
    expect(await bonusBalance(customerId)).toBe(3600);
  });
  it("birovning raqamini yozib bonusini sarflab bo'lmaydi", async () => {
    const { id } = await order(f);
    const { customerId } = await row(id);
    await changeBonus(f.owner, customerId, 50_000, "sovg'a");
    await expect(order(f, { useBonus: true, expectedTotal: 109_000 })).rejects.toThrow("kabinetingizga ulangan");
    await expect(own(customerId + 100, { useBonus: true, expectedTotal: 84_000 })).rejects.toThrow("kabinetingizga ulangan");
    await own(customerId, { useBonus: true, expectedTotal: 84_000 });
    expect(await bonusBalance(customerId)).toBe(14_000);
  });
  it("bir vaqtda ikki buyurtma bitta bonusni ikki marta sarflamaydi", async () => {
    const { id } = await order(f);
    const { customerId } = await row(id);
    await changeBonus(f.owner, customerId, 36_000, "sovg'a");
    const both = await Promise.allSettled([1, 2].map(() => own(customerId, { useBonus: true, expectedTotal: 84_000 })));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await bonusBalance(customerId)).toBe(0);
  });
  it("muddati o'tgani kuyadi, avval muddati yaqini sarflanadi", async () => {
    const { id } = await order(f);
    const { customerId } = await row(id);
    await changeBonus(f.owner, customerId, 5000, "a");
    await changeBonus(f.owner, customerId, 7000, "b");
    await db.update(bonusEntries).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(bonusEntries.amount, 5000));
    expect(await bonusBalance(customerId)).toBe(7000);
    await expect(changeBonus(f.owner, customerId, -8000, "c")).rejects.toThrow("buncha bonus yo'q");
    await expect(changeBonus(f.sellerA, customerId, 1000, "c")).rejects.toThrow("ruxsatingiz yo'q");
  });
  it("qaytarilganda puli va bonusi alohida qaytadi, berilgan bonus olinadi, hisobotlar teng qoladi", async () => {
    const { id: seed } = await order(f);
    const { customerId } = await row(seed);
    await changeBonus(f.owner, customerId, 100_000, "sovg'a");
    await promo();
    const { id } = await own(customerId, { items: [{ variantId: f.v1, qty: 1 }, { variantId: f.v2, qty: 1 }], promoCode: "yangi10", useBonus: true, expectedTotal: 152_000 });
    // 240 000 - 24 000 promo - 64 000 bonus
    expect(await row(id)).toMatchObject({ promoDiscount: 24_000, bonusUsed: 64_000, total: 152_000 });
    await changeStatus(f.owner, id, "confirmed"); await changeStatus(f.owner, id, "picked"); await changeStatus(f.owner, id, "ready");
    await changeStatus(f.owner, id, "delivered", { pickupCode: (await row(id)).pickupCode! });
    expect(await bonusBalance(customerId)).toBe(36_000 + 4500);
    const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    const exchangeId = await requestExchange({ actor: f.owner, orderId: id }, { orderItemId: item!.id, qty: 1, reason: "Kichik keldi", newVariantId: null, storeId: f.storeA, byCourier: false });
    expect((await db.select().from(exchanges).where(eq(exchanges.id, exchangeId)))[0]).toMatchObject({ priceDifference: -76_000, bonusBack: 32_000 });
    await approveExchange(f.owner, exchangeId);
    await completeExchange(f.owner, exchangeId, { restock: true, paidWith: "cash" });
    // Yarmi qaytdi: 32 000 bonus qaytadi, 4 500 dan yarmi olinadi
    expect(await bonusBalance(customerId)).toBe(36_000 + 4500 + 32_000 - 2250);
    expect(sumSales(await salesByDay(today())).revenue).toBe(76_000);
    const products = (await buildSection("tovarlar", today())).tables.find((x) => x.title === "Tovarlar savdosi")!;
    expect(products.rows.reduce((sum, r) => sum + Number(r[2]), 0)).toBe(76_000);
    expect(await orderProfit(id)).toBe(26_000);
  });
  it("qoidalarni faqat egasi o'zgartiradi, o'chirilganda bonus yig'ilmaydi", async () => {
    await expect(saveBonusRules(f.sellerA, { on: true, percent: 5, share: 50, days: 100, review: 0 })).rejects.toThrow("egasi");
    await expect(saveBonusRules(f.owner, { on: true, percent: 90, share: 50, days: 100, review: 0 })).rejects.toThrow();
    await saveBonusRules(f.owner, { on: false, percent: 5, share: 50, days: 100, review: 0 });
    expect(await getBonusRules()).toEqual({ on: false, percent: 5, share: 50, days: 100, review: 0 });
    const { id } = await order(f);
    await deliver(f, id);
    expect(await db.$count(bonusEntries)).toBe(0);
    expect(await db.$count(customers)).toBe(1);
    expect(tashkentDay()).toMatch(/^20/);
  });
});
