import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attributes, attributeValues, brands, categories, categoryAttributes, products } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { isMeasure, MEASURES, type Measure } from "@/lib/product-details";
import { swatchFor } from "@/lib/swatches";
import { changed, withChanges } from "./changes";
import { need, type Actor } from "./actor";
import { isUniqueViolation } from "./products";
import { audit } from "./staff-auth";

/** Bir xil nom ikkinchi marta yozilsa, bazaning xatosi o'rniga tushunarli gap chiqadi */
async function unique<T>(message: string, work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError(message);
    throw error;
  }
}

// ---------------------------------------------------------------- Xususiyat va qiymatlar

export async function listAttributes() {
  const [rows, values] = await Promise.all([
    db
      .select({
        a: attributes,
        categories: sql<number>`(select count(*) from ${categoryAttributes} ca where ca.attribute_id = attributes.id)`.mapWith(Number),
      })
      .from(attributes)
      .orderBy(sql`${attributes.isVisual} desc`, asc(attributes.id)),
    db
      .select({
        id: attributeValues.id, attributeId: attributeValues.attributeId, value: attributeValues.value, swatch: attributeValues.swatch,
        products: sql<number>`(select count(distinct product_id) from (
          select v.product_id from variant_values vv join product_variants v on v.id = vv.variant_id where vv.value_id = attribute_values.id
          union all select pa.product_id from product_attributes pa where pa.value_id = attribute_values.id) used)`.mapWith(Number),
      })
      .from(attributeValues)
      .orderBy(asc(attributeValues.sort), asc(attributeValues.id)),
  ]);
  return rows.map(({ a, categories }) => ({ ...a, categories, values: values.filter((v) => v.attributeId === a.id) }));
}

const attributeSchema = z.object({
  name: z.string().trim().min(2, "Nomini yozing").max(60),
  type: z.enum(["choice", "text"]),
  unit: z.string().trim().max(20),
});

export async function createAttribute(actor: Actor, raw: z.input<typeof attributeSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = attributeSchema.parse(raw);
  const same = await db.select({ id: attributes.id }).from(attributes).where(sql`lower(${attributes.name}) = lower(${input.name})`);
  if (same.length) throw new UserError("Bunday xususiyat bor");
  const [row] = await unique("Bunday xususiyat bor", () =>
    db.insert(attributes).values({ ...input, slug: slugify(input.name) || `x-${Date.now().toString(36)}` }).returning({ id: attributes.id }));
  await audit(db, actor.id, "attribute_saved", "attribute", row!.id, { name: input.name });
  return row!.id;
}

