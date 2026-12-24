import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { PickList } from "@/components/admin/pick-list";
import { EXCHANGE_STATUS, formatPhone, ORDER_STATUS, PAYMENT_METHOD, type OrderStatus } from "@/lib/format";
import { can, isManager } from "@/server/actor";
import { getOrderForStaff, listCouriers } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { getReturnable, orderExchanges, orderProfit } from "@/server/exchanges";
import { canChangeStatus, canSeeOrder, nextStatuses } from "@/server/orders";
import { requireStaff } from "@/server/session";
import { updateOrder } from "../../../actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtma") });

const ACTION: Record<OrderStatus, string> = {
  new: "", confirmed: "Tasdiqlash", picked: "Yig'ildi", in_transit: "Kuryerga berildi", ready: "Olib ketishga tayyor",
  delivered: "Topshirildi", failed: "Topshirib bo'lmadi", cancelled: "Bekor qilish",
};

export default async function OrderAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const actor = await requireStaff();
  const id = Number((await params).id);
  const data = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getOrderForStaff(id) : null;
  if (!data || !canSeeOrder(actor, data.order)) notFound();
  const { order, items, events } = data;
  const manager = isManager(actor);
  const places = can(actor, "buyurtma_kuryer");
  const [couriers, stores] = places ? await Promise.all([listCouriers(), getStores()]) : [[], []];
  const act = updateOrder.bind(null, order.id);
  const steps = nextStatuses(order).filter((s) => canChangeStatus(actor, order, s));
  const isDelivery = order.deliveryType === "delivery";
  const delivered = order.status === "delivered";
  const [exchanges, returnable, profit] = await Promise.all([
    delivered ? orderExchanges(order.id) : [],
    delivered && can(actor, "almashtirish") ? getReturnable(order) : [],
    delivered && can(actor, "tannarx") ? orderProfit(order.id) : null,
  ]);

  return (
    <>
      <div className="page-head">
        <h1>{t("Buyurtma № {id}", { id: order.id })}</h1>
        <span className={`status ${order.status}`}>{t.say(ORDER_STATUS[order.status])}</span>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="panel">
            <h2>{t("Tovarlar")}</h2>
            <ul className="lines">
              {items.map(({ item, store, barcode }) => (
                <li key={item.id}>
                  {item.image ? <Image className="thumb" src={item.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{item.productName}</b><div>{t("{label}, {n} ta", { label: item.variantLabel, n: item.qty })}</div><div className="muted">{store}{barcode && `, ${t("kod {barcode}", { barcode })}`}</div></div>
                  <span>{t.som(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="pairs">
              {order.promoDiscount > 0 && <div><dt>{t("Promo-kod")}{data.promo && ` ${data.promo}`}</dt><dd>−{t.som(order.promoDiscount)}</dd></div>}
              {order.bonusUsed > 0 && <div><dt>{t("Bonusdan")}</dt><dd>−{t.som(order.bonusUsed)}</dd></div>}
              <div><dt>{t("Yetkazish")}</dt><dd>{order.deliveryPrice ? t.som(order.deliveryPrice) : t("Bepul")}</dd></div>
              <div><dt>{t("Mijoz to'laydi")}</dt><dd><b>{t.som(order.total)}</b></dd></div>
              <div><dt>{t("To'lov")}</dt><dd>{t.say(PAYMENT_METHOD[order.paymentMethod])}{data.payments.some((p) => p.status === "paid") && `, ${t("olindi")}`}</dd></div>
              {profit !== null && <div><dt>{t("Foyda")}</dt><dd>{t.som(profit)}</dd></div>}
            </dl>
          </section>
          {(exchanges.length > 0 || returnable.length > 0) && (
            <section className="panel stack">
              <h2>{t("Almashtirish va qaytarish")}</h2>
              {exchanges.length > 0 && (
                <ul className="history">
                  {exchanges.map(({ exchange, items: lines }) => (
                    <li key={exchange.id}>
                      {!can(actor, "almashtirish") ? <b>{t.say(EXCHANGE_STATUS[exchange.status])}</b> : <Link className="link" href={`/boshqaruv/almashtirish/${exchange.id}`}>{t.say(EXCHANGE_STATUS[exchange.status])}</Link>}
                      {lines.map((l) => ` ${l.sold.productName}: ${l.sold.variantLabel} → ${l.newLabel ?? t("pul qaytariladi")}`).join(",")}
                      <span>{t.dateTime(exchange.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {returnable.length > 0 && (manager || returnable.some((r) => r.inTime)) && <Link className="button soft" href={`/boshqaruv/buyurtmalar/${order.id}/almashtirish`}>{t("Almashtirish ochish")}</Link>}
            </section>
          )}
          <section className="panel">
            <h2>{t("Tarixi")}</h2>
            <ul className="history">
              {events.map(({ event, staff }) => (
                <li key={event.id}><b>{t.say(ORDER_STATUS[event.status])}</b>{event.note && `: ${t.say(event.note)}`}<span>{t.dateTime(event.createdAt)}, {staff ?? t("mijoz")}</span></li>
              ))}
            </ul>
          </section>
        </div>
        <div className="stack">
          {order.status === "confirmed" && steps.includes("picked") && (
            <PickList items={items.map(({ item, barcode }) => ({ id: item.id, name: item.productName, label: item.variantLabel, barcode, image: item.image, qty: item.qty }))} />
          )}
          {(steps.length > 0 || order.returnPending) && (
            <section className="panel stack">
              <h2>{t("Keyingi qadam")}</h2>
              {steps.map((to) => {
                const needsReason = to === "cancelled" || to === "failed";
                return (
                  <ActionForm key={to} action={act}>
                    <input type="hidden" name="action" value="status" />
                    <input type="hidden" name="to" value={to} />
                    {needsReason && <label className="field"><span>{t("Sababi")}</span><input name="note" required maxLength={300} placeholder={to === "failed" ? t("Masalan: telefonni ko'tarmadi") : t("Masalan: mijoz fikridan qaytdi")} /></label>}
                    {to === "delivered" && !isDelivery && <label className="field"><span>{t("Mijoz aytgan kod")}</span><input name="pickupCode" inputMode="numeric" autoComplete="off" required maxLength={4} /></label>}
                    {to === "delivered" && (
                      <label className="field"><span>{t("Pul qanday olindi")}</span><select name="paidWith" defaultValue={order.paymentMethod}><option value="cash">{t("Naqd")}</option><option value="card">{t("Karta")}</option></select></label>
                    )}
                    <button className={`button wide ${needsReason ? "danger" : ""}`}>{t.say(ACTION[to])}</button>
                  </ActionForm>
                );
              })}
              {order.returnPending && actor.role !== "courier" && (
                <ActionForm action={act}><input type="hidden" name="action" value="return" /><p>{t("Tovar hali kuryerda. Do'konga qaytgach, qabul qiling, shunda yana sotuvga chiqadi.")}</p><button className="button wide">{t("Tovar qaytib keldi")}</button></ActionForm>
              )}
            </section>
          )}
          <section className="panel">
            <h2>{t("Mijoz")}</h2>
            <p><b>{order.customerName}</b></p>
            <a className="link" href={`tel:${order.customerPhone}`}>{formatPhone(order.customerPhone)}</a>
            <dl className="pairs">
              {isDelivery ? (
                <>
                  <div><dt>{t("Hudud")}</dt><dd>{[order.region, order.district].filter(Boolean).join(", ") || data.zone}</dd></div>
                  <div><dt>{t("Manzil")}</dt><dd>{order.address}{order.landmark && <><br />{order.landmark}</>}</dd></div>
                  {order.deliveryDate && <div><dt>{t("Kun")}</dt><dd>{t.day(order.deliveryDate)}</dd></div>}
                  <div><dt>{t("Kuryer")}</dt><dd>{data.courier ?? t("Tanlanmagan")}</dd></div>
                </>
              ) : <div><dt>{t("Olib ketadi")}</dt><dd>{data.store}</dd></div>}
              {order.giftWrap && <div><dt>{t("Sovg'a")}</dt><dd>{t("O'rab berilsin")}</dd></div>}
              {order.comment && <div><dt>{t("Izoh")}</dt><dd>{order.comment}</dd></div>}
            </dl>
          </section>
          {places && isDelivery && ["new", "confirmed", "picked", "failed"].includes(order.status) && (
            <section className="panel">
              <ActionForm action={act}>
                <input type="hidden" name="action" value="courier" />
                <div className="inline">
                  <label className="field"><span>{t("Kuryer")}</span><select name="courierId" defaultValue={order.courierId ?? ""} required><option value="" disabled>{t("Tanlang")}</option>{couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                  <button className="button soft">{t("Biriktirish")}</button>
                </div>
              </ActionForm>
            </section>
          )}
          {places && ["new", "confirmed"].includes(order.status) && (
            <section className="panel">
              <ActionForm action={act}>
                <input type="hidden" name="action" value="store" />
                <div className="inline">
                  <label className="field"><span>{t("Qaysi do'kondan beriladi")}</span><select name="storeId" defaultValue={order.storeId}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                  <button className="button soft">{t("O'zgartirish")}</button>
                </div>
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
