import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { addCountItem, approveCount, cancelCount, getCount, recount, saveCount, startCount } from "@/server/counts";
import { assignCourier, changeStatus } from "@/server/orders";
import { setOnHand } from "@/server/stock";
import { acceptTransfer, cancelTransfer, createTransfer, listTransfers } from "@/server/transfers";
import { expectStockConsistent, fixture, order, receive, stockOf, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

const send = (qty: number, actor = f.sellerA) =>
  createTransfer(actor, { fromStoreId: f.storeA, toStoreId: f.storeB, note: "", lines: [{ variantId: f.v1, qty }] });

describe("ko'chirish", () => {
  it("yo'lda hech qayerda sotilmaydi, qabul qilinganda olingan narxi bilan keladi", async () => {
    await receive(f.storeA, f.v1, 2, 70_000, "2026-01-01");
    await receive(f.storeA, f.v1, 3, 90_000, "2026-02-01");
    const id = await send(3);
    expect(await stockOf(f.storeA, f.v1)).toEqual([2, 0]);
    expect(await stockOf(f.storeB, f.v1)).toBeUndefined();
    const [shown] = await listTransfers(f.sellerB);
    expect(shown).toMatchObject({ canAccept: true, canCancel: false, items: [{ sent: 3, received: null }] });

    expect(await acceptTransfer(f.sellerB, id, [{ variantId: f.v1, qty: 3 }])).toBe(0);
    expect(await stockOf(f.storeB, f.v1)).toEqual([3, 0]);
    const batches = await db.select().from(t.stockBatches).where(eq(t.stockBatches.storeId, f.storeB)).orderBy(t.stockBatches.receivedAt);
    expect(batches.map((b) => [b.qtyLeft, b.unitCost, b.receivedAt.toISOString().slice(0, 10)])).toEqual([
      [2, 70_000, "2026-01-01"], [1, 90_000, "2026-02-01"],
    ]);
    await expectStockConsistent();
  });

  it("kam kelsa farqni aytadi, ko'p yozib bo'lmaydi, ikki marta qabul qilinmaydi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    const id = await send(4);
    await expect(acceptTransfer(f.sellerB, id, [{ variantId: f.v1, qty: 5 }])).rejects.toThrow("ko'p yozildi");
    await expect(acceptTransfer(f.sellerB, id, [])).rejects.toThrow("nechta kelganini");
    const twice = await Promise.allSettled([1, 2].map(() => acceptTransfer(f.sellerB, id, [{ variantId: f.v1, qty: 3 }])));
    expect(twice.filter((r) => r.status === "fulfilled").map((r) => r.value)).toEqual([1]);
    expect(await stockOf(f.storeB, f.v1)).toEqual([3, 0]);
    await expectStockConsistent();
  });

  it("bekor bo'lsa o'z partiyasiga qaytadi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    const id = await send(4);
    await cancelTransfer(f.sellerA, id);
    expect(await stockOf(f.storeA, f.v1)).toEqual([5, 0]);
    expect(await db.select({ left: t.stockBatches.qtyLeft }).from(t.stockBatches)).toEqual([{ left: 5 }]);
    await expect(acceptTransfer(f.sellerB, id, [{ variantId: f.v1, qty: 4 }])).rejects.toThrow("yopilgan");
    await expectStockConsistent();
  });

  it("buyurtmaga band tovar jo'natilmaydi va begona do'kondan jo'natib bo'lmaydi", async () => {
    await receive(f.storeA, f.v1, 1, 70_000);
    await order(f);
    await expect(send(1)).rejects.toThrow("yetarli emas");
    await expect(send(1, f.sellerB)).rejects.toThrow("o'z do'koningizdan");
    await expect(send(1, f.courier)).rejects.toThrow("ruxsatingiz yo'q");
  });

  it("qarama-qarshi ko'chirishlar bir-birini to'sib qo'ymaydi", async () => {
    for (const store of [f.storeA, f.storeB]) for (const v of [f.v1, f.v2]) await receive(store, v, 10, 70_000);
    const lines = [{ variantId: f.v2, qty: 1 }, { variantId: f.v1, qty: 1 }];
    const ids = await Promise.all([1, 2, 3, 4].map((n) =>
      createTransfer(f.owner, { fromStoreId: n % 2 ? f.storeA : f.storeB, toStoreId: n % 2 ? f.storeB : f.storeA, note: "", lines })));
    await Promise.all(ids.map((id) => acceptTransfer(f.owner, id, lines)));
    expect(await stockOf(f.storeA, f.v1)).toEqual([10, 0]);
    await expectStockConsistent();
  });
});

