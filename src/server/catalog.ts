import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  attributes, attributeValues, categories, categoryAttributes, collectionProducts, collections, productAttributes,
  productMedia, products, productVariants, stock, stores, variantValues,
} from "@/db/schema";
import { normalizeSearch } from "@/lib/format";
import { currentPrice } from "./pricing";

export type CategoryNode = { id: number; slug: string; name: string; image: string | null; parentId: number | null };

export const getCategories = cache((): Promise<CategoryNode[]> =>
  db
    .select({
      id: categories.id, slug: categories.slug, name: categories.name, image: categories.image, parentId: categories.parentId,
    })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sort), asc(categories.id)),
);

export const getStores = cache(() =>
  db.select().from(stores).where(eq(stores.isActive, true)).orderBy(asc(stores.sort), asc(stores.id)),
);

export type CardVariant = {
  id: number;
  /** Rangdan boshqa qiymatlar: razmer, hajm. Variantsiz tovarda bo'sh */
  label: string;
  available: number;
  /** Qoldiq do'konlar bo'yicha */
  stores: Record<number, number>;
  values: { attributeId: number; valueId: number; value: string }[];
};

/** Saytdagi bitta kartochka: tovarning bitta rangi. Rangi yo'q tovarda bitta kartochka */
export type Card = {
  key: string;
  productId: number;
  slug: string;
  name: string;
  categoryId: number;
  href: string;
  color: { id: number; name: string; swatch: string | null } | null;
  price: number;
  regularPrice: number;
  onSale: boolean;
  saleUntil: string | null;
  /** Bir necha o'lcham har xil narxda bo'lsa, "dan" qo'shiladi */
  priceVaries: boolean;
  photos: string[];
  cutout: string | null;
  publishedAt: number;
  variants: CardVariant[];
  siblings: { key: string; href: string; name: string; swatch: string | null }[];
};

const byOrder = <T extends { sort: number; id: number }>(a: T, b: T) => a.sort - b.sort || a.id - b.id;

/** Sotuvdagi tovarlar kartochkalari. Bitta so'rov davomida bir marta yig'iladi */
export const getAllCards = cache(async (): Promise<Card[]> => {
  const active = eq(products.status, "active");
  const [productRows, variantRows, valueRows, mediaRows, stockRows] = await Promise.all([
    db.select().from(products).where(active).orderBy(desc(products.publishedAt), desc(products.id)),
    db
      .select({ v: productVariants })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(active, eq(productVariants.isActive, true))),
    db
      .select({
        variantId: variantValues.variantId,
        attributeId: attributes.id,
        isVisual: attributes.isVisual,
        valueId: attributeValues.id,
        value: attributeValues.value,
        swatch: attributeValues.swatch,
      })
      .from(variantValues)
      .innerJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
      .innerJoin(attributes, eq(attributes.id, variantValues.attributeId))
      .innerJoin(productVariants, eq(productVariants.id, variantValues.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(active)
      .orderBy(asc(attributes.id)),
    db
      .select({ m: productMedia })
      .from(productMedia)
      .innerJoin(products, eq(products.id, productMedia.productId))
      .where(active),
    db
      .select({ storeId: stock.storeId, variantId: stock.variantId, free: sql<number>`${stock.onHand} - ${stock.reserved}` })
      .from(stock)
      .innerJoin(stores, eq(stores.id, stock.storeId))
      .where(and(eq(stores.isActive, true), sql`${stock.onHand} > ${stock.reserved}`)),
  ]);

  const valuesOf = Map.groupBy(valueRows, (r) => r.variantId);
  const stockOf = Map.groupBy(stockRows, (r) => r.variantId);
  const variantsOf = Map.groupBy(variantRows.map((r) => r.v), (v) => v.productId);
  const mediaOf = Map.groupBy(mediaRows.map((r) => r.m), (m) => m.productId);
  const now = new Date();

  return productRows.flatMap((product) => {
    const variants = (variantsOf.get(product.id) ?? []).sort(byOrder);
    const media = (mediaOf.get(product.id) ?? []).sort(byOrder);
    const groups = Map.groupBy(variants, (v) => valuesOf.get(v.id)?.find((x) => x.isVisual)?.valueId ?? 0);
    const cards = [...groups].map(([valueId, group]): Card => {
      const visual = valuesOf.get(group[0]!.id)?.find((x) => x.isVisual);
      const priced = group.map((v) => ({ v, ...currentPrice(v, now) }));
      const best = priced.reduce((a, b) => (b.price < a.price ? b : a));
      const own = media.filter((m) => m.valueId === (valueId || null));
      const shown = own.length ? own : media;
      return {
        key: `${product.id}-${valueId}`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        categoryId: product.categoryId,
        href: `/tovar/${product.slug}${valueId ? `?rang=${valueId}` : ""}`,
        color: visual ? { id: visual.valueId, name: visual.value, swatch: visual.swatch } : null,
        price: best.price,
        regularPrice: best.regularPrice,
        onSale: best.onSale,
        saleUntil: (best.onSale && best.v.saleUntil?.toISOString()) || null,
        priceVaries: priced.some((p) => p.price !== best.price),
        photos: shown.filter((m) => m.kind === "photo").map((m) => m.path),
        cutout: shown.find((m) => m.kind === "cutout")?.path ?? null,
        publishedAt: product.publishedAt?.getTime() ?? 0,
        variants: group.map((v) => {
          const values = (valuesOf.get(v.id) ?? []).filter((x) => !x.isVisual);
          const perStore = stockOf.get(v.id) ?? [];
          return {
            id: v.id,
            label: values.map((x) => x.value).join(", "),
            // Bitta do'kondagi eng ko'p son: buyurtma qatori bitta do'kondan yig'iladi
            available: Math.max(0, ...perStore.map((s) => s.free)),
            stores: Object.fromEntries(perStore.map((s) => [s.storeId, s.free])),
            values: values.map(({ attributeId, valueId, value }) => ({ attributeId, valueId, value })),
          };
        }),
        siblings: [],
      };
    });
    const siblings = cards.map((c) => ({ key: c.key, href: c.href, name: c.color?.name ?? "", swatch: c.color?.swatch ?? null }));
    return cards.map((c) => ({ ...c, siblings }));
  });
});

export const inStock = (card: Card) => card.variants.some((v) => v.available > 0);

/** Kategoriya va uning ichidagilar */
export function withDescendants(all: CategoryNode[], rootId: number): Set<number> {
  const ids = new Set([rootId]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of all) {
      if (c.parentId !== null && ids.has(c.parentId) && !ids.has(c.id)) {
        ids.add(c.id);
        grew = true;
      }
    }
  }
  return ids;
}

