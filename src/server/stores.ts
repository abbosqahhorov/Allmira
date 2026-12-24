import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

const schema = z.object({
  name: z.string().trim().min(2, "Do'kon nomini yozing").max(80),
  address: z.string().trim().max(200),
  landmark: z.string().trim().max(200),
  phone: z.string().trim().max(30),
  hours: z.string().trim().max(80),
  mapUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "Xarita havolasi https:// bilan boshlansin" })]),
});

const FIELDS = { name: "Nomi", address: "Manzil", landmark: "Mo'ljal", phone: "Telefon", hours: "Ish vaqti", mapUrl: "Xarita havolasi" };

export async function saveStore(actor: Actor, id: number, raw: z.input<typeof schema>) {
  requireOwner(actor);
  const value = schema.parse(raw);
  const [before] = await db.select().from(stores).where(eq(stores.id, id));
  const saved = await db.update(stores).set(value).where(eq(stores.id, id)).returning({ id: stores.id });
  if (!saved.length) throw new UserError("Do'kon topilmadi");
  await audit(db, actor.id, "store_saved", "stores", id, { name: value.name, ...withChanges(changed(before, value, FIELDS)) });
  return value.name;
}
