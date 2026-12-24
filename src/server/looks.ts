import { asc, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { looks, products } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

/** Tayyor obraz: bitta surat va undagi tovarlar. Bosh sahifada bittasi turadi */
export const listLooks = () => db.select().from(looks).orderBy(desc(looks.isActive), asc(looks.sort), desc(looks.id));
export const getLookForAdmin = async (id: number) => (await db.select().from(looks).where(eq(looks.id, id)))[0] ?? null;

const percent = z.number().min(0).max(100).transform((v) => Math.round(v * 10) / 10);
const lookSchema = z.object({
  title: z.string().trim().min(2, "Sarlavhasini yozing").max(80),
  subtitle: z.string().trim().max(200),
  points: z.array(z.object({ x: percent, y: percent, productId: z.number().int(), valueId: z.number().int().nullable() })).max(6, "Suratga 6 tagacha tovar belgilanadi"),
});

export async function saveLook(actor: Actor, id: number | null, raw: z.input<typeof lookSchema>, image: string | null) {
  requireOwner(actor);
  const input = lookSchema.parse(raw);
  if (!id && !image) throw new UserError("Obraz uchun surat tanlang");
  const ids = [...new Set(input.points.map((p) => p.productId))];
  if (ids.length !== input.points.length) throw new UserError("Bitta tovar ikki marta belgilangan");
  if (ids.length && (await db.select({ id: products.id }).from(products).where(inArray(products.id, ids))).length !== ids.length) throw new UserError("Tovar topilmadi");
  const values = { ...input, ...(image && { image }) };
  const [before] = id ? await db.select().from(looks).where(eq(looks.id, id)) : [];
  const [row] = id
    ? await db.update(looks).set(values).where(eq(looks.id, id)).returning({ id: looks.id })
    : await db.insert(looks).values({ ...values, image: image!, isActive: false }).returning({ id: looks.id });
  if (!row) throw new UserError("Obraz topilmadi");
  await audit(db, actor.id, "look_saved", "look", row.id, { name: input.title, ...withChanges(changed(before && { ...before, points: before.points.length }, { ...values, points: input.points.length }, { title: "Nomi", points: "Belgilangan tovarlar", image: ["Surat", "image"] })) });
  return row.id;
}

export async function showLook(actor: Actor, id: number, show: boolean) {
  requireOwner(actor);
  await db.transaction(async (tx) => {
    const [look] = await tx.select().from(looks).where(eq(looks.id, id)).for("update");
    if (!look) throw new UserError("Obraz topilmadi");
    if (show && !look.points.length) throw new UserError("Avval suratda kamida bitta tovarni belgilang");
    if (show) await tx.update(looks).set({ isActive: false }).where(ne(looks.id, id));
    await tx.update(looks).set({ isActive: show }).where(eq(looks.id, id));
    await audit(tx, actor.id, "look_saved", "look", id, { name: look.title, ...withChanges(changed(look, { isActive: show }, { isActive: "Saytda" })) });
  });
}

export async function deleteLook(actor: Actor, id: number) {
  requireOwner(actor);
  const [look] = await db.delete(looks).where(eq(looks.id, id)).returning({ title: looks.title });
  if (!look) throw new UserError("Obraz topilmadi");
  await audit(db, actor.id, "look_deleted", "look", id, { name: look.title });
}
