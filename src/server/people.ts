import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { auditLog, customers, orders, staff, staffSecond, stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalizePhone, STAFF_ROLE, type StaffRole } from "@/lib/format";
import { hasRight, rightChanges, RIGHTS, type Right } from "@/lib/rights";
import { listCourierCash } from "./cash";
import { changed, withChanges } from "./changes";
import { isManager, need, type Actor } from "./actor";
import { isUniqueViolation, requireOwner } from "./products";
import { audit, closeSessions, hashPassword } from "./staff-auth";

// ---------------------------------------------------------------- Xodimlar

export const listStaff = () =>
  db
    .select({
      id: staff.id, login: staff.login, fullName: staff.fullName, phone: staff.phone, role: staff.role, storeId: staff.storeId, rights: staff.rights,
      isActive: staff.isActive, store: stores.name, second: sql<boolean>`exists (select 1 from ${staffSecond} s where s.staff_id = staff.id and s.is_on)`,
      lastSeen: sql<string | null>`(select max(a.created_at) from ${auditLog} a where a.staff_id = staff.id and a.action = 'sign_in')`,
    })
    .from(staff)
    .leftJoin(stores, eq(stores.id, staff.storeId))
    .where(isNull(staff.removedAt))
    .orderBy(desc(staff.isActive), asc(staff.role), asc(staff.fullName));

const phone = z.string().trim().transform((value, ctx) => {
  const result = normalizePhone(value);
  if (value && !result) ctx.addIssue({ code: "custom", message: "Telefonni to'liq yozing: +998 90 123 45 67" });
  return result ?? "";
});
const person = z.object({
  fullName: z.string().trim().min(2, "Ismini yozing").max(80),
  phone,
  role: z.enum(["owner", "operator", "seller", "courier"], { error: "Lavozimini tanlang" }),
  storeId: z.number().int().nullable(),
}).transform((v) => ({ ...v, storeId: v.role === "seller" ? v.storeId : null }))
  .refine((v) => v.role !== "seller" || v.storeId, "Do'kon xodimiga do'konini tanlang");
const newPerson = z.object({
  login: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, "Login 3–30 ta lotin harfi yoki raqam bo'lsin"),
});

/** Vaqtinchalik parol: bir marta ko'rsatiladi, bazada faqat izi qoladi */
const makePassword = () => randomBytes(9).toString("base64url");

export async function createStaff(actor: Actor, raw: z.input<typeof person> & z.input<typeof newPerson>) {
  requireOwner(actor);
  const { login } = newPerson.parse(raw);
  const values = person.parse(raw);
  const password = makePassword();
  try {
    const [row] = await db.insert(staff).values({ ...values, login, passwordHash: await hashPassword(password) }).returning({ id: staff.id });
    await audit(db, actor.id, "staff_created", "staff", row!.id, { name: values.fullName, role: values.role });
    return { login, password };
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Bu login band, boshqasini yozing");
    throw error;
  }
}

/** Lavozim o'zgarsa yoki kirish yopilsa, xodim hamma qurilmasidan chiqariladi */

async function lockOther(tx: Tx, actor: Actor, staffId: number) {
  requireOwner(actor);
  if (staffId === actor.id) throw new UserError("O'zingizning kirishingizni bu yerdan o'zgartirib bo'lmaydi");
  const [row] = await tx.select().from(staff).where(eq(staff.id, staffId)).for("update");
  if (!row || row.removedAt) throw new UserError("Xodim topilmadi");
  return row;
}

export async function updateStaff(actor: Actor, staffId: number, raw: z.input<typeof person>) {
  const values = person.parse(raw);
  await db.transaction(async (tx) => {
    const before = await lockOther(tx, actor, staffId);
    const shops = await tx.select({ id: stores.id, name: stores.name }).from(stores);
    const shopName = (id: number | null) => shops.find((s) => s.id === id)?.name ?? null;
    // Lavozim almashsa, eski lavozimga moslab berilgan alohida huquqlar bekor bo'ladi
    await tx.update(staff).set({ ...values, ...(before.role !== values.role && { rights: {} }) }).where(eq(staff.id, staffId));
    if (before.role !== values.role || before.storeId !== values.storeId) await closeSessions(tx, staffId);
    await audit(tx, actor.id, "staff_updated", "staff", staffId, { name: values.fullName, ...withChanges(changed(
      { ...before, store: shopName(before.storeId) }, { ...values, store: shopName(values.storeId) },
      { fullName: "Ismi", phone: "Telefon", role: ["Lavozimi", "word", STAFF_ROLE], store: "Do'koni" },
    )) });
  });
}

export async function setStaffActive(actor: Actor, staffId: number, isActive: boolean) {
  await db.transaction(async (tx) => {
    const row = await lockOther(tx, actor, staffId);
    await tx.update(staff).set({ isActive }).where(eq(staff.id, staffId));
    if (!isActive) await closeSessions(tx, staffId);
    await audit(tx, actor.id, isActive ? "staff_opened" : "staff_closed", "staff", staffId, { name: row.fullName });
  });
}

