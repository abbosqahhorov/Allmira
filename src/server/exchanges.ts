import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type Executor, type Tx } from "@/db";
import {
  categories, exchangeItems, exchanges, orderItemBatches, orderItems, orders, payments, products, productVariants, stock, stores,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import { DEFECT, EXCHANGE_REASONS, replacementPrice, type ExchangeRequest } from "@/lib/exchange";
import { addDays, lineTotal, tashkentDay } from "@/lib/format";
import { settle } from "@/lib/offers";
import { settleBonus } from "./bonus";
import { isManager, need, worksAt, type Actor } from "./actor";
import { canSeeOrder } from "./orders";
import { currentPrice } from "./pricing";
import { audit } from "./staff-auth";
import { releaseStock, reserveStock, sellReserved, takeBackSold } from "./stock";
import { variantImage, variantLabel } from "./variants";

type OrderRow = typeof orders.$inferSelect;

/**
 * Almashtirsa yoki qaytarsa bo'ladigan tovarlar, muddati va qoidasi bilan.
 * Topshirilganiga necha kun bo'lgani kategoriya sozlamasi bilan solishtiriladi.
 */
export async function getReturnable(order: Pick<OrderRow, "id" | "status" | "statusAt">, ex: Executor = db) {
  if (order.status !== "delivered") return [];
  const items = await ex
    .select({
      item: orderItems, productId: products.id, unit: products.unit, policy: categories.returnPolicy, days: categories.returnDays,
      used: sql<number>`(
        select coalesce(sum(ei.qty), 0) from exchange_items ei join exchanges e on e.id = ei.exchange_id
        where ei.order_item_id = ${orderItems.id} and e.status <> 'rejected'
      )`.mapWith(Number),
      startedAt: sql<string | null>`(select e.completed_at from exchanges e where e.id = ${orderItems.exchangeId})`,
    })
    .from(orderItems)
    .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id));
  const today = tashkentDay();
  return items
    .map(({ item, startedAt, used, days, ...rest }) => {
      // Almashtirib olingan tovarning muddati almashtirilgan kundan boshlanadi
      const lastDay = addDays(tashkentDay(startedAt ? new Date(startedAt) : order.statusAt), days);
      return { ...rest, item, left: item.qty - used, lastDay, inTime: today <= lastDay };
    })
    .filter((r) => r.left > 0);
}

/** Shu tovarning boshqa razmer va ranglari, har do'konda nechtasi bo'sh */
export async function getReplacements(productIds: number[], ex: Executor = db) {
  if (!productIds.length) return [];
  const rows = await ex
    .select({ variant: productVariants, label: variantLabel })
    .from(productVariants)
    .where(inArray(productVariants.productId, productIds))
    .orderBy(asc(productVariants.sort), asc(productVariants.id));
  const free = await ex
    .select({ storeId: stock.storeId, variantId: stock.variantId, qty: sql<number>`${stock.onHand} - ${stock.reserved}` })
    .from(stock)
    .innerJoin(stores, eq(stores.id, stock.storeId))
    .where(and(inArray(stock.variantId, rows.map((r) => r.variant.id)), eq(stores.isActive, true)));
  return rows.map(({ variant, label }) => ({
    id: variant.id, productId: variant.productId, label: label ?? "", isActive: variant.isActive, price: currentPrice(variant).price,
    free: Object.fromEntries(free.filter((f) => f.variantId === variant.id).map((f) => [f.storeId, f.qty])),
  }));
}

/** Almashtirish oynasi uchun: har tovar, uning yangi razmerlari, narx farqi va qaysi do'konda borligi */
export async function getExchangeOptions(order: Pick<OrderRow, "id" | "status" | "statusAt">, override = false) {
  const rows = (await getReturnable(order)).filter((r) => override || r.inTime);
  const variants = await getReplacements([...new Set(rows.map((r) => r.productId))]);
  return rows.map(({ item, productId, left, policy, lastDay, unit }) => {
    const own = variants.filter((v) => v.productId === productId);
    const now = own.find((v) => v.id === item.variantId)!.price;
    return {
      id: item.id, name: item.productName, label: item.variantLabel, image: item.image, price: item.price, variantId: item.variantId,
      sold: { qty: item.qty, promoOff: item.promoOff, bonusOff: item.bonusOff },
      left, unit, lastDay, policy: override ? ("exchange_and_refund" as const) : policy,
      options: own.filter((v) => v.isActive).map((v) => ({
        id: v.id, label: v.label || "Shu tovarning o'zi", price: replacementPrice(item.price, now, v.price), free: v.free,
      })),
    };
  });
}
export type ExchangeOption = Awaited<ReturnType<typeof getExchangeOptions>>[number];

