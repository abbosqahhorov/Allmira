import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { settings } from "@/db/schema";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

/** Texnik ishlar: sayt xaridorga yopiladi, boshqaruv ishlayveradi */
const KEY = "site-closed";
export const PASS_COOKIE = "allmira-ichkari";
type Saved = { on: boolean; until: string | null; pass: string };

export async function getClosing() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  const saved = row?.value as Saved | undefined;
  // Vaqti o'tsa, sayt o'zi ochiladi: egasi unutib qo'ysa ham savdo to'xtab qolmaydi
  if (!saved?.on || (saved.until && Date.parse(saved.until) <= Date.now())) return null;
  return { until: saved.until, pass: saved.pass };
}

/** Xaridorga yopiqmi. Yopgan egasi o'z brauzerida saytni ko'raveradi */
export const getClosedFor = cache(async () => {
  const closing = await getClosing();
  if (!closing) return null;
  return { until: closing.until, passed: (await cookies()).get(PASS_COOKIE)?.value === closing.pass };
});

const until = z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Vaqtni to'g'ri yozing");

/** Kirish kalitini qaytaradi: u egasining brauzerida saqlanadi */
export async function closeSite(actor: Actor, raw: string) {
  requireOwner(actor);
  const value = until.parse(raw);
  const time = value ? new Date(`${value}:00+05:00`) : null;
  z.boolean().refine(Boolean, "Tugash vaqti hozirdan keyin bo'lsin").parse(!time || time.getTime() > Date.now());
  const saved: Saved = { on: true, until: time?.toISOString() ?? null, pass: randomUUID() };
  await db.insert(settings).values({ key: KEY, value: saved }).onConflictDoUpdate({ target: settings.key, set: { value: saved } });
  await audit(db, actor.id, "site_closed", "settings", KEY);
  return saved.pass;
}

export async function openSite(actor: Actor) {
  requireOwner(actor);
  await db.delete(settings).where(eq(settings.key, KEY));
  await audit(db, actor.id, "site_opened", "settings", KEY);
}
