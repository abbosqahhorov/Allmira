import { sql, type SQL } from "drizzle-orm";
import { addDays, ORDER_SOURCE, PAYMENT_METHOD, STAFF_ROLE, tashkentDay, type StaffRole } from "@/lib/format";
import { ACTION, ENTITY, ORDER_ACTION } from "@/lib/activity-names";
import { SIGN_ACTIONS, staffResults } from "./activity";
import { can, type Actor } from "./actor";
import { BONUS_KIND } from "./bonus";
import { breakdown, channelName, names, placeName, sellerName, sorted, type Filter, type Sum } from "./breakdown";
import { BOUGHT, SENT } from "./cart-reminders";
import { between, courierResults, failReasons, ledger, ledgerItems as sold, pieces as countPieces, rows, salesByDay, slowProducts, sumSales, type DaySales, type Period } from "./reports";
import { visitReport } from "./visits";

/** word: tarjima qilinadigan yozuv, text: baza nomi, u o'zgarmaydi */
export type Kind = "text" | "word" | "som" | "count" | "percent" | "minutes" | "days";
export type Column = { name: string; kind: Kind };
export type Table = {
  title: string; columns: Column[]; rows: (string | number | null)[][]; empty: string; note?: string;
  /** Qator nomi shu manzilga olib boradi */
  links?: (string | null)[];
  /** Shu ustun bo'yicha chiziqcha chiziladi */
  bar?: number;
};
/** before: oldingi shuncha kunda. lessIsBetter: kamaygani yaxshi (bekor qilish, vaqt) */
export type Kpi = { name: string; value: number | null; kind: Kind; before?: number | null; lessIsBetter?: boolean; note?: string };
export type Section = { kpis: Kpi[]; days?: DaySales[]; tables: Table[] };

export const SECTIONS = { savdo: "Savdo", qayerda: "Qayerda nima sotildi", tovarlar: "Tovarlar", mijozlar: "Mijozlar", xodimlar: "Xodimlar", yetkazish: "Yetkazish", reklama: "Reklama va sayt", bonus: "Bonus va promo" } as const;
export type SectionId = keyof typeof SECTIONS;

// ---------------------------------------------------------------- Davr

export const PRESETS = [7, 30, 90, 365];
const MAX_DAYS = 1100;
const isDay = (x: unknown): x is string => typeof x === "string" && /^20\d\d-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
export const daysIn = ({ from, to }: Period) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/** ?kun=30 yoki ?dan=2026-12-01&gacha=2026-12-15. Noto'g'ri yozilsa, 7 kun */
export function readPeriod(query: { kun?: string; dan?: string; gacha?: string }): { period: Period; preset: number | null } {
  const today = tashkentDay();
  if (isDay(query.dan) && isDay(query.gacha) && query.dan <= query.gacha && query.dan <= today) {
    const to = query.gacha > today ? today : query.gacha;
    return { period: { from: query.dan < addDays(to, 1 - MAX_DAYS) ? addDays(to, 1 - MAX_DAYS) : query.dan, to }, preset: null };
  }
  const n = PRESETS.find((p) => String(p) === query.kun) ?? 7;
  return { period: { from: addDays(today, 1 - n), to: today }, preset: n };
}
/** Solishtirish uchun: bevosita oldingi, xuddi shuncha kun */
export const previous = (period: Period): Period => ({ from: addDays(period.from, -daysIn(period)), to: addDays(period.from, -1) });

const share = (part: number, whole: number) => (whole ? (part / whole) * 100 : null);
const per = (sum: number, n: number) => (n ? Math.round(sum / n) : null);
const num = (x: unknown) => Number(x ?? 0);

/** Kilogramm yoki metrlab sotiladigan tovar bazada gramm va santimetrda turadi */
const scale = sql`(case p.unit when 'gram' then 1000 else 100 end)`;
const pieces = countPieces(sql`w`, sql`p`);
const soldBy = (period: Period) => sql`${sold} w join product_variants v on v.id = w.variant_id join products p on p.id = v.product_id where ${between(sql`w.at`, period)}`;

// ---------------------------------------------------------------- Savdo

async function openedOrders(period: Period) {
  const [r] = await rows(sql`
    select count(*) n, count(*) filter (where status = 'cancelled') cancelled,
      (select count(*) from exchanges e where e.status = 'completed' and ${between(sql`e.completed_at`, period)}) exchanges
    from orders o where ${between(sql`o.created_at`, period)}`);
  return { n: num(r!.n), cancelled: num(r!.cancelled), exchanges: num(r!.exchanges) };
}

