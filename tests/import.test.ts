import { eq } from "drizzle-orm";
import writeXlsxFile from "write-excel-file/universal-single-thread";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { barcodeBars, eanCheckDigit, ownBarcode } from "@/lib/barcode";
import type { ImportRow } from "@/lib/import";
import { checkImport, importProducts, readProductFile, sampleFile } from "@/server/import";
import { assignBarcodes, listLabels } from "@/server/labels";
import { expectStockConsistent, fixture, stockOf, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => {
  f = await fixture();
  // Ayollar / Ko'ylak va Qizlar / Ko'ylak: rang va razmer bilan. Sumka: faqat rang
  const [women, girls, bags] = await db.insert(t.categories).values([{ slug: "a", name: "Ayollar" }, { slug: "q", name: "Qizlar" }, { slug: "s", name: "Sumka" }]).returning();
  const leaves = await db.insert(t.categories).values([
    { slug: "a-k", name: "Ko'ylak", parentId: women!.id }, { slug: "a-p", name: "Palto", parentId: women!.id }, { slug: "q-k", name: "Ko'ylak", parentId: girls!.id },
  ]).returning();
  const [color, size] = await db.insert(t.attributes).values([{ slug: "rang", name: "Rang", isVisual: true }, { slug: "razmer", name: "Razmer" }]).returning();
  await db.insert(t.attributeValues).values([{ attributeId: color!.id, value: "Ko'k" }, { attributeId: size!.id, value: "S" }, { attributeId: size!.id, value: "M" }]);
  await db.insert(t.categoryAttributes).values([
    ...leaves.flatMap((c) => [{ categoryId: c.id, attributeId: color!.id, isVariant: true, sort: 0 }, { categoryId: c.id, attributeId: size!.id, isVariant: true, sort: 1 }]),
    { categoryId: bags!.id, attributeId: color!.id, isVariant: true, sort: 0 },
  ]);
});

const row = (line: number, over: Partial<ImportRow> = {}): ImportRow =>
  ({ line, name: "Jun palto", category: "Palto", color: "Ko'k", size: "S", barcode: "", price: "690 000", qty: "", cost: "", description: "", ...over });
const fileOf = async (data: (string | number | null)[][]) => new File([await writeXlsxFile(data).toArrayBuffer()], "t.xlsx");

describe("Excel fayli", () => {
  it("ustun nomlari turlicha yozilsa ham taniydi, raqamli kod buzilmaydi", async () => {
    const rows = await readProductFile(await fileOf([
      ["Narxi, so'm", "NOMI", "Kategoriya", "Razmer", "shtrix kod", "Rangi"],
      [690000, "Jun palto", "Palto", "S", 4780001000017, "Ko‘k"],
      [null, null, null, null, null, null],
      ["120 000 so'm", "Sumka", "Sumka", null, null, "Ko'k"],
    ]));
    expect(rows).toMatchObject([{ line: 2, barcode: "4780001000017", price: "690000", color: "Ko‘k" }, { line: 4, name: "Sumka", size: "" }]);
    expect(await checkImport(f.owner, rows, false)).toMatchObject({ products: 2, variants: 2, problems: [] });
  });

  it("Excel bo'lmagan fayl, yetishmagan ustun va bo'sh fayl tushunarli xato beradi", async () => {
    await expect(readProductFile(new File(["salom"], "t.xlsx"))).rejects.toThrow("Fayl ochilmadi");
    await expect(readProductFile(await fileOf([["Nomi", "Rang"], ["Palto", "Ko'k"]]))).rejects.toThrow("Kategoriya, Narxi");
    await expect(readProductFile(new File([await sampleFile()], "n.xlsx"))).rejects.toThrow("tovar yo'q");
  });
});

