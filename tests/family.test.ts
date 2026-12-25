import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { openToday } from "@/lib/opening";
import { deleteFamilySet, getFamilySets, listFamilySets, saveFamilySet } from "@/server/family";
import { fixture, receive, type Fixture } from "./helpers";

let f: Fixture, childId: number, childVariant: number;
beforeEach(async () => {
  f = await fixture();
  const [p] = await db.insert(t.products).values({ slug: "qizcha", name: "Qizcha ko'ylagi", categoryId: f.categoryId, status: "active" }).returning();
  const [v] = await db.insert(t.productVariants).values({ productId: p!.id, price: 90_000 }).returning();
  [childId, childVariant] = [p!.id, v!.id];
});
const set = (productIds: number[]) => ({ title: "Ona va qiz", subtitle: "", isActive: true, productIds });

describe("ona-bola to'plami", () => {
  it("faqat hamma tovari bor to'plam saytda chiqadi", async () => {
    await saveFamilySet(f.owner, null, set([f.productId, childId]), null);
    await receive(f.storeA, f.v1, 1, 50_000);
    expect(await getFamilySets()).toHaveLength(0);
    await receive(f.storeA, childVariant, 1, 50_000);
    expect((await getFamilySets())[0]!.cards.map((c) => c.productId)).toEqual([f.productId, childId]);
    const [row] = await listFamilySets();
    await saveFamilySet(f.owner, row!.id, { ...set([f.productId, childId]), isActive: false }, null);
    expect(await getFamilySets()).toHaveLength(0);
    await deleteFamilySet(f.owner, row!.id);
    expect(await listFamilySets()).toHaveLength(0);
  });
  it("huquqsiz xodimni va noto'g'ri to'plamni qaytaradi", async () => {
    await expect(saveFamilySet(f.sellerA, null, set([f.productId, childId]), null)).rejects.toThrow("ruxsat");
    await expect(saveFamilySet(f.owner, null, set([f.productId]), null)).rejects.toThrow("Kamida ikkita");
    await expect(saveFamilySet(f.owner, null, set([f.productId, f.productId]), null)).rejects.toThrow("ikki marta");
    await expect(saveFamilySet(f.owner, null, set([f.productId, 999]), null)).rejects.toThrow("topilmadi");
  });
});

describe("bugun do'kondan olish", () => {
  // Toshkent vaqti UTC'dan 5 soat oldinda
  const at = (time: string) => new Date(`2026-12-25T${time}:00+05:00`);
  it("yopilishiga bir soatdan kam qolsa, bugun deyilmaydi", () => {
    expect(openToday("Har kuni 9:00–21:00", at("19:59"))).toBe(true);
    expect(openToday("Har kuni 9:00–21:00", at("20:00"))).toBe(false);
    expect(openToday("Har kuni 9:00–00:00", at("22:30"))).toBe(true);
  });
  it("tushunarsiz ish vaqtida va'da berilmaydi", () => expect(openToday("Kelishib olamiz", at("12:00"))).toBe(false));
});
