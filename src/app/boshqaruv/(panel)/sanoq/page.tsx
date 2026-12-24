import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { COUNT_STATUS } from "@/lib/format";
import { isManager } from "@/server/actor";
import { getCategories, getStores } from "@/server/catalog";
import { listCounts } from "@/server/counts";
import { requireStaff } from "@/server/session";
import { openCount } from "../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Inventarizatsiya") });

const TONE = { counting: "", submitted: "new", approved: "delivered", cancelled: "cancelled" };

export default async function CountsPage() {
  const t = await getT();
  const actor = await requireStaff("owner", "operator", "seller");
  const [stores, categories, counts] = await Promise.all([getStores(), getCategories(), listCounts(actor)]);
  const allowed = isManager(actor) ? stores : stores.filter((s) => s.id === actor.storeId);
  return (
    <>
      <h1>{t("Inventarizatsiya")}</h1>
      <div className="columns">
        {counts.length ? (
          <table className="table cards">
            <thead><tr><th>{t("Sanoq")}</th><th>{t("Qayer")}</th><th>{t("Kim boshladi")}</th><th className="number">{t("Farq")}</th><th>{t("Holat")}</th></tr></thead>
            <tbody>
              {counts.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/boshqaruv/sanoq/${c.id}`}>№ {c.id}</Link><div className="muted">{t.dateTime(c.createdAt)}</div></td>
                  <td data-label={t("Qayer")}>{c.store}, {c.category ?? "hammasi"}</td>
                  <td data-label={t("Kim boshladi")}>{c.startedBy}</td>
                  <td data-label={t("Farq")} className="number">{c.status === "counting" ? t("{done}/{total} sanaldi", { done: c.done, total: c.total }) : c.differences ? <b className="minus">{t("{n} ta", { n: c.differences })}</b> : t("Yo'q")}</td>
                  <td data-label={t("Holat")}><span className={`status ${TONE[c.status]}`}>{t.say(COUNT_STATUS[c.status])}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="panel"><b>{t("Hali sanoq bo'lmagan")}</b></div>}
        <section className="panel">
          <h2>{t("Yangi sanoq")}</h2>
          <ActionForm action={openCount}>
            <label className="field"><span>{t("Do'kon")}</span><select name="storeId" required defaultValue={allowed.length === 1 ? allowed[0]!.id : ""}><option value="" disabled>{t("Tanlang")}</option>{allowed.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>{t("Nimani sanaymiz")}</span><select name="categoryId" defaultValue=""><option value="">{t("Butun do'kon")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <button className="button">{t("Boshlash")}</button>
          </ActionForm>
          <p className="muted">{t("Sanoq paytida do'kon savdoni to'xtatmaydi.")}</p>
        </section>
      </div>
    </>
  );
}
