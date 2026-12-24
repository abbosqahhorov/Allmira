import { eq } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { normalizePhone } from "@/lib/format";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

/** Saytda ko'rinadigan aloqa. Bo'sh maydon saytda chiqmaydi */
const KEY = "contacts";

const link = (hosts: string[], message: string) =>
  z.string().trim().max(200).transform((value, ctx) => {
    if (!value) return "";
    const url = URL.parse(/^https?:\/\//.test(value) ? value : `https://${value}`);
    if (!url || !hosts.includes(url.hostname.replace(/^www\./, "")) || url.pathname.length < 2) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return `https://${url.hostname}${url.pathname}`;
  });

const schema = z.object({
  telegram: link(["t.me", "telegram.me"], "Telegram kanal havolasi t.me/nomi ko'rinishida bo'lsin"),
  operator: link(["t.me", "telegram.me"], "Operator havolasi t.me/nomi ko'rinishida bo'lsin"),
  instagram: link(["instagram.com"], "Instagram havolasi instagram.com/nomi ko'rinishida bo'lsin"),
  phone: z.string().trim().transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (value && !phone) ctx.addIssue({ code: "custom", message: "Telefonni to'liq yozing: +998 90 123 45 67" });
    return phone ?? "";
  }),
});
export type Contacts = z.output<typeof schema>;

export const getContacts = cache(async (): Promise<Contacts> => {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return { telegram: "", operator: "", instagram: "", phone: "", ...(row?.value as Partial<Contacts> | undefined) };
});

export async function saveContacts(actor: Actor, raw: z.input<typeof schema>) {
  requireOwner(actor);
  const value = schema.parse(raw), before = await getContacts();
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  await audit(db, actor.id, "contacts_saved", "settings", KEY, withChanges(changed(before, value, { telegram: "Telegram kanal", operator: "Operator Telegrami", instagram: "Instagram", phone: "Telefon" })));
}
