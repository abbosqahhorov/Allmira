import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { COUNT_STATUS, formatDateTime } from "@/lib/format";
import { isManager } from "@/server/actor";
import { getCategories, getStores } from "@/server/catalog";
import { listCounts } from "@/server/counts";
import { requireStaff } from "@/server/session";
import { openCount } from "../../stock-actions";

export const metadata = { title: "Inventarizatsiya" };

const TONE = { counting: "", submitted: "new", approved: "delivered", cancelled: "cancelled" };

export default async function CountsPage() {
  const actor = await requireStaff("owner", "operator", "seller");
  const [stores, categories, counts] = await Promise.all([getStores(), getCategories(), listCounts(actor)]);
  const allowed = isManager(actor) ? stores : stores.filter((s) => s.id === actor.storeId);
  return (
    <>
      <h1>Inventarizatsiya</h1>
      <div className="columns">
        {counts.length ? (
          <table className="table cards">
            <thead><tr><th>Sanoq</th><th>Qayer</th><th>Kim boshladi</th><th className="number">Farq</th><th>Holat</th></tr></thead>
            <tbody>
              {counts.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/boshqaruv/sanoq/${c.id}`}>№ {c.id}</Link><div className="muted">{formatDateTime(c.createdAt)}</div></td>
                  <td data-label="Qayer">{c.store}, {c.category ?? "hammasi"}</td>
                  <td data-label="Kim boshladi">{c.startedBy}</td>
                  <td data-label="Farq" className="number">{c.status === "counting" ? `${c.done}/${c.total} sanaldi` : c.differences ? <b className="minus">{c.differences} ta</b> : "Yo'q"}</td>
                  <td data-label="Holat"><span className={`status ${TONE[c.status]}`}>{COUNT_STATUS[c.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="panel"><b>Hali sanoq bo'lmagan</b></div>}
        <section className="panel">
          <h2>Yangi sanoq</h2>
          <ActionForm action={openCount}>
            <label className="field"><span>Do'kon</span><select name="storeId" required defaultValue={allowed.length === 1 ? allowed[0]!.id : ""}><option value="" disabled>Tanlang</option>{allowed.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>Nimani sanaymiz</span><select name="categoryId" defaultValue=""><option value="">Butun do'kon</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <button className="button">Boshlash</button>
          </ActionForm>
          <p className="muted">Sanoq paytida do'kon savdoni to'xtatmaydi.</p>
        </section>
      </div>
    </>
  );
}
