import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatNumber, lineTotal } from "@/lib/format";
import { requireStaff } from "@/server/session";
import { getReceipt } from "@/server/suppliers";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kirim") });

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const id = Number((await params).id);
  const receipt = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getReceipt(id) : null;
  if (!receipt) notFound();
  const { lines } = receipt;
  const sum = (of: (l: (typeof lines)[number]) => number) => lines.reduce((n, l) => n + of(l), 0);
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kirim">{t("Kirimlar")}</Link> / № {id}</nav>
      <div className="page-head">
        <h1>{t("№ {id} kirim", { id })}</h1>
        {lines.length > 0 && <Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${[...new Set(lines.map((l) => l.productId))].join()}`}>{t("Yorliq chop etish")}</Link>}
      </div>
      <div className="kpis">
        <div><span>{t("Keldi")}</span><b>{t("{n} ta", { n: formatNumber(sum((l) => l.qty)) })}</b><small>{t.day(receipt.receivedOn)}, {receipt.store}</small></div>
        <div><span>{t("Olingan narxi jami")}</span><b>{t.som(sum((l) => lineTotal(l.unitCost, l.qty, l.unit)))}</b><small>{receipt.supplier ?? t("Yetkazib beruvchi yozilmagan")}</small></div>
        <div><span>{t("Qolgani")}</span><b>{t("{n} ta", { n: formatNumber(sum((l) => l.left)) })}</b><small>{t("Hamma do'konda")}</small></div>
      </div>
      <section className="panel flush">
        <table className="table cards">
          <thead><tr><th>{t("Tovar")}</th><th className="number">{t("Soni")}</th><th className="number">{t("1 donasi")}</th><th className="number">{t("Jami")}</th><th className="number">{t("Qolgani")}</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="product-cell">{l.image ? <Image className="thumb" src={l.image} alt="" width={88} height={108} /> : <span className="thumb" />}<span><Link className="link" href={`/boshqaruv/tovarlar/${l.productId}`}>{l.name}</Link>{l.label && <span className="muted">{l.label}</span>}</span></td>
                <td data-label={t("Soni")} className="number">{t("{n} ta", { n: formatNumber(l.qty) })}</td><td data-label={t("1 donasi")} className="number">{t.som(l.unitCost)}</td>
                <td data-label={t("Jami")} className="number">{t.som(lineTotal(l.unitCost, l.qty, l.unit))}</td><td data-label={t("Qolgani")} className="number">{t("{n} ta", { n: formatNumber(l.left) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted">{[receipt.staff && t("Kiritgan: {staff}", { staff: receipt.staff }), receipt.note && t("Izoh: {note}", { note: receipt.note })].filter(Boolean).join(". ")}</p>
    </>
  );
}
