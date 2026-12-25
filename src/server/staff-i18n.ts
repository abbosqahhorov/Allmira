import { cookies } from "next/headers";
import { cache } from "react";
import { EXCHANGE_REASONS } from "@/lib/exchange";
import { STAFF_ROLE } from "@/lib/format";
import { OTHER_LANGS, type Dictionary, type Lang, type OtherLang } from "@/lib/i18n/core";
import { cleanLang, makeStaffT, STAFF_LANG_COOKIE, type StaffT } from "@/lib/i18n/say";
import { STAFF } from "@/lib/i18n/staff";
import { STAFF_MESSAGES } from "@/lib/i18n/staff-messages";
import { STAFF_UI, STAFF_UI_SHARED } from "@/lib/i18n/staff-ui";
import { IMPORT_COLUMNS } from "@/lib/import";
import { PLACES } from "@/lib/home";
import { HOME_EXTRAS, HOME_SECTIONS } from "@/lib/page-texts";
import { CORNERS, PALETTES } from "@/lib/theme";
import { SHOP_WORDS } from "./i18n";
import { currentStaff } from "./session";

export type { StaffT };

/** Boshqaruv tili sayt tilidan alohida: xodim o'zi tanlaydi. Bazadagi nomlar bu yerda tarjima qilinmaydi, tahrirda asli turishi kerak */
export const getStaffLang = cache(async (): Promise<Lang> => (await currentStaff())?.lang ?? cleanLang((await cookies()).get(STAFF_LANG_COOKIE)?.value));

const ALL: Dictionary = { ...SHOP_WORDS, ...STAFF_MESSAGES, ...STAFF, ...STAFF_UI };
const pick = (lang: OtherLang, from: Dictionary) => Object.entries(from).map(([key, entry]) => [key, entry[OTHER_LANGS.indexOf(lang)]!] as const);
const TRANSLATORS = new Map<Lang, StaffT>();
function translator(lang: Lang) {
  const ready = TRANSLATORS.get(lang) ?? makeStaffT(lang, new Map(lang === "uz" ? [] : pick(lang, ALL)));
  TRANSLATORS.set(lang, ready);
  return ready;
}
export const getT = cache(async () => translator(await getStaffLang()));
/** Sahifadan tashqarida: xodimga yuboriladigan xabar */
export const staffTFor = translator;

/** Brauzerga faqat undagi oynalarga kerak yozuvlar boradi */
const CLIENT_KEYS = [
  ...Object.keys(STAFF_UI), ...STAFF_UI_SHARED, ...Object.values(STAFF_ROLE), ...Object.values(EXCHANGE_REASONS), ...Object.values(HOME_SECTIONS).flatMap((s) => [s.name, ...("auto" in s ? [s.auto] : [])]), ...Object.values(HOME_EXTRAS), ...Object.values(PLACES),
  ...PALETTES.map((p) => p.name), ...Object.values(CORNERS).map((c) => c.name), ...IMPORT_COLUMNS.map((c) => c.title), "Bajarilmadi. Sahifani yangilab, qayta urining",
];
export const staffClientWords = (lang: Lang): Record<string, string> =>
  lang === "uz" ? {} : Object.fromEntries(CLIENT_KEYS.flatMap((key) => { const entry = ALL[key]; return entry ? [[key, entry[OTHER_LANGS.indexOf(lang)]!]] : []; }));
