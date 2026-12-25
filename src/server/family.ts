import { asc, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { familySets, products } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { need, type Actor } from "./actor";
import { getAllCards, inStock } from "./catalog";
import { changed, withChanges } from "./changes";
import { getTr } from "./i18n";
import { audit } from "./staff-auth";

export const listFamilySets = () => db.select().from(familySets).orderBy(asc(familySets.sort), asc(familySets.id));

/** Saytda: hamma tovari sotuvda bor to'plamlar. Bittasi tugasa, yarim to'plam ko'rsatilmaydi */
export const getFamilySets = cache(async () => {
  const [rows, cards, tr] = await Promise.all([db.select().from(familySets).where(eq(familySets.isActive, true)).orderBy(asc(familySets.sort), asc(familySets.id)), getAllCards(), getTr()]);
  return rows.flatMap((s) => {
    const own = s.productIds.flatMap((id) => { const all = cards.filter((c) => c.productId === id); return all.find(inStock) ?? []; });
    return own.length === s.productIds.length ? [{ id: s.id, title: tr(s.title), subtitle: tr(s.subtitle), image: s.image, cards: own }] : [];
  });
});
export type FamilySet = Awaited<ReturnType<typeof getFamilySets>>[number];

const schema = z.object({
  title: z.string().trim().min(2, "Nomini yozing").max(80), subtitle: z.string().trim().max(200), isActive: z.boolean(),
  productIds: z.array(z.number().int().positive()).min(2, "Kamida ikkita tovar tanlang").max(6, "Bitta to'plamda 6 tagacha tovar bo'ladi").refine((x) => new Set(x).size === x.length, "Bitta tovar ikki marta tanlangan"),
});

export async function saveFamilySet(actor: Actor, id: number | null, raw: z.input<typeof schema>, image: string | null) {
  need(actor, "sayt");
  const input = schema.parse(raw);
  const names = new Map((await db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, input.productIds))).map((p) => [p.id, p.name]));
  if (names.size !== input.productIds.length) throw new UserError("Tovar topilmadi");
  const values = { ...input, ...(image && { image }) };
  const [before] = id ? await db.select().from(familySets).where(eq(familySets.id, id)) : [];
  const [row] = id
    ? await db.update(familySets).set(values).where(eq(familySets.id, id)).returning({ id: familySets.id })
    : await db.insert(familySets).values(values).returning({ id: familySets.id });
  if (!row) throw new UserError("To'plam topilmadi");
  const inside = (ids: number[]) => ids.map((x) => names.get(x) ?? `#${x}`).join(", ");
  await audit(db, actor.id, "family_saved", "family", row.id, { name: input.title, ...withChanges(changed(before && { ...before, productIds: inside(before.productIds) }, { ...values, productIds: inside(values.productIds) }, {
    title: "Nomi", subtitle: "Qo'shimcha matn", isActive: "Saytda", image: ["Surat", "image"], productIds: "Ichidagi tovarlar",
  })) });
}

export async function deleteFamilySet(actor: Actor, id: number) {
  need(actor, "sayt");
  const [row] = await db.delete(familySets).where(eq(familySets.id, id)).returning({ title: familySets.title });
  if (!row) throw new UserError("To'plam topilmadi");
  await audit(db, actor.id, "family_deleted", "family", id, { name: row.title });
}
