import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import { db, type Executor } from "@/db";
import { auditLog, staff, staffSessions } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Actor } from "./actor";
import { clearEvents, recordEvent, withinLimit } from "./limits";

const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export const SESSION_HOURS = 12;
export const MIN_PASSWORD = 10;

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

export async function signIn(login: string, password: string, context: { ip: string; userAgent: string }) {
  const name = login.trim().toLowerCase();
  const loginKey = `login:${name}:${context.ip}`;
  const ipKey = `login-ip:${context.ip}`;
  const allowed = await Promise.all([
    withinLimit({ key: loginKey, max: 5, minutes: 15 }),
    withinLimit({ key: ipKey, max: 30, minutes: 15 }),
  ]);
  if (allowed.includes(false)) throw new UserError("Juda ko'p xato urinish. 15 daqiqadan keyin qayta kiring");

  const [user] = await db.select().from(staff).where(eq(staff.login, name));
  const correct = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!user || !correct || !user.isActive) {
    await recordEvent(loginKey, ipKey);
    throw new UserError("Login yoki parol noto'g'ri");
  }
  await clearEvents(loginKey);
  const token = randomBytes(32).toString("base64url");
  await db.insert(staffSessions).values({
    tokenHash: hashToken(token),
    staffId: user.id,
    userAgent: context.userAgent.slice(0, 300),
    expiresAt: sql`now() + make_interval(hours => ${SESSION_HOURS})`,
  });
  await audit(db, user.id, "sign_in", "staff", user.id);
  return token;
}

/** Xodim har so'rovda bazadan tekshiriladi: ishdan ketgan odamning kirishi darhol yopiladi */
export async function findSession(token: string): Promise<Actor | null> {
  const [row] = await db
    .select({ id: staff.id, fullName: staff.fullName, role: staff.role, storeId: staff.storeId })
    .from(staffSessions)
    .innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(and(
      eq(staffSessions.tokenHash, hashToken(token)),
      gt(staffSessions.expiresAt, sql`now()`),
      eq(staff.isActive, true),
    ));
  return row ?? null;
}

export const signOut = (token: string) => db.delete(staffSessions).where(eq(staffSessions.tokenHash, hashToken(token)));

/** Parol almashganda boshqa qurilmalardagi kirishlar yopiladi */
export async function setPassword(staffId: number, password: string, keepToken = "") {
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(staff).set({ passwordHash }).where(eq(staff.id, staffId));
    await tx
      .delete(staffSessions)
      .where(and(eq(staffSessions.staffId, staffId), ne(staffSessions.tokenHash, hashToken(keepToken))));
    await audit(tx, staffId, "password_changed", "staff", staffId);
  });
}

export async function audit(
  ex: Executor, staffId: number | null, action: string, entity: string, entityId: number | string, details: object = {},
) {
  await ex.insert(auditLog).values({ staffId, action, entity, entityId: String(entityId), details });
}
