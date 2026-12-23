import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { UserError } from "@/lib/errors";

/**
 * Suratlar hozircha server diskida (STORAGE_DIR). Diski doimiy bo'lmagan hostingda
 * (masalan Vercel) shu ikki funksiya bulutdagi omborga ulanadi, boshqa joy o'zgarmaydi.
 */
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? "./storage");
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
  await mkdir(root(), { recursive: true });
  await writeFile(path.join(root(), name), image);
  return `/rasm/${name}`;
}

export async function readImage(name: string) {
  if (!NAME.test(name)) return null;
  return readFile(path.join(root(), name)).catch(() => null);
}
