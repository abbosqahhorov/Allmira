import { randomUUID } from "node:crypto";
import { and, eq, getTableName, isTable, sql } from "drizzle-orm";
import { expect } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { addDays, tashkentDay } from "@/lib/format";
import type { Actor } from "@/server/actor";
import { assignCourier, changeStatus, placeOrder } from "@/server/orders";
import { receiveStock } from "@/server/stock";

const tables = Object.values(t).flatMap((x: unknown) => (isTable(x) ? `"${getTableName(x)}"` : [])).join(", ");

/** Bo'sh baza + 2 do'kon, 4 xodim, 2 variantli tovar */
export async function fixture() {
  await db.execute(sql.raw(`truncate ${tables} restart identity cascade`));
  const [a, b] = await db.insert(t.stores).values([{ name: "A", sort: 1 }, { name: "B", sort: 2 }]).returning();
  const people = await db
    .insert(t.staff)
    .values([
      { login: "egasi", fullName: "Egasi", role: "owner", passwordHash: "x" },
      { login: "xodim-a", fullName: "Xodim A", role: "seller", storeId: a!.id, passwordHash: "x" },
      { login: "xodim-b", fullName: "Xodim B", role: "seller", storeId: b!.id, passwordHash: "x" },
      { login: "kuryer", fullName: "Kuryer", role: "courier", passwordHash: "x" },
      { login: "kuryer2", fullName: "Kuryer 2", role: "courier", passwordHash: "x" },
    ])
    .returning();
  const actor = (login: string): Actor => people.find((p) => p.login === login)!;
  const [zone] = await db.insert(t.deliveryZones).values({ name: "Shahar", region: "Toshkent shahri", district: "Yunusobod tumani", price: 25_000, freeFrom: 1_000_000 }).returning();
  const [category] = await db.insert(t.categories).values({ slug: "k", name: "Ko'ylak" }).returning();
  const [product] = await db
    .insert(t.products)
    .values({ slug: "koylak", name: "Ko'ylak", categoryId: category!.id, status: "active" })
    .returning();
  const [v1, v2] = await db
    .insert(t.productVariants)
    .values([{ productId: product!.id, price: 120_000 }, { productId: product!.id, price: 120_000 }])
    .returning();
  return {
    storeA: a!.id, storeB: b!.id, zoneId: zone!.id, productId: product!.id, categoryId: category!.id, v1: v1!.id, v2: v2!.id,
    owner: actor("egasi"), sellerA: actor("xodim-a"), sellerB: actor("xodim-b"), courier: actor("kuryer"), courier2: actor("kuryer2"),
  };
}
export type Fixture = Awaited<ReturnType<typeof fixture>>;

export const receive = (storeId: number, variantId: number, qty: number, unitCost: number, receivedOn?: string) =>
  db.transaction((tx) => receiveStock(tx, { storeId, staffId: null, receivedOn, lines: [{ variantId, qty, unitCost }] }));

export function order(f: Fixture, over: Partial<Parameters<typeof placeOrder>[0]> = {}, ip = "10.0.0.1") {
  return placeOrder(
    {
      checkoutKey: randomUUID(), items: [{ variantId: f.v1, qty: 1 }], name: "Malika", phone: "90 123 45 67",
      deliveryType: "delivery", zoneId: f.zoneId, address: "Navoiy 1", landmark: "", deliveryDate: addDays(tashkentDay(), 1),
      storeId: null, paymentMethod: "cash", giftWrap: false, comment: "", expectedTotal: 145_000, ...over,
    },
    { ip },
  );
}

/** Har do'kon va variantda: qoldiq = partiyalar yig'indisi = harakatlar yig'indisi */
export async function expectStockConsistent() {
  const broken = await db.execute(sql`
    select s.store_id, s.variant_id, s.on_hand,
      (select coalesce(sum(qty_left), 0) from stock_batches b where b.store_id = s.store_id and b.variant_id = s.variant_id) as batches,
      (select coalesce(sum(delta), 0) from stock_movements m where m.store_id = s.store_id and m.variant_id = s.variant_id) as moves
    from stock s`);
  for (const row of broken.rows) {
    expect(Number(row.batches), "partiyalar").toBe(row.on_hand);
    expect(Number(row.moves), "harakatlar").toBe(row.on_hand);
  }
}

/** Buyurtmani tasdiqlashdan mijozga topshirishgacha olib boradi */
export async function deliver(f: Fixture, id: number) {
  await changeStatus(f.owner, id, "confirmed");
  await assignCourier(f.owner, id, f.courier.id);
  await changeStatus(f.owner, id, "picked");
  await changeStatus(f.owner, id, "in_transit");
  await changeStatus(f.courier, id, "delivered");
}

export async function stockOf(storeId: number, variantId: number) {
  const [row] = await db.select().from(t.stock).where(and(eq(t.stock.storeId, storeId), eq(t.stock.variantId, variantId)));
  return row && [row.onHand, row.reserved];
}
