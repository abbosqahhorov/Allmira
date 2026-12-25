/** Tovar haqidagi ma'lumot: razmer o'lchamlari, suratdagi model, razmer maslahati va hammasining to'liqligi */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Executor } from "@/db";
import { attributes, attributeValues, categories, categoryAttributes, productAttributes, productMedia, products, productVariants, variantValues } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isMeasure, isView, MEASURES, sizeKey, VIEWS, type Fit, type Measure, type Measures, type Models } from "@/lib/product-details";
import { need, type Actor } from "./actor";
import { changed, withChanges } from "./changes";
import { audit } from "./staff-auth";

/** Tovarning razmerlari, rangidan qat'i nazar: har biri bir marta */
async function sizesOf(ex: Executor, productIds: number[]) {
  const rows = productIds.length ? await ex
    .select({ productId: productVariants.productId, variantId: productVariants.id, valueId: attributeValues.id, value: attributeValues.value, isVisual: attributes.isVisual })
    .from(productVariants)
    .leftJoin(variantValues, eq(variantValues.variantId, productVariants.id))
    .leftJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
    .leftJoin(attributes, eq(attributes.id, variantValues.attributeId))
    .where(and(inArray(productVariants.productId, productIds), eq(productVariants.isActive, true)))
    .orderBy(asc(attributeValues.sort), asc(attributes.id), asc(productVariants.id)) : [];
  const sizes = new Map<number, Map<string, string>>();
  const colors = new Map<number, Map<string, string>>();
  for (const values of Map.groupBy(rows, (r) => r.variantId).values()) {
    const { productId } = values[0]!;
    const own = values.filter((v) => v.valueId !== null && !v.isVisual), color = values.find((v) => v.isVisual);
    if (!sizes.has(productId)) { sizes.set(productId, new Map()); colors.set(productId, new Map()); }
    sizes.get(productId)!.set(sizeKey(own.map((v) => v.valueId!)), own.map((v) => v.value).join(", "));
    colors.get(productId)!.set(String(color?.valueId ?? 0), color?.value ?? "");
  }
  return { sizes, colors };
}

export async function getProductInfo(productId: number, categoryId: number) {
  const [{ sizes, colors }, [category], twins] = await Promise.all([
    sizesOf(db, [productId]),
    db.select({ measures: categories.measures }).from(categories).where(eq(categories.id, categoryId)),
    db.select({ id: products.id, name: products.name }).from(products).where(and(eq(products.categoryId, categoryId), sql`${products.id} <> ${productId}`)).orderBy(sql`${products.id} desc`),
  ]);
  return {
    asked: (category?.measures ?? []).filter(isMeasure),
    sizes: [...sizes.get(productId) ?? []].map(([key, label]) => ({ key, label })),
    colors: [...colors.get(productId) ?? []].map(([key, name]) => ({ key, name })),
    twins,
  };
}

const cm = z.number({ error: "O'lchamni raqam bilan yozing" }).min(0.5, "O'lchamni raqam bilan yozing").max(400, "O'lcham 400 sm dan oshmasin");
/** "48,5" ham, "48.5" ham. Bo'sh qoldirilgani yozilmaydi */
export function readCm(raw: string) {
  const value = raw.trim().replace(/\s*(sm|cm|см)\.?$/i, "").replace(",", ".");
  return value ? cm.parse(/^\d+(\.\d+)?$/.test(value) ? Math.round(Number(value) * 10) / 10 : NaN) : null;
}

async function lockProduct(ex: Executor, productId: number) {
  const [product] = await ex.select().from(products).where(eq(products.id, productId)).for("update");
  if (!product) throw new UserError("Tovar topilmadi");
  return product;
}

const sizeText = (own: Partial<Record<Measure, number>> | undefined) => Object.entries(own ?? {}).map(([k, v]) => `${MEASURES[k as Measure].toLowerCase()} ${v}`).join(", ");

