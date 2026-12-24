import { and, eq, gte, inArray, lt, notInArray, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { auditLog, orderEvents, staff } from "@/db/schema";
import { addDays } from "@/lib/format";
import type { Period } from "./reports";

export const SIGN_ACTIONS = ["sign_in", "sign_in_failed", "sign_out", "session_closed"];
export const ACTIVITY_PAGE = 100;
export type ActivityFilter = { staffId?: number; entity?: string; signs?: boolean; day?: string; page?: number };

const startOf = (day: string) => new Date(`${day}T00:00:00+05:00`);

/** Xodimlar jurnali va buyurtma holatlari bitta ro'yxatda, yangisi tepada. Bitta ortiq qator qaytsa, keyingi sahifa bor */
export async function listActivity({ staffId, entity, signs = false, day, page = 1 }: ActivityFilter) {
  const log = db
    .select({
      id: sql<string>`'a' || ${auditLog.id}`.as("id"), at: sql<string>`${auditLog.createdAt}`.as("at"), staff: sql<string | null>`${staff.fullName}`.as("staff"),
      action: sql<string>`${auditLog.action}`.as("action"), entity: sql<string>`${auditLog.entity}`.as("entity"), entityId: sql<string>`${auditLog.entityId}`.as("entity_id"), details: sql<unknown>`${auditLog.details}`.as("details"),
    })
    .from(auditLog)
    .leftJoin(staff, eq(staff.id, auditLog.staffId))
    .where(and(
      signs ? inArray(auditLog.action, SIGN_ACTIONS) : notInArray(auditLog.action, SIGN_ACTIONS),
      staffId ? eq(auditLog.staffId, staffId) : undefined, entity ? eq(auditLog.entity, entity) : undefined,
      day ? and(gte(auditLog.createdAt, startOf(day)), lt(auditLog.createdAt, startOf(addDays(day, 1)))) : undefined,
    ));
  const events = db
    .select({
      id: sql<string>`'e' || ${orderEvents.id}`.as("id"), at: sql<string>`${orderEvents.createdAt}`.as("at"), staff: sql<string | null>`${staff.fullName}`.as("staff"),
      action: sql<string>`'order_event'`.as("action"), entity: sql<string>`'order'`.as("entity"), entityId: sql<string>`${orderEvents.orderId}::text`.as("entity_id"),
      details: sql<unknown>`jsonb_build_object('status', ${orderEvents.status}, 'note', ${orderEvents.note})`.as("details"),
    })
    .from(orderEvents)
    // Xaridorning o'zi bergan buyurtma xodim ishi emas
    .innerJoin(staff, eq(staff.id, orderEvents.staffId))
    .where(and(
      signs || (entity && entity !== "order") ? sql`false` : undefined, staffId ? eq(orderEvents.staffId, staffId) : undefined,
      day ? and(gte(orderEvents.createdAt, startOf(day)), lt(orderEvents.createdAt, startOf(addDays(day, 1)))) : undefined,
    ));
  const rows = await unionAll(log, events).orderBy(sql`at desc, id desc`).limit(ACTIVITY_PAGE + 1).offset((page - 1) * ACTIVITY_PAGE);
  return { rows: rows.slice(0, ACTIVITY_PAGE).map((r) => ({ ...r, at: new Date(r.at) })), more: rows.length > ACTIVITY_PAGE };
}

/** Davr ichida har xodim nima qilgani. Ishdan ketganlar ham, ishi bo'lsa, ko'rinadi */
export async function staffResults({ from, to }: Period) {
  const inside = (column: string) => sql`${sql.raw(column)} >= ${startOf(from).toISOString()}::timestamptz and ${sql.raw(column)} < ${startOf(addDays(to, 1)).toISOString()}::timestamptz`;
  const signs = sql.join(SIGN_ACTIONS.map((a) => sql`${a}`), sql`, `);
  const { rows } = await db.execute<{ id: number; name: string; role: string; active: boolean; sign_ins: string; orders: string; delivered: string; changes: string; stock: string; last: string | null }>(sql`
    select s.id, s.full_name as name, s.role, s.is_active as active,
      (select count(*) from audit_log a where a.staff_id = s.id and a.action = 'sign_in' and ${inside("a.created_at")}) sign_ins,
      (select count(distinct e.order_id) from order_events e where e.staff_id = s.id and ${inside("e.created_at")}) orders,
      (select count(distinct e.order_id) from order_events e where e.staff_id = s.id and e.status = 'delivered' and ${inside("e.created_at")}) delivered,
      (select count(*) from audit_log a where a.staff_id = s.id and a.action not in (${signs}) and ${inside("a.created_at")}) changes,
      (select count(distinct (m.reason, m.ref_id, date_trunc('minute', m.created_at))) from stock_movements m where m.staff_id = s.id and ${inside("m.created_at")}) stock,
      (select max(at) from (select max(a.created_at) at from audit_log a where a.staff_id = s.id and a.action <> 'sign_in_failed' union all select max(e.created_at) from order_events e where e.staff_id = s.id) x) as last
    from staff s order by s.is_active desc, s.role, s.full_name`);
  return rows
    .map((r) => ({
      id: r.id, name: r.name, role: r.role, active: r.active, signIns: Number(r.sign_ins), orders: Number(r.orders), delivered: Number(r.delivered),
      changes: Number(r.changes), stock: Number(r.stock), last: r.last ? new Date(r.last) : null,
    }))
    .filter((r) => r.active || r.signIns + r.orders + r.changes + r.stock > 0);
}

/** Oxirgi kun ichidagi xato kirish urinishlari */
export const countFailedSignIns = () =>
  db.$count(auditLog, and(eq(auditLog.action, "sign_in_failed"), gte(auditLog.createdAt, sql`now() - interval '1 day'`)));
