import Link from "next/link";
import { EXCHANGE_STATUS } from "@/lib/format";
import { listExchanges } from "@/server/exchanges";
import { requireStaff } from "@/server/session";
import { EXCHANGE_TONE } from "@/lib/exchange";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Almashtirish") });

export default async function ExchangesPage({ searchParams }: { searchParams: Promise<{ holat?: string }> }) {
  const t = await getT();
  const actor = await requireStaff("owner", "operator", "seller");
  const all = (await searchParams).holat === "hammasi";
  const rows = await listExchanges(actor, !all);
  return (
    <>
      <h1>{t("Almashtirish va qaytarish")}</h1>
      <nav className="tabs" aria-label={t("Holat")}>
        <Link href="/boshqaruv/almashtirish" aria-current={all ? undefined : "page"}>{t("Ochiq")}</Link>
        <Link href="/boshqaruv/almashtirish?holat=hammasi" aria-current={all ? "page" : undefined}>{t("Hammasi")}</Link>
      </nav>
      {rows.length ? (
        <table className="table cards">
          <thead><tr><th>{t("So'rov")}</th><th>{t("Mijoz")}</th><th>{t("Tovar")}</th><th>{t("Almashtirish")}</th><th>{t("Sababi")}</th><th>{t("Do'kon")}</th><th>{t("Holat")}</th></tr></thead>
          <tbody>
            {rows.map(({ exchange, customer, store, items }) => (
              <tr key={exchange.id}>
                <td><Link href={`/boshqaruv/almashtirish/${exchange.id}`}>{t("Buyurtma № {orderId}", { orderId: exchange.orderId })}</Link><div className="muted">{t.dateTime(exchange.createdAt)}</div></td>
                <td data-label={t("Mijoz")}>{customer}</td>
                <td data-label={t("Tovar")} className="items">{items.map((i) => i.sold.productName).join(", ")}</td>
                <td data-label={t("Almashtirish")}><span>{items.map((i) => `${i.sold.variantLabel} → ${i.newLabel ?? t("pul qaytariladi")}`).join(", ")}</span></td>
                <td data-label={t("Sababi")}>{items.map((i) => i.reason).join(", ")}</td>
                <td data-label={t("Do'kon")}>{store}</td>
                <td data-label={t("Holat")}><span className={`status ${EXCHANGE_TONE[exchange.status]}`}>{t.say(EXCHANGE_STATUS[exchange.status])}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty"><b>{all ? t("Hali so'rov bo'lmagan") : t("Ochiq so'rov yo'q")}</b><p>{t("Yangi so'rovni mijoz buyurtma sahifasidan yuboradi yoki siz topshirilgan buyurtma ichida ochasiz.")}</p></div>}
    </>
  );
}
