/** Narxni birdan o'zgartirish. Oldindan ko'rish va saqlash shu bitta hisobdan foydalanadi */
export type Repricing = {
  /** sale: muddatli chegirma. base: asosiy narxning o'zi o'zgaradi */
  kind: "sale" | "down" | "up";
  unit: "percent" | "sum";
  value: number;
};
export const MAX_PRICE = 1_000_000_000;

/** Mingga yaxlitlanadi: arzonlashsa pastga, qimmatlashsa yuqoriga. Mumkin bo'lmasa null */
export function repriced(price: number, { kind, unit, value }: Repricing) {
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  const up = kind === "up";
  if (unit === "percent" && value > (up ? 500 : 90)) return null;
  const change = unit === "percent" ? (price * value) / 100 : value;
  const step = price < 10_000 ? 1 : 1000;
  const next = (up ? Math.ceil((price + change) / step) : Math.floor((price - change) / step)) * step;
  return next > 0 && next <= MAX_PRICE ? next : null;
}
