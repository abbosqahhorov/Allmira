/** Kiyimni tekis yoyib o'lchanadigan joylar. Qaysi biri so'ralishini egasi kategoriya sozlamasida belgilaydi */
export const MEASURES = {
  uzunlik: "Uzunligi", yelka: "Yelka kengligi", kokrak: "Ko'krak kengligi", yeng: "Yeng uzunligi", bel: "Bel kengligi", son: "Son kengligi",
  chok: "Ichki chok uzunligi", pocha: "Pocha kengligi", eni: "Eni", boyi: "Balandligi", chuqurlik: "Chuqurligi", tasma: "Tasma uzunligi", taglik: "Ichki taglik uzunligi",
} as const;
export type Measure = keyof typeof MEASURES;
export const isMeasure = (key: string): key is Measure => Object.hasOwn(MEASURES, key);
/** Birinchi kalit: razmer (sizeKey), ikkinchisi: qayeri. Qiymati santimetrda */
export type Measures = Record<string, Partial<Record<Measure, number>>>;

/** Rangdan boshqa tanlovlar raqami: hamma rangda bir xil. Razmersiz tovarda "0" */
export const sizeKey = (valueIds: number[]) => [...valueIds].sort((a, b) => a - b).join("-") || "0";

/** Suratdagi model: kalit rang raqami, rangsiz tovarda "0" */
export type Models = Record<string, { height: number; size: string }>;

/** Suratlar saytda shu tartibda turadi */
export const VIEWS = { old: "Oldi", orqa: "Orqasi", kiygan: "Kiygan holati", mato: "Mato yaqindan", joyi: "Muhim joyi" } as const;
export type View = keyof typeof VIEWS;
export const isView = (key: string): key is View => Object.hasOwn(VIEWS, key);
const ORDER = Object.keys(VIEWS);
/** Belgilanmagan surat "oldi" bilan birga, yuklangan tartibida turadi */
export const byView = (a: { view: string | null }, b: { view: string | null }) => Math.max(0, ORDER.indexOf(a.view ?? "")) - Math.max(0, ORDER.indexOf(b.view ?? ""));

export const FITS = ["small", "true", "large"] as const;
export type Fit = (typeof FITS)[number];
/** Shuncha xaridor razmerini baholamaguncha maslahat chiqmaydi */
const VOTES = 3;
export type FitAdvice = { fit: Fit; votes: number; of: number };

/** Xodim yozgan maslahat birinchi. Yozmagan bo'lsa, xaridorlarning yarmidan ko'pi bir xil degan bo'lsa chiqadi */
export function fitAdvice(own: Fit | null, reviews: { fit: Fit | null }[]): FitAdvice | null {
  if (own) return { fit: own, votes: 0, of: 0 };
  const said = reviews.flatMap((r) => r.fit ?? []);
  if (said.length < VOTES) return null;
  const count = (fit: Fit) => said.filter((x) => x === fit).length;
  const fit = FITS.find((f) => count(f) * 2 > said.length);
  return fit ? { fit, votes: count(fit), of: said.length } : null;
}
