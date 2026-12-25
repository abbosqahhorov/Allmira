import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Executor, type Tx } from "@/db";
import { bonusEntries, customers, orders, settings, staff, type BonusKind } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { BONUS_DEFAULT, bonusFor, type BonusRules } from "@/lib/offers";
import { need, type Actor } from "./actor";
import { changed, withChanges } from "./changes";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

const KEY = "bonus";

export async function getBonusRules(ex: Executor = db): Promise<BonusRules> {
  const [row] = await ex.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return { ...BONUS_DEFAULT, ...(row?.value as Partial<BonusRules> | undefined) };
}

const rulesSchema = z.object({
  on: z.boolean(),
  percent: z.number({ error: "Foizni raqam bilan yozing" }).int().min(1, "Bonus foizi 1 dan 50 gacha bo'lsin").max(50, "Bonus foizi 1 dan 50 gacha bo'lsin"),
  share: z.number({ error: "Foizni raqam bilan yozing" }).int().min(1, "Bonusdan to'lanadigan ulush 1 dan 100 gacha bo'lsin").max(100, "Bonusdan to'lanadigan ulush 1 dan 100 gacha bo'lsin"),
  days: z.number({ error: "Kunni raqam bilan yozing" }).int().min(7, "Muddat 7 kundan 1000 kungacha bo'lsin").max(1000, "Muddat 7 kundan 1000 kungacha bo'lsin"),
  review: z.number({ error: "Bonusni raqam bilan yozing" }).int().min(0, "Sharh bonusi 0 dan 100 000 gacha bo'lsin").max(100_000, "Sharh bonusi 0 dan 100 000 gacha bo'lsin"),
});

export async function saveBonusRules(actor: Actor, raw: BonusRules) {
  requireOwner(actor);
  const value = rulesSchema.parse(raw), before = await getBonusRules();
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  await audit(db, actor.id, "bonus_rules_saved", "settings", KEY, withChanges(changed(before, value, {
    on: "Bonus tizimi", percent: "Xariddan bonus, %", share: "Bonusdan to'lanadigan ulush, %", days: "Bonus muddati, kun", review: "Suratli sharh uchun bonus",
  })));
}

const alive = and(gt(bonusEntries.left, 0), or(isNull(bonusEntries.expiresAt), gt(bonusEntries.expiresAt, sql`now()`)));

export async function bonusBalance(customerId: number, ex: Executor = db) {
  const [row] = await ex.select({ sum: sql<number>`coalesce(sum(${bonusEntries.left}), 0)`.mapWith(Number) }).from(bonusEntries).where(and(eq(bonusEntries.customerId, customerId), alive));
  return row!.sum;
}

type Entry = { customerId: number; orderId?: number | null; staffId?: number | null; note?: string };

export async function giveBonus(tx: Tx, kind: BonusKind, amount: number, entry: Entry) {
  if (amount <= 0) return;
  const { days } = await getBonusRules(tx);
  await tx.insert(bonusEntries).values({ ...entry, kind, amount, left: amount, expiresAt: sql`now() + make_interval(days => ${days})` });
}

/** Yetmasa, borini oladi va olganini qaytaradi. Mijoz qatori qulflanadi: ikki buyurtma bitta bonusni ikki marta sarflamaydi */
export async function takeBonus(tx: Tx, kind: BonusKind, amount: number, entry: Entry) {
  if (amount <= 0) return 0;
  await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, entry.customerId)).for("update");
  const lots = await tx.select().from(bonusEntries).where(and(eq(bonusEntries.customerId, entry.customerId), alive))
    .orderBy(sql`${bonusEntries.expiresAt} asc nulls last`, asc(bonusEntries.id));
  let rest = amount;
  for (const lot of lots) {
    const part = Math.min(rest, lot.left);
    if (!part) break;
    await tx.update(bonusEntries).set({ left: lot.left - part }).where(eq(bonusEntries.id, lot.id));
    rest -= part;
  }
  const taken = amount - rest;
  if (taken) await tx.insert(bonusEntries).values({ ...entry, kind, amount: -taken });
  return taken;
}

