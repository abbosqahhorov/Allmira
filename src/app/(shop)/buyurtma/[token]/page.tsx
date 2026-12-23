import { asc, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { orderEvents, orderItems, orders, staff, stores } from "@/db/schema";
import { formatDateTime, formatDay, formatSom, ORDER_STATUS, PAYMENT_METHOD, type OrderStatus } from "@/lib/format";

export const metadata = { title: "Buyurtma holati", robots: { index: false }, referrer: "no-referrer" as const };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ yangi?: string }> };

const STEP_TEXT: Partial<Record<OrderStatus, string>> = {
  new: "Operator tez orada qo'ng'iroq qiladi",
  confirmed: "Do'kon tovarni yig'moqda",
  in_transit: "Kuryer siz tomonga yo'lga chiqdi",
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
  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.id)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.id)),
  ]);

  const reached = new Map<OrderStatus, Date>();
  for (const e of events) if (!reached.has(e.status)) reached.set(e.status, e.createdAt);
  const path: OrderStatus[] = ["new", "confirmed", "picked", order.deliveryType === "pickup" ? "ready" : "in_transit", "delivered"];
  const stopped = order.status === "cancelled" || order.status === "failed";
  const steps = stopped ? [...path.filter((s) => reached.has(s)), order.status] : path;
  const isNew = (await searchParams).yangi === "1" && order.status === "new";

  return (
    <div className="wrap section order-page">
      <div>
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
              <div><b>{i.productName}</b><p className="muted">{i.variantLabel}{i.qty > 1 && `, ${i.qty} ta`}</p></div>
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
      <Link className="button soft" href="/">Bosh sahifaga</Link>
    </div>
  );
}
