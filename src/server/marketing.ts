import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, max, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  adLinks, adVisits, attributes, attributeValues, banners, categories, categoryAttributes, collectionProducts, collections, deliveryZones, orders, products, productVariants,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import { addDays, formatSom, RETURN_POLICY, slugify, tashkentDay } from "@/lib/format";
import { isEmptyRule, PLACES, type CollectionRule, type Place } from "@/lib/home";
import { repriced } from "@/lib/repricing";
import { changed, withChanges } from "./changes";
import { isPlace, REGIONS } from "@/lib/regions";
import { need, type Actor } from "./actor";
import { isUniqueViolation, setActor } from "./products";
import { audit } from "./staff-auth";

const name = z.string().trim().min(2, "Nomini yozing").max(120);
const day = z.union([z.literal(""), z.iso.date("Sanani tanlang")]);
/** Kun boshi va kun oxiri Toshkent vaqti bilan. "31-dekabrgacha" degani 31-dekabr ham kiradi */
const startOf = (d: string) => (d ? new Date(`${d}T00:00:00+05:00`) : null);
const endOf = (d: string) => startOf(d && addDays(d, 1));
const inOrder = (x: { from: string; until: string }) => !x.from || !x.until || x.from <= x.until;
const WRONG_ORDER = "Tugash kuni boshlanish kunidan oldin";
export const lastDay = (end: Date) => tashkentDay(new Date(end.getTime() - 1000));
const sitePath = z.string().trim().max(200).regex(/^\/(?!\/)[^\s\\]*$/, "Sahifani tanlang");

// ---------------------------------------------------------------- Chegirma

const repriceSchema = z.object({
  productIds: z.array(z.number().int()).min(1, "Kamida bitta tovarni belgilang").max(500),
  kind: z.enum(["sale", "down", "up"]),
  unit: z.enum(["percent", "sum"]),
  value: z.number({ error: "Qanchaga o'zgarishini yozing" }).int().positive("Qanchaga o'zgarishini yozing"),
  from: day,
  until: day,
}).refine((v) => !v.until || v.until >= (v.from || tashkentDay()), "Tugash kuni boshlanishidan oldin bo'lmasin");

/**
 * Belgilangan tovarlar narxini birdan o'zgartiradi. Chegirmada muddat tugagach, asosiy narx o'zi qaytadi.
 * Asosiy narx o'zgarganda chegirma qoladi, faqat yangi narxdan past bo'lmay qolgani olib tashlanadi.
 */
export async function reprice(actor: Actor, raw: z.input<typeof repriceSchema>) {
  need(actor, "narx");
  const input = repriceSchema.parse(raw);
  return db.transaction(async (tx) => {
    await setActor(tx, actor);
    const rows = await tx
      .select({ id: productVariants.id, productId: productVariants.productId, price: productVariants.price, name: products.name })
      .from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
      .where(inArray(productVariants.productId, input.productIds)).orderBy(asc(productVariants.id)).for("update", { of: productVariants });
    if (!rows.length) throw new UserError("Tovar topilmadi");
    const next = rows.map((r) => {
      const price = repriced(r.price, input);
      if (price === null) throw new UserError(`${r.name}: ${formatSom(r.price)}ni bunchaga o'zgartirib bo'lmaydi`);
      return price;
    });
    const list = sql`unnest(${sql.param(rows.map((r) => r.id))}::int[], ${sql.param(next)}::bigint[]) as n(id, price)`;
    if (input.kind === "sale") {
      await tx.execute(sql`update product_variants v set sale_price = n.price, sale_from = ${startOf(input.from)?.toISOString() ?? null}::timestamptz,
        sale_until = ${endOf(input.until)?.toISOString() ?? null}::timestamptz from ${list} where v.id = n.id`);
    } else {
      const keep = sql`v.sale_price < n.price`;
      await tx.execute(sql`update product_variants v set price = n.price, sale_price = case when ${keep} then v.sale_price end,
        sale_from = case when ${keep} then v.sale_from end, sale_until = case when ${keep} then v.sale_until end from ${list} where v.id = n.id`);
    }
    const n = new Set(rows.map((r) => r.productId)).size, names = [...new Set(rows.map((r) => r.name))].slice(0, 10).join(", ");
    if (input.kind === "sale") await audit(tx, actor.id, "discount_set", "discount", input.value, { products: n, names, [input.unit]: input.value, until: input.until });
    else await audit(tx, actor.id, "prices_changed", "discount", input.value, { products: n, names, [input.unit]: input.value, up: input.kind === "up" });
    return n;
  });
}

