import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { isManager } from "@/server/actor";
import { listCourierCash, listHandovers } from "@/server/cash";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { takeCash } from "../../manage-actions";

export const metadata = { title: "Kuryerlardagi pul" };

export default async function CashPage() {
  const actor = await requireStaff("owner", "operator", "seller");
  const [couriers, handovers, allStores] = await Promise.all([listCourierCash(), listHandovers(), getStores()]);
  const manager = isManager(actor);
  const stores = manager ? allStores : allStores.filter((s) => s.id === actor.storeId);
  const history = manager ? handovers : handovers.filter((x) => x.h.storeId === actor.storeId);
  return (
    <>
      <h1>Kuryerlardagi pul</h1>
      {!couriers.length && <div className="empty"><Icon name="wallet" /><b>Kuryer yo'q</b><p>Xodimlar sahifasida kuryer qo'shing.</p></div>}
      <div className="halves">
        {couriers.map((c) => (
          <section key={c.id} className="panel stack">
            <div className="panel-head"><h2>{c.name}</h2><span className={`status ${c.owes > 0 ? "new" : "active"}`}>{c.owes > 0 ? "Topshirmagan" : "Hammasi topshirilgan"}</span></div>
            <dl className="pairs">
              <div><dt>Bugun mijozlardan oldi</dt><dd>{formatSom(c.today)}</dd></div>
              <div><dt>Hozir qo'lida</dt><dd><b className="big">{formatSom(Math.max(0, c.owes))}</b></dd></div>
            </dl>
            {c.owes > 0 && (
              <details>
                <summary className="button">Pulni qabul qilish</summary>
                <ActionForm key={c.owes} action={takeCash.bind(null, c.id)}>
                  {stores.length > 1
                    ? <label className="field"><span>Qaysi do'konda</span><select name="storeId" required defaultValue=""><option value="" disabled>Tanlang</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                    : <input type="hidden" name="storeId" value={stores[0]?.id ?? ""} />}
                  <label className="field"><span>Sanab olingan summa, so'm</span><input name="amount" inputMode="numeric" required defaultValue={formatNumber(c.owes)} /></label>
                  <label className="field"><span>Izoh (kam bo'lsa, sababi)</span><input name="note" maxLength={300} /></label>
                  <button className="button">Qabul qildim</button>
                </ActionForm>
              </details>
            )}
          </section>
        ))}
      </div>
      {history.length > 0 && (
        <section className="panel flush">
          <div className="panel-head"><h2>Topshirilganlar</h2></div>
          <table className="table cards">
            <thead><tr><th>Qachon</th><th>Kuryer</th><th>Kim oldi</th><th className="number">Qo'lida edi</th><th className="number">Topshirdi</th><th className="number">Farqi</th></tr></thead>
            <tbody>
              {history.map(({ h, courier, taker, store }) => (
                <tr key={h.id}>
                  <td>{formatDateTime(h.createdAt)}</td><td data-label="Kuryer"><b>{courier}</b></td><td data-label="Kim oldi">{taker}, {store}</td>
                  <td data-label="Qo'lida edi" className="number">{formatSom(h.expected)}</td><td data-label="Topshirdi" className="number"><b>{formatSom(h.amount)}</b></td>
                  <td data-label="Farqi" className="number">{h.expected > h.amount ? <span className="minus">{formatSom(h.expected - h.amount)}<div>{h.note}</div></span> : "Yo'q"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="muted">Faqat naqd pul hisoblanadi. Kam topshirilgan pul kuryerning qarzi bo'lib qoladi.</p>
    </>
  );
}
