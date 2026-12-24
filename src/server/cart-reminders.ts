import { and, eq, gt, isNotNull, isNull, lt, notExists, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { customers, orders, pageViews, savedCarts, settings } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { tashkentDay } from "@/lib/format";
import { localPath } from "@/lib/i18n/core";
import type { Actor } from "./actor";
import { withChanges } from "./changes";
import { getClosing } from "./closed";
import { tFor, translatorFor } from "./i18n";
import { cartSchema, quoteCart } from "./orders";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";
import { sendToUser, shopLink } from "./telegram";

/** Savatda qolgan tovarni eslatish. Faqat Telegram orqali kabinetiga kirgan xaridorga, haftasiga ko'pi bilan bir marta */
const KEY = "cart_reminder";
const QUIET_HOURS = 3, FRESH_DAYS = 7, GAP_DAYS = 7, SHOWN = 3;
/** Eslatmadan keyin shuncha kun ichidagi buyurtma eslatma natijasi hisoblanadi */
const RESULT_DAYS = 3;

export async function getReminderOn() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return (row?.value as { on: boolean } | undefined)?.on ?? true;
}
export async function saveReminderOn(actor: Actor, on: boolean) {
  requireOwner(actor);
  const before = await getReminderOn(), value = { on };
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  await audit(db, actor.id, "reminder_saved", "settings", KEY, withChanges(before === on ? [] : [["Savat eslatmasi", before, on]]));
}

export async function saveCart(customerId: number, raw: z.input<typeof cartSchema>) {
  const items = cartSchema.parse(raw);
  await db.insert(savedCarts).values({ customerId, items }).onConflictDoUpdate({
    target: savedCarts.customerId, set: { items, updatedAt: sql`now()` },
    // Sahifa har ochilganda emas, savat haqiqatda o'zgargandagina
    setWhere: sql`${savedCarts.items} is distinct from ${JSON.stringify(items)}::jsonb`,
  });
}

const count = (page: string) => db.insert(pageViews).values({ day: tashkentDay(), page })
  .onConflictDoUpdate({ target: [pageViews.day, pageViews.page], set: { views: sql`${pageViews.views} + 1` } });
export const SENT = "eslatma:yuborildi", BOUGHT = "eslatma:oldi";

/** Buyurtma berildi: savat bo'shaydi, eslatmadan keyin bo'lsa, natijasi sanaladi */
export async function cartOrdered(token: string) {
  const [row] = await db.select({ cart: savedCarts }).from(orders).innerJoin(savedCarts, eq(savedCarts.customerId, orders.customerId)).where(eq(orders.token, token));
  if (!row) return;
  const { remindedAt, customerId } = row.cart;
  if (row.cart.items.length && remindedAt && remindedAt > new Date(Date.now() - RESULT_DAYS * 86_400_000)) await count(BOUGHT);
  await db.update(savedCarts).set({ items: [], updatedAt: new Date() }).where(eq(savedCarts.customerId, customerId));
}

/** Haqiqatan o'zgargan bo'lsa true */
export async function muteCart(who: { telegramId: string } | { id: number }, muted: boolean) {
  const mine = "id" in who ? eq(customers.id, who.id) : eq(customers.telegramId, who.telegramId);
  return (await db.update(customers).set({ cartMuted: muted }).where(mine).returning({ id: customers.id })).length > 0;
}

export async function remindCarts(): Promise<{ ok: boolean }> {
  if (!(await getReminderOn()) || await getClosing()) return { ok: true };
  const ago = (hours: number) => sql`now() - make_interval(hours => ${hours})`;
  const waiting = await db.select({ cart: savedCarts, telegramId: customers.telegramId, lang: customers.telegramLang }).from(savedCarts)
    .innerJoin(customers, eq(customers.id, savedCarts.customerId))
    .where(and(
      sql`jsonb_array_length(${savedCarts.items}) > 0`, isNotNull(customers.telegramId), eq(customers.telegramMuted, false), eq(customers.cartMuted, false),
      lt(savedCarts.updatedAt, ago(QUIET_HOURS)), gt(savedCarts.updatedAt, ago(FRESH_DAYS * 24)),
      or(isNull(savedCarts.remindedAt), and(lt(savedCarts.remindedAt, ago(GAP_DAYS * 24)), lt(savedCarts.remindedAt, savedCarts.updatedAt))),
      notExists(db.select({ one: sql`1` }).from(orders).where(and(eq(orders.customerId, savedCarts.customerId), gt(orders.createdAt, savedCarts.updatedAt)))),
    )).limit(500);
  let failed = 0;
  for (const { cart, telegramId, lang } of waiting) {
    const lines = (await quoteCart(cart.items)).filter((l) => l.available > 0);
    if (!lines.length) continue;
    const t = tFor(lang), tr = await translatorFor(lang);
    const names = lines.slice(0, SHOWN).map((l) => `${tr(l.productName)}, ${t.som(l.price)}`);
    if (lines.length > SHOWN) names.push(t("va yana {n} ta", { n: lines.length - SHOWN }));
    // Avval belgilanadi: ish yarmida uzilsa ham, hech kimga ikki marta bormaydi
    const mine = await db.update(savedCarts).set({ remindedAt: new Date(), reminders: sql`${savedCarts.reminders} + 1` })
      .where(and(eq(savedCarts.customerId, cart.customerId), eq(savedCarts.reminders, cart.reminders))).returning({ id: savedCarts.customerId });
    if (!mine.length) continue;
    try {
      const { line, extra } = await shopLink(t("Savatni ochish"), localPath(lang, "/savat"));
      await sendToUser(telegramId!, [t("Savatingizda tovar qoldi. Hali sotuvda bor:"), ...names, "", ...(line ? [line, ""] : []), t("Bunday eslatma kerak bo'lmasa: /eslatma_kerakmas")].join("\n"), extra);
      await count(SENT);
    } catch (error) {
      failed++;
      console.error("Savat eslatmasi ketmadi:", error instanceof UserError ? error.message : error);
    }
  }
  return { ok: !failed || failed < waiting.length };
}
