/** Saytdagi matnli qidiruv. Topish qoidasi src/lib/search.ts da, bu yerda tovarlar ro'yxati va lug'at beriladi */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { attributes, attributeValues, productAttributes, products, searches, searchWords } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isNew } from "@/lib/filters";
import { productCode } from "@/lib/format";
import { buildIndex, find, fitsAge, fold, otherKeyboard, readWish, words, type Field, type Index, type Wish } from "@/lib/search";
import { need, type Actor } from "./actor";
import { getAllCards, getRawCards, getRawCategories, inStock, type Card } from "./catalog";
import { translators } from "./i18n";
import { shared } from "./shared";
import { audit } from "./staff-auth";

/** Topilgan joyi muhim: nomida bo'lsa birinchi, tavsifida bo'lsa oxirida chiqadi */
const WEIGHT = { name: 10, code: 10, brand: 8, color: 7, category: 7, size: 6, parent: 5, collection: 5, fact: 4, description: 1.5 };
const FRESH_MS = 60_000;

async function buildCatalogIndex(cards: Card[]): Promise<Index> {
  const active = eq(products.status, "active");
  const [cats, others, facts, texts, own] = await Promise.all([
    getRawCategories(), translators(),
    db.select({ productId: productAttributes.productId, name: attributes.name, value: attributeValues.value, text: productAttributes.valueText }).from(productAttributes)
      .innerJoin(products, eq(products.id, productAttributes.productId)).innerJoin(attributes, eq(attributes.id, productAttributes.attributeId))
      .leftJoin(attributeValues, eq(attributeValues.id, productAttributes.valueId)).where(active),
    db.select({ id: products.id, description: products.description }).from(products).where(active),
    db.select({ words: searchWords.words }).from(searchWords),
  ]);
  const byId = new Map(cats.map((c) => [c.id, c])), factsOf = Map.groupBy(facts, (f) => f.productId), textOf = new Map(texts.map((x) => [x.id, x.description]));
  // Har tilda yozilgan so'z topiladi: "платье" ham, "ko'ylak" ham
  const all = (list: (string | null | undefined)[]) => { const real = list.filter((x): x is string => Boolean(x)); return [...real, ...others.flatMap((tr) => real.map(tr))]; };
  return buildIndex(cards.map((card): Field[] => {
    const category = byId.get(card.category.id), code = productCode(card.productId);
    return [
      { weight: WEIGHT.name, texts: all([card.name]) },
      { weight: WEIGHT.color, texts: all([card.color?.name]) },
      { weight: WEIGHT.category, texts: all([category?.name]) },
      { weight: WEIGHT.parent, texts: all([category?.parentId ? byId.get(category.parentId)?.name : undefined]) },
      { weight: WEIGHT.brand, texts: all([card.brand?.name]) },
      { weight: WEIGHT.collection, texts: all(card.collections.map((c) => c.name)) },
      // "Kapyushoni: Bor" xususiyatining nomi ham kerak, "bor"ning o'zi hech narsa demaydi. "Yo'q" esa topilmasin
      { weight: WEIGHT.fact, texts: all((factsOf.get(card.productId) ?? []).flatMap((f) => { const value = f.value ?? f.text ?? ""; return /^yo.?q$/i.test(value) ? [] : /^bor$/i.test(value) ? [f.name] : [value]; })) },
      { weight: WEIGHT.description, texts: all([textOf.get(card.productId)]) },
      { weight: WEIGHT.size, texts: card.variants.map((v) => v.label), exact: true },
      { weight: WEIGHT.code, texts: [code, code.replace(/\W/g, ""), code.replace(/\D/g, "")], exact: true },
    ];
  }), own.map((x) => x.words));
}

/** Ro'yxat katalog o'zgargandagina yoki bir daqiqadan keyin qayta tuziladi. Shu paytda qidirganlar birga kutadi */
let kept: { cards: Card[]; until: number; index: Promise<Index> } | null = null;
function catalogIndex(cards: Card[]) {
  if (!kept || kept.cards !== cards || kept.until < Date.now()) {
    const index = buildCatalogIndex(cards), own = { cards, until: Date.now() + FRESH_MS, index };
    kept = own;
    index.catch(() => { if (kept === own) kept = null; });
  }
  return kept.index;
}

export type SearchResult = {
  cards: Card[];
  /** Imlo xatosi yoki klaviatura tuzatilgan bo'lsa, shu yozuv bo'yicha topildi */
  fixed: string | null;
  /** Yozilganining hammasiga mos tovar yo'q, yaqinlari */
  near: boolean;
  wish: Omit<Wish, "rest">;
};

