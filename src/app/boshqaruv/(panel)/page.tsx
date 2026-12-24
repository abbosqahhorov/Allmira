import Link from "next/link";
import { AttentionList, DayBars, Kpis } from "@/components/admin/charts";
import { OrderTable } from "@/components/admin/order-table";
import { Icon } from "@/components/icon";
import { formatNumber, ORDER_STATUS, tashkentDay, weekday, type OrderStatus } from "@/lib/format";
import { countByStatus, listOrders, OPEN_STATUSES } from "@/server/admin-orders";
import { can, isManager } from "@/server/actor";
import { getAttention } from "@/server/attention";
import { courierOwes, listCourierCash } from "@/server/cash";
import { lastDays, salesByDay } from "@/server/reports";
import { requireStaff } from "@/server/session";
import { getT, type StaffT } from "@/server/staff-i18n";

const FLOW: OrderStatus[] = ["new", "confirmed", "picked", "in_transit", "ready"];

/** Kechagi bilan solishtirish. Kecha savdo bo'lmagan bo'lsa, foiz chiqmaydi */
function compare(t: StaffT, now: number, before: number) {
  if (!before) return "";
  const percent = Math.round((now / before - 1) * 100);
  return percent ? (percent > 0 ? t("kechagidan {percent}% ko'p", { percent }) : t("kechagidan {percent}% kam", { percent: -percent })) : t("kechagidek");
}

export default async function DashboardPage() {
  const t = await getT();
  const actor = await requireStaff();
  const manager = isManager(actor), courier = actor.role === "courier";
  const [counts, attention, orders, days, cash, own] = await Promise.all([
    countByStatus(actor), getAttention(actor), listOrders(actor, manager ? {} : { statuses: OPEN_STATUSES }, manager ? 8 : 50),
    manager ? salesByDay(lastDays(7)) : [], manager ? listCourierCash() : [], courier ? courierOwes(actor.id) : 0,
  ]);
  const today = days.at(-1), yesterday = days.at(-2);
  const day = tashkentDay();
  return (
    <>
      <div className="page-head">
        <h1>{courier ? t("Bugungi yo'lim") : t("Kunlik holat")}</h1>
        <div className="buttons"><span className="muted">{t.say(weekday(day))}, {t.day(day)}</span>{can(actor, "buyurtma_ochish") && <Link className="button" href="/boshqaruv/buyurtmalar/yangi">{t("Yangi buyurtma")}</Link>}</div>
      </div>
      <div className="flow">
        {FLOW.filter((s) => !courier || s === "picked" || s === "in_transit").map((s) => (
          <Link key={s} href={`/boshqaruv/buyurtmalar?holat=${s}`}><b>{counts[s] ?? 0}</b><span className={`status ${s}`}>{t.say(ORDER_STATUS[s])}</span></Link>
        ))}
        {courier && <div><b>{formatNumber(own)}</b><span className="status">{t("So'm qo'limda")}</span></div>}
      </div>
      {today && (
        <Kpis items={[
          { name: t("Bugungi savdo"), value: t.som(today.revenue), note: [t("{n} ta topshirilgan buyurtma", { n: today.orders }), compare(t, today.revenue, yesterday?.revenue ?? 0)].filter(Boolean).join(", ") },
          ...(can(actor, "tannarx") ? [{ name: t("Bugungi foyda"), value: t.som(today.revenue - today.cost), note: t("Savdodan olingan narx ayirilgani") }] : []),
          { name: t("Kuryerlardagi pul"), value: t.som(cash.reduce((sum, c) => sum + Math.max(0, c.owes), 0)), note: t("Do'konga hali topshirilmagan") },
        ]} />
      )}
      <div className={days.length ? "columns wide-main" : "stack"}>
        {days.length > 0 && (
          <section className="panel">
            <div className="panel-head"><h2>{t("7 kunlik savdo, million so'm")}</h2>{can(actor, "hisobot") && <Link className="link" href="/boshqaruv/hisobot">{t("Hisobot")} <Icon name="right" /></Link>}</div>
            <DayBars days={days} />
          </section>
        )}
        <section className="panel">
          <h2>{t("E'tibor bering")}</h2>
          {attention.length ? <AttentionList items={attention.slice(0, 5)} /> : <p className="all-good"><Icon name="check" /> {t("Hammasi joyida, kechikkan ish yo'q")}</p>}
          {attention.length > 5 && <Link className="link" href="/boshqaruv/xabarlar">{t("Yana {n} ta", { n: attention.length - 5 })} <Icon name="right" /></Link>}
        </section>
      </div>
      <section className="panel flush">
        <div className="panel-head"><h2>{manager ? t("Oxirgi buyurtmalar") : t("Tugamagan buyurtmalar")}</h2><Link className="link" href="/boshqaruv/buyurtmalar">{t("Hammasi")} <Icon name="right" /></Link></div>
        <OrderTable orders={orders} empty={manager ? t("Hali buyurtma yo'q") : t("Hozircha ish yo'q")} />
      </section>
    </>
  );
}
