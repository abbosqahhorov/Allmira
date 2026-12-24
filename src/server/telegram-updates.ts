import { normalizePhone } from "@/lib/format";
import { isOther, localPath } from "@/lib/i18n/core";
import { muteCart } from "./cart-reminders";
import { muteOrderNews } from "./customer-news";
import { confirmPhone, LOGIN_MINUTES, openLogin } from "./customer-auth";
import { tFor } from "./i18n";
import { linkOwner } from "./evening";
import { moveGroup, rememberGroup, sendToUser, shopLink } from "./telegram";

type BotT = ReturnType<typeof tFor>;
type Chat = { id: number; type: string; title?: string };
type Message = {
  chat: Chat; text?: string; from?: { id: number; first_name?: string; language_code?: string };
  contact?: { phone_number: string; user_id?: number }; migrate_to_chat_id?: number;
};
export type Update = { message?: Message; my_chat_member?: { chat: Chat; new_chat_member: { status: string } } };

const siteLink = (t: BotT) => new URL(localPath(t.lang, "/kabinet/kirish"), process.env.SITE_URL ?? "http://localhost:3000").href;
const askPhone = (t: BotT) => ({
  reply_markup: { keyboard: [[{ text: t("Raqamimni yuborish"), request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
});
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
  // Telegram'i ruscha yoki inglizcha bo'lsa, bot ham shu tilda yozadi
  const code = message.from?.language_code?.slice(0, 2);
  const t = tFor(isOther(code) ? code : "uz");
  const ownerCode = message.text?.match(/^\/start x_([\w-]{43})$/)?.[1];
  if (ownerCode) return linkOwner(telegramId, ownerCode);
  if (message.text === "/stop") {
    await muteOrderNews({ telegramId }, true);
    return sendToUser(telegramId, t("Buyurtma xabarlari to'xtatildi. Qayta yoqish uchun /start deb yozing."));
  }
  if (message.text === "/eslatma_kerakmas") {
    await muteCart({ telegramId }, true);
    return sendToUser(telegramId, t("Savat eslatmasi endi kelmaydi. Buyurtma xabarlari kelaveradi."));
  }
  if (message.text === "/start" && await muteOrderNews({ telegramId }, false)) return sendToUser(telegramId, t("Buyurtma xabarlari yoqildi."));
  const startCode = message.text?.match(/^\/start ([\w-]{32})$/)?.[1];
  if (startCode) return answer(t, telegramId, await openLogin(telegramId, startCode, t.lang));
  if (message.contact) {
    // Birovning raqamini kontaktlardan yuborib, uning kabinetiga kirib bo'lmaydi
    if (String(message.contact.user_id) !== telegramId) {
      return sendToUser(telegramId, t("Bu sizning raqamingiz emas. Pastdagi “Raqamimni yuborish” tugmasini bosing."), askPhone(t));
    }
    const phone = normalizePhone(message.contact.phone_number);
    if (!phone) return sendToUser(telegramId, t("Hozircha faqat +998 bilan boshlanadigan raqamlar qabul qilinadi."), noKeyboard);
    return answer(t, telegramId, await confirmPhone(telegramId, phone, (message.from?.first_name ?? "").trim().slice(0, 80), t.lang));
  }
  const { line, extra } = await shopLink(t("Do'konni ochish"), localPath(t.lang, "/"));
  if (!line) return sendToUser(telegramId, t("Assalomu alaykum! Do'kon shu yerda, Telegram ichida ochiladi."), extra);
  await sendToUser(telegramId, `${t("Allmira do'koni boti. Kabinetga kirishni saytdan boshlang:")}\n${siteLink(t)}`);
}

async function answer(t: BotT, telegramId: string, result: Awaited<ReturnType<typeof openLogin | typeof confirmPhone>>) {
  if (result === "linked") {
    // Pastdagi "Raqamimni yuborish" tugmasi yopiladi, keyin do'kon tugmasi chiqadi
    await sendToUser(telegramId, t("Rahmat, raqamingiz tasdiqlandi. Buyurtma xabarlari ham shu yerga keladi."), noKeyboard);
    const { line, extra } = await shopLink(t("Do'konni ochish"), localPath(t.lang, "/kabinet"));
    return sendToUser(telegramId, line ? `${t("Kabinetga kirishni saytdan boshlang:")}\n${siteLink(t)}` : t("Kabinetingiz tayyor."), extra);
  }
  if (result === "phone") {
    return sendToUser(telegramId, t("Assalomu alaykum! Allmira kabinetiga kirish uchun pastdagi tugma bilan telefon raqamingizni yuboring."), askPhone(t));
  }
  if (result === "expired") {
    return sendToUser(telegramId, `${t("Bu havola eskirgan. Kirishni saytdan qaytadan boshlang:")}\n${siteLink(t)}`, noKeyboard);
  }
  if (result === "limit") return sendToUser(telegramId, t("Juda ko'p kod so'radingiz. Bir soatdan keyin urining."), noKeyboard);
  await sendToUser(
    telegramId,
    `${t("Kirish kodi: {code}", { code: `<code>${result.code}</code>` })}\n\n${t("Uni saytdagi kirish sahifasiga yozing. Kod {n} daqiqa ishlaydi.", { n: LOGIN_MINUTES })}\n${t("Kodni hech kimga bermang. Kirishni siz boshlamagan bo'lsangiz, bu xabarga e'tibor bermang.")}`,
    { parse_mode: "HTML", ...noKeyboard },
  );
}
