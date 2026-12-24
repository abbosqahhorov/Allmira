import type { countStatus, exchangeStatus, orderStatus, paymentMethod, productUnit, staffRole, transferStatus } from "@/db/schema";

export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type PaymentMethod = (typeof paymentMethod.enumValues)[number];
export type ProductUnit = (typeof productUnit.enumValues)[number];
export type ExchangeStatus = (typeof exchangeStatus.enumValues)[number];
export type TransferStatus = (typeof transferStatus.enumValues)[number];
export type CountStatus = (typeof countStatus.enumValues)[number];
export type StaffRole = (typeof staffRole.enumValues)[number];

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
export const TIME_ZONE = "Asia/Tashkent";

export const formatNumber = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const formatSom = (n: number) => `${formatNumber(n)} so'm`;

/** Tovar sahifasida va qidiruvda ko'rinadigan kod */
export const productCode = (id: number) => `AL-${1000 + id}`;

/** Toshkent vaqti bo'yicha YYYY-MM-DD */
export const tashkentDay = (date = new Date()) => date.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

export function addDays(day: string, n: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** "2026-12-24" -> "24-dekabr" */
export function formatDay(day: string) {
  const [, month, date] = day.split("-").map(Number);
  return `${date}-${MONTHS[month! - 1]}`;
}

/** "1–3 kun" */
export const formatDays = ({ daysMin, daysMax }: { daysMin: number; daysMax: number }) =>
  `${daysMin === daysMax ? daysMin : `${daysMin}–${daysMax}`} kun`;

export function formatDateTime(date: Date) {
  const time = date.toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
  return `${formatDay(tashkentDay(date))}, ${time}`;
}

/** "42 daqiqa oldin". Bir kundan oshsa, sana */
export function formatAgo(date: Date, now = Date.now()) {
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return "Hozir";
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  return minutes < 24 * 60 ? `${Math.floor(minutes / 60)} soat oldin` : formatDateTime(date);
}

/** 200 -> "3 soat 20 daqiqa" */
export const formatDuration = (minutes: number | null) =>
  minutes === null ? "Hali yo'q" : minutes < 1 ? "1 daqiqadan kam" : minutes < 60 ? `${minutes} daqiqa` : `${Math.floor(minutes / 60)} soat${minutes % 60 ? ` ${minutes % 60} daqiqa` : ""}`;

const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
export const weekday = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]!;

/** 2 900 000 -> "2,9" */
export const formatMillion = (n: number) => (Math.round(n / 100_000) / 10).toString().replace(".", ",");

/** +998XXXXXXXXX yoki null */
export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("998") ? digits.slice(3) : digits;
  return local.length === 9 ? `+998${local}` : null;
}

export const formatPhone = (phone: string) =>
  phone.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, "+998 $1 $2 $3 $4");

/** Qidiruv uchun: kichik harf, tutuq belgisiz. Xaridor ko'pincha "koylak" deb yozadi */
export const normalizeSearch = (text: string) =>
  text.trim().toLowerCase().replace(/['’‘`ʻʼ´]/g, "").replace(/\s+/g, " ");

export const slugify = (text: string) =>
  normalizeSearch(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Narx necha birlik uchun yozilgani: 1 dona, 1000 gramm, 100 santimetr */
export const UNIT_SCALE: Record<ProductUnit, number> = { piece: 1, gram: 1000, cm: 100 };
export const lineTotal = (price: number, qty: number, unit: ProductUnit) =>
  Math.round((price * qty) / UNIT_SCALE[unit]);

export const ORDER_STATUS = {
  new: "Yangi",
  confirmed: "Tasdiqlandi",
  picked: "Yig'ildi",
  in_transit: "Yo'lda",
  ready: "Olib ketishga tayyor",
  delivered: "Topshirildi",
  failed: "Topshirilmadi",
  cancelled: "Bekor qilindi",
} as const satisfies Record<OrderStatus, string>;

export const PAYMENT_METHOD = {
  cash: "Naqd, olganda",
  card: "Karta, olganda",
  click: "Click",
  payme: "Payme",
} as const satisfies Record<PaymentMethod, string>;

export const ORDER_SOURCE = { site: "Saytdan", app: "Telegram do'konidan", phone: "Telefon orqali" } as const;

export const STAFF_ROLE: Record<StaffRole, string> = {
  owner: "Egasi",
  operator: "Operator",
  seller: "Do'kon xodimi",
  courier: "Kuryer",
};

export const EXCHANGE_STATUS: Record<ExchangeStatus, string> = {
  requested: "Yangi",
  approved: "Band qilindi",
  received: "Eskisi qabul qilindi",
  completed: "Tugadi",
  rejected: "Rad etildi",
};

export const TRANSFER_STATUS: Record<TransferStatus, string> = {
  sent: "Yo'lda",
  received: "Qabul qilindi",
  cancelled: "Bekor qilindi",
};

export const COUNT_STATUS: Record<CountStatus, string> = {
  counting: "Sanalmoqda",
  submitted: "Tasdiqlash kerak",
  approved: "Tasdiqlandi",
  cancelled: "Bekor qilindi",
};

/** Kategoriyaning qaytarish qoidasi, boshqaruvda */
export const RETURN_POLICY = { exchange_and_refund: "Almashtiriladi va puli qaytariladi", exchange_only: "Faqat almashtiriladi", defect_only: "Faqat nuqsoni bo'lsa" };
