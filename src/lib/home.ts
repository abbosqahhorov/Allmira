import type { Card } from "@/server/catalog";
import { discount } from "./filters";

/** Qism yoki banner qayerda chiqadi. Ilova: telefonga o'rnatilgan ilova va Telegram ichidagi do'kon */
export const PLACES = { hamma: "Sayt va ilovada", sayt: "Faqat saytda", ilova: "Faqat ilovada" } as const;
export type Place = keyof typeof PLACES;
export const isPlaceOnSite = (x: unknown): x is Place => typeof x === "string" && Object.hasOwn(PLACES, x);
/** Ikkala joyga ham bitta sahifa yuboriladi, keraksizini CSS yashiradi */
export const placeClass = (place: Place) => (place === "hamma" ? undefined : place === "sayt" ? "only-site" : "only-app");

/** To'plamga tovar o'zi qo'shiladigan shart. Hamma belgilangani birga bajarilishi kerak */
export type CollectionRule = {
  /** Xususiyat qiymatlari. Bitta xususiyat ichida "yoki", xususiyatlar orasida "va" */
  values: number[];
  categories: number[];
  maxPrice: number | null;
  sale: boolean;
  fresh: boolean;
};
export const FRESH_DAYS = 30;
export const isEmptyRule = (r: CollectionRule) => !r.values.length && !r.categories.length && r.maxPrice === null && !r.sale && !r.fresh;

export function fitsRule(rule: CollectionRule, p: { values: { attributeId: number; valueId: number }[]; categories: number[]; price: number; onSale: boolean; publishedAt: number }, attributeOf: Map<number, number>, now: number) {
  if (isEmptyRule(rule)) return false;
  const wanted = Map.groupBy(rule.values, (id) => attributeOf.get(id) ?? 0);
  return [...wanted.values()].every((ids) => p.values.some((v) => ids.includes(v.valueId)))
    && (!rule.categories.length || rule.categories.some((id) => p.categories.includes(id)))
    && (rule.maxPrice === null || p.price <= rule.maxPrice)
    && (!rule.sale || p.onSale)
    && (!rule.fresh || now - p.publishedAt < FRESH_DAYS * 86_400_000);
}

// ---------------------------------------------------------------- Bosh sahifadagi tovarlar qatori

export const ROW_CARDS = 12;
/** "yangi", "kop", "chegirma", "narx:200000", "toplam:5", "bolim:3", "tovarlar:4,9" */
const SOURCE = /^(?:yangi|kop|chegirma|narx:\d{4,9}|toplam:\d{1,9}|bolim:\d{1,9}|tovarlar:\d{1,9}(?:,\d{1,9}){0,29})$/;
export const isRowSource = (x: string) => SOURCE.test(x);
export const sourceIds = (source: string) => (source.split(":")[1] ?? "").split(",").filter(Boolean).map(Number);

export const bySold = (a: Card, b: Card) => b.sold - a.sold || (b.rating?.count ?? 0) - (a.rating?.count ?? 0);

/** cards: sotuvda bor kartochkalar. inside: bo'lim va uning ichidagilar */
export function rowCards(source: string, cards: Card[], inside: (categoryId: number) => Set<number>): Card[] {
  const kind = source.split(":")[0], ids = sourceIds(source);
  switch (kind) {
    case "yangi": return [...cards].sort((a, b) => b.publishedAt - a.publishedAt);
    // Hali hech narsa sotilmagan bo'lsa, yolg'on "ko'p sotilgan" chiqmaydi
    case "kop": return cards.filter((c) => c.sold > 0).sort(bySold);
    case "chegirma": return cards.filter((c) => c.onSale).sort((a, b) => discount(b) - discount(a));
    case "narx": return cards.filter((c) => c.price <= ids[0]!);
    case "toplam": return cards.filter((c) => c.collections.some((x) => x.id === ids[0]));
    case "bolim": { const all = inside(ids[0]!); return cards.filter((c) => all.has(c.category.id)); }
    case "tovarlar": return ids.flatMap((id) => cards.filter((c) => c.productId === id).slice(0, 1));
    default: return [];
  }
}

/** Har kuni navbatdagisi. Kun Toshkent kuni bo'yicha almashadi */
export const ofTheDay = <T>(list: T[], today: string): T | undefined => list[Math.floor(Date.parse(today) / 86_400_000) % (list.length || 1)];
