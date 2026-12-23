import { readFile } from "node:fs/promises";
import sharp, { type Sharp } from "sharp";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findByPhoto, indexPhotos } from "@/server/photo-search";
import { fixture, type Fixture } from "./helpers";

let f: Fixture;
const ids: Record<string, number> = {};
beforeEach(async () => {
  f = await fixture();
  const [other] = await db.insert(t.categories).values({ slug: "b", name: "Bolalar" }).returning();
  for (const name of ["palto", "koylak", "jinsi", "bola"]) {
    const [product] = await db.insert(t.products).values({ slug: `${name}-x`, name, categoryId: name === "bola" ? other!.id : f.categoryId, status: "active" }).returning();
    await db.insert(t.productVariants).values({ productId: product!.id, price: 100_000 });
    await db.insert(t.productMedia).values({ productId: product!.id, path: `/namuna/${name}.webp` });
    ids[name] = product!.id;
  }
});
const photo = async (name: string) => sharp(await readFile(`public/namuna/${name}.webp`));
const jpeg = async (image: Sharp) => new Uint8Array(await image.jpeg().toBuffer());

describe("surat bo'yicha qidiruv", () => {
  it("bir marta hisoblanadi, yorug'ligi va cheti o'zgargan surat ham o'z tovarini topadi", async () => {
    await db.insert(t.productMedia).values({ productId: ids.palto!, path: "/namuna/yoq.webp" });
    expect(await indexPhotos()).toBe(4);
    expect(await indexPhotos()).toBe(0);
    for (const name of ["palto", "koylak", "jinsi", "bola"]) {
      expect((await findByPhoto(await jpeg((await photo(name)).modulate({ brightness: 1.15, saturation: 0.9 }).extend({ top: 120, bottom: 120, background: "#fff" })), null))[0], name).toBe(`${ids[name]}-0`);
    }
  });
  it("bo'lim tanlansa faqat o'sha bo'limdan, yashirilgan tovar chiqmaydi", async () => {
    await indexPhotos();
    const image = await jpeg(await photo("koylak"));
    expect(await findByPhoto(image, f.categoryId)).not.toContain(`${ids.bola}-0`);
    await db.update(t.products).set({ status: "hidden" }).where(eq(t.products.id, ids.koylak!));
    expect(await findByPhoto(image, null)).not.toContain(`${ids.koylak}-0`);
  });
  it("rangi umuman boshqa surat hech narsa topmaydi, surat bo'lmagan fayl rad etiladi", async () => {
    await indexPhotos();
    expect(await findByPhoto(await jpeg(sharp({ create: { width: 300, height: 400, channels: 3, background: "#00ff00" } })), null)).toEqual([]);
    await expect(findByPhoto(new TextEncoder().encode("salom"), null)).rejects.toThrow("surat emas");
  });
});
