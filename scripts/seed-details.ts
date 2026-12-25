/**
 * Namunaning uchinchi qismi: mato, fasl, davlat kabi xususiyatlar, razmer o'lchamlari, model bo'yi va batafsil sharhlar.
 * Raqamlar o'ylab topilgan, faqat sinov saytida ko'rinishi uchun. Bir marta ishlaydi: "Mato" xususiyati bo'lsa, tegmaydi.
 */
import "./env";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { sizeKey, type Fit, type Measure, type Measures, type Models } from "../src/lib/product-details";
import { textKey } from "../src/server/i18n";
import { SAMPLE_WORDS } from "./sample-words";

if (process.argv.includes("--sinov") && process.env.NAMUNA !== "1") process.exit(0);
if (await db.$count(t.attributes, eq(t.attributes.slug, "mato"))) process.exit(0);

type Kind = { slug: string; name: string; values?: string[]; filter?: boolean };
const KINDS = {
  mato: { slug: "mato", name: "Mato", filter: true, values: ["Paxta", "Jun", "Atlas", "Baxmal", "Trikotaj", "Jinsi mato", "Poliester", "Viskoza", "Charm", "Sun'iy charm"] },
  tarkibi: { slug: "tarkibi", name: "Tarkibi" },
  astari: { slug: "astari", name: "Astari", values: ["Bor", "Yo'q"] },
  qalinligi: { slug: "qalinligi", name: "Qalinligi", values: ["Yupqa", "O'rtacha", "Qalin"] },
  chozilishi: { slug: "chozilishi", name: "Cho'zilishi", values: ["Cho'zilmaydi", "Sal cho'ziladi", "Yaxshi cho'ziladi"] },
  fasl: { slug: "fasl", name: "Fasl", filter: true, values: ["Qish", "Bahor", "Yoz", "Kuz"] },
  uzunligi: { slug: "kiyim-uzunligi", name: "Kiyim uzunligi", values: ["Tizzadan yuqori", "Tizzagacha", "Tizzadan past", "To'piqqacha"] },
  yengi: { slug: "yengi", name: "Yengi", values: ["Uzun", "Kalta", "Yengsiz"] },
  qayerga: { slug: "qayerga", name: "Qayerga", filter: true, values: ["Har kunga", "Ishga", "Maktabga", "Bayramga", "To'yga", "Sayrga"] },
  davlat: { slug: "davlat", name: "Ishlab chiqarilgan joyi", filter: true, values: ["O'zbekiston", "Turkiya", "Xitoy"] },
} satisfies Record<string, Kind>;
type Key = keyof typeof KINDS;
/** Eski namunadagi oddiy matnli xususiyatlar: endi tanlanadigani bor */
const OLD = ["x-fasl", "x-astari", "x-yengi", "x-uzunligi"];

const COMMON: Key[] = ["mato", "tarkibi", "astari", "qalinligi", "chozilishi", "fasl"];
const TYPES: [ending: RegExp, keys: Key[], measures: Measure[]][] = [
  [/ustki-kiyim$/, [...COMMON, "uzunligi", "yengi", "qayerga", "davlat"], ["uzunlik", "yelka", "kokrak", "yeng"]],
  [/koylak$/, [...COMMON, "uzunligi", "yengi", "qayerga", "davlat"], ["uzunlik", "kokrak", "bel", "yeng"]],
  [/trikotaj$/, [...COMMON, "yengi", "qayerga", "davlat"], ["uzunlik", "yelka", "kokrak", "yeng"]],
  [/shim-va-jinsi$/, [...COMMON, "qayerga", "davlat"], ["uzunlik", "bel", "son", "chok", "pocha"]],
  [/(kostyum|maktab-formasi)$/, [...COMMON, "yengi", "qayerga", "davlat"], ["uzunlik", "yelka", "kokrak", "yeng", "bel"]],
  [/(bodi|kombinezon|toplam)$/, [...COMMON, "yengi", "davlat"], ["uzunlik", "kokrak", "yeng"]],
  [/sumka$/, ["mato", "tarkibi", "astari", "qayerga", "davlat"], ["eni", "boyi", "chuqurlik", "tasma"]],
  [/(sharf|bosh-kiyim)$/, ["mato", "tarkibi", "qalinligi", "fasl", "davlat"], []],
];

