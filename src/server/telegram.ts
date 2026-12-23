import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Actor } from "./actor";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";

/**
 * Xodimlar guruhiga xabar. Bot tokenini egasi boshqaruvdagi Sozlamalar sahifasida o'zi kiritadi,
 * u faqat bazada turadi va hech qaysi sahifada qayta ko'rsatilmaydi.
 */
type Config = { token: string; bot: string; chatId?: string; chatTitle?: string };
const KEY = "telegram";

async function getConfig() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return (row?.value as Config | undefined) ?? null;
}
const saveConfig = (value: Config) =>
  db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });

export async function telegramStatus() {
  const config = await getConfig();
  return config && { bot: config.bot, chatTitle: config.chatId ? config.chatTitle ?? "Guruh" : null };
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
  await saveConfig({ token, bot: bot.username });
  await audit(db, actor.id, "telegram_connected", "settings", KEY, { bot: bot.username });
  return bot.username;
}

type Chat = { id: number; type: string; title?: string };
type Update = { message?: { chat: Chat }; my_chat_member?: { chat: Chat; new_chat_member: { status: string } } };

/** Bot oxirgi qo'shilgan guruhni topadi va sinov xabarini yuboradi */
export async function findGroup(actor: Actor) {
  requireOwner(actor);
  const config = await getConfig();
  if (!config) throw new UserError("Avval bot kalitini kiriting");
  const updates = await call<Update[]>(config.token, "getUpdates", { allowed_updates: ["message", "my_chat_member"] });
  const group = updates
    .flatMap((u) => {
      if (u.my_chat_member && ["left", "kicked"].includes(u.my_chat_member.new_chat_member.status)) return [];
      const chat = u.my_chat_member?.chat ?? u.message?.chat;
      return chat && chat.type.endsWith("group") ? [chat] : [];
    })
    .at(-1);
  if (!group) throw new UserError(`Guruh topilmadi. @${config.bot} botini guruhga qo'shing, guruhda /start deb yozing va qayta bosing`);
  const title = group.title ?? "Guruh";
  await call(config.token, "sendMessage", { chat_id: group.id, text: "Allmira ulandi. Yangi buyurtmalar shu guruhga keladi." });
  await saveConfig({ ...config, chatId: String(group.id), chatTitle: title });
  await audit(db, actor.id, "telegram_group_set", "settings", KEY, { title });
  return title;
}

export async function disconnectBot(actor: Actor) {
  requireOwner(actor);
  await db.delete(settings).where(eq(settings.key, KEY));
  await audit(db, actor.id, "telegram_disconnected", "settings", KEY);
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
