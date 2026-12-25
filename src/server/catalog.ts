import { codeForms } from "@/lib/scan";
import { and, asc, avg, count, countDistinct, desc, eq, inArray, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  attributes, attributeValues, brands, categories, categoryAttributes, collectionProducts, collections, looks, orderItems, orders,
  priceHistory, productAttributes, productCompanions, productMedia, products, productVariants, reviews, stock, stores, variantValues,
} from "@/db/schema";
import { slugify, tashkentDay } from "@/lib/format";
import { fitsRule, ofTheDay } from "@/lib/home";
import { byView, MEASURES, isMeasure } from "@/lib/product-details";
import { isFactoryCode } from "@/lib/seo";
import { live } from "./content";
import { getLang, getTr, translateAll, translators, trLabel } from "./i18n";
import { currentPrice } from "./pricing";
import { shared } from "./shared";

export type CategoryNode = { id: number; slug: string; name: string; image: string | null; description: string; parentId: number | null };

export const getRawCategories = () => loadCategories();
const loadCategories = cache((): Promise<CategoryNode[]> =>
  db
    .select({
      id: categories.id, slug: categories.slug, name: categories.name, image: categories.image, description: categories.description, parentId: categories.parentId,
    })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sort), asc(categories.id)),
);

export const getCategories = cache(async () => {
  const rows = await loadCategories();
  const tr = await translateAll(rows.map((c) => c.description));
  return rows.map((c) => ({ ...c, name: tr(c.name), description: tr(c.description) }));
});

const loadStores = cache(() =>
  db.select().from(stores).where(eq(stores.isActive, true)).orderBy(asc(stores.sort), asc(stores.id)),
);
export const getStores = cache(async () => {
  const [rows, tr] = await Promise.all([loadStores(), getTr()]);
  return rows.map((s) => ({ ...s, name: tr(s.name), address: tr(s.address), landmark: tr(s.landmark), hours: tr(s.hours) }));
});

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
  /** type: filtr manzilidagi nomi, hamma tilda bir xil */
  category: { id: number; name: string; type: string };
  /** Eng yuqori bo'lim: ayollar, qizlar. O'zi yuqorida bo'lsa, o'zi */
  department: { id: number; name: string };
  brand: { id: number; name: string } | null;
  collections: { id: number; name: string }[];
  href: string;
  color: { id: number; name: string; swatch: string | null } | null;
  /** Filtrda chiqadigan xususiyatlar: razmer ham, mato kabi ma'lumot ham. Kategoriya sozlamasida belgilanadi */
  filters: { attributeId: number; name: string; valueId: number; value: string; sort: number; kind: "color" | "variant" | "fact" }[];
  price: number;
  regularPrice: number;
  onSale: boolean;
  saleUntil: string | null;
  /** Chegirma boshlanishi yoki tugashi sabab narx o'zi almashadigan eng yaqin payt */
  nextPriceAt: number | null;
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