const valueSchema = z.object({
  value: z.string().trim().min(1, "Nomini yozing").max(60),
  swatch: z.string().regex(/^#[0-9a-f]{6}$/i, "Rangni tanlang").nullable(),
});

/** Yangi qiymat ro'yxat oxiriga tushadi. Nomi o'zgarsa, hamma tovarda birdan o'zgaradi */
export async function saveValue(actor: Actor, attributeId: number, id: number | null, raw: z.input<typeof valueSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = valueSchema.parse(raw);
  const [attribute] = await db.select().from(attributes).where(eq(attributes.id, attributeId));
  if (!attribute || attribute.type !== "choice") throw new UserError("Xususiyat topilmadi");
  const swatch = attribute.isVisual ? input.swatch ?? swatchFor(input.value) : null;
  const [twin] = await db.select({ id: attributeValues.id }).from(attributeValues)
    .where(and(eq(attributeValues.attributeId, attributeId), sql`lower(${attributeValues.value}) = lower(${input.value})`));
  if (twin && twin.id !== id) throw new UserError(`“${input.value}” ro'yxatda bor`);
  const [before] = id ? await db.select().from(attributeValues).where(eq(attributeValues.id, id)) : [];
  await unique(`“${input.value}” ro'yxatda bor`, async () => {
    if (!id) {
      await db.insert(attributeValues).values({
        attributeId, value: input.value, swatch, sort: sql`(select coalesce(max(sort), 0) + 1 from attribute_values where attribute_id = ${attributeId})`,
      });
      return;
    }
    const changed = await db.update(attributeValues).set({ value: input.value, swatch })
      .where(and(eq(attributeValues.id, id), eq(attributeValues.attributeId, attributeId))).returning({ id: attributeValues.id });
    if (!changed.length) throw new UserError("Ro'yxatda topilmadi");
  });
  await audit(db, actor.id, "attribute_saved", "attribute", attributeId, { name: `${attribute.name}: ${input.value}`, ...withChanges(changed(before, { value: input.value, swatch }, { value: "Nomi", swatch: "Rangi" })) });
}

/** Razmerlar saytda shu tartibda chiqadi: XS ni S dan oldinga surish mumkin */
export async function moveValue(actor: Actor, id: number, step: -1 | 1) {
  need(actor, "tovar_ozgartirish");
  await db.transaction(async (tx) => {
    const [value] = await tx.select().from(attributeValues).where(eq(attributeValues.id, id));
    if (!value) throw new UserError("Ro'yxatda topilmadi");
    const all = await tx.select({ id: attributeValues.id }).from(attributeValues).where(eq(attributeValues.attributeId, value.attributeId))
      .orderBy(asc(attributeValues.sort), asc(attributeValues.id)).for("update");
    const ids = all.map((v) => v.id);
    const at = ids.indexOf(id), to = at + step;
    if (to < 0 || to >= ids.length) return;
    [ids[at], ids[to]] = [ids[to]!, ids[at]!];
    await tx.execute(sql`update attribute_values v set sort = o.n from unnest(${sql.param(ids)}::int[]) with ordinality o(id, n) where v.id = o.id and v.sort <> o.n`);
  });
}

export async function deleteValue(actor: Actor, id: number) {
  need(actor, "tovar_ozgartirish");
  const value = (await listAttributes()).flatMap((a) => a.values).find((v) => v.id === id);
  if (!value) throw new UserError("Ro'yxatda topilmadi");
  if (value.products) throw new UserError(`“${value.value}” ${value.products} ta tovarda ishlatilgan, o'chirib bo'lmaydi`);
  await db.delete(attributeValues).where(eq(attributeValues.id, id)).catch((error: unknown) => {
    console.error("Qiymat o'chmadi", error);
    throw new UserError("Bu qiymat ishlatilgan, o'chirib bo'lmaydi");
  });
  await audit(db, actor.id, "attribute_value_deleted", "attribute", value.attributeId, { name: value.value });
}

// ---------------------------------------------------------------- Kategoriya sozlamasi

export async function getCategoryForAdmin(id: number) {
  const [category] = await db.select().from(categories).where(eq(categories.id, id));
  if (!category) return null;
  const [own, [used], [children], parent] = await Promise.all([
    db.select().from(categoryAttributes).where(eq(categoryAttributes.categoryId, id)).orderBy(asc(categoryAttributes.sort)),
    db.select({ n: count() }).from(products).where(eq(products.categoryId, id)),
    db.select({ n: count() }).from(categories).where(eq(categories.parentId, id)),
    category.parentId ? db.select({ name: categories.name }).from(categories).where(eq(categories.id, category.parentId)) : [],
  ]);
  return { ...category, attributes: own, products: used!.n, children: children!.n, parent: parent[0]?.name ?? null };
}

export type AttributeRole = "none" | "variant" | "fact";
const setupSchema = z.array(z.object({
  attributeId: z.number().int(), role: z.enum(["none", "variant", "fact"]), isFilter: z.boolean(), isRequired: z.boolean(),
})).max(100);

/**
 * "variant": xaridor tanlaydi, har biriga alohida qoldiq. "fact": tovar haqida ma'lumot.
 * Tovari bor turda tanlanadiganlar o'zgarmaydi, aks holda eski tovarlarning razmeri yoki rangi yo'qoladi.
 */
export async function setCategoryAttributes(actor: Actor, categoryId: number, raw: z.input<typeof setupSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = setupSchema.parse(raw).filter((a) => a.role !== "none");
  await db.transaction(async (tx) => {
    const [category] = await tx.select().from(categories).where(eq(categories.id, categoryId)).for("update");
    if (!category) throw new UserError("Kategoriya topilmadi");
    const known = await tx.select().from(attributes).where(inArray(attributes.id, [0, ...input.map((a) => a.attributeId)]));
    if (known.length !== input.length) throw new UserError("Xususiyat topilmadi");
    const old = await tx.select().from(categoryAttributes).where(eq(categoryAttributes.categoryId, categoryId));
    const variants = input.filter((a) => a.role === "variant");
    const text = variants.find((a) => known.find((k) => k.id === a.attributeId)!.type !== "choice");
    if (text) throw new UserError(`${known.find((k) => k.id === text.attributeId)!.name} matn bilan yoziladi, uni xaridor tanlay olmaydi`);
    if (variants.length > 3) throw new UserError("Xaridor tanlaydigan xususiyat 3 tadan oshmasin");
    const key = (ids: number[]) => [...ids].sort((a, b) => a - b).join();
    if (key(variants.map((a) => a.attributeId)) !== key(old.filter((a) => a.isVariant).map((a) => a.attributeId))) {
      const [used] = await tx.select({ n: count() }).from(products).where(eq(products.categoryId, categoryId));
      if (used!.n) throw new UserError(`Bu turda ${used!.n} ta tovar bor. Xaridor tanlaydigan xususiyatni faqat bo'sh turda o'zgartirsa bo'ladi`);
    }
    const labels = await tx.select({ id: attributes.id, name: attributes.name }).from(attributes);
    const names = (list: { attributeId: number }[]) => list.map((a) => labels.find((l) => l.id === a.attributeId)?.name).join(", ");
    await tx.delete(categoryAttributes).where(eq(categoryAttributes.categoryId, categoryId));
    const sorted = [...variants, ...input.filter((a) => a.role === "fact")];
    if (sorted.length) {
      await tx.insert(categoryAttributes).values(sorted.map((a, sort) => ({
        categoryId, attributeId: a.attributeId, sort, isVariant: a.role === "variant", isRequired: a.role === "variant" || a.isRequired,
        isFilter: a.isFilter && known.find((k) => k.id === a.attributeId)!.type === "choice",
      })));
    }
    await audit(tx, actor.id, "category_saved", "category", categoryId, { name: category.name, ...withChanges(changed(
      { list: names(old) }, { list: names(sorted) }, { list: "Xususiyatlar" },
    )) });
  });
}

/** Shu turdagi tovarda qaysi o'lchamlar so'raladi */
export async function setCategoryMeasures(actor: Actor, categoryId: number, keys: string[]) {
  need(actor, "tovar_ozgartirish");
  const measures = (Object.keys(MEASURES) as Measure[]).filter((m) => keys.includes(m));
  if (!keys.every(isMeasure)) throw new UserError("Sahifani yangilab, qayta urining");
  const [before] = await db.select().from(categories).where(eq(categories.id, categoryId));
  if (!before) throw new UserError("Kategoriya topilmadi");
  await db.update(categories).set({ measures }).where(eq(categories.id, categoryId));
  const names = (list: string[]) => list.filter(isMeasure).map((m) => MEASURES[m]).join(", ");
  await audit(db, actor.id, "category_saved", "category", categoryId, { name: before.name, ...withChanges(changed({ list: names(before.measures) }, { list: names(measures) }, { list: "O'lchamlar" })) });
}

// ---------------------------------------------------------------- Brendlar

export const listBrands = () =>
  db
    .select({ id: brands.id, name: brands.name, products: sql<number>`(select count(*) from ${products} p where p.brand_id = brands.id)`.mapWith(Number) })
    .from(brands)
    .orderBy(asc(brands.name));

export async function saveBrand(actor: Actor, id: number | null, raw: string) {
  need(actor, "tovar_ozgartirish");
  const name = z.string().trim().min(1, "Brend nomini yozing").max(80).parse(raw);
  const [before] = id ? await db.select().from(brands).where(eq(brands.id, id)) : [];
  const rows = await unique("Bu brend ro'yxatda bor", () =>
    id ? db.update(brands).set({ name }).where(eq(brands.id, id)).returning({ id: brands.id }) : db.insert(brands).values({ name }).returning({ id: brands.id }));
  if (!rows.length) throw new UserError("Brend topilmadi");
  await audit(db, actor.id, "brand_saved", "brand", rows[0]!.id, { name, ...withChanges(changed(before, { name }, { name: "Nomi" })) });
}

export async function deleteBrand(actor: Actor, id: number) {
  need(actor, "tovar_ozgartirish");
  const brand = (await listBrands()).find((b) => b.id === id);
  if (!brand) throw new UserError("Brend topilmadi");
  if (brand.products) throw new UserError(`Bu brendda ${brand.products} ta tovar bor. Avval tovarlardan olib tashlang`);
  await db.delete(brands).where(eq(brands.id, id));
  await audit(db, actor.id, "brand_deleted", "brand", id, { name: brand.name });
}
