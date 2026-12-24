import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { deliveryZones, exchanges, orderItems, orders, stockCounts, stores, transfers } from "@/db/schema";
import { formatSom, PAYMENT_METHOD } from "@/lib/format";
import { listItems } from "./admin-orders";
import { LOW_STOCK, stockLevels } from "./attention";
import { pushStaff } from "./push";
import { notifyStaff } from "./telegram";
import { variantName } from "./variants";

/** Mijozning telefoni va manzili guruhga yozilmaydi: ular havola orqali, login bilan ochiladi */
export async function alertNewOrder(token: string) {
  const [row] = await db
    .select({ order: orders, zone: deliveryZones.name, store: stores.name, items: listItems })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .leftJoin(deliveryZones, eq(deliveryZones.id, orders.zoneId))
    .where(eq(orders.token, token));
  if (!row) return;
  const { order } = row, path = `/boshqaruv/buyurtmalar/${order.id}`;
  await Promise.all([pushStaff({ managers: true, storeId: order.storeId }, (t) => ({ title: t("Yangi buyurtma № {id}", { id: order.id }), body: `${t.som(order.total)}, ${row.store}` }), path), notifyStaff(
    [
      `Yangi buyurtma № ${order.id}, ${formatSom(order.total)}`,
      row.items,
      order.deliveryType === "pickup" ? `Olib ketadi: ${row.store}` : `Yetkazish: ${row.zone}`,
      `To'lov: ${PAYMENT_METHOD[order.paymentMethod]}`,
    ].join("\n"),
    path,
  )]);
}

export async function alertExchange(exchangeId: number) {
  const [row] = await db
    .select({ orderId: exchanges.orderId, store: stores.name, storeId: exchanges.storeId })
    .from(exchanges)
    .innerJoin(stores, eq(stores.id, exchanges.storeId))
    .where(eq(exchanges.id, exchangeId));
  if (!row) return;
  const path = `/boshqaruv/almashtirish/${exchangeId}`;
  await Promise.all([
    pushStaff({ managers: true, storeId: row.storeId }, (t) => ({ title: t("Almashtirish so'rovi"), body: `${t("Buyurtma № {id}", { id: row.orderId })}, ${row.store}` }), path),
    notifyStaff(`Almashtirish so'rovi: buyurtma № ${row.orderId}, ${row.store}`, path),
  ]);
}

/** Kuryerga: endi shu buyurtma uniki */
export async function alertCourier(orderId: number) {
  const [row] = await db.select({ courierId: orders.courierId, day: orders.deliveryDate, zone: deliveryZones.name }).from(orders)
    .leftJoin(deliveryZones, eq(deliveryZones.id, orders.zoneId)).where(eq(orders.id, orderId));
  if (row?.courierId) await pushStaff({ staffId: row.courierId }, (t) => ({
    title: t("Sizga buyurtma biriktirildi: № {id}", { id: orderId }), body: [row.zone, row.day && t.day(row.day)].filter(Boolean).join(", "),
  }), `/boshqaruv/buyurtmalar/${orderId}`);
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

/** Shu buyurtma tufayli kam qolgan yoki tugagan razmerlar. Oldindan kam bo'lgani qayta yozilmaydi */
export async function alertLowStock(token: string) {
  const lines = await db.select({ id: orderItems.variantId, qty: sql<number>`sum(${orderItems.qty})`.mapWith(Number) })
    .from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(eq(orders.token, token)).groupBy(orderItems.variantId);
  const crossed = (await stockLevels()).filter((v) => {
    const before = v.free + (lines.find((l) => l.id === v.id)?.qty ?? 0);
    return before !== v.free && ((v.free <= LOW_STOCK && before > LOW_STOCK) || (v.free <= 0 && before > 0));
  });
  if (!crossed.length) return;
  const path = `/boshqaruv/qoldiq?tur=${crossed.some((v) => v.free <= 0) ? "yoq" : "kam"}`;
  await Promise.all([pushStaff({ managers: true }, (t) => ({ title: t("Tovar tugayapti"), body: crossed.map((v) => `${variantName(v.name, v.label)}: ${v.free > 0 ? t("{n} ta qoldi", { n: v.free }) : t("tugadi")}`).join("\n") }), path), notifyStaff(
    ["Tovar tugayapti", ...crossed.map((v) => `${variantName(v.name, v.label)}: ${v.free > 0 ? `${v.free} ta qoldi` : "tugadi"}`)].join("\n"),
    path,
  )]);
}