async function salesSection(period: Period): Promise<Section> {
  const opened = (column: SQL) => rows(sql`
    select ${column} as key, count(*) n, count(*) filter (where o.status = 'delivered') delivered, coalesce(sum(o.items_total - o.promo_discount - o.bonus_used) filter (where o.status = 'delivered'), 0) revenue
    from orders o where ${between(sql`o.created_at`, period)} group by 1 order by 2 desc`);
  const local = sql`o.created_at at time zone 'Asia/Tashkent'`;
  const [days, daysBefore, now, before, stores, categories, prices, payment, source, hours, weekdays] = await Promise.all([
    salesByDay(period), salesByDay(previous(period)), openedOrders(period), openedOrders(previous(period)),
    rows(sql`select s.name, coalesce(sum(l.revenue), 0) revenue, coalesce(sum(l.cost), 0) cost, count(distinct l.order_id) orders
      from stores s left join ${ledger} l on l.store_id = s.id and ${between(sql`l.at`, period)} group by s.id order by 2 desc, s.sort`),
    rows(sql`select coalesce(c2.name || ' / ', '') || c.name as name, x.* from (
        select p.category_id, ${pieces} n, sum(w.revenue) revenue, sum(w.cost) cost from ${soldBy(period)} group by 1
      ) x join categories c on c.id = x.category_id left join categories c2 on c2.id = c.parent_id order by x.revenue desc`),
    rows(sql`select w.discounted, ${pieces} n, sum(w.revenue) revenue, sum(w.cost) cost from ${soldBy(period)} group by 1 order by 1`),
    opened(sql`o.payment_method`), opened(sql`o.source`), opened(sql`extract(hour from ${local})::int`), opened(sql`extract(isodow from ${local})::int`),
  ]);
  const total = sumSales(days), old = sumSales(daysBefore);
  const money = (r: Record<string, unknown>) => [num(r.revenue), num(r.revenue) - num(r.cost), share(num(r.revenue) - num(r.cost), num(r.revenue))];
  const moneyColumns: Column[] = [{ name: "Savdo", kind: "som" }, { name: "Foyda", kind: "som" }, { name: "Foyda ulushi", kind: "percent" }];
  const orderColumns: Column[] = [{ name: "Buyurtmalar", kind: "count" }, { name: "Topshirilgan", kind: "count" }, { name: "Savdo", kind: "som" }];
  const orderRow = (name: string, r?: Record<string, unknown>) => [name, num(r?.n), num(r?.delivered), num(r?.revenue)];
  const empty = "Bu davrda savdo bo'lmagan.", noOrders = "Bu davrda buyurtma bo'lmagan.";
  return {
    days,
    kpis: [
      { name: "Savdo", value: total.revenue, before: old.revenue, kind: "som", note: "Yetkazish puli kirmaydi" },
      { name: "Foyda", value: total.revenue - total.cost, before: old.revenue - old.cost, kind: "som", note: "Savdodan olingan narx ayirilgani" },
      { name: "Foyda ulushi", value: share(total.revenue - total.cost, total.revenue), before: share(old.revenue - old.cost, old.revenue), kind: "percent" },
      { name: "Topshirilgan buyurtma", value: total.orders, before: old.orders, kind: "count" },
      { name: "O'rtacha xarid", value: per(total.revenue, total.orders), before: per(old.revenue, old.orders), kind: "som", note: "Bitta buyurtmaga" },
      { name: "Ochilgan buyurtma", value: now.n, before: before.n, kind: "count" },
      { name: "Bekor qilingani", value: share(now.cancelled, now.n), before: share(before.cancelled, before.n), kind: "percent", lessIsBetter: true, note: "Shu davrda ochilganlardan" },
      { name: "Almashtirish va qaytarish", value: now.exchanges, before: before.exchanges, kind: "count", lessIsBetter: true },
    ],
    tables: [
      { title: "Do'konlar", bar: 1, empty, columns: [{ name: "Do'kon", kind: "text" }, ...moneyColumns, { name: "Buyurtmalar", kind: "count" }], rows: stores.map((r) => [String(r.name), ...money(r), num(r.orders)]) },
      { title: "Kategoriyalar", bar: 1, empty, columns: [{ name: "Kategoriya", kind: "text" }, ...moneyColumns, { name: "Sotilgan", kind: "count" }], rows: categories.map((r) => [String(r.name), ...money(r), num(r.n)]) },
      { title: "Chegirma va to'liq narx", empty, columns: [{ name: "Narxi", kind: "word" }, ...moneyColumns, { name: "Sotilgan", kind: "count" }], rows: prices.map((r) => [r.discounted ? "Chegirma bilan" : "To'liq narxda", ...money(r), num(r.n)]) },
      { title: "To'lov turi", empty: noOrders, columns: [{ name: "To'lov", kind: "word" }, ...orderColumns], rows: payment.map((r) => orderRow(PAYMENT_METHOD[r.key as keyof typeof PAYMENT_METHOD], r)) },
      { title: "Buyurtma qayerdan ochilgan", empty: noOrders, columns: [{ name: "Qayerdan", kind: "word" }, ...orderColumns], rows: source.map((r) => orderRow(ORDER_SOURCE[r.key as keyof typeof ORDER_SOURCE], r)) },
      { title: "Hafta kunlari", bar: 1, empty: noOrders, columns: [{ name: "Kun", kind: "word" }, ...orderColumns], rows: now.n ? WEEK.map((name, i) => orderRow(name, weekdays.find((r) => num(r.key) === i + 1))) : [] },
      { title: "Kun soatlari", bar: 1, empty: noOrders, note: "Buyurtma qaysi soatda berilgani. Reklama va qo'ng'iroq vaqtini tanlashga yordam beradi.", columns: [{ name: "Soat", kind: "text" }, ...orderColumns], rows: hours.toSorted((a, b) => num(a.key) - num(b.key)).map((r) => orderRow(`${String(r.key).padStart(2, "0")}:00`, r)) },
    ],
  };
}
const WEEK = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];

// ---------------------------------------------------------------- Qayerda nima sotildi

/** Har do'kon, viloyat, xodim va kanalda eng ko'p ketgan shuncha tovar */
const BEST = 5;
const SOLD: Column[] = [{ name: "Sotilgan", kind: "count" }, { name: "Savdo", kind: "som" }, { name: "Foyda", kind: "som" }, { name: "Foyda ulushi", kind: "percent" }];
const soldCells = (r: Sum) => { const profit = r.revenue - r.cost; return [r.n, r.revenue, profit, share(profit, r.revenue)]; };

