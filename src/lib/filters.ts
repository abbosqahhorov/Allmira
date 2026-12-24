import type { Card, CardVariant } from "@/server/catalog";

export const PRICE_BANDS = [
  { id: "a", name: "200 minggacha", from: 0, to: 200_000 },
  { id: "b", name: "200–400 ming", from: 200_000, to: 400_000 },
  { id: "c", name: "400 mingdan yuqori", from: 400_000, to: Infinity },
] as const;

/** "Shuncha foizdan ko'p" chegirma */
export const DISCOUNTS = [10, 30, 50];
export const GOOD_RATING = 4;
const NEW_DAYS = 30;

export const discount = (c: { price: number; regularPrice: number }) => Math.round((1 - c.price / c.regularPrice) * 100);
export const isNew = (c: { publishedAt: number }) => Date.now() - c.publishedAt < NEW_DAYS * 86_400_000;

export const SORTS = {
  yangi: "Yangisi oldin",
  mashhur: "Ko'p sotilgani oldin",
  foiz: "Chegirmasi kattasi oldin",
  arzon: "Arzoni oldin",
  qimmat: "Qimmati oldin",
  baho: "Bahosi balandi oldin",
} as const;
export type Sort = keyof typeof SORTS;

/** Manzildagi filtrlar: ?razmer=3&razmer=4&rang=7&tur=palto&toplam=1&narx=a&narx_dan=100000&narx_gacha=300000&chegirma=1&foiz=30&xususiyat=5-31&brend=2&dokon=1&bolim=3&bor=1&yangilar=1&baho=1&mening=1&saralash=arzon */
export type Filters = {
  sizes: number[]; types: string[]; colors: number[]; collections: number[]; prices: string[]; saleOnly: boolean;
  /** Eng yuqori bo'limlar: ayollar, qizlar */
  departments: number[]; brands: number[]; stores: number[];
  /** Xaridor yozgan narx oralig'i */
  priceFrom: number | null; priceTo: number | null;
  /** Kamida shuncha foiz chegirma */
  discount: number | null;
  inStock: boolean; newOnly: boolean; goodOnly: boolean;
  /** Mato, fasl kabi ma'lumotlar: "xususiyat raqami-qiymat raqami" */
  facts: string[];
  /** "Faqat mening razmerim" yoqilgan bo'lsa, saqlangan razmerlar */
  mine: string[] | null;
  sort: Sort;
};
export type SearchParams = Record<string, string | string[] | undefined>;

const list = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat().filter(Boolean));
const ids = (value: string | string[] | undefined) => list(value).map(Number).filter(Number.isSafeInteger);
/** "250 000" ham, "250000" ham */
const money = (value: string | string[] | undefined) => {
  const digits = (list(value)[0] ?? "").replace(/\s/g, "");
  return /^\d{1,10}$/.test(digits) ? Number(digits) : null;
};

export function parseFilters(params: SearchParams, mySizes: string[]): Filters {
  const sort = list(params.saralash)[0];
  const percent = Number(list(params.foiz)[0]);
  const [from, to] = [money(params.narx_dan), money(params.narx_gacha)];
  const swapped = from !== null && to !== null && from > to;
  return {
    departments: ids(params.bolim), brands: ids(params.brend), stores: ids(params.dokon),
    priceFrom: swapped ? to : from, priceTo: swapped ? from : to,
    discount: DISCOUNTS.includes(percent) ? percent : null,
    inStock: params.bor === "1", newOnly: params.yangilar === "1", goodOnly: params.baho === "1",
    sizes: ids(params.razmer),
    types: list(params.tur),
    colors: ids(params.rang),
    collections: ids(params.toplam),
    prices: list(params.narx),
    facts: list(params.xususiyat).filter((x) => /^\d{1,9}-\d{1,9}$/.test(x)),
    saleOnly: params.chegirma === "1",
    mine: params.mening === "1" && mySizes.length ? mySizes : null,
    sort: sort && Object.hasOwn(SORTS, sort) ? (sort as Sort) : "yangi",
  };
}

export const activeCount = (f: Filters) =>
  [f.sizes, f.types, f.colors, f.collections, f.prices, f.facts, f.departments, f.brands, f.stores].reduce((n, x) => n + x.length, 0)
  + [f.saleOnly, f.mine, f.priceFrom !== null || f.priceTo !== null, f.discount, f.inStock, f.newOnly, f.goodOnly].filter(Boolean).length;

const bandOf = (card: Card) => PRICE_BANDS.find((b) => card.price >= b.from && card.price < b.to)?.id;

/** Ayollar va qizlardagi "Ko'ylak" bitta tur bo'lib chiqadi */
const typeOf = (card: Card) => card.category.type;

const attributeOf = (fact: string) => fact.split("-")[0]!;

