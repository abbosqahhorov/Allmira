import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attributes, attributeValues, banners, categories, collections, deliveryZones, familySets, looks, productAttributes, products, stores, translations } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { OTHER_LANGS, type OtherLang } from "@/lib/i18n/core";
import { PAGE_TEXTS, pageDefinition, type PageTextId } from "@/lib/page-texts";
import { changed, withChanges, type Change } from "./changes";
import { need, type Actor } from "./actor";
import { builtIn, textKey } from "./i18n";
import { getHomeSections, getPageText } from "./site";
import { audit } from "./staff-auth";

/** Egasi o'zi yozadigan hamma matn shu yerda bitta ro'yxat bo'ladi va tarjimasi bilan yonma-yon chiqadi */
export const TEXT_GROUPS = { tovarlar: "Tovarlar", bolimlar: "Bo'lim va xususiyatlar", sayt: "Sayt yozuvlari" } as const;
export type TextGroup = keyof typeof TEXT_GROUPS;
export type Phrase = { source: string; where: string; texts: Record<OtherLang, string>; missing: boolean };

/** "116", "S", "24 × 18" kabi yozuv hamma tilda bir xil */
const needsWords = (text: string) => text !== "Allmira" && /\p{L}/u.test(text) && !/^[\d\sXSML.,×°–-]+$/.test(text);

type Found = [source: string | null, where: string][];

const FINDERS: Record<TextGroup, () => Promise<Found>> = {
  async tovarlar() {
    const live = ne(products.status, "hidden");
    const [rows, facts] = await Promise.all([
      db.select({ name: products.name, description: products.description }).from(products).where(live).orderBy(products.id),
      db.select({ text: productAttributes.valueText, name: attributes.name }).from(productAttributes)
        .innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
        .innerJoin(products, and(eq(products.id, productAttributes.productId), live)),
    ]);
    return [...rows.flatMap((p): Found => [[p.name, "Tovar nomi"], [p.description, `${p.name}: tavsifi`]]), ...facts.map((f): Found[number] => [f.text, `Xususiyat: ${f.name}`])];
  },
  async bolimlar() {
    const [cats, names, values] = await Promise.all([
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(categories.id), db.select().from(attributes).orderBy(attributes.id),
      db.select({ value: attributeValues.value, name: attributes.name }).from(attributeValues).innerJoin(attributes, eq(attributes.id, attributeValues.attributeId)).orderBy(attributeValues.id),
    ]);
    return [
      ...cats.flatMap((c): Found => [[c.name, "Bo'lim nomi"], [c.description, `${c.name}: matni`]]),
      ...names.flatMap((a): Found => [[a.name, "Xususiyat nomi"], [a.unit, `${a.name}: o'lchov birligi`]]),
      ...values.map((v): Found[number] => [v.value, v.name]),
    ];
  },
  async sayt() {
    const [sets, families, shown, zones, outfits, shops, home, pages] = await Promise.all([
      db.select().from(collections).where(eq(collections.isActive, true)), db.select().from(familySets).where(eq(familySets.isActive, true)), db.select().from(banners).where(eq(banners.isActive, true)),
      db.select().from(deliveryZones).where(eq(deliveryZones.isActive, true)), db.select().from(looks).where(eq(looks.isActive, true)),
      db.select().from(stores).where(eq(stores.isActive, true)), getHomeSections(),
      Promise.all((Object.keys(PAGE_TEXTS) as PageTextId[]).map(async (id) => ({ name: pageDefinition(id).name, parts: (await getPageText(id)).parts }))),
    ]);
    return [
      ...shown.flatMap((b): Found => [[b.title, "Banner"], [b.subtitle, "Banner"], [b.buttonText, "Banner tugmasi"]]),
      ...sets.flatMap((c): Found => [[c.name, "To'plam"], [c.subtitle, `To'plam: ${c.name}`]]),
      ...families.flatMap((s): Found => [[s.title, "Ona-bola to'plami"], [s.subtitle, `Ona-bola to'plami: ${s.title}`]]),
      ...outfits.flatMap((l): Found => [[l.title, "Obraz"], [l.subtitle, "Obraz"]]),
      ...home.filter((s) => s.show).flatMap((s): Found => [[s.title, "Bosh sahifa"], [s.subtitle, "Bosh sahifa"]]),
      ...zones.map((z): Found[number] => [z.name, "Yetkazish hududi"]),
      ...shops.flatMap((s): Found => [[s.name, "Do'kon"], [s.address, "Do'kon manzili"], [s.landmark, "Do'kon mo'ljali"], [s.hours, "Ish vaqti"]]),
      ...pages.flatMap(({ name, parts }) => parts.flatMap((p): Found => [[p.group ?? null, name], [p.title, name], [p.text, name]])),
    ];
  },
};

