import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { closeSite, getClosing, openSite } from "@/server/closed";
import { faqTopic, listingFaq, productFaq } from "@/server/faq";
import { getAllCards, getProductDetails, getStores } from "@/server/catalog";
import { getT } from "@/server/i18n";
import { assignCourier, changeStatus } from "@/server/orders";
import { listNotices } from "@/server/notices";
import { getProductReviews } from "@/server/reviews";
import { fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); await receive(f.storeA, f.v1, 2, 50_000); });

describe("xaridor xabarlari", () => {
  it("buyurtma holati faqat o'zining havolasi bilan ko'rinadi", async () => {
    const { token } = await order(f);
    expect(await listNotices([token], null, [])).toEqual([]);
    const [row] = await db.select().from(t.orders).where(eq(t.orders.token, token));
    await changeStatus(f.owner, row!.id, "confirmed");
    expect(await listNotices([token], null, [])).toMatchObject([{ kind: "order", href: `/buyurtma/${token}` }]);
    await assignCourier(f.owner, row!.id, f.courier.id);
    expect(await listNotices([token], null, [])).toHaveLength(1);
    expect(await listNotices([randomUUID()], null, [])).toEqual([]);
    expect(await listNotices([], null, [])).toEqual([]);
  });

  it("sevimli tovar arzonlashsa va qayta kelsa xabar chiqadi", async () => {
    const [card] = await getAllCards();
    const kinds = async () => (await listNotices([], null, [card!.key])).map((n) => n.kind);
    // Birinchi kirim "qayta keldi" emas
    expect(await kinds()).toEqual([]);
    await db.insert(t.priceHistory).values({ variantId: f.v1, oldPrice: 150_000, newPrice: 120_000 });
    await db.insert(t.priceHistory).values({ variantId: f.v2, oldPrice: 150_000, newPrice: 120_000 });
    expect(await kinds()).toEqual(["price"]);
    await db.insert(t.stockMovements).values({ storeId: f.storeA, variantId: f.v1, delta: -2, reason: "sale" });
    await db.update(t.stock).set({ onHand: 0 });
    await receive(f.storeB, f.v1, 1, 50_000);
    expect((await kinds()).sort()).toEqual(["price", "stock"]);
  });
});

describe("texnik ishlar", () => {
  it("egasi yopadi, vaqti o'tsa o'zi ochiladi", async () => {
    await expect(closeSite(f.sellerA, "")).rejects.toThrow();
    await expect(closeSite(f.owner, "2020-01-01T10:00")).rejects.toThrow();
    const pass = await closeSite(f.owner, "");
    expect(await getClosing()).toEqual({ until: null, pass });
    await db.update(t.settings).set({ value: { on: true, until: new Date(Date.now() - 1000).toISOString(), pass } }).where(eq(t.settings.key, "site-closed"));
    expect(await getClosing()).toBeNull();
    await closeSite(f.owner, "");
    await openSite(f.owner);
    expect(await getClosing()).toBeNull();
  });
});

describe("savol-javoblar", () => {
  it("faqat bazada bor narsa haqida yoziladi", async () => {
    const [say, stores, own, product] = [await getT(), await getStores(), await getAllCards(), (await getProductDetails("koylak"))!];
    const faq = async () => productFaq(say, { product, own, reviews: await getProductReviews(product.id), stores, exchangeDays: 14 });
    const titles = (await faq()).map((q) => q.title);
    expect(titles).toContain("Qaysi do'konda bor?");
    expect(titles).not.toContain("Qanday yuviladi?");
    expect(titles).not.toContain("Razmeri mos keladimi?");
    expect((await faq()).find((q) => q.title === "Qaysi do'konda bor?")!.text).toContain("bor: A.");
    expect((await listingFaq(say, "Ko'ylak", own, stores)).length).toBeGreaterThan(1);
    expect(await listingFaq(say, "Ko'ylak", [], stores)).toEqual([]);
    expect((await faqTopic("Razmer")).length).toBe(3);
    expect(await faqTopic("Yo'q mavzu")).toEqual([]);
  });
});
