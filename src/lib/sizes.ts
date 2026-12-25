import type { T } from "./i18n/core";

/** Razmer jadvali. Santimetrda, umumiy qabul qilingan o'lchamlar: brend jadvali bo'lsa, shu yerda almashtiriladi */
export const WOMEN_SIZES = [
  { size: "S", chest: "84–88", waist: "66–70", hips: "92–96", max: 88 },
  { size: "M", chest: "89–93", waist: "71–75", hips: "97–101", max: 93 },
  { size: "L", chest: "94–99", waist: "76–81", hips: "102–107", max: 99 },
  { size: "XL", chest: "100–106", waist: "82–88", hips: "108–114", max: 106 },
];
export const CHILD_SIZES = [
  { size: "104", age: "3–4 yosh", height: "99–104", waist: "53" },
  { size: "116", age: "5–6 yosh", height: "111–116", waist: "55" },
  { size: "128", age: "7–8 yosh", height: "123–128", waist: "59" },
  { size: "140", age: "9–10 yosh", height: "135–140", waist: "62" },
];
export const BABY_SIZES = [
  { size: "62", age: "2–4 oy", height: "57–62" },
  { size: "68", age: "4–6 oy", height: "63–68" },
  { size: "74", age: "6–9 oy", height: "69–74" },
  { size: "80", age: "9–12 oy", height: "75–80" },
];

export const ADULT_LABELS = WOMEN_SIZES.map((s) => s.size);
export const CHILD_LABELS = [...BABY_SIZES, ...CHILD_SIZES].map((s) => s.size);

/** Bosh sahifadagi "Bolangiz necha yoshda?" guruhlari */
export const AGE_GROUPS = [
  { id: "chaqaloq", name: "0–12 oy", sizes: BABY_SIZES.map((s) => s.size) },
  ...CHILD_SIZES.map((s) => ({ id: s.size, name: s.age, sizes: [s.size] })),
];

/** "3–4 yosh", "0–12 oy" */
export function ageText(t: T<"{x} oy" | "{x} yosh">, age: string) {
  const [, x, unit] = age.match(/^(.+) (yosh|oy)$/) ?? [];
  if (!x) return age;
  return t(unit === "oy" ? "{x} oy" : "{x} yosh", { x, n: Number(x.split("–").at(-1)) });
}

export type SizeGroup = "adult" | "child";
/** Razmerlar qaysi jadvalga tegishli. Boshqa razmerlarda yordamchi ko'rsatilmaydi */
export function sizeGroup(labels: string[]): SizeGroup | null {
  if (!labels.length) return null;
  if (labels.every((l) => ADULT_LABELS.includes(l))) return "adult";
  if (labels.every((l) => CHILD_LABELS.includes(l))) return "child";
  return null;
}

/** "Qora, M" kabi yorliqdagi razmer qaysi guruhdan */
export const labelGroup = (label: string): SizeGroup | null => label.split(", ").map((x) => sizeGroup([x])).find(Boolean) ?? null;

/** Ko'krak aylanasi yoki bola bo'yiga to'g'ri keladigan razmer */
export const sizeFor = (group: SizeGroup, cm: number, labels: string[]) =>
  group === "adult"
    ? WOMEN_SIZES.find((s) => cm <= s.max)?.size
    : labels.map(Number).sort((a, b) => a - b).find((s) => cm <= s)?.toString();

/** Bo'y (sm) va vazn (kg). Bolaning vaznini yozish shart emas */
export type Measure = { height: number; weight: number | null; loose: boolean };
export const LIMITS = {
  adult: { height: { min: 145, max: 185, start: 162 }, weight: { min: 40, max: 95, start: 60 } },
  child: { weight: { min: 2, max: 70 } },
};

/**
 * Ko'krak aylanasi vazn/bo'y ildiziga yaqin mutanosib o'sadi (tana silindrga o'xshatiladi).
 * Tayanch: bo'yi 165 sm, vazni 66-70 kg ayollarda o'rtacha ko'krak 90-91 sm (AWAS o'lchovlari, harbiy ayollar),
 * boshqalar uchun 3-4% qo'shildi. Bu taxmin: jadvaldagi o'lchov har doim aniqroq.
 */
const CHEST = 147;
const LOOSE = 3;
export const chestFrom = (m: Measure) => CHEST * Math.sqrt((m.weight ?? 0) / m.height) + (m.loose ? LOOSE : 0);

/** Shu o'lchamdagi razmer. `next` chegaraga yaqin turganda keyingi razmerni aytadi */
export function adviseWoman(m: Measure): { size?: string; next?: string } {
  const chest = chestFrom(m);
  const i = WOMEN_SIZES.findIndex((s) => chest < s.max + 1);
  if (i < 0) return {};
  return { size: WOMEN_SIZES[i]!.size, next: WOMEN_SIZES[i]!.max + 1 - chest <= 1 ? WOMEN_SIZES[i + 1]?.size : undefined };
}

/** Bola razmeri bo'yidan chiqadi. Bo'yiga nisbatan to'laroq bolaga yoki erkin kiyimga bir razmer kattasi */
export function adviseChild(m: Measure, labels: string[]): { size?: string; bigger: boolean } {
  const sizes = labels.map(Number).sort((a, b) => a - b);
  const i = sizes.findIndex((s) => m.height <= s);
  if (i < 0) return { bigger: false };
  const full = m.weight !== null && m.weight / (m.height / 100) ** 2 > (m.height > 130 ? 19.5 : 18);
  const bigger = (full || m.loose) && i + 1 < sizes.length;
  return { size: String(sizes[bigger ? i + 1 : i]), bigger };
}
