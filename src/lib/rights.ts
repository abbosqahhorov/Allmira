import type { StaffRole } from "./format";

/** Egasi har xodimga alohida yoqib yoki o'chirib qo'yadigan huquqlar. Tartibi ekrandagidek */
export const RIGHTS = {
  buyurtma_ochish: ["Buyurtma", "Telefonda buyurtma ochish"],
  buyurtma_bekor: ["Buyurtma", "Buyurtmani bekor qilish"],
  buyurtma_kuryer: ["Buyurtma", "Kuryer va do'konni belgilash"],
  almashtirish: ["Buyurtma", "Almashtirish va pul qaytarish"],
  kassa: ["Buyurtma", "Kuryerdan pul qabul qilish"],
  mijozlar: ["Mijozlar", "Mijozlar ro'yxatini ko'rish"],
  bonus: ["Mijozlar", "Mijozga qo'lda bonus berish yoki ayirish"],
  murojaatlar: ["Mijozlar", "Savol, sharh va murojaatlarga javob berish"],
  tovar_korish: ["Tovar", "Tovarlar ro'yxatini ko'rish va yorliq chiqarish"],
  tovar_ozgartirish: ["Tovar", "Tovar qo'shish, o'zgartirish va sotuvdan olish"],
  narx: ["Tovar", "Narx va chegirmani o'zgartirish"],
  tannarx: ["Tovar", "Olingan narx va foydani ko'rish"],
  kirim: ["Tovar", "Kirim yozish, yetkazib beruvchilar va olingan narx"],
  qoldiq: ["Ombor", "Qoldiq, ko'chirish va sanoq"],
  sanoq_tasdiq: ["Ombor", "Sanoqni tasdiqlash va qoldiqni qo'lda tuzatish"],
  promo: ["Savdo", "Promo-kodlar"],
  reklama: ["Savdo", "Reklama havolalari va tashriflar"],
  hisobot: ["Savdo", "Hisobotlarni ko'rish"],
  sayt: ["Sozlama", "Sayt ko'rinishi, matnlar va bannerlar"],
  dokonlar: ["Sozlama", "Do'konlar va yetkazish hududlari"],
  eksport: ["Sozlama", "Buyurtma, mijoz va hisobotni Excel'ga olish"],
} as const satisfies Record<string, [group: string, name: string]>;
export type Right = keyof typeof RIGHTS;
/** Faqat lavozimdagidan farqi saqlanadi */
export type RightChanges = Partial<Record<Right, boolean>>;

const SELLER: Right[] = ["almashtirish", "kassa", "qoldiq"];
export const ROLE_RIGHTS: Record<StaffRole, Right[]> = {
  owner: Object.keys(RIGHTS) as Right[],
  operator: [...SELLER, "buyurtma_ochish", "buyurtma_bekor", "buyurtma_kuryer", "mijozlar", "murojaatlar"],
  seller: SELLER,
  courier: [],
};
/** Do'konga bog'langan ishlar: kuryerda do'kon yo'q, unga berib bo'lmaydi */
const NEEDS_STORE: Right[] = ["almashtirish", "kassa", "qoldiq", "sanoq_tasdiq", "buyurtma_ochish", "buyurtma_bekor", "buyurtma_kuryer"];
export const canGive = (role: StaffRole, right: Right) => role !== "courier" || !NEEDS_STORE.includes(right);

export function hasRight(who: { role: StaffRole; rights?: RightChanges | null }, right: Right) {
  if (who.role === "owner") return true;
  return canGive(who.role, right) && (who.rights?.[right] ?? ROLE_RIGHTS[who.role].includes(right));
}

/** Formadagi belgilardan faqat lavozimdagidan farq qilganini oladi */
export function rightChanges(role: StaffRole, chosen: Iterable<string>): RightChanges {
  const on = new Set(chosen);
  if (role === "owner") return {};
  return Object.fromEntries((Object.keys(RIGHTS) as Right[]).flatMap((r) => (canGive(role, r) && on.has(r) !== ROLE_RIGHTS[role].includes(r) ? [[r, on.has(r)]] : [])));
}

/** Bo'lim qaysi huquq bilan ochiladi. "egasi": berib bo'lmaydi, ro'yxatda yo'g'i hammaga ochiq */
export const PAGE_RIGHT: Record<string, Right | "egasi"> = {
  "/yetkazish": "buyurtma_kuryer", "/kassa": "kassa", "/almashtirish": "almashtirish", "/tovarlar": "tovar_korish", "/kirim": "kirim", "/qoldiq": "qoldiq", "/kochirish": "qoldiq",
  "/sanoq": "qoldiq", "/kategoriyalar": "tovar_ozgartirish", "/mijozlar": "mijozlar", "/murojaatlar": "murojaatlar", "/toplamlar": "sayt", "/chegirmalar": "narx", "/promo": "promo",
  "/reklama": "reklama", "/hisobot": "hisobot", "/tashriflar": "reklama", "/bosh-sahifa": "sayt", "/korinish": "sayt", "/matnlar": "sayt", "/tarjimalar": "sayt", "/bannerlar": "sayt", "/obrazlar": "sayt", "/ona-bola": "sayt", "/topilish": "sayt", "/qidiruv-sozlari": "sayt",
  "/dokonlar": "dokonlar", "/hududlar": "dokonlar", "/xodimlar": "egasi", "/tarix": "egasi", "/zaxira": "egasi", "/sozlamalar": "egasi", "/bonus": "egasi",
};
export function canOpen(who: { role: StaffRole; rights?: RightChanges | null }, page: string) {
  const right = PAGE_RIGHT[page];
  return !right || (right === "egasi" ? who.role === "owner" : hasRight(who, right));
}
