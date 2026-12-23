import { and, asc, count, desc, eq, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  attributes, attributeValues, categories, deliveryZones, orderEvents, orderItems, orders, payments, products, productVariants, staff, stores, variantValues,
} from "@/db/schema";
import { normalizePhone, tashkentDay, type OrderStatus } from "@/lib/format";
import type { Actor } from "./actor";

/** Xodim ko'ra oladigan buyurtmalar: canSeeOrder bilan bir xil qoida, so'rov ko'rinishida */
function visibleTo(actor: Actor): SQL | undefined {
  if (actor.role === "seller") return eq(orders.storeId, actor.storeId!);
  if (actor.role === "courier") return eq(orders.courierId, actor.id);
  return undefined;
}

export const OPEN_STATUSES: OrderStatus[] = ["new", "confirmed", "picked", "in_transit", "ready", "failed"];
/** Yangi buyurtma shu vaqtdan ortiq kutsa, kechikkan hisoblanadi */
const LATE_MINUTES = 60;
const isLate = and(eq(orders.status, "new"), lt(orders.statusAt, sql`now() - make_interval(mins => ${LATE_MINUTES})`))!;

export async function listOrders(actor: Actor, filter: { status?: OrderStatus; query?: string }) {
  const query = filter.query?.trim();
  const phone = query ? normalizePhone(query) : null;
  const number = query && /^\d{1,9}$/.test(query) ? Number(query) : null;
  return db
    .select({
      id: orders.id, status: orders.status, createdAt: orders.createdAt, name: orders.customerName, phone: orders.customerPhone,
      deliveryType: orders.deliveryType, total: orders.total, store: stores.name, returnPending: orders.returnPending,
      late: sql<boolean>`${isLate}`,
      items: sql<string>`(select string_agg(i.product_name || case when i.variant_label <> '' then ' (' || i.variant_label || ')' else '' end || case when i.qty > 1 then ' × ' || i.qty else '' end, ', ' order by i.id) from order_items i where i.order_id = ${orders.id})`,
    })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .where(and(
      visibleTo(actor),
      filter.status ? eq(orders.status, filter.status) : undefined,
      query
        ? or(
            sql`strpos(lower(${orders.customerName}), lower(${query})) > 0`,
            phone ? eq(orders.customerPhone, phone) : undefined,
            number ? eq(orders.id, number) : undefined,
          )
        : undefined,
    ))
    .orderBy(desc(orders.id))
    .limit(200);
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
    .select({ order: orders, store: stores.name, zone: deliveryZones.name, courier: staff.fullName })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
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
      .where(eq(orderItems.orderId, id))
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

export async function getDashboard(actor: Actor) {
  const dayStart = new Date(`${tashkentDay()}T00:00:00+05:00`).toISOString();
  const today = sql`${orders.createdAt} >= ${dayStart}`;
  const [row] = await db
    .select({
      newOrders: sql<number>`count(*) filter (where ${orders.status} = 'new')`.mapWith(Number),
      late: sql<number>`count(*) filter (where ${isLate})`.mapWith(Number),
      open: sql<number>`count(*) filter (where ${inArray(orders.status, OPEN_STATUSES)})`.mapWith(Number),
      failed: sql<number>`count(*) filter (where ${orders.status} = 'failed' or ${orders.returnPending})`.mapWith(Number),
      todayOrders: sql<number>`count(*) filter (where ${today} and ${orders.status} <> 'cancelled')`.mapWith(Number),
      todayTotal: sql<number>`coalesce(sum(${orders.total}) filter (where ${today} and ${orders.status} <> 'cancelled'), 0)`.mapWith(Number),
    })
    .from(orders)
    .where(visibleTo(actor));
  return row!;
}

/** Kirim oynasi uchun barcha variantlar */
export async function listVariants() {
  const rows = await db
    .select({
      id: productVariants.id,
      product: products.name,
      category: categories.name,
      barcode: productVariants.barcode,
      label: sql<string | null>`(select string_agg(av.value, ', ' order by a.is_visual desc, a.id) from ${variantValues} vv join ${attributeValues} av on av.id = vv.value_id join ${attributes} a on a.id = vv.attribute_id where vv.variant_id = ${productVariants.id})`,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(productVariants.isActive, true))
    .orderBy(asc(products.name), asc(productVariants.sort), asc(productVariants.id));
  return rows.map((r) => ({ id: r.id, barcode: r.barcode, name: r.label ? `${r.product}: ${r.label}` : r.product, category: r.category }));
}
