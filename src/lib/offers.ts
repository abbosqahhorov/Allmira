import type { PromoKind } from "@/db/schema";

/** on: bonus yig'iladi va sarflanadi. percent: xariddan qaytadigani. share: xaridning ko'pi bilan shuncha foizi bonusdan. days: necha kundan keyin kuyadi. review: suratli sharhga beriladigani, 0 bo'lsa berilmaydi */
export type BonusRules = { on: boolean; percent: number; share: number; days: number; review: number };
/** Egasi hali o'zgartirmagan bo'lsa */
export const BONUS_DEFAULT: BonusRules = { on: true, percent: 3, share: 30, days: 365, review: 0 };

const STEP = 1000;
/** Kasr so'mlar kuryerni ham, mijozni ham qiynamasin: bonus minglab sarflanadi, yuzlab yig'iladi */
export const bonusLimit = (rules: BonusRules, payable: number, balance: number) =>
  rules.on ? Math.floor(Math.min(balance, (payable * rules.share) / 100) / STEP) * STEP : 0;
export const bonusFor = (rules: BonusRules, paid: number) => (rules.on ? Math.floor((Math.max(0, paid) * rules.percent) / 100 / 100) * 100 : 0);

type Line = { price: number; regularPrice: number; lineTotal: number };
export type PromoRule = { kind: PromoKind; value: number; maxDiscount: number | null; withSale: boolean };
const fits = (promo: PromoRule, l: Line) => promo.withSale || l.price >= l.regularPrice;

export function promoDiscount(promo: PromoRule, lines: Line[]) {
  const base = lines.reduce((sum, l) => sum + (fits(promo, l) ? l.lineTotal : 0), 0);
  const wanted = promo.kind === "sum" ? promo.value : Math.round((base * promo.value) / 100 / 100) * 100;
  return Math.min(base, wanted, promo.maxDiscount ?? Infinity);
}

/** Summani qatorlarga ulushiga qarab bo'ladi. Yig'indi doim aniq chiqadi, hech bir qator o'zidan ko'p olmaydi */
export function spread(total: number, weights: number[]) {
  const whole = weights.reduce((a, b) => a + b, 0);
  let passed = 0, given = 0;
  return weights.map((w) => {
    passed += w;
    const next = whole ? Math.floor((total * passed) / whole) : 0, part = next - given;
    given = next;
    return part;
  });
}

/** Har qatorga tushgan promo va bonus */
export function splitOffers(lines: Line[], promo: PromoRule | null, promoTotal: number, bonus: number) {
  const promoOff = spread(promoTotal, lines.map((l) => (promo && fits(promo, l) ? l.lineTotal : 0)));
  const bonusOff = spread(bonus, lines.map((l, i) => l.lineTotal - promoOff[i]!));
  return lines.map((_, i) => ({ promoOff: promoOff[i]!, bonusOff: bonusOff[i]! }));
}

/**
 * Almashtirish yoki qaytarish hisobi. Mijoz tovarga pul, bonus va promo bilan to'lagan:
 * puli pul bo'lib, bonusi bonus bo'lib qaytadi, promo chegirmasi yangi razmerga o'tadi.
 */
export function settle(sold: { qty: number; promoOff: number; bonusOff: number }, qty: number, oldLine: number, newLine: number | null) {
  const promo = Math.floor((sold.promoOff * qty) / sold.qty), bonus = Math.floor((sold.bonusOff * qty) / sold.qty);
  const promoOff = Math.min(promo, newLine ?? 0), bonusOff = Math.min(bonus, (newLine ?? 0) - promoOff);
  return { promoOff, bonusOff, bonusBack: bonus - bonusOff, difference: (newLine ?? 0) - promoOff - bonusOff - (oldLine - promo - bonus) };
}
