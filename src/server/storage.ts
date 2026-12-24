import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import sharp from "sharp";
import { UserError } from "@/lib/errors";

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
  if (isCloud()) {
    await put(name, image, { access: "private", contentType: "image/webp", addRandomSuffix: false });
  } else {
    await mkdir(storageRoot(), { recursive: true });
    await writeFile(path.join(storageRoot(), name), image);
  }
  return `/rasm/${name}`;
}

export async function readImage(name: string) {
  if (!NAME.test(name)) return null;
  if (isCloud()) {
    const found = await get(name, { access: "private" });
    return found?.stream ? new Uint8Array(await new Response(found.stream).arrayBuffer()) : null;
  }
  return readFile(path.join(storageRoot(), name)).catch(() => null);
}