export async function saveMeasures(actor: Actor, productId: number, given: { key: string; measure: string; text: string }[]) {
  need(actor, "tovar_ozgartirish");
  await db.transaction(async (tx) => {
    const product = await lockProduct(tx, productId);
    const sizes = (await sizesOf(tx, [productId])).sizes.get(productId) ?? new Map<string, string>();
    // Yashirilgan razmerning o'lchami qoladi: qayta chiqarilsa, yana yozish shart emas
    const measures: Measures = Object.fromEntries(Object.entries(product.measures).filter(([key]) => !sizes.has(key)));
    for (const { key, measure, text } of given) {
      if (!sizes.has(key) || !isMeasure(measure)) throw new UserError("Sahifani yangilab, qayta urining");
      const value = readCm(text);
      if (value !== null) measures[key] = { ...measures[key], [measure]: value };
    }
    await tx.update(products).set({ measures }).where(eq(products.id, productId));
    const line = (from: Measures) => Object.fromEntries([...sizes.keys()].map((key) => [key, sizeText(from[key])]));
    await audit(tx, actor.id, "product_updated", "product", productId, { name: product.name, ...withChanges(changed(
      line(product.measures), line(measures), Object.fromEntries([...sizes].map(([key, label]) => [key, label ? `O'lchami, ${label}` : "O'lchami"])),
    )) });
  });
}

const modelSchema = z.array(z.object({
  key: z.string(), size: z.string().trim().max(40),
  height: z.number({ error: "Modelning bo'yini santimetrda yozing" }).int().min(40, "Modelning bo'yini santimetrda yozing").max(220, "Modelning bo'yini santimetrda yozing").nullable(),
})).max(100);

export async function saveModels(actor: Actor, productId: number, raw: z.input<typeof modelSchema>, fit: Fit | null) {
  need(actor, "tovar_ozgartirish");
  const input = modelSchema.parse(raw);
  await db.transaction(async (tx) => {
    const product = await lockProduct(tx, productId);
    const { sizes, colors } = await sizesOf(tx, [productId]);
    const labels = [...sizes.get(productId)?.values() ?? []], own = colors.get(productId) ?? new Map<string, string>();
    const models: Models = Object.fromEntries(Object.entries(product.models).filter(([key]) => !own.has(key)));
    for (const { key, height, size } of input) {
      if (!own.has(key) || (size && !labels.includes(size))) throw new UserError("Sahifani yangilab, qayta urining");
      if (height === null && size) throw new UserError("Modelning bo'yini ham yozing");
      if (height !== null) models[key] = { height, size };
    }
    await tx.update(products).set({ models, fit }).where(eq(products.id, productId));
    const line = (from: Models, value: Fit | null) => ({ fit: value, ...Object.fromEntries([...own.keys()].map((key) => [key, from[key] ? `${from[key].height} sm, ${from[key].size}` : null])) });
    await audit(tx, actor.id, "product_updated", "product", productId, { name: product.name, ...withChanges(changed(line(product.models, product.fit), line(models, fit), {
      fit: ["Razmer maslahati", "word", FIT_NAMES], ...Object.fromEntries([...own].map(([key, name]) => [key, name ? `Model, ${name}` : "Model"])),
    })) });
  });
}
export const FIT_NAMES: Record<Fit, string> = { small: "Kichikroq keladi", true: "Razmeriga mos", large: "Kattaroq keladi" };

/** Bir xil modelning yangisi kelganda: xususiyat, o'lcham va maslahat eskisidan olinadi. Bu tovarda yozilgani o'zgarmaydi */
export async function copyInfo(actor: Actor, productId: number, fromId: number) {
  need(actor, "tovar_ozgartirish");
  await db.transaction(async (tx) => {
    const product = await lockProduct(tx, productId);
    const [from] = await tx.select().from(products).where(and(eq(products.id, fromId), eq(products.categoryId, product.categoryId)));
    if (!from || from.id === productId) throw new UserError("Tovarni tanlang");
    const sizes = [...(await sizesOf(tx, [productId])).sizes.get(productId)?.keys() ?? []];
    const measures = { ...product.measures };
    for (const key of sizes) if (from.measures[key]) measures[key] = { ...from.measures[key], ...measures[key] };
    await tx.update(products).set({ measures, fit: product.fit ?? from.fit, brandId: product.brandId ?? from.brandId, description: product.description || from.description }).where(eq(products.id, productId));
    await tx.execute(sql`insert into product_attributes (product_id, attribute_id, value_id, value_text)
      select ${productId}, a.attribute_id, a.value_id, a.value_text from product_attributes a
      where a.product_id = ${fromId} and not exists(select 1 from product_attributes own where own.product_id = ${productId} and own.attribute_id = a.attribute_id) order by a.id`);
    await audit(tx, actor.id, "product_updated", "product", productId, { name: product.name, ...withChanges([["Ma'lumot ko'chirildi", null, from.name]]) });
  });
}

