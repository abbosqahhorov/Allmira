import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { EXCHANGE_STATUS, formatDateTime, formatDay, formatPhone, formatSom, ORDER_STATUS, PAYMENT_METHOD, type OrderStatus } from "@/lib/format";
import { isManager } from "@/server/actor";
import { getOrderForStaff, listCouriers } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { getReturnable, orderExchanges, orderProfit } from "@/server/exchanges";
import { canChangeStatus, canSeeOrder, nextStatuses } from "@/server/orders";
import { requireStaff } from "@/server/session";
import { updateOrder } from "../../../actions";

export const metadata = { title: "Buyurtma" };

const ACTION: Record<OrderStatus, string> = {
  new: "", confirmed: "Tasdiqlash", picked: "Yig'ildi", in_transit: "Kuryerga berildi", ready: "Olib ketishga tayyor",
  delivered: "Topshirildi", failed: "Topshirib bo'lmadi", cancelled: "Bekor qilish",
};

export default async function OrderAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  const id = Number((await params).id);
  const data = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getOrderForStaff(id) : null;
  if (!data || !canSeeOrder(actor, data.order)) notFound();
  const { order, items, events } = data;
  const manager = isManager(actor);
  const [couriers, stores] = manager ? await Promise.all([listCouriers(), getStores()]) : [[], []];
  const act = updateOrder.bind(null, order.id);
  const steps = nextStatuses(order).filter((s) => canChangeStatus(actor, order, s));
  const isDelivery = order.deliveryType === "delivery";
  const delivered = order.status === "delivered";
  const [exchanges, returnable, profit] = await Promise.all([
    delivered ? orderExchanges(order.id) : [],
    delivered && actor.role !== "courier" ? getReturnable(order) : [],
    delivered && actor.role === "owner" ? orderProfit(order.id) : null,
  ]);

  return (
    <>
      <div className="page-head">
        <h1>Buyurtma № {order.id}</h1>
        <span className={`status ${order.status}`}>{ORDER_STATUS[order.status]}</span>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="panel">
            <h2>Tovarlar</h2>
            <ul className="lines">
              {items.map(({ item, store, barcode }) => (
                <li key={item.id}>
                  {item.image ? <Image className="thumb" src={item.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{item.productName}</b><div>{item.variantLabel}, {item.qty} ta</div><div className="muted">{store}{barcode && `, kod ${barcode}`}</div></div>
                  <span>{formatSom(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="pairs">
              <div><dt>Yetkazish</dt><dd>{order.deliveryPrice ? formatSom(order.deliveryPrice) : "Bepul"}</dd></div>
              <div><dt>Mijoz to'laydi</dt><dd><b>{formatSom(order.total)}</b></dd></div>
              <div><dt>To'lov</dt><dd>{PAYMENT_METHOD[order.paymentMethod]}{data.payments.some((p) => p.status === "paid") && ", olindi"}</dd></div>
              {profit !== null && <div><dt>Foyda (faqat egasiga ko'rinadi)</dt><dd>{formatSom(profit)}</dd></div>}
            </dl>
          </section>
          {(exchanges.length > 0 || returnable.length > 0) && (
            <section className="panel stack">
              <h2>Almashtirish va qaytarish</h2>
              {exchanges.length > 0 && (
                <ul className="history">
                  {exchanges.map(({ exchange, items: lines }) => (
                    <li key={exchange.id}>
                      {actor.role === "courier" ? <b>{EXCHANGE_STATUS[exchange.status]}</b> : <Link className="link" href={`/boshqaruv/almashtirish/${exchange.id}`}>{EXCHANGE_STATUS[exchange.status]}</Link>}
                      {lines.map((l) => ` ${l.sold.productName}: ${l.sold.variantLabel} → ${l.newLabel ?? "pul qaytariladi"}`).join(",")}
                      <span>{formatDateTime(exchange.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {returnable.length > 0 && (manager || returnable.some((r) => r.inTime)) && <Link className="button soft" href={`/boshqaruv/buyurtmalar/${order.id}/almashtirish`}>Almashtirish ochish</Link>}
            </section>
          )}
          <section className="panel">
            <h2>Tarixi</h2>
            <ul className="history">
              {events.map(({ event, staff }) => (
                <li key={event.id}><b>{ORDER_STATUS[event.status]}</b>{event.note && `: ${event.note}`}<span>{formatDateTime(event.createdAt)}, {staff ?? "mijoz"}</span></li>
              ))}
            </ul>
          </section>
        </div>
        <div className="stack">
          {(steps.length > 0 || order.returnPending) && (
            <section className="panel stack">
              <h2>Keyingi qadam</h2>
              {steps.map((to) => {
                const needsReason = to === "cancelled" || to === "failed";
                return (
                  <ActionForm key={to} action={act}>
                    <input type="hidden" name="action" value="status" />
                    <input type="hidden" name="to" value={to} />
                    {needsReason && <label className="field"><span>Sababi</span><input name="note" required maxLength={300} placeholder={to === "failed" ? "Masalan: telefonni ko'tarmadi" : "Masalan: mijoz fikridan qaytdi"} /></label>}
                    {to === "delivered" && !isDelivery && <label className="field"><span>Mijoz aytgan kod</span><input name="pickupCode" inputMode="numeric" autoComplete="off" required maxLength={4} /></label>}
                    {to === "delivered" && (
                      <label className="field"><span>Pul qanday olindi</span><select name="paidWith" defaultValue={order.paymentMethod}><option value="cash">Naqd</option><option value="card">Karta</option></select></label>
                    )}
                    <button className={`button wide ${needsReason ? "danger" : ""}`}>{ACTION[to]}</button>
                  </ActionForm>
                );
              })}
              {order.returnPending && actor.role !== "courier" && (
                <ActionForm action={act}><input type="hidden" name="action" value="return" /><p>Tovar hali kuryerda. Do'konga qaytgach, qabul qiling, shunda yana sotuvga chiqadi.</p><button className="button wide">Tovar qaytib keldi</button></ActionForm>
              )}
            </section>
          )}
          <section className="panel">
            <h2>Mijoz</h2>
            <p><b>{order.customerName}</b></p>
            <a className="link" href={`tel:${order.customerPhone}`}>{formatPhone(order.customerPhone)}</a>
            <dl className="pairs">
              {isDelivery ? (
                <>
                  <div><dt>Hudud</dt><dd>{data.zone}</dd></div>
                  <div><dt>Manzil</dt><dd>{order.address}{order.landmark && <><br />{order.landmark}</>}</dd></div>
                  {order.deliveryDate && <div><dt>Kun</dt><dd>{formatDay(order.deliveryDate)}</dd></div>}
                  <div><dt>Kuryer</dt><dd>{data.courier ?? "Tanlanmagan"}</dd></div>
                </>
              ) : <div><dt>Olib ketadi</dt><dd>{data.store}</dd></div>}
              {order.giftWrap && <div><dt>Sovg'a</dt><dd>O'rab berilsin</dd></div>}
              {order.comment && <div><dt>Izoh</dt><dd>{order.comment}</dd></div>}
            </dl>
          </section>
          {manager && isDelivery && ["new", "confirmed", "picked", "failed"].includes(order.status) && (
            <section className="panel">
              <ActionForm action={act}>
                <input type="hidden" name="action" value="courier" />
                <div className="inline">
                  <label className="field"><span>Kuryer</span><select name="courierId" defaultValue={order.courierId ?? ""} required><option value="" disabled>Tanlang</option>{couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                  <button className="button soft">Biriktirish</button>
                </div>
              </ActionForm>
            </section>
          )}
          {manager && ["new", "confirmed"].includes(order.status) && (
            <section className="panel">
              <ActionForm action={act}>
                <input type="hidden" name="action" value="store" />
                <div className="inline">
                  <label className="field"><span>Qaysi do'kondan beriladi</span><select name="storeId" defaultValue={order.storeId}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                  <button className="button soft">O'zgartirish</button>
                </div>
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