async function whereSection(period: Period, filter: Filter): Promise<Section> {
  const [now, before, list] = await Promise.all([
    breakdown(period, filter, ["all", "product", "variant", "store", "region", "place", "seller", "channel", "storeProduct", "regionProduct", "sellerProduct", "channelProduct"]),
    breakdown(previous(period), filter, ["all"]), names(),
  ]);
  const none: Sum = { n: 0, revenue: 0, cost: 0, orders: 0 };
  const total = now("all")[0] ?? none, old = before("all")[0] ?? none, sort = filter.tartib;
  const products = sorted(now("product"), sort), variants = sorted(now("variant"), sort);
  const [titles, values] = await Promise.all([
    products.length ? rows(sql`select id, name from products where id in (${sql.join(products.map((r) => sql`${r.product}`), sql`, `)})`) : [],
    variants.length ? rows(sql`select vv.variant_id, a.value, t.is_visual from variant_values vv join attribute_values a on a.id = vv.value_id join attributes t on t.id = a.attribute_id
      where vv.variant_id in (${sql.join(variants.map((r) => sql`${r.variant}`), sql`, `)}) order by t.is_visual desc, t.id`) : [],
  ]);
  const title = new Map(titles.map((r) => [num(r.id), String(r.name)])), valuesOf = Map.groupBy(values, (r) => num(r.variant_id));
  const shop = (id: number | null) => list.shops.find((s) => s.id === id)?.name ?? "";
  const link = (r: { product: number | null }) => `/boshqaruv/tovarlar/${r.product}`;
  const empty = "Bu davrda savdo bo'lmagan.", orders: Column = { name: "Buyurtmalar", kind: "count" };
  /** Rang va razmer bo'yicha: variantlar yig'indisi */
  const byValue = (visual: boolean) => {
    const sums = new Map<string, Sum>();
    for (const v of variants) for (const x of valuesOf.get(v.variant!) ?? []) if (x.is_visual === visual) {
      const s = sums.get(String(x.value)) ?? { ...none };
      sums.set(String(x.value), { n: s.n + v.n, revenue: s.revenue + v.revenue, cost: s.cost + v.cost, orders: 0 });
    }
    return sorted([...sums].map(([name, s]) => ({ name, ...s })), sort).map((r) => [r.name, ...soldCells(r)]);
  };
  const cut = (name: string, column: string, kind: Kind, found: (Sum & { name: string })[], note?: string): Table =>
    ({ title: name, bar: 2, empty, note, columns: [{ name: column, kind }, ...SOLD, orders], rows: sorted(found, sort).map((r) => [r.name, ...soldCells(r), r.orders]) });
  /** Avval katta do'kon yoki joy, uning ichida eng ko'p ketgan tovarlar */
  const best = <R extends Sum & { product: number | null }>(name: string, column: string, kind: Kind, found: R[], nameOf: (r: R) => string): Table => {
    const groups = sorted([...Map.groupBy(found, nameOf)].map(([group, items]) => ({ group, items, ...items.reduce((s, r) => ({ n: s.n + r.n, revenue: s.revenue + r.revenue, cost: s.cost + r.cost, orders: 0 }), none) })), sort);
    const picked = groups.flatMap((g) => sorted(g.items, sort).filter((r) => r.n > 0).slice(0, BEST).map((r) => ({ group: g.group, r })));
    return { title: name, empty, note: "Har biridan eng ko'p ketgan 5 ta tovar.", columns: [{ name: column, kind }, { name: "Tovar", kind: "text" }, ...SOLD.slice(0, 3)], rows: picked.map(({ group, r }) => [group, title.get(r.product!) ?? "", ...soldCells(r).slice(0, 3)]) };
  };
  return {
    kpis: [
      { name: "Sotilgan tovar", value: total.n, before: old.n, kind: "count" },
      { name: "Savdo", value: total.revenue, before: old.revenue, kind: "som", note: "Yetkazish puli kirmaydi" },
      { name: "Foyda", value: total.revenue - total.cost, before: old.revenue - old.cost, kind: "som", note: "Savdodan olingan narx ayirilgani" },
      { name: "Topshirilgan buyurtma", value: total.orders, before: old.orders, kind: "count" },
    ],
    tables: [
      { title: "Eng ko'p ketayotgan tovarlar", bar: 1, empty, columns: [{ name: "Tovar", kind: "text" }, ...SOLD, orders], rows: products.map((r) => [title.get(r.product!) ?? "", ...soldCells(r), r.orders]), links: products.map(link) },
      { title: "Razmeri va rangi bilan", empty, columns: [{ name: "Tovar", kind: "text" }, { name: "Rangi va razmeri", kind: "text" }, ...SOLD], rows: variants.map((r) => [title.get(r.product!) ?? "", (valuesOf.get(r.variant!) ?? []).map((x) => x.value).join(", "), ...soldCells(r)]), links: variants.map(link) },
      { title: "Qaysi razmer ko'p ketyapti", bar: 1, empty, columns: [{ name: "Razmer", kind: "text" }, ...SOLD], rows: byValue(false) },
      { title: "Qaysi rang ko'p ketyapti", bar: 1, empty, columns: [{ name: "Rang", kind: "text" }, ...SOLD], rows: byValue(true) },
      cut("Qaysi do'kondan sotildi", "Do'kon", "text", now("store").map((r) => ({ ...r, name: shop(r.store) }))),
      cut("Qayerga sotildi", "Viloyat", "word", now("region").map((r) => ({ ...r, name: placeName(r.region) }))),
      { title: "Qaysi tumanga, qaysi do'kondan", empty, columns: [{ name: "Viloyat", kind: "word" }, { name: "Tuman yoki shahar", kind: "text" }, { name: "Do'kon", kind: "text" }, ...SOLD.slice(0, 3), orders], rows: sorted(now("place"), sort).map((r) => [placeName(r.region), r.district || null, shop(r.store), ...soldCells(r).slice(0, 3), r.orders]) },
      cut("Kim sotdi", "Xodim", "word", now("seller").map((r) => ({ ...r, name: sellerName(list, r.seller) })), SELLER_NOTE),
      cut("Qaysi yo'l bilan sotildi", "Qayerdan", "word", now("channel").map((r) => ({ ...r, name: channelName(list, r.channel) }))),
      best("Har do'konda ko'p ketgani", "Do'kon", "text", now("storeProduct"), (r) => shop(r.store)),
      best("Har viloyatda ko'p ketgani", "Viloyat", "word", now("regionProduct"), (r) => placeName(r.region)),
      best("Har xodim ko'p sotgani", "Xodim", "word", now("sellerProduct"), (r) => sellerName(list, r.seller)),
      best("Har yo'ldan ko'p ketgani", "Qayerdan", "word", now("channelProduct"), (r) => channelName(list, r.channel)),
    ],
  };
}
const SELLER_NOTE = "Telefonda buyurtmani ochgan, saytdan kelganida esa uni tasdiqlagan xodim sotgan hisoblanadi.";

// ---------------------------------------------------------------- Bonus va promo-kod

