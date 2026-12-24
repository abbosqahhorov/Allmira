import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { auditLog, customers, orders, staff, staffSecond, stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalizePhone, STAFF_ROLE, type StaffRole } from "@/lib/format";
import { changed, withChanges } from "./changes";
import { isManager, type Actor } from "./actor";
import { isUniqueViolation, requireOwner } from "./products";
import { audit, closeSessions, hashPassword } from "./staff-auth";

// ---------------------------------------------------------------- Xodimlar

export const listStaff = () =>
  db
    .select({
      id: staff.id, login: staff.login, fullName: staff.fullName, phone: staff.phone, role: staff.role, storeId: staff.storeId,
      isActive: staff.isActive, store: stores.name, second: sql<boolean>`exists (select 1 from ${staffSecond} s where s.staff_id = staff.id and s.is_on)`,
      lastSeen: sql<string | null>`(select max(a.created_at) from ${auditLog} a where a.staff_id = staff.id and a.action = 'sign_in')`,
    })
    .from(staff)
    .leftJoin(stores, eq(stores.id, staff.storeId))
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
  if (!row) throw new UserError("Xodim topilmadi");
  return row;
}

export async function updateStaff(actor: Actor, staffId: number, raw: z.input<typeof person>) {
  const values = person.parse(raw);
  await db.transaction(async (tx) => {
    const before = await lockOther(tx, actor, staffId);
    const shops = await tx.select({ id: stores.id, name: stores.name }).from(stores);
    const shopName = (id: number | null) => shops.find((s) => s.id === id)?.name ?? null;
    await tx.update(staff).set(values).where(eq(staff.id, staffId));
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

const spent = sql<number>`coalesce(sum(${orders.itemsTotal}) filter (where ${orders.status} = 'delivered'), 0)`.mapWith(Number);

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
  if (!isManager(actor)) throw new UserError("Buni egasi yoki operator qiladi");
  const staffNote = note.trim().slice(0, 1000), before = await getCustomer(id);
  if (!before) throw new UserError("Mijoz topilmadi");
  await db.update(customers).set({ staffNote }).where(eq(customers.id, id));
  await audit(db, actor.id, "customer_note_saved", "customer", id, { name: before.name, ...withChanges(changed(before, { staffNote }, { staffNote: "Izoh" })) });
}

export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number] & { role: StaffRole };
