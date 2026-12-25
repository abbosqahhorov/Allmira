import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import sharp from "sharp";
import { UserError } from "@/lib/errors";
import { looksLikeVideo, PART, readVideoName } from "@/lib/video";

/**
 * Vercel'da diskda fayl saqlanib qolmaydi, u yerda suratlar Vercel Blob omborida.
 * Boshqa serverda STORAGE_DIR papkasida. Manzil ikkalasida ham bir xil: /rasm/<nom>.
 */
export const isCloud = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
export const storageRoot = () => path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? "./storage");
const NAME = /^[0-9a-f-]{36}\.webp$/;
const MAX_BYTES = 10 * 1024 * 1024;

export async function saveImage(file: File) {
  if (file.size > MAX_BYTES) throw new UserError("Surat 10 MB dan oshmasin");
  // Qayta kodlash: fayl haqiqatan surat ekani tekshiriladi, joylashuv kabi yashirin ma'lumot o'chadi
  const image = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width: 1500, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer()
    .catch(() => { throw new UserError("Bu fayl surat emas. JPG, PNG yoki WebP yuklang"); });
  const name = `${randomUUID()}.webp`;
  await store(name, image, "image/webp");
  return `/rasm/${name}`;
}

/** Bor fayl ustiga yozilmaydi: nomi band bo'lsa, xato beradi */
async function store(name: string, bytes: Buffer, contentType: string) {
  if (isCloud()) return void await put(name, bytes, { access: "private", contentType, addRandomSuffix: false });
  await mkdir(storageRoot(), { recursive: true });
  await writeFile(path.join(storageRoot(), name), bytes, { flag: "wx" });
}
async function load(name: string) {
  if (!isCloud()) return readFile(path.join(storageRoot(), name)).then((b) => new Uint8Array(b)).catch(() => null);
  const found = await get(name, { access: "private" });
  return found?.stream ? new Uint8Array(await new Response(found.stream).arrayBuffer()) : null;
}

export async function readImage(name: string) {
  if (!NAME.test(name)) return null;
  return load(name);
}

// ---------------------------------------------------------------- Video: har bo'lagi alohida fayl

const partName = (name: string, part: number) => `${name}.${part}`;
const partSize = (size: number, part: number) => Math.min(PART, size - part * PART);

export async function saveVideoPart(name: string, part: number, bytes: Uint8Array) {
  const video = readVideoName(name);
  if (!video || !(part >= 0 && part < video.parts) || bytes.length !== partSize(video.size, part) || (part === 0 && !looksLikeVideo(bytes))) throw new UserError("Video yuklanmadi. Qayta urining");
  await store(partName(name, part), Buffer.from(bytes), "application/octet-stream");
}
export async function readVideoPart(name: string, part: number) {
  const video = readVideoName(name);
  return video && part >= 0 && part < video.parts ? load(partName(name, part)) : null;
}
/** Hamma bo'lagi yetib kelganmi */
export async function hasWholeVideo(name: string) {
  const video = readVideoName(name);
  if (!video) return false;
  for (let part = 0; part < video.parts; part++) if ((await readVideoPart(name, part))?.length !== partSize(video.size, part)) return false;
  return true;
}