export async function listPhrases(group: TextGroup): Promise<Phrase[]> {
  const found = new Map<string, string>();
  for (const [source, where] of await FINDERS[group]()) if (source && needsWords(source) && !found.has(source)) found.set(source, where);
  if (!found.size) return [];
  const saved = await db.select().from(translations).where(inArray(translations.key, [...found.keys()].map(textKey)));
  const textOf = new Map(saved.map((r) => [`${r.lang}:${r.source}`, r.text]));
  return [...found].map(([source, where]) => {
    const texts = Object.fromEntries(OTHER_LANGS.map((l) => [l, textOf.get(`${l}:${source}`) ?? builtIn(l, source) ?? ""])) as Phrase["texts"];
    return { source, where, texts, missing: OTHER_LANGS.some((l) => !texts[l]) };
  });
}

export const countMissing = async () => Object.fromEntries(await Promise.all((Object.keys(TEXT_GROUPS) as TextGroup[])
  .map(async (g) => [g, (await listPhrases(g)).filter((p) => p.missing).length] as const))) as Record<TextGroup, number>;

const inputSchema = z.array(z.object({ source: z.string().min(1).max(10_000), lang: z.enum(OTHER_LANGS), text: z.string().trim().max(10_000, "Tarjima 10 000 belgidan oshmasin") })).max(200);

/** {kun}, {narx} o'rniga saytda son chiqadi: tarjimada ham turishi kerak */
const marks = (text: string) => [...new Set(text.match(/\{(kun|narx|yetkazish)\}/g))].sort().join(" ");

/** Bo'sh qoldirilsa, tarjima o'chadi va saytda o'zbekchasi (yoki lug'atdagisi) chiqadi */
export async function saveTranslations(actor: Actor, raw: z.input<typeof inputSchema>) {
  need(actor, "sayt");
  const rows = inputSchema.parse(raw);
  for (const r of rows) {
    if (r.text && marks(r.text) !== marks(r.source)) throw new UserError(`“${r.source.slice(0, 40)}…” tarjimasida ${marks(r.source) || "ortiqcha belgi yo'q"} turishi kerak`);
  }
  await db.transaction(async (tx) => {
    const changes: Change[] = [];
    for (const { lang, source, text } of rows) {
      const key = textKey(source);
      const [old] = await tx.select({ text: translations.text }).from(translations).where(and(eq(translations.lang, lang), eq(translations.key, key)));
      changes.push(...changed({ text: old?.text ?? builtIn(lang, source) }, { text }, { text: `${source.slice(0, 80)} (${lang})` }));
      if (!text || text === builtIn(lang, source)) await tx.delete(translations).where(and(eq(translations.lang, lang), eq(translations.key, key)));
      else await tx.insert(translations).values({ lang, key, source, text }).onConflictDoUpdate({ target: [translations.lang, translations.key], set: { text, updatedAt: new Date() } });
    }
    await audit(tx, actor.id, "translations_saved", "translations", "matnlar", withChanges(changes));
  });
}