describe("tekshirish", () => {
  const messages = async (rows: ImportRow[]) => (await checkImport(f.owner, rows, false)).problems.map((p) => `${p.line} ${p.field}: ${p.message}`);

  it("har xatoni o'z ustunida ko'rsatadi", async () => {
    await db.update(t.productVariants).set({ barcode: "BAND" }).where(eq(t.productVariants.id, f.v1));
    expect(await messages([
      row(2, { name: "A1", price: "ikki yuz" }), row(3, { name: "A2", category: "Shapkalar" }), row(4, { name: "A3", category: "Ko'ylak" }),
      row(5, { name: "A4", barcode: "BAND" }), row(6, { name: "A5", barcode: "X1" }), row(7, { name: "A6", barcode: "X1" }),
      row(8, { name: "A7", barcode: "4,78E+12" }), row(9, { name: "A8", category: "Sumka" }), row(10, { name: "A9", qty: "5" }), row(11, { name: "A10", size: "" }),
    ])).toEqual([
      "2 price: Narx butun son emas", "3 category: Bunday kategoriya yo'q", expect.stringContaining("4 category: Qaysi bo'limda?"),
      "5 barcode: Bu kod boshqa tovarda bor", "7 barcode: Kod 6-qatorda ham bor", "8 barcode: Excel kodni qisqartirib yuborgan, to'liq yozing",
      "9 size: Bu kategoriyada razmer yo'q, bo'sh qoldiring", "10 cost: Soni yozilgan, olingan narxi ham kerak", "11 size: Razmer yozilmagan",
    ]);
    expect(await messages([row(2, { category: "ayollar > ko‘ylak" })])).toEqual([]);
    expect(await messages([row(2), row(3)])).toEqual(["3 size: 2-qatorning aynan o'zi"]);
  });

  it("bitta razmeri xato tovar butunlay kutadi", async () => {
    const check = await checkImport(f.owner, [row(2), row(3, { size: "M", price: "" }), row(4, { name: "Boshqa", size: "M" }), row(5, { name: "Uchinchi" }), row(6, { name: "Uchinchi", category: "?" })], false);
    expect(check).toMatchObject({ products: 1, variants: 1, waiting: 2 });
  });
});

describe("qo'shish", () => {
  it("tovar qoralama bo'lib ochiladi, qoldiq kirim bo'lib yoziladi, qayta yuklash takror ochmaydi", async () => {
    const rows = [row(2, { qty: "3", cost: "400000", barcode: "P-S" }), row(3, { size: "M", price: "700000" }), row(4, { name: "Sumka A", category: "Sumka", size: "" })];
    await expect(importProducts(f.owner, { rows, acceptNew: false, storeId: null })).rejects.toThrow("qaysi do'konda");
    const both = await Promise.allSettled([1, 2].map(() => importProducts(f.owner, { rows, acceptNew: false, storeId: f.storeB })));
    expect(both.filter((r) => r.status === "fulfilled").map((r) => r.value)).toEqual([2]);
    const [coat] = await db.select().from(t.products).where(eq(t.products.name, "Jun palto"));
    expect(coat).toMatchObject({ status: "draft" });
    const labels = await listLabels([coat!.id]);
    expect(labels.map((l) => [l.label, l.price, l.barcode])).toEqual([["Ko'k, S", 690_000, "P-S"], ["Ko'k, M", 700_000, null]]);
    expect(await stockOf(f.storeB, labels[0]!.id)).toEqual([3, 0]);
    await expectStockConsistent();
    const history = await db.select().from(t.priceHistory).where(eq(t.priceHistory.variantId, labels[0]!.id));
    expect(history).toMatchObject([{ newPrice: 690_000, staffId: f.owner.id }]);
    expect(await checkImport(f.owner, rows, false)).toMatchObject({ products: 0, problems: [], duplicates: [{ line: 2 }, { line: 3 }, { line: 4 }] });
  });

  it("yangi rang faqat ruxsat bilan va bir marta qo'shiladi", async () => {
    const rows = [row(2, { color: "Qora" }), row(3, { color: "qora ", size: "XL" })];
    expect(await checkImport(f.owner, rows, false)).toMatchObject({ products: 0, newValues: [{ name: "Rang", values: ["Qora"] }, { name: "Razmer", values: ["XL"] }] });
    await expect(importProducts(f.owner, { rows, acceptNew: false, storeId: null })).rejects.toThrow("tayyor tovar yo'q");
    expect(await importProducts(f.owner, { rows, acceptNew: true, storeId: null })).toBe(1);
    expect((await db.select().from(t.attributeValues)).map((v) => [v.value, v.swatch]).slice(3)).toEqual([["Qora", "#1f1d24"], ["XL", null]]);
  });

  it("faqat egasi yuklay oladi", async () => {
    await expect(checkImport(f.sellerA, [row(2)], false)).rejects.toThrow("ruxsat");
    await expect(importProducts(f.sellerA, { rows: [row(2)], acceptNew: false, storeId: null })).rejects.toThrow("ruxsat");
    await expect(assignBarcodes(f.sellerA, [f.productId])).rejects.toThrow("ruxsat");
  });
});