async function bonusSection(period: Period): Promise<Section> {
  const paid = sql`(o.items_total - o.promo_discount - o.bonus_used)`;
  // Almashtirish hisobga olinmaydi: chegirma buyurtma berilgan paytda ishlaydi
  const cost = sql`(select coalesce(sum(i.cost_total), 0) from order_items i where i.order_id = o.id and i.exchange_id is null)`;
  const done = (when: Period) => sql`o.status = 'delivered' and ${between(sql`o.status_at`, when)}`;
  const summary = async (when: Period) => {
    const [r] = await rows(sql`select count(*) n, count(*) filter (where promo_discount > 0) promo_n, count(*) filter (where bonus_used > 0) bonus_n, coalesce(sum(promo_discount), 0) promo, coalesce(sum(bonus_used), 0) bonus,
      coalesce(sum(${paid}), 0) revenue, coalesce(sum(${paid}) filter (where promo_discount > 0 or bonus_used > 0), 0) with_offer from orders o where ${done(when)}`);
    return { n: num(r!.n), promoN: num(r!.promo_n), bonusN: num(r!.bonus_n), promo: num(r!.promo), bonus: num(r!.bonus), revenue: num(r!.revenue), withOffer: num(r!.with_offer) };
  };
  const [now, before, [state], kinds, groups, codes, reminders] = await Promise.all([
    summary(period), summary(previous(period)),
    rows(sql`select coalesce(sum(left_amount) filter (where expires_at is null or expires_at > now()), 0) alive, count(distinct customer_id) filter (where left_amount > 0 and (expires_at is null or expires_at > now())) people,
      coalesce(sum(left_amount) filter (where expires_at <= now() and ${between(sql`expires_at`, period)}), 0) expired from bonus_entries`),
    rows(sql`select kind, amount > 0 as given, count(*) n, count(distinct customer_id) people, sum(amount) amount from bonus_entries where ${between(sql`created_at`, period)} group by 1, 2 order by abs(sum(amount)) desc`),
    rows(sql`select (o.promo_discount > 0) promo, (o.bonus_used > 0) bonus, count(*) n, sum(${paid}) revenue, sum(o.promo_discount + o.bonus_used) given, sum(${cost}) cost from orders o where ${done(period)} group by 1, 2 order by 1, 2`),
    rows(sql`select c.code, count(*) filter (where ${between(sql`o.created_at`, period)}) opened, count(*) filter (where ${done(period)}) n, coalesce(sum(o.promo_discount) filter (where ${done(period)}), 0) given,
        coalesce(sum(${paid}) filter (where ${done(period)}), 0) revenue, coalesce(sum(${cost}) filter (where ${done(period)}), 0) cost,
        count(*) filter (where ${done(period)} and not exists (select 1 from orders b where b.customer_id = o.customer_id and b.status <> 'cancelled' and b.id < o.id)) fresh
      from promo_codes c join orders o on o.promo_id = c.id group by c.id having count(*) filter (where ${between(sql`o.created_at`, period)} or ${done(period)}) > 0 order by 5 desc, 2 desc`),
    rows(sql`select page, sum(views) n from page_views where page in (${SENT}, ${BOUGHT}) and day between ${period.from}::date and ${period.to}::date group by 1`),
  ]);
  const reminded = (page: string) => num(reminders.find((r) => r.page === page)?.n);
  const groupName = (r: Record<string, unknown>) => (r.promo && r.bonus ? "Promo-kod va bonus bilan" : r.promo ? "Promo-kod bilan" : r.bonus ? "Bonus bilan" : "Chegirmasiz, bonussiz");
  return {
    kpis: [
      { name: "Promo-kod chegirmasi", value: now.promo, before: before.promo, kind: "som", note: "Topshirilgan buyurtmalarda" },
      { name: "Ishlatilgan bonus", value: now.bonus, before: before.bonus, kind: "som", note: "Topshirilgan buyurtmalarda" },
      { name: "Promo yoki bonus bilan savdo", value: share(now.withOffer, now.revenue), before: share(before.withOffer, before.revenue), kind: "percent", note: "Shu davrdagi savdodan" },
      { name: "Mijozlardagi bonus", value: num(state!.alive), kind: "som", note: "Hozir ishlatsa bo'ladigani" },
      { name: "Bonusi bor mijoz", value: num(state!.people), kind: "count" },
      { name: "Kuygan bonus", value: num(state!.expired), kind: "som", note: "Muddati shu davrda tugagan" },
      { name: "Savat eslatmasi", value: reminded(SENT), kind: "count", note: "Yuborilgan xabarlar" },
      { name: "Eslatmadan keyin buyurtma", value: reminded(BOUGHT), kind: "count", note: "Uch kun ichida" },
    ],
    tables: [
      { title: "Savdo va foydaga ta'siri", bar: 3, empty: "Bu davrda savdo bo'lmagan.", note: "O'rtacha xaridni solishtiring: promo yoki bonus bilan ko'proq olinsa, chegirma o'zini oqlaydi. Buyurtma topshirilgan paytdagi hisob, keyingi almashtirish kirmaydi.",
        columns: [{ name: "Buyurtma turi", kind: "word" }, { name: "Topshirilgan", kind: "count" }, { name: "O'rtacha xarid", kind: "som" }, { name: "Savdo", kind: "som" }, { name: "Berilgan chegirma", kind: "som" }, { name: "Foyda", kind: "som" }, { name: "Foyda ulushi", kind: "percent" }, { name: "Chegirmasiz foyda", kind: "som" }],
        rows: groups.map((r) => { const revenue = num(r.revenue), profit = revenue - num(r.cost); return [groupName(r), num(r.n), per(revenue, num(r.n)), revenue, num(r.given), profit, share(profit, revenue), profit + num(r.given)]; }) },
      { title: "Promo-kodlar natijasi", bar: 5, empty: "Bu davrda promo-kod ishlatilmagan.", columns: [{ name: "Kod", kind: "text" }, { name: "Ochilgan buyurtma", kind: "count" }, { name: "Topshirilgan", kind: "count" }, { name: "Yangi mijoz", kind: "count" }, { name: "Berilgan chegirma", kind: "som" }, { name: "Savdo", kind: "som" }, { name: "Foyda", kind: "som" }],
        rows: codes.map((r) => [String(r.code), num(r.opened), num(r.n), num(r.fresh), num(r.given), num(r.revenue), num(r.revenue) - num(r.cost)]) },
      { title: "Bonus harakati", empty: "Bu davrda bonus berilmagan va ishlatilmagan.", columns: [{ name: "Nima bo'ldi", kind: "word" }, { name: "Necha marta", kind: "count" }, { name: "Mijozlar", kind: "count" }, { name: "Bonus", kind: "count" }], rows: kinds.map((r) => [BONUS_KIND[r.kind as keyof typeof BONUS_KIND], num(r.n), num(r.people), num(r.amount)]) },
    ],
  };
}

// ---------------------------------------------------------------- Tovarlar

const ENDS_SOON = 14;

