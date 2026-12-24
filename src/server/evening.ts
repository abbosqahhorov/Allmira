import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { settings, staff, staffChallenges } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { addDays, tashkentDay } from "@/lib/format";
import type { Lang } from "@/lib/i18n/core";
import type { Actor } from "./actor";
import { LOW_STOCK, stockLevels } from "./attention";
import { listCourierCash } from "./cash";
import { requireOwner } from "./products";
import { between, ledger, rows, salesByDay } from "./reports";
import { audit, hashToken, newChallenge } from "./staff-auth";
import { staffTFor } from "./staff-i18n";
import { loginBot, sendToUser } from "./telegram";

/** Kechki hisobot. Savdo puli guruhga yozilmaydi: faqat shaxsiy Telegram'ini ulagan egasiga boradi */
const KEY = "evening";
const TOP = 3;

async function collect(day: string) {
  const today = { from: day, to: day };
  const [sales, stores, [fresh], [open], top, levels, cash] = await Promise.all([
    salesByDay({ from: addDays(day, -7), to: day }),
    rows<{ name: string; revenue: string }>(sql`select s.name, sum(l.revenue) as revenue from ${ledger} l join stores s on s.id = l.store_id where ${between(sql`l.at`, today)} group by s.id order by 2 desc`),
    rows<{ n: string; total: string; cancelled: string }>(sql`
      select count(*) as n, coalesce(sum(total), 0) as total,
        (select count(*) from orders where status = 'cancelled' and ${between(sql`status_at`, today)}) as cancelled
      from orders where ${between(sql`created_at`, today)}`),
    rows<{ waiting: string; moving: string }>(sql`
      select count(*) filter (where status = 'new') as waiting, count(*) filter (where status in ('confirmed', 'picked', 'in_transit', 'ready')) as moving from orders`),
    rows<{ name: string; qty: string }>(sql`
      select i.product_name as name, sum(i.qty) as qty from order_items i join orders o on o.id = i.order_id
      where o.status = 'delivered' and i.exchange_id is null and ${between(sql`o.status_at`, today)} group by 1 order by 2 desc, 1 limit ${TOP}`),
    stockLevels(),
    listCourierCash(),
  ]);
  return {
    day, sold: sales.at(-1)!, yesterday: sales.at(-2)!.revenue, weekAgo: sales[0]!.revenue,
    stores: stores.map((s) => ({ name: s.name, revenue: Number(s.revenue) })),
    fresh: Number(fresh!.n), freshTotal: Number(fresh!.total), cancelled: Number(fresh!.cancelled), waiting: Number(open!.waiting), moving: Number(open!.moving),
    top: top.map((p) => ({ name: p.name, qty: Number(p.qty) })),
    out: levels.filter((v) => v.free <= 0).length, low: levels.filter((v) => v.free > 0 && v.free <= LOW_STOCK).length,
    cash: cash.reduce((sum, c) => sum + Math.max(0, c.owes), 0),
  };
}

export function eveningText(r: Awaited<ReturnType<typeof collect>>, lang: Lang) {
  const t = staffTFor(lang);
  const blocks = [
    [t("Kechki hisobot, {day}", { day: t.day(r.day) })],
    [
      t("Savdo: {sum}, {n} ta buyurtma", { sum: t.som(r.sold.revenue), n: r.sold.orders }),
      t("Kecha: {sum}", { sum: t.som(r.yesterday) }),
      t("O'tgan hafta shu kuni: {sum}", { sum: t.som(r.weekAgo) }),
      ...(r.stores.length > 1 ? r.stores.map((s) => `${s.name}: ${t.som(s.revenue)}`) : []),
    ],
    r.top.length ? [t("Ko'p sotilgani:"), ...r.top.map((p) => `${p.name}, ${t("{n} ta", { n: p.qty })}`)] : [],
    [
      t("Bugun tushgan: {n} ta buyurtma, {sum}", { n: r.fresh, sum: t.som(r.freshTotal) }),
      r.cancelled > 0 && t("Bekor qilingan: {n} ta", { n: r.cancelled }),
      r.waiting > 0 && t("Tasdiqlashni kutmoqda: {n} ta", { n: r.waiting }),
      r.moving > 0 && t("Yig'ilmoqda yoki yo'lda: {n} ta", { n: r.moving }),
      r.cash > 0 && t("Kuryerlardagi pul: {sum}", { sum: t.som(r.cash) }),
      r.out + r.low > 0 && t("Tugagan razmerlar: {out} ta, tugayotgani: {low} ta", { out: r.out, low: r.low }),
    ],
    [new URL("/boshqaruv/hisobot", process.env.SITE_URL ?? "http://localhost:3000").href],
  ];
  return blocks.map((lines) => lines.filter(Boolean).join("\n")).filter(Boolean).join("\n\n");
}