export async function setPhotoView(actor: Actor, productId: number, mediaId: number, view: string) {
  need(actor, "tovar_ozgartirish");
  if (view && !isView(view)) throw new UserError("Sahifani yangilab, qayta urining");
  const done = await db.update(productMedia).set({ view: view && isView(view) ? view : null })
    .where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId), eq(productMedia.kind, "photo"))).returning({ id: productMedia.id });
  if (!done.length) throw new UserError("Surat topilmadi");
}

// ---------------------------------------------------------------- To'liqlik

const PHOTOS = 3;
const DESCRIPTION = 40;
export type Check = { part: "suratlar" | "nomi" | "xususiyat" | "olcham" | "model"; name: string; done: boolean };

/** Har tovarda nima yozilgan, nima yo'q. Hamma tovar uchun bitta tartib: ro'yxat shu tartibda chiqadi */
export async function productChecks(productIds?: number[]) {
  const which = productIds ? inArray(products.id, [0, ...productIds]) : undefined;
  const rows = await db.select({
    id: products.id, categoryId: products.categoryId, description: products.description, measures: products.measures, models: products.models, asked: categories.measures,
    photos: sql<number>`(select count(*) from product_media m where m.product_id = products.id and m.kind = 'photo')`.mapWith(Number),
    views: sql<string[]>`array(select distinct m.view from product_media m where m.product_id = products.id and m.view is not null)`,
    video: sql<boolean>`exists(select 1 from product_media m where m.product_id = products.id and m.kind = 'video')`,
  }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).where(which);
  const [{ sizes }, facts, filled] = await Promise.all([
    sizesOf(db, rows.map((r) => r.id)),
    db.select({ categoryId: categoryAttributes.categoryId, id: attributes.id, name: attributes.name }).from(categoryAttributes)
      .innerJoin(attributes, eq(attributes.id, categoryAttributes.attributeId)).where(eq(categoryAttributes.isVariant, false)).orderBy(asc(categoryAttributes.sort)),
    db.selectDistinct({ productId: productAttributes.productId, id: productAttributes.attributeId }).from(productAttributes),
  ]);
  const has = new Set(filled.map((f) => `${f.productId}-${f.id}`));
  return new Map(rows.map((p) => {
    const own = [...sizes.get(p.id) ?? []], sized = own.some(([key]) => key !== "0");
    const list: Check[] = [
      { part: "suratlar", name: "Kamida 3 ta surat", done: p.photos >= PHOTOS },
      { part: "suratlar", name: "Orqasi va mato yaqindan surati", done: p.views.includes("orqa" satisfies keyof typeof VIEWS) && p.views.includes("mato" satisfies keyof typeof VIEWS) },
      { part: "suratlar", name: "Qisqa video", done: p.video },
      { part: "nomi", name: "Tavsif", done: p.description.length >= DESCRIPTION },
      ...facts.filter((f) => f.categoryId === p.categoryId).map((f): Check => ({ part: "xususiyat", name: f.name, done: has.has(`${p.id}-${f.id}`) })),
      ...(p.asked.length ? [{ part: "olcham" as const, name: "Razmer o'lchamlari", done: own.every(([key]) => p.asked.every((m) => p.measures[key]?.[m] !== undefined)) }] : []),
      ...(sized ? [{ part: "model" as const, name: "Modelning bo'yi", done: Object.keys(p.models).length > 0 }] : []),
    ];
    return [p.id, { list, percent: Math.round((list.filter((x) => x.done).length / list.length) * 100) }];
  }));
}