async function productSection(period: Period): Promise<Section> {
  const range = sql`day between ${period.from}::date and ${period.to}::date`;
  const byValue = (visual: boolean) => rows(sql`
    select a.value as name, ${pieces} n, sum(w.revenue) revenue,
      (select coalesce(sum(greatest(s.on_hand - s.reserved, 0)), 0) from stock s join variant_values x on x.variant_id = s.variant_id where x.value_id = a.id) left_n
    from ${sold} w join product_variants v on v.id = w.variant_id join products p on p.id = v.product_id
      join variant_values vv on vv.variant_id = v.id join attribute_values a on a.id = vv.value_id join attributes t on t.id = a.attribute_id and t.is_visual = ${visual}
    where ${between(sql`w.at`, period)} group by a.id order by 2 desc, a.sort limit 60`);
  const soldPieces = async (when: Period) => { const [r] = await rows(sql`select ${pieces} n, count(distinct p.id) products from ${soldBy(when)}`); return { n: num(r!.n), products: num(r!.products) }; };
  const [now, before, list, sizes, colors, slow, [stock], ending, reasons, looked] = await Promise.all([
    soldPieces(period), soldPieces(previous(period)),
    rows(sql`
      select p.id, p.name, coalesce(x.n, 0) n, coalesce(x.revenue, 0) revenue, coalesce(x.cost, 0) cost, coalesce(g.left_n, 0) left_n, coalesce(b.back, 0) back
      from products p
        left join (select p.id, ${pieces} n, sum(w.revenue) revenue, sum(w.cost) cost from ${soldBy(period)} group by p.id) x on x.id = p.id
        left join (select v.product_id, sum(greatest(s.on_hand - s.reserved, 0)) left_n from stock s join product_variants v on v.id = s.variant_id group by 1) g on g.product_id = p.id
        left join (select v.product_id, sum(e.qty) back from exchange_items e join exchanges c on c.id = e.exchange_id and c.status = 'completed' join order_items i on i.id = e.order_item_id join product_variants v on v.id = i.variant_id
          where ${between(sql`c.completed_at`, period)} group by 1) b on b.product_id = p.id
      where x.id is not null order by x.revenue desc, p.id`),
    byValue(false), byValue(true), slowProducts(1000),
    rows(sql`select
        (select coalesce(sum(on_hand), 0) from stock) n,
        (select coalesce(sum(case when p.unit = 'piece' then b.qty_left * b.unit_cost else b.qty_left::numeric * b.unit_cost / ${scale} end), 0) from stock_batches b join product_variants v on v.id = b.variant_id join products p on p.id = v.product_id) cost,
        (select coalesce(sum(case when p.unit = 'piece' then s.on_hand * v.price else s.on_hand::numeric * v.price / ${scale} end), 0) from stock s join product_variants v on v.id = s.variant_id join products p on p.id = v.product_id) price,
        (select count(*) from product_variants v join products p on p.id = v.product_id and p.status = 'active' where v.is_active and not exists (select 1 from stock s where s.variant_id = v.id and s.on_hand > s.reserved)) gone`),
    // Oxirgi 30 kundagi tezlikda qoldiq necha kunga yetadi
    rows(sql`
      select p.id, p.name || coalesce(' (' || (select string_agg(a.value, ', ' order by t.is_visual desc, t.id) from variant_values vv join attribute_values a on a.id = vv.value_id join attributes t on t.id = a.attribute_id where vv.variant_id = x.variant_id) || ')', '') as name,
        x.n, coalesce(g.left_n, 0) left_n, floor(coalesce(g.left_n, 0) * 30.0 / x.n) days
      from (select w.variant_id, sum(w.qty) n from ${sold} w where ${between(sql`w.at`, { from: addDays(tashkentDay(), -29), to: tashkentDay() })} group by 1 having sum(w.qty) > 0) x
        join product_variants v on v.id = x.variant_id join products p on p.id = v.product_id and p.status = 'active'
        left join (select variant_id, sum(greatest(on_hand - reserved, 0)) left_n from stock group by 1) g on g.variant_id = v.id
      where coalesce(g.left_n, 0) * 30.0 / x.n < ${ENDS_SOON} order by 5, x.n desc limit 200`),
    rows(sql`select x.reason, sum(x.qty) n, count(*) filter (where x.new_variant_id is null) refunds from exchange_items x join exchanges e on e.id = x.exchange_id
      where e.status <> 'rejected' and ${between(sql`e.created_at`, period)} group by 1 order by 2 desc`),
    rows(sql`
      select p.id, p.name, sum(w.views) filter (where w.page like 'tovar:%') views, coalesce(sum(w.views) filter (where w.page like 'savatga:%'), 0) carts, coalesce(sum(w.views) filter (where w.page like 'sevimli:%'), 0) likes,
        (select count(distinct o.id) from order_items i join orders o on o.id = i.order_id join product_variants v on v.id = i.variant_id where v.product_id = p.id and o.status <> 'cancelled' and i.exchange_id is null and ${between(sql`o.created_at`, period)}) orders
      from page_views w join products p on w.page in ('tovar:' || p.id, 'savatga:' || p.id, 'sevimli:' || p.id) where ${range} group by p.id
      having sum(w.views) filter (where w.page like 'tovar:%') > 0 order by 3 desc, p.id limit 200`),
  ]);
  // ABC: savdoning 80 foizini beradigani A, keyingi 15 foizi B, qolgani C
  const whole = list.reduce((sum, r) => sum + Math.max(0, num(r.revenue)), 0);
  let passed = 0;
  const grade = (revenue: number) => { const from = share(passed, whole) ?? 100; passed += Math.max(0, revenue); return revenue <= 0 || from >= 95 ? "C" : from >= 80 ? "B" : "A"; };
  const link = (r: Record<string, unknown>) => `/boshqaruv/tovarlar/${r.id}`;
  const empty = "Bu davrda savdo bo'lmagan.";
  const values = (title: string, column: string, found: Record<string, unknown>[]): Table => ({
    title, bar: 1, empty, columns: [{ name: column, kind: "text" }, { name: "Sotilgan", kind: "count" }, { name: "Savdo", kind: "som" }, { name: "Qoldiq", kind: "count" }],
    rows: found.map((r) => [String(r.name), num(r.n), num(r.revenue), num(r.left_n)]),
  });
  return {
    kpis: [
      { name: "Sotilgan tovar", value: now.n, before: before.n, kind: "count" },
      { name: "Sotilgan tovar turi", value: now.products, before: before.products, kind: "count" },
      { name: "Ombordagi tovar", value: num(stock!.n), kind: "count", note: "Hozir, hamma do'konda" },
      { name: "Ombordagi pul", value: Math.round(num(stock!.cost)), kind: "som", note: "Olingan narxda" },
      { name: "Sotilsa, tushadigan pul", value: Math.round(num(stock!.price)), kind: "som", note: "Bugungi to'liq narxda" },
      { name: "Tugagan razmerlar", value: num(stock!.gone), kind: "count", note: "Saytda turgan tovarlarniki" },
    ],
    tables: [
      { title: "Tovarlar savdosi", bar: 2, empty, note: "A: savdoning 80 foizini beradigan tovarlar, ular hech qachon tugab qolmasin. B: keyingi 15 foiz. C: qolganlari, kamroq olib kelsa bo'ladi.",
        columns: [{ name: "Tovar", kind: "text" }, { name: "Sotilgan", kind: "count" }, { name: "Savdo", kind: "som" }, { name: "Foyda", kind: "som" }, { name: "Foyda ulushi", kind: "percent" }, { name: "Qaytgan", kind: "count" }, { name: "Qoldiq", kind: "count" }, { name: "Guruh", kind: "text" }],
        rows: list.map((r) => { const revenue = num(r.revenue), profit = revenue - num(r.cost); return [String(r.name), num(r.n), revenue, profit, share(profit, revenue), num(r.back), num(r.left_n), grade(revenue)]; }), links: list.map(link) },
      { title: "Tez orada tugaydi", empty: "Yaqin 14 kunda tugaydigan tovar yo'q.", note: "Oxirgi 30 kundagi sotuv tezligiga qarab hisoblanadi.", columns: [{ name: "Tovar", kind: "text" }, { name: "30 kunda sotilgan", kind: "count" }, { name: "Qoldiq", kind: "count" }, { name: "Necha kunga yetadi", kind: "days" }],
        rows: ending.map((r) => [String(r.name), num(r.n), num(r.left_n), num(r.days)]), links: ending.map(link) },
      values("Razmerlar", "Razmer", sizes), values("Ranglar", "Rang", colors),
      { title: "Turib qolgan tovar", empty: "30 kundan ortiq sotilmay turgan tovar yo'q.", columns: [{ name: "Tovar", kind: "text" }, { name: "Qoldiq", kind: "count" }, { name: "Sotilmagan", kind: "days" }], rows: slow.map((r) => [r.name, r.qty, r.days]), links: slow.map(link) },
      { title: "Ko'rilgan va olingan", empty: "Bu davrda tashrif bo'lmagan.", note: "Ko'p ko'rilib, kam olingan tovarning narxi, surati yoki razmerlarini tekshiring.", columns: [{ name: "Tovar", kind: "text" }, { name: "Ko'rilgan", kind: "count" }, { name: "Savatga", kind: "count" }, { name: "Sevimli", kind: "count" }, { name: "Buyurtmalar", kind: "count" }, { name: "Olgan ulushi", kind: "percent" }],
        rows: looked.map((r) => [String(r.name), num(r.views), num(r.carts), num(r.likes), num(r.orders), num(r.orders) > num(r.views) ? null : share(num(r.orders), num(r.views))]), links: looked.map(link) },
      { title: "Nega qaytarishgan", empty: "Bu davrda qaytarilgan tovar yo'q.", columns: [{ name: "Sababi", kind: "word" }, { name: "Tovarlar", kind: "count" }, { name: "Puli qaytarilgan", kind: "count" }], rows: reasons.map((r) => [String(r.reason), num(r.n), num(r.refunds)]) },
    ],
  };
}

// ---------------------------------------------------------------- Mijozlar

