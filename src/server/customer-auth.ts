import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { customerLogins, customers, customerSessions } from "@/db/schema";
import { UserError } from "@/lib/errors";
import type { Lang } from "@/lib/i18n/core";
import { claim } from "./limits";
import { hashToken } from "./staff-auth";

/**
 * Kirish uch qadam: sayt havola beradi, xaridor botda raqamini tasdiqlaydi, botdan kelgan kodni saytga yozadi.
 * Kod faqat kirishni boshlagan brauzerda ishlaydi, shuning uchun birovning havolasini ochib qo'yish xavfsiz.
 */
export const LOGIN_MINUTES = 10;
export const CUSTOMER_DAYS = 90;
const MAX_TRIES = 5;

const alive = gt(customerLogins.expiresAt, sql`now()`);
/** Havoladagi kod brauzer sirini oshkor qilmaydi */
export const startCodeOf = (secret: string) => createHash("sha256").update(`start:${secret}`).digest("base64url").slice(0, 32);

export async function startLogin(ip: string) {
  const key = `customer-login:${ip}`;
  if (!(await claim({ key, max: 20, minutes: 15 }))) throw new UserError("Juda ko'p urinish. 15 daqiqadan keyin qayta kiring");
  await db.delete(customerLogins).where(lt(customerLogins.expiresAt, sql`now()`));
  const secret = randomBytes(32).toString("base64url");
  await db.insert(customerLogins).values({
    browserHash: hashToken(secret), startCode: startCodeOf(secret), expiresAt: sql`now() + make_interval(mins => ${LOGIN_MINUTES})`,
  });
  return secret;
}

export async function isLoginAlive(secret: string) {
  const [row] = await db.select({ id: customerLogins.id }).from(customerLogins).where(and(eq(customerLogins.browserHash, hashToken(secret)), alive));
  return Boolean(row);
}

/** Bot havolasi ochildi. Raqami oldin tasdiqlangan bo'lsa kod qaytadi, bo'lmasa raqam so'raladi */
export async function openLogin(telegramId: string, startCode: string, lang: Lang = "uz"): Promise<{ code: string } | "phone" | "expired" | "limit"> {
  const [login] = await db
    .update(customerLogins)
    .set({ telegramId })
    .where(and(eq(customerLogins.startCode, startCode), alive, or(isNull(customerLogins.telegramId), eq(customerLogins.telegramId, telegramId))))
    .returning({ id: customerLogins.id });
  if (!login) return "expired";
  const [customer] = await db.update(customers).set({ telegramLang: lang }).where(eq(customers.telegramId, telegramId)).returning({ id: customers.id });
  return customer ? issueCode(login.id, customer.id, telegramId) : "phone";
}

/** Xaridor botda o'z raqamini yubordi */
export async function confirmPhone(telegramId: string, phone: string, name: string, lang: Lang = "uz") {
  // Raqamni Telegram tasdiqlagan, shuning uchun saytda kirish boshlanmagan bo'lsa ham ulanadi: Telegram ichidagi do'kon shunga tayanadi
  const customerId = await linkPhone(telegramId, phone, name, lang);
  const [login] = await db
    .select({ id: customerLogins.id })
    .from(customerLogins)
    .where(and(eq(customerLogins.telegramId, telegramId), alive))
    .orderBy(desc(customerLogins.id))
    .limit(1);
  return login ? issueCode(login.id, customerId, telegramId) : "linked" as const;
}

const linkPhone = (telegramId: string, phone: string, name: string, lang: Lang) =>
  db.transaction(async (tx) => {
    const [before] = await tx.select().from(customers).where(eq(customers.phone, phone)).for("update");
    // Raqam boshqa odamga o'tgan: eski egasi hamma qurilmadan chiqadi
    if (before?.telegramId && before.telegramId !== telegramId) {
      await tx.delete(customerSessions).where(eq(customerSessions.customerId, before.id));
    }
    await tx.update(customers).set({ telegramId: null }).where(eq(customers.telegramId, telegramId));
    const [customer] = await tx
      .insert(customers)
      .values({ phone, name, telegramId, telegramLang: lang })
      .onConflictDoUpdate({
        target: customers.phone,
        set: { telegramId, telegramLang: lang, telegramMuted: false, name: sql`case when ${customers.name} = '' then excluded.name else ${customers.name} end` },
      })
      .returning({ id: customers.id });
    return customer!.id;
  });