export async function removeDiscount(actor: Actor, productId: number) {
  need(actor, "narx");
  await db.transaction(async (tx) => {
    await setActor(tx, actor);
    const [product] = await tx.select({ name: products.name }).from(products).where(eq(products.id, productId));
    await tx.update(productVariants).set({ salePrice: null, saleFrom: null, saleUntil: null })
      .where(and(eq(productVariants.productId, productId), isNotNull(productVariants.salePrice)));
    await audit(tx, actor.id, "discount_removed", "product", productId, { ...product });
  });
}

const productImage = sql<string | null>`(select m.path from product_media m where m.product_id = products.id and m.kind = 'photo' order by m.sort, m.id limit 1)`;

export const listDiscounts = () =>
  db
    .select({
      id: products.id, name: products.name, image: productImage,
      price: sql<number>`min(${productVariants.price})`.mapWith(Number),
      salePrice: sql<number>`min(${productVariants.salePrice})`.mapWith(Number),
      percent: sql<number>`max(round(100 - ${productVariants.salePrice} * 100.0 / ${productVariants.price}))`.mapWith(Number),
      from: max(productVariants.saleFrom), until: max(productVariants.saleUntil),
    })
    .from(products)
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .where(and(isNotNull(productVariants.salePrice), or(isNull(productVariants.saleUntil), gt(productVariants.saleUntil, sql`now()`))))
    .groupBy(products.id)
    .orderBy(desc(products.id));

// ---------------------------------------------------------------- Bannerlar

export const BANNER_THEMES = { violet: "Och binafsha", deep: "To'q binafsha", green: "Yashil" };
const bannerSchema = z.object({
  title: name, subtitle: z.string().trim().max(160), buttonText: z.string().trim().min(2, "Tugma yozuvini kiriting").max(40),
  href: sitePath, theme: z.enum(["violet", "deep", "green"]), sort: z.number({ error: "Tartib raqamini yozing" }).int().min(0).max(999), until: day,
  from: day, place: z.enum(Object.keys(PLACES) as [Place, ...Place[]]),
}).refine(inOrder, WRONG_ORDER);
export const listBanners = () => db.select().from(banners).orderBy(asc(banners.sort), asc(banners.id));

export async function saveBanner(actor: Actor, id: number | null, raw: z.input<typeof bannerSchema>, images: string[]) {
  need(actor, "sayt");
  const { from, until, ...input } = bannerSchema.parse(raw);
  const values = { ...input, startsAt: startOf(from), endsAt: endOf(until), ...(images.length && { images }) };
  if (!id && !images.length) throw new UserError("Banner uchun surat tanlang");
  const [before] = id ? await db.select().from(banners).where(eq(banners.id, id)) : [];
  const [row] = id
    ? await db.update(banners).set(values).where(eq(banners.id, id)).returning({ id: banners.id })
    : await db.insert(banners).values(values).returning({ id: banners.id });
  if (!row) throw new UserError("Banner topilmadi");
  await audit(db, actor.id, "banner_saved", "banner", row.id, { name: input.title, ...withChanges(changed(before, values, {
    title: "Sarlavha", subtitle: "Qo'shimcha matn", buttonText: "Tugma yozuvi", href: "Ochiladigan sahifa", theme: ["Rangi", "word", BANNER_THEMES], sort: "Tartib raqami", startsAt: "Boshlanish vaqti", endsAt: "Tugash vaqti", place: ["Qayerda", "word", PLACES], images: ["Suratlar", "image"],
  })) });
}

export async function toggleBanner(actor: Actor, id: number, isActive: boolean) {
  need(actor, "sayt");
  const [row] = await db.update(banners).set({ isActive }).where(eq(banners.id, id)).returning({ name: banners.title });
  await audit(db, actor.id, isActive ? "banner_shown" : "banner_hidden", "banner", id, { ...row });
}

// ---------------------------------------------------------------- To'plamlar

const ids = z.array(z.number().int().positive()).max(100);
const ruleSchema = z.object({
  values: ids, categories: ids, sale: z.boolean(), fresh: z.boolean(),
  maxPrice: z.number({ error: "Narxni raqam bilan yozing" }).int().min(1000, "Narx kamida 1 000 so'm bo'lsin").max(1_000_000_000).nullable(),
});
const collectionSchema = z.object({
  name, subtitle: z.string().trim().max(200), isActive: z.boolean(), from: day, until: day, rule: ruleSchema,
}).refine(inOrder, WRONG_ORDER);

export const listCollections = () =>
  db.select().from(collections).orderBy(asc(collections.sort), asc(collections.id));

