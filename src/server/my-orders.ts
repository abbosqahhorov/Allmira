import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";

/** Shu qurilmadan berilgan buyurtmalar, kirgan xaridorda raqamiga yozilganlari ham */
export async function listMyOrders(tokens: string[], customerId: number | null) {
  if (!tokens.length && !customerId) return [];
  return db
    .select({
      token: orders.token, id: orders.id, status: orders.status, total: orders.total, createdAt: orders.createdAt, pickup: sql<boolean>`${orders.deliveryType} = 'pickup'`,
      items: sql<{ name: string; image: string | null }[]>`(
        select coalesce(json_agg(json_build_object('name', i.product_name, 'image', i.image) order by i.id), '[]'::json)
        from ${orderItems} i where i.order_id = orders.id and i.exchange_id is null
      )`,
    })
    .from(orders)
    .where(or(inArray(orders.token, tokens), customerId ? eq(orders.customerId, customerId) : undefined))
    .orderBy(desc(orders.id))
    .limit(100);
}