/** by: xodim ochsa Actor, mijoz o'zi ochsa buyurtma havolasidagi belgi */
export async function requestExchange(by: { actor: Actor; orderId: number } | { token: string }, input: ExchangeRequest) {
  if ("actor" in by) need(by.actor, "almashtirish");
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where("token" in by ? eq(orders.token, by.token) : eq(orders.id, by.orderId))
      .for("update");
    if (!order || ("actor" in by && (by.actor.role === "courier" || !canSeeOrder(by.actor, order)))) throw new UserError("Buyurtma topilmadi");
    const row = (await getReturnable(order, tx)).find((r) => r.item.id === input.orderItemId);
    if (!row) throw new UserError("Bu tovarni almashtirib yoki qaytarib bo'lmaydi");
    if (!EXCHANGE_REASONS.some((r) => r === input.reason)) throw new UserError("Sababini tanlang");
    if (!Number.isSafeInteger(input.qty) || input.qty < 1 || input.qty > row.left) throw new UserError(`Ko'pi bilan ${row.left} ta almashtiriladi`);

    // Rahbariyat mijoz bilan kelishib, muddati o'tganini ham qabul qila oladi
    if (!("actor" in by && isManager(by.actor))) {
      if (!row.inTime) throw new UserError("Almashtirish muddati o'tgan. Bizga qo'ng'iroq qiling");
      const defect = input.reason === DEFECT;
      if (row.policy === "defect_only" && !defect) throw new UserError("Bu tovar faqat nuqsoni bo'lsa almashtiriladi");
      if (row.policy === "exchange_only" && input.newVariantId === null && !defect) throw new UserError("Bu tovarning puli qaytarilmaydi, faqat almashtiriladi");
    }
    const [store] = await tx.select().from(stores).where(and(eq(stores.id, input.storeId), eq(stores.isActive, true)));
    if (!store) throw new UserError("Do'konni tanlang");
    if ("actor" in by && !worksAt(by.actor, store.id)) throw new UserError("Faqat o'z do'koningizda almashtirasiz");

    let newPrice: number | null = null;
    if (input.newVariantId !== null) {
      const options = await getReplacements([row.productId], tx);
      const next = options.find((v) => v.id === input.newVariantId && v.isActive);
      const old = options.find((v) => v.id === row.item.variantId);
      if (!next || (next.id === row.item.variantId && input.reason !== DEFECT)) throw new UserError("Yangi razmerni tanlang");
      if ((next.free[store.id] ?? 0) < input.qty) throw new UserError(`${next.label || "Bu tovar"} ${store.name}da yetarli emas`);
      newPrice = replacementPrice(row.item.price, old!.price, next.price);
    }
    const paid = lineTotal(row.item.price, input.qty, row.unit);
    const { difference, bonusBack } = settle(row.item, input.qty, paid, newPrice === null ? null : lineTotal(newPrice, input.qty, row.unit));
    const [exchange] = await tx
      .insert(exchanges)
      .values({
        orderId: order.id, storeId: store.id, byCourier: input.byCourier && order.deliveryType === "delivery",
        priceDifference: difference, bonusBack,
        staffId: "actor" in by ? by.actor.id : null,
      })
      .returning({ id: exchanges.id });
    await tx.insert(exchangeItems).values({
      exchangeId: exchange!.id, orderItemId: row.item.id, qty: input.qty, reason: input.reason, newVariantId: input.newVariantId, newPrice,
    });
    return exchange!.id;
  });
}

async function lockExchange(tx: Tx, exchangeId: number) {
  // Buyurtma birinchi qulflanadi: so'rov ochish ham, yopish ham shu tartibda
  const [found] = await tx.select({ orderId: exchanges.orderId }).from(exchanges).where(eq(exchanges.id, exchangeId));
  if (!found) throw new UserError("So'rov topilmadi");
  const [order] = await tx.select().from(orders).where(eq(orders.id, found.orderId)).for("update");
  const [exchange] = await tx.select().from(exchanges).where(eq(exchanges.id, exchangeId)).for("update");
  const items = await tx
    .select({ item: exchangeItems, sold: orderItems, unit: products.unit })
    .from(exchangeItems)
    .innerJoin(orderItems, eq(orderItems.id, exchangeItems.orderItemId))
    .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(exchangeItems.exchangeId, exchangeId))
    .orderBy(asc(exchangeItems.id));
  return { exchange: exchange!, order: order!, items };
}

