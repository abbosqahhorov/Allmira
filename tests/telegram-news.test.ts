import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { alertLowStock } from "@/server/alerts";
import { orderNewsState, tellExchange, tellOrder } from "@/server/customer-news";
import { eveningLink, eveningLinked, sendEvening, sendEveningNow } from "@/server/evening";
import { rejectExchange } from "@/server/exchanges";
import { assignCourier, changeStatus } from "@/server/orders";
import { finishSignIn } from "@/server/second-code";
import { connectBot, linkGroup, rememberGroup, switchShop } from "@/server/telegram";
import { handleUpdate } from "@/server/telegram-updates";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
let sent: { chat_id: string; text: string }[] = [];
let down = false;
const to = (chat: string) => sent.filter((m) => m.chat_id === chat).map((m) => m.text);
const say = (id: number, text: string) => handleUpdate({ message: { chat: { id, type: "private" }, from: { id }, text } });

beforeEach(async () => {
  f = await fixture();
  sent = [];
  down = false;
  vi.stubEnv("SITE_URL", "https://sinov.example");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/sendMessage")) {
      if (down) return Response.json({ ok: false, error_code: 403 });
      sent.push(JSON.parse(String(init.body)));
    }
    return Response.json({ ok: true, result: { username: "allmira_bot" } });
  });
  await connectBot(f.owner, "123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc");
  await receive(f.storeA, f.v1, 5, 80_000);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const delivered = async (f: Fixture) => { const { id } = await order(f); await deliver(f, id); return id; };
const follow = (lang: "uz" | "ru" = "uz") => db.update(t.customers).set({ telegramId: "77", telegramLang: lang });

describe("xaridorga buyurtma holati", () => {
  it("har muhim holatda o'z tilida, havolasi bilan boradi, yig'ildi holatida bormaydi", async () => {
    const { id } = await order(f);
    await tellOrder({ id });
    expect(sent).toHaveLength(0);
    await follow("ru");
    await changeStatus(f.owner, id, "confirmed");
    await tellOrder({ id });
    const [row] = await db.select().from(t.orders).where(eq(t.orders.id, id));
    expect(to("77")).toHaveLength(1);
    expect(to("77")[0]).toMatch(/№ \d+/);
    // Do'kon Telegram ichida yoqilgan: havola o'rniga shu yerda ochadigan tugma
    const url = `https://sinov.example/ru/buyurtma/${row!.token}`;
    expect(sent.at(-1)).toMatchObject({ reply_markup: { inline_keyboard: [[{ text: "Открыть заказ", web_app: { url } }]] } });
    await switchShop(f.owner, false);
    await tellOrder({ id });
    expect(to("77").at(-1)).toContain(url);
    sent = sent.slice(0, 1);
    expect(to("77")[0]).not.toContain("Tasdiqlandi");
    await assignCourier(f.owner, id, f.courier.id);
    await changeStatus(f.owner, id, "picked");
    await tellOrder({ id });
    expect(to("77")).toHaveLength(1);
    // Bot yopilgan bo'lsa ham xato chiqmaydi
    down = true;
    await changeStatus(f.owner, id, "in_transit");
    await expect(tellOrder({ id })).resolves.toBeUndefined();
  });

  it("/stop to'xtatadi, /start yoqadi", async () => {
    const { id } = await order(f);
    await follow();
    await say(77, "/stop");
    await tellOrder({ id });
    expect(to("77")).toHaveLength(1);
    const [customer] = await db.select().from(t.customers);
    expect(await orderNewsState(customer!.id)).toBe("off");
    await say(77, "/start");
    await tellOrder({ id });
    expect(to("77").at(-1)).toContain("Buyurtma qabul qilindi");
  });

  it("almashtirish javobi ham boradi", async () => {
    const id = await delivered(f);
    await follow();
    const [ex] = await db.insert(t.exchanges).values({ orderId: id, storeId: f.storeA, priceDifference: 0 }).returning();
    await rejectExchange(f.owner, ex!.id, "Yorlig'i yo'q");
    await tellExchange(ex!.id);
    expect(to("77")[0]).toContain("Yorlig'i yo'q");
  });
});

describe("tovar kam qolgani", () => {
  it("chegaradan o'tgan paytda bir marta guruhga yoziladi", async () => {
    await rememberGroup({ id: -5, title: "Xodimlar" }, true);
    await linkGroup(f.owner, "-5");
    sent = [];
    const token = async (id: number) => (await db.select().from(t.orders).where(eq(t.orders.id, id)))[0]!.token;
    await alertLowStock(await token((await order(f)).id));
    expect(sent).toHaveLength(0);
    await alertLowStock(await token((await order(f)).id));
    expect(to("-5")[0]).toContain("3 ta qoldi");
    await alertLowStock(await token((await order(f)).id));
    expect(sent).toHaveLength(1);
    await alertLowStock(await token((await order(f, { items: [{ variantId: f.v1, qty: 2 }], expectedTotal: 265_000 })).id));
    expect(to("-5")[1]).toContain("tugadi");
  });
});

describe("kechki hisobot", () => {
  it("faqat o'zi ulagan egasiga, kuniga bir marta boradi", async () => {
    await delivered(f);
    expect(await sendEvening()).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    await expect(eveningLink(f.sellerA)).rejects.toThrow();
    await expect(sendEveningNow(f.owner)).rejects.toThrow("Avval shaxsiy");
    const code = (await eveningLink(f.owner)).split("start=")[1]!;
    // Bu kalit bilan boshqaruvga kirib bo'lmaydi
    await expect(finishSignIn(code.slice(2), "000000", { ip: "1.1.1.1", userAgent: "" })).rejects.toThrow("Vaqt o'tib ketdi");
    await say(9, `/start ${code}`);
    await say(8, `/start ${code}`);
    expect(to("8")[0]).toContain("eskirgan");
    expect(await eveningLinked(f.owner.id)).toBe(true);
    sent = [];
    down = true;
    expect(await sendEvening()).toEqual({ ok: false });
    down = false;
    await sendEvening();
    await sendEvening();
    expect(sent).toHaveLength(1);
    expect(to("9")[0]).toMatch(/Savdo: 120.000 so'm, 1 ta buyurtma/);
  });
});