/** Sotuvdagi tovarlar kartochkalari. O'zgarish saytda ko'pi bilan shuncha soniyada ko'rinadi */
const CARD_SECONDS = 5;
/** Hech narsa o'zgarmasa ham shuncha daqiqada yangilanadi: 30 va 90 kunlik hisoblar siljib boradi */
const CARD_MINUTES = 15;
const collectCards = shared(async (): Promise<Card[]> => {
  const active = eq(products.status, "active");
  const [productRows, variantRows, valueRows, mediaRows, stockRows, reviewRows, soldRows, lowRows, collectionRows, pinnedRows, factRows, filterRows, categoryRows] = await Promise.all([
    db
      .select({ product: { id: products.id, slug: products.slug, name: products.name, categoryId: products.categoryId, brandId: products.brandId, publishedAt: products.publishedAt }, category: categories.name, brand: brands.name })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .leftJoin(brands, eq(brands.id, products.brandId))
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
      .select({ m: { id: productMedia.id, productId: productMedia.productId, valueId: productMedia.valueId, kind: productMedia.kind, path: productMedia.path, view: productMedia.view, sort: productMedia.sort } })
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
      .select({ id: collections.id, name: collections.name, rule: collections.rule })
      .from(collections)
      .where(and(eq(collections.isActive, true), live(collections.startsAt, collections.endsAt)))
      .orderBy(asc(collections.sort), asc(collections.id)),
    db.select({ productId: collectionProducts.productId, id: collectionProducts.collectionId }).from(collectionProducts),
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
    // Yashirilgan bo'lim ham kerak: ichidagi tovar sotuvda bo'lishi mumkin
    db.select({ id: categories.id, name: categories.name, parentId: categories.parentId }).from(categories),
  ]);
  const categoryOf = new Map(categoryRows.map((c) => [c.id, c]));
  const rootOf = (id: number) => {
    let at = categoryOf.get(id)!;
    for (let i = 0; at.parentId !== null && i < 10; i++) at = categoryOf.get(at.parentId) ?? at;
    return { id: at.id, name: at.name };
  };

  const valuesOf = Map.groupBy(valueRows, (r) => r.variantId);
  const stockOf = Map.groupBy(stockRows, (r) => r.variantId);
  const variantsOf = Map.groupBy(variantRows.map((r) => r.v), (v) => v.productId);
  const mediaOf = Map.groupBy(mediaRows.map((r) => r.m), (m) => m.productId);
  const reviewsOf = new Map(reviewRows.map((r) => [r.productId, r]));
  const soldOf = new Map(soldRows.map((r) => [r.productId, r.n]));
  const lowOf = new Map(lowRows.map((r) => [r.variantId, r.low]));
  const factsOf = Map.groupBy(factRows, (r) => r.productId);
  const filterable = new Set(filterRows.map((r) => `${r.categoryId}-${r.attributeId}`));
  const pinned = new Set(pinnedRows.map((r) => `${r.id}-${r.productId}`));
  const attributeOf = new Map([...valueRows, ...factRows].map((x) => [x.valueId, x.attributeId]));
  const chainOf = (id: number) => { const list = [id]; for (let at = categoryOf.get(id); at?.parentId && list.length < 10; at = categoryOf.get(at.parentId)) list.push(at.parentId); return list; };
  const ranking = productRows
    .map(({ product }) => product.id)
    .filter((id) => (soldOf.get(id) ?? 0) >= RANK_MIN)
    .sort((a, b) => soldOf.get(b)! - soldOf.get(a)!)
    .slice(0, 3);
  const now = new Date();

  return productRows.flatMap(({ product, category, brand }) => {
    const variants = (variantsOf.get(product.id) ?? []).sort(byOrder);
    const media = (mediaOf.get(product.id) ?? []).sort((a, b) => byView(a, b) || byOrder(a, b));
    const groups = Map.groupBy(variants, (v) => valuesOf.get(v.id)?.find((x) => x.isVisual)?.valueId ?? 0);
    const cards = [...groups].map(([valueId, group]): Card => {
      const visual = valuesOf.get(group[0]!.id)?.find((x) => x.isVisual);
      const priced = group.map((v) => ({ v, ...currentPrice(v, now) }));
      const best = priced.reduce((a, b) => (b.price < a.price ? b : a));
      const own = media.filter((m) => m.valueId === (valueId || null));
      const shown = own.length ? own : media;
      const { average, count: reviewCount } = reviewsOf.get(product.id) ?? EMPTY;
      const place = ranking.indexOf(product.id);
      const facts = factsOf.get(product.id) ?? [], publishedAt = product.publishedAt?.getTime() ?? 0;
      const traits = { values: [...group.flatMap((v) => valuesOf.get(v.id) ?? []), ...facts], categories: chainOf(product.categoryId), price: best.price, onSale: best.onSale, publishedAt };
      return {
        key: `${product.id}-${valueId}`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        category: { id: product.categoryId, name: category, type: slugify(category) },
        department: rootOf(product.categoryId),
        brand: brand === null ? null : { id: product.brandId!, name: brand },
        collections: collectionRows.filter((c) => pinned.has(`${c.id}-${product.id}`) || (c.rule && fitsRule(c.rule, traits, attributeOf, now.getTime()))).map(({ id, name }) => ({ id, name })),
        href: `/tovar/${product.slug}${valueId ? `?rang=${valueId}` : ""}`,
        color: visual ? { id: visual.valueId, name: visual.value, swatch: visual.swatch } : null,
        filters: [
          ...group.flatMap((v) => (valuesOf.get(v.id) ?? []).map((x) => ({ ...x, kind: x.isVisual ? "color" as const : "variant" as const }))),
          ...facts.map((x) => ({ ...x, kind: "fact" as const })),
        ]
          .filter((x, i, all) => filterable.has(`${product.categoryId}-${x.attributeId}`) && all.findIndex((y) => y.valueId === x.valueId) === i)
          .map(({ attributeId, name, valueId, value, sort, kind }) => ({ attributeId, name, valueId, value, sort, kind })),
        price: best.price,
        regularPrice: best.regularPrice,
        onSale: best.onSale,
        saleUntil: (best.onSale && best.v.saleUntil?.toISOString()) || null,
        nextPriceAt: group.flatMap((v) => (v.salePrice === null ? [] : [v.saleFrom, v.saleUntil])).map((d) => d?.getTime() ?? 0).filter((at) => at > now.getTime()).sort((a, b) => a - b)[0] ?? null,
        priceVaries: priced.some((p) => p.price !== best.price),
        photos: shown.filter((m) => m.kind === "photo").map((m) => m.path),
        cutout: shown.find((m) => m.kind === "cutout")?.path ?? null,
        publishedAt,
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
}, {
  check: CARD_SECONDS,
  version: async () => (await db.execute<{ v: string }>(sql`select last_value::text || is_called as v from catalog_version`)).rows[0]!.v,
  // Chegirma tugaydigan yoki boshlanadigan payt kelsa, narx o'sha zahoti almashadi
  freshUntil: (cards, now) => Math.min(now + CARD_MINUTES * 60_000, ...cards.map((c) => c.nextPriceAt ?? Infinity)),
});
/** Bitta sahifa davomida ro'yxat almashib qolmaydi */
const loadCards = cache(() => collectCards());
/** Tarjima qilinmagan ro'yxat, getAllCards bilan bir xil tartibda: qidiruv uchun */
export const getRawCards = () => loadCards();

/** Kartochkalar xaridor tilida. Raqam, havola va filtr belgilari o'zgarmaydi */
export const getAllCards = cache(async (): Promise<Card[]> => {
  const [cards, tr, lang] = await Promise.all([loadCards(), getTr(), getLang()]);
  if (lang === "uz") return cards;
  return cards.map((c) => ({
    ...c, name: tr(c.name), category: { ...c.category, name: tr(c.category.name) }, department: { ...c.department, name: tr(c.department.name) },
    collections: c.collections.map((x) => ({ ...x, name: tr(x.name) })),
    color: c.color && { ...c.color, name: tr(c.color.name) },
    filters: c.filters.map((x) => ({ ...x, name: tr(x.name), value: tr(x.value) })),
    variants: c.variants.map((v) => ({ ...v, label: trLabel(tr, v.label), values: v.values.map((x) => ({ ...x, value: tr(x.value) })) })),
    siblings: c.siblings.map((x) => ({ ...x, name: tr(x.name) })),
  }));
});

function ownPrice(v: Parameters<typeof currentPrice>[0], now: Date) {
  const { price, onSale } = currentPrice(v, now);
  return { price, saleUntil: (onSale && v.saleUntil?.toISOString()) || null };
}

/** Yorliqdagi kod bo'yicha sotuvdagi tovar va uning aynan shu razmeri */
export async function findByCode(code: string) {
  const [row] = await db.select({ id: productVariants.id }).from(productVariants).where(inArray(productVariants.barcode, codeForms(code))).limit(1);
  if (!row) return null;
  for (const card of await getAllCards()) {
    const variant = card.variants.find((v) => v.id === row.id);
    if (variant) return { card, variant };
  }
  return null;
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

export const getCollections = cache(async () => {
  const rows = await db.select().from(collections).where(and(eq(collections.isActive, true), live(collections.startsAt, collections.endsAt))).orderBy(asc(collections.sort), asc(collections.id));
  const tr = await getTr();
  return rows.map((c) => ({ ...c, name: tr(c.name), subtitle: tr(c.subtitle) }));
});

export async function getCollectionCards(collectionId: number) {
  const rows = await db
    .select({ productId: collectionProducts.productId })
    .from(collectionProducts)
    .where(eq(collectionProducts.collectionId, collectionId))
    .orderBy(asc(collectionProducts.sort));
  const position = new Map(rows.map((r, i) => [r.productId, i]));
  // Avval qo'lda qo'shilganlari, xodim qo'ygan tartibda. Keyin shartga moslari, yangisi oldin
  return (await getAllCards())
    .filter((c) => c.collections.some((x) => x.id === collectionId))
    .sort((a, b) => (position.get(a.productId) ?? Infinity) - (position.get(b.productId) ?? Infinity) || 0);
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
/** Bosh sahifadagi obraz. Bir nechtasi yoqilgan bo'lsa, har kuni navbatdagisi. Tovari tugaganlari navbatga kirmaydi */
export async function getLook() {
  const [rows, cards, tr] = await Promise.all([db.select().from(looks).where(eq(looks.isActive, true)).orderBy(asc(looks.sort), asc(looks.id)), getAllCards(), getTr()]);
  const ready = rows.flatMap((look) => {
    const points = look.points.flatMap((p) => {
      const own = cards.filter((c) => c.productId === p.productId && inStock(c));
      const card = own.find((c) => c.color?.id === p.valueId) ?? own[0];
      return card ? [{ x: p.x, y: p.y, card }] : [];
    });
    return points.length ? [{ ...look, points }] : [];
  });
  const look = ofTheDay(ready, tashkentDay());
  return look ? { ...look, title: tr(look.title), subtitle: tr(look.subtitle) } : null;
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
    .select({ slug: attributes.slug, name: attributes.name, unit: attributes.unit, text: productAttributes.valueText, value: attributeValues.value })
    .from(productAttributes)
    .innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
    .leftJoin(attributeValues, eq(attributeValues.id, productAttributes.valueId))
    .where(eq(productAttributes.productId, product.product.id))
    .orderBy(asc(productAttributes.id));
  const codes = await db.select({ id: productVariants.id, code: productVariants.barcode }).from(productVariants).where(eq(productVariants.productId, product.product.id));
  const { category } = product;
  const tr = await translateAll([product.product.description, category.description, ...rows.map((r) => r.text ?? "")]);
  const facts = new Map<string, { slug: string; values: string[] }>(product.brand ? [[tr("Brend"), { slug: "brend", values: [product.brand] }]] : []);
  for (const r of rows) {
    const shown = `${trLabel(tr, r.value ?? r.text ?? "")}${r.unit ? ` ${tr(r.unit)}` : ""}`, name = tr(r.name);
    facts.set(name, { slug: r.slug, values: [...(facts.get(name)?.values ?? []), shown] });
  }
  const barcodes = Object.fromEntries(codes.flatMap(({ id, code }) => (code && isFactoryCode(code) ? [[id, code]] : [])));
  // Faqat shu turda so'raladigan va kamida bitta razmerda yozilgan o'lchamlar
  const measures = category.measures.filter((m) => isMeasure(m) && Object.values(product.product.measures).some((row) => row[m] !== undefined)).map((key) => ({ key, name: MEASURES[key] }));
  const videos = Object.fromEntries((await db.select({ valueId: productMedia.valueId, path: productMedia.path }).from(productMedia).where(and(eq(productMedia.productId, product.product.id), eq(productMedia.kind, "video"))))
    .map((m) => [m.valueId ?? 0, m.path]));
  return {
    ...product.product, videos, measured: measures, name: tr(product.product.name), description: tr(product.product.description),
    category: { ...category, name: tr(category.name), description: tr(category.description) }, brand: product.brand, barcodes, facts: [...facts].map(([name, { slug, values }]) => ({ slug, name, value: values.join(", ") })),
  };
});
