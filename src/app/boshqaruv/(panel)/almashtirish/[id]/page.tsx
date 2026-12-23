import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { DEFECT, EXCHANGE_TONE, priceDifferenceText } from "@/lib/exchange";
import { EXCHANGE_STATUS, formatDateTime, formatPhone, formatSom } from "@/lib/format";
import { getExchange } from "@/server/exchanges";
import { requireStaff } from "@/server/session";
import { updateExchange } from "../../../stock-actions";

export const metadata = { title: "Almashtirish so'rovi" };

export default async function ExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff("owner", "operator", "seller");
  const id = Number((await params).id);
  const data = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getExchange(actor, id) : null;
  if (!data) notFound();
  const { exchange, items, store, free } = data;
  const act = updateExchange.bind(null, exchange.id);
  const item = items[0]!;
  const refund = item.newLabel === null;
  const open = exchange.status === "requested" || exchange.status === "approved";
  const enough = refund || free >= item.qty;

  return (
    <>
      <div className="page-head">
        <h1>{refund ? "Qaytarish" : "Almashtirish"}, № {exchange.orderId}</h1>
        <span className={`status ${EXCHANGE_TONE[exchange.status]}`}>{EXCHANGE_STATUS[exchange.status]}</span>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="panel">
            <ul className="lines">
              {items.map((i) => (
                <li key={i.id}>
                  {i.sold.image ? <Image className="thumb" src={i.sold.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{i.sold.productName}</b><div>{i.sold.variantLabel} {i.newLabel === null ? "qaytariladi" : <>o'rniga <b>{i.newLabel}</b></>}, {i.qty} ta</div><div className="muted">{i.reason}</div></div>
                  <span />
                </li>
              ))}
            </ul>
            <dl className="pairs">
              <div><dt>Eski tovar</dt><dd>{formatSom(item.sold.price)}</dd></div>
              {item.newPrice !== null && <div><dt>Yangi tovar</dt><dd>{formatSom(item.newPrice)}</dd></div>}
              <div><dt>Narx farqi</dt><dd><b>{priceDifferenceText(exchange.priceDifference)}</b></dd></div>
              {item.restocked !== null && <div><dt>Eski tovar holati</dt><dd>{item.restocked ? "Sotuvga qaytdi" : "Yaroqsiz, hisobdan chiqdi"}</dd></div>}
              {exchange.note && <div><dt>Izoh</dt><dd>{exchange.note}</dd></div>}
            </dl>
          </section>
          <section className="panel">
            <h2>Mijoz</h2>
            <p><b>{data.customer}</b></p>
            <a className="link" href={`tel:${data.phone}`}>{formatPhone(data.phone)}</a>
            <dl className="pairs">
              <div><dt>Do'kon</dt><dd>{store}</dd></div>
              <div><dt>Qanday</dt><dd>{exchange.byCourier ? <>Kuryer orqali<br />{data.address}</> : "Do'konga keladi"}</dd></div>
              <div><dt>So'rov vaqti</dt><dd>{formatDateTime(exchange.createdAt)}</dd></div>
            </dl>
            <Link className="link" href={`/boshqaruv/buyurtmalar/${exchange.orderId}`}>Buyurtmani ochish</Link>
          </section>
        </div>
        {open && (
          <div className="stack">
            <section className="panel stack">
              <h2>Keyingi qadam</h2>
              {exchange.status === "requested" ? (
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="approve" />
                  {!refund && <p>{store}da {item.newLabel || "shu tovar"}: <b className={enough ? undefined : "minus"}>{free} ta bo'sh</b></p>}
                  <button className="button wide" disabled={!enough}>{refund ? "So'rovni qabul qilish" : "Yangi razmerni band qilish"}</button>
                </ActionForm>
              ) : (
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="complete" />
                  <p>Eski tovarni tekshirib oling{!refund && ", yangisini bering"}.</p>
                  <label className="field"><span>Eski tovar holati</span><select name="condition" required defaultValue={item.reason === DEFECT ? "bad" : ""}><option value="" disabled>Tanlang</option><option value="good">Yaxshi, sotuvga qaytadi</option><option value="bad">Yaroqsiz, sotilmaydi</option></select></label>
                  {exchange.priceDifference !== 0 && (
                    <label className="field"><span>{priceDifferenceText(exchange.priceDifference)}</span><select name="paidWith" defaultValue="cash"><option value="cash">Naqd</option><option value="card">Karta</option></select></label>
                  )}
                  <button className="button wide">{refund ? "Tovar olindi, pul qaytarildi" : "Almashtirildi"}</button>
                </ActionForm>
              )}
              <details>
                <summary className="link">Rad etish</summary>
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="reject" />
                  <label className="field"><span>Sababi (mijozga ko'rinadi)</span><input name="note" required maxLength={300} placeholder="Masalan: yorlig'i olingan" /></label>
                  <button className="button danger wide">Rad etish</button>
                </ActionForm>
              </details>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
