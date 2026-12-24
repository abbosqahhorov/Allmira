import Link from "next/link";
import { Kpis, Meter } from "@/components/admin/charts";
import { OrderTable } from "@/components/admin/order-table";
import { formatDuration } from "@/lib/format";
import { countByStatus, listOrders } from "@/server/admin-orders";
import { courierResults, failReasons, lastDays } from "@/server/reports";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yetkazish nazorati") });

export default async function DeliveryPage() {
  const t = await getT();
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
      <div className="page-head"><h1>{t("Yetkazish nazorati")}</h1><Link className="button soft" href="/boshqaruv/kassa">{t("Kuryerlardagi pul")}</Link></div>
      <Kpis items={[
        { name: t("Hozir yo'lda"), value: t("{n} ta", { n: counts.in_transit ?? 0 }), note: t("Kuryerlar olib ketgan") },
        { name: t("O'rtacha vaqt"), value: timed.length ? t.say(formatDuration(average)) : t("Hali yo'q"), note: t("Kuryer olganidan topshirilguncha, 30 kun") },
        { name: t("Topshirilmagan"), value: t("{n} ta", { n: counts.failed ?? 0 }), note: t("Qayta yuborish kerak"), bad: Boolean(counts.failed) },
      ]} />
      <section className="panel flush"><div className="panel-head"><h2>{t("Yetkazilayotganlar")}</h2></div><OrderTable orders={orders} empty={t("Yo'lda buyurtma yo'q")} /></section>
      <div className="halves">
        <section className="panel">
          <h2>{t("Kuryerlar, 30 kun")}</h2>
          {couriers.length ? (
            <table className="table flat">
              <thead><tr><th>{t("Kuryer")}</th><th className="number">{t("Topshirdi")}</th><th className="number">{t("Bo'lmadi")}</th><th className="number">{t("O'rtacha vaqt")}</th></tr></thead>
              <tbody>{couriers.map((c) => <tr key={c.name}><td><b>{c.name}</b></td><td className="number">{t("{n} ta", { n: c.delivered })}</td><td className="number">{t("{n} ta", { n: c.failed })}</td><td className="number">{t.say(formatDuration(c.minutes))}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">{t("Hali yetkazilgan buyurtma yo'q.")}</p>}
        </section>
        <section className="panel"><h2>{t("Nega topshirilmadi, 30 kun")}</h2><Meter rows={reasons.map((r) => ({ name: t.say(r.reason), value: r.n }))} format={(n) => t("{n} ta", { n })} empty={t("Topshirilmagan buyurtma bo'lmagan.")} /></section>
      </div>
    </>
  );
}
