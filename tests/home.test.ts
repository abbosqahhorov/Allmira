import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { addDays, tashkentDay } from "@/lib/format";
import { fitsRule, isRowSource, ofTheDay, rowCards } from "@/lib/home";
import { cleanSections, sectionState } from "@/lib/page-texts";
import { getAllCards, getCollectionCards, getCollections } from "@/server/catalog";
import { getRawBanners } from "@/server/content";
import { moveCollection, saveBanner, saveCollection } from "@/server/marketing";
import { getHomeSections, saveHomeSections } from "@/server/site";
import { fixture, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });
const today = tashkentDay();
const none = { values: [], categories: [], maxPrice: null, sale: false, fresh: false };
const set = { name: "To'yga", subtitle: "", isActive: true, from: "", until: "", rule: none };
const banner = { title: "Yangi yil", subtitle: "", buttonText: "Ko'rish", href: "/chegirmalar", theme: "violet", sort: 1, from: "", until: "", place: "hamma" } as const;

describe("bosh sahifa qismlari", () => {
  const row = { id: "q-1a", kind: "qator", show: true, title: "Yangilar", subtitle: "", place: "hamma", from: "", until: "", source: "yangi", href: "" } as const;
  it("xodim qo'shgan qator, joyi va kunlari saqlanadi", async () => {
    await expect(saveHomeSections(f.sellerA, [row])).rejects.toThrow("ruxsat");
    await saveHomeSections(f.owner, [{ ...row, place: "ilova", from: today }, ...cleanSections([])]);
    expect((await getHomeSections())[0]).toMatchObject({ id: "q-1a", kind: "qator", place: "ilova", source: "yangi" });
    // Dasturning o'z qismlari yo'qolmaydi
    expect((await getHomeSections()).some((s) => s.kind === "stores")).toBe(true);
  });
  it("noto'g'ri qismni qaytaradi", async () => {
    for (const [bad, why] of [[{ title: "" }, "sarlavhasini"], [{ source: "" }, "tovarlar"], [{ source: "narx:abc" }, "tovarlar"], [{ from: "2026-02-02", until: "2026-02-01" }, "oldin"], [{ href: "//yomon.uz" }, "Havola"]] as const) {
      await expect(saveHomeSections(f.owner, [{ ...row, ...bad }])).rejects.toThrow(why);
    }
  });
  it("kuni kelganda chiqadi, o'tganda yo'qoladi", () => {
    const at = (from: string, until: string) => sectionState({ from, until }, "2026-12-25");
    expect([at("", ""), at("2026-12-25", "2026-12-25"), at("2026-12-26", ""), at("", "2026-12-24")]).toEqual(["hozir", "hozir", "keyin", "tugagan"]);
  });
  it("qator tovarlari", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const cards = await getAllCards(), inside = () => new Set([f.categoryId]);
    expect(rowCards("yangi", cards, inside)).toHaveLength(1);
    // Hali sotilmagan tovar "ko'p sotilgan" bo'lib chiqmaydi
    expect(rowCards("kop", cards, inside)).toHaveLength(0);
    expect(rowCards("narx:119000", cards, inside)).toHaveLength(0);
    expect(rowCards("narx:120000", cards, inside)).toHaveLength(1);
    expect(rowCards(`bolim:${f.categoryId}`, cards, inside)).toHaveLength(1);
    expect(rowCards(`tovarlar:999,${f.productId}`, cards, inside)).toHaveLength(1);
    expect(["tovarlar", "tovarlar:1,2", "toplam:", "boshqa"].map(isRowSource)).toEqual([false, true, false, false]);
  });
  it("kun tovari har kuni almashadi va aylanib qaytadi", () => {
    const days = Array.from({ length: 6 }, (_, i) => ofTheDay(["a", "b", "c"], addDays("2026-12-30", i)));
    expect(new Set(days.slice(0, 3)).size).toBe(3);
    expect(days.slice(3)).toEqual(days.slice(0, 3));
    expect(ofTheDay([], today)).toBeUndefined();
  });
});

describe("bannerlar", () => {
  it("boshlanish va tugash kuni ishlaydi", async () => {
    await saveBanner(f.owner, null, { ...banner, from: addDays(today, 1) }, ["/a.webp"]);
    await saveBanner(f.owner, null, { ...banner, until: addDays(today, -1) }, ["/a.webp"]);
    await saveBanner(f.owner, null, { ...banner, title: "Bugun", from: today, until: today, place: "ilova" }, ["/a.webp"]);
    await expect(saveBanner(f.owner, null, { ...banner, from: today, until: addDays(today, -1) }, ["/a.webp"])).rejects.toThrow("oldin");
    expect(await getRawBanners()).toMatchObject([{ title: "Bugun", place: "ilova" }]);
  });
});

describe("to'plam sharti", () => {
  it("bir xususiyat ichida yoki, xususiyatlar orasida va", () => {
    const attributeOf = new Map([[1, 10], [2, 10], [3, 20]]);
    const p = { values: [{ attributeId: 10, valueId: 2 }, { attributeId: 20, valueId: 3 }], categories: [5, 1], price: 100, onSale: false, publishedAt: 0 };
    const fits = (rule: object) => fitsRule({ ...none, ...rule }, p, attributeOf, Date.now());
    expect(fits({ values: [1, 2] })).toBe(true);
    expect(fits({ values: [1, 3] })).toBe(false);
    expect(fits({ categories: [1] })).toBe(true);
    expect(fits({ categories: [7] })).toBe(false);
    expect(fits({ maxPrice: 99 })).toBe(false);
    expect([fits({ sale: true }), fits({ fresh: true }), fits({})]).toEqual([false, false, false]);
  });
  it("mos tovar o'zi qo'shiladi, muddati tugagan to'plam yo'qoladi", async () => {
    const id = await saveCollection(f.owner, null, { ...set, rule: { ...none, categories: [f.categoryId], maxPrice: 120_000 } }, null);
    expect(await getCollectionCards(id)).toHaveLength(1);
    await db.update(t.productVariants).set({ price: 130_000 });
    await saveCollection(f.owner, id, { ...set, until: addDays(today, -1) }, null);
    expect(await getCollections()).toHaveLength(0);
    expect((await db.select().from(t.collections).where(eq(t.collections.id, id)))[0]!.rule).toBeNull();
  });
  it("tartibi strelka bilan o'zgaradi", async () => {
    const a = await saveCollection(f.owner, null, { ...set, name: "Bir" }, null);
    const b = await saveCollection(f.owner, null, { ...set, name: "Ikki" }, null);
    await moveCollection(f.owner, b, -1);
    await moveCollection(f.owner, b, -1);
    expect((await getCollections()).map((c) => c.id)).toEqual([b, a]);
    await expect(moveCollection(f.sellerA, b, 1)).rejects.toThrow("ruxsat");
  });
});
