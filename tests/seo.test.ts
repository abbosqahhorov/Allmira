import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { db } from "@/db";
import * as t from "@/db/schema";
import { clip, isFactoryCode, openingHours, productNode, storeNode } from "@/lib/seo";
import { getAllCards, getProductDetails } from "@/server/catalog";
import { saveCategory } from "@/server/marketing";
import { findGaps, getSearchCodes, llmsText, saveSearchCodes } from "@/server/seo";
import { fixture, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); vi.stubEnv("SITE_URL", "https://allmira.example"); });
afterEach(() => vi.unstubAllEnvs());

type Any = Record<string, any>;
const node = async (reviews: Parameters<typeof productNode>[2] = [], days = 14, refunds = true) => {
  const p = (await getProductDetails("koylak"))!;
  return productNode({ ...p, code: "AL-1001", category: "Ko'ylak" }, await getAllCards(), reviews, days, refunds) as Any;
};

describe("qidiruvda topilish", () => {
  it("sinov sayti yopiq, haqiqiysi ochiq", async () => {
    vi.stubEnv("NAMUNA", "1");
    expect(await sitemap()).toEqual([]);
    expect(robots()).toMatchObject({ rules: [{ disallow: "/" }, { userAgent: "*" }] });
    expect(robots().sitemap).toBeUndefined();
    vi.stubEnv("NAMUNA", "");
    const urls = (await sitemap()).map((x) => x.url);
    expect(urls).toContain("https://allmira.example/tovar/koylak");
    expect(urls).toContain("https://allmira.example/katalog/k");
    expect(robots().sitemap).toBe("https://allmira.example/sitemap.xml");
  });

  it("har razmer o'z narxi va qoldig'i bilan, chegirma tugash kuni bilan chiqadi", async () => {
    await receive(f.storeA, f.v1, 2, 50_000);
    await db.update(t.productVariants).set({ salePrice: 90_000, saleUntil: new Date(Date.now() + 86_400_000 * 3), barcode: "4006381333931" }).where(eq(t.productVariants.id, f.v1));
    const [a, b] = (await node()).hasVariant as Any[];
    expect(a).toMatchObject({ gtin: "4006381333931", offers: { price: 90_000, priceCurrency: "UZS", availability: "https://schema.org/InStock", hasMerchantReturnPolicy: { merchantReturnDays: 14, refundType: "https://schema.org/FullRefund" } } });
    expect(a!.offers.priceValidUntil).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(b).toMatchObject({ offers: { price: 120_000, availability: "https://schema.org/OutOfStock" } });
    expect((await node([], 14, false)).hasVariant[0].offers.hasMerchantReturnPolicy.refundType).toContain("ExchangeRefund");
    expect((await node([], 0)).hasVariant[0].offers.hasMerchantReturnPolicy).toBeUndefined();
  });

  it("namuna sharh bahoga qo'shilmaydi", async () => {
    const review = { rating: 5, text: "Zo'r", customerName: "Malika", createdAt: new Date(), isSample: true };
    expect((await node([review])).aggregateRating).toBeUndefined();
    expect((await node([review, { ...review, rating: 4, isSample: false }])).aggregateRating).toMatchObject({ ratingValue: 4, reviewCount: 1 });
  });

  it("to'ldirilmagan manzil va tushunarsiz ish vaqti chiqmaydi", () => {
    const store = { id: 1, name: "1-do'kon", address: "Manzil kiritilmagan", landmark: "", phone: "", hours: "Har kuni 9:00–21:00", mapUrl: "" };
    expect(storeNode(store, "Allmira")).toBeNull();
    expect(storeNode({ ...store, address: "Navoiy 1" }, "Allmira")).toMatchObject({ openingHoursSpecification: { opens: "09:00", closes: "21:00" } });
    expect(openingHours("Dushanbadan tashqari 9:00–21:00")).toBeUndefined();
    expect([isFactoryCode("4006381333931"), isFactoryCode("4006381333932"), isFactoryCode("2000000000015")]).toEqual([true, false, false]);
    expect(clip("bir ikki uch to'rt", 12)).toBe("bir ikki…");
  });

  it("kod butun qatordan ajratiladi, noto'g'risi olinmaydi", async () => {
    await saveSearchCodes(f.owner, { google: '<meta name="google-site-verification" content="abcDEF_123-456" />', yandex: "", bing: "" });
    expect((await getSearchCodes()).google).toBe("abcDEF_123-456");
    await expect(saveSearchCodes(f.owner, { google: '"><script>', yandex: "", bing: "" })).rejects.toThrow("noto'g'ri");
    await expect(saveSearchCodes(f.sellerA, { google: "", yandex: "", bing: "" })).rejects.toThrow();
  });

  it("yetishmayotganlar ro'yxati va llms.txt bazadan olinadi", async () => {
    const titles = async () => (await findGaps()).map((g) => g.title);
    expect(await titles()).toEqual(expect.arrayContaining(["Tavsifi yo'q yoki juda qisqa tovarlar", "Surati uchtadan kam tovarlar", "Matni yo'q bo'limlar"]));
    await saveCategory(f.owner, f.categoryId, { name: "Ko'ylak", returnPolicy: "exchange_and_refund", returnDays: 14, description: "Paxtali ko'ylaklar", isActive: true });
    await db.update(t.products).set({ description: "x".repeat(80) });
    expect(await titles()).not.toContain("Matni yo'q bo'limlar");
    expect(await titles()).not.toContain("Tavsifi yo'q yoki juda qisqa tovarlar");
    const text = await llmsText();
    expect(text).toContain("Shahar: 25 000 so'm");
    expect(text).toContain("https://allmira.example/katalog/k");
  });
});
