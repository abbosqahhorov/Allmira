import { eq, sql } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
const sent: [string, string][] = [];
vi.mock("@/server/telegram", async (load) => ({ ...(await load<object>()), sendToUser: async (id: string, text: string) => { sent.push([id, text]); } }));

import { db } from "@/db";
import * as t from "@/db/schema";
import { BOUGHT, cartOrdered, muteCart, remindCarts, saveCart, saveReminderOn, SENT } from "@/server/cart-reminders";
import { fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture, id: number;
beforeEach(async () => {
  sent.length = 0;
  f = await fixture();
  await receive(f.storeA, f.v1, 10, 80_000);
  const [row] = await db.insert(t.customers).values({ phone: "+998901234567", telegramId: "77", telegramLang: "ru" }).returning();
  id = row!.id;
});
const age = (hours: number) => db.update(t.savedCarts).set({ updatedAt: sql`now() - make_interval(hours => ${hours})` });
const views = async (page: string) => (await db.select().from(t.pageViews).where(eq(t.pageViews.page, page)))[0]?.views ?? 0;

it("bir marta, xaridor tilida, faqat bir oz turib qolgan savatga boradi", async () => {
  await saveCart(id, [{ variantId: f.v1, qty: 2 }]);
  await remindCarts();
  expect(sent).toEqual([]);
  await age(5);
  // O'zgarmagan savat qayta yozilsa, vaqti yangilanmaydi
  await saveCart(id, [{ variantId: f.v1, qty: 2 }]);
  await remindCarts();
  await remindCarts();
  expect(sent).toHaveLength(1);
  expect(sent[0]![0]).toBe("77");
  expect(sent[0]![1]).toMatch(/остались товары[\s\S]*120\s000[\s\S]*\/ru\/savat[\s\S]*\/eslatma_kerakmas/);
  // Savat o'zgardi, lekin haftada bittadan oshmaydi
  await saveCart(id, [{ variantId: f.v1, qty: 1 }]);
  await age(5);
  await remindCarts();
  expect(sent).toHaveLength(1);
  await db.update(t.savedCarts).set({ remindedAt: sql`now() - interval '8 days'` });
  await remindCarts();
  expect(sent).toHaveLength(2);
  expect(await views(SENT)).toBe(2);
});

it("bo'sh, tugagan, eskirgan savatga, buyurtma berganga, o'chirganga bormaydi", async () => {
  await saveCart(id, []); await age(5); await remindCarts();
  await saveCart(id, [{ variantId: f.v2, qty: 1 }]); await age(5); await remindCarts();
  await saveCart(id, [{ variantId: f.v1, qty: 1 }]); await age(24 * 8); await remindCarts();
  await age(5); await muteCart({ telegramId: "77" }, true); await remindCarts();
  await muteCart({ id }, false); await saveReminderOn(f.owner, false); await remindCarts();
  await saveReminderOn(f.owner, true); await order(f); await remindCarts();
  expect(sent).toEqual([]);
  await expect(saveReminderOn(f.sellerA, false)).rejects.toThrow();
});

it("buyurtmadan keyin savat bo'shaydi, eslatma natijasi sanaladi", async () => {
  await saveCart(id, [{ variantId: f.v1, qty: 1 }]); await age(5); await remindCarts();
  const { token } = await order(f);
  await cartOrdered(token);
  expect((await db.select().from(t.savedCarts))[0]!.items).toEqual([]);
  expect(await views(BOUGHT)).toBe(1);
});
