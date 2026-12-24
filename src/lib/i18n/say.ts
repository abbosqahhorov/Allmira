import { fill, LANGS, makeT, plural, type Lang, type T } from "./core";

/** Boshqaruv tarjimoni. say: oldindan yig'ilgan o'zbekcha gap ("3 ta savol javobsiz", "5 daqiqa oldin") tarjimasi */
export type StaffT = T & { say: (text: string) => string };
/** Boshqaruv yozuvlari o'zbekcha turadi: xodim tili shu yerda saqlanadi */
export const STAFF_LANG_COOKIE = "allmira_xodim_tili";
export const cleanLang = (value: unknown): Lang => LANGS.find((l) => l === value) ?? "uz";

const DATE = /^(\d{1,2})-(yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|oktabr|noyabr|dekabr)(, \d\d:\d\d)?$/;
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

/** keys: ichida {…} bor kalitlardan qolip yasaladi. Uzunroq, ya'ni aniqroq qolip oldin tekshiriladi */
export function makeStaffT(lang: Lang, words: ReadonlyMap<string, string>): StaffT {
  const t = makeT(lang, (key) => words.get(key));
  if (lang === "uz") return Object.assign(t, { say: (text: string) => text });
  let patterns: { key: string; names: string[]; pattern: RegExp }[] | undefined;
  const load = () => [...words.keys()].filter((key) => /\{\w+\}/.test(key) && /\p{L}/u.test(key.replace(/\{\w+\}/g, "")))
    .sort((a, b) => b.replace(/\{\w+\}/g, "").length - a.replace(/\{\w+\}/g, "").length)
    .map((key) => ({
      key,
      names: [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!),
      pattern: new RegExp(`^${key.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)")}$`, "s"),
    }));
  const say = (text: string): string => {
    const exact = words.get(text);
    if (exact !== undefined) return plural(lang, exact, 0);
    const date = text.match(DATE);
    if (date) return t.day(`2000-${MONTHS.indexOf(date[2]!) + 1}-${date[1]}`) + (date[3] ?? "");
    if (text.length > 400) return text;
    for (const { key, names, pattern } of (patterns ??= load())) {
      const found = text.match(pattern);
      if (!found) continue;
      // Ichidagi vaqt yoki pul ham tarjima qilinadi, ism va nomga tegilmaydi
      const params = Object.fromEntries(names.map((name, i) => [name, name === "name" ? found[i + 1]! : say(found[i + 1]!)]));
      const n = Number((params.n ?? "").replace(/\D/g, ""));
      return fill(plural(lang, words.get(key)!, n), params);
    }
    return text;
  };
  return Object.assign(t, { say });
}
