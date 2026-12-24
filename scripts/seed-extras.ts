/**
 * Namunaning ikkinchi qismi: sharhlar, birga kiyiladiganlar, tayyor obraz, to'plam va hududlar.
 * Tovari bor namuna bazaga ham qo'shiladi. Qayta ishga tushsa, borini takrorlamaydi.
 */
import "./env";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { slugify } from "../src/lib/format";
import { REGIONS } from "../src/lib/regions";

// Vercel yig'ayotganda (--sinov) faqat sinov saytida ishlaydi: haqiqiy do'konga namuna sharh tushmasin
if (process.argv.includes("--sinov") && process.env.NAMUNA !== "1") process.exit(0);

const NAMES: Record<string, string> = {
  palto: "Jun palto", koylak: "Atlas ko'ylak", bola: "Issiq kurtka", qiz: "Baxmal ko'ylak", sviter: "To'qilgan sviter",
  jinsi: "Keng jinsi shim", kostyum: "Ikki qismli kostyum", chaqa: "Issiq kombinezon", sumka: "Charm sumka",
};
const COMPANIONS: Record<string, string[]> = {
  palto: ["sviter", "jinsi"], koylak: ["sumka", "palto"], bola: ["qiz"], qiz: ["bola", "chaqa"], sviter: ["jinsi", "palto"],
  jinsi: ["sviter", "palto"], kostyum: ["sumka", "sviter"], chaqa: ["qiz"], sumka: ["palto", "kostyum"],
};
type Fit = "small" | "true" | "large";
const REVIEWS: Record<string, [string, number, Fit, string, string][]> = {
  palto: [
    ["Nilufar", 5, "true", "Razmeri aynan mos keldi, matosi qalin. Ikki kunda yetib keldi.", "M"],
    ["Gulnora", 5, "true", "Rangi suratdagidek. Ishga ham, mehmonga ham kiyaman.", "L"],
    ["Zarina", 4, "large", "Yengi sal uzun ekan, do'konda almashtirib berishdi.", "M"],
  ],
  koylak: [
    ["Madina", 5, "true", "To'yga kiydim, hamma qayerdan olganimni so'radi.", "S"],
    ["Kamola", 5, "true", "Matosi yopishmaydi, bog'ichi belni chiroyli ko'rsatadi.", "M"],
    ["Shahnoza", 4, "large", "Bo'yi sal uzunroq ekan, qolgani zo'r.", "M"],
  ],
  bola: [
    ["Dilnoza", 5, "true", "O'g'lim yechmay kiyib yuribdi. Yuvgandan keyin ham shakli buzilmadi.", "116"],
    ["Aziza", 5, "true", "Yengil, lekin issiq. Bog'chaga aynan shu kerak edi.", "104"],
    ["Feruza", 5, "large", "Bir razmer katta oldim, kelasi yil ham kiyadi.", "128"],
  ],
  qiz: [
    ["Sevara", 5, "true", "Archa bayramiga oldik, qizim yechgisi kelmadi.", "116"],
    ["Nodira", 5, "true", "Baxmali yumshoq, yoqasi yuvilganda oqarib turibdi.", "104"],
  ],
  sviter: [
    ["Laylo", 5, "large", "Bo'sh turadi, men bir razmer kichik oldim. Juda yumshoq.", "S"],
    ["Umida", 4, "true", "Issiq, tishlamaydi.", "M"],
  ],
  jinsi: [
    ["Malika", 5, "true", "Beli aynan mos, pochasi yerga tegmaydi. Bo'yim 165.", "S"],
    ["Ozoda", 4, "small", "Belidan sal tor keldi, bir razmer katta oling.", "M"],
    ["Iroda", 5, "true", "Ikkinchi rangini ham buyurtma qildim.", "L"],
  ],
  kostyum: [
    ["Nargiza", 5, "true", "Ishga har kuni kiyaman, g'ijimlanmaydi.", "M"],
    ["Saida", 5, "true", "Pidjagini jinsi bilan ham kiyaman.", "S"],
  ],
  chaqa: [
    ["Sevara", 5, "true", "Tugmalari qulay, matosi yumshoq. Yana bittasini sovg'aga oldim.", "68"],
    ["Mohira", 5, "true", "Tug'ruqxonadan shu bilan chiqdik.", "62"],
  ],
  sumka: [
    ["Barno", 5, "true", "Telefon, hamyon va soyabon bemalol sig'adi.", ""],
    ["Lola", 4, "true", "Rangi chiroyli, tasmasi mustahkam.", ""],
  ],
};
const ZONES: [string, number, number, number][] = [
  ["Toshkent, Yunusobod", 25_000, 1, 1], ["Toshkent, Chilonzor", 25_000, 1, 1], ["Toshkent, Mirzo Ulug'bek", 25_000, 1, 1],
  ["Toshkent, Sergeli", 30_000, 1, 2], ["Toshkent viloyati", 35_000, 2, 2], ["Boshqa viloyatlar", 45_000, 2, 4],
];
const SETS: [string, string, string, string, string[]][] = [
  ["sayrga", "Sayrga", "Jinsi, sviter va kurtkalar", "jinsi-k", ["jinsi", "sviter", "bola", "sumka"]],
  ["uyga", "Uyga va sovg'aga", "Yumshoq, issiq kiyimlar", "sviter-k", ["sviter", "chaqa"]],
];

