/** Tovar videosi: brauzer uni bo'laklarga bo'lib yuboradi, chunki serverga bitta so'rovda 4,5 MB dan ko'p yuborib bo'lmaydi */
export const PART = 3 * 1024 * 1024;
export const MAX_VIDEO = 24 * 1024 * 1024;
export const MAX_SECONDS = 30;
/** Hajmi nomining o'zida: ko'rsatishda bazaga yoki omborga so'rab o'tirilmaydi */
const NAME = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-(\d{1,9})\.mp4$/;
export const videoName = (id: string, size: number) => `${id}-${size}.mp4`;
export function readVideoName(name: string) {
  const size = Number(name.match(NAME)?.[2]);
  return size > 0 && size <= MAX_VIDEO ? { size, parts: Math.ceil(size / PART) } : null;
}

/** "bytes=0-", "bytes=100-200", "bytes=-500". Javob bitta bo'lakdan oshmaydi, brauzer qolganini o'zi so'raydi */
export function readRange(header: string | null, size: number) {
  const [, from, to] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!from && !to) return { start: 0, end: Math.min(size, PART) - 1 };
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const last = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (start >= size || start > last) return null;
  return { start, end: Math.min(last, (Math.floor(start / PART) + 1) * PART - 1) };
}

const latin = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
/** MP4 yoki telefon MOV fayli: boshida "ftyp" turadi */
export const looksLikeVideo = (bytes: Uint8Array) => latin(bytes.subarray(4, 8)) === "ftyp";

/** Hamma telefon ocha oladigan turi (H.264) ekanini tekshiradi va suratga olingan joyni o'chiradi: iPhone uni video ichiga yozadi */
export function cleanVideo(bytes: Uint8Array): "ok" | "boshqa" | "tur" {
  if (!looksLikeVideo(bytes)) return "boshqa";
  const text = latin(bytes);
  if (!/avc[13]/.test(text)) return "tur";
  for (const found of text.matchAll(/[+-]\d{2}\.\d{3,8}[+-]\d{3}\.\d{3,8}(?:[+-]\d{1,5}\.\d{1,5})?\//g)) {
    for (let i = found.index; i < found.index + found[0].length; i++) if (bytes[i]! >= 0x30 && bytes[i]! <= 0x39) bytes[i] = 0x30;
  }
  return "ok";
}
