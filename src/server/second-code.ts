import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { staff, staffChallenges, staffSecond } from "@/db/schema";
import { deviceName } from "@/lib/device";
import { UserError } from "@/lib/errors";
import type { Actor } from "./actor";
import { clearEvents, recordEvent, withinLimit } from "./limits";
import { audit, checkPassword, closeSessions, hashToken, openFor, type Visit } from "./staff-auth";

/**
 * Kirishdagi ikkinchi kod: TOTP (RFC 6238), 30 soniyalik 6 raqam. Google Authenticator, Microsoft Authenticator
 * va iPhone parollari bilan ishlaydi. Pulli xizmat ham, SMS ham kerak emas.
 */
const STEP = 30;
const SPARE = 8;
const TRIES = 5;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(bytes: Buffer) {
  let bits = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  return (bits.match(/.{1,5}/g) ?? []).map((x) => LETTERS[parseInt(x.padEnd(5, "0"), 2)]).join("");
}
function fromBase32(text: string) {
  const bits = [...text].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}

export function codeAt(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", fromBase32(secret)).update(counter).digest();
  const at = mac[19]! & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
export const currentStep = () => Math.floor(Date.now() / 1000 / STEP);

/** Telefon soati 30 soniyagacha farq qilsa ham o'tadi */
function matchStep(secret: string, code: string) {
  const now = currentStep();
  return [now, now - 1, now + 1].find((step) => timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code)));
}

const cleanSpare = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, "");

/** Kodni ishlatib yuboradi: na ilova kodi, na zaxira kod ikkinchi marta o'tmaydi */
async function useCode(staffId: number, raw: string): Promise<"app" | "spare" | null> {
  const [row] = await db.select().from(staffSecond).where(eq(staffSecond.staffId, staffId));
  if (!row) return null;
  const digits = raw.replace(/\s/g, "");
  if (/^\d{6}$/.test(digits)) {
    const step = matchStep(row.secret, digits);
    if (!step) return null;
    const used = await db.update(staffSecond).set({ lastStep: step })
      .where(and(eq(staffSecond.staffId, staffId), lt(staffSecond.lastStep, step))).returning({ id: staffSecond.staffId });
    return used.length ? "app" : null;
  }
  const hash = hashToken(cleanSpare(raw));
  const used = await db.update(staffSecond).set({ spareHashes: sql`array_remove(${staffSecond.spareHashes}, ${hash})` })
    .where(and(eq(staffSecond.staffId, staffId), sql`${hash} = any(${staffSecond.spareHashes})`)).returning({ id: staffSecond.staffId });
  return used.length ? "spare" : null;
}

/** Urinish tekshirishdan oldin yoziladi, shunda bir vaqtda yuborilgan ko'p so'rov ham chegaradan o'tmaydi */
async function tryCode(staffId: number, code: string, context: Visit) {
  const key = `second:${staffId}`;
  await recordEvent(key);
  if (!(await withinLimit({ key, max: TRIES + 1, minutes: 15 }))) throw new UserError("Juda ko'p xato urinish. 15 daqiqadan keyin qayta kiring");
  const kind = await useCode(staffId, code);
  if (!kind) {
    await audit(db, staffId, "sign_in_failed", "staff", staffId, { device: deviceName(context.userAgent), ip: context.ip, note: "Ikkinchi kod xato" });
    throw new UserError("Kod noto'g'ri yoki eskirgan. Ilovadagi yangi kodni yozing");
  }
  await clearEvents(key);
  return kind;
}

const openChallenge = (challenge: string) =>
  and(eq(staffChallenges.tokenHash, hashToken(challenge)), eq(staffChallenges.kind, "code"), gt(staffChallenges.expiresAt, sql`now()`), eq(staff.isActive, true));

export async function findChallenge(challenge: string) {
  const [row] = await db.select({ staffId: staff.id }).from(staffChallenges).innerJoin(staff, eq(staff.id, staffChallenges.staffId)).where(openChallenge(challenge));
  return row ?? null;
}

/** Paroldan keyingi qadam: kod to'g'ri bo'lsa kirish ochiladi */
export async function finishSignIn(challenge: string, code: string, context: Visit) {
  const row = await findChallenge(challenge);
  if (!row) throw new UserError("Vaqt o'tib ketdi. Login va parolni qaytadan yozing");
  const kind = await tryCode(row.staffId, code, context);
  // Bitta parol tekshiruvi bilan bitta kirish ochiladi
  const gone = await db.delete(staffChallenges).where(eq(staffChallenges.tokenHash, hashToken(challenge))).returning();
  if (!gone.length) throw new UserError("Vaqt o'tib ketdi. Login va parolni qaytadan yozing");
  return openFor(row.staffId, context, kind === "spare" ? "Zaxira kod bilan" : undefined);
}

// ---------------------------------------------------------------- Yoqish va o'chirish

export async function secondState(staffId: number) {
  const [row] = await db.select({ isOn: staffSecond.isOn, spares: sql<number>`cardinality(${staffSecond.spareHashes})` }).from(staffSecond).where(eq(staffSecond.staffId, staffId));
  return row?.isOn ? { spares: row.spares } : null;
}

const loginOf = async (staffId: number) => (await db.select({ login: staff.login }).from(staff).where(eq(staff.id, staffId)))[0]!.login;

/** Parol so'raladi: ochiq qolgan kompyuterda begona odam o'z telefonini ulab ololmasin */
export async function startSecond(actor: Actor, password: string, context: Visit) {
  const login = await loginOf(actor.id);
  await checkPassword(login, password, context).catch((error: unknown) => {
    throw error instanceof UserError && error.message.startsWith("Login") ? new UserError("Hozirgi parol noto'g'ri") : error;
  });
  const secret = base32(randomBytes(20));
  const saved = await db.insert(staffSecond).values({ staffId: actor.id, secret })
    .onConflictDoUpdate({ target: staffSecond.staffId, set: { secret, lastStep: 0 }, setWhere: eq(staffSecond.isOn, false) }).returning();
  if (!saved.length) throw new UserError("Ikkinchi kod allaqachon yoqilgan");
  return { secret, link: `otpauth://totp/Allmira:${encodeURIComponent(login)}?secret=${secret}&issuer=Allmira&digits=6&period=${STEP}` };
}

/** Ilovadagi kod to'g'ri kelsa yoqiladi. Zaxira kodlar faqat shu yerda bir marta ko'rinadi */
export async function confirmSecond(actor: Actor, code: string, context: Visit, keepToken = "") {
  if (await secondState(actor.id)) throw new UserError("Ikkinchi kod allaqachon yoqilgan");
  await tryCode(actor.id, code, context);
  const spares = Array.from({ length: SPARE }, () => base32(randomBytes(10)).slice(0, 12));
  await db.transaction(async (tx) => {
    await tx.update(staffSecond).set({ isOn: true, spareHashes: spares.map(hashToken) }).where(eq(staffSecond.staffId, actor.id));
    await closeSessions(tx, actor.id, keepToken);
    await audit(tx, actor.id, "second_on", "staff", actor.id);
  });
  return spares.map((s) => s.match(/.{4}/g)!.join("-"));
}

export async function stopSecond(actor: Actor, code: string, context: Visit) {
  if (!(await secondState(actor.id))) throw new UserError("Ikkinchi kod yoqilmagan");
  await tryCode(actor.id, code, context);
  await db.delete(staffSecond).where(eq(staffSecond.staffId, actor.id));
  await audit(db, actor.id, "second_off", "staff", actor.id);
}