async function lockForStaff(tx: Tx, actor: Actor, exchangeId: number) {
  const data = await lockExchange(tx, exchangeId);
  need(actor, "almashtirish");
  if (!worksAt(actor, data.exchange.storeId)) throw new UserError("So'rov topilmadi");
  return data;
}

const replacements = (items: { item: typeof exchangeItems.$inferSelect }[]) =>
  items.flatMap(({ item }) => (item.newVariantId === null ? [] : [{ variantId: item.newVariantId, qty: item.qty }]));

/** So'rov qabul qilindi: yangi razmer mijoz uchun olib qo'yiladi */
export async function approveExchange(actor: Actor, exchangeId: number) {
  await db.transaction(async (tx) => {
    const { exchange, items } = await lockForStaff(tx, actor, exchangeId);
    if (exchange.status !== "requested") throw new UserError("Bu so'rov allaqachon ko'rib chiqilgan");
    await reserveStock(tx, exchange.storeId, replacements(items));
    await tx.update(exchanges).set({ status: "approved", staffId: actor.id }).where(eq(exchanges.id, exchangeId));
    await audit(tx, actor.id, "exchange_approved", "exchange", exchangeId, { orderId: exchange.orderId });
  });
}

async function close(tx: Tx, { exchange, items }: Awaited<ReturnType<typeof lockExchange>>, note: string, staffId?: number) {
  if (exchange.status !== "requested" && exchange.status !== "approved") throw new UserError("Bu so'rov allaqachon yopilgan");
  if (exchange.status === "approved") await releaseStock(tx, exchange.storeId, replacements(items));
  await tx.update(exchanges).set({ status: "rejected", note, ...(staffId && { staffId }) }).where(eq(exchanges.id, exchange.id));
}

export async function rejectExchange(actor: Actor, exchangeId: number, note: string) {
  if (!note.trim()) throw new UserError("Sababini yozing");
  await db.transaction(async (tx) => {
    const data = await lockForStaff(tx, actor, exchangeId);
    await close(tx, data, note.trim().slice(0, 300), actor.id);
    await audit(tx, actor.id, "exchange_rejected", "exchange", exchangeId, { orderId: data.order.id, note: note.trim().slice(0, 300) });
  });
}

export async function cancelOwnExchange(token: string, exchangeId: number) {
  await db.transaction(async (tx) => {
    const data = await lockExchange(tx, exchangeId);
    if (data.order.token !== token) throw new UserError("So'rov topilmadi");
    await close(tx, data, "Mijoz bekor qildi");
  });
}

/** Eski tovar olindi, yangisi berildi, farq pul bilan yopildi. Hammasi bitta tranzaksiyada */
export async function completeExchange(
  actor: Actor, exchangeId: number, input: { restock: boolean; paidWith: "cash" | "card" },
) {
  await db.transaction(async (tx) => {
    const { exchange, order, items } = await lockForStaff(tx, actor, exchangeId);
    if (exchange.status !== "approved") throw new UserError("Avval so'rovni tasdiqlang");
    const ref = { orderId: order.id, staffId: actor.id };
    for (const { item, sold, unit } of items) {
      const takeBack = async () => {
        const returnedCost = await takeBackSold(tx, {
          ...ref, storeId: exchange.storeId, orderItemId: sold.id, variantId: sold.variantId, qty: item.qty, restock: input.restock,
        });
        await tx.update(exchangeItems).set({ restocked: input.restock, returnedCost }).where(eq(exchangeItems.id, item.id));
      };
      const giveNew = async () => {
        if (item.newVariantId === null) return;
        const line = { variantId: item.newVariantId, qty: item.qty };
        const { batches, costTotal } = await sellReserved(tx, exchange.storeId, line, ref);
        const [variant] = await tx
          .select({ label: variantLabel, image: variantImage, price: productVariants.price })
          .from(productVariants)
          .where(eq(productVariants.id, item.newVariantId));
        const newLine = lineTotal(item.newPrice!, item.qty, unit);
        const { promoOff, bonusOff } = settle(sold, item.qty, lineTotal(sold.price, item.qty, unit), newLine);
        const [given] = await tx
          .insert(orderItems)
          .values({
            ...line, orderId: order.id, storeId: exchange.storeId, exchangeId, productName: sold.productName,
            variantLabel: variant!.label ?? "", image: variant!.image, regularPrice: variant!.price,
            price: item.newPrice!, lineTotal: newLine, promoOff, bonusOff, costTotal,
          })
          .returning({ id: orderItems.id });
        await tx.insert(orderItemBatches).values(batches.map((b) => ({ orderItemId: given!.id, batchId: b.batchId, qty: b.qty })));
      };
      // Qoldiq qatorlari doim variant raqami tartibida qulflanadi
      const oldFirst = item.newVariantId === null || sold.variantId <= item.newVariantId;
      if (oldFirst) { await takeBack(); await giveNew(); } else { await giveNew(); await takeBack(); }
    }
    const amount = exchange.priceDifference;
    if (amount) {
      await tx.insert(payments).values({
        orderId: order.id, method: input.paidWith, amount, status: amount > 0 ? "paid" : "refunded", receivedBy: actor.id, paidAt: new Date(),
      });
    }
    await settleBonus(tx, order, { difference: amount, bonusBack: exchange.bonusBack });
    await tx.update(exchanges).set({ status: "completed", staffId: actor.id, completedAt: new Date() }).where(eq(exchanges.id, exchangeId));
    await audit(tx, actor.id, "exchange_completed", "exchange", exchangeId, { orderId: order.id, amount, restocked: input.restock });
  });
}

