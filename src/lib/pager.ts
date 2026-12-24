import type { SearchParams } from "./filters";

/** Bitta sahifadagi tovarlar. Hammasi birdan yuborilsa, 1000 ta tovarda sahifa 10 MB bo'lib ketadi */
export const PER_PAGE = 36;

export function readPage(params: SearchParams, total: number, perPage = PER_PAGE) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const asked = Number([params.sahifa].flat()[0]);
  const page = Number.isInteger(asked) && asked > 0 ? Math.min(asked, pages) : 1;
  return { page, pages, from: (page - 1) * perPage, to: page * perPage };
}

/** Shu ro'yxatning boshqa sahifasi, tanlangan filtrlar saqlanadi: "?rang=3&sahifa=2" */
export function pageHref(params: SearchParams, page: number) {
  const next = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (name !== "sahifa") for (const v of [value ?? []].flat()) next.append(name, v);
  }
  if (page > 1) next.set("sahifa", String(page));
  return `?${next}`;
}

/** 1 … 4 5 6 … 20. null: tushib qolgan joy */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return shown.flatMap((n, i) => (i && n - shown[i - 1]! > 1 ? [null, n] : [n]));
}
