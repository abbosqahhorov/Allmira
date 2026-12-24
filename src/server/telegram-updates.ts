import { normalizePhone } from "@/lib/format";
import { confirmPhone, LOGIN_MINUTES, openLogin } from "./customer-auth";
import { moveGroup, rememberGroup, sendToUser } from "./telegram";

type Chat = { id: number; type: string; title?: string };
type Message = {
  chat: Chat; text?: string; from?: { id: number; first_name?: string };
  contact?: { phone_number: string; user_id?: number }; migrate_to_chat_id?: number;
};
export type Update = { message?: Message; my_chat_member?: { chat: Chat; new_chat_member: { status: string } } };

const siteLink = () => new URL("/kabinet/kirish", process.env.SITE_URL ?? "http://localhost:3000").href;
const askPhone = {
  reply_markup: { keyboard: [[{ text: "Raqamimni yuborish", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
};
const noKeyboard = { reply_markup: { remove_keyboard: true } };

export async function handleUpdate(update: Update) {
  if (update.my_chat_member) {
    const { chat, new_chat_member: member } = update.my_chat_member;
    if (chat.type.endsWith("group")) await rememberGroup(chat, !["left", "kicked"].includes(member.status));
    return;
  }
  const message = update.message;
  if (!message) return;
  if (message.migrate_to_chat_id) return moveGroup(message.chat.id, message.migrate_to_chat_id);
  if (message.chat.type.endsWith("group")) return rememberGroup(message.chat, true);
  if (message.chat.type === "private" && message.from) await talk(message, String(message.from.id));
}

async function talk(message: Message, telegramId: string) {
  const startCode = message.text?.match(/^\/start ([\w-]{32})$/)?.[1];
  if (startCode) return answer(telegramId, await openLogin(telegramId, startCode));
  if (message.contact) {
    // Birovning raqamini kontaktlardan yuborib, uning kabinetiga kirib bo'lmaydi
    if (String(message.contact.user_id) !== telegramId) {
      return sendToUser(telegramId, "Bu sizning raqamingiz emas. Pastdagi “Raqamimni yuborish” tugmasini bosing.", askPhone);
    }
    const phone = normalizePhone(message.contact.phone_number);
    if (!phone) return sendToUser(telegramId, "Hozircha faqat +998 bilan boshlanadigan raqamlar qabul qilinadi.", noKeyboard);
    return answer(telegramId, await confirmPhone(telegramId, phone, (message.from?.first_name ?? "").trim().slice(0, 80)));
  }
  await sendToUser(telegramId, `Allmira do'koni boti. Kabinetga kirishni saytdan boshlang:\n${siteLink()}`);
}

async function answer(telegramId: string, result: Awaited<ReturnType<typeof openLogin>>) {
  if (result === "phone") {
    return sendToUser(telegramId, "Assalomu alaykum! Allmira kabinetiga kirish uchun pastdagi tugma bilan telefon raqamingizni yuboring.", askPhone);
  }
  if (result === "expired") {
    return sendToUser(telegramId, `Bu havola eskirgan. Kirishni saytdan qaytadan boshlang:\n${siteLink()}`, noKeyboard);
  }
  if (result === "limit") return sendToUser(telegramId, "Juda ko'p kod so'radingiz. Bir soatdan keyin urining.", noKeyboard);
  await sendToUser(
    telegramId,
    `Kirish kodi: <code>${result.code}</code>\n\nUni saytdagi kirish sahifasiga yozing. Kod ${LOGIN_MINUTES} daqiqa ishlaydi.\nKodni hech kimga bermang. Kirishni siz boshlamagan bo'lsangiz, bu xabarga e'tibor bermang.`,
    { parse_mode: "HTML", ...noKeyboard },
  );
}
