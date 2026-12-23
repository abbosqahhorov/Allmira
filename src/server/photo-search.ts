import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { productMedia, products } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { FEATURES_VERSION, photoFeatures, similarity } from "@/lib/photo-features";
import { getAllCards, getCategories, withDescendants } from "./catalog";
import { readImage } from "./storage";

const SHOWN = 20;
/** Shundan past bo'lsa, umuman boshqa rangdagi kiyim */
const MIN = 0.45;
/** Eng o'xshashidan ancha uzoqlari chiqmaydi */
const NEAR = 0.6;

const load = (file: string) =>
  file.startsWith("/rasm/") ? readImage(file.slice(6)) : readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "public", path.normalize(file))).catch(() => null);

/** Hali hisoblanmagan suratlarni hisoblaydi. Bittasi o'qilmasa, qolganlari to'xtamaydi */
export async function indexPhotos(limit = 30) {
  const rows = await db.select({ id: productMedia.id, path: productMedia.path }).from(productMedia)
    .where(and(ne(productMedia.kind, "video"), sql`coalesce((${productMedia.features} ->> 'version')::int, 0) <> ${FEATURES_VERSION}`))
    .orderBy(sql`${productMedia.id} desc`).limit(limit);
  let done = 0;
  for (const row of rows) {
    try {
      const image = await load(row.path);
      if (!image) continue;
      await db.update(productMedia).set({ features: await photoFeatures(image) }).where(eq(productMedia.id, row.id));
      done++;
    } catch (error) {
      console.error(`Surat hisoblanmadi: ${row.path}`, error);
    }
  }
  return done;
}

/** O'xshash kartochkalar kaliti, eng o'xshashi oldinda */
export async function findByPhoto(image: Uint8Array, categoryId: number | null) {
  const wanted = await photoFeatures(image).catch(() => { throw new UserError("Bu fayl surat emas. JPG, PNG yoki WebP tanlang"); });
  const [cards, categories, media] = await Promise.all([
    getAllCards(), getCategories(),
    db.select({ productId: productMedia.productId, valueId: productMedia.valueId, features: productMedia.features }).from(productMedia)
      .innerJoin(products, eq(products.id, productMedia.productId)).where(and(eq(products.status, "active"), isNotNull(productMedia.features))),
  ]);
  const allowed = categoryId ? withDescendants(categories, categoryId) : null;
  const scored = Map.groupBy(media.map((m) => ({ ...m, score: similarity(wanted, m.features!) })), (m) => m.productId);
  const found = cards
    .filter((c) => !allowed || allowed.has(c.category.id))
    .map((c) => {
      const all = scored.get(c.productId) ?? [], own = all.filter((m) => m.valueId === (c.color?.id ?? null));
      return { key: c.key, score: Math.max(0, ...(own.length ? own : all).map((m) => m.score)) };
    })
    .filter((c) => c.score >= MIN)
    .sort((a, b) => b.score - a.score);
  return found.filter((c) => c.score >= found[0]!.score * NEAR).slice(0, SHOWN).map((c) => c.key);
}