// ---------------------------------------------------------------- Ko'rish

async function withItems<T extends { exchange: typeof exchanges.$inferSelect }>(rows: T[]) {
  const items = rows.length
    ? await db
        .select({ item: exchangeItems, sold: orderItems, label: variantLabel, newId: productVariants.id })
        .from(exchangeItems)
        .innerJoin(orderItems, eq(orderItems.id, exchangeItems.orderItemId))
        .leftJoin(productVariants, eq(productVariants.id, exchangeItems.newVariantId))
        .where(inArray(exchangeItems.exchangeId, rows.map((r) => r.exchange.id)))
        .orderBy(asc(exchangeItems.id))
    : [];
  return rows.map((r) => ({
    ...r,
    items: items
      .filter((i) => i.item.exchangeId === r.exchange.id)
      .map((i) => ({ ...i.item, sold: i.sold, newLabel: i.newId === null ? null : i.label ?? "" })),
  }));
}

const base = () =>
  db
    .select({
      exchange: exchanges, customer: orders.customerName, phone: orders.customerPhone, address: orders.address, store: stores.name,
    })
    .from(exchanges)
    .innerJoin(orders, eq(orders.id, exchanges.orderId))
    .innerJoin(stores, eq(stores.id, exchanges.storeId));

const visibleTo = (actor: Actor) => (isManager(actor) ? undefined : eq(exchanges.storeId, actor.storeId ?? 0));

export const listExchanges = async (actor: Actor, open: boolean) =>
  withItems(await base()
    .where(and(visibleTo(actor), open ? inArray(exchanges.status, ["requested", "approved"]) : undefined))
    .orderBy(desc(exchanges.id))
    .limit(200));

export async function getExchange(actor: Actor, id: number) {
  const [row] = await withItems(await base().where(and(eq(exchanges.id, id), visibleTo(actor))));
  if (!row) return null;
  const wanted = replacements(row.items.map((item) => ({ item })));
  const [free] = wanted.length
    ? await db
        .select({ qty: sql<number>`${stock.onHand} - ${stock.reserved}` })
        .from(stock)
        .where(and(eq(stock.storeId, row.exchange.storeId), eq(stock.variantId, wanted[0]!.variantId)))
    : [];
  return { ...row, free: free?.qty ?? 0 };
}

/** Buyurtma sahifasida ko'rinadigan so'rovlar */
export const orderExchanges = async (orderId: number) =>
  withItems(await base().where(eq(exchanges.orderId, orderId)).orderBy(desc(exchanges.id)));

/** Sof foyda: almashtirishdagi farq, qaytgan pul va sotuvga qaytgan tovar ham hisobda */
export async function orderProfit(orderId: number) {
  const [row] = await db
    .select({
      profit: sql<number>`${orders.itemsTotal} - ${orders.promoDiscount} - ${orders.bonusUsed}
        + (select coalesce(sum(e.price_difference), 0) from exchanges e where e.order_id = ${orders.id} and e.status = 'completed')
        - (select coalesce(sum(i.cost_total), 0) from order_items i where i.order_id = ${orders.id})
        + (select coalesce(sum(ei.returned_cost), 0) from exchange_items ei join exchanges e on e.id = ei.exchange_id where e.order_id = ${orders.id})`.mapWith(Number),
    })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .where(eq(orders.id, orderId));
  return row?.profit ?? null;
}

export async function countRequested(actor: Actor) {
  const [row] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(exchanges)
    .where(and(eq(exchanges.status, "requested"), visibleTo(actor)));
  return row!.n;
}

/** Buyurtmaning o'zidagi tovarlar: almashtirishda berilganlari alohida ko'rsatiladi */
export const ownItems = isNull(orderItems.exchangeId);