/** Shart tanlash uchun: hamma ma'lumot qiymatlari va bo'limlar */
export async function ruleOptions() {
  const [values, nodes] = await Promise.all([
    db.select({ id: attributeValues.id, value: attributeValues.value, attributeId: attributes.id, name: attributes.name })
      .from(attributeValues).innerJoin(attributes, eq(attributes.id, attributeValues.attributeId))
      .where(eq(attributes.type, "choice")).orderBy(asc(attributes.id), asc(attributeValues.sort), asc(attributeValues.id)),
    db.select({ id: categories.id, name: categories.name, parentId: categories.parentId }).from(categories).orderBy(asc(categories.sort), asc(categories.id)),
  ]);
  const nameOf = new Map(nodes.map((c) => [c.id, c.name]));
  return {
    attributes: [...Map.groupBy(values, (v) => v.attributeId)].map(([id, list]) => ({ id, name: list[0]!.name, values: list.map(({ id, value }) => ({ id, value })) })),
    categories: nodes.map((c) => ({ id: c.id, name: c.name, parent: c.parentId === null ? null : nameOf.get(c.parentId) ?? null })),
  };
}

async function ruleText(rule: CollectionRule) {
  const { attributes: facts, categories: nodes } = await ruleOptions();
  return [
    ...facts.flatMap((a) => a.values.filter((v) => rule.values.includes(v.id)).map((v) => `${a.name}: ${v.value}`)),
    ...nodes.filter((c) => rule.categories.includes(c.id)).map((c) => c.name),
    ...(rule.maxPrice === null ? [] : [`${formatSom(rule.maxPrice)}gacha`]), ...(rule.sale ? ["chegirmada"] : []), ...(rule.fresh ? ["yangi"] : []),
  ].join(", ");
}

/** Bosh sahifada birinchi uchta to'plam va menyuda ham shu tartib */
export async function moveCollection(actor: Actor, id: number, step: -1 | 1) {
  need(actor, "sayt");
  await db.transaction(async (tx) => {
    const list = await tx.select({ id: collections.id, name: collections.name }).from(collections).orderBy(asc(collections.sort), asc(collections.id)).for("update");
    const at = list.findIndex((c) => c.id === id), row = list[at];
    if (!row) throw new UserError("To'plam topilmadi");
    if (!list[at + step]) return;
    [list[at], list[at + step]] = [list[at + step]!, row];
    for (const [sort, c] of list.entries()) await tx.update(collections).set({ sort }).where(eq(collections.id, c.id));
    await audit(tx, actor.id, "collection_saved", "collection", id, { name: row.name, ...withChanges([["Tartib raqami", String(at + 1), String(at + step + 1)]]) });
  });
}

export async function getCollectionForAdmin(id: number) {
  const [collection] = await db.select().from(collections).where(eq(collections.id, id));
  if (!collection) return null;
  const inside = await db
    .select({ id: products.id, name: products.name, image: productImage, status: products.status })
    .from(collectionProducts)
    .innerJoin(products, eq(products.id, collectionProducts.productId))
    .where(eq(collectionProducts.collectionId, id))
    .orderBy(asc(collectionProducts.sort), asc(products.id));
  return { ...collection, products: inside };
}

export async function saveCollection(actor: Actor, id: number | null, raw: z.input<typeof collectionSchema>, image: string | null) {
  need(actor, "sayt");
  const { from, until, rule, ...input } = collectionSchema.parse(raw);
  const values = { ...input, startsAt: startOf(from), endsAt: endOf(until), rule: isEmptyRule(rule) ? null : rule, ...(image && { image }) };
  const known = async (r: CollectionRule | null | undefined) => (r ? ruleText(r) : null);
  const [before] = id ? await db.select().from(collections).where(eq(collections.id, id)) : [];
  let saved = id;
  if (id) {
    const changed = await db.update(collections).set(values).where(eq(collections.id, id)).returning({ id: collections.id });
    if (!changed.length) throw new UserError("To'plam topilmadi");
  } else {
    const [last] = await db.select({ sort: max(collections.sort) }).from(collections);
    const [row] = await db
      .insert(collections)
      .values({ ...values, slug: `${slugify(input.name) || "toplam"}-${Date.now().toString(36)}`, sort: (last?.sort ?? 0) + 1 })
      .returning({ id: collections.id });
    saved = row!.id;
  }
  await audit(db, actor.id, "collection_saved", "collection", saved!, { name: input.name, ...withChanges(changed(before && { ...before, rule: await known(before.rule) }, { ...values, rule: await known(values.rule) }, { name: "Nomi", subtitle: "Qo'shimcha matn", isActive: "Saytda", image: ["Surat", "image"], startsAt: "Boshlanish vaqti", endsAt: "Tugash vaqti", rule: "O'zi qo'shiladigan tovarlar" })) });
  return saved!;
}

