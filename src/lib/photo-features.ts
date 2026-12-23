import sharp from "sharp";
import { toLab } from "./theme";

/**
 * Suratdagi kiyimning rangi va umumiy shakli. Tashqi xizmat ham, pul ham kerak emas,
 * lekin surat ma'nosini tushunmaydi: shuning uchun natija "o'xshash", "aynan o'shasi" emas.
 */
export type PhotoFeatures = { version: number; colors: Record<string, number>; shape: number[] };
/** Hisob o'zgarsa oshiriladi, eski suratlar qayta hisoblanadi */
export const FEATURES_VERSION = 1;

const SIZE = 96, COLS = 6, ROWS = 8;
const L_STEP = 0.14, AB_STEP = 0.045;
const linear = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

export async function photoFeatures(image: Uint8Array): Promise<PhotoFeatures> {
  const { data, info } = await sharp(image, { limitInputPixels: 60_000_000 }).rotate().resize(SIZE, SIZE, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, n = w * h;
  const lab = Array.from({ length: n }, (_, i) => toLab([linear[data[i * 4]!]!, linear[data[i * 4 + 1]!]!, linear[data[i * 4 + 2]!]!]));
  const front = foreground(lab, data, w, h);
  return { version: FEATURES_VERSION, colors: histogram(lab, front), shape: silhouette(front, w, h) };
}

type Lab = [number, number, number];
/** Rang tusi yorug'likdan muhimroq: bir kiyim har xil yorug'likda suratga olinadi */
const distance = (a: Lab, b: Lab) => Math.hypot((a[0] - b[0]) * 0.6, a[1] - b[1], a[2] - b[2]);

/** Har nuqtaning kiyimga tegishlilik ulushi: foni shaffof bo'lsa aniq, bo'lmasa chetdagi ranglardan farqi */
function foreground(lab: Lab[], data: Uint8Array, w: number, h: number) {
  const n = w * h, front = new Float64Array(n);
  let clear = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3]! < 40) clear++;
  if (clear > n * 0.05) {
    for (let i = 0; i < n; i++) front[i] = data[i * 4 + 3]! / 255;
    return front;
  }
  // Tepa va ikki yon chet fon deb olinadi, pastda ko'pincha kiyimning o'zi turadi
  const edge: Lab[] = [];
  for (let x = 0; x < w; x += 3) edge.push(lab[x]!, lab[w + x]!);
  for (let y = 0; y < h * 0.85; y += 3) edge.push(lab[y * w]!, lab[y * w + w - 1]!);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // Eng yaqin chetki ranglarning o'rtachasi: bitta tasodifiy nuqta hal qilmaydi
      const near = edge.map((e) => distance(e, lab[i]!)).sort((a, b) => a - b).slice(0, 4);
      const far = near.reduce((a, b) => a + b, 0) / near.length;
      const center = Math.exp(-(((x / w - 0.5) / 0.3) ** 2) - (((y / h - 0.55) / 0.38) ** 2));
      front[i] = Math.min(1, far / 0.05) * (0.15 + 0.85 * center);
    }
  }
  return front;
}

function histogram(lab: Lab[], front: Float64Array) {
  const bins = new Map<string, number>();
  let total = 0;
  for (const [i, [l, a, b]] of lab.entries()) {
    const weight = front[i]!;
    if (weight < 0.1) continue;
    total += weight;
    const at = [l / L_STEP, a / AB_STEP, b / AB_STEP], base = at.map(Math.floor);
    // Nuqta qo'shni kataklarga bo'linadi: ozgina farqli rang boshqa rang bo'lib qolmaydi
    for (let corner = 0; corner < 8; corner++) {
      let share = weight;
      const cell = base.map((v, axis) => { const up = (corner >> axis) & 1, part = at[axis]! - v; share *= up ? part : 1 - part; return v + up; });
      if (share > 0) bins.set(cell.join(), (bins.get(cell.join()) ?? 0) + share);
    }
  }
  return Object.fromEntries([...bins].flatMap(([key, v]) => { const part = Math.round((v / (total || 1)) * 1000) / 1000; return part >= 0.002 ? [[key, part]] : []; }));
}

/** Kiyim turgan to'rtburchak ichida shaklining dag'al ko'rinishi, oxirida bo'yi va eni nisbati */
function silhouette(front: Float64Array, w: number, h: number) {
  let left = w, right = 0, top = h, bottom = 0;
  for (let i = 0; i < front.length; i++) {
    if (front[i]! < 0.45) continue;
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
  }
  if (right <= left || bottom <= top) return [];
  const cells = Array.from({ length: COLS * ROWS }, () => ({ sum: 0, n: 0 }));
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const cell = cells[Math.floor(((y - top) / (bottom - top)) * ROWS) * COLS + Math.floor(((x - left) / (right - left)) * COLS)]!;
      cell.sum += front[y * w + x]!; cell.n++;
    }
  }
  return [...cells.map((c) => Math.round((c.n ? c.sum / c.n : 0) * 100) / 100), Math.round(Math.min(1, (right - left) / (bottom - top) / 1.5) * 100) / 100];
}

/** 0 dan 1 gacha. Asosan rang, ozgina shakl */
export function similarity(a: PhotoFeatures, b: PhotoFeatures) {
  let color = 0;
  for (const [key, share] of Object.entries(a.colors)) color += Math.sqrt(share * (b.colors[key] ?? 0));
  const shape = a.shape.length && a.shape.length === b.shape.length ? 1 - a.shape.reduce((sum, v, i) => sum + Math.abs(v - b.shape[i]!), 0) / a.shape.length : 0.5;
  return Math.min(1, color) * 0.8 + shape * 0.2;
}
