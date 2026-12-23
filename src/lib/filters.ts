import type { Card } from "@/server/catalog";

export const PRICE_BANDS = [
  { id: "a", name: "200 minggacha", from: 0, to: 200_000 },
  { id: "b", name: "200–400 ming", from: 200_000, to: 400_000 },
  { id: "c", name: "400 mingdan yuqori", from: 400_000, to: Infinity },
];

export const SORTS = {
  yangi: "Yangisi oldin",
  arzon: "Arzoni oldin",
  qimmat: "Qimmati oldin",
} as const;
export type Sort = keyof typeof SORTS;

/** Manzildagi filtrlar: ?razmer=3&razmer=4&rang=7&narx=a&chegirma=1&saralash=arzon */
export type Filters = { sizes: number[]; colors: number[]; prices: string[]; saleOnly: boolean; sort: Sort };
export type SearchParams = Record<string, string | string[] | undefined>;

const list = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat());
const ids = (value: string | string[] | undefined) => list(value).map(Number).filter(Number.isSafeInteger);

export function parseFilters(params: SearchParams): Filters {
  const sort = list(params.saralash)[0];
  return {
    sizes: ids(params.razmer),
    colors: ids(params.rang),
    prices: list(params.narx),
    saleOnly: params.chegirma === "1",
    sort: sort && sort in SORTS ? (sort as Sort) : "yangi",
  };
}

export const activeCount = (f: Filters) => f.sizes.length + f.colors.length + f.prices.length + (f.saleOnly ? 1 : 0);

const bandOf = (card: Card) => PRICE_BANDS.find((b) => card.price >= b.from && card.price < b.to)?.id;

const tests = {
  sizes: (c: Card, f: Filters) =>
    !f.sizes.length || c.variants.some((v) => v.available > 0 && v.values.some((x) => f.sizes.includes(x.valueId))),
  colors: (c: Card, f: Filters) => !f.colors.length || (c.color !== null && f.colors.includes(c.color.id)),
  prices: (c: Card, f: Filters) => !f.prices.length || f.prices.includes(bandOf(c) ?? ""),
  sale: (c: Card, f: Filters) => !f.saleOnly || c.onSale,
};
type Group = keyof typeof tests;

const matches = (card: Card, f: Filters, except?: Group) =>
  (Object.keys(tests) as Group[]).every((g) => g === except || tests[g](card, f));

/** Tugagan tovarlar oxirida, bir xil tovarning ranglari yonma-yon turib qolmaydi */
function order(cards: Card[], sort: Sort) {
  const sorted = [...cards];
  if (sort === "arzon") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "qimmat") sorted.sort((a, b) => b.price - a.price);
  else return spreadColors(cards);
  return sorted.sort((a, b) => Number(isGone(a)) - Number(isGone(b)));
}
const isGone = (card: Card) => card.variants.every((v) => v.available <= 0);

/** Avval har tovarning birinchi rangi, keyin ikkinchisi */
export function spreadColors(cards: Card[]) {
  const seen = new Map<number, number>();
  return cards
    .map((card) => {
      const turn = seen.get(card.productId) ?? 0;
      seen.set(card.productId, turn + 1);
      return { card, turn: isGone(card) ? 1000 : turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map((x) => x.card);
}

export const applyFilters = (cards: Card[], f: Filters) => order(cards.filter((c) => matches(c, f)), f.sort);

export type Facet = { value: string; name: string; count: number; swatch?: string | null };

/** Har qiymat yonidagi son: boshqa filtrlar tanlangan holda nechta tovar chiqadi */
export function buildFacets(cards: Card[], f: Filters) {
  const tally = (group: Group, read: (c: Card) => Omit<Facet, "count">[]) => {
    const facets = new Map<string, Facet>();
    for (const card of cards) {
      const hit = matches(card, f, group);
      for (const item of read(card)) {
        const facet = facets.get(item.value) ?? { ...item, count: 0 };
        if (hit) facet.count++;
        facets.set(item.value, facet);
      }
    }
    return [...facets.values()];
  };
  const sizes = tally("sizes", (c) => {
    const values = new Map(c.variants.filter((v) => v.available > 0).flatMap((v) => v.values.map((x) => [x.valueId, x.value])));
    return [...values].map(([id, name]) => ({ value: String(id), name }));
  });
  return {
    // Razmerlar bazada tartib bilan kiritilgan
    sizes: sizes.sort((a, b) => Number(a.value) - Number(b.value)),
    colors: tally("colors", (c) => (c.color ? [{ value: String(c.color.id), name: c.color.name, swatch: c.color.swatch }] : [])),
    prices: PRICE_BANDS.map((b) => ({
      value: b.id, name: b.name, count: cards.filter((c) => bandOf(c) === b.id && matches(c, f, "prices")).length,
    })).filter((b) => b.count || f.prices.includes(b.value)),
    hasSale: cards.some((c) => c.onSale),
  };
}
export type Facets = ReturnType<typeof buildFacets>;