/** typing: qidiruv oynasida yozilayotgan payt, oxirgi so'z tugamagan bo'lishi mumkin */
export const searchCatalog = cache(async (query: string, typing = false): Promise<SearchResult> => {
  const { rest, ...wish } = readWish(query);
  const limited = wish.age !== null || wish.priceFrom !== null || wish.priceTo !== null || wish.sale || wish.fresh;
  if (!rest.length && !limited && !wish.cheap) return { cards: [], fixed: null, near: false, wish };
  const [shown, raw] = await Promise.all([getAllCards(), getRawCards()]);
  const index = await catalogIndex(raw);

  let found = find(index, rest, typing);
  if (rest.length && !found.docs.length) {
    const text = otherKeyboard(query), swapped = find(index, readWish(text).rest);
    if (swapped.docs.length && !swapped.near) found = { ...swapped, fixed: swapped.fixed ?? text.trim() };
  }
  const list = rest.length ? found.docs.map((d) => ({ card: shown[d.doc]!, score: d.score })) : shown.map((card) => ({ card, score: 0 }));
  const fits = ({ card }: { card: Card }) =>
    card.price >= (wish.priceFrom ?? 0) && card.price <= (wish.priceTo ?? Infinity) && (!wish.sale || card.onSale) && (!wish.fresh || isNew(card))
    && (!wish.age || card.variants.some((v) => v.available > 0 && v.values.some((x) => fitsAge(x.value, wish.age!))));
  const exact = list.filter(fits), used = exact.length ? exact : list;
  // Bir xil ball: sotuvda bori, keyin ko'p sotilgani
  used.sort((a, b) => (wish.cheap ? a.card.price - b.card.price : b.score - a.score) || Number(inStock(b.card)) - Number(inStock(a.card)) || b.card.sold - a.card.sold);
  // Nomi topilmagan bo'lsa, faqat shart bo'yicha hamma tovarni chiqarib yubormaymiz
  return { cards: used.map((x) => x.card), fixed: found.fixed, near: found.near || (limited && !exact.length && used.length > 0), wish };
});

const TIPS = 6, TIP_DAYS = 90, TIP_TIMES = 3;
/** Ko'p qidirilgan va aniq topilgan yozuvlar. Har safar qayta tekshiriladi: behuda yozuv hammaga taklif bo'lib chiqmaydi */
const popularQueries = shared(async () => {
  const rows = await db.select({ query: searches.query }).from(searches)
    .where(sql`${searches.day} > now() - make_interval(days => ${TIP_DAYS})`)
    .groupBy(searches.query).having(sql`sum(${searches.times} - ${searches.missed}) >= ${TIP_TIMES}`)
    .orderBy(desc(sql`sum(${searches.times})`)).limit(200);
  return rows.map((r) => ({ text: r.query, key: words(r.query).map((x) => x.w).join(" ") }));
}, { check: 300, version: async () => String(Math.floor(Date.now() / 300_000)), freshUntil: (_, now) => now + 300_000 });

/** Yozilayotgan so'zni to'ldiradigan takliflar */
export async function searchTips(query: string) {
  const [list, cards] = await Promise.all([popularQueries(), getRawCards()]);
  const index = await catalogIndex(cards), typed = fold(query.trim()).replace(/\s+/g, " ");
  const known = list.filter((x) => x.key.startsWith(typed) && x.key !== typed).slice(0, 30).filter((x) => { const { docs, fixed, near } = find(index, readWish(x.text).rest); return docs.length > 0 && !fixed && !near; });
  return [...new Map(known.map((x) => [x.key, x.text])).values()].slice(0, TIPS);
}

// ---------------------------------------------------------------- Egasining lug'ati

export const listSearchWords = () => db.select().from(searchWords).orderBy(desc(searchWords.id));

const wordsSchema = z.array(z.string().trim().min(2, "Har so'zda kamida 2 ta harf bo'lsin").max(40, "So'z 40 harfdan oshmasin")).min(2, "Kamida ikkita so'z yozing").max(20, "Bir qatorda 20 tagacha so'z bo'lsin");
/** "kofta, bluzka, кофта": vergul yoki yangi qator bilan ajratiladi */
export async function saveSearchWords(actor: Actor, id: number | null, text: string) {
  need(actor, "sayt");
  const seen = new Set<string>();
  const list = wordsSchema.parse(text.split(/[,;\n]/).map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => { const key = fold(x); return x && !seen.has(key) && seen.add(key); }));
  if (id === null) await db.insert(searchWords).values({ words: list });
  else if (!(await db.update(searchWords).set({ words: list }).where(eq(searchWords.id, id)).returning({ id: searchWords.id })).length) throw new UserError("Bu qator o'chirilgan. Sahifani yangilang");
  await audit(db, actor.id, "search_words_saved", "search_words", id ?? list[0]!, { name: list.join(", ") });
  kept = null;
}
export async function removeSearchWords(actor: Actor, id: number) {
  need(actor, "sayt");
  const [row] = await db.delete(searchWords).where(eq(searchWords.id, id)).returning();
  if (!row) return;
  await audit(db, actor.id, "search_words_removed", "search_words", id, { name: row.words.join(", ") });
  kept = null;
}

/** Oxirgi 30 kunda hech narsa topilmagan qidiruvlar, hozir topiladiganlarisiz */
export async function missedQueries() {
  const rows = await db.select({ query: searches.query, times: sql<number>`sum(${searches.missed})`.mapWith(Number) }).from(searches)
    .where(and(sql`${searches.day} > now() - interval '30 days'`, sql`${searches.missed} > 0`)).groupBy(searches.query).orderBy(desc(sql`sum(${searches.missed})`), asc(searches.query)).limit(60);
  const index = await catalogIndex(await getRawCards());
  return rows.filter((r) => { const rest = readWish(r.query).rest, { docs, near } = find(index, rest); return rest.length > 0 && (!docs.length || near); }).slice(0, 30);
}
