import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

const KEY = "late-minutes";
const DEFAULT = 60;

/** Yangi buyurtma shu daqiqadan ortiq kutsa, kechikkan hisoblanadi. So'rov ichida ishlatiladi */
export const lateMinutesSql = sql`coalesce((select (value #>> '{}')::int from ${settings} where key = ${KEY}), ${DEFAULT}::int)`;

export async function getLateMinutes() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return typeof row?.value === "number" ? row.value : DEFAULT;
}

export async function saveLateMinutes(actor: Actor, raw: number) {
  requireOwner(actor);
  const message = "5 daqiqadan 1440 daqiqagacha (1 kun) yozing";
  const value = z.number({ error: message }).int().min(5, message).max(1440, message).parse(raw);
  const before = await getLateMinutes();
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  await audit(db, actor.id, "late_saved", "settings", KEY, withChanges(changed({ value: before }, { value }, { value: "Necha daqiqadan keyin" })));
}
