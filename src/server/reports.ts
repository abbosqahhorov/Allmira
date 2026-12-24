import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { addDays, tashkentDay } from "@/lib/format";

/**
 * Savdo: topshirilgan tovarlar puli, topshirilgan kuni bo'yicha. Yetkazish puli, promo-kod va bonus bilan yopilgani kirmaydi.
 * Almashtirishdagi farq va qaytgan pul almashtirish tugagan kuni yoziladi (orderProfit bilan bir xil qoida).
 */
export const ledger = sql`(
  select o.status_at as at, i.store_id, o.id as order_id, i.line_total - i.promo_off - i.bonus_off as revenue, coalesce(i.cost_total, 0) as cost
  from order_items i join orders o on o.id = i.order_id
  where o.status = 'delivered' and i.exchange_id is null
  union all
  select e.completed_at, e.store_id, null, e.price_difference,
    coalesce((select sum(i.cost_total) from order_items i where i.exchange_id = e.id), 0)
      - coalesce((select sum(x.returned_cost) from exchange_items x where x.exchange_id = e.id), 0)
  from exchanges e where e.status = 'completed'
)`;

export type Period = { from: string; to: string };
export const lastDays = (n: number): Period => { const to = tashkentDay(); return { from: addDays(to, 1 - n), to }; };

/**
 * Sotilgan tovarlar donalab: almashtirilgani ayirilgan, o'rniga berilgani qo'shilgan. Yig'indisi ledger dagi savdoga teng.
 * order_id: buyurtmaning o'zi, almashtirish qatorlarida bo'sh (ikki marta sanalmaydi). sale_id: har qatorda, qaysi buyurtmaga tegishli.
 * Tortib sotiladigan tovarda har qator bitta deb sanaladi.
 */
export const ledgerItems = sql`(
  select o.status_at as at, i.order_id, i.order_id as sale_id, i.store_id, i.variant_id, i.qty, i.line_total - i.promo_off - i.bonus_off as revenue, coalesce(i.cost_total, 0) as cost, i.regular_price > i.price as discounted
  from order_items i join orders o on o.id = i.order_id where o.status = 'delivered' and i.exchange_id is null
  union all
  select e.completed_at, null, e.order_id, e.store_id, i.variant_id, i.qty, i.line_total - i.promo_off - i.bonus_off, coalesce(i.cost_total, 0), i.regular_price > i.price
  from order_items i join exchanges e on e.id = i.exchange_id where e.status = 'completed'
  union all
  select e.completed_at, null, e.order_id, e.store_id, i.variant_id, -x.qty, -(round(i.line_total::numeric * x.qty / i.qty) - i.promo_off * x.qty / i.qty - i.bonus_off * x.qty / i.qty), -coalesce(x.returned_cost, 0), i.regular_price > i.price
  from exchange_items x join exchanges e on e.id = x.exchange_id join order_items i on i.id = x.order_item_id where e.status = 'completed'
)`;
/** Nechta sotilgani. Tortib sotiladigani bitta deb sanaladi */
export const pieces = (line: SQL, product: SQL) => sql`coalesce(sum(case when ${product}.unit = 'piece' then ${line}.qty else sign(${line}.qty) end), 0)`;

export const between = (column: SQL, { from, to }: Period) =>
  sql`${column} >= ${`${from}T00:00:00+05:00`}::timestamptz and ${column} < ${`${addDays(to, 1)}T00:00:00+05:00`}::timestamptz`;

export const rows = async <T extends Record<string, unknown>>(query: SQL) => (await db.execute<T>(query)).rows;

export type DaySales = { day: string; revenue: number; cost: number; orders: number };

/** Savdosiz kunlar ham nol bilan qaytadi */
export async function salesByDay(period: Period): Promise<DaySales[]> {
  const found = await rows<{ day: string; revenue: string; cost: string; orders: string }>(sql`
    select to_char(l.at at time zone 'Asia/Tashkent', 'YYYY-MM-DD') as day, sum(l.revenue) as revenue, sum(l.cost) as cost, count(distinct l.order_id) as orders
    from ${ledger} l where ${between(sql`l.at`, period)} group by 1`);
  const days: DaySales[] = [];
  for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
    const row = found.find((r) => r.day === day);
    days.push({ day, revenue: Number(row?.revenue ?? 0), cost: Number(row?.cost ?? 0), orders: Number(row?.orders ?? 0) });
  }
  return days;
}

export const sumSales = (days: DaySales[]) => days.reduce(
  (a, d) => ({ revenue: a.revenue + d.revenue, cost: a.cost + d.cost, orders: a.orders + d.orders }),
  { revenue: 0, cost: 0, orders: 0 },
);

export const courierResults = async (period: Period) =>
  (await rows<{ name: string; delivered: string; failed: string; minutes: string | null }>(sql`
    select s.full_name as name,
      count(*) filter (where e.status = 'delivered') as delivered,
      count(*) filter (where e.status = 'failed') as failed,
      avg(extract(epoch from e.created_at - (
        select max(c.created_at) from order_events c where c.order_id = e.order_id and c.status = 'in_transit' and c.created_at <= e.created_at
      )) / 60) filter (where e.status = 'delivered') as minutes
    from order_events e join orders o on o.id = e.order_id join staff s on s.id = o.courier_id
    where o.delivery_type = 'delivery' and e.status in ('delivered', 'failed') and e.note not like 'Qaytgan tovar%' and ${between(sql`e.created_at`, period)}
    group by s.id order by delivered desc`))
    .map((r) => ({ name: r.name, delivered: Number(r.delivered), failed: Number(r.failed), minutes: r.minutes === null ? null : Math.round(Number(r.minutes)) }));

/** Omborda bor, lekin 30 kundan beri sotilmagan tovarlar */
export const slowProducts = async (limit = 8) =>
  (await rows<{ id: number; name: string; image: string | null; qty: string; days: string }>(sql`
    select p.id, p.name, sum(s.on_hand) as qty,
      (select m.path from product_media m where m.product_id = p.id and m.kind = 'photo' order by m.sort, m.id limit 1) as image,
      floor(extract(epoch from now() - greatest(
        (select min(b.received_at) from stock_batches b join product_variants v2 on v2.id = b.variant_id where v2.product_id = p.id and b.qty_left > 0),
        (select max(o.status_at) from order_items i join orders o on o.id = i.order_id join product_variants v3 on v3.id = i.variant_id
          where v3.product_id = p.id and o.status = 'delivered')
      )) / 86400) as days
    from products p join product_variants v on v.product_id = p.id join stock s on s.variant_id = v.id
    where s.on_hand > 0 group by p.id`))
    .map((r) => ({ id: r.id, name: r.name, image: r.image, qty: Number(r.qty), days: Number(r.days) }))
    .filter((r) => r.days >= 30)
    .sort((a, b) => b.days - a.days)
    .slice(0, limit);

export const failReasons = async (period: Period, limit = 6) =>
  (await rows<{ reason: string; n: string }>(sql`
    select e.note as reason, count(*) as n from order_events e
    where e.status = 'failed' and e.note <> '' and e.note not like 'Qaytgan tovar%' and e.note not like 'Kuryer: %' and ${between(sql`e.created_at`, period)}
    group by 1 order by 2 desc limit ${limit}`)).map((r) => ({ reason: r.reason, n: Number(r.n) }));
