import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { DEFECT, EXCHANGE_TONE, priceDifferenceText } from "@/lib/exchange";
import { EXCHANGE_STATUS, formatPhone } from "@/lib/format";
import { getExchange } from "@/server/exchanges";
import { requireStaff } from "@/server/session";
import { updateExchange } from "../../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Almashtirish so'rovi") });

export default async function ExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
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
        <h1>{refund ? t("Qaytarish") : t("Almashtirish")}, № {exchange.orderId}</h1>
        <span className={`status ${EXCHANGE_TONE[exchange.status]}`}>{t.say(EXCHANGE_STATUS[exchange.status])}</span>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="panel">
            <ul className="lines">
              {items.map((i) => (
                <li key={i.id}>
                  {i.sold.image ? <Image className="thumb" src={i.sold.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{i.sold.productName}</b><div>{i.newLabel === null ? t("{old} qaytariladi, {n} ta", { old: i.sold.variantLabel, n: i.qty }) : t.rich("{old} o'rniga {next}, {n} ta", { old: i.sold.variantLabel, next: <b key="next">{i.newLabel}</b>, n: i.qty })}</div><div className="muted">{t.say(i.reason)}</div></div>
                  <span />
                </li>
              ))}
            </ul>
            <dl className="pairs">
              <div><dt>{t("Eski tovar")}</dt><dd>{t.som(item.sold.price)}</dd></div>
              {item.newPrice !== null && <div><dt>{t("Yangi tovar")}</dt><dd>{t.som(item.newPrice)}</dd></div>}
              <div><dt>{t("Narx farqi")}</dt><dd><b>{t.say(priceDifferenceText(exchange.priceDifference))}</b></dd></div>
              {item.restocked !== null && <div><dt>{t("Eski tovar holati")}</dt><dd>{item.restocked ? t("Sotuvga qaytdi") : t("Yaroqsiz, hisobdan chiqdi")}</dd></div>}
              {exchange.note && <div><dt>{t("Izoh")}</dt><dd>{exchange.note}</dd></div>}
            </dl>
          </section>
          <section className="panel">
            <h2>{t("Mijoz")}</h2>
            <p><b>{data.customer}</b></p>
            <a className="link" href={`tel:${data.phone}`}>{formatPhone(data.phone)}</a>
            <dl className="pairs">
              <div><dt>{t("Do'kon")}</dt><dd>{store}</dd></div>
              <div><dt>{t("Qanday")}</dt><dd>{exchange.byCourier ? <>{t("Kuryer orqali")}<br />{data.address}</> : t("Do'konga keladi")}</dd></div>
              <div><dt>{t("So'rov vaqti")}</dt><dd>{t.dateTime(exchange.createdAt)}</dd></div>
            </dl>
            <Link className="link" href={`/boshqaruv/buyurtmalar/${exchange.orderId}`}>{t("Buyurtmani ochish")}</Link>
          </section>
        </div>
        {open && (
          <div className="stack">
            <section className="panel stack">
              <h2>{t("Keyingi qadam")}</h2>
              {exchange.status === "requested" ? (
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="approve" />
                  {!refund && <p>{store}, {item.newLabel || t("shu tovar")}: <b className={enough ? undefined : "minus"}>{t("{n} ta bo'sh", { n: free })}</b></p>}
                  <button className="button wide" disabled={!enough}>{refund ? t("So'rovni qabul qilish") : t("Yangi razmerni band qilish")}</button>
                </ActionForm>
              ) : (
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="complete" />
                  <p>{refund ? t("Eski tovarni tekshirib oling.") : t("Eski tovarni tekshirib oling, yangisini bering.")}</p>
                  <label className="field"><span>{t("Eski tovar holati")}</span><select name="condition" required defaultValue={item.reason === DEFECT ? "bad" : ""}><option value="" disabled>{t("Tanlang")}</option><option value="good">{t("Yaxshi, sotuvga qaytadi")}</option><option value="bad">{t("Yaroqsiz, sotilmaydi")}</option></select></label>
                  {exchange.priceDifference !== 0 && (
                    <label className="field"><span>{t.say(priceDifferenceText(exchange.priceDifference))}</span><select name="paidWith" defaultValue="cash"><option value="cash">{t("Naqd")}</option><option value="card">{t("Karta")}</option></select></label>
                  )}
                  <button className="button wide">{refund ? t("Tovar olindi, pul qaytarildi") : t("Almashtirildi")}</button>
                </ActionForm>
              )}
              <details>
                <summary className="link">{t("Rad etish")}</summary>
                <ActionForm action={act}>
                  <input type="hidden" name="action" value="reject" />
                  <label className="field"><span>{t("Sababi (mijozga ko'rinadi)")}</span><input name="note" required maxLength={300} placeholder={t("Masalan: yorlig'i olingan")} /></label>
                  <button className="button danger wide">{t("Rad etish")}</button>
                </ActionForm>
              </details>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