const readers = (staffId?: number) => db.select({ id: staff.id, chat: staff.telegramChatId, lang: staff.lang }).from(staff)
  .where(and(eq(staff.role, "owner"), eq(staff.isActive, true), isNotNull(staff.telegramChatId), staffId ? eq(staff.id, staffId) : undefined));

/** Cron bir kunda ikki marta chaqirsa ham hisobot bir marta ketadi */
export async function sendEvening(): Promise<{ ok: boolean }> {
  const people = await readers();
  if (!people.length) return { ok: true };
  const day = tashkentDay(), value = { day };
  const mine = await db.insert(settings).values({ key: KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value }, setWhere: sql`${settings.value}->>'day' is distinct from ${day}` }).returning({ key: settings.key });
  if (!mine.length) return { ok: true };
  const report = await collect(day);
  const results = await Promise.allSettled(people.map((p) => sendToUser(p.chat!, eveningText(report, p.lang))));
  for (const r of results) if (r.status === "rejected") console.error("Kechki hisobot ketmadi:", r.reason instanceof UserError ? r.reason.message : r.reason);
  const ok = results.some((r) => r.status === "fulfilled");
  if (!ok) await db.delete(settings).where(eq(settings.key, KEY));
  return { ok };
}

/** Egasi sinab ko'rishi uchun: faqat o'ziga */
export async function sendEveningNow(actor: Actor) {
  requireOwner(actor);
  const [me] = await readers(actor.id);
  if (!me) throw new UserError("Avval shaxsiy Telegram'ingizni ulang");
  await sendToUser(me.chat!, eveningText(await collect(tashkentDay()), me.lang));
}

export const eveningLinked = async (staffId: number) => (await readers(staffId)).length > 0;

/** Bot havolasi. Uni ochib "Start" bosgan odamning suhbati ulanadi, 10 daqiqa va bir marta ishlaydi */
export async function eveningLink(actor: Actor) {
  requireOwner(actor);
  const bot = await loginBot();
  if (!bot) throw new UserError("Avval bot kalitini kiriting");
  return `https://t.me/${bot}?start=x_${await newChallenge(actor.id, "telegram")}`;
}

export async function linkOwner(telegramId: string, code: string) {
  const [used] = await db.delete(staffChallenges)
    .where(and(eq(staffChallenges.tokenHash, hashToken(code)), eq(staffChallenges.kind, "telegram"), gt(staffChallenges.expiresAt, sql`now()`))).returning();
  const [owner] = used ? await db.update(staff).set({ telegramChatId: telegramId })
    .where(and(eq(staff.id, used.staffId), eq(staff.role, "owner"), eq(staff.isActive, true))).returning({ id: staff.id, lang: staff.lang }) : [];
  if (!owner) return sendToUser(telegramId, "Bu havola eskirgan. Boshqaruvdagi Sozlamalar sahifasida qaytadan bosing.");
  await audit(db, owner.id, "evening_on", "settings", "telegram");
  await sendToUser(telegramId, staffTFor(owner.lang)("Ulandi. Kechki hisobot har kuni soat 21:00 dan keyin shu yerga keladi."));
}

export async function unlinkOwner(actor: Actor) {
  requireOwner(actor);
  await db.update(staff).set({ telegramChatId: null }).where(eq(staff.id, actor.id));
  await audit(db, actor.id, "evening_off", "settings", "telegram");
}