export async function changeCollectionProduct(actor: Actor, collectionId: number, productId: number, add: boolean) {
  need(actor, "sayt");
  const pair = and(eq(collectionProducts.collectionId, collectionId), eq(collectionProducts.productId, productId));
  const [collection] = await db.select({ name: collections.name }).from(collections).where(eq(collections.id, collectionId));
  const record = (product = "") => audit(db, actor.id, add ? "collection_product_added" : "collection_product_removed", "collection", collectionId, { name: `${collection?.name ?? ""}: ${product}` });
  if (!add) {
    await db.delete(collectionProducts).where(pair);
    const [gone] = await db.select({ name: products.name }).from(products).where(eq(products.id, productId));
    return record(gone?.name);
  }
  const [found] = await db.select({ name: products.name }).from(products).where(eq(products.id, productId));
  if (!found) throw new UserError("Tovarni tanlang");
  const [last] = await db.select({ sort: max(collectionProducts.sort) }).from(collectionProducts).where(eq(collectionProducts.collectionId, collectionId));
  await db.insert(collectionProducts).values({ collectionId, productId, sort: (last?.sort ?? 0) + 1 }).onConflictDoNothing();
  await record(found.name);
}

// ---------------------------------------------------------------- Reklama havolalari

const spend = z.number({ error: "Sarfni raqam bilan yozing" }).int().min(0).max(10_000_000_000);
const adSchema = z.object({ name, channel: z.string().trim().min(2).max(40), spend });

export const listAds = () =>
  db
    .select({
      ad: adLinks,
      visits: sql<number>`(select count(*) from ${adVisits} x where x.ad_link_id = ad_links.id)`.mapWith(Number),
      orders: sql<number>`(select count(*) from ${orders} o where o.ad_link_id = ad_links.id and o.status <> 'cancelled')`.mapWith(Number),
      revenue: sql<number>`(select coalesce(sum(o.items_total - o.promo_discount - o.bonus_used), 0) from ${orders} o where o.ad_link_id = ad_links.id and o.status = 'delivered')`.mapWith(Number),
    })
    .from(adLinks)
    .orderBy(desc(adLinks.isActive), desc(adLinks.id));

export async function createAd(actor: Actor, raw: z.input<typeof adSchema>) {
  need(actor, "reklama");
  const input = adSchema.parse(raw);
  const code = `${slugify(input.name).slice(0, 20).replace(/-$/, "") || "havola"}-${Math.random().toString(36).slice(2, 6)}`;
  const [row] = await db.insert(adLinks).values({ ...input, code }).returning({ id: adLinks.id });
  await audit(db, actor.id, "ad_created", "ad", row!.id, { name: input.name });
}

export async function updateAd(actor: Actor, id: number, raw: { spend: number; isActive: boolean }) {
  need(actor, "reklama");
  const values = { spend: spend.parse(raw.spend), isActive: raw.isActive };
  const [before] = await db.select().from(adLinks).where(eq(adLinks.id, id));
  if (!before) throw new UserError("Havola topilmadi");
  await db.update(adLinks).set(values).where(eq(adLinks.id, id));
  await audit(db, actor.id, "ad_saved", "ad", id, { name: before.name, ...withChanges(changed(before, values, { spend: ["Sarf", "som"], isActive: "Ishlayapti" })) });
}

// ---------------------------------------------------------------- Yetkazish hududlari

const zoneSchema = z.object({
  name,
  region: z.string().max(60).default(""), district: z.string().max(60).default(""),
  price: z.number({ error: "Narxni yozing. Bepul bo'lsa, 0" }).int().min(0).max(10_000_000),
  freeFrom: z.number({ error: "Bepul chegarasini raqam bilan yozing" }).int().positive().nullable(),
  daysMin: z.number({ error: "Kunni yozing" }).int().min(0).max(60),
  daysMax: z.number({ error: "Kunni yozing" }).int().min(0).max(60),
  isActive: z.boolean(),
}).refine((v) => v.daysMax >= v.daysMin, "Eng ko'p kun eng kamidan kichik bo'lmasin")
  .refine((v) => (v.district ? isPlace(v) : !v.region || Object.hasOwn(REGIONS, v.region)), "Viloyat va tumanni ro'yxatdan tanlang");

export const listZones = () => db.select().from(deliveryZones).orderBy(desc(deliveryZones.isActive), asc(deliveryZones.sort), asc(deliveryZones.id));

