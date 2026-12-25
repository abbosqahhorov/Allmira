import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/video/[name]/route";
import { db } from "@/db";
import * as t from "@/db/schema";
import { byView, fitAdvice } from "@/lib/product-details";
import { cleanVideo, PART, readRange, readVideoName, videoName } from "@/lib/video";
import { copyInfo, getProductInfo, productChecks, readCm, saveMeasures, saveModels, setPhotoView } from "@/server/product-info";
import { getProductReviews, markHelpful, moderateReview, writeReview } from "@/server/reviews";
import { hasWholeVideo, saveVideoPart } from "@/server/storage";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

describe("tovar ma'lumoti", () => {
  /** Ikki rang, ikki razmer; o'lcham faqat razmerga bog'lanadi */
  const withSizes = async () => {
    const [color, size] = await db.insert(t.attributes).values([{ slug: "rang", name: "Rang", isVisual: true }, { slug: "razmer", name: "Razmer" }]).returning();
    await db.insert(t.categoryAttributes).values([color, size].map((a) => ({ categoryId: f.categoryId, attributeId: a!.id, isVariant: true })));
    const [red, s, m] = await db.insert(t.attributeValues).values([{ attributeId: color!.id, value: "Qizil" }, { attributeId: size!.id, value: "S" }, { attributeId: size!.id, value: "M" }]).returning();
    await db.insert(t.variantValues).values([[f.v1, s!], [f.v2, m!]].flatMap(([v, x]) => [red!, x as typeof s].map((value) => ({ variantId: v as number, attributeId: value!.attributeId, valueId: value!.id }))));
    await db.update(t.categories).set({ measures: ["uzunlik", "bel"] });
    return { red: String(red!.id), s: String(s!.id), m: String(m!.id) };
  };

  it("o'lchamni vergul bilan ham o'qiydi, xatosini qaytaradi", () => {
    expect([readCm(" 48,5 sm "), readCm("48.54"), readCm("")]).toEqual([48.5, 48.5, null]);
    for (const bad of ["uzun", "0", "401", "4 8", "-5"]) expect(() => readCm(bad)).toThrow();
  });

  it("razmer o'lchami va model saqlanadi, o'xshash tovarga bo'sh joyi ko'chadi", async () => {
    const key = await withSizes();
    await expect(saveMeasures(f.courier, f.productId, [])).rejects.toThrow("ruxsat");
    await expect(saveMeasures(f.owner, f.productId, [{ key: "999", measure: "bel", text: "40" }])).rejects.toThrow("yangilab");
    await saveMeasures(f.owner, f.productId, [{ key: key.s, measure: "uzunlik", text: "101,5" }, { key: key.s, measure: "bel", text: "" }, { key: key.m, measure: "bel", text: "42" }]);
    await expect(saveModels(f.owner, f.productId, [{ key: key.red, height: null, size: "S" }], null)).rejects.toThrow("bo'yini");
    await saveModels(f.owner, f.productId, [{ key: key.red, height: 172, size: "S" }], "small");
    const [product] = await db.select().from(t.products);
    expect(product).toMatchObject({ measures: { [key.s]: { uzunlik: 101.5 }, [key.m]: { bel: 42 } }, models: { [key.red]: { height: 172, size: "S" } }, fit: "small" });
    expect((await getProductInfo(f.productId, f.categoryId)).sizes.map((x) => x.label)).toEqual(["S", "M"]);

    const [twin] = await db.insert(t.products).values({ slug: "egizak", name: "Egizak", categoryId: f.categoryId, fit: "large", measures: { [key.s]: { uzunlik: 99 } } }).returning();
    const [variant] = await db.insert(t.productVariants).values({ productId: twin!.id, price: 100_000 }).returning();
    await db.insert(t.variantValues).values({ variantId: variant!.id, attributeId: (await db.select().from(t.attributeValues).where(eq(t.attributeValues.id, Number(key.s))))[0]!.attributeId, valueId: Number(key.s) });
    await copyInfo(f.owner, f.productId, twin!.id);
    await copyInfo(f.owner, twin!.id, f.productId);
    // Yozilgani o'zgarmadi, tovarda yo'q razmer (M) qo'shilmadi
    expect((await db.select().from(t.products).where(eq(t.products.id, twin!.id)))[0]).toMatchObject({ fit: "large", measures: { [key.s]: { uzunlik: 99 } } });
    expect((await db.select().from(t.products).where(eq(t.products.id, twin!.id)))[0]!.measures[key.m]).toBeUndefined();
  });

  it("to'liqlik foizi yozilgan sari oshadi", async () => {
    const before = (await productChecks([f.productId])).get(f.productId)!;
    await db.update(t.products).set({ description: "Yozgi yengil ko'ylak, ishga va sayrga mos keladi, cho'ntagi bor" });
    const [photo] = await db.insert(t.productMedia).values([{ productId: f.productId, path: "/a.jpg" }]).returning();
    await setPhotoView(f.owner, f.productId, photo!.id, "orqa");
    await expect(setPhotoView(f.owner, f.productId, 999, "orqa")).rejects.toThrow("Surat topilmadi");
    const after = (await productChecks([f.productId])).get(f.productId)!;
    expect(after.percent).toBeGreaterThan(before.percent);
    expect(["mato", null, "orqa", "old"].map((view) => ({ view })).sort(byView).map((x) => x.view)).toEqual([null, "old", "orqa", "mato"]);
  });

  it("razmer maslahati: xodimniki birinchi, sharhlardan esa ko'pchilik aytsa", () => {
    const said = (...list: ("small" | "true" | "large")[]) => list.map((fit) => ({ fit }));
    expect(fitAdvice("large", said("small", "small", "small"))).toMatchObject({ fit: "large" });
    expect(fitAdvice(null, said("small", "small"))).toBeNull();
    expect(fitAdvice(null, said("small", "small", "true"))).toEqual({ fit: "small", votes: 2, of: 3 });
    expect(fitAdvice(null, said("small", "small", "true", "large"))).toBeNull();
  });
});

