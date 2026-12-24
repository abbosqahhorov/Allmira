import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { activeCount, applyFilters, buildFacets, parseFilters, type SearchParams } from "@/lib/filters";
import { getAllCards } from "@/server/catalog";
import { fixture, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });
const find = async (params: SearchParams) => applyFilters(await getAllCards(), parseFilters(params, []));
const facets = async (params: SearchParams = {}) =>
  buildFacets(await getAllCards(), parseFilters(params, []), [{ id: f.storeA, name: "A" }, { id: f.storeB, name: "B" }]);

/** Bir rangsiz, bir o'lchamli yana bitta tovar */
async function another(values: Partial<typeof t.products.$inferInsert> = {}, price = 300_000, salePrice: number | null = null) {
  const [p] = await db.insert(t.products).values({ slug: "sumka", name: "Sumka", categoryId: f.categoryId, status: "active", ...values }).returning();
  await db.insert(t.productVariants).values({ productId: p!.id, price, salePrice });
  return p!;
}

describe("katalog filtrlari", () => {
  it("manzildagi noto'g'ri qiymat e'tiborsiz qoladi", () => {
    const bad = parseFilters({ narx_dan: "arzon", narx_gacha: "-5", foiz: "77", dokon: ["x", "2"], saralash: "toString", bor: "ha" }, []);
    expect(bad).toMatchObject({ priceFrom: null, priceTo: null, discount: null, stores: [2], sort: "yangi", inStock: false });
    expect(parseFilters({ narx_dan: "300 000", narx_gacha: "100000" }, [])).toMatchObject({ priceFrom: 100_000, priceTo: 300_000 });
    expect(activeCount(parseFilters({ narx_dan: "1", narx_gacha: "5", foiz: "30", bor: "1", brend: ["1", "2"] }, []))).toBe(5);
  });

  it("narx oralig'i, brend, chegirma va yangi kelganlar", async () => {
    const [brand] = await db.insert(t.brands).values({ name: "Lola" }).returning();
    await another({ brandId: brand!.id, publishedAt: new Date() }, 300_000, 180_000);
    const names = async (p: SearchParams) => [...new Set((await find(p)).map((c) => c.name))];
    expect(await names({ narx_dan: "170000", narx_gacha: "180000" })).toEqual(["Sumka"]);
    expect(await names({ brend: String(brand!.id) })).toEqual(["Sumka"]);
    expect(await names({ foiz: "30" })).toEqual(["Sumka"]);
    expect(await names({ foiz: "50" })).toEqual([]);
    expect(await names({ yangilar: "1" })).toEqual(["Sumka"]);
    const found = await facets();
    expect(found.brands).toEqual([{ value: String(brand!.id), name: "Lola", count: 1 }]);
    expect(found.discounts.map((d) => d.count)).toEqual([1, 1, 0]);
    expect(found.switches).toMatchObject({ sale: true, fresh: true });
  });

  it("razmer va do'kon bitta o'lchamda uchrashishi kerak", async () => {
    await receive(f.storeA, f.v1, 1, 50_000);
    await receive(f.storeB, f.v2, 1, 50_000);
    const [attribute] = await db.insert(t.attributes).values({ slug: "razmer", name: "Razmer" }).returning();
    const [value] = await db.insert(t.attributeValues).values({ attributeId: attribute!.id, value: "38" }).returning();
    await db.insert(t.variantValues).values({ variantId: f.v1, attributeId: attribute!.id, valueId: value!.id });
    const size = String(value!.id);
    const own = async (p: SearchParams) => (await find(p)).length;
    expect(await own({ dokon: String(f.storeA), razmer: size })).toBe(1);
    expect(await own({ dokon: String(f.storeB), razmer: size })).toBe(0);
    expect((await facets({ razmer: size })).stores.map((s) => s.count)).toEqual([1, 0]);
    await another();
    expect((await find({ bor: "1" })).some((c) => c.name === "Sumka")).toBe(false);
    expect((await find({})).at(-1)?.name).toBe("Sumka");
  });

  it("bo'lim filtri eng yuqori bo'limni oladi", async () => {
    const [child] = await db.insert(t.categories).values({ slug: "ichki", name: "Ichki", parentId: f.categoryId }).returning();
    const [other] = await db.insert(t.categories).values({ slug: "bola", name: "Bolalar" }).returning();
    await another({ categoryId: child!.id });
    await another({ slug: "b2", name: "Shapka", categoryId: other!.id });
    expect((await facets()).departments.map((d) => d.value).sort()).toEqual([String(f.categoryId), String(other!.id)].sort());
    expect((await find({ bolim: String(f.categoryId) })).some((c) => c.name === "Sumka")).toBe(true);
    expect((await find({ bolim: String(other!.id) })).map((c) => c.name)).toEqual(["Shapka"]);
  });
});
