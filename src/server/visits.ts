import { createHmac, randomBytes } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { pageViews, products, productVariants, rateEvents, searches, settings, visits } from "@/db/schema";
import { deviceKind, isBot, type Device } from "@/lib/device";
import { addDays, tashkentDay } from "@/lib/format";
import { splitPath } from "@/lib/i18n/core";
import { recordEvent, withinLimit } from "./limits";
import type { Period } from "./reports";

/** Shu sahifalar sanaladi. Boshqa manzil kelsa, yozilmaydi: ro'yxat begona manzillar bilan to'lib ketmaydi */
export const PAGES: Record<string, string> = {
  "/": "Bosh sahifa", "/katalog": "Katalog", "/yangi": "Yangi kelganlar", "/chegirmalar": "Chegirmalar", "/toplamlar": "To'plamlar", "/sovgalar": "Sovg'alar", "/ona-bola": "Ona-bola to'plamlari", "/qidiruv": "Qidiruv", "/surat": "Surat bilan qidirish", "/savat": "Savat", "/buyurtma": "Buyurtma berish",
  "/sevimlilar": "Sevimlilar", "/kuzatish": "Buyurtmani topish", "/kabinet": "Kabinet", "/dokonlar": "Do'konlar", "/yetkazish": "Yetkazish va to'lov", "/almashtirish": "Almashtirish", "/razmerlar": "Razmer jadvali",
  "/savollar": "Savollar", "/parvarish": "Kiyimni parvarish qilish", "/aloqa": "Aloqa", "/haqimizda": "Biz haqimizda", "/ish": "Ish joylari",
};
const SOURCES: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)(t\.me|telegram\.org)$/, "Telegram"], [/(^|\.)google\./, "Google"], [/(^|\.)(yandex\.|ya\.ru$)/, "Yandex"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "Facebook"], [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"], [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)(chatgpt\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/, "AI yordamchi"], [/^mini\.t\.me$/, "Telegram do'koni"],
];
/** Qayerdan kelgani: faqat sayt nomi, to'liq manzil saqlanmaydi */
export function sourceOf(referrer: string, ownHost: string) {
  let host = "";
  try { host = new URL(referrer).hostname; } catch { /* havolasiz kirgan */ }
  if (!host || host === ownHost) return "To'g'ridan-to'g'ri";
  return (SOURCES.findLast(([pattern]) => pattern.test(host)) ?? [null, "Boshqa saytlar"])[1];
}

const KEY = "visit-salt";
const KEEP_DAYS = 400;
let known: { day: string; salt: string } | null = null;

/** Har kuni yangi maxfiy son. Eskisi ustidan yoziladi, shuning uchun kechagi izlarni endi hech kim bog'lay olmaydi */
async function saltOf(day: string) {
  if (known?.day === day) return known.salt;
  const value = { day, salt: randomBytes(24).toString("base64url") };
  const [made] = await db.insert(settings).values({ key: KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value }, setWhere: sql`${settings.value}->>'day' < ${day}` }).returning();
  const row = made ?? (await db.select().from(settings).where(eq(settings.key, KEY)))[0]!;
  if (made) await Promise.all([
    // Kirish va buyurtma chegaralari bir kundan uzoqqa qaramaydi, eski urinishlar IP manzili bilan o'chadi
    db.delete(rateEvents).where(lt(rateEvents.createdAt, sql`now() - interval '2 days'`)),
    db.delete(visits).where(lt(visits.day, addDays(day, -KEEP_DAYS))),
    db.delete(searches).where(lt(searches.day, addDays(day, -KEEP_DAYS))),
    db.delete(pageViews).where(lt(pageViews.day, addDays(day, -KEEP_DAYS))),
  ]);
  known = row.value as { day: string; salt: string };
  return known.salt;
}

async function pageOf(path: string) {
  const slug = path.match(/^\/tovar\/([a-z0-9-]{1,200})$/)?.[1];
  if (slug) {
    const [product] = await db.select({ id: products.id }).from(products).where(and(eq(products.slug, slug), eq(products.status, "active")));
    return product ? `tovar:${product.id}` : null;
  }
  const section = path.startsWith("/katalog/") ? "/katalog" : path.startsWith("/toplam/") ? "/toplamlar" : path.startsWith("/kabinet/") ? "/kabinet" : path;
  return Object.hasOwn(PAGES, section) ? section : null;
}

