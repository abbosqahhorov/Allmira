import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateEvents } from "@/db/schema";

export type Limit = { key: string; max: number; minutes: number };

/** Chegaradan o'tmagan bo'lsa true. Hisob bazada, shuning uchun bir nechta serverda ham bir xil */
export async function withinLimit({ key, max, minutes }: Limit) {
  const [row] = await db
    .select({ n: count() })
    .from(rateEvents)
    .where(and(eq(rateEvents.key, key), gt(rateEvents.createdAt, sql`now() - make_interval(mins => ${minutes})`)));
  return row!.n < max;
}

export async function recordEvent(...keys: string[]) {
  await db.insert(rateEvents).values(keys.map((key) => ({ key })));
}

export const clearEvents = (key: string) => db.delete(rateEvents).where(eq(rateEvents.key, key));

/**
 * Urinishni avval yozadi, keyin sanaydi: bir vaqtda yuborilgan yuzta so'rov ham chegaradan o'tmaydi.
 * Chegaradan oshsa null. Qaytgan funksiya urinishni o'chiradi: faqat xatolar sanaladigan joyda ish bitgach chaqiriladi.
 */
export async function claim(...limits: Limit[]): Promise<(() => Promise<void>) | null> {
  const rows = await db.insert(rateEvents).values(limits.map(({ key }) => ({ key }))).returning({ id: rateEvents.id });
  const release = async () => { await db.delete(rateEvents).where(inArray(rateEvents.id, rows.map((r) => r.id))); };
  const allowed = await Promise.all(limits.map((l) => withinLimit({ ...l, max: l.max + 1 })));
  if (!allowed.includes(false)) return release;
  await release();
  return null;
}
