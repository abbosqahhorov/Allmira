import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  attributes, attributeValues, brands, categories, categoryAttributes, productAttributes, productCompanions, products, productVariants, variantValues,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import { changed, withChanges } from "./changes";
import { need, type Actor } from "./actor";
import { getVariantAxes, setActor } from "./products";
import { audit } from "./staff-auth";
import { variantLabel } from "./variants";

// ---------------------------------------------------------------- Yangi rang va razmer

const variantsSchema = z.object({
  valueIds: z.array(z.number().int()).max(100),
  price: z.number({ error: "Narxni yozing" }).int().positive("Narxni yozing").max(1_000_000_000),
});

/** Belgilangan rang va razmerlarning tovarda yo'q juftliklarini ochadi. Nechta ochilganini qaytaradi */
export async function addVariants(actor: Actor, productId: number, raw: z.input<typeof variantsSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = variantsSchema.parse(raw);
  return db.transaction(async (tx) => {
    // Qulf: ikki marta bosilsa ham, bir xil variant ikkitalashmaydi
    const [product] = await tx.select().from(products).where(eq(products.id, productId)).for("update");
    if (!product) throw new UserError("Tovar topilmadi");
    const axes = await getVariantAxes(product.categoryId);
    if (!axes.length) throw new UserError("Bu turdagi tovarda rang yoki razmer tanlanmaydi");
    const chosen = axes.map((axis) => {
      const values = axis.values.filter((v) => input.valueIds.includes(v.id));
      if (!values.length) throw new UserError(`${axis.name}: kamida bittasini belgilang`);
      return values.map((v) => ({ attributeId: axis.attributeId, valueId: v.id }));
    });
    const wanted = chosen.reduce<{ attributeId: number; valueId: number }[][]>(
      (rows, values) => rows.flatMap((row) => values.map((v) => [...row, v])), [[]],
    );
    const key = (ids: number[]) => [...ids].sort((a, b) => a - b).join();
    const load = async () => {
      const rows = await tx
        .select({ id: productVariants.id, sort: productVariants.sort, valueId: variantValues.valueId, attributeId: variantValues.attributeId, order: attributeValues.sort })
        .from(productVariants)
        .innerJoin(variantValues, eq(variantValues.variantId, productVariants.id))
        .innerJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
        .where(eq(productVariants.productId, productId))
        .orderBy(asc(productVariants.sort), asc(productVariants.id));
      return Map.groupBy(rows, (r) => r.id);
    };
    const had = new Set([...(await load()).values()].map((v) => key(v.map((x) => x.valueId))));
    const fresh = wanted.filter((values) => !had.has(key(values.map((v) => v.valueId))));
    if (!fresh.length) throw new UserError("Belgilanganlarning hammasi tovarda bor");
    if (had.size + fresh.length > 300) throw new UserError("Bitta tovarda 300 tadan ko'p variant bo'lmaydi");
    await setActor(tx, actor);
    for (const values of fresh) {
      const [variant] = await tx.insert(productVariants).values({ productId, price: input.price, sort: 9999 }).returning({ id: productVariants.id });
      await tx.insert(variantValues).values(values.map((v) => ({ variantId: variant!.id, ...v })));
    }
    // Rang bo'yicha guruhlanadi (eski ranglar oldin), ichida razmerlar o'z tartibida
    const visual = axes.find((a) => a.isVisual)?.attributeId;
    const all = [...await load()].map(([id, values]) => ({ id, color: values.find((v) => v.attributeId === visual)?.valueId ?? 0, rest: values.filter((v) => v.attributeId !== visual).map((v) => v.order) }));
    const colors = [...new Set(all.map((v) => v.color))];
    all.sort((a, b) => colors.indexOf(a.color) - colors.indexOf(b.color) || a.rest.reduce((d, v, i) => d || v - b.rest[i]!, 0));
    for (const [sort, { id }] of all.entries()) await tx.update(productVariants).set({ sort }).where(eq(productVariants.id, id));
    await audit(tx, actor.id, "variants_added", "product", productId, { name: product.name, count: fresh.length });
    return fresh.length;
  });
}

