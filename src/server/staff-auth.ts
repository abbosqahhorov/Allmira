import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { db, type Executor } from "@/db";
import { auditLog, staff, staffChallenges, staffSecond, staffSessions, type ChallengeKind } from "@/db/schema";
import { deviceName } from "@/lib/device";
import { UserError } from "@/lib/errors";
import type { Actor } from "./actor";
import { clearEvents, recordEvent, withinLimit } from "./limits";

const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export const SESSION_HOURS = 12;
export const MIN_PASSWORD = 10;
export const CHALLENGE_MINUTES = 10;

export type Visit = { ip: string; userAgent: string };
type User = typeof staff.$inferSelect;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, SCRYPT, (error, key) => (error ? reject(error) : resolve(key))),
  );

export async function hashPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new UserError(`Parol kamida ${MIN_PASSWORD} belgi bo'lsin`);
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt = "", key = ""] = stored.split(":");
  const expected = Buffer.from(key, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Login topilmaganda ham bir xil vaqt ketadi, shunda qaysi loginlar borligini bilib bo'lmaydi
const dummyHash = `${Buffer.alloc(16).toString("base64")}:${Buffer.alloc(32).toString("base64")}`;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Login va parolni tekshiradi, hech narsa ochmaydi. Xatolar soni cheklangan */
export async function checkPassword(login: string, password: string, context: Visit): Promise<User> {
  const name = login.trim().toLowerCase();
  const loginKey = `login:${name}:${context.ip}`;
  const ipKey = `login-ip:${context.ip}`;
  const allowed = await Promise.all([
    withinLimit({ key: loginKey, max: 5, minutes: 15 }),
    withinLimit({ key: ipKey, max: 30, minutes: 15 }),
  ]);
  const from = { device: deviceName(context.userAgent), ip: context.ip };
  if (allowed.includes(false)) throw new UserError("Juda ko'p xato urinish. 15 daqiqadan keyin qayta kiring");

  const [user] = await db.select().from(staff).where(eq(staff.login, name));
  const correct = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!user || !correct || !user.isActive) {
    await recordEvent(loginKey, ipKey);
    // Topilmagan login yozilmaydi: adashib parolini terib qo'ygan bo'lishi mumkin
    await audit(db, user?.id ?? null, "sign_in_failed", "staff", user?.id ?? "", { ...from, note: !user ? "Bunday login yo'q" : correct ? "Kirishi yopilgan" : "Parol xato" });
    throw new UserError("Login yoki parol noto'g'ri");
  }
  await clearEvents(loginKey);
  return user;
}

/** Ikkinchi kod yoqilgan bo'lsa kirish hali ochilmaydi: challenge bilan kod so'raladi (second-code.ts) */
export async function signIn(login: string, password: string, context: Visit): Promise<{ token: string } | { challenge: string }> {
  const user = await checkPassword(login, password, context);
  const [second] = await db.select({ isOn: staffSecond.isOn }).from(staffSecond).where(eq(staffSecond.staffId, user.id));
  if (!second?.isOn) return { token: await openFor(user.id, context) };
  return { challenge: await newChallenge(user.id, "code") };
}

export async function newChallenge(staffId: number, kind: ChallengeKind) {
  const challenge = randomBytes(32).toString("base64url");
  await db.delete(staffChallenges).where(lt(staffChallenges.expiresAt, sql`now()`));
  await db.insert(staffChallenges).values({
    tokenHash: hashToken(challenge), kind, staffId, expiresAt: sql`now() + make_interval(mins => ${CHALLENGE_MINUTES})`,
  });
  return challenge;
}

export async function openFor(staffId: number, context: Visit, note?: string) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(staffSessions).values({
    tokenHash: hashToken(token),
    staffId,
    userAgent: context.userAgent.slice(0, 300),
    expiresAt: sql`now() + make_interval(hours => ${SESSION_HOURS})`,
  });
  await audit(db, staffId, "sign_in", "staff", staffId, { device: deviceName(context.userAgent), ip: context.ip, note });
  return token;
}

/** Xodim har so'rovda bazadan tekshiriladi: ishdan ketgan odamning kirishi darhol yopiladi */
export async function findSession(token: string): Promise<Actor | null> {
  const [row] = await db
    .select({ id: staff.id, fullName: staff.fullName, role: staff.role, storeId: staff.storeId, lang: staff.lang, rights: staff.rights })
    .from(staffSessions)
    .innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(and(
      eq(staffSessions.tokenHash, hashToken(token)),
      gt(staffSessions.expiresAt, sql`now()`),
      eq(staff.isActive, true),
    ));
  return row ?? null;
}

export async function signOut(token: string) {
  const [row] = await db.delete(staffSessions).where(eq(staffSessions.tokenHash, hashToken(token))).returning();
  if (row) await audit(db, row.staffId, "sign_out", "staff", row.staffId, { device: deviceName(row.userAgent) });
}

/** Hozir kirgan qurilmalar. Kalitning o'zi emas, izi ko'rinadi, u bilan kirib bo'lmaydi */
export const listSessions = (staffId?: number) =>
  db
    .select({ id: staffSessions.tokenHash, staffId: staffSessions.staffId, name: staff.fullName, userAgent: staffSessions.userAgent, since: staffSessions.createdAt })
    .from(staffSessions).innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(and(gt(staffSessions.expiresAt, sql`now()`), staffId ? eq(staffSessions.staffId, staffId) : undefined))
    .orderBy(desc(staffSessions.createdAt));

/** Egasi istalgan qurilmani, xodim faqat o'zinikini chiqaradi */
export async function endSession(actor: Actor, id: string) {
  const [row] = await db.delete(staffSessions)
    .where(and(eq(staffSessions.tokenHash, id), actor.role === "owner" ? undefined : eq(staffSessions.staffId, actor.id))).returning();
  if (!row) throw new UserError("Bu qurilma allaqachon chiqqan");
  await audit(db, actor.id, "session_closed", "staff", row.staffId, { device: deviceName(row.userAgent) });
}

/** Kodi kutilayotgan kirishlar ham yopiladi */
export async function closeSessions(ex: Executor, staffId: number, keepToken = "") {
  await ex.delete(staffSessions).where(and(eq(staffSessions.staffId, staffId), ne(staffSessions.tokenHash, hashToken(keepToken))));
  await ex.delete(staffChallenges).where(eq(staffChallenges.staffId, staffId));
}

/** Parol almashganda boshqa qurilmalardagi kirishlar yopiladi */
export async function setPassword(staffId: number, password: string, keepToken = "") {
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(staff).set({ passwordHash }).where(eq(staff.id, staffId));
    await closeSessions(tx, staffId, keepToken);
    await audit(tx, staffId, "password_changed", "staff", staffId);
  });
}

export async function audit(
  ex: Executor, staffId: number | null, action: string, entity: string, entityId: number | string, details: object = {},
) {
  await ex.insert(auditLog).values({ staffId, action, entity, entityId: String(entityId), details });
}
