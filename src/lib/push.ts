import { z } from "zod";

/**
 * Brauzer bergan manzilga server o'zi murojaat qiladi. Shuning uchun faqat ma'lum brauzerlarning xabar xizmatlari qabul qilinadi:
 * begona manzil yozib, serverni boshqa joyga murojaat qildirib bo'lmaydi.
 */
const HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function isPushEndpoint(value: string) {
  const url = URL.canParse(value) ? new URL(value) : null;
  return url !== null && url.protocol === "https:" && !url.port && !url.username && !url.password && HOSTS.test(url.hostname);
}
const key = (bytes: number) => z.string().max(200).refine((v) => /^[\w-]+=*$/.test(v) && Buffer.from(v, "base64url").length === bytes);
export const pushSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  keys: z.object({ p256dh: key(65), auth: key(16) }),
});
export type PushDevice = z.infer<typeof pushSchema>;

/** Telefonga boradigan xabar. tag: shu ish haqidagi yangi xabar eskisining o'rniga chiqadi */
export type PushNote = { title: string; body: string; url: string; tag: string };