describe("shtrix-kod", () => {
  it("kodi yo'q variantga o'z kodimizni beradi, boriga tegmaydi", async () => {
    await db.update(t.productVariants).set({ barcode: "ESKI" }).where(eq(t.productVariants.id, f.v1));
    expect(await assignBarcodes(f.owner, [f.productId])).toBe(1);
    expect((await listLabels([f.productId])).map((l) => l.barcode)).toEqual(["ESKI", ownBarcode(f.v2)]);
    expect(await assignBarcodes(f.owner, [f.productId])).toBe(0);
  });

  it("tekshiruv raqami va chiziqlar soni to'g'ri", () => {
    expect(eanCheckDigit("400638133393")).toBe(1);
    expect(barcodeBars("4006381333931")).toHaveLength(95);
    expect(barcodeBars("AL-1040")).toHaveLength(11 * 9 + 13);
    expect(barcodeBars("x".repeat(21))).toBeNull();
  });
});

it("mato, fasl va santimetrdagi o'lchamni ham oladi, xatosini aytadi", async () => {
  const [palto] = await db.update(t.categories).set({ measures: ["uzunlik"] }).where(eq(t.categories.slug, "a-p")).returning();
  const [season, made] = await db.insert(t.attributes).values([{ slug: "fasl", name: "Fasl" }, { slug: "tarkibi", name: "Tarkibi", type: "text" }]).returning();
  const [winter] = await db.insert(t.attributeValues).values([{ attributeId: season!.id, value: "Qish" }]).returning();
  await db.insert(t.categoryAttributes).values([{ categoryId: palto!.id, attributeId: season!.id, sort: 5 }, { categoryId: palto!.id, attributeId: made!.id, sort: 6 }]);
  const head = ["Nomi", "Kategoriya", "Rang", "Razmer", "Narxi", "Fasl", "Tarkibi", "Uzunligi (sm)", "Izoh"];
  const rows = await readProductFile(await fileOf([head, ["Jun palto", "Palto", "Ko'k", "S", 690000, "qish, Kuz", "70% jun", "108,5", "x"], ["Jun palto", "Palto", "Ko'k", "M", 690000, "", "", "uzun", ""]]));
  expect(rows[0]!.extra).toEqual({ Fasl: "qish, Kuz", Tarkibi: "70% jun", "Uzunligi (sm)": "108,5" });
  const check = await checkImport(f.owner, rows, false);
  expect(check.problems.map((p) => p.field)).toEqual(["Fasl", "Uzunligi (sm)"]);
  expect(check.newValues).toEqual([{ name: "Fasl", values: ["Kuz"] }]);
  rows[1]!.extra = { "Uzunligi (sm)": "110" };
  await importProducts(f.owner, { rows, acceptNew: true, storeId: null });
  const [product] = await db.select().from(t.products).where(eq(t.products.name, "Jun palto")).orderBy(t.products.id);
  const sizes = await db.select().from(t.attributeValues), idOf = (value: string) => String(sizes.find((x) => x.value === value)!.id);
  expect(product!.measures).toEqual({ [idOf("S")]: { uzunlik: 108.5 }, [idOf("M")]: { uzunlik: 110 } });
  const facts = await db.select().from(t.productAttributes).where(eq(t.productAttributes.productId, product!.id));
  expect(facts.map((x) => x.valueId ?? x.valueText).sort()).toEqual([winter!.id, Number(idOf("Kuz")), "70% jun"].sort());
});