/** Bitta o'lchamning o'zi hammasiga mos kelishi kerak: 38 razmer aynan tanlangan do'konda bo'lsin */
const variantTests = {
  sizes: (v: CardVariant, f: Filters) => !f.sizes.length || v.values.some((x) => f.sizes.includes(x.valueId)),
  stores: (v: CardVariant, f: Filters) => !f.stores.length || f.stores.some((id) => (v.stores[id] ?? 0) > 0),
  // Razmersiz tovar (sumka) hammaga mos
  mine: (v: CardVariant, f: Filters) => !f.mine || !v.values.length || v.values.some((x) => f.mine!.includes(x.value)),
};
type VariantGroup = keyof typeof variantTests;
/** Tanlangan razmer va do'konga mos, sotuvda bor o'lchamlar */
const fitting = (c: Card, f: Filters, except?: Group) =>
  c.variants.filter((v) => v.available > 0 && (Object.keys(variantTests) as VariantGroup[]).every((g) => g === except || variantTests[g](v, f)));

const tests = {
  colors: (c: Card, f: Filters) => !f.colors.length || (c.color !== null && f.colors.includes(c.color.id)),
  prices: (c: Card, f: Filters) =>
    (!f.prices.length || f.prices.includes(bandOf(c) ?? "")) && c.price >= (f.priceFrom ?? 0) && c.price <= (f.priceTo ?? Infinity),
  types: (c: Card, f: Filters) => !f.types.length || f.types.includes(typeOf(c)),
  departments: (c: Card, f: Filters) => !f.departments.length || f.departments.includes(c.department.id),
  brands: (c: Card, f: Filters) => !f.brands.length || (c.brand !== null && f.brands.includes(c.brand.id)),
  collections: (c: Card, f: Filters) => !f.collections.length || c.collections.some((x) => f.collections.includes(x.id)),
  // Bir xususiyat ichida "yoki", xususiyatlar orasida "va"
  facts: (c: Card, f: Filters) =>
    [...Map.groupBy(f.facts, attributeOf).values()].every((group) => c.filters.some((x) => group.includes(`${x.attributeId}-${x.valueId}`))),
  sale: (c: Card, f: Filters) => !f.saleOnly || c.onSale,
  discount: (c: Card, f: Filters) => f.discount === null || (c.onSale && discount(c) >= f.discount),
  fresh: (c: Card, f: Filters) => !f.newOnly || isNew(c),
  rating: (c: Card, f: Filters) => !f.goodOnly || (c.rating?.average ?? 0) >= GOOD_RATING,
};
type Group = keyof typeof tests | VariantGroup | "stock";

const matches = (card: Card, f: Filters, except?: Group) =>
  (Object.keys(tests) as (keyof typeof tests)[]).every((g) => g === except || tests[g](card, f)) &&
  // Hech qaysi o'lcham filtri yoqilmagan bo'lsa, tugagan tovar ham ko'rinadi
  (!((f.inStock && except !== "stock") || (f.sizes.length && except !== "sizes") || (f.stores.length && except !== "stores") || (f.mine && except !== "mine")) || fitting(card, f, except).length > 0);

/** Tugagan tovarlar oxirida, bir xil tovarning ranglari yonma-yon turib qolmaydi */
function order(cards: Card[], sort: Sort) {
  const sorted = [...cards];
  if (sort === "arzon") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "qimmat") sorted.sort((a, b) => b.price - a.price);
  else if (sort === "baho") sorted.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));
  else if (sort === "mashhur") sorted.sort((a, b) => b.sold - a.sold || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));
  else if (sort === "foiz") sorted.sort((a, b) => (b.onSale ? discount(b) : 0) - (a.onSale ? discount(a) : 0));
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
export function buildFacets(cards: Card[], f: Filters, stores: { id: number; name: string }[] = []) {
  const splits = (test: (c: Card) => boolean) => cards.some(test) && !cards.every(test);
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
    const values = new Map(fitting(c, f, "sizes").flatMap((v) => v.values.map((x) => [x.valueId, x])));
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
      value: b.id as string, name: b.name, count: cards.filter((c) => bandOf(c) === b.id && matches(c, f, "prices")).length,
    })).filter((b) => b.count || f.prices.includes(b.value)),
    range: cards.length ? { from: Math.min(...cards.map((c) => c.price)), to: Math.max(...cards.map((c) => c.price)) } : null,
    departments: tally("departments", (c) => [{ value: String(c.department.id), name: c.department.name }]),
    brands: tally("brands", (c) => (c.brand ? [{ value: String(c.brand.id), name: c.brand.name }] : [])).sort((a, b) => a.name.localeCompare(b.name)),
    stores: stores.map((s) => ({ value: String(s.id), name: s.name, count: cards.filter((c) => matches(c, f, "stores") && fitting(c, f, "stores").some((v) => (v.stores[s.id] ?? 0) > 0)).length })),
    discounts: DISCOUNTS.map((n) => ({ value: String(n), name: `${n}%`, count: cards.filter((c) => matches(c, { ...f, discount: n })).length })),
    /** Hammasiga yoki hech qaysisiga mos bo'lgan tugmaning foydasi yo'q, u chiqmaydi */
    switches: {
      sale: splits((c) => c.onSale), stock: splits((c) => !isGone(c)), fresh: splits(isNew),
      rating: splits((c) => (c.rating?.average ?? 0) >= GOOD_RATING),
    },
  };
}
export type Facets = ReturnType<typeof buildFacets>;