const ASLEEP = 60;

async function customerSection(period: Period): Promise<Section> {
  const bought = sql`(select o.customer_id, o.id, (o.items_total - o.promo_discount - o.bonus_used) as items_total, o.status_at, o.zone_id, row_number() over (partition by o.customer_id order by o.status_at, o.id) nth from orders o where o.status = 'delivered')`;
  const summary = async (when: Period) => {
    const [r] = await rows(sql`select count(distinct customer_id) buyers, count(distinct customer_id) filter (where nth = 1) fresh, coalesce(sum(items_total), 0) revenue,
      count(*) orders, coalesce(sum(items_total) filter (where nth > 1), 0) again from ${bought} b where ${between(sql`b.status_at`, when)}`);
    return { buyers: num(r!.buyers), fresh: num(r!.fresh), revenue: num(r!.revenue), orders: num(r!.orders), again: num(r!.again) };
  };
  const [now, before, top, times, zones, asleep] = await Promise.all([
    summary(period), summary(previous(period)),
    rows(sql`select c.id, coalesce(nullif(c.name, ''), c.phone) as name, count(*) n, sum(b.items_total) spent, max(b.status_at) last,
        (select count(*) from orders o where o.customer_id = c.id and o.status = 'delivered') total
      from ${bought} b join customers c on c.id = b.customer_id where ${between(sql`b.status_at`, period)} group by c.id order by 4 desc, c.id limit 500`),
    rows(sql`select least(n, 6) as times, count(*) people, sum(spent) spent from (select customer_id, count(*) n, sum(items_total) spent from ${bought} b group by 1) x group by 1 order by 1`),
    rows(sql`select z.name, count(*) n, count(distinct b.customer_id) people, sum(b.items_total) revenue from ${bought} b left join delivery_zones z on z.id = b.zone_id where ${between(sql`b.status_at`, period)} group by 1 order by 4 desc`),
    rows(sql`select c.id, coalesce(nullif(c.name, ''), c.phone) as name, count(*) n, sum(b.items_total) spent, floor(extract(epoch from now() - max(b.status_at)) / 86400) days
      from ${bought} b join customers c on c.id = b.customer_id group by c.id having max(b.status_at) < now() - make_interval(days => ${ASLEEP}) order by 4 desc, c.id limit 500`),
  ]);
  const link = (r: Record<string, unknown>) => `/boshqaruv/mijozlar/${r.id}`;
  const empty = "Bu davrda savdo bo'lmagan.";
  return {
    kpis: [
      { name: "Xarid qilgan mijoz", value: now.buyers, before: before.buyers, kind: "count" },
      { name: "Yangi mijoz", value: now.fresh, before: before.fresh, kind: "count", note: "Birinchi xaridi shu davrda" },
      { name: "Qayta kelgan mijoz", value: share(now.buyers - now.fresh, now.buyers), before: share(before.buyers - before.fresh, before.buyers), kind: "percent", note: "Xarid qilganlardan" },
      { name: "Bitta mijozning xaridi", value: per(now.revenue, now.buyers), before: per(before.revenue, before.buyers), kind: "som" },
      { name: "Qayta xaridlar savdosi", value: now.again, before: before.again, kind: "som" },
    ],
    tables: [
      { title: "Eng ko'p xarid qilganlar", bar: 2, empty, columns: [{ name: "Mijoz", kind: "text" }, { name: "Xaridlar", kind: "count" }, { name: "Olgan tovarlari", kind: "som" }, { name: "Hamma vaqtdagi xaridlar", kind: "count" }], rows: top.map((r) => [String(r.name), num(r.n), num(r.spent), num(r.total)]), links: top.map(link) },
      { title: "Necha marta xarid qilishgan", bar: 1, empty: "Hali topshirilgan buyurtma yo'q.", note: "Hamma vaqt uchun.", columns: [{ name: "Xaridlar", kind: "word" }, { name: "Mijozlar", kind: "count" }, { name: "Savdo", kind: "som" }], rows: times.map((r) => [num(r.times) >= 6 ? "6 marta va ko'p" : `${num(r.times)} marta`, num(r.people), num(r.spent)]) },
      { title: "Hududlar", bar: 3, empty, columns: [{ name: "Hudud", kind: "word" }, { name: "Mijozlar", kind: "count" }, { name: "Xaridlar", kind: "count" }, { name: "Savdo", kind: "som" }], rows: zones.map((r) => [r.name === null ? "Do'kondan olib ketgan" : String(r.name), num(r.people), num(r.n), num(r.revenue)]) },
      { title: "Anchadan beri kelmaganlar", empty: "60 kundan beri kelmagan mijoz yo'q.", note: "Oxirgi xaridiga 60 kundan oshgan mijozlar. Yangi to'plam yoki chegirma haqida xabar berish uchun.", columns: [{ name: "Mijoz", kind: "text" }, { name: "Xaridlar", kind: "count" }, { name: "Olgan tovarlari", kind: "som" }, { name: "Kelmagan", kind: "days" }], rows: asleep.map((r) => [String(r.name), num(r.n), num(r.spent), num(r.days)]), links: asleep.map(link) },
    ],
  };
}

// ---------------------------------------------------------------- Xodimlar

