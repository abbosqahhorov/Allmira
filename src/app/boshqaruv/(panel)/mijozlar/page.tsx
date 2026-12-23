import Link from "next/link";
import { formatAgo, formatPhone, formatSom } from "@/lib/format";
import { listCustomers } from "@/server/people";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Mijozlar" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await requireStaff("owner", "operator");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const customers = await listCustomers(query);
  return (
    <>
      <div className="page-head"><h1>Mijozlar</h1>{actor.role === "owner" && <a className="button soft" href="/boshqaruv/eksport/mijozlar" download>Excel'ga olish</a>}</div>
      <form className="search-form wide" role="search"><input name="q" type="search" defaultValue={query} placeholder="Ism yoki telefon" aria-label="Mijoz qidirish" /><button className="button">Topish</button></form>
      {customers.length ? (
        <table className="table cards">
          <thead><tr><th>Mijoz</th><th>Telefon</th><th className="number">Buyurtma</th><th className="number">Olgan tovarlari</th><th>Oxirgi buyurtma</th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="row-link">
                <td><Link href={`/boshqaruv/mijozlar/${c.id}`}>{c.name || "Ismi yozilmagan"}</Link></td>
                <td data-label="Telefon" className="nowrap">{formatPhone(c.phone)}</td>
                <td data-label="Buyurtma" className="number">{c.orders} ta</td>
                <td data-label="Olgan tovarlari" className="number"><b>{formatSom(c.spent)}</b></td>
                <td data-label="Oxirgisi">{c.last ? formatAgo(new Date(c.last)) : "Yo'q"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty"><b>{query ? "Bunday mijoz yo'q" : "Hali mijoz yo'q"}</b><p>Mijoz birinchi buyurtma bilan o'zi qo'shiladi.</p></div>}
    </>
  );
}