const YES = { true: "Bor", false: "Yo'q" };
/** Keyingi bosishidayoq ishlaydi: huquq har so'rovda bazadan o'qiladi */
export async function saveRights(actor: Actor, staffId: number, chosen: string[]) {
  await db.transaction(async (tx) => {
    const row = await lockOther(tx, actor, staffId);
    if (row.role === "owner") throw new UserError("Egasining huquqi doim to'liq");
    const next: Pick<typeof row, "role" | "rights"> = { role: row.role, rights: rightChanges(row.role, chosen) };
    await tx.update(staff).set({ rights: next.rights }).where(eq(staff.id, staffId));
    const all = Object.keys(RIGHTS) as Right[], show = (who: typeof next) => Object.fromEntries(all.map((r) => [r, String(hasRight(who, r))]));
    await audit(tx, actor.id, "rights_changed", "staff", staffId, { name: row.fullName, ...withChanges(changed(
      show(row), show(next), Object.fromEntries(all.map((r) => [r, [RIGHTS[r][1], "word", YES]])),
    )) });
  });
}

/**
 * Hech ish qilmagan xodim butunlay o'chadi (true). Ishi borining kirishi yopiladi, paroli, telefoni va Telegram'i tozalanadi,
 * logini bo'shaydi, ro'yxatdan yo'qoladi. Buyurtma va kassa tarixida ismi qoladi.
 */
export async function removeStaff(actor: Actor, staffId: number) {
  return db.transaction(async (tx) => {
    const row = await lockOther(tx, actor, staffId);
    const [open] = await tx.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(orders)
      .where(and(eq(orders.courierId, staffId), inArray(orders.status, ["confirmed", "picked", "in_transit", "failed"])));
    if (open!.n) throw new UserError("Bu kuryerda tugamagan buyurtma bor. Avval boshqasiga biriktiring");
    if (row.role === "courier" && (await listCourierCash(staffId, tx)).some((c) => c.owes > 0)) throw new UserError("Bu kuryerda topshirilmagan pul bor. Avval kassaga qabul qiling");
    await closeSessions(tx, staffId);
    await tx.delete(staffSecond).where(eq(staffSecond.staffId, staffId));
    // Boshqa jadvalda izi bo'lsa, baza o'chirishga qo'ymaydi
    const gone = await tx.transaction(async (inner) => { await inner.delete(staff).where(eq(staff.id, staffId)); return true; }).catch(() => false);
    if (!gone) {
      await tx.update(staff).set({ isActive: false, removedAt: new Date(), login: `${row.login}~${staffId}`, passwordHash: "-", phone: "", telegramChatId: null, rights: {} }).where(eq(staff.id, staffId));
    }
    await audit(tx, actor.id, "staff_removed", "staff", staffId, { name: row.fullName });
    return gone;
  });
}

export async function resetPassword(actor: Actor, staffId: number) {
  const password = makePassword();
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const row = await lockOther(tx, actor, staffId);
    await tx.update(staff).set({ passwordHash }).where(eq(staff.id, staffId));
    await closeSessions(tx, staffId);
    await audit(tx, actor.id, "password_reset", "staff", staffId, { name: row.fullName });
  });
  return password;
}

/** Xodim telefonini ham, zaxira kodlarini ham yo'qotganda. Egasining o'zi uchun: npm run staff:kod */
export async function dropSecond(actor: Actor, staffId: number) {
  await db.transaction(async (tx) => {
    const row = await lockOther(tx, actor, staffId);
    const gone = await tx.delete(staffSecond).where(eq(staffSecond.staffId, staffId)).returning();
    if (!gone.length) throw new UserError("Ikkinchi kod yoqilmagan");
    await closeSessions(tx, staffId);
    await audit(tx, actor.id, "second_dropped", "staff", staffId, { name: row.fullName });
  });
}

// ---------------------------------------------------------------- Mijozlar

const spent = sql<number>`coalesce(sum(${orders.itemsTotal} - ${orders.promoDiscount} - ${orders.bonusUsed}) filter (where ${orders.status} = 'delivered'), 0)`.mapWith(Number);

export async function listCustomers(query = "", limit = 200) {
  const q = query.trim();
  const byPhone = normalizePhone(q);
  const digits = q.replace(/\D/g, "");
  return db
    .select({
      id: customers.id, name: customers.name, phone: customers.phone, note: customers.staffNote,
      orders: sql<number>`count(${orders.id})`.mapWith(Number), spent,
      last: sql<string | null>`max(${orders.createdAt})`,
    })
    .from(customers)
    .leftJoin(orders, eq(orders.customerId, customers.id))
    .where(q
      ? sql`strpos(lower(${customers.name}), lower(${q})) > 0 or ${customers.phone} = ${byPhone ?? ""} or (${digits.length >= 4} and strpos(${customers.phone}, ${digits}) > 0)`
      : undefined)
    .groupBy(customers.id)
    .orderBy(sql`max(${orders.createdAt}) desc nulls last`)
    .limit(limit);
}

export async function getCustomer(id: number) {
  const [customer] = await db.select().from(customers).where(eq(customers.id, id));
  return customer ?? null;
}

export async function saveCustomerNote(actor: Actor, id: number, note: string) {
  need(actor, "mijozlar");
  const staffNote = note.trim().slice(0, 1000), before = await getCustomer(id);
  if (!before) throw new UserError("Mijoz topilmadi");
  await db.update(customers).set({ staffNote }).where(eq(customers.id, id));
  await audit(db, actor.id, "customer_note_saved", "customer", id, { name: before.name, ...withChanges(changed(before, { staffNote }, { staffNote: "Izoh" })) });
}

export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number] & { role: StaffRole };
