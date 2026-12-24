import { and, asc, avg, count, countDistinct, desc, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  attributes, attributeValues, brands, categories, categoryAttributes, collectionProducts, collections, looks, orderItems, orders,
  priceHistory, productAttributes, productCompanions, productMedia, products, productVariants, reviews, stock, stores, variantValues,
} from "@/db/schema";
import { normalizeSearch, productCode } from "@/lib/format";
import { isFactoryCode } from "@/lib/seo";
import { currentPrice } from "./pricing";

export type CategoryNode = { id: number; slug: string; name: string; image: string | null; description: string; parentId: number | null };

export const getCategories = cache((): Promise<CategoryNode[]> =>
  db
    .select({
      id: categories.id, slug: categories.slug, name: categories.name, image: categories.image, description: categories.description, parentId: categories.parentId,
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
  price: number;
  saleUntil: string | null;
  /** Qoldiq do'konlar bo'yicha */
  stores: Record<number, number>;
  values: { attributeId: number; valueId: number; value: string; sort: number }[];
};

/** Saytdagi bitta kartochka: tovarning bitta rangi. Rangi yo'q tovarda bitta kartochka */
export type Card = {
  key: string;
  productId: number;
  slug: string;
  name: string;
  category: { id: number; name: string };
  collections: { id: number; name: string }[];
  href: string;
  color: { id: number; name: string; swatch: string | null } | null;
  /** Filtrda chiqadigan xususiyatlar: razmer ham, mato kabi ma'lumot ham. Kategoriya sozlamasida belgilanadi */
  filters: { attributeId: number; name: string; valueId: number; value: string; sort: number; kind: "color" | "variant" | "fact" }[];
  price: number;
  regularPrice: number;
  onSale: boolean;
  saleUntil: string | null;
  /** Bir necha o'lcham har xil narxda bo'lsa, "dan" qo'shiladi */
  priceVaries: boolean;
  photos: string[];
  cutout: string | null;
  publishedAt: number;
  /** Saytga chiqqan sharhlar. Sharh bo'lmasa null */
  rating: { average: number; count: number } | null;
  /** Oxirgi 90 kunda topshirilgan buyurtmalar */
  sold: number;
  /** Eng ko'p sotilgan uchta tovardan biri bo'lsa, o'rni */
  rank: number | null;
  /** 30 kun ichida bundan arzon bo'lmagan */
  lowest: boolean;
  variants: CardVariant[];
  siblings: { key: string; href: string; name: string; swatch: string | null }[];
};

/** Kamida shuncha buyurtma bo'lsa, "Sotuvda 1-o'rin" yoziladi */
const RANK_MIN = 3;
const EMPTY = { average: 0, count: 0 };

const byOrder = <T extends { sort: number; id: number }>(a: T, b: T) => a.sort - b.sort || a.id - b.id;

/** Sotuvdagi tovarlar kartochkalari. Bitta so'rov davomida bir marta yig'iladi */
export const getAllCards = cache(async (): Promise<Card[]> => {
  const active = eq(products.status, "active");
  const [productRows, variantRows, valueRows, mediaRows, stockRows, reviewRows, soldRows, lowRows, collectionRows, factRows, filterRows] = await Promise.all([
    db
      .select({ product: products, category: categories.name })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(active)
      .orderBy(desc(products.publishedAt), desc(products.id)),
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
        name: attributes.name,
        sort: attributeValues.sort,
      })
      .from(variantValues)
      .innerJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
      .innerJoin(attributes, eq(attributes.id, variantValues.attributeId))
      .innerJoin(productVariants, eq(productVariants.id, variantValues.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(active)
      .orderBy(asc(attributes.id)),
    db
      .select({ m: { id: productMedia.id, productId: productMedia.productId, valueId: productMedia.valueId, kind: productMedia.kind, path: productMedia.path, sort: productMedia.sort } })
      .from(productMedia)
      .innerJoin(products, eq(products.id, productMedia.productId))
      .where(active),
    db
      .select({ storeId: stock.storeId, variantId: stock.variantId, free: sql<number>`${stock.onHand} - ${stock.reserved}` })
      .from(stock)
      .innerJoin(stores, eq(stores.id, stock.storeId))
      .where(and(eq(stores.isActive, true), sql`${stock.onHand} > ${stock.reserved}`)),
    db
      .select({ productId: reviews.productId, average: avg(reviews.rating).mapWith(Number), count: count() })
      .from(reviews)
      .where(eq(reviews.status, "published"))
      .groupBy(reviews.productId),
    db
      .select({ productId: productVariants.productId, n: countDistinct(orders.id) })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(and(eq(orders.status, "delivered"), sql`${orders.statusAt} > now() - interval '90 days'`))
      .groupBy(productVariants.productId),
    // Eski narx ham hisobga kiradi: u 30 kunlik davr boshida amal qilgan
    db
      .select({
        variantId: priceHistory.variantId,
        low: sql<number>`min(least(${priceHistory.newPrice}, ${priceHistory.newSalePrice}, ${priceHistory.oldPrice}, ${priceHistory.oldSalePrice}))`.mapWith(Number),
      })
      .from(priceHistory)
      .where(sql`${priceHistory.createdAt} > now() - interval '30 days'`)
      .groupBy(priceHistory.variantId),
    db
      .select({ productId: collectionProducts.productId, id: collections.id, name: collections.name })
      .from(collectionProducts)
      .innerJoin(collections, eq(collections.id, collectionProducts.collectionId))
      .where(eq(collections.isActive, true))
      .orderBy(asc(collections.sort)),
    db
      .select({
        productId: productAttributes.productId, attributeId: attributes.id, name: attributes.name,
        valueId: attributeValues.id, value: attributeValues.value, sort: attributeValues.sort,
      })
      .from(productAttributes)
      .innerJoin(attributeValues, eq(attributeValues.id, productAttributes.valueId))
      .innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
      .innerJoin(products, eq(products.id, productAttributes.productId))
      .where(active),
    db.select({ categoryId: categoryAttributes.categoryId, attributeId: categoryAttributes.attributeId }).from(categoryAttributes).where(eq(categoryAttributes.isFilter, true)),
  ]);

  const valuesOf = Map.groupBy(valueRows, (r) => r.variantId);
  const stockOf = Map.groupBy(stockRows, (r) => r.variantId);
  const variantsOf = Map.groupBy(variantRows.map((r) => r.v), (v) => v.productId);
  const mediaOf = Map.groupBy(mediaRows.map((r) => r.m), (m) => m.productId);
  const reviewsOf = new Map(reviewRows.map((r) => [r.productId, r]));
  const soldOf = new Map(soldRows.map((r) => [r.productId, r.n]));
  const lowOf = new Map(lowRows.map((r) => [r.variantId, r.low]));
  const factsOf = Map.groupBy(factRows, (r) => r.productId);
  const filterable = new Set(filterRows.map((r) => `${r.categoryId}-${r.attributeId}`));
  const collectionsOf = Map.groupBy(collectionRows, (r) => r.productId);
  const ranking = productRows
    .map(({ product }) => product.id)
    .filter((id) => (soldOf.get(id) ?? 0) >= RANK_MIN)
    .sort((a, b) => soldOf.get(b)! - soldOf.get(a)!)
    .slice(0, 3);
  const now = new Date();

  return productRows.flatMap(({ product, category }) => {
    const variants = (variantsOf.get(product.id) ?? []).sort(byOrder);
    const media = (mediaOf.get(product.id) ?? []).sort(byOrder);
    const groups = Map.groupBy(variants, (v) => valuesOf.get(v.id)?.find((x) => x.isVisual)?.valueId ?? 0);
    const cards = [...groups].map(([valueId, group]): Card => {
      const visual = valuesOf.get(group[0]!.id)?.find((x) => x.isVisual);
      const priced = group.map((v) => ({ v, ...currentPrice(v, now) }));
      const best = priced.reduce((a, b) => (b.price < a.price ? b : a));
      const own = media.filter((m) => m.valueId === (valueId || null));
      const shown = own.length ? own : media;
      const { average, count: reviewCount } = reviewsOf.get(product.id) ?? EMPTY;
      const place = ranking.indexOf(product.id);
      return {
        key: `${product.id}-${valueId}`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        category: { id: product.categoryId, name: category },
        collections: (collectionsOf.get(product.id) ?? []).map(({ id, name }) => ({ id, name })),
        href: `/tovar/${product.slug}${valueId ? `?rang=${valueId}` : ""}`,
        color: visual ? { id: visual.valueId, name: visual.value, swatch: visual.swatch } : null,
        filters: [
          ...group.flatMap((v) => (valuesOf.get(v.id) ?? []).map((x) => ({ ...x, kind: x.isVisual ? "color" as const : "variant" as const }))),
          ...(factsOf.get(product.id) ?? []).map((x) => ({ ...x, kind: "fact" as const })),
        ]
          .filter((x, i, all) => filterable.has(`${product.categoryId}-${x.attributeId}`) && all.findIndex((y) => y.valueId === x.valueId) === i)
          .map(({ attributeId, name, valueId, value, sort, kind }) => ({ attributeId, name, valueId, value, sort, kind })),
        price: best.price,
        regularPrice: best.regularPrice,
        onSale: best.onSale,
        saleUntil: (best.onSale && best.v.saleUntil?.toISOString()) || null,
        priceVaries: priced.some((p) => p.price !== best.price),
        photos: shown.filter((m) => m.kind === "photo").map((m) => m.path),
        cutout: shown.find((m) => m.kind === "cutout")?.path ?? null,
        publishedAt: product.publishedAt?.getTime() ?? 0,
        rating: reviewCount ? { average, count: reviewCount } : null,
        sold: soldOf.get(product.id) ?? 0,
        rank: place < 0 ? null : place + 1,
        lowest: best.onSale && best.price <= (lowOf.get(best.v.id) ?? best.price),
        variants: group.map((v) => {
          const values = (valuesOf.get(v.id) ?? []).filter((x) => !x.isVisual);
          const perStore = stockOf.get(v.id) ?? [];
          return {
            id: v.id,
            label: values.map((x) => x.value).join(", "),
            ...ownPrice(v, now),
            // Bitta do'kondagi eng ko'p son: buyurtma qatori bitta do'kondan yig'iladi
            available: Math.max(0, ...perStore.map((s) => s.free)),
            stores: Object.fromEntries(perStore.map((s) => [s.storeId, s.free])),
            values: values.map(({ attributeId, valueId, value, sort }) => ({ attributeId, valueId, value, sort })),
          };
        }),
        siblings: [],
      };
    });
    const siblings = cards.map((c) => ({ key: c.key, href: c.href, name: c.color?.name ?? "", swatch: c.color?.swatch ?? null }));
    return cards.map((c) => ({ ...c, siblings }));
  });
});

function ownPrice(v: Parameters<typeof currentPrice>[0], now: Date) {
  const { price, onSale } = currentPrice(v, now);
  return { price, saleUntil: (onSale && v.saleUntil?.toISOString()) || null };
}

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
    const category = byId.get(card.category.id);
    const parent = category?.parentId ? byId.get(category.parentId) : undefined;
    const haystack = normalizeSearch([card.name, card.color?.name, category?.name, parent?.name, ...card.collections.map((c) => c.name), productCode(card.productId)].filter(Boolean).join(" "));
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

/** Har tovardan bitta kartochka: sotuvda bor rangi, bo'lmasa birinchisi */
export function oneEach(cards: Card[]) {
  const picked = new Map<number, Card>();
  for (const card of cards) {
    const had = picked.get(card.productId);
    if (!had || (!inStock(had) && inStock(card))) picked.set(card.productId, card);
  }
  return [...picked.values()];
}

/** Ko'p sotilganlar. Sotuv bo'lmasa, ko'p baho olganlar */
export const popular = (cards: Card[]) =>
  oneEach(cards).filter(inStock).sort((a, b) => b.sold - a.sold || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));

/** "Birga olsangiz" uchun belgilangan tovarlar */
export async function getCompanions(productIds: number[]) {
  if (!productIds.length) return [];
  const rows = await db
    .select({ id: productCompanions.companionId })
    .from(productCompanions)
    .where(inArray(productCompanions.productId, productIds))
    .orderBy(asc(productCompanions.sort));
  const cards = oneEach(await getAllCards());
  return [...new Set(rows.map((r) => r.id))]
    .filter((id) => !productIds.includes(id))
    .flatMap((id) => cards.find((c) => c.productId === id && inStock(c)) ?? []);
}

/** Bosh sahifadagi tayyor obraz. Tugagan tovarning nuqtasi ko'rsatilmaydi */
export async function getLook() {
  const [look] = await db.select().from(looks).where(eq(looks.isActive, true)).orderBy(asc(looks.sort), asc(looks.id)).limit(1);
  if (!look) return null;
  const cards = await getAllCards();
  const points = look.points.flatMap((p) => {
    const own = cards.filter((c) => c.productId === p.productId && inStock(c));
    const card = own.find((c) => c.color?.id === p.valueId) ?? own[0];
    return card ? [{ x: p.x, y: p.y, card }] : [];
  });
  return points.length ? { ...look, points } : null;
}

export const getProductDetails = cache(async (slug: string) => {
  const [product] = await db
    .select({ product: products, category: categories, brand: brands.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(brands, eq(brands.id, products.brandId))
    .where(and(eq(products.slug, slug), eq(products.status, "active")));
  if (!product) return null;
  const rows = await db
    .select({ name: attributes.name, unit: attributes.unit, text: productAttributes.valueText, value: attributeValues.value })
    .from(productAttributes)
    .innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
    .leftJoin(attributeValues, eq(attributeValues.id, productAttributes.valueId))
    .where(eq(productAttributes.productId, product.product.id))
    .orderBy(asc(productAttributes.id));
  const codes = await db.select({ id: productVariants.id, code: productVariants.barcode }).from(productVariants).where(eq(productVariants.productId, product.product.id));
  const facts = new Map<string, string[]>(product.brand ? [["Brend", [product.brand]]] : []);
  for (const r of rows) {
    const shown = `${r.value ?? r.text ?? ""}${r.unit ? ` ${r.unit}` : ""}`;
    facts.set(r.name, [...(facts.get(r.name) ?? []), shown]);
  }
  const barcodes = Object.fromEntries(codes.flatMap(({ id, code }) => (code && isFactoryCode(code) ? [[id, code]] : [])));
  return { ...product.product, category: product.category, brand: product.brand, barcodes, facts: [...facts].map(([name, v]) => ({ name, value: v.join(", ") })) };
});