describe("video", () => {
  const film = (inside: string) => new TextEncoder().encode(`\0\0\0\u0018ftypmp42${inside}`);
  it("begona fayl va ochilmaydigan turni olmaydi, suratga olingan joyni o'chiradi", () => {
    expect(cleanVideo(new TextEncoder().encode("<html>avc1"))).toBe("boshqa");
    expect(cleanVideo(film("hvc1"))).toBe("tur");
    const own = film("avc1 +41.3111+069.2797+455.0/ oxiri");
    expect(cleanVideo(own)).toBe("ok");
    expect(new TextDecoder().decode(own)).toContain("+00.0000+000.0000+000.0/ oxiri");
  });

  it("bo'laklab saqlanadi va so'ralgan joyidan beriladi", async () => {
    const all = new Uint8Array(PART + 10).map((_, i) => i % 251), name = videoName(crypto.randomUUID(), all.length);
    all.set(film("avc1"));
    await saveVideoPart(name, 0, all.slice(0, PART));
    expect(await hasWholeVideo(name)).toBe(false);
    await saveVideoPart(name, 1, all.slice(PART));
    expect(await hasWholeVideo(name)).toBe(true);
    const get = (range?: string) => GET(new Request("http://x/", range ? { headers: { range } } : undefined), { params: Promise.resolve({ name }) });
    const tail = await get(`bytes=${PART + 2}-`);
    expect([tail.status, tail.headers.get("content-range")]).toEqual([206, `bytes ${PART + 2}-${PART + 9}/${PART + 10}`]);
    expect(new Uint8Array(await tail.arrayBuffer())).toEqual(all.slice(PART + 2));
    expect((await get("bytes=99999999-")).status).toBe(416);
    expect(readRange("bytes=-4", 100)).toEqual({ start: 96, end: 99 });
    for (const bad of ["../a.mp4", "a-5.mp4", `${crypto.randomUUID()}-0.mp4`]) expect(readVideoName(bad)).toBeNull();
  });
});

it("sharhda bahosi va bo'yi saqlanadi, chegaradan chiqsa qaytadi, foydali belgisi sanaladi", async () => {
  await receive(f.storeA, f.v1, 3, 80_000);
  const placed = await order(f);
  await deliver(f, placed.id);
  const [item] = await db.select().from(t.orderItems);
  await expect(writeReview(placed.token, item!.id, { rating: 5, fit: null, height: 300 })).rejects.toThrow();
  await expect(writeReview(placed.token, item!.id, { rating: 5, fit: null }, Array.from({ length: 6 }, () => new File(["x"], "a.jpg")))).rejects.toThrow("5 ta surat");
  await writeReview(placed.token, item!.id, { rating: 4, fit: null, quality: 5, recommend: true, height: 164, weight: null });
  const [review] = await db.select().from(t.reviews);
  expect(review).toMatchObject({ rating: 4, quality: 5, comfort: null, recommend: true, height: 164, weight: null, photos: [], helpful: 0 });
  await markHelpful(review!.id);
  expect((await db.select().from(t.reviews))[0]!.helpful).toBe(0);
  await moderateReview(f.owner, review!.id, "published", "");
  await markHelpful(review!.id);
  expect((await getProductReviews(f.productId))[0]!.helpful).toBe(1);
});
