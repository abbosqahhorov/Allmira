import type { ReactNode } from "react";
import { formatNumber, tashkentDay, TIME_ZONE } from "@/lib/format";

/**
 * Sayt tillari. O'zbekcha asosiy: manzilida belgi yo'q, qolganlari /ru, /en bilan boshlanadi.
 * Yangi til qo'shish: shu ro'yxatga va lug'atlarga (ui, pages, messages, content) qo'shiladi, unutilgan yozuvni tsc ko'rsatadi.
 */
export const LANGS = ["uz", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];
/** Tarjima qilinadigan tillar. Lug'atdagi tarjimalar shu tartibda yoziladi */
export const OTHER_LANGS = ["ru", "en"] as const satisfies readonly Lang[];
export type OtherLang = (typeof OTHER_LANGS)[number];
export type Entry = readonly [ru: string, en: string];
export type Dictionary = Readonly<Record<string, Entry>>;

export const LANG_INFO: Record<Lang, { name: string; short: string; og: string }> = {
  uz: { name: "O'zbekcha", short: "O'z", og: "uz_UZ" },
  ru: { name: "Русский", short: "Ru", og: "ru_RU" },
  en: { name: "English", short: "En", og: "en_US" },
};
export const LANG_HEADER = "x-allmira-lang";
export const isOther = (value: string | null | undefined): value is OtherLang => OTHER_LANGS.some((l) => l === value);

/** "/katalog" -> "/ru/katalog". Tashqi havola o'zgarmaydi */
export function localPath(lang: Lang, path: string) {
  if (lang === "uz" || !path.startsWith("/") || path.startsWith("//")) return path;
  return path === "/" ? `/${lang}` : `/${lang}${/^\/[?#]/.test(path) ? path.slice(1) : path}`;
}

/** "/ru/katalog" -> { lang: "ru", path: "/katalog" } */
export function splitPath(full: string): { lang: Lang; path: string } {
  const [, first] = full.split("/", 2);
  return isOther(first) ? { lang: first, path: full.slice(first.length + 1) || "/" } : { lang: "uz", path: full };
}

type Value = string | number;
export type Params = Record<string, Value>;
export type T<K extends string = string> = {
  (key: K, params?: Params): string;
  lang: Lang;
  /** Gap ichida qalin yozuv yoki havola bo'lsa */
  rich: (key: K, params: Record<string, ReactNode>) => ReactNode[];
  som: (n: number) => string;
  /** "24-dekabr" */
  day: (day: string) => string;
  /** "1–3 kun" */
  days: (zone: { daysMin: number; daysMax: number }) => string;
  dateTime: (date: Date) => string;
};

const MONTHS: Record<Lang, string[]> = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const SOM: Record<Lang, string> = { uz: "so'm", ru: "сум", en: "UZS" };
const DAYS: Record<Lang, string> = { uz: "{d} kun", ru: "{d} [день|дня|дней]", en: "{d} [day|days]" };

const RULES = { ru: new Intl.PluralRules("ru"), en: new Intl.PluralRules("en") };
/** "[товар|товара|товаров]" dan n ga mosi olinadi. Inglizchada ikki shakl */
export function plural(lang: Lang, text: string, n: number) {
  if (lang === "uz") return text;
  const kind = RULES[lang].select(n);
  return text.replace(/\[([^[\]]*\|[^[\]]*)\]/g, (_, forms: string) => {
    const list = forms.split("|");
    return list[Math.min(kind === "one" ? 0 : lang === "ru" && kind === "few" ? 1 : 2, list.length - 1)]!;
  });
}

export const fill = (text: string, params: Params) => text.replace(/\{(\w+)\}/g, (all, name: string) => String(params[name] ?? all));

/** Narx, bir necha o'lcham har xil narxda bo'lsa "dan" bilan */
export const priceText = (t: T<"{som}dan">, price: number, from?: boolean) => (from ? t("{som}dan", { som: t.som(price) }) : t.som(price));

/** Tarjimasi yo'q yozuv o'zbekcha chiqadi */
export function makeT<K extends string = string>(lang: Lang, find: (key: string) => string | undefined): T<K> {
  // "Asosiy#manzil": bir xil o'zbekcha so'zning ikkinchi ma'nosi. # dan keyingisi ko'rinmaydi
  const pick = (key: string, n: unknown) => plural(lang, find(key) ?? key.replace(/#\w+$/, ""), Number(String(n ?? 0).replace(/\s/g, "")));
  const day = (value: string) => {
    const [, month, date] = value.split("-").map(Number);
    return lang === "uz" ? `${date}-${MONTHS.uz[month! - 1]}` : `${date} ${MONTHS[lang][month! - 1]}`;
  };
  return Object.assign((key: K, params: Params = {}) => fill(pick(key, params.n), params), {
    lang,
    rich: (key: K, params: Record<string, ReactNode>) =>
      pick(key, params.n).split(/(\{\w+\})/).map((part) => { const name = part.match(/^\{(\w+)\}$/)?.[1]; return name && name in params ? params[name] : part; }),
    som: (n: number) => `${formatNumber(n)} ${SOM[lang]}`,
    day,
    days: ({ daysMin, daysMax }: { daysMin: number; daysMax: number }) =>
      fill(plural(lang, DAYS[lang], daysMax), { d: daysMin === daysMax ? daysMin : `${daysMin}–${daysMax}` }),
    dateTime: (date: Date) => `${day(tashkentDay(date))}, ${date.toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" })}`,
  });
}
