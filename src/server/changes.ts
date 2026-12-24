import { tashkentDay } from "@/lib/format";

type Value = string | number | boolean | null;
/** som: pul. word: dasturning o'z so'zi, xodim tiliga tarjima qilinadi. image: manzili emas, bor-yo'qligi yoziladi. Belgisiz qiymat egasi yozgan matn */
type Kind = "som" | "word" | "image";
export type Change = [name: string, before: Value, after: Value, kind?: Kind, of?: string];
type Fields = Record<string, string | [name: string, kind: Kind, words?: Record<string, string>]>;

const clean = (value: unknown): Value =>
  value === undefined || value === null || value === "" ? null
    : value instanceof Date ? tashkentDay(value)
      : typeof value === "string" ? (value.length > 300 ? `${value.slice(0, 300)}…` : value)
        : typeof value === "number" || typeof value === "boolean" ? value : JSON.stringify(value).slice(0, 300);

/** O'zgarishlar tarixi uchun: faqat ro'yxatdagi va haqiqatda o'zgargan maydonlar, oldingi va yangi qiymati bilan */
export function changed(before: object | null | undefined, after: object, fields: Fields): Change[] {
  if (!before) return [];
  const old = before as Record<string, unknown>, next = after as Record<string, unknown>;
  return Object.entries(fields).flatMap(([key, field]): Change[] => {
    if (!(key in next)) return [];
    const [name, kind, words] = typeof field === "string" ? [field] : field;
    // Uzun matnlar to'liq solishtiriladi, qisqartirilgani faqat ko'rsatish uchun
    if (String(old[key] ?? "") === String(next[key] ?? "")) return [];
    const show = (value: unknown) => kind === "image" ? Boolean(value) : clean(words && typeof value === "string" ? words[value] ?? value : value);
    return [[name, show(old[key]), show(next[key]), ...(kind ? [kind] : [])] as Change];
  });
}
/** Hech narsa o'zgarmagan bo'lsa yozuvda ortiqcha maydon qolmaydi */
export const withChanges = (list: Change[]) => (list.length ? { changes: list.slice(0, 60) } : {});
