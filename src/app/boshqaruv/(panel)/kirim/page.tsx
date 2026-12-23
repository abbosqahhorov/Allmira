import { asc, desc, eq, sql } from "drizzle-orm";
import { ReceiptForm } from "@/components/admin/receipt-form";
import { db } from "@/db";
import { receipts, stores, suppliers } from "@/db/schema";
import { formatDay, formatSom, tashkentDay } from "@/lib/format";
import { listVariants } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Kirim" };

export default async function ReceiptPage() {
  await requireStaff("owner");
  const [activeStores, variants, supplierRows, latest] = await Promise.all([
    getStores(),
    listVariants(),
    db.select({ name: suppliers.name }).from(suppliers).orderBy(asc(suppliers.name)),
    db
      .select({
        id: receipts.id, receivedOn: receipts.receivedOn, store: stores.name, supplier: suppliers.name,
        qty: sql<number>`(select coalesce(sum(b.qty), 0) from stock_batches b where b.receipt_id = ${receipts.id})`.mapWith(Number),
        cost: sql<number>`(select coalesce(sum(b.qty * b.unit_cost), 0) from stock_batches b where b.receipt_id = ${receipts.id})`.mapWith(Number),
      })
      .from(receipts)
      .innerJoin(stores, eq(stores.id, receipts.storeId))
      .leftJoin(suppliers, eq(suppliers.id, receipts.supplierId))
      .orderBy(desc(receipts.id))
      .limit(20),
  ]);
  return (
    <>
      <h1>Kirim</h1>
      <ReceiptForm stores={activeStores} variants={variants} suppliers={supplierRows.map((s) => s.name)} today={tashkentDay()} />
      <h2>Oxirgi kirimlar</h2>
      <table className="table cards">
        <thead><tr><th>Kirim</th><th>Do'kon</th><th>Yetkazib beruvchi</th><th className="number">Soni</th><th className="number">Olingan narxi jami</th></tr></thead>
        <tbody>
          {latest.map((r) => (
            <tr key={r.id}><td>№ {r.id}, {formatDay(r.receivedOn)}</td><td data-label="Do'kon">{r.store}</td><td data-label="Yetkazib beruvchi">{r.supplier ?? "Yozilmagan"}</td><td data-label="Soni" className="number">{r.qty}</td><td data-label="Jami" className="number">{formatSom(r.cost)}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
