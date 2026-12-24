import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { replacementPrice } from "@/lib/exchange";
import { alertNewOrder } from "@/server/alerts";
import { getOrderForStaff } from "@/server/admin-orders";
import { approveExchange, cancelOwnExchange, completeExchange, getReturnable, rejectExchange, requestExchange } from "@/server/exchanges";
import { connectBot, linkGroup, notifyStaff, rememberGroup, telegramStatus } from "@/server/telegram";
import { deliver, expectStockConsistent, fixture, order, receive, stockOf, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

const cash = { restock: true, paidWith: "cash" } as const;
const ask = (over: Partial<Parameters<typeof requestExchange>[1]> = {}) =>
  ({ orderItemId: 1, qty: 1, reason: "Kichik keldi", newVariantId: f.v2, storeId: f.storeA, byCourier: false, ...over });

async function delivered() {
  await receive(f.storeA, f.v1, 3, 80_000);
  await receive(f.storeA, f.v2, 3, 90_000);
  const placed = await order(f);
  await deliver(f, placed.id);
  return placed;
}
const paymentsOf = (id: number) => db.select().from(t.payments).where(eq(t.payments.orderId, id)).orderBy(t.payments.id);

describe("almashtirish", () => {
  it("yangi razmerni band qiladi, eskisini qoldiqqa qaytaradi", async () => {
    const { id, token } = await delivered();
    const exchange = await requestExchange({ token }, ask());
    expect(await stockOf(f.storeA, f.v2)).toEqual([3, 0]);
    await approveExchange(f.sellerA, exchange);
    expect(await stockOf(f.storeA, f.v2)).toEqual([3, 1]);
    await completeExchange(f.sellerA, exchange, cash);
    expect(await stockOf(f.storeA, f.v1)).toEqual([3, 0]);
    expect(await stockOf(f.storeA, f.v2)).toEqual([2, 0]);
    expect(await paymentsOf(id)).toHaveLength(1);
    // Buyurtmaning o'zi o'zgarmaydi, berilgan tovar alohida yoziladi
    expect((await getOrderForStaff(id))!.items.map((i) => i.item.variantId)).toEqual([f.v1]);
    await expectStockConsistent();
  });

  it("narx farqini oladi, keyingi almashtirishda yangi narxdan hisoblaydi", async () => {
    const { id, token } = await delivered();
    await db.update(t.productVariants).set({ price: 150_000 }).where(eq(t.productVariants.id, f.v2));
    const first = await requestExchange({ token }, ask());
    await approveExchange(f.owner, first);
    await completeExchange(f.owner, first, cash);
    const [order] = await db.select().from(t.orders);
    const [given] = await getReturnable(order!);
    expect(given!.item).toMatchObject({ variantId: f.v2, price: 150_000, costTotal: 90_000 });
    // Ikkinchi marta: o'sha buyurtmadan qaytib eski razmerga
    const second = await requestExchange({ token }, ask({ orderItemId: given!.item.id, newVariantId: f.v1 }));
    await approveExchange(f.owner, second);
    await completeExchange(f.owner, second, { ...cash, paidWith: "card" });
    expect((await paymentsOf(id)).slice(1).map((p) => [p.amount, p.status, p.method])).toEqual([[30_000, "paid", "cash"], [-30_000, "refunded", "card"]]);
    expect(await stockOf(f.storeA, f.v1)).toEqual([2, 0]);
    expect(await stockOf(f.storeA, f.v2)).toEqual([3, 0]);
    await expectStockConsistent();
  });

  it("chegirma tugasa ham razmer uchun qo'shimcha pul olinmaydi", () => {
    expect(replacementPrice(90_000, 120_000, 120_000)).toBe(90_000);
    expect(replacementPrice(90_000, 120_000, 130_000)).toBe(100_000);
    expect(replacementPrice(10_000, 120_000, 50_000)).toBe(0);
  });

  it("boshqa do'konda qaytsa, o'sha yerga olingan narxi bilan qo'shiladi", async () => {
    const { token } = await delivered();
    await receive(f.storeB, f.v2, 1, 95_000);
    const id = await requestExchange({ token }, ask({ storeId: f.storeB }));
    await expect(approveExchange(f.sellerA, id)).rejects.toThrow("topilmadi");
    await approveExchange(f.sellerB, id);
    await completeExchange(f.sellerB, id, cash);
    expect(await stockOf(f.storeB, f.v1)).toEqual([1, 0]);
    expect(await stockOf(f.storeA, f.v1)).toEqual([2, 0]);
    const [batch] = (await db.select().from(t.stockBatches).where(eq(t.stockBatches.storeId, f.storeB))).filter((b) => b.variantId === f.v1);
    expect(batch).toMatchObject({ qtyLeft: 1, unitCost: 80_000 });
    await expectStockConsistent();
  });

  it("yaroqsiz tovar qoldiqqa qo'shilmaydi, puli qaytariladi", async () => {
    const { id, token } = await delivered();
    const exchange = await requestExchange({ token }, ask({ newVariantId: null, reason: "Nuqsoni bor" }));
    await approveExchange(f.owner, exchange);
    await completeExchange(f.owner, exchange, { ...cash, restock: false });
    expect(await stockOf(f.storeA, f.v1)).toEqual([2, 0]);
    expect((await paymentsOf(id)).at(-1)).toMatchObject({ amount: -120_000, status: "refunded" });
    expect(await db.select().from(t.exchangeItems)).toMatchObject([{ restocked: false, returnedCost: 0 }]);
    await expectStockConsistent();
  });

  it("rad etilsa yoki mijoz bekor qilsa, band razmer bo'shaydi va qayta so'rasa bo'ladi", async () => {
    const { token } = await delivered();
    const first = await requestExchange({ token }, ask());
    await expect(requestExchange({ token }, ask())).rejects.toThrow("bo'lmaydi");
    await approveExchange(f.owner, first);
    await rejectExchange(f.owner, first, "Yorlig'i yo'q");
    expect(await stockOf(f.storeA, f.v2)).toEqual([3, 0]);
    const second = await requestExchange({ token }, ask());
    await expect(cancelOwnExchange("00000000-0000-4000-8000-000000000000", second)).rejects.toThrow("topilmadi");
    await cancelOwnExchange(token, second);
    await expect(completeExchange(f.owner, second, cash)).rejects.toThrow("tasdiqlang");
  });

  it("bir so'rov ikki marta yopilmaydi", async () => {
    const { token } = await delivered();
    const id = await requestExchange({ token }, ask());
    await approveExchange(f.owner, id);
    const results = await Promise.allSettled([1, 2, 3].map(() => completeExchange(f.owner, id, cash)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(f.storeA, f.v1)).toEqual([3, 0]);
    await expectStockConsistent();
  });

  it("muddat va kategoriya qoidasi mijozga amal qiladi, rahbariyat esa kelishib ochadi", async () => {
    const { id, token } = await delivered();
    await db.update(t.categories).set({ returnPolicy: "exchange_only" });
    await expect(requestExchange({ token }, ask({ newVariantId: null }))).rejects.toThrow("faqat almashtiriladi");
    await db.update(t.categories).set({ returnPolicy: "defect_only" });
    await expect(requestExchange({ token }, ask())).rejects.toThrow("nuqsoni");
    await db.update(t.orders).set({ statusAt: new Date(Date.now() - 16 * 86_400_000) });
    await expect(requestExchange({ token }, ask({ reason: "Nuqsoni bor" }))).rejects.toThrow("muddati o'tgan");
    await expect(requestExchange({ actor: f.courier, orderId: id }, ask())).rejects.toThrow("ruxsatingiz yo");
    expect(await requestExchange({ actor: f.owner, orderId: id }, ask())).toBeGreaterThan(0);
  });

  it("topshirilmagan buyurtma va begona tovar almashtirilmaydi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const { token } = await order(f);
    await expect(requestExchange({ token }, ask())).rejects.toThrow("bo'lmaydi");
  });
});

describe("Telegram", () => {
  const TOKEN = "123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc";
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const answer = (results: Record<string, unknown>) =>
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      const method = url.split("/").at(-1)!;
      return Response.json(method in results ? { ok: true, result: results[method] } : { ok: false, error_code: 401 });
    });
  beforeEach(() => { calls.length = 0; });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("ulanadi va yangi buyurtmani telefon va manzilsiz yuboradi", async () => {
    answer({ getMe: { username: "allmira_bot" }, sendMessage: {} });
    await expect(connectBot(f.sellerA, TOKEN)).rejects.toThrow();
    await connectBot(f.owner, TOKEN);
    await expect(linkGroup(f.owner, "")).rejects.toThrow("topilmadi");
    await rememberGroup({ id: -100, title: "Allmira" }, true);
    await expect(linkGroup(f.owner, "-7")).rejects.toThrow("Allmira");
    expect(await linkGroup(f.owner, "-100")).toBe("Allmira");
    // Shu botning yangi kaliti guruhni uzmaydi
    await connectBot(f.owner, TOKEN);
    expect(await telegramStatus()).toMatchObject({ bot: "allmira_bot", chatTitle: "Allmira", seen: null });
    await receive(f.storeA, f.v1, 3, 80_000);
    const { token } = await order(f);
    await alertNewOrder(token);
    const text = String(calls.at(-1)!.body.text);
    expect(calls.at(-1)!.body.chat_id).toBe("-100");
    expect(text).toContain("Yangi buyurtma № 1001");
    expect(text).toContain("Ko'ylak");
    expect(text).not.toMatch(/901234567|Navoiy|Malika/);
  });

  it("ulanmagan bo'lsa jim turadi, Telegram ishlamasa kalitni oshkor qilmaydi", async () => {
    answer({ getMe: { username: "b" } });
    await notifyStaff("x", "/");
    expect(calls).toHaveLength(0);
    await db.insert(t.settings).values({ key: "telegram", value: { token: TOKEN, bot: "b", chatId: "-1" } });
    vi.stubGlobal("fetch", async (url: string) => { throw new Error(`ulanmadi ${url}`); });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await notifyStaff("x", "/");
    expect(JSON.stringify(log.mock.calls)).not.toContain("AAEh");
    expect(log).toHaveBeenCalledOnce();
  });
});
