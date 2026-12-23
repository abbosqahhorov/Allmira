import { ActionForm } from "@/components/admin/form";
import { PersonFields } from "@/components/admin/person-fields";
import { formatAgo, formatPhone, STAFF_ROLE } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { listStaff } from "@/server/people";
import { requireStaff } from "@/server/session";
import { addStaff, changeStaff } from "../../manage-actions";

export const metadata = { title: "Xodimlar" };

export default async function StaffPage() {
  const actor = await requireStaff("owner");
  const [people, stores] = await Promise.all([listStaff(), getStores()]);
  return (
    <>
      <h1>Xodimlar</h1>
      <div className="columns main-first">
        <div className="stack">
          {people.map((p) => (
            <section key={p.id} className={`panel person ${p.isActive ? "" : "closed"}`}>
              <div className="person-head">
                <i>{p.fullName.slice(0, 1)}</i>
                <div><b>{p.fullName}{p.id === actor.id && " (siz)"}</b><span className="muted">{STAFF_ROLE[p.role]}{p.store && `, ${p.store}`}. Login: {p.login}{p.phone && `, ${formatPhone(p.phone)}`}</span><span className="muted">Oxirgi kirgani: {p.lastSeen ? formatAgo(new Date(p.lastSeen)) : "hali kirmagan"}</span></div>
                <span className={`status ${p.isActive ? "active" : "cancelled"}`}>{p.isActive ? "Kirishi ochiq" : "Kirishi yopiq"}</span>
              </div>
              {p.id !== actor.id && (
                <details>
                  <summary className="link">O'zgartirish</summary>
                  <ActionForm action={changeStaff.bind(null, p.id)}><PersonFields person={p} stores={stores} /><button className="button" name="action" value="save">Saqlash</button></ActionForm>
                  <ActionForm action={changeStaff.bind(null, p.id)}>
                    <div className="buttons">
                      <button className="button soft" name="action" value="password">Yangi parol berish</button>
                      <button className={`button ${p.isActive ? "danger" : "soft"}`} name="action" value={p.isActive ? "close" : "open"}>{p.isActive ? "Kirishni yopish" : "Kirishni ochish"}</button>
                    </div>
                  </ActionForm>
                </details>
              )}
            </section>
          ))}
        </div>
        <section className="panel">
          <h2>Xodim qo'shish</h2>
          <ActionForm action={addStaff}>
            <PersonFields stores={stores} />
            <label className="field"><span>Login (lotin harflari)</span><input name="login" required maxLength={30} autoCapitalize="none" autoComplete="off" placeholder="madina" /></label>
            <button className="button">Qo'shish</button>
          </ActionForm>
          <p className="muted note">Parolni tizim o'zi beradi va faqat bir marta ko'rsatadi. Xodim uni Profil sahifasida almashtiradi.</p>
        </section>
      </div>
      <p className="muted">Ishdan ketgan xodimning kirishini yopsangiz, u hamma qurilmasidan darhol chiqariladi. Qilgan ishlari tarixda qoladi.</p>
    </>
  );
}