async function staffSection(period: Period): Promise<Section> {
  const signs = sql.join(SIGN_ACTIONS.map((x) => sql`${x}`), sql`, `);
  const [people, confirms, sales, list, deeds, reactions] = await Promise.all([
    staffResults(period),
    rows(sql`select s.id, s.full_name as name, count(*) n, avg(extract(epoch from e.created_at - o.created_at) / 60) minutes, count(*) filter (where o.status = 'cancelled') cancelled, coalesce(sum(o.items_total - o.promo_discount - o.bonus_used) filter (where o.status = 'delivered'), 0) revenue
      from order_events e join orders o on o.id = e.order_id join staff s on s.id = e.staff_id where e.status = 'confirmed' and ${between(sql`e.created_at`, period)} group by s.id order by 3 desc`),
    breakdown(period, {}, ["seller"]), names(),
    rows(sql`select s.id, s.full_name as name, x.action, x.entity, x.n from (
        select a.staff_id, a.action, min(a.entity) entity, count(*) n from audit_log a where a.action not in (${signs}) and ${between(sql`a.created_at`, period)} group by 1, 2
        union all select e.staff_id, 'order:' || e.status, 'order', count(distinct e.order_id) from order_events e where ${between(sql`e.created_at`, period)}
          and not exists (select 1 from order_events b where b.order_id = e.order_id and b.status = e.status and b.id < e.id) group by 1, 2
      ) x join staff s on s.id = x.staff_id order by s.full_name, x.n desc`),
    Promise.all([period, previous(period)].map(async (when) => {
      const [r] = await rows(sql`select avg(extract(epoch from e.created_at - o.created_at) / 60) minutes, count(*) n from order_events e join orders o on o.id = e.order_id where e.status = 'confirmed' and ${between(sql`e.created_at`, when)}`);
      return { minutes: r!.minutes === null ? null : Math.round(num(r!.minutes)), n: num(r!.n) };
    })),
  ]);
  return {
    kpis: [
      { name: "Tasdiqlangan buyurtma", value: reactions[0]!.n, before: reactions[1]!.n, kind: "count" },
      { name: "Tasdiqlash vaqti", value: reactions[0]!.minutes, before: reactions[1]!.minutes, kind: "minutes", lessIsBetter: true, note: "Buyurtma tushganidan tasdiqlanguncha, o'rtacha" },
    ],
    tables: [
      { title: "Xodimlar ishi", bar: 3, empty: "Xodim yo'q.", columns: [{ name: "Xodim", kind: "text" }, { name: "Lavozimi", kind: "word" }, { name: "Kirgan", kind: "count" }, { name: "Buyurtma bilan ishlagan", kind: "count" }, { name: "Topshirgan", kind: "count" }, { name: "Qoldiq amallari", kind: "count" }, { name: "O'zgarishlar", kind: "count" }],
        rows: people.map((r) => [r.name, STAFF_ROLE[r.role as StaffRole], r.signIns, r.orders, r.delivered, r.stock, r.changes]), links: people.map((r) => `/boshqaruv/tarix?kim=${r.id}`) },
      { title: "Buyurtmani kim tasdiqlagan", bar: 1, empty: "Bu davrda buyurtma tasdiqlanmagan.", columns: [{ name: "Xodim", kind: "text" }, { name: "Tasdiqlagan", kind: "count" }, { name: "O'rtacha vaqt", kind: "minutes" }, { name: "Keyin bekor bo'lgan", kind: "count" }, { name: "Topshirilganlar savdosi", kind: "som" }],
        rows: confirms.map((r) => [String(r.name), num(r.n), Math.round(num(r.minutes)), num(r.cancelled), num(r.revenue)]), links: confirms.map((r) => `/boshqaruv/tarix?kim=${r.id}`) },
      { title: "Kim qancha sotdi", bar: 2, empty: "Bu davrda savdo bo'lmagan.", note: SELLER_NOTE, columns: [{ name: "Xodim", kind: "word" }, ...SOLD, { name: "Buyurtmalar", kind: "count" }], rows: sorted(sales("seller"), "savdo").map((r) => [sellerName(list, r.seller), ...soldCells(r), r.orders]) },
      { title: "Kim nima qildi", empty: "Bu davrda ish yozilmagan.", note: "Xodim nomini bossangiz, har bir ishi vaqti bilan ochiladi.", columns: [{ name: "Xodim", kind: "text" }, { name: "Bo'lim", kind: "word" }, { name: "Nima qildi", kind: "word" }, { name: "Necha marta", kind: "count" }],
        rows: deeds.map((r) => { const action = String(r.action); return [String(r.name), ENTITY[r.entity as keyof typeof ENTITY] ?? null, action.startsWith("order:") ? ORDER_ACTION[action.slice(6)]! : ACTION[action] ?? action, num(r.n)]; }), links: deeds.map((r) => `/boshqaruv/tarix?kim=${r.id}`) },
    ],
  };
}

// ---------------------------------------------------------------- Yetkazish

async function deliverySection(period: Period): Promise<Section> {
  const summary = async (when: Period) => {
    const [r] = await rows(sql`select count(*) filter (where e.status = 'delivered') delivered, count(*) filter (where e.status = 'failed') failed,
        avg(extract(epoch from e.created_at - o.created_at) / 60) filter (where e.status = 'delivered') minutes
      from order_events e join orders o on o.id = e.order_id where o.delivery_type = 'delivery' and e.status in ('delivered', 'failed') and e.note not like 'Qaytgan tovar%' and ${between(sql`e.created_at`, when)}`);
    return { delivered: num(r!.delivered), failed: num(r!.failed), minutes: r!.minutes === null ? null : Math.round(num(r!.minutes)) };
  };
  const step = (name: string, from: string[], to: string[]) => rows(sql`
    select avg(m) minutes, count(*) n from (
      select extract(epoch from min(b.created_at) - (${from.includes("new") ? sql`o.created_at` : sql`(select min(a.created_at) from order_events a where a.order_id = o.id and a.status::text in (${sql.join(from.map((s) => sql`${s}`), sql`, `)}))`})) / 60 m
      from orders o join order_events b on b.order_id = o.id and b.status::text in (${sql.join(to.map((s) => sql`${s}`), sql`, `)})
      group by o.id having ${between(sql`min(b.created_at)`, period)}) x where m is not null`).then(([r]) => [name, r!.minutes === null ? null : Math.round(num(r!.minutes)), num(r!.n)]);
  const [now, before, couriers, zones, steps, failed, cancelled] = await Promise.all([
    summary(period), summary(previous(period)), courierResults(period),
    rows(sql`select z.name, count(*) n, count(*) filter (where o.status = 'delivered') delivered, count(*) filter (where o.status = 'cancelled') cancelled, coalesce(sum(o.items_total - o.promo_discount - o.bonus_used) filter (where o.status = 'delivered'), 0) revenue, coalesce(sum(o.delivery_price) filter (where o.status = 'delivered'), 0) fee
      from orders o join delivery_zones z on z.id = o.zone_id where ${between(sql`o.created_at`, period)} group by z.id order by 2 desc, z.sort`),
    Promise.all([step("Tushganidan tasdiqlanguncha", ["new"], ["confirmed"]), step("Tasdiqlangandan yig'ilguncha", ["confirmed"], ["picked"]), step("Yig'ilgandan kuryer olib ketguncha", ["picked"], ["in_transit"]), step("Kuryer olganidan topshirilguncha", ["in_transit"], ["delivered"])]),
    failReasons(period, 50),
    rows(sql`select e.note as reason, count(*) n from order_events e where e.status = 'cancelled' and e.note <> '' and ${between(sql`e.created_at`, period)} group by 1 order by 2 desc, 1 limit 50`),
  ]);
  const reasonColumns: Column[] = [{ name: "Sababi", kind: "word" }, { name: "Buyurtmalar", kind: "count" }];
  return {
    kpis: [
      { name: "Yetkazilgan buyurtma", value: now.delivered, before: before.delivered, kind: "count" },
      { name: "Topshirilmagani", value: share(now.failed, now.delivered + now.failed), before: share(before.failed, before.delivered + before.failed), kind: "percent", lessIsBetter: true, note: "Kuryer borgan safarlardan" },
      { name: "Buyurtmadan eshikkacha", value: now.minutes, before: before.minutes, kind: "minutes", lessIsBetter: true, note: "O'rtacha vaqt" },
    ],
    tables: [
      { title: "Qaysi qadam ko'p vaqt oladi", bar: 1, empty: "Bu davrda yetkazish bo'lmagan.", columns: [{ name: "Qadam", kind: "word" }, { name: "O'rtacha vaqt", kind: "minutes" }, { name: "Buyurtmalar", kind: "count" }], rows: steps.some((s) => s[2]) ? steps : [] },
      { title: "Kuryerlar", bar: 1, empty: "Bu davrda yetkazish bo'lmagan.", columns: [{ name: "Kuryer", kind: "text" }, { name: "Topshirdi", kind: "count" }, { name: "Bo'lmadi", kind: "count" }, { name: "O'rtacha vaqt", kind: "minutes" }], rows: couriers.map((c) => [c.name, c.delivered, c.failed, c.minutes]) },
      { title: "Hududlar", bar: 1, empty: "Bu davrda yetkazish bo'lmagan.", columns: [{ name: "Hudud", kind: "text" }, { name: "Buyurtmalar", kind: "count" }, { name: "Topshirilgan", kind: "count" }, { name: "Bekor qilingan", kind: "count" }, { name: "Savdo", kind: "som" }, { name: "Yetkazish puli", kind: "som" }], rows: zones.map((r) => [String(r.name), num(r.n), num(r.delivered), num(r.cancelled), num(r.revenue), num(r.fee)]) },
      { title: "Nega topshirilmadi", empty: "Bu davrda topshirilmagan buyurtma yo'q.", columns: reasonColumns, rows: failed.map((r) => [r.reason, r.n]) },
      { title: "Nega bekor qilindi", empty: "Bu davrda bekor qilingan buyurtma yo'q.", columns: reasonColumns, rows: cancelled.map((r) => [String(r.reason), num(r.n)]) },
    ],
  };
}