type Sample = {
  facts: Partial<Record<Key, string[]>>; fit?: Fit; model?: [height: number, size: string];
  /** Birinchi razmerdagi o'lcham va har keyingi razmerda qo'shiladigani */
  sizes?: Partial<Record<Measure, [first: number, step: number]>>;
};
const SAMPLES: Record<string, Sample> = {
  "Jun palto": {
    facts: { mato: ["Jun"], tarkibi: ["70% jun, 30% poliester"], astari: ["Bor"], qalinligi: ["Qalin"], chozilishi: ["Cho'zilmaydi"], fasl: ["Qish", "Kuz"], uzunligi: ["Tizzadan past"], yengi: ["Uzun"], qayerga: ["Har kunga", "Ishga"], davlat: ["Turkiya"] },
    model: [174, "S"], sizes: { uzunlik: [108, 1.5], yelka: [40, 1.5], kokrak: [50, 2.5], yeng: [59, 1] },
  },
  "Atlas ko'ylak": {
    facts: { mato: ["Atlas"], tarkibi: ["95% poliester, 5% elastan"], astari: ["Yo'q"], qalinligi: ["Yupqa"], chozilishi: ["Sal cho'ziladi"], fasl: ["Bahor", "Yoz", "Kuz"], uzunligi: ["Tizzadan past"], yengi: ["Uzun"], qayerga: ["Bayramga", "To'yga"], davlat: ["O'zbekiston"] },
    model: [172, "S"], sizes: { uzunlik: [118, 1.5], kokrak: [44, 2.5], bel: [35, 2.5], yeng: [60, 1] },
  },
  "Issiq kurtka": {
    facts: { mato: ["Poliester"], tarkibi: ["100% poliester"], astari: ["Bor"], qalinligi: ["Qalin"], chozilishi: ["Cho'zilmaydi"], fasl: ["Qish"], yengi: ["Uzun"], qayerga: ["Maktabga", "Sayrga"], davlat: ["Xitoy"] },
    fit: "small", model: [116, "116"], sizes: { uzunlik: [46, 4], yelka: [31, 1.5], kokrak: [40, 2], yeng: [38, 4] },
  },
  "Baxmal ko'ylak": {
    facts: { mato: ["Baxmal"], tarkibi: ["92% poliester, 8% elastan"], astari: ["Bor"], qalinligi: ["O'rtacha"], chozilishi: ["Yaxshi cho'ziladi"], fasl: ["Qish", "Kuz"], uzunligi: ["Tizzagacha"], yengi: ["Uzun"], qayerga: ["Bayramga", "To'yga"], davlat: ["Turkiya"] },
    model: [118, "116"], sizes: { uzunlik: [58, 6], kokrak: [30, 2], bel: [27, 1.5], yeng: [36, 4] },
  },
  "To'qilgan sviter": {
    facts: { mato: ["Trikotaj"], tarkibi: ["50% paxta, 50% akril"], astari: ["Yo'q"], qalinligi: ["Qalin"], chozilishi: ["Yaxshi cho'ziladi"], fasl: ["Qish", "Bahor", "Kuz"], yengi: ["Uzun"], qayerga: ["Har kunga"], davlat: ["O'zbekiston"] },
    model: [173, "M"], sizes: { uzunlik: [62, 1.5], yelka: [48, 2], kokrak: [54, 3], yeng: [54, 1] },
  },
  "Keng jinsi shim": {
    facts: { mato: ["Jinsi mato"], tarkibi: ["98% paxta, 2% elastan"], astari: ["Yo'q"], qalinligi: ["O'rtacha"], chozilishi: ["Sal cho'ziladi"], fasl: ["Bahor", "Yoz", "Kuz"], qayerga: ["Har kunga", "Sayrga"], davlat: ["Turkiya"] },
    model: [174, "S"], sizes: { uzunlik: [104, 1], bel: [34, 2.5], son: [48, 2.5], chok: [77, 0.5], pocha: [26, 0.5] },
  },
  "Ikki qismli kostyum": {
    facts: { mato: ["Viskoza"], tarkibi: ["65% viskoza, 30% poliester, 5% elastan"], astari: ["Bor"], qalinligi: ["O'rtacha"], chozilishi: ["Sal cho'ziladi"], fasl: ["Bahor", "Kuz"], yengi: ["Uzun"], qayerga: ["Ishga"], davlat: ["O'zbekiston"] },
    model: [175, "S"], sizes: { uzunlik: [70, 1], yelka: [39, 1.5], kokrak: [48, 2.5], yeng: [59, 1], bel: [34, 2.5] },
  },
  "Issiq kombinezon": {
    facts: { mato: ["Paxta"], tarkibi: ["100% paxta"], astari: ["Bor"], qalinligi: ["Qalin"], chozilishi: ["Sal cho'ziladi"], fasl: ["Qish"], yengi: ["Uzun"], davlat: ["O'zbekiston"] },
    sizes: { uzunlik: [54, 5], kokrak: [27, 1], yeng: [21, 2] },
  },
  "Charm sumka": {
    facts: { mato: ["Charm"], tarkibi: ["Usti charm, ichi poliester"], astari: ["Bor"], qayerga: ["Har kunga", "Ishga"], davlat: ["Turkiya"] },
    sizes: { eni: [24, 0], boyi: [18, 0], chuqurlik: [8, 0], tasma: [110, 0] },
  },
};

