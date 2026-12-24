import { and, eq, gt, inArray, or } from "drizzle-orm";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { db } from "@/db";
import { orders, pushOrders, pushSubs, settings, staff, staffSessions } from "@/db/schema";
import type { Lang } from "@/lib/i18n/core";
import type { StaffT } from "@/lib/i18n/say";
import type { PushDevice, PushNote } from "@/lib/push";
import { recordEvent, withinLimit } from "./limits";
import { hashToken } from "./staff-auth";
import { staffTFor } from "./staff-i18n";

/** Telefon va kompyuterga xabar, ilova yopiq bo'lsa ham boradi. Kalit birinchi kerak bo'lganda yaratiladi va faqat bazada turadi */
type Keys = { publicKey: string; privateKey: string };
const KEY = "push";

const readKeys = async () => (await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)))[0]?.value as Keys | undefined;
async function getKeys(): Promise<Keys> {
  const ready = await readKeys();
  if (ready) return ready;
  // Ikki kishi bir vaqtda so'rasa, birinchisi yozgani qoladi
  await db.insert(settings).values({ key: KEY, value: generateVAPIDKeys() }).onConflictDoNothing();
  return (await readKeys())!;
}
export const pushKey = async () => (await getKeys()).publicKey;

async function saveDevice({ endpoint, keys }: PushDevice, set: { lang: Lang } | { staffSession: string }) {
  const [row] = await db.insert(pushSubs).values({ endpoint, ...keys, ...set }).onConflictDoUpdate({ target: pushSubs.endpoint, set: { ...keys, ...set } }).returning({ id: pushSubs.id });
  return row!.id;
}

/** Buyurtma manzilidagi yashirin belgini bilgan qurilma shu buyurtma xabarini oladi, boshqalarinikini emas */
export async function followOrder(device: PushDevice, token: string, lang: Lang, ip: string) {
  const key = `push:${ip}`;
  const [order] = await db.select({ id: orders.id }).from(orders).where(eq(orders.token, token));
  if (!order || !(await withinLimit({ key, max: 100, minutes: 60 }))) return false;
  const subId = await saveDevice(device, { lang });
  const added = await db.insert(pushOrders).values({ subId, orderId: order.id }).onConflictDoNothing().returning();
  if (added.length) await recordEvent(key);
  return true;
}

export const followWork = (device: PushDevice, sessionToken: string) => saveDevice(device, { staffSession: hashToken(sessionToken) });

/** Manzilni faqat qurilmaning o'zi biladi, shuning uchun alohida ruxsat so'ralmaydi */
export const dropDevice = (endpoint: string) => db.delete(pushSubs).where(eq(pushSubs.endpoint, endpoint));

type Device = Pick<typeof pushSubs.$inferSelect, "id" | "endpoint" | "p256dh" | "auth" | "lang">;
const fields = { id: pushSubs.id, endpoint: pushSubs.endpoint, p256dh: pushSubs.p256dh, auth: pushSubs.auth, lang: pushSubs.lang };

export const orderDevices = (orderId: number): Promise<Device[]> =>
  db.select(fields).from(pushSubs).innerJoin(pushOrders, eq(pushOrders.subId, pushSubs.id)).where(eq(pushOrders.orderId, orderId));

/** Xabar ketmasa ham ish to'xtamaydi: xato faqat jurnalga yoziladi */
export async function push(devices: Device[], note: (lang: Lang) => PushNote) {
  if (!devices.length) return;
  const keys = await getKeys(), site = process.env.SITE_URL ?? "";
  const gone: number[] = [];
  await Promise.all(devices.map(async (d) => {
    try {
      await sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(note(d.lang)), {
        vapidDetails: { ...keys, subject: site.startsWith("https:") ? site : "https://example.com" }, TTL: 12 * 3600, timeout: 8000, urgency: "high",
      });
    } catch (error) {
      const code = error instanceof Error && "statusCode" in error ? error.statusCode : null;
      // Odam xabarni o'chirgan yoki ilovani olib tashlagan
      if (code === 404 || code === 410) gone.push(d.id);
      else console.error("Qurilmaga xabar ketmadi:", code ?? (error instanceof Error ? error.message : error));
    }
  }));
  if (gone.length) await db.delete(pushSubs).where(inArray(pushSubs.id, gone));
}

type Whom = { staffId: number } | { managers: true; storeId?: number };
/** managers: egasi va operator. storeId berilsa, shu do'kon xodimlari ham */
export async function pushStaff(whom: Whom, note: (t: StaffT) => Pick<PushNote, "title" | "body">, url: string) {
  const who = "staffId" in whom ? eq(staff.id, whom.staffId)
    : or(inArray(staff.role, ["owner", "operator"]), whom.storeId === undefined ? undefined : and(eq(staff.role, "seller"), eq(staff.storeId, whom.storeId)));
  const devices = await db.select({ ...fields, lang: staff.lang }).from(pushSubs)
    .innerJoin(staffSessions, eq(staffSessions.tokenHash, pushSubs.staffSession)).innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(and(eq(staff.isActive, true), gt(staffSessions.expiresAt, new Date()), who));
  await push(devices, (lang) => ({ ...note(staffTFor(lang)), url, tag: url }));
}
