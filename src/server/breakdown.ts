import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { adLinks, staff, stores } from "@/db/schema";
import { ORDER_SOURCE } from "@/lib/format";
import { REGION_NAMES } from "@/lib/regions";
import { between, ledgerItems, pieces, rows, type Period } from "./reports";

/** Savdoni istalgan tomondan kesish: tovar, do'kon, joy, sotgan xodim, kanal. Yig'indisi har kesimda umumiy savdoga teng */
export const SORTS = { soni: "Soni bo'yicha", savdo: "Savdo bo'yicha", foyda: "Foyda bo'yicha" } as const;
export type Sort = keyof typeof SORTS;
/** joy: viloyat nomi yoki PICKUP. xodim: raqami yoki SELF. kanal: site, app, phone yoki ad:5 */
export type Filter = { dokon?: number; joy?: string; xodim?: number; kanal?: string; tartib: Sort };
export const PICKUP = "olib-ketish", SELF = 0;
export const PICKUP_NAME = "Do'kondan olib ketgan", SELF_NAME = "Xodimsiz";

export type Sum = { n: number; revenue: number; cost: number; orders: number };
type Row = Sum & { product: number | null; variant: number | null; store: number | null; region: string | null; district: string | null; seller: number | null; channel: string | null };
export type Cut = "all" | "product" | "variant" | "store" | "region" | "place" | "seller" | "channel" | "storeProduct" | "regionProduct" | "sellerProduct" | "channelProduct";

// grouping() ga beriladigan tartib: guruhga kirgan ustunning biti 0
const COLUMNS = ["product", "variant", "store", "region", "district", "seller", "channel"] as const;
type ColumnName = (typeof COLUMNS)[number];
const CUTS: Record<Cut, ColumnName[]> = {
  all: [], product: ["product"], variant: ["product", "variant"], store: ["store"], region: ["region"], place: ["region", "district", "store"], seller: ["seller"], channel: ["channel"],
  storeProduct: ["store", "product"], regionProduct: ["region", "product"], sellerProduct: ["seller", "product"], channelProduct: ["channel", "product"],
};
const maskOf = (cut: Cut, used: ColumnName[]) => used.reduce((mask, name) => mask * 2 + (CUTS[cut].includes(name) ? 0 : 1), 0);

/** Sotgan xodim: telefonda buyurtmani ochgan, saytdan kelganida esa uni tasdiqlagan xodim */
const seller = sql`coalesce((select e.staff_id from order_events e where e.order_id = o.id and e.staff_id is not null and e.status in ('new', 'confirmed') order by e.id limit 1), ${SELF})`;
const region = sql`(case when o.delivery_type = 'pickup' then ${PICKUP} else o.region end)`;
const channel = sql`coalesce('ad:' || o.ad_link_id, o.source::text)`;

export async function breakdown(period: Period, filter: Omit<Filter, "tartib">, cuts: Cut[]): Promise<(cut: Cut) => Row[]> {
  const where: SQL[] = [between(sql`w.at`, period)];
  if (filter.dokon) where.push(sql`w.store_id = ${filter.dokon}`);
  if (filter.joy !== undefined) where.push(sql`${region} = ${filter.joy}`);
  if (filter.xodim !== undefined) where.push(sql`${seller} = ${filter.xodim}`);
  if (filter.kanal) where.push(sql`${channel} = ${filter.kanal}`);
  // Hech qaysi kesimda yo'q ustunni baza guruhlashga ham, tanlashga ham qo'ymaydi
  const used = COLUMNS.filter((name) => cuts.some((c) => CUTS[c].includes(name)));
  const found = await rows(sql`
    with x as materialized (
      select p.id product, w.variant_id variant, w.store_id store, ${region} region, (case when o.delivery_type = 'pickup' then '' else o.district end) district, ${seller} seller, ${channel} channel,
        p.unit, w.qty, w.revenue, w.cost, w.order_id
      from ${ledgerItems} w join orders o on o.id = w.sale_id join product_variants v on v.id = w.variant_id join products p on p.id = v.product_id
      where ${sql.join(where, sql` and `)}
    )
    select ${sql.raw([used.length ? `grouping(${used.join(", ")}) cut` : "0 cut", ...used].join(", "))}, ${pieces(sql`x`, sql`x`)} n, sum(revenue) revenue, sum(cost) cost, count(distinct order_id) orders
    from x group by grouping sets (${sql.raw(cuts.map((c) => `(${CUTS[c].join(", ")})`).join(", "))})`);
  const byCut = Map.groupBy(found, (r) => Number(r.cut));
  return (cut) => (byCut.get(maskOf(cut, used)) ?? []).map((r) => ({ ...(r as unknown as Row), n: Number(r.n ?? 0), revenue: Number(r.revenue ?? 0), cost: Number(r.cost ?? 0), orders: Number(r.orders ?? 0) }));
}

const WORTH: Record<Sort, (r: Sum) => number> = { soni: (r) => r.n, savdo: (r) => r.revenue, foyda: (r) => r.revenue - r.cost };
export const sorted = <R extends Sum>(list: R[], sort: Sort) => list.toSorted((a, b) => WORTH[sort](b) - WORTH[sort](a) || b.revenue - a.revenue);

export async function names() {
  const [shops, people, ads] = await Promise.all([
    db.select({ id: stores.id, name: stores.name }).from(stores).orderBy(stores.sort), db.select({ id: staff.id, name: staff.fullName }).from(staff).orderBy(staff.fullName), db.select({ id: adLinks.id, name: adLinks.name }).from(adLinks).orderBy(adLinks.name),
  ]);
  return { shops, people, ads };
}
type Names = Awaited<ReturnType<typeof names>>;
export const sellerName = (list: Names, id: number | null) => list.people.find((p) => p.id === id)?.name ?? SELF_NAME;
export const placeName = (region: string | null) => (region === PICKUP ? PICKUP_NAME : region || "Joyi yozilmagan");
export const channelName = (list: Names, key: string | null) =>
  key?.startsWith("ad:") ? `Reklama: ${list.ads.find((a) => `ad:${a.id}` === key)?.name ?? key.slice(3)}` : ORDER_SOURCE[key as keyof typeof ORDER_SOURCE] ?? "";

/** Manzildagi tanlov. Noto'g'risi e'tiborga olinmaydi */
export function readFilter(query: Record<string, string | undefined>, list: Names): Filter {
  const id = (value: string | undefined, from: { id: number }[]) => from.find((x) => String(x.id) === value)?.id;
  return {
    dokon: id(query.dokon, list.shops), xodim: query.xodim === String(SELF) ? SELF : id(query.xodim, list.people),
    joy: query.joy === PICKUP || REGION_NAMES.includes(query.joy ?? "") ? query.joy : undefined,
    kanal: query.kanal && (Object.hasOwn(ORDER_SOURCE, query.kanal) || list.ads.some((a) => `ad:${a.id}` === query.kanal)) ? query.kanal : undefined,
    tartib: query.tartib && Object.hasOwn(SORTS, query.tartib) ? (query.tartib as Sort) : "soni",
  };
}
