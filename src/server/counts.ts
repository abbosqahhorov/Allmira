import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db, type Executor, type Tx } from "@/db";
import { categories, orderItems, orders, products, productVariants, staff, stock, stockCountItems, stockCounts, stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isManager, worksAt, need, type Actor } from "./actor";
import { withDescendants } from "./catalog";
import { audit } from "./staff-auth";
import { applyCount } from "./stock";
import { requireStoreWork } from "./transfers";
import { variantImage, variantLabel, variantName } from "./variants";

/**
 * Javonda bo'lishi kerak bo'lgan son. Kuryerdagi tovar hali qoldiqda turadi,
 * lekin do'konda yo'q, shuning uchun ayiriladi.
 */
async function shelfQty(ex: Executor, storeId: number, variantIds: number[]) {
  if (!variantIds.length) return new Map<number, number>();
  const onHand = await ex
    .select({ variantId: stock.variantId, qty: stock.onHand })
    .from(stock)
    .where(and(eq(stock.storeId, storeId), inArray(stock.variantId, variantIds)));
  const outside = await ex
    .select({ variantId: orderItems.variantId, qty: sql<number>`sum(${orderItems.qty})`.mapWith(Number) })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(
      eq(orderItems.storeId, storeId), inArray(orderItems.variantId, variantIds), isNull(orderItems.exchangeId),
      or(inArray(orders.status, ["in_transit", "failed"]), eq(orders.returnPending, true)),
    ))
    .groupBy(orderItems.variantId);
  const out = new Map(outside.map((o) => [o.variantId, o.qty]));
  return new Map(onHand.map((s) => [s.variantId, s.qty - (out.get(s.variantId) ?? 0)]));
}

async function lockCount(tx: Tx, countId: number, actor: Actor) {
  requireStoreWork(actor);
  const [count] = await tx.select().from(stockCounts).where(eq(stockCounts.id, countId)).for("update");
  if (!count || !worksAt(actor, count.storeId)) throw new UserError("Sanoq topilmadi");
  return count;
}

export async function startCount(actor: Actor, input: { storeId: number; categoryId: number | null }) {
  requireStoreWork(actor);
  if (!worksAt(actor, input.storeId)) throw new UserError("Faqat o'z do'koningizni sanaysiz");
  return db.transaction(async (tx) => {
    // Bir do'konda ikki kishi baravar boshlasa, ikkinchisi kutadi
    const [store] = await tx.select().from(stores).where(eq(stores.id, input.storeId)).for("update");
    if (!store) throw new UserError("Do'konni tanlang");
    const [open] = await tx
      .select({ id: stockCounts.id })
      .from(stockCounts)
      .where(and(eq(stockCounts.storeId, input.storeId), inArray(stockCounts.status, ["counting", "submitted"])));
    if (open) throw new UserError(`Bu do'konda № ${open.id} sanoq hali yopilmagan`);
    const cats = input.categoryId ? await tx.select().from(categories) : [];
    if (input.categoryId && !cats.some((c) => c.id === input.categoryId)) throw new UserError("Kategoriya topilmadi");
    const rows = await tx
      .select({ variantId: stock.variantId })
      .from(stock)
      .innerJoin(productVariants, eq(productVariants.id, stock.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(
        eq(stock.storeId, input.storeId), sql`${stock.onHand} > 0`,
        input.categoryId ? inArray(products.categoryId, [...withDescendants(cats, input.categoryId)]) : undefined,
      ));
    if (!rows.length) throw new UserError("Bu yerda sanaladigan tovar yo'q");
    const [count] = await tx
      .insert(stockCounts)
      .values({ storeId: input.storeId, categoryId: input.categoryId, startedBy: actor.id })
      .returning({ id: stockCounts.id });
    const shelf = await shelfQty(tx, input.storeId, rows.map((r) => r.variantId));
    await tx.insert(stockCountItems).values(rows.map((r) => ({ countId: count!.id, variantId: r.variantId, expected: shelf.get(r.variantId) ?? 0 })));
    await audit(tx, actor.id, "count_started", "stock_count", count!.id, { count: rows.length });
    return count!.id;
  });
}

/** Bazadagi son sanalgan paytda olinadi: sanoq bir necha soat davom etsa ham, orada bo'lgan savdo farq bo'lib chiqmaydi */
export async function saveCount(
  actor: Actor, countId: number, lines: { variantId: number; counted: number | null }[], submit = false,
) {
  await db.transaction(async (tx) => {
    const count = await lockCount(tx, countId, actor);
    if (count.status !== "counting") throw new UserError("Bu sanoq allaqachon yuborilgan");
    const items = await tx.select().from(stockCountItems).where(eq(stockCountItems.countId, countId));
    const known = new Map(items.map((i) => [i.variantId, i]));
    const changed = lines.filter((l) => known.has(l.variantId) && known.get(l.variantId)!.counted !== l.counted);
    if (changed.some((l) => l.counted !== null && (!Number.isSafeInteger(l.counted) || l.counted < 0 || l.counted > 1_000_000))) {
      throw new UserError("Sanalgan sonni raqam bilan yozing");
    }
    const shelf = await shelfQty(tx, count.storeId, changed.map((l) => l.variantId));
    for (const { variantId, counted } of changed) {
      await tx
        .update(stockCountItems)
        .set({ counted, expected: shelf.get(variantId) ?? 0 })
        .where(and(eq(stockCountItems.countId, countId), eq(stockCountItems.variantId, variantId)));
    }
    if (!submit) return;
    const counted = new Map(changed.map((l) => [l.variantId, l.counted]));
    const empty = items.filter((i) => (counted.has(i.variantId) ? counted.get(i.variantId) : i.counted) === null).length;
    if (empty) throw new UserError(`${empty} ta tovar hali sanalmagan. Yo'q bo'lsa, 0 yozing`);
    await tx.update(stockCounts).set({ status: "submitted" }).where(eq(stockCounts.id, countId));
    await audit(tx, actor.id, "count_submitted", "stock_count", countId);
  });
}

/** Ro'yxatda yo'q, lekin javondan topilgan tovar */
export async function addCountItem(actor: Actor, countId: number, variantId: number) {
  await db.transaction(async (tx) => {
    const count = await lockCount(tx, countId, actor);
    if (count.status !== "counting") throw new UserError("Bu sanoq allaqachon yuborilgan");
    const [variant] = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.id, variantId));
    if (!variant) throw new UserError("Tovarni tanlang");
    const shelf = await shelfQty(tx, count.storeId, [variantId]);
    const added = await tx
      .insert(stockCountItems)
      .values({ countId, variantId, expected: shelf.get(variantId) ?? 0 })
      .onConflictDoNothing()
      .returning();
    if (!added.length) throw new UserError("Bu tovar ro'yxatda bor");
  });
}

