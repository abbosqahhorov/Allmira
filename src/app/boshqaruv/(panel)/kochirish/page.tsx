import { ActionForm } from "@/components/admin/form";
import { TransferForm } from "@/components/admin/transfer-form";
import { TRANSFER_STATUS } from "@/lib/format";
import { isManager } from "@/server/actor";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { listFreeStock, listTransfers } from "@/server/transfers";
import { updateTransfer } from "../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Ko'chirish") });

export default async function TransfersPage() {
  const t = await getT();
  const actor = await requireStaff("owner", "operator", "seller");
  const [stores, free, transfers] = await Promise.all([getStores(), listFreeStock(actor), listTransfers(actor)]);
  const open = transfers.filter((t) => t.transfer.status === "sent");
  const closed = transfers.filter((t) => t.transfer.status !== "sent");
  return (
    <>
      <h1>{t("Do'konlar orasida ko'chirish")}</h1>
      <div className="columns main-first">
        <div className="stack">
          {!open.length && <div className="panel"><b>{t("Yo'lda jo'natma yo'q")}</b></div>}
          {open.map(({ transfer, from, to, sender, items, canAccept, canCancel }) => (
            <section key={transfer.id} className="panel stack">
              <div className="page-head"><h2>№ {transfer.id}: {from} → {to}</h2><span className="status in_transit">{TRANSFER_STATUS.sent}</span></div>
              <p className="muted">{sender}, {t.dateTime(transfer.sentAt)}{transfer.note && `. ${transfer.note}`}</p>
              {canAccept ? (
                <ActionForm action={updateTransfer.bind(null, transfer.id)}>
                  {items.map((i) => (
                    <div key={i.variantId} className="count-line">
                      <span><b>{i.name}</b><span className="muted">{t("{n} ta jo'natilgan", { n: i.sent })}</span></span>
                      <input type="hidden" name="variantId" value={i.variantId} />
                      <label className="field"><span>{t("Nechta keldi")}</span><input name="qty" inputMode="numeric" required defaultValue={i.sent} /></label>
                    </div>
                  ))}
                  <button className="button">{t("Qabul qilish")}</button>
                </ActionForm>
              ) : <ul className="history">{items.map((i) => <li key={i.variantId}><b>{i.name}</b>{`, ${t("{n} ta", { n: i.sent })}`}</li>)}</ul>}
              {canCancel && (
                <details>
                  <summary className="link">{t("Bekor qilish")}</summary>
                  <ActionForm action={updateTransfer.bind(null, transfer.id)}>
                    <input type="hidden" name="action" value="cancel" />
                    <p>{t("Hamma tovar qaytadi: {from}", { from })}</p>
                    <button className="button danger">{t("Ko'chirishni bekor qilish")}</button>
                  </ActionForm>
                </details>
              )}
            </section>
          ))}
        </div>
        <TransferForm stores={stores} stock={free} ownStoreId={isManager(actor) ? null : actor.storeId} />
      </div>
      {closed.length > 0 && (
        <>
          <h2>{t("Oldingilari")}</h2>
          <table className="table cards">
            <thead><tr><th>{t("Raqam")}</th><th>{t("Tovar")}</th><th>{t("Qayerdan")}</th><th>{t("Qayerga")}</th><th className="number">{t("Soni")}</th><th>{t("Holat")}</th></tr></thead>
            <tbody>
              {closed.map(({ transfer, from, to, items }) => {
                const sent = items.reduce((sum, i) => sum + i.sent, 0);
                const received = items.reduce((sum, i) => sum + (i.received ?? 0), 0);
                const missing = transfer.status === "received" && received < sent;
                return (
                  <tr key={transfer.id}>
                    <td><b>№ {transfer.id}</b><div className="muted">{t.dateTime(transfer.sentAt)}</div></td>
                    <td data-label={t("Tovar")} className="items">{items.map((i) => `${i.name} × ${i.sent}`).join(", ")}</td>
                    <td data-label={t("Qayerdan")}>{from}</td>
                    <td data-label={t("Qayerga")}>{to}</td>
                    <td data-label={t("Soni")} className="number">{missing ? <b className="minus">{t("{sent} tadan {n} ta", { sent, n: received })}</b> : t("{n} ta", { n: sent })}</td>
                    <td data-label={t("Holat")}><span className={`status ${transfer.status === "received" ? "delivered" : "cancelled"}`}>{t.say(TRANSFER_STATUS[transfer.status])}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      <p className="muted">{t("Yo'ldagi tovar hech qaysi do'konda sotuvga chiqmaydi.")}</p>
    </>
  );
}