await db.transaction(async (tx) => {
  const rows = await tx
    .select({ id: t.products.id, slug: t.products.slug })
    .from(t.products)
    .where(inArray(t.products.slug, Object.values(NAMES).map(slugify)));
  const ids = new Map(Object.entries(NAMES).flatMap(([key, name]) => { const row = rows.find((r) => r.slug === slugify(name)); return row ? [[key, row.id] as const] : []; }));
  if (!ids.size) return;

  const reviewed = new Set((await tx.select({ id: t.reviews.productId }).from(t.reviews).where(eq(t.reviews.isSample, true))).map((r) => r.id));
  for (const [key, list] of Object.entries(REVIEWS)) {
    const productId = ids.get(key);
    if (!productId || reviewed.has(productId)) continue;
    await tx.insert(t.reviews).values(list.map(([customerName, rating, fit, text, sizeLabel], i) => ({
      productId, customerName, rating, fit, text, sizeLabel, status: "published" as const, isSample: true,
      createdAt: new Date(Date.now() - (i * 6 + productId) * 86_400_000),
    })));
  }

  const companions = Object.entries(COMPANIONS).flatMap(([key, list]) => list.flatMap((other, sort) => {
    const productId = ids.get(key), companionId = ids.get(other);
    return productId && companionId ? [{ productId, companionId, sort }] : [];
  }));
  if (companions.length) await tx.insert(t.productCompanions).values(companions).onConflictDoNothing();

  const image = "/namuna/katta1.webp";
  const [look] = await tx.select({ id: t.looks.id }).from(t.looks).where(eq(t.looks.image, image));
  const spots: [string, number, number][] = [["palto", 48, 42], ["sviter", 47, 33], ["jinsi", 52, 70], ["sumka", 64, 41]];
  if (!look && spots.every(([key]) => ids.has(key))) {
    await tx.insert(t.looks).values({
      title: "Obrazni to'liq oling", subtitle: "Suratdagi to'rt tovar ham do'konimizda bor.", image,
      points: spots.map(([key, x, y]) => ({ x, y, productId: ids.get(key)!, valueId: null })),
    });
  }

  for (const [i, [slug, name, subtitle, photo, keys]] of SETS.entries()) {
    const [added] = await tx
      .insert(t.collections)
      .values({ slug, name, subtitle, image: `/namuna/${photo}.webp`, sort: 10 + i })
      .onConflictDoNothing({ target: t.collections.slug })
      .returning({ id: t.collections.id });
    const list = keys.flatMap((k) => ids.get(k) ?? []);
    if (added && list.length) await tx.insert(t.collectionProducts).values(list.map((productId, sort) => ({ collectionId: added.id, productId, sort })));
  }

  // Birinchi namunadagi ikki umumiy hudud o'rniga. Bazada boshqa hudud bo'lsa, tegilmaydi
  const zones = await tx.select({ name: t.deliveryZones.name }).from(t.deliveryZones);
  if (zones.every((z) => z.name.endsWith("(namuna)"))) {
    await tx.insert(t.deliveryZones).values(ZONES.map(([name, price, daysMin, daysMax], i) => {
      const [, district] = name.split("Toshkent, ");
      return { name, region: district ? "Toshkent shahri" : name in REGIONS ? name : "", district: district ? `${district} tumani` : "", price, daysMin, daysMax, sort: 10 + i };
    }));
    await tx.update(t.deliveryZones).set({ isActive: false }).where(and(like(t.deliveryZones.name, "%(namuna)"), eq(t.deliveryZones.isActive, true)));
  }
});
console.log("Namunaning ikkinchi qismi tayyor");
process.exit(0);
