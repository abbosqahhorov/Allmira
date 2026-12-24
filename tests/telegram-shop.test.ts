import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findCustomer, openForTelegram } from "@/server/customer-auth";
import { connectBot, disconnectBot, readLaunch, switchShop, telegramStatus } from "@/server/telegram";
import { handleUpdate } from "@/server/telegram-updates";
import { fixture, order, receive, type Fixture } from "./helpers";

const TOKEN = "123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc";
let f: Fixture;
let calls: { method: string; body: Record<string, unknown> }[] = [];

beforeEach(async () => {
  f = await fixture();
  calls = [];
  vi.stubEnv("SITE_URL", "https://sinov.example");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ method: url.split("/").at(-1)!, body: JSON.parse(String(init.body)) });
    return Response.json({ ok: true, result: { username: "allmira_bot" } });
  });
  await connectBot(f.owner, TOKEN);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** Telegram do'konni ochganda beradigan imzolangan qator */
function launch(user: object, { token = TOKEN, ago = 5 } = {}) {
  const fields: Record<string, string> = { query_id: "AAF1", user: JSON.stringify(user), auth_date: String(Math.floor(Date.now() / 1000) - ago), signature: "abc" };
  const text = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  const key = createHmac("sha256", "WebAppData").update(token).digest();
  return new URLSearchParams({ ...fields, hash: createHmac("sha256", key).update(text).digest("hex") }).toString();
}
const me = { id: 7, first_name: "Malika & Co", language_code: "uz" };
const share = (id: number, phone_number: string, user_id = id) =>
  handleUpdate({ message: { chat: { id, type: "private" }, from: { id, first_name: "Malika" }, contact: { phone_number, user_id } } });

describe("Telegram ichidagi do'kon", () => {
  it("faqat Telegram imzolagan va yangi ochilish qabul qilinadi", async () => {
    expect(await readLaunch(launch(me))).toEqual({ id: "7", name: "Malika & Co" });
    expect(await readLaunch(launch(me, { token: TOKEN.replace("AAEh", "AAEx") }))).toBeNull();
    expect(await readLaunch(launch(me, { ago: 3700 }))).toBeNull();
    // Imzodan keyin raqamni almashtirib, birovning kabinetiga kirib bo'lmaydi
    expect(await readLaunch(launch(me).replace("%22id%22%3A7", "%22id%22%3A8"))).toBeNull();
    for (const bad of ["", "hash=", "user=%7B%7D&auth_date=1", launch(me).replace(/hash=.*/, "hash=zz")]) expect(await readLaunch(bad)).toBeNull();
    await switchShop(f.owner, false);
    expect(await readLaunch(launch(me))).toBeNull();
  });

  it("raqamini bir marta tasdiqlagan xaridor o'z buyurtmalari turgan kabinetga kodsiz kiradi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const { id } = await order(f);
    const [placed] = await db.select().from(t.orders).where(eq(t.orders.id, id));
    expect(await openForTelegram("7", "Telegram", null)).toBeNull();
    // Birovning kontakti ulanmaydi
    await share(7, "+998901234567", 8);
    expect(await openForTelegram("7", "Telegram", null)).toBeNull();
    await share(7, "998901234567");
    const opened = await openForTelegram("7", "Telegram", null);
    expect((await findCustomer(opened!.token!))!.id).toBe(placed!.customerId);
    // Oldindan kirgan bo'lsa, yangi kirish ochilmaydi
    expect((await openForTelegram("7", "Telegram", opened!.customerId))!.token).toBeNull();
    expect(await db.$count(t.customerSessions)).toBe(1);
  });

  it("bot tugmasi ulanganda chiqadi, o'chirilganda va bot uzilganda olinadi, faqat egasi boshqaradi", async () => {
    const buttons = () => calls.filter((c) => c.method === "setChatMenuButton").map((c) => c.body.menu_button);
    expect(buttons()).toEqual([{ type: "web_app", text: "Do'kon", web_app: { url: "https://sinov.example/" } }]);
    expect((await telegramStatus())!.shop).toBe(true);
    await expect(switchShop({ ...f.owner, role: "operator" }, false)).rejects.toThrow();
    await handleUpdate({ message: { chat: { id: 7, type: "private" }, from: { id: 7, language_code: "ru" }, text: "salom" } });
    expect(calls.at(-1)!.body.reply_markup).toEqual({ inline_keyboard: [[{ text: "Открыть магазин", web_app: { url: "https://sinov.example/ru" } }]] });
    await disconnectBot(f.owner);
    expect(buttons().at(-1)).toEqual({ type: "commands" });
  });
});
