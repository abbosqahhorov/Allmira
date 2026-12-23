import { eq } from "drizzle-orm";
import { db } from "@/db";
import { deliveryZones, exchanges, orders, stockCounts, stores, transfers } from "@/db/schema";
import { formatSom, PAYMENT_METHOD } from "@/lib/format";
import { listItems } from "./admin-orders";
import { notifyStaff } from "./telegram";

/** Mijozning telefoni va manzili guruhga yozilmaydi: ular havola orqali, login bilan ochiladi */
export async function alertNewOrder(token: string) {
  const [row] = await db
    .select({ order: orders, zone: deliveryZones.name, store: stores.name, items: listItems })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .leftJoin(deliveryZones, eq(deliveryZones.id, orders.zoneId))
    .where(eq(orders.token, token));
  if (!row) return;
  const { order } = row;
  await notifyStaff(
    [
      `Yangi buyurtma № ${order.id}, ${formatSom(order.total)}`,
      row.items,
      order.deliveryType === "pickup" ? `Olib ketadi: ${row.store}` : `Yetkazish: ${row.zone}`,
      `To'lov: ${PAYMENT_METHOD[order.paymentMethod]}`,
    ].join("\n"),
    `/boshqaruv/buyurtmalar/${order.id}`,
  );
}

export async function alertExchange(exchangeId: number) {
  const [row] = await db
    .select({ orderId: exchanges.orderId, store: stores.name })
    .from(exchanges)
    .innerJoin(stores, eq(stores.id, exchanges.storeId))
    .where(eq(exchanges.id, exchangeId));
  if (row) await notifyStaff(`Almashtirish so'rovi: buyurtma № ${row.orderId}, ${row.store}`, `/boshqaruv/almashtirish/${exchangeId}`);
}

export async function alertMissing(transferId: number, missing: number) {
  const [row] = await db
    .select({ store: stores.name })
    .from(transfers)
    .innerJoin(stores, eq(stores.id, transfers.toStoreId))
    .where(eq(transfers.id, transferId));
  if (row) await notifyStaff(`№ ${transferId} ko'chirishda ${missing} ta tovar kam keldi (${row.store})`, "/boshqaruv/kochirish");
}

export async function alertCount(countId: number) {
  const [row] = await db
    .select({ store: stores.name })
    .from(stockCounts)
    .innerJoin(stores, eq(stores.id, stockCounts.storeId))
    .where(eq(stockCounts.id, countId));
  if (row) await notifyStaff(`${row.store}: sanoq tugadi, tasdiqlash kerak`, `/boshqaruv/sanoq/${countId}`);
}
