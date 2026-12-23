import { and, count, eq, gt, sql } from "drizzle-orm";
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
