import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { isManager } from "@/server/actor";
import { listCourierCash, listHandovers } from "@/server/cash";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { takeCash } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kuryerlardagi pul") });

export default async function CashPage() {
  const t = await getT();
  const actor = await requireStaff("owner", "operator", "seller");
  const [couriers, handovers, allStores] = await Promise.all([listCourierCash(), listHandovers(), getStores()]);
  const manager = isManager(actor);
  const stores = manager ? allStores : allStores.filter((s) => s.id === actor.storeId);
  const history = manager ? handovers : handovers.filter((x) => x.h.storeId === actor.storeId);
  return (
    <>
      <h1>{t("Kuryerlardagi pul")}</h1>
      {!couriers.length && <div className="empty"><Icon name="wallet" /><b>{t("Kuryer yo'q")}</b><p>{t("Xodimlar sahifasida kuryer qo'shing.")}</p></div>}
      <div className="halves">
        {couriers.map((c) => (
          <section key={c.id} className="panel stack">
            <div className="panel-head"><h2>{c.name}</h2><span className={`status ${c.owes > 0 ? "new" : "active"}`}>{c.owes > 0 ? t("Topshirmagan") : t("Hammasi topshirilgan")}</span></div>
            <dl className="pairs">
              <div><dt>{t("Bugun mijozlardan oldi")}</dt><dd>{t.som(c.today)}</dd></div>
              <div><dt>{t("Hozir qo'lida")}</dt><dd><b className="big">{t.som(Math.max(0, c.owes))}</b></dd></div>
            </dl>
            {c.owes > 0 && (
              <details>
                <summary className="button">{t("Pulni qabul qilish")}</summary>
                <ActionForm key={c.owes} action={takeCash.bind(null, c.id)}>
                  {stores.length > 1
                    ? <label className="field"><span>{t("Qaysi do'konda")}</span><select name="storeId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                    : <input type="hidden" name="storeId" value={stores[0]?.id ?? ""} />}
                  <label className="field"><span>{t("Sanab olingan summa, so'm")}</span><input name="amount" inputMode="numeric" required defaultValue={formatNumber(c.owes)} /></label>
                  <label className="field"><span>{t("Izoh (kam bo'lsa, sababi)")}</span><input name="note" maxLength={300} /></label>
                  <button className="button">{t("Qabul qildim")}</button>
                </ActionForm>
              </details>
            )}
          </section>
        ))}
      </div>
      {history.length > 0 && (
        <section className="panel flush">
          <div className="panel-head"><h2>{t("Topshirilganlar")}</h2></div>
          <table className="table cards">
            <thead><tr><th>{t("Qachon")}</th><th>{t("Kuryer")}</th><th>{t("Kim oldi")}</th><th className="number">{t("Qo'lida edi")}</th><th className="number">{t("Topshirdi")}</th><th className="number">{t("Farqi")}</th></tr></thead>
            <tbody>
              {history.map(({ h, courier, taker, store }) => (
                <tr key={h.id}>
                  <td>{t.dateTime(h.createdAt)}</td><td data-label={t("Kuryer")}><b>{courier}</b></td><td data-label={t("Kim oldi")}>{taker}, {store}</td>
                  <td data-label={t("Qo'lida edi")} className="number">{t.som(h.expected)}</td><td data-label={t("Topshirdi")} className="number"><b>{t.som(h.amount)}</b></td>
                  <td data-label={t("Farqi")} className="number">{h.expected > h.amount ? <span className="minus">{t.som(h.expected - h.amount)}<div>{h.note}</div></span> : t("Yo'q")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="muted">{t("Faqat naqd pul hisoblanadi. Kam topshirilgan pul kuryerning qarzi bo'lib qoladi.")}</p>
    </>
  );
}
