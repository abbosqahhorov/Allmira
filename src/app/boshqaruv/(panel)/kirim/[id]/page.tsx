import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDay, formatNumber, formatSom, lineTotal } from "@/lib/format";
import { requireStaff } from "@/server/session";
import { getReceipt } from "@/server/suppliers";

export const metadata = { title: "Kirim" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const receipt = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getReceipt(id) : null;
  if (!receipt) notFound();
  const { lines } = receipt;
  const sum = (of: (l: (typeof lines)[number]) => number) => lines.reduce((n, l) => n + of(l), 0);
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kirim">Kirimlar</Link> / № {id}</nav>
      <div className="page-head">
        <h1>№ {id} kirim</h1>
        {lines.length > 0 && <Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${[...new Set(lines.map((l) => l.productId))].join()}`}>Yorliq chop etish</Link>}
      </div>
      <div className="kpis">
        <div><span>Keldi</span><b>{formatNumber(sum((l) => l.qty))} ta</b><small>{formatDay(receipt.receivedOn)}, {receipt.store}</small></div>
        <div><span>Olingan narxi jami</span><b>{formatSom(sum((l) => lineTotal(l.unitCost, l.qty, l.unit)))}</b><small>{receipt.supplier ?? "Yetkazib beruvchi yozilmagan"}</small></div>
        <div><span>Qolgani</span><b>{formatNumber(sum((l) => l.left))} ta</b><small>Hamma do'konda</small></div>
      </div>
      <section className="panel flush">
        <table className="table cards">
          <thead><tr><th>Tovar</th><th className="number">Soni</th><th className="number">1 donasi</th><th className="number">Jami</th><th className="number">Qolgani</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="product-cell">{l.image ? <Image className="thumb" src={l.image} alt="" width={88} height={108} /> : <span className="thumb" />}<span><Link className="link" href={`/boshqaruv/tovarlar/${l.productId}`}>{l.name}</Link>{l.label && <span className="muted">{l.label}</span>}</span></td>
                <td data-label="Soni" className="number">{formatNumber(l.qty)} ta</td><td data-label="1 donasi" className="number">{formatSom(l.unitCost)}</td>
                <td data-label="Jami" className="number">{formatSom(lineTotal(l.unitCost, l.qty, l.unit))}</td><td data-label="Qolgani" className="number">{formatNumber(l.left)} ta</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted">{[receipt.staff && `Kiritgan: ${receipt.staff}`, receipt.note && `Izoh: ${receipt.note}`].filter(Boolean).join(". ")}</p>
    </>
  );
}