/** Yashirilgan razmer saytda va kirimda chiqmaydi, eski buyurtmalarda qoladi */
export async function setVariantActive(actor: Actor, productId: number, variantId: number, isActive: boolean) {
  need(actor, "tovar_ozgartirish");
  await db.transaction(async (tx) => {
    const own = await tx.select({ id: productVariants.id, isActive: productVariants.isActive, name: sql<string>`${products.name} || ', ' || ${variantLabel}` }).from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(productVariants.productId, productId)).for("update", { of: productVariants });
    if (!own.some((v) => v.id === variantId)) throw new UserError("Variant topilmadi");
    if (!isActive && !own.some((v) => v.isActive && v.id !== variantId)) throw new UserError("Bitta variant qolsin. Tovarning o'zini yashirish uchun Yashirish tugmasini bosing");
    await tx.update(productVariants).set({ isActive }).where(eq(productVariants.id, variantId));
    await audit(tx, actor.id, isActive ? "variant_shown" : "variant_hidden", "product", productId, { name: own.find((v) => v.id === variantId)!.name });
  });
}

// ---------------------------------------------------------------- Brend, tur va xususiyatlar

export async function getProductSetup(productId: number, categoryId: number) {
  const [own, ofCategory, brandRows, companions, axes, categoryRows, axisRows] = await Promise.all([
    db.select().from(productAttributes).where(eq(productAttributes.productId, productId)).orderBy(asc(productAttributes.id)),
    db.select().from(categoryAttributes).where(and(eq(categoryAttributes.categoryId, categoryId), eq(categoryAttributes.isVariant, false))).orderBy(asc(categoryAttributes.sort)),
    db.select().from(brands).orderBy(asc(brands.name)),
    db.select({ id: products.id, name: products.name, status: products.status }).from(productCompanions)
      .innerJoin(products, eq(products.id, productCompanions.companionId)).where(eq(productCompanions.productId, productId)).orderBy(asc(productCompanions.sort), asc(products.id)),
    getVariantAxes(categoryId),
    db.select({ id: categories.id, name: categories.name, parentId: categories.parentId }).from(categories).orderBy(asc(categories.sort), asc(categories.id)),
    db.select({ categoryId: categoryAttributes.categoryId, attributeId: categoryAttributes.attributeId }).from(categoryAttributes).where(eq(categoryAttributes.isVariant, true)),
  ]);
  const ids = [...new Set([...ofCategory.map((a) => a.attributeId), ...own.map((a) => a.attributeId)])];
  const [rows, values] = ids.length
    ? await Promise.all([
        db.select().from(attributes).where(inArray(attributes.id, ids)),
        db.select().from(attributeValues).where(inArray(attributeValues.attributeId, ids)).orderBy(asc(attributeValues.sort), asc(attributeValues.id)),
      ])
    : [[], []];
  const facts = ids.map((id) => {
    const a = rows.find((r) => r.id === id)!, mine = own.filter((o) => o.attributeId === id);
    return {
      id, name: a.name, unit: a.unit, isChoice: a.type === "choice", isRequired: ofCategory.some((c) => c.attributeId === id && c.isRequired),
      values: values.filter((v) => v.attributeId === id).map((v) => ({ id: v.id, value: v.value })),
      picked: mine.flatMap((m) => m.valueId ?? []), text: mine.find((m) => m.valueText !== null)?.valueText ?? "",
    };
  });
  const axisKey = (id: number) => axisRows.filter((r) => r.categoryId === id).map((r) => r.attributeId).sort((a, b) => a - b).join();
  // Razmer va rang tanlovi bir xil turlarga ko'chirsa bo'ladi
  const siblings = categoryRows
    .filter((c) => c.id === categoryId || (axisKey(c.id) === axisKey(categoryId) && !categoryRows.some((x) => x.parentId === c.id)))
    .map((c) => ({ id: c.id, name: [categoryRows.find((p) => p.id === c.parentId)?.name, c.name].filter(Boolean).join(", ") }));
  return { facts, brands: brandRows, companions, axes, categories: siblings };
}
export type ProductSetup = Awaited<ReturnType<typeof getProductSetup>>;

