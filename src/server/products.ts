import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import {
  attributes, attributeValues, categories, categoryAttributes, productMedia, products, productVariants, stock, variantValues,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { changed, withChanges, type Change } from "./changes";
import { need, type Actor } from "./actor";
import { audit } from "./staff-auth";
import { variantLabel } from "./variants";

export function requireOwner(actor: Actor) {
  if (actor.role !== "owner") throw new UserError("Buni faqat egasi qila oladi");
}

/** Narx tarixi trigger'i kim o'zgartirganini shu yerdan oladi */
export const setActor = (tx: Tx, actor: Actor) => tx.execute(sql`select set_config('app.staff_id', ${String(actor.id)}, true)`);

export type VariantAxis = {
  attributeId: number;
  name: string;
  isVisual: boolean;
  values: { id: number; value: string; swatch: string | null }[];
};

/** Kategoriya uchun variant xususiyatlari: kiyimda razmer va rang, sumkada faqat rang */
export async function getVariantAxes(categoryId: number): Promise<VariantAxis[]> {
  const axes = await db
    .select({ attributeId: attributes.id, name: attributes.name, isVisual: attributes.isVisual })
    .from(categoryAttributes)
    .innerJoin(attributes, eq(attributes.id, categoryAttributes.attributeId))
    .where(and(eq(categoryAttributes.categoryId, categoryId), eq(categoryAttributes.isVariant, true)))
    .orderBy(asc(categoryAttributes.sort));
  if (!axes.length) return [];
  const values = await db
    .select()
    .from(attributeValues)
    .where(inArray(attributeValues.attributeId, axes.map((a) => a.attributeId)))
    .orderBy(asc(attributeValues.sort), asc(attributeValues.id));
  return axes.map((axis) => ({
    ...axis,
    values: values.filter((v) => v.attributeId === axis.attributeId).map(({ id, value, swatch }) => ({ id, value, swatch })),
  }));
}

const priceField = z.number({ error: "Narxni yozing" }).int().positive("Narxni yozing").max(1_000_000_000);

export const newProductSchema = z.object({
  name: z.string().trim().min(2, "Nomini yozing").max(120),
  description: z.string().trim().max(3000),
  categoryId: z.number({ error: "Kategoriyani tanlang" }).int(),
  price: priceField,
  /** Har xususiyatdan tanlangan qiymatlar. Tizim har juftlikka alohida variant ochadi */
  valueIds: z.array(z.number().int()).max(60),
});

export async function createProduct(actor: Actor, raw: z.input<typeof newProductSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = newProductSchema.parse(raw);
  const axes = await getVariantAxes(input.categoryId);
  const chosen = axes.map((axis) => {
    const values = axis.values.filter((v) => input.valueIds.includes(v.id));
    if (!values.length) throw new UserError(`${axis.name}: kamida bittasini tanlang`);
    return values.map((v) => ({ attributeId: axis.attributeId, valueId: v.id }));
  });
  const combinations = chosen.reduce<{ attributeId: number; valueId: number }[][]>(
    (rows, values) => rows.flatMap((row) => values.map((v) => [...row, v])),
    [[]],
  );
  return db.transaction(async (tx) => {
    await setActor(tx, actor);
    const base = slugify(input.name) || "tovar";
    const [product] = await tx
      .insert(products)
      .values({ name: input.name, description: input.description, categoryId: input.categoryId, slug: `${base}-${Date.now().toString(36)}` })
      .returning({ id: products.id });
    for (const [sort, values] of combinations.entries()) {
      const [variant] = await tx
        .insert(productVariants)
        .values({ productId: product!.id, price: input.price, sort })
        .returning({ id: productVariants.id });
      if (values.length) await tx.insert(variantValues).values(values.map((v) => ({ variantId: variant!.id, ...v })));
    }
    await audit(tx, actor.id, "product_created", "product", product!.id, { name: input.name });
    return product!.id;
  });
}

export const productEditSchema = z.object({
  name: z.string().trim().min(2, "Nomini yozing").max(120),
  description: z.string().trim().max(3000),
  variants: z.array(z.object({
    id: z.number().int(),
    price: priceField,
    salePrice: z.number().int().positive().nullable(),
    barcode: z.string().trim().max(64).transform((v) => v || null),
  }).refine((v) => v.salePrice === null || v.salePrice < v.price, "Chegirma narxi asosiy narxdan past bo'lsin")),
});

/** Hamma variantda bir xil o'zgargan narx bitta qatorda yoziladi, aks holda har variant alohida */
function sameForAll(list: { change: Change; label: string }[], total: number): Change[] {
  const groups = Map.groupBy(list, ({ change }) => JSON.stringify(change));
  return [...groups.values()].flatMap((g) => (g.length === total ? [g[0]!.change] : g.map(({ change, label }): Change => [change[0], change[1], change[2], change[3], label])));
}

export async function updateProduct(actor: Actor, productId: number, raw: z.input<typeof productEditSchema>) {
  need(actor, "tovar_ozgartirish");
  const input = productEditSchema.parse(raw);
  try {
    await db.transaction(async (tx) => {
      await setActor(tx, actor);
      const [before] = await tx.select().from(products).where(eq(products.id, productId));
      const old = await tx.select({ id: productVariants.id, price: productVariants.price, salePrice: productVariants.salePrice, barcode: productVariants.barcode, label: variantLabel })
        .from(productVariants).where(eq(productVariants.productId, productId));
      await tx.update(products).set({ name: input.name, description: input.description }).where(eq(products.id, productId));
      for (const { id, ...patch } of input.variants) {
        // Yangi chegirma eski chegirma muddatini meros qilib olmaydi
        const own = old.find((v) => v.id === id);
        if (own && (own.price !== patch.price || own.salePrice !== patch.salePrice)) need(actor, "narx");
        const keep = sql`${productVariants.salePrice} is not distinct from ${patch.salePrice}`;
        await tx.update(productVariants).set({
          ...patch,
          saleFrom: sql`case when ${keep} then ${productVariants.saleFrom} end`,
          saleUntil: sql`case when ${keep} then ${productVariants.saleUntil} end`,
        }).where(and(eq(productVariants.id, id), eq(productVariants.productId, productId)));
      }
      await audit(tx, actor.id, "product_updated", "product", productId, { name: input.name, ...withChanges([
        ...changed(before, input, { name: "Nomi", description: "Tavsif" }),
        ...sameForAll(input.variants.flatMap((v) => {
          const own = old.find((o) => o.id === v.id);
          return changed(own, v, { price: ["Narxi", "som"], salePrice: ["Chegirma narxi", "som"], barcode: "Shtrix-kod" }).map((change) => ({ change, label: own?.label ?? "" }));
        }), old.length),
      ]) });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Bu shtrix-kod boshqa tovarda bor");
    throw error;
  }
}

export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "23505") return true;
  return "cause" in error && isUniqueViolation(error.cause);
}

export async function setProductStatus(actor: Actor, productId: number, status: "active" | "hidden") {
  need(actor, "tovar_ozgartirish");
  await db.transaction(async (tx) => {
    if (status === "active") {
      const [photos] = await tx.select({ n: count() }).from(productMedia).where(and(eq(productMedia.productId, productId), eq(productMedia.kind, "photo")));
      if (!photos!.n) throw new UserError("Saytga chiqarish uchun kamida bitta surat yuklang");
      const [missing] = await tx.select({ name: attributes.name }).from(products)
        .innerJoin(categoryAttributes, and(eq(categoryAttributes.categoryId, products.categoryId), eq(categoryAttributes.isRequired, true), eq(categoryAttributes.isVariant, false)))
        .innerJoin(attributes, eq(attributes.id, categoryAttributes.attributeId))
        .where(and(eq(products.id, productId), sql`not exists(select 1 from product_attributes pa where pa.product_id = ${products.id} and pa.attribute_id = ${attributes.id})`)).limit(1);
      if (missing) throw new UserError(`Avval “Turi va xususiyatlari” qismida ${missing.name.toLowerCase()}ni yozing`);
    }
    const [product] = await tx
      .update(products)
      .set({ status, ...(status === "active" && { publishedAt: sql`coalesce(${products.publishedAt}, now())` }) })
      .where(eq(products.id, productId)).returning({ name: products.name });
    await audit(tx, actor.id, `product_${status}`, "product", productId, { name: product?.name });
  });
}

export async function listProductsForAdmin() {
  return db
    .select({
      id: products.id,
      name: products.name,
      status: products.status,
      category: categories.name,
      image: sql<string | null>`(select path from product_media m where m.product_id = ${products.id} and m.kind = 'photo' order by m.sort, m.id limit 1)`,
      minPrice: sql<number>`(select min(price) from product_variants v where v.product_id = ${products.id})`.mapWith(Number),
      variants: sql<number>`(select count(*) from product_variants v where v.product_id = ${products.id})`.mapWith(Number),
      salePrice: sql<number | null>`(select min(sale_price) from product_variants v where v.product_id = ${products.id} and (v.sale_until is null or v.sale_until > now()))`.mapWith((v) => (v === null ? null : Number(v))),
      soldOut: sql<number>`(select count(*) from product_variants v where v.product_id = ${products.id} and v.is_active
        and not exists(select 1 from ${stock} s where s.variant_id = v.id and s.on_hand > s.reserved))`.mapWith(Number),
      free: sql<number>`(select coalesce(sum(s.on_hand - s.reserved), 0) from ${stock} s join product_variants v on v.id = s.variant_id where v.product_id = ${products.id})`.mapWith(Number),
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(desc(products.id));
}

export async function getProductForAdmin(productId: number) {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) return null;
  const [variants, values, media, stockRows] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, productId)).orderBy(asc(productVariants.sort), asc(productVariants.id)),
    db
      .select({
        variantId: variantValues.variantId, valueId: attributeValues.id, value: attributeValues.value, isVisual: attributes.isVisual,
      })
      .from(variantValues)
      .innerJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
      .innerJoin(attributes, eq(attributes.id, variantValues.attributeId))
      .innerJoin(productVariants, eq(productVariants.id, variantValues.variantId))
      .where(eq(productVariants.productId, productId))
      .orderBy(sql`${attributes.isVisual} desc`, asc(attributes.id)),
    db.select().from(productMedia).where(eq(productMedia.productId, productId)).orderBy(asc(productMedia.sort), asc(productMedia.id)),
    db
      .select({ storeId: stock.storeId, variantId: stock.variantId, onHand: stock.onHand, reserved: stock.reserved })
      .from(stock)
      .innerJoin(productVariants, eq(productVariants.id, stock.variantId))
      .where(eq(productVariants.productId, productId)),
  ]);
  const colors = new Map(values.filter((v) => v.isVisual).map((v) => [v.valueId, v.value]));
  return {
    ...product,
    media,
    colors: [...colors].map(([id, name]) => ({ id, name })),
    variants: variants.map((v) => ({
      ...v,
      label: values.filter((x) => x.variantId === v.id).map((x) => x.value).join(", ") || "Bitta variant",
      stock: stockRows.filter((s) => s.variantId === v.id),
    })),
  };
}