describe("sanoq", () => {
  const both = (a: number | null, b: number | null) => [{ variantId: f.v1, counted: a }, { variantId: f.v2, counted: b }];

  it("farq faqat egasi tasdiqlagach qoldiqqa o'tadi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    await receive(f.storeA, f.v2, 3, 80_000);
    const id = await startCount(f.sellerA, { storeId: f.storeA, categoryId: f.categoryId });
    await expect(saveCount(f.sellerA, id, both(4, null), true)).rejects.toThrow("1 ta tovar hali sanalmagan");
    await saveCount(f.sellerA, id, both(4, 4), true);
    expect(await stockOf(f.storeA, f.v1)).toEqual([5, 0]);
    await expect(approveCount(f.sellerA, id, new Map())).rejects.toThrow();
    expect(await approveCount(f.owner, id, new Map([[f.v1, "Yaroqsiz"]]))).toBe(2);
    expect(await stockOf(f.storeA, f.v1)).toEqual([4, 0]);
    expect(await stockOf(f.storeA, f.v2)).toEqual([4, 0]);
    const moves = await db.select().from(t.stockMovements).where(eq(t.stockMovements.reason, "count"));
    expect(moves.map((m) => [m.delta, m.note, m.refId])).toEqual([[-1, "Yaroqsiz", id], [1, "", id]]);
    await expectStockConsistent();
  });

  it("sanalgandan keyingi savdo farq bo'lib chiqmaydi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    const id = await startCount(f.sellerA, { storeId: f.storeA, categoryId: null });
    const { id: sold } = await order(f, { deliveryType: "pickup", zoneId: null, address: "", deliveryDate: null, storeId: f.storeA, expectedTotal: 120_000 });
    await saveCount(f.sellerA, id, [{ variantId: f.v1, counted: 4 }]);
    for (const to of ["confirmed", "picked", "ready"] as const) await changeStatus(f.owner, sold, to);
    const [{ pickupCode }] = await db.select().from(t.orders) as [typeof t.orders.$inferSelect];
    await changeStatus(f.owner, sold, "delivered", { pickupCode: pickupCode! });
    await saveCount(f.sellerA, id, [], true);
    await approveCount(f.owner, id, new Map());
    // 5 ta edi: 1 tasi yo'qolgan, 1 tasi sotilgan
    expect(await stockOf(f.storeA, f.v1)).toEqual([3, 0]);
    await expectStockConsistent();
  });

  it("kuryerdagi tovar javonda kutilmaydi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    const { id: sold } = await order(f);
    await changeStatus(f.owner, sold, "confirmed");
    await assignCourier(f.owner, sold, f.courier.id);
    await changeStatus(f.owner, sold, "picked");
    await changeStatus(f.owner, sold, "in_transit");
    const id = await startCount(f.owner, { storeId: f.storeA, categoryId: null });
    expect((await getCount(f.owner, id))!.items[0]).toMatchObject({ expected: 4, counted: null });
    await saveCount(f.owner, id, [{ variantId: f.v1, counted: 4 }], true);
    expect(await approveCount(f.owner, id, new Map())).toBe(0);
    expect(await stockOf(f.storeA, f.v1)).toEqual([5, 1]);
  });

  it("bir do'konda bitta ochiq sanoq bo'ladi, sanoqdagi tovar qo'lda tuzatilmaydi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    const starts = await Promise.allSettled([1, 2].map(() => startCount(f.sellerA, { storeId: f.storeA, categoryId: null })));
    expect(starts.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    const manual = () => db.transaction((tx) => setOnHand(tx, { storeId: f.storeA, variantId: f.v1, onHand: 4, staffId: f.owner.id, note: "x" }));
    await expect(manual()).rejects.toThrow("sanoqda");
    await cancelCount(f.sellerA, 1);
    await manual();
    expect(await stockOf(f.storeA, f.v1)).toEqual([4, 0]);
  });

  it("ro'yxatda yo'q tovarni qo'shsa bo'ladi, qayta sanashda faqat farqlisi bo'shaydi", async () => {
    await receive(f.storeA, f.v1, 5, 70_000);
    await receive(f.storeB, f.v2, 1, 70_000);
    const id = await startCount(f.sellerA, { storeId: f.storeA, categoryId: null });
    await addCountItem(f.sellerA, id, f.v2);
    await saveCount(f.sellerA, id, both(5, 1), true);
    await recount(f.owner, id);
    expect((await getCount(f.sellerA, id))!.items.map((i) => i.counted)).toEqual([5, null]);
    await saveCount(f.sellerA, id, both(5, 1), true);
    await approveCount(f.owner, id, new Map());
    expect(await stockOf(f.storeA, f.v2)).toEqual([1, 0]);
    expect(await getCount(f.sellerB, id)).toBeNull();
    await expectStockConsistent();
  });
});
