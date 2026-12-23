import Link from "next/link";
import { EXCHANGE_STATUS, formatDateTime } from "@/lib/format";
import { listExchanges } from "@/server/exchanges";
import { requireStaff } from "@/server/session";
import { EXCHANGE_TONE } from "@/lib/exchange";

export const metadata = { title: "Almashtirish" };

export default async function ExchangesPage({ searchParams }: { searchParams: Promise<{ holat?: string }> }) {
  const actor = await requireStaff("owner", "operator", "seller");
  const all = (await searchParams).holat === "hammasi";
  const rows = await listExchanges(actor, !all);
  return (
    <>
      <h1>Almashtirish va qaytarish</h1>
      <nav className="tabs" aria-label="Holat">
        <Link href="/boshqaruv/almashtirish" aria-current={all ? undefined : "page"}>Ochiq</Link>
        <Link href="/boshqaruv/almashtirish?holat=hammasi" aria-current={all ? "page" : undefined}>Hammasi</Link>
      </nav>
      {rows.length ? (
        <table className="table cards">
          <thead><tr><th>So'rov</th><th>Mijoz</th><th>Tovar</th><th>Almashtirish</th><th>Sababi</th><th>Do'kon</th><th>Holat</th></tr></thead>
          <tbody>
            {rows.map(({ exchange, customer, store, items }) => (
              <tr key={exchange.id}>
                <td><Link href={`/boshqaruv/almashtirish/${exchange.id}`}>Buyurtma № {exchange.orderId}</Link><div className="muted">{formatDateTime(exchange.createdAt)}</div></td>
                <td data-label="Mijoz">{customer}</td>
                <td data-label="Tovar" className="items">{items.map((i) => i.sold.productName).join(", ")}</td>
                <td data-label="Almashtirish"><span>{items.map((i) => `${i.sold.variantLabel} → ${i.newLabel ?? "pul qaytariladi"}`).join(", ")}</span></td>
                <td data-label="Sababi">{items.map((i) => i.reason).join(", ")}</td>
                <td data-label="Do'kon">{store}</td>
                <td data-label="Holat"><span className={`status ${EXCHANGE_TONE[exchange.status]}`}>{EXCHANGE_STATUS[exchange.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty"><b>{all ? "Hali so'rov bo'lmagan" : "Ochiq so'rov yo'q"}</b><p>Yangi so'rovni mijoz buyurtma sahifasidan yuboradi yoki siz topshirilgan buyurtma ichida ochasiz.</p></div>}
    </>
  );
}
