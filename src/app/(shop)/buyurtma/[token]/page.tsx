import { and, asc, eq } from "drizzle-orm";
import Image from "next/image";
import { notFound } from "next/navigation";
import { OrderAgain, RememberOrder } from "@/components/shop/account";
import { OrderPush } from "@/components/push";
import { CancelExchange } from "@/components/shop/exchange-status";
import { db } from "@/db";
import { orderEvents, orderItems, orders, staff, stores } from "@/db/schema";
import { ORDER_STATUS, PAYMENT_METHOD, type OrderStatus } from "@/lib/format";
import { getReturnable, orderExchanges, ownItems } from "@/server/exchanges";
import type { PageKey } from "@/lib/i18n/pages";
import { getAllCards } from "@/server/catalog";
import { EXCHANGE_TITLE } from "@/server/notices";
import { orderNewsState } from "@/server/customer-news";
import { loginBot } from "@/server/telegram";
import { reviewableItems } from "@/server/reviews";
import { cancelExchange } from "../../actions";
import { Link } from "@/components/shop/i18n";
import { getT, getTr, trLabel } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtma holati"), robots: { index: false }, referrer: "no-referrer" as const });

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ yangi?: string; meniki?: string }> };

const STEP_TEXT: Partial<Record<OrderStatus, PageKey>> = {
  new: "Operator tez orada qo'ng'iroq qiladi",
  confirmed: "Do'kon tovarni yig'moqda",
  in_transit: "Kuryer siz tomonga yo'lga chiqdi",
};

