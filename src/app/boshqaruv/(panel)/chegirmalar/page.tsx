import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { tashkentDay } from "@/lib/format";
import { lastDay, listDiscounts } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { endDiscount } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Chegirmalar") });

export default async function DiscountsPage() {
  const t = await getT();
  await requireStaff("owner");
  const rows = await listDiscounts();
  const now = new Date();
  return (
    <>
      <div className="page-head"><h1>{t("Chegirmalar")}</h1><Link className="button" href="/boshqaruv/tovarlar">{t("Chegirma qo'yish")}</Link></div>
      <p className="muted">{t("Chegirma qo'yish uchun Tovarlar sahifasida tovarlarni belgilang va “Chegirma va narx” tugmasini bosing.")}</p>
      {rows.length ? (
        <table className="table cards">
          <thead><tr><th>{t("Tovar")}</th><th>{t("Chegirma")}</th><th>{t("Narxi")}</th><th>{t("Muddati")}</th><th>{t("Holat")}</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => {
              const waits = r.from && r.from > now;
              return (
                <tr key={r.id}>
                  <td className="wide"><div className="product-cell">{r.image ? <Image className="thumb" src={r.image} alt="" width={88} height={108} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${r.id}`}>{r.name}</Link></div></td>
                  <td data-label={t("Chegirma")}><b className="sale">−{r.percent}%</b></td>
                  <td data-label={t("Narxi")} className="nowrap price-cell"><span><b>{t.som(r.salePrice)}</b> <s className="muted">{t.som(r.price)}</s></span></td>
                  <td data-label={t("Muddati")}>{[r.from && t("{day}dan", { day: t.day(tashkentDay(r.from)) }), r.until && t("{day}gacha", { day: t.day(lastDay(r.until)) })].filter(Boolean).join(" ") || t("Muddatsiz")}</td>
                  <td data-label={t("Holat")}><span className={`status ${waits ? "new" : "active"}`}>{waits ? t("Rejada") : t("Ishlayapti")}</span></td>
                  <td><ActionForm action={endDiscount.bind(null, r.id)}><button className="link">{t("Olib tashlash")}</button></ActionForm></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <div className="empty"><b>{t("Hozir chegirma yo'q")}</b></div>}
    </>
  );
}
