/** Namunaning to'rtinchi qismi: to'y, maktab va bayram bo'limlari o'zi to'ladi, ikkita ona-bola to'plami. Bir marta ishlaydi */
import "./env";
import { eq, inArray, isNull, and } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { textKey } from "../src/server/i18n";

if (process.argv.includes("--sinov") && process.env.NAMUNA !== "1") process.exit(0);
if ((await db.$count(t.collections, eq(t.collections.slug, "toyga"))) || (await db.$count(t.familySets))) process.exit(0);

const values = new Map((await db.select({ id: t.attributeValues.id, value: t.attributeValues.value }).from(t.attributeValues)
  .innerJoin(t.attributes, eq(t.attributes.id, t.attributeValues.attributeId)).where(eq(t.attributes.slug, "qayerga"))).map((v) => [v.value, v.id]));
const rule = (value: string) => { const id = values.get(value); return id ? { values: [id], categories: [], maxPrice: null, sale: false, fresh: false } : null; };

const SETS = [
  { title: "Ko'ylaklar: ona va qiz", subtitle: "Onaga atlas, qizga baxmal ko'ylak. To'y va bayramga birga kiyiladi.", names: ["Atlas ko'ylak", "Baxmal ko'ylak"] },
  { title: "Qishki sayrga: ona va bola", subtitle: "Onaga jun palto, bolaga issiq kurtka.", names: ["Jun palto", "Issiq kurtka"] },
];
const WORDS: [source: string, ru: string, en: string][] = [
  ["To'yga", "На свадьбу", "For weddings"],
  ["Mehmonga va to'yga ko'ylaklar", "Платья для гостей и на свадьбу", "Dresses for guests and weddings"],
  ["Ko'ylaklar: ona va qiz", "Платья: мама и дочка", "Dresses: mum and daughter"],
  ["Onaga atlas, qizga baxmal ko'ylak. To'y va bayramga birga kiyiladi.", "Маме атласное платье, дочке бархатное. Вместе на свадьбу и праздник.", "A satin dress for mum, a velvet one for her daughter. Wear them together to weddings and parties."],
  ["Qishki sayrga: ona va bola", "Для зимней прогулки: мама и ребёнок", "Winter walks: mum and child"],
  ["Onaga jun palto, bolaga issiq kurtka.", "Маме шерстяное пальто, ребёнку тёплая куртка.", "A wool coat for mum, a warm jacket for the child."],
];

await db.transaction(async (tx) => {
  await tx.insert(t.collections).values({ slug: "toyga", name: "To'yga", subtitle: "Mehmonga va to'yga ko'ylaklar", image: "/namuna/koylak.webp", sort: 1, rule: rule("To'yga") });
  // Menyuda birinchi uchtasi ko'rinadi: maktab, to'y, bayram
  await tx.update(t.collections).set({ sort: 3 }).where(eq(t.collections.slug, "ishga"));
  // Egasi o'zi yozgan qoidaga tegilmaydi
  for (const [slug, value] of [["maktabga", "Maktabga"], ["bayramga", "Bayramga"]] as const) await tx.update(t.collections).set({ rule: rule(value) }).where(and(eq(t.collections.slug, slug), isNull(t.collections.rule)));
  for (const [sort, s] of SETS.entries()) {
    const found = new Map((await tx.select({ id: t.products.id, name: t.products.name }).from(t.products).where(inArray(t.products.name, s.names))).map((p) => [p.name, p.id]));
    const productIds = s.names.flatMap((n) => found.get(n) ?? []);
    if (productIds.length === s.names.length) await tx.insert(t.familySets).values({ title: s.title, subtitle: s.subtitle, productIds, sort });
  }
  await tx.insert(t.translations).values(WORDS.flatMap(([source, ru, en]) => [{ key: textKey(source), lang: "ru" as const, source, text: ru }, { key: textKey(source), lang: "en" as const, source, text: en }])).onConflictDoNothing();
});

