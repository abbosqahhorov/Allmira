import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db, type Executor } from "@/db";
import { cashHandovers, payments, staff, stores } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { formatSom } from "@/lib/format";
import { need, worksAt, type Actor } from "./actor";
import { audit } from "./staff-auth";

/** Kuryer mijozlardan olgan naqd pul va do'konga topshirgani. Kam topshirsa, farqi qarz bo'lib turadi */
async function balances(ex: Executor, courierId?: number) {
  const rows = await ex
    .select({
      id: staff.id, name: staff.fullName, isActive: staff.isActive,
      collected: sql<number>`(select coalesce(sum(p.amount), 0) from ${payments} p where p.received_by = staff.id and p.method = 'cash' and p.status in ('paid', 'refunded'))`.mapWith(Number),
      handed: sql<number>`(select coalesce(sum(h.amount), 0) from ${cashHandovers} h where h.courier_id = staff.id)`.mapWith(Number),
      today: sql<number>`(select coalesce(sum(p.amount), 0) from ${payments} p where p.received_by = staff.id and p.method = 'cash' and p.status in ('paid', 'refunded')
        and (p.paid_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date)`.mapWith(Number),
    })
    .from(staff)
    .where(and(eq(staff.role, "courier"), courierId ? eq(staff.id, courierId) : undefined))
    .orderBy(staff.fullName);
  return rows.map((r) => ({ ...r, owes: r.collected - r.handed }));
}

export const listCourierCash = async (courierId?: number, ex: Executor = db) => (await balances(ex, courierId)).filter((c) => c.isActive || c.owes);
export const courierOwes = async (courierId: number) => (await balances(db, courierId))[0]?.owes ?? 0;

const schema = z.object({
  courierId: z.number().int(),
  storeId: z.number({ error: "Do'konni tanlang" }).int().positive("Do'konni tanlang"),
  amount: z.number({ error: "Summani yozing" }).int().positive("Summani yozing"),
  note: z.string().trim().max(300),
});

export async function acceptCash(actor: Actor, raw: z.input<typeof schema>) {
  need(actor, "kassa");
  const input = schema.parse(raw);
  if (!worksAt(actor, input.storeId)) throw new UserError("Pulni faqat o'z do'koningizda qabul qilasiz");
  return db.transaction(async (tx) => {
    // Ikki kishi bir vaqtda qabul qilsa, ikkinchisi yangilangan summani ko'radi
    await tx.select({ id: staff.id }).from(staff).where(eq(staff.id, input.courierId)).for("update");
    const [courier] = await balances(tx, input.courierId);
    if (!courier) throw new UserError("Kuryer topilmadi");
    if (courier.owes <= 0) throw new UserError("Bu kuryerda topshiriladigan pul yo'q");
    if (input.amount > courier.owes) throw new UserError(`Kuryerda faqat ${formatSom(courier.owes)} bor`);
    if (input.amount < courier.owes && !input.note) throw new UserError("Kam topshirildi. Sababini yozing");
    await tx.insert(cashHandovers).values({ ...input, expected: courier.owes, acceptedBy: actor.id });
    await audit(tx, actor.id, "cash_accepted", "staff", courier.id, { expected: courier.owes, amount: input.amount });
    return courier.owes - input.amount;
  });
}

const courier = alias(staff, "courier"), taker = alias(staff, "taker");
export const listHandovers = () =>
  db
    .select({ h: cashHandovers, courier: courier.fullName, taker: taker.fullName, store: stores.name })
    .from(cashHandovers)
    .innerJoin(courier, eq(courier.id, cashHandovers.courierId))
    .innerJoin(taker, eq(taker.id, cashHandovers.acceptedBy))
    .innerJoin(stores, eq(stores.id, cashHandovers.storeId))
    .orderBy(desc(cashHandovers.id))
    .limit(60);