const detailsSchema = z.object({
  categoryId: z.number().int(),
  brandId: z.number().int().nullable(),
  facts: z.array(z.object({ attributeId: z.number().int(), valueIds: z.array(z.number().int()).max(50), text: z.string().trim().max(200, "Xususiyat 200 belgidan oshmasin") })).max(100),
});

export async function saveDetails(actor: Actor, productId: number, raw: z.input<typeof detailsSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = detailsSchema.parse(raw);
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) throw new UserError("Tovar topilmadi");
  const setup = await getProductSetup(productId, product.categoryId);
  if (!setup.categories.some((c) => c.id === input.categoryId)) throw new UserError("Bu turga ko'chirib bo'lmaydi: razmer va rang tanlovi boshqacha");
  if (input.brandId && !setup.brands.some((b) => b.id === input.brandId)) throw new UserError("Brendni ro'yxatdan tanlang");
  const rows = setup.facts.flatMap((fact) => {
    const given = input.facts.find((f) => f.attributeId === fact.id);
    const mine = fact.isChoice
      ? fact.values.filter((v) => given?.valueIds.includes(v.id)).map((v) => ({ valueId: v.id, valueText: null }))
      : given?.text ? [{ valueId: null, valueText: given.text }] : [];
    if (fact.isRequired && !mine.length && product.status === "active") throw new UserError(`${fact.name}: bu turda yozilishi shart`);
    return mine.map((m) => ({ productId, attributeId: fact.id, ...m }));
  });
  const nameOf = (list: { id: number; name: string }[], id: number | null) => list.find((x) => x.id === id)?.name ?? null;
  const facts = (read: (fact: (typeof setup.facts)[number]) => string[]) => Object.fromEntries(setup.facts.map((f) => [`f${f.id}`, read(f).filter(Boolean).join(", ")]));
  await db.transaction(async (tx) => {
    await tx.update(products).set({ categoryId: input.categoryId, brandId: input.brandId }).where(eq(products.id, productId));
    await tx.delete(productAttributes).where(eq(productAttributes.productId, productId));
    if (rows.length) await tx.insert(productAttributes).values(rows);
    await audit(tx, actor.id, "product_updated", "product", productId, { name: product.name, ...withChanges(changed(
      { category: nameOf(setup.categories, product.categoryId), brand: nameOf(setup.brands, product.brandId), ...facts((f) => [...f.values.filter((v) => f.picked.includes(v.id)).map((v) => v.value), f.text]) },
      { category: nameOf(setup.categories, input.categoryId), brand: nameOf(setup.brands, input.brandId), ...facts((f) => rows.filter((r) => r.attributeId === f.id).map((r) => f.values.find((v) => v.id === r.valueId)?.value ?? r.valueText ?? "")) },
      { category: "Turi", brand: "Brendi", ...Object.fromEntries(setup.facts.map((f) => [`f${f.id}`, f.name])) },
    )) });
  });
}

// ---------------------------------------------------------------- Birga olsangiz

export async function changeCompanion(actor: Actor, productId: number, companionId: number, add: boolean) {
  need(actor, "tovar_ozgartirish");
  const pair = and(eq(productCompanions.productId, productId), eq(productCompanions.companionId, companionId));
  if (!add) return void await db.delete(productCompanions).where(pair);
  if (companionId === productId) throw new UserError("Boshqa tovarni tanlang");
  const found = await db.select({ id: products.id }).from(products).where(inArray(products.id, [productId, companionId]));
  if (found.length < 2) throw new UserError("Tovarni tanlang");
  const [last] = await db.select({ sort: max(productCompanions.sort) }).from(productCompanions).where(eq(productCompanions.productId, productId));
  await db.insert(productCompanions).values({ productId, companionId, sort: sql`${(last?.sort ?? 0) + 1}::int` }).onConflictDoNothing();
}