export default async function OrderPage({ params, searchParams }: Props) {
  const [t, tr] = await Promise.all([getT(), getTr()]);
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
  const finished = ["delivered", "cancelled"].includes(order.status);
  const free = new Map(finished ? (await getAllCards()).flatMap((c) => c.variants.map((v) => [v.id, v.available])) : []);
  const again = items.flatMap((i) => (i.variantId !== null && (free.get(i.variantId) ?? 0) > 0 ? [{ variantId: i.variantId, qty: Math.min(i.qty, free.get(i.variantId)!) }] : []));
  const news = finished ? null : await orderNewsState(order.customerId);
  const canLink = !finished && !news && Boolean(await loginBot());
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
        <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/kabinet/buyurtmalar">{t("Buyurtmalarim")}</Link> / № {order.id}</nav>
        <h1>{isNew ? t("Buyurtma qabul qilindi") : t("Buyurtma № {id}", { id: order.id })}</h1>
        {isNew && <p>{t.rich("Rahmat, {name}! Buyurtma raqami: {id}. Shu sahifada holatini kuzatib borasiz.", { name: order.customerName, id: <b key="id">№ {order.id}</b> })}</p>}
      </div>
      {order.status === "ready" && (
        <section className="panel"><p>{t("Olib ketish kodi")}</p><p className="pickup-code">{order.pickupCode}</p><p className="muted">{t("Do'kon xodimiga shu kodni ayting.")}</p></section>
      )}
      <section className="panel">
        <ol className="order-steps">
          {steps.map((status) => {
            const time = reached.get(status);
            const bad = status === "cancelled" || status === "failed";
            return (
              <li key={status} className={[time && "done", bad && "bad"].filter(Boolean).join(" ")}>
                <b>{t(ORDER_STATUS[status])}</b>
                <span>{time && t.dateTime(time)}{status === order.status && STEP_TEXT[status] && `. ${t(STEP_TEXT[status])}`}</span>
              </li>
            );
          })}
        </ol>
        {order.status === "failed" && <p>{t("Operator siz bilan bog'lanib, yangi kunni kelishadi.")}</p>}
        {news === "on" && <p className="muted">{t("Holat o'zgarsa, Telegram'ingizga xabar boradi.")}</p>}
        {canLink && <p className="muted">{t("Holat o'zgarsa, Telegram'da bilib turasizmi?")} <Link className="link" href="/kabinet/kirish">{t("Telegram'ni ulash")}</Link></p>}
        {!finished && <OrderPush token={token} />}
        {order.status === "in_transit" && courierPhone && <a className="link" href={`tel:${courierPhone}`}>{t("Kuryerga qo'ng'iroq: {phone}", { phone: courierPhone })}</a>}
      </section>
      <section className="panel">
        <ul className="order-lines">
          {items.map((i) => (
            <li key={i.id}>
              {i.image ? <Image src={i.image} alt="" width={124} height={152} /> : <span />}
              <div><b>{tr(i.productName)}</b><p className="muted">{trLabel(tr, i.variantLabel)}{i.qty > 1 && t(", {n} ta", { n: i.qty })}</p>{reviewable.some((r) => r.item.id === i.id) && <Link className="link" href={`/buyurtma/${token}/sharh/${i.id}`}>{t("Sharh yozish")}</Link>}</div>
              <span>{t.som(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="facts">
          {order.deliveryType === "pickup"
            ? <div><dt>{t("Do'kondan olish")}</dt><dd>{tr(store.name)}{store.address && `, ${tr(store.address)}`}</dd></div>
            : <div><dt>{t("Yetkazish")}</dt><dd>{[order.region, order.district, order.address].filter(Boolean).join(", ")}{order.deliveryDate && <><br />{t.day(order.deliveryDate)}</>}</dd></div>}
          {order.promoDiscount > 0 && <div><dt>{t("Promo-kod")}</dt><dd>−{t.som(order.promoDiscount)}</dd></div>}
          {order.bonusUsed > 0 && <div><dt>{t("Bonusdan")}</dt><dd>−{t.som(order.bonusUsed)}</dd></div>}
          <div><dt>{t("Yetkazish narxi")}</dt><dd>{order.deliveryPrice ? t.som(order.deliveryPrice) : t("Bepul")}</dd></div>
          <div><dt>{t("To'lov")}</dt><dd>{t(PAYMENT_METHOD[order.paymentMethod])}</dd></div>
          {order.giftWrap && <div><dt>{t("Sovg'a")}</dt><dd>{t("O'rab beriladi")}</dd></div>}
          <div><dt>{t("Jami")}</dt><dd><b>{t.som(order.total)}</b></dd></div>
        </dl>
      </section>
      {exchanges.map(({ exchange, items: lines, store: place }) => (
        <section key={exchange.id} className="panel exchange-status">
          <h2>{t(EXCHANGE_TITLE[exchange.status])}</h2>
          {lines.map((l) => <p key={l.id}><b>{tr(l.sold.productName)}</b>: {trLabel(tr, l.sold.variantLabel)} {l.newLabel === null ? t("qaytariladi") : t("o'rniga {newLabel}", { newLabel: trLabel(tr, l.newLabel) })}{l.qty > 1 && t(", {n} ta", { n: l.qty })}</p>)}
          {exchange.status === "rejected" && exchange.note && <p>{exchange.note}</p>}
          {exchange.status === "requested" && <p className="muted">{t("Operator tez orada qo'ng'iroq qiladi.")}</p>}
          {exchange.status === "approved" && <p>{exchange.byCourier ? t("Kuryer kelish vaqtini operator aytadi.") : t("Tovarni do'konga olib keling: {place}.", { place: tr(place) })}</p>}
          {exchange.priceDifference !== 0 && exchange.status !== "rejected" && (
            <p>{exchange.priceDifference > 0 ? t("Qo'shimcha to'lov") : t("Sizga qaytadi")}: <b>{t.som(Math.abs(exchange.priceDifference))}</b></p>
          )}
          {exchange.bonusBack > 0 && exchange.status !== "rejected" && <p>{t("Bonusingizga qaytadi")}: <b>{t.som(exchange.bonusBack)}</b></p>}
          {(exchange.status === "requested" || exchange.status === "approved") && <CancelExchange action={cancelExchange.bind(null, token, exchange.id)} />}
        </section>
      ))}
      {canExchange && <Link className="button" href={`/buyurtma/${token}/almashtirish`}>{t("Almashtirish yoki qaytarish")}</Link>}
      {again.length > 0 && <OrderAgain items={again} missing={items.length - again.length} />}
      <Link className="button soft" href="/">{t("Bosh sahifaga")}</Link>
    </div>
  );
}
