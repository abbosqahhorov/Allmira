import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { requireRight } from "@/server/session";
import { listReceipts, listSuppliers, receiptTotals } from "@/server/suppliers";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kirimlar") });

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ kimdan?: string }> }) {
  const t = await getT();
  await requireRight("kirim");
  const { kimdan } = await searchParams;
  const suppliers = await listSuppliers();
  const supplier = suppliers.find((x) => String(x.s.id) === kimdan)?.s;
  const [rows, totals] = await Promise.all([listReceipts({ supplierId: supplier?.id }), receiptTotals()]);
  return (
    <>
      <div className="page-head">
        <h1>{t("Kirimlar")}</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kirim/yetkazib-beruvchilar">{t("Yetkazib beruvchilar")}</Link><Link className="button" href="/boshqaruv/kirim/yangi">{t("Yangi kirim")}</Link></div>
      </div>
      <div className="kpis">
        <div><span>{t("Shu oy olindi")}</span><b>{t("{n} ta", { n: formatNumber(totals.monthQty) })}</b><small>{t.som(totals.monthCost)}</small></div>
        <div><span>{t("Omborda qolgani")}</span><b>{t("{n} ta", { n: formatNumber(totals.leftQty) })}</b><small>{t("{som}, olingan narxida", { som: t.som(totals.leftCost) })}</small></div>
        <div><span>{t("Eng eski partiya")}</span><b>{totals.oldest ? t("{n} kun", { n: totals.oldest.days }) : t("Yo'q")}</b><small>{totals.oldest?.name}</small></div>
      </div>
      <section className="panel flush">
        {suppliers.length > 0 && (
          <form className="filters-row">
            <label className="field"><span>{t("Kimdan")}</span><select name="kimdan" defaultValue={supplier?.id ?? ""}><option value="">{t("Hammasi")}</option>{suppliers.map(({ s }) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <button className="button soft">{t("Ko'rsatish")}</button>
          </form>
        )}
        {rows.length ? (
          <table className="table cards">
            <thead><tr><th>{t("Kirim")}</th><th>{t("Tovar")}</th><th>{t("Do'kon")}</th><th>{t("Kimdan")}</th><th className="number">{t("Soni")}</th><th className="number">{t("Olingan narxi jami")}</th><th className="number">{t("Qolgani")}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap"><Link className="link" href={`/boshqaruv/kirim/${r.id}`}>№ {r.id}, {t.day(r.receivedOn)}</Link></td>
                  <td data-label={t("Tovar")} className="items">{r.items}</td><td data-label={t("Do'kon")}>{r.store}</td><td data-label={t("Kimdan")}>{r.supplier ?? t("Yozilmagan")}</td>
                  <td data-label={t("Soni")} className="number">{t("{n} ta", { n: formatNumber(r.qty) })}</td><td data-label={t("Jami")} className="number">{t.som(r.cost)}</td><td data-label={t("Qolgani")} className="number">{t("{n} ta", { n: formatNumber(r.left) })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty"><b>{t("Hali kirim yo'q")}</b></div>}
      </section>
      <p className="muted">{t("Avval kelgan partiya avval sotilgan deb hisoblanadi.")}</p>
    </>
  );
}