/** Shu odamning bugungi izi. IP manzilining o'zi hech qayerga yozilmaydi */
async function visitorOf({ ip, userAgent }: Visitor) {
  const day = tashkentDay();
  const salt = await saltOf(day);
  const trace = (text: string) => createHmac("sha256", salt).update(text).digest("base64url").slice(0, 22);
  const visitor = trace(`${ip}|${userAgent}`);
  return { day, visitor, address: trace(ip), mine: and(eq(visits.day, day), eq(visits.visitor, visitor)) };
}
type Visitor = { ip: string; userAgent: string };

const addView = (day: string, page: string) =>
  db.insert(pageViews).values({ day, page }).onConflictDoUpdate({ target: [pageViews.day, pageViews.page], set: { views: sql`${pageViews.views} + 1` } });

export async function recordVisit(input: { path: string; referrer: string; host: string; ip: string; userAgent: string }) {
  if (isBot(input.userAgent)) return;
  const { lang, path } = splitPath(input.path);
  const page = await pageOf(path);
  if (!page) return;
  const { day, visitor, address, mine } = await visitorOf(input);
  const step = { ...(page.startsWith("tovar:") && { sawProduct: true }), ...(page === "/buyurtma" && { sawCheckout: true }) };
  const again = await db.update(visits).set({ pages: sql`${visits.pages} + 1`, ...step }).where(and(mine, lt(visits.pages, 300))).returning({ pages: visits.pages });
  if (!again.length) {
    // Bitta manzildan soxta tashriflar bilan bazani to'ldirib bo'lmaydi
    const key = `visit:${address}`;
    if (await db.$count(visits, mine) || !(await withinLimit({ key, max: 200, minutes: 1440 }))) return;
    await recordEvent(key);
    await db.insert(visits).values({ day, visitor, device: deviceKind(input.userAgent), lang, source: sourceOf(input.referrer, input.host), ...step }).onConflictDoNothing();
  }
  await addView(day, page);
}

/** Savatga yoki sevimlilarga qo'shildi. Bir odam kuniga ko'pi bilan 50 marta sanaladi */
export async function recordInterest(input: Visitor & { kind: "cart"; variantId: number } | Visitor & { kind: "like"; productId: number }) {
  if (isBot(input.userAgent)) return;
  const found = input.kind === "cart"
    ? await db.select({ id: productVariants.productId }).from(productVariants).where(eq(productVariants.id, input.variantId))
    : await db.select({ id: products.id }).from(products).where(and(eq(products.id, input.productId), eq(products.status, "active")));
  if (!found[0]) return;
  const { day, mine } = await visitorOf(input);
  const limit = and(mine, lt(visits.carts, 50), lt(visits.likes, 50));
  const known = await db.update(visits).set(input.kind === "cart" ? { carts: sql`${visits.carts} + 1` } : { likes: sql`${visits.likes} + 1` }).where(limit).returning({ day: visits.day });
  if (known.length) await addView(day, `${input.kind === "cart" ? "savatga" : "sevimli"}:${found[0].id}`);
}

/** Qidirilgan so'z. Telefon raqami yoki pochtaga o'xshagan yozuv saqlanmaydi */
export async function recordSearch(input: Visitor & { query: string; found: boolean }) {
  const query = input.query.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
  if (isBot(input.userAgent) || query.length < 2 || query.includes("@") || query.replace(/\D/g, "").length > 5) return;
  const { day, mine } = await visitorOf(input);
  const known = await db.update(visits).set({ searches: sql`${visits.searches} + 1` }).where(and(mine, lt(visits.searches, 40))).returning({ day: visits.day });
  if (!known.length) return;
  const missed = input.found ? 0 : 1;
  await db.insert(searches).values({ day, query, missed })
    .onConflictDoUpdate({ target: [searches.day, searches.query], set: { times: sql`${searches.times} + 1`, missed: sql`${searches.missed} + ${missed}` } });
}

/** Buyurtma ochildi. Qaysi buyurtma ekani yozilmaydi, faqat soni */
export async function recordOrdered(input: Visitor) {
  const { mine } = await visitorOf(input);
  await db.update(visits).set({ orders: sql`${visits.orders} + 1`, sawCheckout: true }).where(mine);
}