export async function saveZone(actor: Actor, id: number | null, raw: z.input<typeof zoneSchema>) {
  need(actor, "dokonlar");
  const values = zoneSchema.parse(raw);
  const [before] = id ? await db.select().from(deliveryZones).where(eq(deliveryZones.id, id)) : [];
  try {
    if (id) await db.update(deliveryZones).set(values).where(eq(deliveryZones.id, id));
    else {
      const [last] = await db.select({ sort: max(deliveryZones.sort) }).from(deliveryZones);
      await db.insert(deliveryZones).values({ ...values, sort: (last?.sort ?? 0) + 1 });
    }
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Bu hudud ro'yxatda bor");
    throw error;
  }
  await audit(db, actor.id, "zone_saved", "zone", id ?? "yangi", { name: values.name, ...(before ? withChanges(changed(before, values, {
    name: "Nomi", region: "Viloyat", district: "Tuman", price: ["Narxi", "som"], freeFrom: ["Shu summadan bepul", "som"], daysMin: "Eng kam kun", daysMax: "Eng ko'p kun", isActive: "Ishlayapti",
  })) : { price: values.price }) });
}

// ---------------------------------------------------------------- Kategoriyalar

const categorySchema = z.object({
  name,
  returnPolicy: z.enum(["exchange_and_refund", "exchange_only", "defect_only"]),
  returnDays: z.number({ error: "Necha kunligini yozing" }).int().min(0).max(365),
  description: z.string().trim().max(2000, "Matn 2000 belgidan oshmasin"),
  isActive: z.boolean(),
});

export const listCategoriesForAdmin = () =>
  db
    .select({
      c: categories,
      products: sql<number>`(select count(*) from ${products} p where p.category_id = categories.id)`.mapWith(Number),
      axes: sql<string | null>`(select string_agg(a.name, ', ' order by ca.sort) from ${categoryAttributes} ca join ${attributes} a on a.id = ca.attribute_id where ca.category_id = categories.id and ca.is_variant)`,
    })
    .from(categories)
    .orderBy(asc(categories.sort), asc(categories.id));

export async function saveCategory(actor: Actor, id: number, raw: z.input<typeof categorySchema>) {
  need(actor, "tovar_ozgartirish");
  const values = categorySchema.parse(raw);
  const [before] = await db.select().from(categories).where(eq(categories.id, id));
  await db.update(categories).set(values).where(eq(categories.id, id));
  await audit(db, actor.id, "category_saved", "category", id, { name: values.name, ...withChanges(changed(before, values, {
    name: "Nomi", returnPolicy: ["Qaytarish qoidasi", "word", RETURN_POLICY], returnDays: "Qaytarish kuni", description: "Tavsif", isActive: "Saytda",
  })) });
}

/** Yangi tur. Razmer, rang va filtrlari namuna qilib olingan turdan ko'chiriladi */
/** parentId bo'lmasa yangi bo'lim ochiladi, likeId bo'lmasa turning xususiyatlari keyin tanlanadi */
export async function createCategory(actor: Actor, raw: { name: string; parentId: number | null; likeId: number | null }) {
  need(actor, "tovar_ozgartirish");
  const title = name.parse(raw.name);
  await db.transaction(async (tx) => {
    const [parent] = await tx.select().from(categories).where(and(eq(categories.id, raw.parentId ?? 0), isNull(categories.parentId)));
    const [like] = await tx.select().from(categories).where(eq(categories.id, raw.likeId ?? 0));
    if (raw.parentId && !parent) throw new UserError("Bo'limni tanlang");
    if (raw.likeId && !like) throw new UserError("Qaysi turga o'xshashini tanlang");
    const [last] = await tx.select({ sort: max(categories.sort) }).from(categories).where(parent ? eq(categories.parentId, parent.id) : isNull(categories.parentId));
    const [row] = await tx
      .insert(categories)
      .values({
        name: title, parentId: parent?.id ?? null, slug: `${parent ? `${parent.slug}-` : ""}${slugify(title) || "tur"}-${Date.now().toString(36)}`, sort: (last?.sort ?? 0) + 1,
        ...(like && { returnPolicy: like.returnPolicy, returnDays: like.returnDays, tracksExpiry: like.tracksExpiry, measures: like.measures }),
      })
      .returning({ id: categories.id });
    const own = like ? await tx.select().from(categoryAttributes).where(eq(categoryAttributes.categoryId, like.id)) : [];
    if (own.length) await tx.insert(categoryAttributes).values(own.map((a) => ({ ...a, categoryId: row!.id })));
    await audit(tx, actor.id, "category_created", "category", row!.id, { name: title });
  });
}