/** Telegram ichida ochilgan do'kon: kimligini Telegram imzolab bergan (readLaunch), kod so'ralmaydi. Raqami ulanmagan bo'lsa null */
export async function openForTelegram(telegramId: string, userAgent: string, current: number | null) {
  const [customer] = await db.select({ id: customers.id }).from(customers).where(eq(customers.telegramId, telegramId));
  if (!customer) return null;
  return { customerId: customer.id, token: customer.id === current ? null : await db.transaction((tx) => openSession(tx, customer.id, userAgent)) };
}

async function openSession(tx: Tx, customerId: number, userAgent: string) {
  const token = randomBytes(32).toString("base64url");
  await tx.delete(customerSessions).where(lt(customerSessions.expiresAt, sql`now()`));
  await tx.insert(customerSessions).values({
    tokenHash: hashToken(token), customerId, userAgent: userAgent.slice(0, 300), expiresAt: sql`now() + make_interval(days => ${CUSTOMER_DAYS})`,
  });
  return token;
}

async function issueCode(loginId: number, customerId: number, telegramId: string) {
  const key = `customer-code:${telegramId}`;
  if (!(await claim({ key, max: 10, minutes: 60 }))) return "limit" as const;
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await db.update(customerLogins).set({ customerId, codeHash: hashToken(`${loginId}:${code}`) }).where(eq(customerLogins.id, loginId));
  return { code };
}

export async function finishLogin(secret: string, code: string, userAgent = "") {
  const mine = eq(customerLogins.browserHash, hashToken(secret));
  // Urinish avval sanaladi: bir vaqtda yuborilgan so'rovlar ham chegaradan o'tmaydi
  const [login] = await db
    .update(customerLogins)
    .set({ attempts: sql`${customerLogins.attempts} + 1` })
    .where(and(mine, alive, lt(customerLogins.attempts, MAX_TRIES)))
    .returning();
  if (!login) throw new UserError("Kod eskirgan. Kirishni qaytadan boshlang");
  if (!login.codeHash) throw new UserError("Avval botni oching va raqamingizni yuboring");
  if (login.codeHash !== hashToken(`${login.id}:${code}`)) throw new UserError("Kod noto'g'ri. Botdan kelgan oxirgi kodni yozing");
  return db.transaction(async (tx) => {
    // Bitta kod bilan faqat bir marta kiriladi
    const used = await tx.delete(customerLogins).where(eq(customerLogins.id, login.id)).returning({ id: customerLogins.id });
    if (!used.length) throw new UserError("Kod eskirgan. Kirishni qaytadan boshlang");
    return openSession(tx, login.customerId!, userAgent);
  });
}

export async function findCustomer(token: string) {
  const [row] = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone, cartMuted: customers.cartMuted })
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(and(eq(customerSessions.tokenHash, hashToken(token)), gt(customerSessions.expiresAt, sql`now()`)));
  return row ?? null;
}

/** Xaridor kirgan qurilmalar, yangisi tepada */
export async function listCustomerSessions(customerId: number, token: string) {
  const rows = await db
    .select({ hash: customerSessions.tokenHash, userAgent: customerSessions.userAgent, since: customerSessions.createdAt })
    .from(customerSessions)
    .where(and(eq(customerSessions.customerId, customerId), gt(customerSessions.expiresAt, sql`now()`)))
    .orderBy(desc(customerSessions.createdAt));
  return rows.map(({ hash, ...r }) => ({ ...r, current: hash === hashToken(token) }));
}

/** Telefon yo'qolsa yoki birovning qurilmasida qolib ketsa: faqat shu brauzer qoladi */
export const endOtherSessions = (customerId: number, token: string) =>
  db.delete(customerSessions).where(and(eq(customerSessions.customerId, customerId), ne(customerSessions.tokenHash, hashToken(token))));

export const endCustomerSession = (token: string) => db.delete(customerSessions).where(eq(customerSessions.tokenHash, hashToken(token)));
