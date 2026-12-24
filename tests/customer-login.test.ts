import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/telegram/route";
import { db } from "@/db";
import * as t from "@/db/schema";
import { findCustomer, finishLogin, startCodeOf, startLogin } from "@/server/customer-auth";
import { connectBot, telegramStatus } from "@/server/telegram";
import type { Update } from "@/server/telegram-updates";
import { fixture, order, receive, type Fixture } from "./helpers";

const TOKEN = "123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc";
let f: Fixture;
let secretWord = "";
let sent: { chat_id: string; text: string; reply_markup?: { keyboard?: unknown } }[] = [];

beforeEach(async () => {
  f = await fixture();
  sent = [];
  vi.stubEnv("SITE_URL", "https://sinov.example");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url.endsWith("/setWebhook")) { expect(body.url).toBe("https://sinov.example/telegram"); secretWord = body.secret_token; }
    if (url.endsWith("/sendMessage")) sent.push(body);
    return Response.json({ ok: true, result: { username: "allmira_bot" } });
  });
  await connectBot(f.owner, TOKEN);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const post = (update: Update, word = secretWord) =>
  POST(new Request("https://sinov.example/telegram", { method: "POST", body: JSON.stringify(update), headers: { "x-telegram-bot-api-secret-token": word } }));
const say = (id: number, rest: object) => post({ message: { chat: { id, type: "private" }, from: { id, first_name: "Malika" }, ...rest } });
const open = (id: number, secret: string) => say(id, { text: `/start ${startCodeOf(secret)}` });
const share = (id: number, phone_number: string, user_id = id) => say(id, { contact: { phone_number, user_id } });
const lastCode = () => sent.at(-1)!.text.match(/\d{6}/)![0];

async function signIn(id: number, phone: string) {
  const secret = await startLogin("1.1.1.1");
  await open(id, secret);
  if (sent.at(-1)!.reply_markup?.keyboard) await share(id, phone);
  return finishLogin(secret, lastCode());
}

describe("xaridorning Telegram orqali kirishi", () => {
  it("raqamini bir marta tasdiqlaydi va o'z buyurtmasi yozilgan hisobga kiradi", async () => {
    await receive(f.storeA, f.v1, 3, 80_000);
    const { id } = await order(f);
    const customer = await findCustomer(await signIn(7, "998901234567"));
    const [placed] = await db.select().from(t.orders).where(eq(t.orders.id, id));
    expect(customer).toEqual({ id: placed!.customerId, name: "Malika", phone: "+998901234567", cartMuted: false });
    // Ikkinchi qurilmada raqam qayta so'ralmaydi
    const secret = await startLogin("1.1.1.1");
    await open(7, secret);
    expect((await findCustomer(await finishLogin(secret, lastCode())))!.id).toBe(customer!.id);
    await expect(finishLogin(secret, lastCode())).rejects.toThrow("eskirgan");
  });

  it("birovning kontakti, birovning havolasi va boshqa brauzer o'tmaydi", async () => {
    const secret = await startLogin("1.1.1.1");
    await open(7, secret);
    await share(7, "+998901234567", 8);
    expect(sent.at(-1)!.text).toContain("raqamingiz emas");
    await expect(finishLogin(secret, "000000")).rejects.toThrow("botni oching");
    await open(9, secret);
    expect(sent.at(-1)!.text).toContain("eskirgan");
    await share(7, "+998901234567");
    const other = await startLogin("1.1.1.2");
    await expect(finishLogin(other, lastCode())).rejects.toThrow("botni oching");
    expect(await db.select().from(t.customerSessions)).toHaveLength(0);
  });

  it("besh xato urinishdan keyin to'g'ri kod ham ishlamaydi", async () => {
    const secret = await startLogin("1.1.1.1");
    await open(7, secret);
    await share(7, "+998901234567");
    const wrong = lastCode() === "111111" ? "222222" : "111111";
    for (let i = 0; i < 5; i++) await expect(finishLogin(secret, wrong)).rejects.toThrow("noto'g'ri");
    await expect(finishLogin(secret, lastCode())).rejects.toThrow("eskirgan");
  });

  it("raqam yangi egasiga o'tsa, eski egasi chiqariladi", async () => {
    const old = await signIn(7, "+998901234567");
    const fresh = await signIn(8, "+998901234567");
    expect(await findCustomer(old)).toBeNull();
    expect(await findCustomer(fresh)).toMatchObject({ phone: "+998901234567" });
  });

  it("begona so'rov rad etiladi, guruh qo'shilgani va chiqarilgani bilinadi", async () => {
    const group = (status: string): Update => ({ my_chat_member: { chat: { id: -5, type: "group", title: "Xodimlar" }, new_chat_member: { status } } });
    expect((await post(group("member"), "x")).status).toBe(401);
    expect((await telegramStatus())!.seen).toBeNull();
    expect((await post(group("member"))).status).toBe(200);
    expect((await telegramStatus())!.seen).toEqual({ id: "-5", title: "Xodimlar" });
    await post(group("kicked"));
    expect((await telegramStatus())!.seen).toBeNull();
  });
});