// ---------------------------------------------------------------- Reklama va sayt

async function adSection(period: Period): Promise<Section> {
  const [now, before, ads] = await Promise.all([
    visitReport(period), visitReport(previous(period)),
    rows(sql`select a.id, a.name, a.channel, a.spend,
        (select count(*) from ad_visits x where x.ad_link_id = a.id and ${between(sql`x.created_at`, period)}) visits,
        (select count(*) from orders o where o.ad_link_id = a.id and o.status <> 'cancelled' and ${between(sql`o.created_at`, period)}) orders,
        (select coalesce(sum(i.line_total - i.promo_off - i.bonus_off), 0) from orders o join order_items i on i.order_id = o.id and i.exchange_id is null where o.ad_link_id = a.id and o.status = 'delivered' and ${between(sql`o.status_at`, period)}) revenue,
        (select coalesce(sum(i.line_total - i.promo_off - i.bonus_off - coalesce(i.cost_total, 0)), 0) from orders o join order_items i on i.order_id = o.id and i.exchange_id is null where o.ad_link_id = a.id and o.status = 'delivered') profit
      from ad_links a order by revenue desc, a.id desc`),
  ]);
  const steps: [string, number][] = [["Saytga kirgan", now.visitors], ["Tovar sahifasini ochgan", now.steps.product], ["Savatga qo'shgan", now.steps.cart], ["Buyurtma sahifasiga o'tgan", now.steps.checkout], ["Buyurtma bergan", now.steps.ordered]];
  const empty = "Bu davrda tashrif bo'lmagan.";
  return {
    kpis: [
      { name: "Tashriflar", value: now.visitors, before: before.visitors, kind: "count", note: "Bir odam bir kunda bir marta sanaladi" },
      { name: "Buyurtma bergan", value: share(now.steps.ordered, now.visitors), before: share(before.steps.ordered, before.visitors), kind: "percent", note: "Tashriflardan" },
      { name: "Ochilgan sahifalar", value: now.pages, before: before.pages, kind: "count" },
    ],
    tables: [
      { title: "Reklama havolalari", bar: 4, empty: "Hali reklama havolasi yo'q.", note: "Sarf va foyda havola ochilgan kundan beri, qolgani shu davrda. Foyda sarfdan ko'p bo'lsa, reklama o'zini oqlagan.",
        columns: [{ name: "Reklama", kind: "text" }, { name: "Qayerda", kind: "word" }, { name: "Tashriflar", kind: "count" }, { name: "Buyurtmalar", kind: "count" }, { name: "Savdo", kind: "som" }, { name: "Foyda", kind: "som" }, { name: "Sarf", kind: "som" }, { name: "Sof natija", kind: "som" }],
        rows: ads.map((r) => [String(r.name), String(r.channel), num(r.visits), num(r.orders), num(r.revenue), num(r.profit), num(r.spend), num(r.profit) - num(r.spend)]) },
      { title: "Ko'rishdan buyurtmagacha", bar: 1, empty, columns: [{ name: "Qadam", kind: "word" }, { name: "Odam", kind: "count" }, { name: "Kirganlardan", kind: "percent" }], rows: now.visitors ? steps.map(([name, n]) => [name, n, share(n, now.visitors)]) : [] },
      { title: "Qayerdan kelgan", bar: 1, empty, columns: [{ name: "Qayerdan", kind: "word" }, { name: "Tashriflar", kind: "count" }, { name: "Buyurtma bergan", kind: "count" }, { name: "Olgan ulushi", kind: "percent" }], rows: now.sources.map((s) => [s.name, s.value, s.ordered, share(s.ordered, s.value)]) },
      { title: "Qidirilgan so'zlar", bar: 1, empty: "Hali hech kim qidirmagan.", columns: [{ name: "So'z", kind: "text" }, { name: "Qidirilgan", kind: "count" }, { name: "Topilmagan", kind: "count" }], rows: now.words.map((w) => [w.query, w.times, w.missed]) },
    ],
  };
}

const BUILD: Record<SectionId, (period: Period, filter: Filter) => Promise<Section>> = { savdo: salesSection, qayerda: whereSection, tovarlar: productSection, mijozlar: customerSection, xodimlar: staffSection, yetkazish: deliverySection, reklama: adSection, bonus: bonusSection };
export const buildSection = (id: SectionId, period: Period, filter: Filter = { tartib: "soni" }) => BUILD[id](period, filter);

/** Olingan narx yoki foydani ko'rsatadigan ustun va ko'rsatkichlar. Yangi shunday ustun qo'shilsa, shu yerga ham yoziladi */
const COST = ["Foyda", "Foyda ulushi", "Sof natija", "Ombordagi pul", "Chegirmasiz foyda"];

/** Xodimga ruxsat berilgan ko'rinishi: olingan narxni ko'rmaydiganga foyda ustunlari umuman yuborilmaydi */
export async function sectionFor(actor: Actor, id: SectionId, period: Period, filter?: Filter): Promise<Section> {
  const section = await buildSection(id, period, filter?.tartib === "foyda" && !can(actor, "tannarx") ? { ...filter, tartib: "soni" } : filter);
  if (can(actor, "tannarx")) return section;
  return {
    kpis: section.kpis.filter((k) => !COST.includes(k.name)),
    // Kunlik chizmada tannarx bor, u brauzerga ketmasin
    days: section.days?.map((d) => ({ ...d, cost: 0 })),
    tables: section.tables.map((t) => {
      const keep = t.columns.map((c) => !COST.includes(c.name)), bar = t.bar !== undefined && keep[t.bar] ? keep.slice(0, t.bar).filter(Boolean).length : undefined;
      return { ...t, bar, columns: t.columns.filter((_, i) => keep[i]), rows: t.rows.map((r) => r.filter((_, i) => keep[i])) };
    }),
  };
}
