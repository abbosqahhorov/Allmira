import { and, desc, eq, gt, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { exchanges, orderEvents, orders, priceHistory, productVariants, stockMovements } from "@/db/schema";
import { ORDER_STATUS, type ExchangeStatus } from "@/lib/format";
import type { PageKey } from "@/lib/i18n/pages";
import { getAllCards, type Card } from "./catalog";
import { getT } from "./i18n";

export type Notice = { id: string; kind: "order" | "price" | "stock"; title: string; text: string; href: string; image: string | null; at: string };

const DAYS = 30;
const MAX = 50;
const since = sql`now() - ${`${DAYS} days`}::interval`;

export const EXCHANGE_TITLE: Record<ExchangeStatus, PageKey> = {
  requested: "So'rovingiz ko'rib chiqilmoqda",
  approved: "So'rov tasdiqlandi",
  received: "Tovaringiz qabul qilindi",
  completed: "Almashtirish tugadi",
  rejected: "So'rov yopildi",
};

/** Buyurtma va almashtirish yangiliklari: shu qurilmadagi va kirgan xaridorning buyurtmalari */
async function orderNotices(tokens: string[], customerId: number | null): Promise<Notice[]> {
  if (!tokens.length && !customerId) return [];
  const t = await getT();
  const mine = or(tokens.length ? inArray(orders.token, tokens) : undefined, customerId ? eq(orders.customerId, customerId) : undefined);
  const [events, changes] = await Promise.all([
    // Buyurtmani xaridorning o'zi bergan, "yangi" holati xabar emas
    db.select({ id: orderEvents.id, status: orderEvents.status, at: orderEvents.createdAt, orderId: orders.id, token: orders.token })
      .from(orderEvents).innerJoin(orders, eq(orders.id, orderEvents.orderId))
      .where(and(mine, gt(orderEvents.createdAt, since), sql`${orderEvents.status} <> 'new'`)).orderBy(desc(orderEvents.id)).limit(MAX),
    db.select({ id: exchanges.id, status: exchanges.status, at: sql<Date>`coalesce(${exchanges.completedAt}, ${exchanges.createdAt})`.mapWith(exchanges.createdAt), orderId: orders.id, token: orders.token })
      .from(exchanges).innerJoin(orders, eq(orders.id, exchanges.orderId))
      .where(and(mine, gt(exchanges.createdAt, since))).orderBy(desc(exchanges.id)).limit(MAX),
  ]);
  const row = (id: string, x: { orderId: number; token: string; at: Date }, text: string): Notice =>
    ({ id, kind: "order", title: t("Buyurtma № {id}", { id: x.orderId }), text, href: `/buyurtma/${x.token}`, image: null, at: x.at.toISOString() });
  // Kuryer biriktirilganda ham holat qayta yoziladi: ketma-ket bir xil holat bitta xabar
  const steps = events.filter((e, i) => events.slice(i + 1).find((x) => x.orderId === e.orderId)?.status !== e.status);
  return [...steps.map((e) => row(`b${e.id}`, e, t(ORDER_STATUS[e.status]))), ...changes.map((e) => row(`a${e.id}-${e.status}`, e, t(EXCHANGE_TITLE[e.status])))];
}

/** Sevimlilardagi tovar arzonlashsa yoki tugagan razmeri qayta kelsa */
async function favoriteNotices(keys: string[]): Promise<Notice[]> {
  const cards = (await getAllCards()).filter((c) => keys.includes(c.key));
  const ids = cards.flatMap((c) => c.variants.map((v) => v.id));
  if (!ids.length) return [];
  const t = await getT();
  const [prices, arrivals] = await Promise.all([
    db.select({ variantId: priceHistory.variantId, was: sql<number>`least(${priceHistory.oldPrice}, ${priceHistory.oldSalePrice})`.mapWith(Number), at: sql<Date>`greatest(${priceHistory.createdAt}, ${priceHistory.saleFrom})`.mapWith(priceHistory.createdAt) })
      .from(priceHistory)
      .where(and(inArray(priceHistory.variantId, ids), isNotNull(priceHistory.oldPrice), gt(priceHistory.createdAt, since)))
      .orderBy(desc(priceHistory.id)),
    // Hamma do'kondagi qoldiq nol bo'lganda kelgan kirim. Tovarning birinchi kirimi hisobga olinmaydi
    db.execute<{ variant_id: number; at: string }>(sql`
      select variant_id, max(created_at) as at from (
        select m.variant_id, m.reason, m.delta, m.created_at,
          sum(m.delta) over (partition by m.variant_id order by m.created_at, m.id) as total,
          row_number() over (partition by m.variant_id order by m.created_at, m.id) as place
        from ${stockMovements} m join ${productVariants} v on v.id = m.variant_id
        where v.id in ${ids}
      ) x where reason = 'receipt' and total = delta and place > 1 and created_at > ${since} group by variant_id`),
  ]);
  const notice = (kind: "price" | "stock", c: Card, text: string, at: Date): Notice =>
    ({ id: `${kind}-${c.key}-${at.getTime()}`, kind, title: c.name, text, href: c.href, image: c.photos[0] ?? null, at: at.toISOString() });
  const cheapest = (c: Card) => c.variants.find((v) => v.price === c.price);
  return cards.flatMap((c) => {
    const drop = prices.find((p) => p.variantId === cheapest(c)?.id);
    const back = arrivals.rows.filter((a) => c.variants.some((v) => v.id === a.variant_id && v.available > 0));
    const sizes = c.variants.filter((v) => v.label && back.some((a) => a.variant_id === v.id)).map((v) => v.label);
    return [
      ...(drop && c.price < drop.was && drop.at <= new Date() ? [notice("price", c, t("Narxi tushdi: {was} edi, endi {now}", { was: t.som(drop.was), now: t.som(c.price) }), drop.at)] : []),
      ...(back.length ? [notice("stock", c, sizes.length ? t("Qayta keldi: {sizes} razmer", { sizes: sizes.join(", ") }) : t("Qayta sotuvga keldi"), new Date(Math.max(...back.map((a) => new Date(a.at).getTime()))))] : []),
    ];
  });
}

export async function listNotices(tokens: string[], customerId: number | null, favorites: string[]) {
  const lists = await Promise.all([orderNotices(tokens, customerId), favoriteNotices(favorites)]);
  return lists.flat().sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX);
}
