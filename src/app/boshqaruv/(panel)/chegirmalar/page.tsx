import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { formatDay, formatSom, tashkentDay } from "@/lib/format";
import { lastDay, listDiscounts } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { endDiscount } from "../../manage-actions";

export const metadata = { title: "Chegirmalar" };

export default async function DiscountsPage() {
  await requireStaff("owner");
  const rows = await listDiscounts();
  const now = new Date();
  return (
    <>
      <div className="page-head"><h1>Chegirmalar</h1><Link className="button" href="/boshqaruv/tovarlar">Chegirma qo'yish</Link></div>
      <p className="muted">Chegirma qo'yish uchun Tovarlar sahifasida tovarlarni belgilang va “Chegirma va narx” tugmasini bosing.</p>
      {rows.length ? (
        <table className="table cards">
          <thead><tr><th>Tovar</th><th>Chegirma</th><th>Narxi</th><th>Muddati</th><th>Holat</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => {
              const waits = r.from && r.from > now;
              return (
                <tr key={r.id}>
                  <td className="wide"><div className="product-cell">{r.image ? <Image className="thumb" src={r.image} alt="" width={88} height={108} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${r.id}`}>{r.name}</Link></div></td>
                  <td data-label="Chegirma"><b className="sale">−{r.percent}%</b></td>
                  <td data-label="Narxi" className="nowrap price-cell"><span><b>{formatSom(r.salePrice)}</b> <s className="muted">{formatSom(r.price)}</s></span></td>
                  <td data-label="Muddati">{r.from && `${formatDay(tashkentDay(r.from))}dan `}{r.until ? `${formatDay(lastDay(r.until))}gacha` : !r.from && "Muddatsiz"}</td>
                  <td data-label="Holat"><span className={`status ${waits ? "new" : "active"}`}>{waits ? "Rejada" : "Ishlayapti"}</span></td>
                  <td><ActionForm action={endDiscount.bind(null, r.id)}><button className="link">Olib tashlash</button></ActionForm></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <div className="empty"><b>Hozir chegirma yo'q</b></div>}
    </>
  );
}
