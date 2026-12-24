import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { normalizeSearch } from "@/lib/format";
import { adviseChild, adviseWoman } from "@/lib/sizes";
import { mySizes, readPrefs, writePrefs } from "@/lib/prefs";
import { askQuestion, askRestock, countInquiries, listRestock, markHandled, sendContact } from "@/server/inquiries";
import { listMyOrders } from "@/server/my-orders";
import { answerQuestion, getProductReviews, getPublicQuestions, moderateReview, reviewableItems, writeReview } from "@/server/reviews";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });
const good = { rating: 5, fit: "true", text: "Matosi yumshoq" } as const;

describe("sharhlar", () => {
  it("faqat topshirilgan tovarga, bir marta yoziladi va tekshirilgach chiqadi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const placed = await order(f);
    const [item] = await db.select().from(t.orderItems);
    await expect(writeReview(placed.token, item!.id, good)).rejects.toThrow("yozib bo'lmaydi");
    await deliver(f, placed.id);

    // Ikki marta bosilsa ham bitta sharh
    const both = await Promise.allSettled([writeReview(placed.token, item!.id, good), writeReview(placed.token, item!.id, good)]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await reviewableItems(placed.token)).toHaveLength(0);
    expect(await getProductReviews(f.productId)).toHaveLength(0);

    const [review] = await db.select().from(t.reviews);
    expect(review).toMatchObject({ customerName: "Malika", status: "pending", isSample: false });
    await expect(moderateReview(f.sellerA, review!.id, "published", "")).rejects.toThrow("ruxsat");
    await moderateReview(f.owner, review!.id, "published", "Rahmat!");
    expect(await getProductReviews(f.productId)).toMatchObject([{ rating: 5, reply: "Rahmat!" }]);
    await moderateReview(f.owner, review!.id, "hidden", "");
    expect(await getProductReviews(f.productId)).toHaveLength(0);
  });

  it("birovning buyurtmasidagi tovarga yozib bo'lmaydi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const mine = await order(f), other = await order(f, { phone: "90 765 43 21" }, "10.0.0.2");
    await deliver(f, other.id);
    const [item] = await db.select().from(t.orderItems).where(eq(t.orderItems.orderId, other.id));
    await expect(writeReview(mine.token, item!.id, good)).rejects.toThrow("yozib bo'lmaydi");
  });
});

describe("murojaatlar", () => {
  it("savol javobi faqat ruxsat berilsa saytda chiqadi", async () => {
    await askQuestion({ productId: f.productId, phone: "90 123 45 67", question: "Uzunligi qancha?" });
    const [question] = await db.select().from(t.productQuestions);
    await answerQuestion(f.owner, question!.id, "Tizzadan past", false);
    expect(await getPublicQuestions(f.productId)).toEqual([]);
    await answerQuestion(f.owner, question!.id, "Tizzadan past", true);
    // Telefon raqami saytga chiqmaydi
    expect(await getPublicQuestions(f.productId)).toEqual([{ id: question!.id, question: "Uzunligi qancha?", answer: "Tizzadan past" }]);
  });

  it("bitta raqam bitta razmerni bir marta kutadi, xabar berilgach yana so'ray oladi", async () => {
    const ask = () => askRestock({ variantId: f.v1, phone: "90 123 45 67" });
    await ask();
    await ask();
    expect(await countInquiries()).toMatchObject({ restock: 1, messages: 0 });
    expect(await listRestock()).toMatchObject([{ free: 0 }]);
    await receive(f.storeA, f.v1, 4, 80_000);
    const [row] = await listRestock();
    expect(row!.free).toBe(4);
    await markHandled(f.owner, row!.people[0]!.id);
    await expect(markHandled(f.owner, row!.people[0]!.id)).rejects.toThrow("yopilgan");
    await ask();
    expect(await countInquiries()).toMatchObject({ restock: 1 });
  });

  it("telefoni noto'g'ri xabarni olmaydi", async () => {
    await expect(sendContact({ name: "Ali", phone: "12", text: "Salom, savolim bor" })).rejects.toThrow();
    expect(await db.select().from(t.inquiries)).toHaveLength(0);
  });
});

it("tanlangan razmer va hudud cookie'dan o'zgarmay qaytadi, buzuq qiymat e'tiborga olinmaydi", () => {
  const prefs = { zoneId: 4, adult: "M", child: "116" };
  expect(readPrefs(writePrefs(prefs))).toEqual(prefs);
  expect(mySizes(prefs)).toEqual(["M", "116"]);
  expect(readPrefs("x.<script>.99")).toEqual({ zoneId: null, adult: "", child: "" });
});

it("bo'y va vazndan razmer: chegarada keyingisi ham aytiladi, bola uchun bo'y asosiy", () => {
  const woman = (height: number, weight: number, loose = false) => adviseWoman({ height, weight, loose });
  expect([[165, 55], [165, 60], [165, 65], [165, 72], [165, 85], [165, 95]].map(([h, w]) => woman(h!, w!).size)).toEqual(["S", "S", "M", "L", "XL", undefined]);
  // Bir xil vaznda past bo'yli kengroq, erkin kiyim esa kattaroq
  expect(woman(150, 60).size).toBe("M");
  expect(woman(165, 60, true).size).toBe("M");
  expect(woman(165, 60).next).toBe("M");
  expect(woman(165, 57).next).toBeUndefined();
  const labels = ["128", "104", "116"];
  const child = (height: number, weight: number | null, loose = false) => adviseChild({ height, weight, loose }, labels);
  expect(child(110, null)).toEqual({ size: "116", bigger: false });
  expect(child(110, 18)).toEqual({ size: "116", bigger: false });
  expect(child(110, 25)).toEqual({ size: "128", bigger: true });
  expect(child(100, null, true)).toEqual({ size: "116", bigger: true });
  expect(child(126, 40)).toEqual({ size: "128", bigger: false });
  expect(child(130, null).size).toBeUndefined();
});

it("qidiruv tutuq belgisini farqlamaydi", () => {
  expect(["ko'ylak", "Koʻylak", "KO`YLAK", " koylak "].map(normalizeSearch)).toEqual(Array(4).fill("koylak"));
});

it("kabinetda buyurtma tovarlari bilan chiqadi", async () => {
  await receive(f.storeA, f.v1, 3, 80_000);
  const { token } = await order(f);
  const mine = [{ token, items: [{ name: "Ko'ylak" }] }];
  expect(await listMyOrders([token], null)).toMatchObject(mine);
  // Kirgan xaridor boshqa qurilmada ham ko'radi
  const [customer] = await db.select().from(t.customers);
  expect(await listMyOrders([], customer!.id)).toMatchObject(mine);
  expect(await listMyOrders([], customer!.id + 1)).toEqual([]);
});
