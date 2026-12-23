import { and, asc, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RememberOrder } from "@/components/shop/account";
import { CancelExchange } from "@/components/shop/exchange-status";
import { db } from "@/db";
import { orderEvents, orderItems, orders, staff, stores } from "@/db/schema";
import { formatDateTime, formatDay, formatSom, ORDER_STATUS, PAYMENT_METHOD, type ExchangeStatus, type OrderStatus } from "@/lib/format";
import { getReturnable, orderExchanges, ownItems } from "@/server/exchanges";
import { reviewableItems } from "@/server/reviews";
import { cancelExchange } from "../../actions";

export const metadata = { title: "Buyurtma holati", robots: { index: false }, referrer: "no-referrer" as const };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ yangi?: string; meniki?: string }> };

const STEP_TEXT: Partial<Record<OrderStatus, string>> = {
  new: "Operator tez orada qo'ng'iroq qiladi",
  confirmed: "Do'kon tovarni yig'moqda",
  in_transit: "Kuryer siz tomonga yo'lga chiqdi",
};

const EXCHANGE_TITLE: Record<ExchangeStatus, string> = {
  requested: "So'rovingiz ko'rib chiqilmoqda",
  approved: "So'rov tasdiqlandi",
  received: "Tovaringiz qabul qilindi",
  completed: "Almashtirish tugadi",
  rejected: "So'rov yopildi",
};

export default async function OrderPage({ params, searchParams }: Props) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const [row] = await db
    .select({ order: orders, store: stores, courierPhone: staff.phone })
    .from(orders)
    .innerJoin(stores, eq(stores.id, orders.storeId))
    .leftJoin(staff, eq(staff.id, orders.courierId))
    .where(eq(orders.token, token));
  if (!row) notFound();
  const { order, store, courierPhone } = row;
  const [items, events, exchanges, returnable, reviewable] = await Promise.all([
    db.select().from(orderItems).where(and(eq(orderItems.orderId, order.id), ownItems)).orderBy(asc(orderItems.id)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.id)),
    orderExchanges(order.id),
    getReturnable(order),
    reviewableItems(token),
  ]);
  const canExchange = returnable.some((r) => r.inTime);

  const reached = new Map<OrderStatus, Date>();
  for (const e of events) if (!reached.has(e.status)) reached.set(e.status, e.createdAt);
  const path: OrderStatus[] = ["new", "confirmed", "picked", order.deliveryType === "pickup" ? "ready" : "in_transit", "delivered"];
  const stopped = order.status === "cancelled" || order.status === "failed";
  const steps = stopped ? [...path.filter((s) => reached.has(s)), order.status] : path;
  const { yangi, meniki } = await searchParams;
  const isNew = yangi === "1" && order.status === "new";

  return (
    <div className="wrap section order-page">
      {/* Boshqa odamga yuborilgan havola uning kabinetiga qo'shilib qolmaydi */}
      {(yangi === "1" || meniki === "1") && <RememberOrder token={token} />}
      <div>
        <nav className="crumbs" aria-label="Yo'l"><Link href="/kabinet/buyurtmalar">Buyurtmalarim</Link> / № {order.id}</nav>
        <h1>{isNew ? "Buyurtma qabul qilindi" : `Buyurtma № ${order.id}`}</h1>
        {isNew && <p>Rahmat, {order.customerName}! Buyurtma raqami: <b>№ {order.id}</b>. Shu sahifada holatini kuzatib borasiz.</p>}
      </div>
      {order.status === "ready" && (
        <section className="panel"><p>Olib ketish kodi</p><p className="pickup-code">{order.pickupCode}</p><p className="muted">Do'kon xodimiga shu kodni ayting.</p></section>
      )}
      <section className="panel">
        <ol className="order-steps">
          {steps.map((status) => {
            const time = reached.get(status);
            const bad = status === "cancelled" || status === "failed";
            return (
              <li key={status} className={[time && "done", bad && "bad"].filter(Boolean).join(" ")}>
                <b>{ORDER_STATUS[status]}</b>
                <span>{time && formatDateTime(time)}{status === order.status && STEP_TEXT[status] && `. ${STEP_TEXT[status]}`}</span>
              </li>
            );
          })}
        </ol>
        {order.status === "failed" && <p>Operator siz bilan bog'lanib, yangi kunni kelishadi.</p>}
        {order.status === "in_transit" && courierPhone && <a className="link" href={`tel:${courierPhone}`}>Kuryerga qo'ng'iroq: {courierPhone}</a>}
      </section>
      <section className="panel">
        <ul className="order-lines">
          {items.map((i) => (
            <li key={i.id}>
              {i.image ? <Image src={i.image} alt="" width={124} height={152} /> : <span />}
              <div><b>{i.productName}</b><p className="muted">{i.variantLabel}{i.qty > 1 && `, ${i.qty} ta`}</p>{reviewable.some((r) => r.item.id === i.id) && <Link className="link" href={`/buyurtma/${token}/sharh/${i.id}`}>Sharh yozish</Link>}</div>
              <span>{formatSom(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="facts">
          {order.deliveryType === "pickup"
            ? <div><dt>Do'kondan olish</dt><dd>{store.name}{store.address && `, ${store.address}`}</dd></div>
            : <div><dt>Yetkazish</dt><dd>{order.address}{order.deliveryDate && <><br />{formatDay(order.deliveryDate)}</>}</dd></div>}
          <div><dt>Yetkazish narxi</dt><dd>{order.deliveryPrice ? formatSom(order.deliveryPrice) : "Bepul"}</dd></div>
          <div><dt>To'lov</dt><dd>{PAYMENT_METHOD[order.paymentMethod]}</dd></div>
          {order.giftWrap && <div><dt>Sovg'a</dt><dd>O'rab beriladi</dd></div>}
          <div><dt>Jami</dt><dd><b>{formatSom(order.total)}</b></dd></div>
        </dl>
      </section>
      {exchanges.map(({ exchange, items: lines, store: place }) => (
        <section key={exchange.id} className="panel exchange-status">
          <h2>{EXCHANGE_TITLE[exchange.status]}</h2>
          {lines.map((l) => <p key={l.id}><b>{l.sold.productName}</b>: {l.sold.variantLabel} {l.newLabel === null ? "qaytariladi" : `o'rniga ${l.newLabel}`}{l.qty > 1 && `, ${l.qty} ta`}</p>)}
          {exchange.status === "rejected" && exchange.note && <p>{exchange.note}</p>}
          {exchange.status === "requested" && <p className="muted">Operator tez orada qo'ng'iroq qiladi.</p>}
          {exchange.status === "approved" && <p>{exchange.byCourier ? "Kuryer kelish vaqtini operator aytadi." : `Tovarni do'konga olib keling: ${place}.`}</p>}
          {exchange.priceDifference !== 0 && exchange.status !== "rejected" && (
            <p>{exchange.priceDifference > 0 ? "Qo'shimcha to'lov" : "Sizga qaytadi"}: <b>{formatSom(Math.abs(exchange.priceDifference))}</b></p>
          )}
          {(exchange.status === "requested" || exchange.status === "approved") && <CancelExchange action={cancelExchange.bind(null, token, exchange.id)} />}
        </section>
      ))}
      {canExchange && <Link className="button" href={`/buyurtma/${token}/almashtirish`}>Almashtirish yoki qaytarish</Link>}
      <Link className="button soft" href="/">Bosh sahifaga</Link>
    </div>
  );
}