await db.transaction(async (tx) => {
  const ids = {} as Record<Key, { id: number; values: Map<string, number> }>;
  for (const [key, kind] of Object.entries(KINDS) as [Key, Kind][]) {
    const [row] = await tx.insert(t.attributes).values({ slug: kind.slug, name: kind.name, type: kind.values ? "choice" : "text" }).returning();
    const values = kind.values ? await tx.insert(t.attributeValues).values(kind.values.map((value, sort) => ({ attributeId: row!.id, value, sort }))).returning() : [];
    ids[key] = { id: row!.id, values: new Map(values.map((v) => [v.value, v.id])) };
  }
  const old = (await tx.select({ id: t.attributes.id }).from(t.attributes).where(inArray(t.attributes.slug, OLD))).map((a) => a.id);
  if (old.length) {
    await tx.delete(t.productAttributes).where(inArray(t.productAttributes.attributeId, old));
    await tx.delete(t.categoryAttributes).where(inArray(t.categoryAttributes.attributeId, old));
    await tx.delete(t.attributes).where(inArray(t.attributes.id, old));
  }

  const cats = await tx.select().from(t.categories);
  for (const c of cats.filter((x) => x.parentId !== null)) {
    const [, keys, measures] = TYPES.find(([ending]) => ending.test(c.slug)) ?? [];
    if (!keys) continue;
    await tx.insert(t.categoryAttributes).values(keys.map((key, i) => ({ categoryId: c.id, attributeId: ids[key].id, isFilter: "filter" in KINDS[key], sort: 10 + i }))).onConflictDoNothing();
    await tx.update(t.categories).set({ measures: measures! }).where(eq(t.categories.id, c.id));
  }

  for (const product of await tx.select().from(t.products).where(inArray(t.products.name, Object.keys(SAMPLES)))) {
    const sample = SAMPLES[product.name]!;
    const rows = Object.entries(sample.facts).flatMap(([key, list]) => {
      const { id, values } = ids[key as Key];
      return list!.map((value) => (values.size ? { productId: product.id, attributeId: id, valueId: values.get(value)! } : { productId: product.id, attributeId: id, valueText: value }));
    });
    await tx.insert(t.productAttributes).values(rows);

    const variants = await tx.select({ id: t.productVariants.id, valueId: t.attributeValues.id, value: t.attributeValues.value, isVisual: t.attributes.isVisual, sort: t.attributeValues.sort }).from(t.productVariants)
      .leftJoin(t.variantValues, eq(t.variantValues.variantId, t.productVariants.id)).leftJoin(t.attributeValues, eq(t.attributeValues.id, t.variantValues.valueId))
      .leftJoin(t.attributes, eq(t.attributes.id, t.variantValues.attributeId)).where(eq(t.productVariants.productId, product.id));
    const sizes = [...new Map(variants.filter((v) => v.valueId && !v.isVisual).map((v) => [v.valueId!, v])).values()].sort((a, b) => a.sort! - b.sort! || a.valueId! - b.valueId!);
    const colors = [...new Set(variants.filter((v) => v.isVisual).map((v) => String(v.valueId)))];
    const measures: Measures = Object.fromEntries((sizes.length ? sizes.map((s) => sizeKey([s.valueId!])) : [sizeKey([])]).map((key, i) =>
      [key, Object.fromEntries(Object.entries(sample.sizes ?? {}).map(([m, [first, step]]) => [m, first + step * i]))]));
    const models: Models = sample.model ? Object.fromEntries((colors.length ? colors : ["0"]).map((c) => [c, { height: sample.model![0], size: sample.model![1] }])) : {};
    await tx.update(t.products).set({ measures, models, fit: sample.fit ?? null }).where(eq(t.products.id, product.id));
  }

  // Namuna sharhlarga ham batafsil baho: saytda qanday chiqishi ko'rinsin
  const own = await tx.select().from(t.reviews).where(and(eq(t.reviews.isSample, true), isNull(t.reviews.quality)));
  for (const [i, r] of own.entries()) {
    const child = /^\d+$/.test(r.sizeLabel) ? Number(r.sizeLabel) : null;
    await tx.update(t.reviews).set({
      quality: r.rating, comfort: Math.min(5, r.rating + (i % 2)), likePhoto: i % 4 === 3 ? 4 : 5, recommend: r.rating >= 4,
      ...(child ? { height: child - 2, childAge: child < 90 ? 0 : Math.round((child - 80) / 6) } : r.sizeLabel ? { height: 158 + ((i * 5) % 17), weight: 52 + ((i * 7) % 21) } : {}),
    }).where(eq(t.reviews.id, r.id));
  }
  await tx.insert(t.translations).values(SAMPLE_WORDS.flatMap(([source, ru, en]) => [
    { lang: "ru", key: textKey(source), source, text: ru }, { lang: "en", key: textKey(source), source, text: en },
  ])).onConflictDoNothing();
});
console.log("Namuna: xususiyat, o'lcham va sharh ma'lumotlari yozildi");
process.exit(0);