export async function searchCards(query: string) {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const [cards, cats] = await Promise.all([getAllCards(), getCategories()]);
  const byId = new Map(cats.map((c) => [c.id, c]));
  return cards.filter((card) => {
    const category = byId.get(card.categoryId);
    const parent = category?.parentId ? byId.get(category.parentId) : undefined;
    const haystack = normalizeSearch([card.name, card.color?.name, category?.name, parent?.name].filter(Boolean).join(" "));
    return words.every((w) => haystack.includes(w));
  });
}

export const getCollections = cache(() =>
  db.select().from(collections).where(eq(collections.isActive, true)).orderBy(asc(collections.sort)),
);

export async function getCollectionCards(collectionId: number) {
  const rows = await db
    .select({ productId: collectionProducts.productId })
    .from(collectionProducts)
    .where(eq(collectionProducts.collectionId, collectionId))
    .orderBy(asc(collectionProducts.sort));
  const position = new Map(rows.map((r, i) => [r.productId, i]));
  return (await getAllCards())
    .filter((c) => position.has(c.productId))
    .sort((a, b) => position.get(a.productId)! - position.get(b.productId)!);
}

export const getProductDetails = cache(async (slug: string) => {
  const [product] = await db
    .select({ product: products, category: categories })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.slug, slug), eq(products.status, "active")));
  if (!product) return null;
  const rows = await db
    .select({ name: attributes.name, unit: attributes.unit, text: productAttributes.valueText, value: attributeValues.value })
    .from(productAttributes)
    .innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
    .leftJoin(attributeValues, eq(attributeValues.id, productAttributes.valueId))
    .where(eq(productAttributes.productId, product.product.id))
    .orderBy(asc(productAttributes.id));
  const facts = new Map<string, string[]>();
  for (const r of rows) {
    const shown = `${r.value ?? r.text ?? ""}${r.unit ? ` ${r.unit}` : ""}`;
    facts.set(r.name, [...(facts.get(r.name) ?? []), shown]);
  }
  return { ...product.product, category: product.category, facts: [...facts].map(([name, v]) => ({ name, value: v.join(", ") })) };
});

/** Kategoriyalar uchun filtrda chiqadigan variant xususiyatlari, masalan razmer */
export async function getVariantFilters(categoryIds: number[]) {
  if (!categoryIds.length) return [];
  return db
    .selectDistinct({ id: attributes.id, slug: attributes.slug, name: attributes.name })
    .from(categoryAttributes)
    .innerJoin(attributes, eq(attributes.id, categoryAttributes.attributeId))
    .where(and(
      inArray(categoryAttributes.categoryId, categoryIds),
      eq(categoryAttributes.isVariant, true),
      eq(categoryAttributes.isFilter, true),
      eq(attributes.isVisual, false),
    ))
    .orderBy(asc(attributes.id));
}
