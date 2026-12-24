import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { customers, exchanges, orders, stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { ORDER_STATUS } from "@/lib/format";
import { localPath, type Lang } from "@/lib/i18n/core";
import { tFor } from "./i18n";
import { EXCHANGE_TITLE } from "./notices";
import { orderDevices, push } from "./push";
import { sendToUser, shopLink } from "./telegram";

/**
 * Buyurtma yangiliklari xaridorning Telegram'iga va xabar yoqilgan qurilmasiga. Telegram'ga faqat raqamini botda o'zi
 * tasdiqlagan xaridorga boradi, botda /stop yoki kabinetda to'xtatadi. Xabar ketmasa ham buyurtma saqlanib qoladi.
 */
const reader = { telegramId: customers.telegramId, lang: customers.telegramLang, muted: customers.telegramMuted };
type Reader = { telegramId: string | null; lang: Lang; muted: boolean };

type Lines = (t: ReturnType<typeof tFor>) => [title: string, ...more: (string | false | null)[]];

async function tell(to: Reader, order: { id: number; token: string }, lines: Lines) {
  await Promise.all([
    tellTelegram(to, order.token, lines),
    push(await orderDevices(order.id), (lang) => {
      const [title, ...more] = lines(tFor(lang));
      return { title, body: more.filter(Boolean).join("\n"), url: localPath(lang, `/buyurtma/${order.token}`), tag: `buyurtma-${order.id}` };
    }),
  ]);
}

async function tellTelegram(to: Reader, token: string, lines: Lines) {
  if (!to.telegramId || to.muted) return;
  try {
    const t = tFor(to.lang), { line, extra } = await shopLink(t("Buyurtmani ochish"), localPath(to.lang, `/buyurtma/${token}`));
    await sendToUser(to.telegramId, [...lines(t), line].filter(Boolean).join("\n"), extra);
  } catch (error) {
    // Botni yopib qo'ygan bo'lishi mumkin
    console.error("Xaridorga xabar ketmadi:", error instanceof UserError ? error.message : error);
  }
}

export async function tellOrder(by: { id: number } | { token: string }) {
  const [row] = await db.select({ order: orders, store: stores, reader }).from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId)).innerJoin(stores, eq(stores.id, orders.storeId))
    .where("id" in by ? eq(orders.id, by.id) : eq(orders.token, by.token));
  if (!row) return;
  const { order, store } = row, { status } = order;
  // Yig'ildi: xaridorga foydasi yo'q oraliq holat
  if (status === "picked") return;
  await tell(row.reader, order, (t) => [`${t("Buyurtma № {id}", { id: order.id })}. ${status === "new" ? t("Buyurtma qabul qilindi") : t(ORDER_STATUS[status])}`, ...({
    new: [t("Jami: {sum}", { sum: t.som(order.total) }), t("Operator tez orada qo'ng'iroq qiladi")],
    confirmed: [t("Do'kon tovarni yig'moqda")],
    in_transit: [t("Kuryer siz tomonga yo'lga chiqdi"), order.paymentMethod === "cash" && t("Jami: {sum}", { sum: t.som(order.total) })],
    ready: [t("Olib ketish kodi: {code}", { code: order.pickupCode ?? "" }), [store.name, store.address].filter(Boolean).join(", ")],
    delivered: [t("Xaridingiz uchun rahmat! Shu sahifada sharh yozishingiz yoki almashtirish so'rashingiz mumkin.")],
    failed: [t("Operator siz bilan bog'lanib, yangi kunni kelishadi.")],
    cancelled: [],
  } satisfies Record<typeof status, (string | false)[]>)[status]]);
}

export async function tellExchange(exchangeId: number) {
  const [row] = await db.select({ exchange: exchanges, order: orders, store: stores.name, reader }).from(exchanges)
    .innerJoin(orders, eq(orders.id, exchanges.orderId)).innerJoin(customers, eq(customers.id, orders.customerId)).innerJoin(stores, eq(stores.id, exchanges.storeId))
    .where(eq(exchanges.id, exchangeId));
  if (!row) return;
  const { exchange, order } = row;
  await tell(row.reader, order, (t) => [
    `${t("Buyurtma № {id}", { id: order.id })}. ${t(EXCHANGE_TITLE[exchange.status])}`,
    exchange.status === "approved" && (exchange.byCourier ? t("Kuryer kelish vaqtini operator aytadi.") : t("Tovarni do'konga olib keling: {place}.", { place: row.store })),
    exchange.status === "rejected" && exchange.note,
  ]);
}

/** Haqiqatan o'zgargan bo'lsa true */
export async function muteOrderNews(who: { telegramId: string } | { id: number }, muted: boolean) {
  const mine = "id" in who ? eq(customers.id, who.id) : eq(customers.telegramId, who.telegramId);
  return (await db.update(customers).set({ telegramMuted: muted }).where(and(mine, ne(customers.telegramMuted, muted))).returning({ id: customers.id })).length > 0;
}

/** on: xabar boradi, off: o'chirib qo'ygan, null: Telegram ulanmagan */
export async function orderNewsState(customerId: number) {
  const [row] = await db.select(reader).from(customers).where(eq(customers.id, customerId));
  return row?.telegramId ? (row.muted ? "off" as const : "on" as const) : null;
}
