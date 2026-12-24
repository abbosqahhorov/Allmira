import { asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, productVariants, receipts, staff, stockBatches, stores, suppliers } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalizePhone, tashkentDay } from "@/lib/format";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { isUniqueViolation, requireOwner } from "./products";
import { audit } from "./staff-auth";
import { variantImage, variantLabel } from "./variants";

const cost = sql`round(b.qty * b.unit_cost::numeric / case p.unit when 'gram' then 1000 when 'cm' then 100 else 1 end)`;
/** Partiyalar tovar birligi bilan. Narx gramm va santimetrda kilogramm va metr uchun yozilgan */
const batchesOf = sql`stock_batches b join product_variants v on v.id = b.variant_id join products p on p.id = v.product_id`;

/** Boshqa do'konga ko'chirilgan qismi ham shu kirimdan qolgan hisoblanadi */
const leftOf = (roots: ReturnType<typeof sql>) => sql<number>`(
  with recursive chain(id) as (
    select b.id from stock_batches b where ${roots}
    union all select c.id from stock_batches c join chain on c.source_batch_id = chain.id
  ) select coalesce(sum(s.qty_left), 0) from stock_batches s join chain on chain.id = s.id)`.mapWith(Number);

export const listReceipts = (filter: { supplierId?: number } = {}, limit = 100) =>
  db
    .select({
      id: receipts.id, receivedOn: receipts.receivedOn, store: stores.name, supplier: suppliers.name, supplierId: receipts.supplierId,
      items: sql<string | null>`(select string_agg(distinct p.name, ', ') from ${batchesOf} where b.receipt_id = receipts.id)`,
      qty: sql<number>`(select coalesce(sum(b.qty), 0) from stock_batches b where b.receipt_id = receipts.id)`.mapWith(Number),
      cost: sql<number>`(select coalesce(sum(${cost}), 0) from ${batchesOf} where b.receipt_id = receipts.id)`.mapWith(Number),
      left: leftOf(sql`b.receipt_id = receipts.id`),
    })
    .from(receipts)
    .innerJoin(stores, eq(stores.id, receipts.storeId))
    .leftJoin(suppliers, eq(suppliers.id, receipts.supplierId))
    .where(filter.supplierId ? eq(receipts.supplierId, filter.supplierId) : undefined)
    .orderBy(desc(receipts.receivedOn), desc(receipts.id))
    .limit(limit);

export async function receiptTotals() {
  const month = `${tashkentDay().slice(0, 8)}01`;
  const result = await db.execute<{ month_qty: string; month_cost: string; left_qty: string; left_cost: string; oldest: string | null; oldest_name: string | null }>(sql`
    select (select coalesce(sum(b.qty), 0) from ${batchesOf} join receipts r on r.id = b.receipt_id where r.received_on >= ${month}::date) month_qty,
      (select coalesce(sum(${cost}), 0) from ${batchesOf} join receipts r on r.id = b.receipt_id where r.received_on >= ${month}::date) month_cost,
      (select coalesce(sum(b.qty_left), 0) from stock_batches b) left_qty,
      (select coalesce(sum(round(b.qty_left * b.unit_cost::numeric / case p.unit when 'gram' then 1000 when 'cm' then 100 else 1 end)), 0) from ${batchesOf}) left_cost,
      o.days oldest, o.name oldest_name
    from (select 1) one left join (
      select floor(extract(epoch from now() - b.received_at) / 86400) days, p.name from ${batchesOf} where b.qty_left > 0 order by b.received_at, b.id limit 1
    ) o on true`);
  const row = result.rows[0]!;
  return {
    monthQty: Number(row.month_qty), monthCost: Number(row.month_cost), leftQty: Number(row.left_qty), leftCost: Number(row.left_cost),
    oldest: row.oldest === null ? null : { days: Math.max(0, Number(row.oldest)), name: row.oldest_name! },
  };
}

export async function getReceipt(id: number) {
  const [head] = await db
    .select({ r: receipts, store: stores.name, supplier: suppliers.name, staff: staff.fullName })
    .from(receipts)
    .innerJoin(stores, eq(stores.id, receipts.storeId))
    .leftJoin(suppliers, eq(suppliers.id, receipts.supplierId))
    .leftJoin(staff, eq(staff.id, receipts.staffId))
    .where(eq(receipts.id, id));
  if (!head) return null;
  const lines = await db
    .select({
      id: stockBatches.id, variantId: stockBatches.variantId, qty: stockBatches.qty, unitCost: stockBatches.unitCost, unit: products.unit,
      productId: products.id, name: products.name, label: variantLabel, image: variantImage,
      left: leftOf(sql`b.id = ${stockBatches.id}`),
    })
    .from(stockBatches)
    .innerJoin(productVariants, eq(productVariants.id, stockBatches.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(stockBatches.receiptId, id))
    .orderBy(asc(products.name), asc(productVariants.sort), asc(stockBatches.id));
  return { ...head.r, store: head.store, supplier: head.supplier, staff: head.staff, lines };
}

// ---------------------------------------------------------------- Yetkazib beruvchilar

export const listSuppliers = () =>
  db
    .select({
      s: suppliers,
      receipts: sql<number>`(select count(*) from receipts r where r.supplier_id = suppliers.id)`.mapWith(Number),
      last: sql<string | null>`(select max(r.received_on)::text from receipts r where r.supplier_id = suppliers.id)`,
      cost: sql<number>`(select coalesce(sum(${cost}), 0) from ${batchesOf} join receipts r on r.id = b.receipt_id where r.supplier_id = suppliers.id)`.mapWith(Number),
      gives: sql<string | null>`(select string_agg(distinct c.name, ', ') from ${batchesOf} join categories c on c.id = p.category_id join receipts r on r.id = b.receipt_id where r.supplier_id = suppliers.id)`,
    })
    .from(suppliers)
    .orderBy(asc(suppliers.name));

const supplierSchema = z.object({
  name: z.string().trim().min(2, "Nomini yozing").max(120),
  phone: z.string().trim().transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (value && !phone) ctx.addIssue({ code: "custom", message: "Telefonni to'liq yozing: +998 90 123 45 67" });
    return phone ?? "";
  }),
  note: z.string().trim().max(500),
});

export async function saveSupplier(actor: Actor, id: number | null, raw: z.input<typeof supplierSchema>) {
  requireOwner(actor);
  const input = supplierSchema.parse(raw);
  const [before] = id ? await db.select().from(suppliers).where(eq(suppliers.id, id)) : [];
  const rows = await (id
    ? db.update(suppliers).set(input).where(eq(suppliers.id, id)).returning({ id: suppliers.id })
    : db.insert(suppliers).values(input).returning({ id: suppliers.id })
  ).catch((error: unknown) => { throw isUniqueViolation(error) ? new UserError("Bu yetkazib beruvchi ro'yxatda bor") : error; });
  if (!rows.length) throw new UserError("Yetkazib beruvchi topilmadi");
  await audit(db, actor.id, "supplier_saved", "supplier", rows[0]!.id, { name: input.name, ...withChanges(changed(before, input, { name: "Nomi", phone: "Telefon", note: "Izoh" })) });
}
