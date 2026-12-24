import { randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

/**
 * Xodimlar guruhiga xabar va xaridorning bot orqali kirishi. Bot tokenini egasi boshqaruvdagi Sozlamalar sahifasida o'zi kiritadi,
 * u faqat bazada turadi va hech qaysi sahifada qayta ko'rsatilmaydi.
 */
type Config = { token: string; bot: string; secret?: string; chatId?: string; chatTitle?: string; seen?: { id: string; title: string } };
const KEY = "telegram";

async function getConfig() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return (row?.value as Config | undefined) ?? null;
}
const saveConfig = (value: Config) =>
  db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });

export async function telegramStatus() {
  const config = await getConfig();
  return config && { bot: config.bot, chatTitle: config.chatId ? config.chatTitle ?? "Guruh" : null, login: Boolean(config.secret), seen: config.seen ?? null };
}

async function call<T>(token: string, method: string, body: object = {}): Promise<T> {
  let reply: { ok: boolean; result: T; error_code?: number };
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    });
    reply = await response.json();
  } catch {
    // Asl xato matnida token bor manzil uchrashi mumkin, shuning uchun uzatilmaydi
    throw new UserError("Telegram javob bermadi. Birozdan keyin qayta urining");
  }
  if (!reply.ok) {
    throw new UserError(reply.error_code === 401 || reply.error_code === 404
      ? "Telegram bu kalitni tanimadi. BotFather bergan kalitni to'liq nusxalang"
      : "Telegram xabarni qabul qilmadi. Bot guruhda borligini tekshiring");
  }
  return reply.result;
}

export async function connectBot(actor: Actor, token: string) {
  requireOwner(actor);
  if (!/^\d{5,15}:[\w-]{30,60}$/.test(token)) throw new UserError("Kalit to'liq emas. U 123456789:AAE... ko'rinishida bo'ladi");
  const bot = await call<{ username: string }>(token, "getMe");
  const url = webhookUrl();
  const secret = url ? randomBytes(32).toString("base64url") : undefined;
  if (url) await call(token, "setWebhook", { url, secret_token: secret, allowed_updates: ["message", "my_chat_member"] });
  // Shu botning kaliti yangilansa, guruh ulanganicha qoladi
  const old = await getConfig();
  await saveConfig({ ...(old?.bot === bot.username && old), token, bot: bot.username, secret });
  await audit(db, actor.id, "telegram_connected", "settings", KEY, { bot: bot.username });
  return bot.username;
}

/** Telegram xabarlarni shu manzilga yuboradi. Sirli so'zni faqat Telegram va baza biladi */
const webhookUrl = () => {
  const url = new URL("/telegram", process.env.SITE_URL ?? "http://localhost:3000");
  return url.protocol === "https:" ? url.href : null;
};

/** Botni oxirgi qo'shgan guruh. Egasi nomini ko'rib tasdiqlamaguncha xabar yuborilmaydi */
export async function rememberGroup(chat: { id: number; title?: string }, isMember: boolean) {
  const config = await getConfig();
  if (!config) return;
  const id = String(chat.id);
  if (!isMember) {
    if (config.chatId === id) { delete config.chatId; delete config.chatTitle; }
    else if (config.seen?.id !== id) return;
    if (config.seen?.id === id) delete config.seen;
    return void (await saveConfig(config));
  }
  if (config.chatId === id || config.seen?.id === id) return;
  await saveConfig({ ...config, seen: { id, title: chat.title ?? "Guruh" } });
}

/** Guruh "superguruh"ga aylanganda Telegram uning raqamini almashtiradi */
export async function moveGroup(from: number, to: number) {
  const config = await getConfig();
  if (config?.chatId === String(from)) await saveConfig({ ...config, chatId: String(to) });
}

export async function linkGroup(actor: Actor, chatId: string) {
  requireOwner(actor);
  const config = await getConfig();
  if (!config) throw new UserError("Avval bot kalitini kiriting");
  if (!config.seen) throw new UserError(`Guruh hali topilmadi. @${config.bot} botini guruhga qo'shing va qayta bosing`);
  const { seen, ...rest } = config;
  if (seen.id !== chatId) throw new UserError(`Topilgan guruh: “${seen.title}”. Shu guruh bo'lsa, tugmani yana bosing`);
  await call(config.token, "sendMessage", { chat_id: seen.id, text: "Allmira ulandi. Yangi buyurtmalar shu guruhga keladi." });
  await saveConfig({ ...rest, chatId: seen.id, chatTitle: seen.title });
  await audit(db, actor.id, "telegram_group_set", "settings", KEY, { title: seen.title });
  return seen.title;
}

export async function disconnectBot(actor: Actor) {
  requireOwner(actor);
  const config = await getConfig();
  // Kalit bekor qilingan bo'lsa ham uzish ishlaydi
  if (config?.secret) await call(config.token, "deleteWebhook").catch(() => {});
  await db.delete(settings).where(eq(settings.key, KEY));
  await audit(db, actor.id, "telegram_disconnected", "settings", KEY);
}

export async function isFromTelegram(secret: string | null) {
  const saved = (await getConfig())?.secret;
  if (!saved || !secret) return false;
  const [a, b] = [Buffer.from(saved), Buffer.from(secret)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Xaridorga botdan javob */
export async function sendToUser(telegramId: string, text: string, extra: object = {}) {
  const config = await getConfig();
  if (config) await call(config.token, "sendMessage", { chat_id: telegramId, text, link_preview_options: { is_disabled: true }, ...extra });
}

/** Xaridor kirishi mumkin bo'lgan bot nomi, ulanmagan bo'lsa null */
export async function loginBot() {
  const config = await getConfig();
  return config?.secret ? config.bot : null;
}

/** Xabar ketmasa ham buyurtma saqlanib qoladi: xato faqat jurnalga yoziladi */
export async function notifyStaff(text: string, path: string) {
  try {
    const config = await getConfig();
    if (!config?.chatId) return;
    const url = new URL(path, process.env.SITE_URL ?? "http://localhost:3000").href;
    await call(config.token, "sendMessage", {
      chat_id: config.chatId, text: `${text}\n${url}`, link_preview_options: { is_disabled: true },
    });
  } catch (error) {
    console.error("Telegram xabari ketmadi:", error instanceof UserError ? error.message : error);
  }
}
