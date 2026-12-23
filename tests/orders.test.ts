import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { acceptReturn, assignCourier, changeStatus, moveToStore } from "@/server/orders";
import { setOnHand } from "@/server/stock";
import { expectStockConsistent, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

const stockOf = async (storeId: number, variantId: number) => {
  const [row] = await db.select().from(t.stock).where(and(eq(t.stock.storeId, storeId), eq(t.stock.variantId, variantId)));
  return row && [row.onHand, row.reserved];
};
const orderRow = async (id: number) => (await db.select().from(t.orders).where(eq(t.orders.id, id)))[0]!;

async function deliver(id: number) {
  await changeStatus(f.owner, id, "confirmed");
  await assignCourier(f.owner, id, f.courier.id);
  await changeStatus(f.owner, id, "picked");
  await changeStatus(f.owner, id, "in_transit");
  await changeStatus(f.courier, id, "delivered");
}

describe("buyurtma berish", () => {
  it("narxni bazadan oladi va tovarni band qiladi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const { id } = await order(f);
    expect(await stockOf(f.storeA, f.v1)).toEqual([3, 1]);
    expect(await orderRow(id)).toMatchObject({ itemsTotal: 120_000, deliveryPrice: 25_000, total: 145_000, customerPhone: "+998901234567" });
  });

  it("ekrandagi jami bazadagidan farq qilsa, buyurtma ochilmaydi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    await expect(order(f, { expectedTotal: 26_000 })).rejects.toThrow("Narx o'zgardi");
    expect(await stockOf(f.storeA, f.v1)).toEqual([3, 0]);
  });

  it("oxirgi dona bir vaqtda ikki kishiga sotilmaydi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const results = await Promise.allSettled(
      ["90 111 11 11", "90 222 22 22", "90 333 33 33", "90 444 44 44"].map((phone) => order(f, { phone })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 1]);
  });

  it("bir savat ikki marta yuborilsa, bitta buyurtma bo'ladi", async () => {
    await receive(f.storeA, f.v1, 5, 80_000);
    const checkoutKey = randomUUID();
    const [a, b] = await Promise.all([order(f, { checkoutKey }), order(f, { checkoutKey })]);
    expect(a.id).toBe(b.id);
    expect((await order(f, { checkoutKey })).id).toBe(a.id);
    expect(await stockOf(f.storeA, f.v1)).toEqual([5, 1]);
  });

  it("hammasi bor do'konni tanlaydi, bo'lmasa ikki do'kondan yig'adi", async () => {
    const items = [{ variantId: f.v1, qty: 1 }, { variantId: f.v2, qty: 1 }];
    await receive(f.storeA, f.v1, 1, 80_000);
    await receive(f.storeB, f.v1, 1, 80_000);
    await receive(f.storeB, f.v2, 2, 80_000);
    const whole = await order(f, { items, expectedTotal: 265_000 });
    expect((await orderRow(whole.id)).storeId).toBe(f.storeB);

    const split = await order(f, { items, expectedTotal: 265_000 });
    const rows = await db.select().from(t.orderItems).where(eq(t.orderItems.orderId, split.id));
    expect(Object.fromEntries(rows.map((r) => [r.variantId, r.storeId]))).toEqual({ [f.v1]: f.storeA, [f.v2]: f.storeB });
  });

  it("olib ketishda faqat tanlangan do'kondagi tovar hisoblanadi", async () => {
    await receive(f.storeB, f.v1, 5, 80_000);
    await expect(order(f, { deliveryType: "pickup", storeId: f.storeA, expectedTotal: 120_000 })).rejects.toThrow("Ko'ylak");
  });

  it("belgilangan summadan yetkazish bepul", async () => {
    await receive(f.storeA, f.v1, 10, 80_000);
    const { id } = await order(f, { items: [{ variantId: f.v1, qty: 9 }], expectedTotal: 1_080_000 });
    expect((await orderRow(id)).deliveryPrice).toBe(0);
  });

  it("chegirma muddati o'tgan bo'lsa, asosiy narx olinadi", async () => {
    await receive(f.storeA, f.v1, 5, 80_000);
    const set = (saleUntil: Date) =>
      db.update(t.productVariants).set({ salePrice: 100_000, saleUntil }).where(eq(t.productVariants.id, f.v1));
    await set(new Date(Date.now() + 60_000));
    await order(f, { expectedTotal: 125_000 });
    await set(new Date(Date.now() - 60_000));
    await order(f, { expectedTotal: 145_000 });
  });

  it("bitta telefondan soatiga 5 tadan ko'p buyurtma olinmaydi", async () => {
    await receive(f.storeA, f.v1, 10, 80_000);
    for (let i = 0; i < 5; i++) await order(f);
    await expect(order(f)).rejects.toThrow("juda ko'p");
  });
});

