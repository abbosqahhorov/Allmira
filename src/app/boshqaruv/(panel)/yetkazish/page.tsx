import Link from "next/link";
import { Kpis, Meter } from "@/components/admin/charts";
import { OrderTable } from "@/components/admin/order-table";
import { formatDuration } from "@/lib/format";
import { countByStatus, listOrders } from "@/server/admin-orders";
import { courierResults, failReasons, lastDays } from "@/server/reports";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Yetkazish nazorati" };

export default async function DeliveryPage() {
  const actor = await requireStaff("owner", "operator");
  const month = lastDays(30);
  const [orders, counts, couriers, reasons] = await Promise.all([
    listOrders(actor, { statuses: ["picked", "in_transit", "failed"], deliveryOnly: true }), countByStatus(actor), courierResults(month), failReasons(month),
  ]);
  const done = couriers.reduce((n, c) => n + c.delivered, 0);
  const timed = couriers.filter((c) => c.minutes !== null);
  const average = done ? Math.round(timed.reduce((sum, c) => sum + c.minutes! * c.delivered, 0) / Math.max(1, timed.reduce((n, c) => n + c.delivered, 0))) : null;
  return (
    <>
      <div className="page-head"><h1>Yetkazish nazorati</h1><Link className="button soft" href="/boshqaruv/kassa">Kuryerlardagi pul</Link></div>
      <Kpis items={[
        { name: "Hozir yo'lda", value: `${counts.in_transit ?? 0} ta`, note: "Kuryerlar olib ketgan" },
        { name: "O'rtacha vaqt", value: timed.length ? formatDuration(average) : "Hali yo'q", note: "Kuryer olganidan topshirilguncha, 30 kun" },
        { name: "Topshirilmagan", value: `${counts.failed ?? 0} ta`, note: "Qayta yuborish kerak", bad: Boolean(counts.failed) },
      ]} />
      <section className="panel flush"><div className="panel-head"><h2>Yetkazilayotganlar</h2></div><OrderTable orders={orders} empty="Yo'lda buyurtma yo'q" /></section>
      <div className="halves">
        <section className="panel">
          <h2>Kuryerlar, 30 kun</h2>
          {couriers.length ? (
            <table className="table flat">
              <thead><tr><th>Kuryer</th><th className="number">Topshirdi</th><th className="number">Bo'lmadi</th><th className="number">O'rtacha vaqt</th></tr></thead>
              <tbody>{couriers.map((c) => <tr key={c.name}><td><b>{c.name}</b></td><td className="number">{c.delivered} ta</td><td className="number">{c.failed} ta</td><td className="number">{formatDuration(c.minutes)}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">Hali yetkazilgan buyurtma yo'q.</p>}
        </section>
        <section className="panel"><h2>Nega topshirilmadi, 30 kun</h2><Meter rows={reasons.map((r) => ({ name: r.reason, value: r.n }))} unit=" ta" empty="Topshirilmagan buyurtma bo'lmagan." /></section>
      </div>
    </>
  );
}