export async function approveCount(actor: Actor, countId: number, reasons: Map<number, string>) {
  need(actor, "sanoq_tasdiq");
  return db.transaction(async (tx) => {
    const count = await lockCount(tx, countId, actor);
    if (count.status !== "submitted") throw new UserError("Bu sanoq tasdiqlashga yuborilmagan");
    const items = await tx.select().from(stockCountItems).where(eq(stockCountItems.countId, countId)).orderBy(asc(stockCountItems.variantId));
    let differences = 0;
    for (const item of items) {
      const delta = item.counted! - item.expected;
      if (!delta) continue;
      differences++;
      const reason = (reasons.get(item.variantId) ?? "").trim().slice(0, 100);
      await tx
        .update(stockCountItems)
        .set({ reason })
        .where(and(eq(stockCountItems.countId, countId), eq(stockCountItems.variantId, item.variantId)));
      await applyCount(tx, { storeId: count.storeId, variantId: item.variantId, delta, countId, staffId: actor.id, note: reason });
    }
    await tx.update(stockCounts).set({ status: "approved", approvedBy: actor.id, approvedAt: new Date() }).where(eq(stockCounts.id, countId));
    await audit(tx, actor.id, "count_approved", "stock_count", countId, { differences });
    return differences;
  });
}

/** Egasi qayta sanashga beradi: farq chiqqan qatorlar bo'shatiladi */
export async function recount(actor: Actor, countId: number) {
  need(actor, "sanoq_tasdiq");
  await db.transaction(async (tx) => {
    const count = await lockCount(tx, countId, actor);
    if (count.status !== "submitted") throw new UserError("Bu sanoq tasdiqlashga yuborilmagan");
    await tx
      .update(stockCountItems)
      .set({ counted: null })
      .where(and(eq(stockCountItems.countId, countId), sql`${stockCountItems.counted} <> ${stockCountItems.expected}`));
    await tx.update(stockCounts).set({ status: "counting" }).where(eq(stockCounts.id, countId));
  });
}

export async function cancelCount(actor: Actor, countId: number) {
  await db.transaction(async (tx) => {
    const count = await lockCount(tx, countId, actor);
    if (count.status !== "counting" && !(count.status === "submitted" && isManager(actor))) {
      throw new UserError("Bu sanoqni bekor qilib bo'lmaydi");
    }
    await tx.update(stockCounts).set({ status: "cancelled" }).where(eq(stockCounts.id, countId));
  });
}

export const listCounts = (actor: Actor) =>
  db
    .select({
      id: stockCounts.id, status: stockCounts.status, createdAt: stockCounts.createdAt, store: stores.name,
      category: categories.name, startedBy: staff.fullName,
      total: sql<number>`(select count(*) from stock_count_items i where i.count_id = ${stockCounts.id})`.mapWith(Number),
      done: sql<number>`(select count(i.counted) from stock_count_items i where i.count_id = ${stockCounts.id})`.mapWith(Number),
      differences: sql<number>`(select count(*) from stock_count_items i where i.count_id = ${stockCounts.id} and i.counted <> i.expected)`.mapWith(Number),
    })
    .from(stockCounts)
    .innerJoin(stores, eq(stores.id, stockCounts.storeId))
    .leftJoin(categories, eq(categories.id, stockCounts.categoryId))
    .leftJoin(staff, eq(staff.id, stockCounts.startedBy))
    .where(isManager(actor) ? undefined : eq(stockCounts.storeId, actor.storeId ?? 0))
    .orderBy(desc(stockCounts.id))
    .limit(100);

export async function getCount(actor: Actor, countId: number) {
  const [row] = await db
    .select({ count: stockCounts, store: stores.name, category: categories.name })
    .from(stockCounts)
    .innerJoin(stores, eq(stores.id, stockCounts.storeId))
    .leftJoin(categories, eq(categories.id, stockCounts.categoryId))
    .where(eq(stockCounts.id, countId));
  if (!row || !worksAt(actor, row.count.storeId)) return null;
  const items = await db
    .select({
      item: stockCountItems, product: products.name, label: variantLabel, image: variantImage,
      barcode: productVariants.barcode, price: productVariants.price,
    })
    .from(stockCountItems)
    .innerJoin(productVariants, eq(productVariants.id, stockCountItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(stockCountItems.countId, countId))
    .orderBy(asc(products.name), asc(productVariants.sort), asc(productVariants.id));
  return { ...row, items: items.map(({ item, product, label, ...rest }) => ({ ...item, ...rest, name: variantName(product, label) })) };
}