type OrderRow = Pick<typeof orders.$inferSelect, "id" | "customerId" | "itemsTotal" | "promoDiscount" | "bonusUsed">;
const paidFor = (o: OrderRow) => o.itemsTotal - o.promoDiscount - o.bonusUsed;

/** Topshirilganda: pul bilan to'langan tovarlardan. Yetkazish puli va bonusning o'zi hisobga kirmaydi */
export const earnBonus = async (tx: Tx, order: OrderRow) =>
  giveBonus(tx, "earn", bonusFor(await getBonusRules(tx), paidFor(order)), { customerId: order.customerId, orderId: order.id });
export const returnBonus = (tx: Tx, order: OrderRow) =>
  giveBonus(tx, "back", order.bonusUsed, { customerId: order.customerId, orderId: order.id });

/** Almashtirish tugaganda: sarflangan bonus qaytadi, qaytgan pul uchun berilgan bonus olib qo'yiladi */
export async function settleBonus(tx: Tx, order: OrderRow, { difference, bonusBack }: { difference: number; bonusBack: number }) {
  const entry = { customerId: order.customerId, orderId: order.id };
  await giveBonus(tx, "back", bonusBack, entry);
  if (difference > 0) return giveBonus(tx, "earn", bonusFor(await getBonusRules(tx), difference), entry);
  const [earned] = await tx.select({ sum: sql<number>`coalesce(sum(${bonusEntries.amount}), 0)`.mapWith(Number) }).from(bonusEntries)
    .where(and(eq(bonusEntries.orderId, order.id), eq(bonusEntries.kind, "earn")));
  const paid = paidFor(order);
  if (paid > 0) await takeBonus(tx, "reverse", Math.floor((earned!.sum * Math.min(paid, -difference)) / paid), entry);
}

export async function changeBonus(actor: Actor, customerId: number, amount: number, note: string) {
  need(actor, "bonus");
  const reason = note.trim().slice(0, 200);
  if (!reason) throw new UserError("Sababini yozing");
  if (!Number.isSafeInteger(amount) || !amount || Math.abs(amount) > 10_000_000) throw new UserError("Bonus 1 dan 10 000 000 gacha bo'lsin");
  await db.transaction(async (tx) => {
    const [customer] = await tx.select({ name: customers.name, phone: customers.phone }).from(customers).where(eq(customers.id, customerId)).for("update");
    if (!customer) throw new UserError("Mijoz topilmadi");
    const entry = { customerId, staffId: actor.id, note: reason };
    const balance = await bonusBalance(customerId, tx);
    if (-amount > balance) throw new UserError("Mijozda buncha bonus yo'q");
    if (amount > 0) await giveBonus(tx, "manual", amount, entry); else await takeBonus(tx, "manual", -amount, entry);
    await audit(tx, actor.id, "bonus_changed", "customer", customerId, { name: customer.name || customer.phone, bonus: amount, note: reason });
  });
}

export const BONUS_KIND = {
  earn: "Xarid uchun berildi", spend: "Buyurtmada ishlatildi", back: "Buyurtmadan qaytdi", reverse: "Tovar qaytarilgani uchun olindi", manual: "Do'kon o'zgartirdi", review: "Suratli sharh uchun berildi",
} as const satisfies Record<BonusKind, string>;

export async function bonusHistory(customerId: number, limit = 50) {
  return db.select({ entry: bonusEntries, staff: staff.fullName }).from(bonusEntries).leftJoin(staff, eq(staff.id, bonusEntries.staffId))
    .where(eq(bonusEntries.customerId, customerId)).orderBy(desc(bonusEntries.id)).limit(limit);
}

/** Eng yaqin kuyadigan ulush */
export async function nextExpiry(customerId: number) {
  const [lot] = await db.select({ left: bonusEntries.left, at: bonusEntries.expiresAt }).from(bonusEntries)
    .where(and(eq(bonusEntries.customerId, customerId), alive)).orderBy(sql`${bonusEntries.expiresAt} asc nulls last`).limit(1);
  return lot?.at ? { left: lot.left, at: lot.at } : null;
}