// ---------------------------------------------------------------- Hisobot

export async function visitReport({ from, to }: Period) {
  const range = sql`day between ${from}::date and ${to}::date`;
  const start = `${from}T00:00:00+05:00`, end = `${addDays(to, 1)}T00:00:00+05:00`;
  const by = (column: "device" | "lang" | "source") =>
    db.execute<{ name: string; n: string; ordered: string }>(sql`select ${sql.raw(column)} as name, count(*) n, count(*) filter (where orders > 0) ordered from visits where ${range} group by 1 order by 2 desc limit 10`)
      .then((r) => r.rows.map((x) => ({ name: x.name, value: Number(x.n), ordered: Number(x.ordered) })));
  const [days, device, lang, source, pages, viewed, [orders], [steps], words] = await Promise.all([
    db.execute<{ day: string; n: string; pages: string }>(sql`select to_char(day, 'YYYY-MM-DD') as day, count(*) n, sum(pages) pages from visits where ${range} group by 1`),
    by("device"), by("lang"), by("source"),
    db.execute<{ page: string; n: string }>(sql`select page, sum(views) n from page_views where ${range} and page like '/%' group by 1 order by 2 desc limit 10`),
    db.execute<{ id: number; name: string; n: string; carts: string; likes: string; orders: string }>(sql`
      select p.id, p.name, sum(w.views) filter (where w.page like 'tovar:%') n,
        coalesce(sum(w.views) filter (where w.page like 'savatga:%'), 0) carts, coalesce(sum(w.views) filter (where w.page like 'sevimli:%'), 0) likes,
        (select count(distinct o.id) from order_items i join orders o on o.id = i.order_id join product_variants v on v.id = i.variant_id
          where v.product_id = p.id and o.status <> 'cancelled' and i.exchange_id is null and o.created_at >= ${start}::timestamptz and o.created_at < ${end}::timestamptz) orders
      from page_views w join products p on w.page in ('tovar:' || p.id, 'savatga:' || p.id, 'sevimli:' || p.id) where ${range} group by p.id order by 3 desc nulls last, p.id limit 15`),
    db.execute<{ n: string }>(sql`select count(*) n from orders where source = 'site' and status <> 'cancelled' and created_at >= ${start}::timestamptz and created_at < ${end}::timestamptz`).then((r) => r.rows),
    db.execute<{ saw: string; cart: string; checkout: string; ordered: string }>(sql`
      select count(*) filter (where saw_product) saw, count(*) filter (where carts > 0) cart, count(*) filter (where saw_checkout) checkout, count(*) filter (where orders > 0) ordered
      from visits where ${range}`).then((r) => r.rows),
    db.execute<{ query: string; n: string; missed: string }>(sql`select query, sum(times) n, sum(missed) missed from searches where ${range} group by 1 order by 2 desc, 1 limit 200`),
  ]);
  const queries = words.rows.map((w) => ({ query: w.query, times: Number(w.n), missed: Number(w.missed) }));
  const list = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const row = days.rows.find((d) => d.day === day);
    list.push({ day, visitors: Number(row?.n ?? 0), pages: Number(row?.pages ?? 0) });
  }
  return {
    days: list, visitors: list.reduce((a, d) => a + d.visitors, 0), pages: list.reduce((a, d) => a + d.pages, 0), orders: Number(orders!.n),
    devices: device as { name: Device; value: number; ordered: number }[], languages: lang, sources: source,
    steps: { product: Number(steps!.saw), cart: Number(steps!.cart), checkout: Number(steps!.checkout), ordered: Number(steps!.ordered) },
    words: queries, searches: queries.slice(0, 15), missed: queries.filter((q) => q.missed > 0).sort((a, b) => b.missed - a.missed).slice(0, 15),
    top: pages.rows.map((p) => ({ name: PAGES[p.page] ?? p.page, value: Number(p.n) })),
    products: viewed.rows.map((p) => ({ id: p.id, name: p.name, views: Number(p.n ?? 0), carts: Number(p.carts), likes: Number(p.likes), orders: Number(p.orders) })),
  };
}
