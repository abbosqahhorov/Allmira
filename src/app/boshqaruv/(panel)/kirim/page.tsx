import Link from "next/link";
import { formatDay, formatNumber, formatSom } from "@/lib/format";
import { requireStaff } from "@/server/session";
import { listReceipts, listSuppliers, receiptTotals } from "@/server/suppliers";

export const metadata = { title: "Kirimlar" };

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ kimdan?: string }> }) {
  await requireStaff("owner");
  const { kimdan } = await searchParams;
  const suppliers = await listSuppliers();
  const supplier = suppliers.find((x) => String(x.s.id) === kimdan)?.s;
  const [rows, totals] = await Promise.all([listReceipts({ supplierId: supplier?.id }), receiptTotals()]);
  return (
    <>
      <div className="page-head">
        <h1>Kirimlar</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kirim/yetkazib-beruvchilar">Yetkazib beruvchilar</Link><Link className="button" href="/boshqaruv/kirim/yangi">Yangi kirim</Link></div>
      </div>
      <div className="kpis">
        <div><span>Shu oy olindi</span><b>{formatNumber(totals.monthQty)} ta</b><small>{formatSom(totals.monthCost)}</small></div>
        <div><span>Omborda qolgani</span><b>{formatNumber(totals.leftQty)} ta</b><small>{formatSom(totals.leftCost)}, olingan narxida</small></div>
        <div><span>Eng eski partiya</span><b>{totals.oldest ? `${totals.oldest.days} kun` : "Yo'q"}</b><small>{totals.oldest?.name}</small></div>
      </div>
      <section className="panel flush">
        {suppliers.length > 0 && (
          <form className="filters-row">
            <label className="field"><span>Kimdan</span><select name="kimdan" defaultValue={supplier?.id ?? ""}><option value="">Hammasi</option>{suppliers.map(({ s }) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <button className="button soft">Ko'rsatish</button>
          </form>
        )}
        {rows.length ? (
          <table className="table cards">
            <thead><tr><th>Kirim</th><th>Tovar</th><th>Do'kon</th><th>Kimdan</th><th className="number">Soni</th><th className="number">Olingan narxi jami</th><th className="number">Qolgani</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap"><Link className="link" href={`/boshqaruv/kirim/${r.id}`}>№ {r.id}, {formatDay(r.receivedOn)}</Link></td>
                  <td data-label="Tovar" className="items">{r.items}</td><td data-label="Do'kon">{r.store}</td><td data-label="Kimdan">{r.supplier ?? "Yozilmagan"}</td>
                  <td data-label="Soni" className="number">{formatNumber(r.qty)} ta</td><td data-label="Jami" className="number">{formatSom(r.cost)}</td><td data-label="Qolgani" className="number">{formatNumber(r.left)} ta</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty"><b>Hali kirim yo'q</b></div>}
      </section>
      <p className="muted">Avval kelgan partiya avval sotilgan deb hisoblanadi.</p>
    </>
  );
}
