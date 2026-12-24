import Link from "next/link";
import { formatAgo, formatPhone } from "@/lib/format";
import { listCustomers } from "@/server/people";
import { can } from "@/server/actor";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Mijozlar") });

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT();
  const actor = await requireRight("mijozlar");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const customers = await listCustomers(query);
  return (
    <>
      <div className="page-head"><h1>{t("Mijozlar")}</h1>{can(actor, "eksport") && <a className="button soft" href="/boshqaruv/eksport/mijozlar" download>{t("Excel'ga olish")}</a>}</div>
      <form className="search-form wide" role="search"><input name="q" type="search" defaultValue={query} placeholder={t("Ism yoki telefon")} aria-label={t("Mijoz qidirish")} /><button className="button">{t("Topish")}</button></form>
      {customers.length ? (
        <table className="table cards">
          <thead><tr><th>{t("Mijoz")}</th><th>{t("Telefon")}</th><th className="number">{t("Buyurtma")}</th><th className="number">{t("Olgan tovarlari")}</th><th>{t("Oxirgi buyurtma")}</th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="row-link">
                <td><Link href={`/boshqaruv/mijozlar/${c.id}`}>{c.name || t("Ismi yozilmagan")}</Link></td>
                <td data-label={t("Telefon")} className="nowrap">{formatPhone(c.phone)}</td>
                <td data-label={t("Buyurtma")} className="number">{t("{n} ta", { n: c.orders })}</td>
                <td data-label={t("Olgan tovarlari")} className="number"><b>{t.som(c.spent)}</b></td>
                <td data-label={t("Oxirgisi")}>{c.last ? t.say(formatAgo(new Date(c.last))) : t("Yo'q")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty"><b>{query ? t("Bunday mijoz yo'q") : t("Hali mijoz yo'q")}</b><p>{t("Mijoz birinchi buyurtma bilan o'zi qo'shiladi.")}</p></div>}
    </>
  );
}