describe("topshirish va tannarx", () => {
  it("rejadagi misol: avval kelgan partiya avval sotiladi, foyda 240 000 va 330 000", async () => {
    await receive(f.storeA, f.v1, 10, 80_000, "2026-12-01");
    const first = await order(f, { items: [{ variantId: f.v1, qty: 6 }], expectedTotal: 745_000 });
    await deliver(first.id);
    await receive(f.storeA, f.v1, 10, 95_000, "2026-12-10");
    await db.update(t.productVariants).set({ price: 140_000 }).where(eq(t.productVariants.id, f.v1));
    const second = await order(f, { items: [{ variantId: f.v1, qty: 6 }], expectedTotal: 865_000 });
    await deliver(second.id);

    const items = await db.select().from(t.orderItems).orderBy(t.orderItems.id);
    expect(items.map((i) => i.lineTotal - i.costTotal!)).toEqual([240_000, 330_000]);
    const left = await db.select().from(t.stockBatches);
    expect(left.reduce((sum, b) => sum + b.qtyLeft * b.unitCost, 0)).toBe(760_000);
    expect(await stockOf(f.storeA, f.v1)).toEqual([8, 0]);
    await expectStockConsistent();
  });

  it("topshirilganda to'lov kimga berilgani yoziladi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f);
    await deliver(id);
    const [payment] = await db.select().from(t.payments).where(eq(t.payments.orderId, id));
    expect(payment).toMatchObject({ status: "paid", receivedBy: f.courier.id, amount: 145_000 });
  });

  it("do'kondan olishda kod to'g'ri bo'lishi kerak", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f, { deliveryType: "pickup", storeId: f.storeA, expectedTotal: 120_000 });
    await changeStatus(f.owner, id, "confirmed");
    await changeStatus(f.sellerA, id, "picked");
    await changeStatus(f.sellerA, id, "ready");
    await expect(changeStatus(f.sellerA, id, "delivered", { pickupCode: "0000" })).rejects.toThrow("kodi");
    await changeStatus(f.sellerA, id, "delivered", { pickupCode: (await orderRow(id)).pickupCode! });
    expect(await stockOf(f.storeA, f.v1)).toEqual([0, 0]);
  });
});

describe("bekor qilish va ko'chirish", () => {
  it("bekor bo'lsa tovar qayta sotuvga chiqadi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f);
    await expect(changeStatus(f.owner, id, "cancelled")).rejects.toThrow("Sababini");
    await changeStatus(f.owner, id, "cancelled", { note: "Mijoz rad etdi" });
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 0]);
  });

  it("kuryerdan qaytgan tovar do'kon qabul qilgandan keyin sotuvga chiqadi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f);
    await changeStatus(f.owner, id, "confirmed");
    await assignCourier(f.owner, id, f.courier.id);
    await changeStatus(f.owner, id, "picked");
    await changeStatus(f.owner, id, "in_transit");
    await changeStatus(f.courier, id, "failed", { note: "Uyda yo'q" });
    await changeStatus(f.owner, id, "cancelled", { note: "Mijoz rad etdi" });
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 1]);
    await expect(acceptReturn(f.courier, id)).rejects.toThrow("do'kon xodimi");
    await acceptReturn(f.sellerA, id);
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 0]);
    await expect(acceptReturn(f.sellerA, id)).rejects.toThrow("yo'q");
  });

  it("boshqa do'konga o'tkazganda band ham ko'chadi, yetmasa hech narsa o'zgarmaydi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f);
    await expect(moveToStore(f.owner, id, f.storeB)).rejects.toThrow("yetarli emas");
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 1]);
    await receive(f.storeB, f.v1, 1, 80_000);
    await moveToStore(f.owner, id, f.storeB);
    expect(await stockOf(f.storeA, f.v1)).toEqual([1, 0]);
    expect(await stockOf(f.storeB, f.v1)).toEqual([1, 1]);
  });
});

describe("ruxsatlar", () => {
  it("kuryer va do'kon xodimi begona buyurtmaga tegolmaydi", async () => {
    await receive(f.storeA, f.v1, 1, 80_000);
    const { id } = await order(f);
    await expect(changeStatus(f.sellerA, id, "confirmed")).rejects.toThrow("o'tkazib bo'lmaydi");
    await changeStatus(f.owner, id, "confirmed");
    await expect(changeStatus(f.sellerB, id, "picked")).rejects.toThrow("topilmadi");
    await expect(changeStatus(f.courier2, id, "delivered")).rejects.toThrow("topilmadi");
    await expect(assignCourier(f.sellerA, id, f.courier.id)).rejects.toThrow("ruxsat");
    await expect(changeStatus(f.owner, id, "delivered")).rejects.toThrow("o'tkazib bo'lmaydi");
  });
});

describe("qo'lda tuzatish", () => {
  const set = (onHand: number, note = "Sanoq") =>
    db.transaction((tx) => setOnHand(tx, { storeId: f.storeA, variantId: f.v1, onHand, staffId: f.owner.id, note }));

  it("band qilingan sondan pastga tushmaydi va hisob mos qoladi", async () => {
    await receive(f.storeA, f.v1, 5, 80_000);
    await order(f, { items: [{ variantId: f.v1, qty: 2 }], expectedTotal: 265_000 });
    await expect(set(1)).rejects.toThrow("band");
    await expect(set(3, " ")).rejects.toThrow("sababini");
    await set(3);
    await set(7);
    expect(await stockOf(f.storeA, f.v1)).toEqual([7, 2]);
    await expectStockConsistent();
  });
});
