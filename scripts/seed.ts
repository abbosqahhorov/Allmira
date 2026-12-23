/**
 * Namuna ma'lumotlar: tovar, narx, do'kon va suratlar haqiqiy emas (suratlar sun'iy intellekt).
 * Faqat bo'sh bazaga yoziladi.
 */
import "./env";
import { randomBytes } from "node:crypto";
import { count } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { slugify } from "../src/lib/format";
import { hashPassword } from "../src/server/staff-auth";
import { receiveStock } from "../src/server/stock";

// Vercel yig'ayotganda (--sinov): faqat NAMUNA=1 qo'yilgan sinov saytida, bir marta, parollar jurnalga chiqmaydi
const build = process.argv.includes("--sinov");
if (build && process.env.NAMUNA !== "1") process.exit(0);

const [existing] = await db.select({ n: count() }).from(t.products);
if (existing!.n) {
  if (build) process.exit(0);
  console.error("Bazada tovar bor. Namuna faqat bo'sh bazaga yoziladi.");
  process.exit(1);
}

const img = (name: string) => `/namuna/${name}.webp`;
const passwords: string[] = [];

await db.transaction(async (tx) => {
  const storeIds = (
    await tx
      .insert(t.stores)
      .values([1, 2, 3].map((n) => ({ name: `${n}-do'kon`, address: "Manzil kiritilmagan", hours: "Har kuni 9:00–21:00", sort: n })))
      .returning({ id: t.stores.id })
  ).map((s) => s.id);

  const people = [
    { login: "egasi", fullName: "Namuna egasi", role: "owner" as const, storeId: null },
    { login: "operator", fullName: "Namuna operator", role: "operator" as const, storeId: null },
    { login: "xodim", fullName: "Namuna xodim", role: "seller" as const, storeId: storeIds[0]! },
    { login: "kuryer", fullName: "Namuna kuryer", role: "courier" as const, storeId: null },
  ];
  for (const person of people) {
    const password = randomBytes(9).toString("base64url");
    await tx.insert(t.staff).values({ ...person, passwordHash: await hashPassword(password) });
    passwords.push(`${person.login} / ${password}`);
  }

  await tx.insert(t.deliveryZones).values([
    { name: "Shahar ichida (namuna)", price: 25_000, daysMin: 1, daysMax: 3, sort: 1 },
    { name: "Boshqa viloyatlar (namuna)", price: 40_000, daysMin: 2, daysMax: 5, sort: 2 },
  ]);

  // Xususiyatlar
  const attribute = async (values: typeof t.attributes.$inferInsert) =>
    (await tx.insert(t.attributes).values(values).returning({ id: t.attributes.id }))[0]!.id;
  const color = await attribute({ slug: "rang", name: "Rang", isVisual: true });
  const size = await attribute({ slug: "razmer", name: "Razmer" });
  const valueIds = new Map<string, number>();
  const addValues = async (attributeId: number, list: [string, string?][]) => {
    const rows = await tx
      .insert(t.attributeValues)
      .values(list.map(([value, swatch], sort) => ({ attributeId, value, swatch, sort })))
      .returning({ id: t.attributeValues.id, value: t.attributeValues.value });
    for (const r of rows) valueIds.set(`${attributeId}:${r.value}`, r.id);
  };
  const W = ["S", "M", "L", "XL"], K = ["104", "116", "128", "140"], B = ["62", "68", "74", "80"];
  await addValues(size, [...W, ...B, ...K].map((v) => [v]));
  await addValues(color, [
    ["Tuyarang", "#B98A57"], ["Firuza", "#12586B"], ["Ko'k", "#3E6595"], ["Qizil", "#A81E2A"], ["Sutrang", "#E4D6BF"],
    ["Jigarrang", "#5E4337"], ["Olcha", "#43262B"], ["Olxo'ri", "#5E1742"], ["Yashil", "#355240"], ["Binafsha", "#4B3F86"],
    ["Och ko'k", "#8FB0D6"], ["Zaytun", "#4E5F34"], ["To'q qizil", "#7B2F36"], ["Grafit", "#3D4244"],
  ]);

  // Kategoriyalar
  const clothing = ["Ko'ylak", "Ustki kiyim", "Trikotaj", "Shim va jinsi", "Kostyum"];
  const tree: [string, string, string, string[]][] = [
    ["ayollar", "Ayollar", "koylak-k", clothing],
    ["qizlar", "Qizlar", "qiz-k", ["Ko'ylak", "Ustki kiyim", "Shim va jinsi", "Maktab formasi"]],
    ["ogil-bolalar", "O'g'il bolalar", "bola-k", ["Ustki kiyim", "Ko'ylak", "Shim va jinsi", "Maktab formasi"]],
    ["chaqaloqlar", "Chaqaloqlar", "chaqa-k", ["Bodi", "Kombinezon", "To'plam"]],
    ["aksessuarlar", "Aksessuarlar", "sumka", ["Sumka", "Sharf", "Bosh kiyim"]],
  ];
  const categoryIds = new Map<string, number>();
  for (const [i, [slug, name, image, children]] of tree.entries()) {
    const [root] = await tx.insert(t.categories).values({ slug, name, image: img(image), sort: i }).returning({ id: t.categories.id });
    for (const [j, child] of children.entries()) {
      const [row] = await tx
        .insert(t.categories)
        .values({ slug: `${slug}-${slugify(child)}`, name: child, parentId: root!.id, sort: j })
        .returning({ id: t.categories.id });
      categoryIds.set(`${slug}/${child}`, row!.id);
      await tx.insert(t.categoryAttributes).values([
        { categoryId: row!.id, attributeId: color, isVariant: true, isFilter: true, isRequired: true, sort: 0 },
        ...(slug === "aksessuarlar" ? [] : [{ categoryId: row!.id, attributeId: size, isVariant: true, isFilter: true, isRequired: true, sort: 1 }]),
      ]);
    }
  }

  // Tovarlar: [kalit, nomi, kategoriya, razmerlar, narx, ranglar [rang, surat, chegirma narxi], tavsif, xususiyatlar]
  type Sample = [string, string, string, string[], number, [string, string, number?][], string, [string, string][]];
  const samples: Sample[] = [
    ["sumka", "Charm sumka", "aksessuarlar/Sumka", [], 329, [["Olcha", "sumka"]], "Qopqoqli kichik sumka. Tasmasi uzayadi, yelkaga ham, qiya ham taqiladi.", [["Kattaligi", "24 × 18 × 8 sm"], ["Yopilishi", "Magnitli"]]],
    ["jinsi", "Keng jinsi shim", "ayollar/Shim va jinsi", W, 299, [["Ko'k", "jinsi", 239], ["Och ko'k", "jinsi-y"], ["Grafit", "jinsi-b", 239]], "Beli baland, pochasi keng jinsi.", [["Fasl", "Butun yil"], ["Beli", "Baland"], ["Yuvish", "Mashinada, 40°"]]],
    ["chaqa", "Issiq kombinezon", "chaqaloqlar/Kombinezon", B, 159, [["Sutrang", "chaqa", 129]], "Old tomoni tugmali yumshoq kombinezon. Qalpoqcha va paypoqchasi birga.", [["To'plamda", "Kombinezon, qalpoq, paypoq"], ["Fasl", "Kuz, qish"]]],
    ["sviter", "To'qilgan sviter", "ayollar/Trikotaj", W, 249, [["Sutrang", "sviter"]], "Yirik to'qilgan, bo'sh bichimli sviter.", [["Fasl", "Kuz, qish"], ["Bichimi", "Bo'sh"], ["Yuvish", "Qo'lda, 30°"]]],
    ["bola", "Issiq kurtka", "ogil-bolalar/Ustki kiyim", K, 340, [["Ko'k", "bola", 279], ["Yashil", "bola-y"], ["To'q qizil", "bola-b"]], "Yengil va issiq kurtka. Kapyushoni bor, zanjirli qulfini bola o'zi taqa oladi.", [["Fasl", "Qish"], ["Kapyushoni", "Bor"], ["Yuvish", "Mashinada, 30°"]]],
    ["qiz", "Baxmal ko'ylak", "qizlar/Ko'ylak", K, 229, [["Qizil", "qiz"], ["Binafsha", "qiz-b", 189], ["Yashil", "qiz-y"]], "Oq yoqali baxmal ko'ylak. Orqasida tugmasi bor, beli burma.", [["Fasl", "Kuz, qish"], ["Yengi", "Uzun"], ["Yuvish", "Qo'lda, 30°"]]],
    ["kostyum", "Ikki qismli kostyum", "ayollar/Kostyum", W, 549, [["Jigarrang", "kostyum"]], "Pidjak va keng shim. Ikkalasini alohida ham kiysa bo'ladi.", [["To'plamda", "Pidjak, shim"], ["Bichimi", "To'g'ri"]]],
    ["koylak", "Atlas ko'ylak", "ayollar/Ko'ylak", W, 450, [["Firuza", "koylak"], ["Olxo'ri", "koylak-b", 389], ["Zaytun", "koylak-y"]], "Beli bog'ichli, tizzadan past atlas ko'ylak. Yengi uzun, yoqasi yopiq.", [["Fasl", "Butun yil"], ["Uzunligi", "Tizzadan past"], ["Astari", "Bor"]]],
    ["palto", "Jun palto", "ayollar/Ustki kiyim", W, 860, [["Tuyarang", "palto", 690]], "Ikki qator tugmali, to'g'ri bichimli palto. Ichidan qalin sviter ham sig'adi.", [["Fasl", "Qish, bahor"], ["Bichimi", "To'g'ri"], ["Yopilishi", "Ikki qator tugma"]]],
  ];
  const factIds = new Map<string, number>();
  const productIds = new Map<string, number>();
  const cutouts = new Set(["bola", "bola-b", "bola-y", "chaqa", "jinsi", "jinsi-b", "jinsi-y", "kostyum", "koylak", "koylak-b", "koylak-y", "palto", "qiz", "qiz-b", "qiz-y", "sviter"]);
  const saleUntil = new Date(Date.now() + 14 * 86_400_000);
  const arrivals: { variantId: number; cost: number }[] = [];
  let barcode = 2_000_000_000_017;

  for (const [i, [key, name, category, sizes, price, colors, description, facts]] of samples.entries()) {
    const [product] = await tx
      .insert(t.products)
      .values({
        name, description, slug: slugify(name), categoryId: categoryIds.get(category)!, status: "active",
        publishedAt: new Date(Date.now() - (samples.length - i) * 86_400_000),
      })
      .returning({ id: t.products.id });
    const productId = product!.id;
    productIds.set(key, productId);
    let sort = 0;
    for (const [colorIndex, [colorName, photo, sale]] of colors.entries()) {
      const colorId = valueIds.get(`${color}:${colorName}`)!;
      await tx.insert(t.productMedia).values([
        { productId, valueId: colorId, path: img(photo), sort: colorIndex * 10 },
        ...(cutouts.has(photo) ? [{ productId, valueId: colorId, kind: "cutout" as const, path: img(`${photo}-k`), sort: colorIndex * 10 + 1 }] : []),
      ]);
      for (const sizeName of sizes.length ? sizes : [null]) {
        const [variant] = await tx
          .insert(t.productVariants)
          .values({
            productId, price: price * 1000, barcode: String(barcode++), sort: sort++,
            ...(sale && { salePrice: sale * 1000, saleUntil }),
          })
          .returning({ id: t.productVariants.id });
        await tx.insert(t.variantValues).values([
          { variantId: variant!.id, attributeId: color, valueId: colorId },
          ...(sizeName ? [{ variantId: variant!.id, attributeId: size, valueId: valueIds.get(`${size}:${sizeName}`)! }] : []),
        ]);
        arrivals.push({ variantId: variant!.id, cost: Math.round((price * 0.55)) * 1000 });
      }
    }
    for (const [factName, value] of facts) {
      let factId = factIds.get(factName);
      if (!factId) {
        factId = await attribute({ slug: `x-${slugify(factName)}`, name: factName, type: "text" });
        factIds.set(factName, factId);
      }
      await tx.insert(t.productAttributes).values({ productId, attributeId: factId, valueText: value });
    }
  }

  // Kirim: ikkita do'kon, ba'zi razmerlar ataylab tugagan yoki kam
  for (const [s, storeId] of storeIds.slice(0, 2).entries()) {
    const lines = arrivals
      .map(({ variantId, cost }, i) => ({ variantId, unitCost: cost, qty: [5, 2, 7, 0][(i + Math.floor(i / 4)) % 4]! - s * 2 }))
      .filter((l) => l.qty > 0);
    await receiveStock(tx, { storeId, staffId: null, note: "Namuna kirim", lines });
  }

  await tx.insert(t.banners).values([
    { title: "Qishki palto va kurtkalar", subtitle: "Ayollar va bolalarga chegirma narxda", buttonText: "Chegirmalarni ko'rish", href: "/chegirmalar", images: ["koylak-k", "palto-k", "kostyum-k"].map(img), theme: "violet", sort: 1 },
    { title: "Maktab va sayrga issiq kiyim", subtitle: "3 yoshdan 10 yoshgacha, 104–140 razmer", buttonText: "Bolalarga tanlash", href: "/toplam/maktabga", images: ["bola-b-k", "qiz-k", "bola-k"].map(img), theme: "deep", sort: 2 },
    { title: "Ona va qizga bir xil rang", subtitle: "Atlas va baxmal ko'ylak", buttonText: "Ko'ylaklarni ko'rish", href: "/toplam/bayramga", images: ["koylak-y-k", "qiz-y-k"].map(img), theme: "green", sort: 3 },
  ]);
  const sets: [string, string, string, string, string[]][] = [
    ["maktabga", "Maktabga va bog'chaga", "Kurtka, ko'ylak va shimlar", "bola-y-k", ["bola", "qiz"]],
    ["ishga", "Ishga to'plam", "Kostyum, palto, sumka", "kostyum-k", ["kostyum", "palto", "sumka", "jinsi"]],
    ["bayramga", "Bayramga", "Ona va qizga ko'ylaklar", "qiz-b-k", ["koylak", "qiz", "sumka"]],
  ];
  for (const [sort, [slug, name, subtitle, image, keys]] of sets.entries()) {
    const [row] = await tx.insert(t.collections).values({ slug, name, subtitle, image: img(image), sort }).returning({ id: t.collections.id });
    await tx.insert(t.collectionProducts).values(keys.map((k, i) => ({ collectionId: row!.id, productId: productIds.get(k)!, sort: i })));
  }
});

if (build) console.log("Namuna ma'lumotlar yozildi");
else console.log(`Namuna ma'lumotlar yozildi. Boshqaruvga kirish (/boshqaruv):\n${passwords.join("\n")}`);
process.exit(0);
