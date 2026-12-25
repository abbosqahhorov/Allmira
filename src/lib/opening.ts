import { TIME_ZONE } from "./format";
import { openingHours } from "./seo";

/** Shuncha daqiqa qolganda "bugun olib keting" deyilmaydi: buyurtmani tayyorlashga ulgurilmaydi */
const LAST_MINUTES = 60;

/** Do'kondan bugun olib ketishga ulgursa bo'ladimi. Ish vaqti boshqacha yozilgan bo'lsa, va'da berilmaydi */
export function openToday(hours: string, now = new Date()) {
  const closes = openingHours(hours)?.closes;
  if (!closes) return false;
  const [h, m] = closes.split(":").map(Number), [nowH, nowM] = now.toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).split(":").map(Number);
  // "9:00–00:00": yarim tungacha
  return nowH! * 60 + nowM! < (h || 24) * 60 + m! - LAST_MINUTES;
}
