import Link from "next/link";
import { AttentionList, DayBars, Kpis } from "@/components/admin/charts";
import { OrderTable } from "@/components/admin/order-table";
import { Icon } from "@/components/icon";
import { formatDay, formatNumber, formatSom, ORDER_STATUS, tashkentDay, weekday, type OrderStatus } from "@/lib/format";
import { countByStatus, listOrders, OPEN_STATUSES } from "@/server/admin-orders";
import { isManager } from "@/server/actor";
import { getAttention } from "@/server/attention";
import { courierOwes, listCourierCash } from "@/server/cash";
import { lastDays, salesByDay } from "@/server/reports";
import { requireStaff } from "@/server/session";

const FLOW: OrderStatus[] = ["new", "confirmed", "picked", "in_transit", "ready"];

/** Kechagi bilan solishtirish. Kecha savdo bo'lmagan bo'lsa, foiz chiqmaydi */
function compare(now: number, before: number) {
  if (!before) return "";
  const percent = Math.round((now / before - 1) * 100);
  return percent ? `, kechagidan ${Math.abs(percent)}% ${percent > 0 ? "ko'p" : "kam"}` : ", kechagidek";
}

export default async function DashboardPage() {
  const actor = await requireStaff();
  const manager = isManager(actor), owner = actor.role === "owner", courier = actor.role === "courier";
  const [counts, attention, orders, days, cash, own] = await Promise.all([
    countByStatus(actor), getAttention(actor), listOrders(actor, manager ? {} : { statuses: OPEN_STATUSES }, manager ? 8 : 50),
    manager ? salesByDay(lastDays(7)) : [], manager ? listCourierCash() : [], courier ? courierOwes(actor.id) : 0,
  ]);
  const today = days.at(-1), yesterday = days.at(-2);
  const day = tashkentDay();
  return (
    <>
      <div className="page-head">
        <h1>{courier ? "Bugungi yo'lim" : "Kunlik holat"}</h1>
        <div className="buttons"><span className="muted">{weekday(day)}, {formatDay(day)}</span>{manager && <Link className="button" href="/boshqaruv/buyurtmalar/yangi">Yangi buyurtma</Link>}</div>
      </div>
      <div className="flow">
        {FLOW.filter((s) => !courier || s === "picked" || s === "in_transit").map((s) => (
          <Link key={s} href={`/boshqaruv/buyurtmalar?holat=${s}`}><b>{counts[s] ?? 0}</b><span className={`status ${s}`}>{ORDER_STATUS[s]}</span></Link>
        ))}
        {courier && <div><b>{formatNumber(own)}</b><span className="status">So'm qo'limda</span></div>}
      </div>
      {today && (
        <Kpis items={[
          { name: "Bugungi savdo", value: formatSom(today.revenue), note: `${today.orders} ta topshirilgan buyurtma${compare(today.revenue, yesterday?.revenue ?? 0)}` },
          ...(owner ? [{ name: "Bugungi foyda", value: formatSom(today.revenue - today.cost), note: "Faqat egasiga ko'rinadi" }] : []),
          { name: "Kuryerlardagi pul", value: formatSom(cash.reduce((sum, c) => sum + Math.max(0, c.owes), 0)), note: "Do'konga hali topshirilmagan" },
        ]} />
      )}
      <div className={days.length ? "columns wide-main" : "stack"}>
        {days.length > 0 && (
          <section className="panel">
            <div className="panel-head"><h2>7 kunlik savdo, million so'm</h2>{owner && <Link className="link" href="/boshqaruv/hisobot">Hisobot <Icon name="right" /></Link>}</div>
            <DayBars days={days} />
          </section>
        )}
        <section className="panel">
          <h2>E'tibor bering</h2>
          {attention.length ? <AttentionList items={attention.slice(0, 5)} /> : <p className="all-good"><Icon name="check" /> Hammasi joyida, kechikkan ish yo'q</p>}
          {attention.length > 5 && <Link className="link" href="/boshqaruv/xabarlar">Yana {attention.length - 5} ta <Icon name="right" /></Link>}
        </section>
      </div>
      <section className="panel flush">
        <div className="panel-head"><h2>{manager ? "Oxirgi buyurtmalar" : "Tugamagan buyurtmalar"}</h2><Link className="link" href="/boshqaruv/buyurtmalar">Hammasi <Icon name="right" /></Link></div>
        <OrderTable orders={orders} empty={manager ? "Hali buyurtma yo'q" : "Hozircha ish yo'q"} />
      </section>
    </>
  );
}
