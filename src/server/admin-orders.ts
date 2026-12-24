import { and, asc, count, desc, eq, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  categories, deliveryZones, orderEvents, orderItems, orders, payments, products, productVariants, staff, stores,
  promoCodes,
} from "@/db/schema";
import { normalizePhone, type OrderStatus } from "@/lib/format";
import type { Actor } from "./actor";
import { ownItems } from "./exchanges";
import { lateMinutesSql } from "./lateness";
import { variantLabel, variantName } from "./variants";

/** Xodim ko'ra oladigan buyurtmalar: canSeeOrder bilan bir xil qoida, so'rov ko'rinishida */
export function visibleTo(actor: Actor): SQL | undefined {
  if (actor.role === "seller") return eq(orders.storeId, actor.storeId!);
  if (actor.role === "courier") return eq(orders.courierId, actor.id);
  return undefined;
}

export const OPEN_STATUSES: OrderStatus[] = ["new", "confirmed", "picked", "in_transit", "ready", "failed"];
export const isLate = and(eq(orders.status, "new"), lt(orders.statusAt, sql`now() - make_interval(mins => ${lateMinutesSql})`))!;

/** "Ko'ylak (Qizil, M) × 2, Shim (L)". So'rovda orders jadvali qatnashishi kerak */
export const listItems = sql<string>`(select string_agg(i.product_name || case when i.variant_label <> '' then ' (' || i.variant_label || ')' else '' end || case when i.qty > 1 then ' × ' || i.qty else '' end, ', ' order by i.id) from order_items i where i.order_id = ${orders.id} and i.exchange_id is null)`;

export type OrderFilter = { status?: OrderStatus; statuses?: OrderStatus[]; query?: string; storeId?: number; from?: string; customerId?: number; deliveryOnly?: boolean };

export async function listOrders(actor: Actor, filter: OrderFilter, limit = 200) {
  const query = filter.query?.trim();
  const phone = query ? normalizePhone(query) : null;
  const number = query && /^\d{1,9}$/.test(query) ? Number(query) : null;
  return db
    .select({
      id: orders.id, status: orders.status, createdAt: orders.createdAt, name: orders.customerName, phone: orders.customerPhone,
      deliveryType: orders.deliveryType, total: orders.total, store: stores.name, returnPending: orders.returnPending,
      late: sql<boolean>`${isLate}`,
      items: listItems,
      images: sql<string[]>`array(select i.image from order_items i where i.order_id = ${orders.id} and i.exchange_id is null and i.image is not null order by i.id limit 3)`,
      address: orders.address, statusAt: orders.statusAt, courier: staff.fullName, paymentMethod: orders.paymentMethod,
    })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .leftJoin(staff, eq(staff.id, orders.courierId))
    .where(and(
      visibleTo(actor),
      filter.status ? eq(orders.status, filter.status) : undefined,
      filter.statuses ? inArray(orders.status, filter.statuses) : undefined,
      filter.storeId ? eq(orders.storeId, filter.storeId) : undefined,
      filter.customerId ? eq(orders.customerId, filter.customerId) : undefined,
      filter.deliveryOnly ? eq(orders.deliveryType, "delivery") : undefined,
      filter.from ? sql`${orders.createdAt} >= ${`${filter.from}T00:00:00+05:00`}` : undefined,
      query
        ? or(
            sql`strpos(lower(${orders.customerName}), lower(${query})) > 0`,
            phone ? eq(orders.customerPhone, phone) : undefined,
            number ? eq(orders.id, number) : undefined,
            sql`exists(select 1 from order_items i where i.order_id = ${orders.id} and strpos(lower(i.product_name), lower(${query})) > 0)`,
          )
        : undefined,
    ))
    .orderBy(desc(orders.id))
    .limit(limit);
}

export async function countByStatus(actor: Actor) {
  const rows = await db
    .select({ status: orders.status, n: count() })
    .from(orders)
    .where(visibleTo(actor))
    .groupBy(orders.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<OrderStatus, number>>;
}

export async function getOrderForStaff(id: number) {
  const [row] = await db
    .select({ order: orders, store: stores.name, zone: deliveryZones.name, courier: staff.fullName, promo: promoCodes.code })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .leftJoin(promoCodes, eq(promoCodes.id, orders.promoId))
    .leftJoin(deliveryZones, eq(deliveryZones.id, orders.zoneId))
    .leftJoin(staff, eq(staff.id, orders.courierId))
    .where(eq(orders.id, id));
  if (!row) return null;
  const [items, events, paid] = await Promise.all([
    db
      .select({ item: orderItems, store: stores.name, barcode: productVariants.barcode })
      .from(orderItems)
      .innerJoin(stores, eq(stores.id, orderItems.storeId))
      .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(and(eq(orderItems.orderId, id), ownItems))
      .orderBy(asc(orderItems.id)),
    db
      .select({ event: orderEvents, staff: staff.fullName })
      .from(orderEvents)
      .leftJoin(staff, eq(staff.id, orderEvents.staffId))
      .where(eq(orderEvents.orderId, id))
      .orderBy(desc(orderEvents.id)),
    db.select().from(payments).where(eq(payments.orderId, id)).orderBy(asc(payments.id)),
  ]);
  return { ...row, items, events, payments: paid };
}

export const listCouriers = () =>
  db
    .select({ id: staff.id, name: staff.fullName })
    .from(staff)
    .where(and(eq(staff.role, "courier"), eq(staff.isActive, true)))
    .orderBy(asc(staff.fullName));

/** Kirim oynasi uchun barcha variantlar */
export async function listVariants() {
  const rows = await db
    .select({
      id: productVariants.id,
      product: products.name,
      category: categories.name,
      barcode: productVariants.barcode,
      label: variantLabel,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(productVariants.isActive, true))
    .orderBy(asc(products.name), asc(productVariants.sort), asc(productVariants.id));
  return rows.map((r) => ({ id: r.id, barcode: r.barcode, name: variantName(r.product, r.label), category: r.category }));
}
