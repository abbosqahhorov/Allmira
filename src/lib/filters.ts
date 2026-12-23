import type { Card } from "@/server/catalog";
import { slugify } from "./format";

export const PRICE_BANDS = [
  { id: "a", name: "200 minggacha", from: 0, to: 200_000 },
  { id: "b", name: "200–400 ming", from: 200_000, to: 400_000 },
  { id: "c", name: "400 mingdan yuqori", from: 400_000, to: Infinity },
];

export const SORTS = {
  yangi: "Yangisi oldin",
  arzon: "Arzoni oldin",
  qimmat: "Qimmati oldin",
  baho: "Bahosi balandi oldin",
} as const;
export type Sort = keyof typeof SORTS;

/** Manzildagi filtrlar: ?razmer=3&razmer=4&rang=7&tur=palto&toplam=1&narx=a&chegirma=1&xususiyat=5-31&mening=1&saralash=arzon */
export type Filters = {
  sizes: number[]; types: string[]; colors: number[]; collections: number[]; prices: string[]; saleOnly: boolean;
  /** Mato, fasl kabi ma'lumotlar: "xususiyat raqami-qiymat raqami" */
  facts: string[];
  /** "Faqat mening razmerim" yoqilgan bo'lsa, saqlangan razmerlar */
  mine: string[] | null;
  sort: Sort;
};
export type SearchParams = Record<string, string | string[] | undefined>;

const list = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat().filter(Boolean));
const ids = (value: string | string[] | undefined) => list(value).map(Number).filter(Number.isSafeInteger);

export function parseFilters(params: SearchParams, mySizes: string[]): Filters {
  const sort = list(params.saralash)[0];
  return {
    sizes: ids(params.razmer),
    types: list(params.tur),
    colors: ids(params.rang),
    collections: ids(params.toplam),
    prices: list(params.narx),
    facts: list(params.xususiyat).filter((x) => /^\d{1,9}-\d{1,9}$/.test(x)),
    saleOnly: params.chegirma === "1",
    mine: params.mening === "1" && mySizes.length ? mySizes : null,
    sort: sort && sort in SORTS ? (sort as Sort) : "yangi",
  };
}

export const activeCount = (f: Filters) => 
  f.sizes.length + f.types.length + f.colors.length + f.collections.length + f.prices.length + f.facts.length + (f.saleOnly ? 1 : 0) + (f.mine ? 1 : 0);

const bandOf = (card: Card) => PRICE_BANDS.find((b) => card.price >= b.from && card.price < b.to)?.id;

/** Ayollar va qizlardagi "Ko'ylak" bitta tur bo'lib chiqadi */
const typeOf = (card: Card) => slugify(card.category.name);

const attributeOf = (fact: string) => fact.split("-")[0]!;

const tests = {
  sizes: (c: Card, f: Filters) =>
    !f.sizes.length || c.variants.some((v) => v.available > 0 && v.values.some((x) => f.sizes.includes(x.valueId))),
  colors: (c: Card, f: Filters) => !f.colors.length || (c.color !== null && f.colors.includes(c.color.id)),
  prices: (c: Card, f: Filters) => !f.prices.length || f.prices.includes(bandOf(c) ?? ""),
  types: (c: Card, f: Filters) => !f.types.length || f.types.includes(typeOf(c)),
  collections: (c: Card, f: Filters) => !f.collections.length || c.collections.some((x) => f.collections.includes(x.id)),
  // Bir xususiyat ichida "yoki", xususiyatlar orasida "va"
  facts: (c: Card, f: Filters) =>
    [...Map.groupBy(f.facts, attributeOf).values()].every((group) => c.filters.some((x) => group.includes(`${x.attributeId}-${x.valueId}`))),
  sale: (c: Card, f: Filters) => !f.saleOnly || c.onSale,
  // Razmersiz tovar (sumka) hammaga mos
  mine: (c: Card, f: Filters) =>
    !f.mine || c.variants.some((v) => v.available > 0 && (!v.values.length || v.values.some((x) => f.mine!.includes(x.value)))),
};
type Group = keyof typeof tests;

const matches = (card: Card, f: Filters, except?: Group) =>
  (Object.keys(tests) as Group[]).every((g) => g === except || tests[g](card, f));

/** Tugagan tovarlar oxirida, bir xil tovarning ranglari yonma-yon turib qolmaydi */
function order(cards: Card[], sort: Sort) {
  const sorted = [...cards];
  if (sort === "arzon") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "qimmat") sorted.sort((a, b) => b.price - a.price);
  else if (sort === "baho") sorted.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0));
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
  const inFilter = (c: Card, valueId: number) => c.filters.find((x) => x.valueId === valueId);
  const sizes = tally("sizes", (c) => {
    const values = new Map(c.variants.filter((v) => v.available > 0).flatMap((v) => v.values.map((x) => [x.valueId, x])));
    return [...values.values()].filter((x) => inFilter(c, x.valueId)).map((x) => ({ value: String(x.valueId), name: x.value }));
  });
  const known = new Map(cards.flatMap((c) => c.filters.map((x) => [x.valueId, x])));
  const bySort = (a: { sort: number; valueId: number }, b: { sort: number; valueId: number }) => a.sort - b.sort || a.valueId - b.valueId;
  const factGroups = [...Map.groupBy([...known.values()].filter((x) => x.kind === "fact").sort(bySort), (x) => x.attributeId).values()];
  return {
    // Razmer va, masalan, hajm alohida guruh bo'lib chiqadi
    options: [...Map.groupBy([...known.values()].filter((x) => x.kind === "variant").sort(bySort), (x) => x.name)]
      .map(([name, values]) => ({ name, list: values.flatMap((x) => sizes.find((s) => s.value === String(x.valueId)) ?? []) })),
    facts: factGroups.map((values) => {
      const others = { ...f, facts: f.facts.filter((x) => attributeOf(x) !== String(values[0]!.attributeId)) };
      const rest = cards.filter((c) => matches(c, others));
      return { name: values[0]!.name, list: values.map((x) => ({ value: `${x.attributeId}-${x.valueId}`, name: x.value, count: rest.filter((c) => inFilter(c, x.valueId)).length })) };
    }),
    colors: tally("colors", (c) => (c.color && inFilter(c, c.color.id) ? [{ value: String(c.color.id), name: c.color.name, swatch: c.color.swatch }] : [])),
    types: tally("types", (c) => [{ value: typeOf(c), name: c.category.name }]),
    collections: tally("collections", (c) => c.collections.map((x) => ({ value: String(x.id), name: x.name }))),
    prices: PRICE_BANDS.map((b) => ({
      value: b.id, name: b.name, count: cards.filter((c) => bandOf(c) === b.id && matches(c, f, "prices")).length,
    })).filter((b) => b.count || f.prices.includes(b.value)),
    hasSale: cards.some((c) => c.onSale),
  };
}
export type Facets = ReturnType<typeof buildFacets>;
