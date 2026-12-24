import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { listOrders } from "@/server/admin-orders";
import { createAttribute, deleteBrand, deleteValue, getCategoryForAdmin, listAttributes, listBrands, moveValue, saveBrand, saveValue, setCategoryAttributes } from "@/server/attributes";
import { getAllCards, getProductDetails } from "@/server/catalog";
import { askRestock, listRestock } from "@/server/inquiries";
import { getLateMinutes, saveLateMinutes } from "@/server/lateness";
import { createCategory, listCategoriesForAdmin } from "@/server/marketing";
import { addVariants, changeCompanion, getProductSetup, saveDetails, setVariantActive } from "@/server/product-setup";
import { createProduct, setProductStatus } from "@/server/products";
import { getReceipt, listReceipts, listSuppliers, receiptTotals, saveSupplier } from "@/server/suppliers";
import { createTransfer, acceptTransfer } from "@/server/transfers";
import { fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

/** Rang, razmer va mato, ular bilan sozlangan yangi tur */
async function setup() {
  const [color] = await db.insert(t.attributes).values({ slug: "rang", name: "Rang", isVisual: true }).returning();
  const size = await createAttribute(f.owner, { name: "Razmer", type: "choice", unit: "" });
  const fabric = await createAttribute(f.owner, { name: "Mato", type: "choice", unit: "" });
  const care = await createAttribute(f.owner, { name: "Parvarishi", type: "text", unit: "" });
  for (const v of ["S", "M"]) await saveValue(f.owner, size, null, { value: v, swatch: null });
  for (const v of ["Qora", "Moviy"]) await saveValue(f.owner, color!.id, null, { value: v, swatch: null });
  await saveValue(f.owner, fabric, null, { value: "Paxta", swatch: null });
  await createCategory(f.owner, { name: "Poyabzal", parentId: null, likeId: null });
  const category = (await listCategoriesForAdmin()).find((r) => r.c.name === "Poyabzal")!.c;
  const id = (attribute: number, value: string) => listAttributes().then((all) => all.find((a) => a.id === attribute)!.values.find((v) => v.value === value)!.id);
  await setCategoryAttributes(f.owner, category.id, [
    { attributeId: color!.id, role: "variant", isFilter: true, isRequired: false }, { attributeId: size, role: "variant", isFilter: true, isRequired: false },
    { attributeId: fabric, role: "fact", isFilter: true, isRequired: true }, { attributeId: care, role: "fact", isFilter: true, isRequired: false },
  ]);
  return { color: color!.id, size, fabric, care, category, id };
}

describe("xususiyat va kategoriya", () => {
  it("qiymat takrorlanmaydi, tartibi suriladi, ishlatilgani o'chmaydi", async () => {
    const s = await setup();
    await expect(saveValue(f.sellerA, s.size, null, { value: "L", swatch: null })).rejects.toThrow("ruxsat");
    await expect(saveValue(f.owner, s.size, null, { value: "m", swatch: null })).rejects.toThrow("ro'yxatda bor");
    await moveValue(f.owner, await s.id(s.size, "M"), -1);
    const all = await listAttributes();
    expect(all.find((a) => a.id === s.size)!.values.map((v) => v.value)).toEqual(["M", "S"]);
    expect(all.find((a) => a.id === s.color)!.values.map((v) => v.swatch)).toEqual(["#1f1d24", null]);
    await createProduct(f.owner, { name: "Etik", description: "", categoryId: s.category.id, price: 300_000, valueIds: [await s.id(s.size, "S"), await s.id(s.color, "Qora")] });
    await expect(deleteValue(f.owner, await s.id(s.size, "S"))).rejects.toThrow("1 ta tovarda");
    await deleteValue(f.owner, await s.id(s.size, "M"));
  });
  it("tovari bor turda tanlanadigan xususiyat o'zgarmaydi, matnli xususiyat filtrga chiqmaydi", async () => {
    const s = await setup();
    const own = (await getCategoryForAdmin(s.category.id))!.attributes;
    expect(own.find((a) => a.attributeId === s.care)).toMatchObject({ isFilter: false, isVariant: false });
    await expect(setCategoryAttributes(f.owner, s.category.id, [{ attributeId: s.care, role: "variant", isFilter: false, isRequired: false }])).rejects.toThrow("tanlay olmaydi");
    await createProduct(f.owner, { name: "Etik", description: "", categoryId: s.category.id, price: 300_000, valueIds: [await s.id(s.size, "S"), await s.id(s.color, "Qora")] });
    const keep = [s.color, s.size].map((attributeId) => ({ attributeId, role: "variant" as const, isFilter: false, isRequired: false }));
    await setCategoryAttributes(f.owner, s.category.id, keep);
    await expect(setCategoryAttributes(f.owner, s.category.id, keep.slice(1))).rejects.toThrow("1 ta tovar bor");
  });
  it("tovari bor brend o'chmaydi", async () => {
    await saveBrand(f.owner, null, "Allmira");
    const [brand] = await listBrands();
    await expect(saveBrand(f.owner, null, "Allmira")).rejects.toThrow("bor");
    await db.update(t.products).set({ brandId: brand!.id });
    await expect(deleteBrand(f.owner, brand!.id)).rejects.toThrow("1 ta tovar");
    await db.update(t.products).set({ brandId: null });
    await deleteBrand(f.owner, brand!.id);
    expect(await listBrands()).toEqual([]);
  });
});

describe("tovar tuzilishi", () => {
  it("faqat yo'q juftliklar ochiladi, majburiy xususiyatsiz saytga chiqmaydi", async () => {
    const s = await setup();
    const [S, M, black, blue, cotton] = [await s.id(s.size, "S"), await s.id(s.size, "M"), await s.id(s.color, "Qora"), await s.id(s.color, "Moviy"), await s.id(s.fabric, "Paxta")];
    const id = await createProduct(f.owner, { name: "Etik", description: "", categoryId: s.category.id, price: 300_000, valueIds: [S, black] });
    expect(await addVariants(f.owner, id, { valueIds: [S, M, black, blue], price: 320_000 })).toBe(3);
    await expect(addVariants(f.owner, id, { valueIds: [S, black], price: 1000 })).rejects.toThrow("bor");
    const variants = await db.select().from(t.productVariants).where(eq(t.productVariants.productId, id));
    expect(variants.map((v) => v.price).sort()).toEqual([300_000, 320_000, 320_000, 320_000]);
    // Yangi variant narxi tarixda egasi nomi bilan
    const history = await db.select().from(t.priceHistory).where(and(eq(t.priceHistory.variantId, variants.at(-1)!.id), eq(t.priceHistory.staffId, f.owner.id)));
    expect(history).toHaveLength(1);

    await db.insert(t.productMedia).values({ productId: id, path: "/namuna/palto.webp" });
    await expect(setProductStatus(f.owner, id, "active")).rejects.toThrow("mato");
    const fact = (attributeId: number, valueIds: number[], text = "") => ({ attributeId, valueIds, text });
    await saveDetails(f.owner, id, { categoryId: s.category.id, brandId: null, facts: [fact(s.fabric, [cotton]), fact(s.care, [], "Quruq mato bilan arting")] });
    await setProductStatus(f.owner, id, "active");
    await expect(saveDetails(f.owner, id, { categoryId: s.category.id, brandId: null, facts: [] })).rejects.toThrow("yozilishi shart");
    await expect(saveDetails(f.owner, id, { categoryId: f.categoryId, brandId: null, facts: [fact(s.fabric, [cotton])] })).rejects.toThrow("ko'chirib bo'lmaydi");
    const [product] = await db.select().from(t.products).where(eq(t.products.id, id));
    expect((await getProductDetails(product!.slug))!.facts).toMatchObject([{ name: "Mato", value: "Paxta" }, { name: "Parvarishi", value: "Quruq mato bilan arting" }]);

    const card = (await getAllCards()).find((c) => c.productId === id && c.color?.name === "Moviy")!;
    for (const v of card.variants) await setVariantActive(f.owner, id, v.id, false);
    expect((await getAllCards()).filter((c) => c.productId === id).map((c) => c.color?.name)).toEqual(["Qora"]);
  });
  it("oxirgi variant yashirilmaydi, tovar o'ziga taklif bo'lmaydi", async () => {
    await setVariantActive(f.owner, f.productId, f.v1, false);
    await expect(setVariantActive(f.owner, f.productId, f.v2, false)).rejects.toThrow("qolsin");
    await expect(changeCompanion(f.owner, f.productId, f.productId, true)).rejects.toThrow("Boshqa");
    const other = await createProduct(f.owner, { name: "Sumka", description: "", categoryId: f.categoryId, price: 100_000, valueIds: [] });
    for (let i = 0; i < 2; i++) await changeCompanion(f.owner, f.productId, other, true);
    expect((await getProductSetup(f.productId, f.categoryId)).companions.map((c) => c.id)).toEqual([other]);
    await changeCompanion(f.owner, f.productId, other, false);
    expect((await getProductSetup(f.productId, f.categoryId)).companions).toEqual([]);
  });
});

describe("kirim, yetkazib beruvchi, kutayotganlar", () => {
  it("boshqa do'konga ko'chgan qismi ham kirimdan qolgan hisoblanadi", async () => {
    await saveSupplier(f.owner, null, { name: "Sex", phone: "90 123 45 67", note: "" });
    await expect(saveSupplier(f.owner, null, { name: "Sex", phone: "", note: "" })).rejects.toThrow("bor");
    await expect(saveSupplier(f.owner, null, { name: "Bozor", phone: "12", note: "" })).rejects.toThrow("Telefon");
    const id = await receive(f.storeA, f.v1, 10, 50_000);
    const [supplier] = await db.select().from(t.suppliers);
    await db.update(t.receipts).set({ supplierId: supplier!.id }).where(eq(t.receipts.id, id));
    const transfer = await createTransfer(f.owner, { fromStoreId: f.storeA, toStoreId: f.storeB, lines: [{ variantId: f.v1, qty: 4 }], note: "" });
    expect((await listReceipts())[0]).toMatchObject({ qty: 10, cost: 500_000, left: 6, supplier: "Sex" });
    await acceptTransfer(f.owner, transfer, [{ variantId: f.v1, qty: 4 }]);
    expect((await getReceipt(id))!.lines[0]).toMatchObject({ qty: 10, left: 10, unitCost: 50_000 });
    expect(await receiptTotals()).toMatchObject({ monthQty: 10, monthCost: 500_000, leftQty: 10, leftCost: 500_000, oldest: { name: "Ko'ylak" } });
    expect((await listSuppliers())[0]).toMatchObject({ receipts: 1, cost: 500_000, gives: "Ko'ylak", s: { phone: "+998901234567" } });
  });
  it("kechikish chegarasi sozlamadan olinadi", async () => {
    await receive(f.storeA, f.v1, 5, 50_000);
    const { id } = await order(f);
    await db.update(t.orders).set({ statusAt: new Date(Date.now() - 30 * 60_000) }).where(eq(t.orders.id, id));
    expect(await getLateMinutes()).toBe(60);
    expect((await listOrders(f.owner, {}))[0]!.late).toBe(false);
    await expect(saveLateMinutes(f.owner, 2)).rejects.toThrow("daqiqa");
    await saveLateMinutes(f.owner, 20);
    expect((await listOrders(f.owner, {}))[0]!.late).toBe(true);
  });
  it("kutayotganlar variant bo'yicha yig'iladi, ko'p so'ralgani oldinda", async () => {
    for (const [variantId, phone] of [[f.v1, "901111111"], [f.v2, "902222222"], [f.v2, "903333333"]] as const) await askRestock({ variantId, phone });
    expect((await listRestock()).map((r) => [r.variantId, r.people.length])).toEqual([[f.v2, 2], [f.v1, 1]]);
  });
});
