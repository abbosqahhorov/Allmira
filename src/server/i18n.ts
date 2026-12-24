import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { translations } from "@/db/schema";
import { CONTENT } from "@/lib/i18n/content";
import { fill, isOther, LANG_HEADER, makeT, OTHER_LANGS, type Dictionary, type Lang, type OtherLang } from "@/lib/i18n/core";
import { MESSAGES } from "@/lib/i18n/messages";
import { PAGES, type PageKey } from "@/lib/i18n/pages";
import { UI, type UiKey } from "@/lib/i18n/ui";

/** Tilni proxy.ts manzildan aniqlaydi. Skript va testda o'zbekcha. Boshqaruv tili alohida: staff-i18n.ts */
export const getLang = cache(async (): Promise<Lang> => {
  try {
    const value = (await headers()).get(LANG_HEADER);
    return isOther(value) ? value : "uz";
  } catch (error) {
    if (error instanceof Error && error.message.includes("outside a request scope")) return "uz";
    throw error;
  }
});

/** Saytdagi hamma tayyor tarjima. Boshqaruv ham shulardan foydalanadi */
export const SHOP_WORDS: Dictionary = { ...CONTENT, ...MESSAGES, ...PAGES, ...UI };
const column = (lang: OtherLang, from: Dictionary) => new Map(Object.entries(from).map(([key, entry]) => [key, entry[OTHER_LANGS.indexOf(lang)]!]));
const WORDS = Object.fromEntries(OTHER_LANGS.map((l) => [l, column(l, SHOP_WORDS)])) as Record<OtherLang, Map<string, string>>;
const CLIENT = Object.fromEntries(OTHER_LANGS.map((l) => [l, Object.fromEntries(column(l, UI))])) as Record<OtherLang, Record<string, string>>;
export const clientWords = (lang: Lang) => (lang === "uz" ? {} : CLIENT[lang]);

export const tFor = (lang: Lang) => makeT<PageKey | UiKey>(lang, (key) => (lang === "uz" ? undefined : WORDS[lang].get(key)));
export const getT = cache(async () => tFor(await getLang()));

/** Ichida raqam yoki nom bor yozuvlar: "Ko'pi bilan 2 ta almashtiriladi", "Har kuni 9:00–21:00" */
const PATTERNS = Object.keys({ ...MESSAGES, ...CONTENT }).filter((key) => /\{(?!kun|narx|yetkazish)\w+\}/.test(key)).map((key) => ({
  key,
  names: [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!),
  pattern: new RegExp(`^${key.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`),
}));

/** Lug'atdagi tayyor tarjima. Bo'lmasa undefined */
export function builtIn(lang: OtherLang, text: string): string | undefined {
  const exact = WORDS[lang].get(text);
  if (exact !== undefined) return exact;
  if (text.length > 200) return undefined;
  for (const { key, names, pattern } of PATTERNS) {
    const found = text.match(pattern);
    if (found) return fill(WORDS[lang].get(key)!, Object.fromEntries(names.map((name, i) => [name, found[i + 1]!])));
  }
  return undefined;
}

/** Serverdan xaridorga qaytadigan xabar */
export async function sayError(text: string) {
  const lang = await getLang();
  return (lang !== "uz" && builtIn(lang, text)) || text;
}

// ---------------------------------------------------------------- Bazadagi matnlar

export type Tr = (text: string) => string;
/** Shundan qisqa yozuvlar bitta so'rovda olinadi, uzunlari kerak bo'lganda */
const SHORT = 120;
export const textKey = (source: string) => createHash("md5").update(source).digest("hex");

const loadShort = cache(async (lang: OtherLang) => {
  const rows = await db.select({ source: translations.source, text: translations.text }).from(translations)
    .where(and(eq(translations.lang, lang), sql`length(${translations.source}) <= ${SHORT}`));
  return new Map(rows.map((r) => [r.source, r.text]));
});

const trFor = (lang: OtherLang, saved: Map<string, string>): Tr => (text) => (text && (saved.get(text) ?? builtIn(lang, text))) || text;

/** Tovar, bo'lim, rang nomi kabi qisqa yozuvlar tarjimoni. Tarjimasi yo'g'i o'zbekcha qoladi */
export const getTr = cache(async (): Promise<Tr> => {
  const lang = await getLang();
  return lang === "uz" ? (text) => text : trFor(lang, await loadShort(lang));
});

/** Uzun matnlar ham kerak bo'lsa: ular oldindan aytiladi */
export async function translateAll(texts: string[]): Promise<Tr> {
  const lang = await getLang();
  const long = [...new Set(texts.filter((text) => text.length > SHORT))];
  if (lang === "uz" || !long.length) return getTr();
  const rows = await db.select({ source: translations.source, text: translations.text }).from(translations)
    .where(and(eq(translations.lang, lang), inArray(translations.key, long.map(textKey))));
  return trFor(lang, new Map([...await loadShort(lang), ...rows.map((r) => [r.source, r.text] as const)]));
}

/** Sahifadan tashqarida: xaridorga yuboriladigan xabar */
export const translatorFor = async (lang: Lang): Promise<Tr> => (lang === "uz" ? (text) => text : trFor(lang, await loadShort(lang)));

/** Hamma til tarjimoni: qidiruvda xaridor qaysi tilda yozsa ham topiladi */
export const translators = cache(() => Promise.all(OTHER_LANGS.map(async (lang) => trFor(lang, await loadShort(lang)))));

/** "Qora, M": har qiymat alohida tarjima qilinadi */
export function trLabel(tr: Tr, label: string) {
  const whole = tr(label);
  return whole === label ? label.split(", ").map(tr).join(", ") : whole;
}
