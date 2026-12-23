import { notFound } from "next/navigation";
import { CountForm } from "@/components/admin/count-form";
import { ActionForm } from "@/components/admin/form";
import { COUNT_STATUS, formatDateTime, formatSom } from "@/lib/format";
import { listVariants } from "@/server/admin-orders";
import { getCount } from "@/server/counts";
import { requireStaff } from "@/server/session";
import { updateCount } from "../../../stock-actions";

export const metadata = { title: "Sanoq" };

const REASONS = ["", "Do'konda sotilgan", "Yaroqsiz", "Boshqa do'konda", "Kirimda xato"];
const TONE = { counting: "", submitted: "new", approved: "delivered", cancelled: "cancelled" };

export default async function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff("owner", "operator", "seller");
  const id = Number((await params).id);
  const data = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCount(actor, id) : null;
  if (!data) notFound();
  const { count, items } = data;
  const act = updateCount.bind(null, count.id);
  const counting = count.status === "counting";
  const owner = actor.role === "owner";
  const listed = new Set(items.map((i) => i.variantId));
  const others = counting ? (await listVariants()).filter((v) => !listed.has(v.id)) : [];
  const differences = items.filter((i) => i.counted !== null && i.counted !== i.expected);
  const sum = (sign: 1 | -1) => {
    const rows = differences.filter((i) => Math.sign(i.counted! - i.expected) === sign);
    return { qty: rows.reduce((n, i) => n + Math.abs(i.counted! - i.expected), 0), price: rows.reduce((n, i) => n + Math.abs(i.counted! - i.expected) * i.price, 0) };
  };
  const less = sum(-1);
  const more = sum(1);

  return (
    <>
      <div className="page-head">
        <div><h1>Sanoq № {count.id}</h1><p className="muted">{data.store}, {data.category ?? "butun do'kon"}, {formatDateTime(count.createdAt)}</p></div>
        <span className={`status ${TONE[count.status]}`}>{COUNT_STATUS[count.status]}</span>
      </div>
      {counting ? (
        <div className="columns main-first">
          <CountForm action={act} items={items.map(({ variantId, name, barcode, image, counted }) => ({ variantId, name, barcode, image, counted }))} />
          <div className="stack">
            <section className="panel">
              <h2>Ro'yxatda yo'q tovar topildimi?</h2>
              <ActionForm action={act} resetOnOk>
                <input type="hidden" name="action" value="add" />
                <label className="field"><span>Tovar</span><select name="variantId" required defaultValue=""><option value="" disabled>Tanlang</option>{others.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
                <button className="button soft">Ro'yxatga qo'shish</button>
              </ActionForm>
            </section>
            <section className="panel">
              <p className="muted">Mijoz uchun olib qo'yilgan, lekin hali do'kondagi tovarni ham sanang. Kuryerga berilganini sanamang.</p>
              <details>
                <summary className="link">Sanoqni bekor qilish</summary>
                <ActionForm action={act}><input type="hidden" name="action" value="cancel" /><p>Yozilgan sonlar hisobga o'tmaydi.</p><button className="button danger">Bekor qilish</button></ActionForm>
              </details>
            </section>
          </div>
        </div>
      ) : (
        <>
          <div className="stats">
            <div><b>{items.reduce((n, i) => n + (i.counted ?? 0), 0)} ta</b><span>Sanaldi</span></div>
            <div className={less.qty ? "alert" : undefined}><b>{less.qty} ta</b><span>Kam chiqdi{less.qty > 0 && `, ${formatSom(less.price)}`}</span></div>
            <div><b>{more.qty} ta</b><span>Ortiq chiqdi{more.qty > 0 && `, ${formatSom(more.price)}`}</span></div>
          </div>
          <section className="panel">
            <h2>{differences.length ? "Farqlar" : "Farq yo'q, hammasi to'g'ri"}</h2>
            <ActionForm action={act}>
              {differences.length > 0 && (
                <table className="table cards flat">
                  <thead><tr><th>Tovar</th><th className="number">Bazada</th><th className="number">Sanaldi</th><th className="number">Farq</th><th>Sababi</th></tr></thead>
                  <tbody>
                    {differences.map((i) => {
                      const diff = i.counted! - i.expected;
                      return (
                        <tr key={i.variantId}>
                          <td><b>{i.name}</b></td>
                          <td data-label="Bazada" className="number">{i.expected}</td>
                          <td data-label="Sanaldi" className="number">{i.counted}</td>
                          <td data-label="Farq" className="number"><b className={diff < 0 ? "minus" : "plus"}>{diff > 0 ? "+" : "−"}{Math.abs(diff)}</b></td>
                          <td data-label="Sababi">
                            {count.status === "submitted" && owner
                              ? <select name={`reason-${i.variantId}`} aria-label={`Sababi: ${i.name}`} defaultValue="">{REASONS.map((r) => <option key={r} value={r}>{r || "Aniqlanmagan"}</option>)}</select>
                              : i.reason || "Aniqlanmagan"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {count.status === "submitted" && (owner ? (
                <div className="buttons">
                  <button className="button" name="action" value="approve">{differences.length ? "Tasdiqlash, qoldiqni to'g'rilash" : "Tasdiqlash"}</button>
                  {differences.length > 0 && <button className="button soft" name="action" value="recount">Farqlisini qayta sanash</button>}
                  <button className="button danger" name="action" value="cancel">Bekor qilish</button>
                </div>
              ) : <p className="muted">Qoldiq egasi tasdiqlagandan keyin o'zgaradi.</p>)}
            </ActionForm>
          </section>
        </>
      )}
    </>
  );
}
