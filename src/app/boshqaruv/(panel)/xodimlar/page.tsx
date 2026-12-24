import { ActionForm } from "@/components/admin/form";
import { PersonFields } from "@/components/admin/person-fields";
import { formatAgo, formatPhone, STAFF_ROLE } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { listStaff } from "@/server/people";
import { requireStaff } from "@/server/session";
import { addStaff, changeStaff } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Xodimlar") });

export default async function StaffPage() {
  const t = await getT();
  const actor = await requireStaff("owner");
  const [people, stores] = await Promise.all([listStaff(), getStores()]);
  return (
    <>
      <h1>{t("Xodimlar")}</h1>
      <div className="columns main-first">
        <div className="stack">
          {people.map((p) => (
            <section key={p.id} className={`panel person ${p.isActive ? "" : "closed"}`}>
              <div className="person-head">
                <i>{p.fullName.slice(0, 1)}</i>
                <div><b>{p.fullName}{p.id === actor.id && ` (${t("siz")})`}</b><span className="muted">{t.say(STAFF_ROLE[p.role])}{p.store && `, ${p.store}`}. {t("Login")}: {p.login}{p.phone && `, ${formatPhone(p.phone)}`}</span><span className="muted">{t("Oxirgi kirgani:")} {p.lastSeen ? t.say(formatAgo(new Date(p.lastSeen))) : t("hali kirmagan")}. {p.second ? t("Ikkinchi kod yoqilgan") : t("Ikkinchi kod yoqilmagan")}</span></div>
                <span className={`status ${p.isActive ? "active" : "cancelled"}`}>{p.isActive ? t("Kirishi ochiq") : t("Kirishi yopiq")}</span>
              </div>
              {p.id !== actor.id && (
                <details>
                  <summary className="link">{t("O'zgartirish")}</summary>
                  <ActionForm action={changeStaff.bind(null, p.id)}><PersonFields person={p} stores={stores} /><button className="button" name="action" value="save">{t("Saqlash")}</button></ActionForm>
                  <ActionForm action={changeStaff.bind(null, p.id)}>
                    <div className="buttons">
                      <button className="button soft" name="action" value="password">{t("Yangi parol berish")}</button>
                      {p.second && <button className="button soft" name="action" value="second">{t("Ikkinchi kodni o'chirish")}</button>}
                      <button className={`button ${p.isActive ? "danger" : "soft"}`} name="action" value={p.isActive ? "close" : "open"}>{p.isActive ? t("Kirishni yopish") : t("Kirishni ochish")}</button>
                    </div>
                  </ActionForm>
                </details>
              )}
            </section>
          ))}
        </div>
        <section className="panel">
          <h2>{t("Xodim qo'shish")}</h2>
          <ActionForm action={addStaff}>
            <PersonFields stores={stores} />
            <label className="field"><span>{t("Login (lotin harflari)")}</span><input name="login" required maxLength={30} autoCapitalize="none" autoComplete="off" placeholder="madina" /></label>
            <button className="button">{t("Qo'shish")}</button>
          </ActionForm>
          <p className="muted note">{t("Parolni tizim o'zi beradi va faqat bir marta ko'rsatadi. Xodim uni Profil sahifasida almashtiradi.")}</p>
        </section>
      </div>
      <p className="muted">{t("Ishdan ketgan xodimning kirishini yopsangiz, u hamma qurilmasidan darhol chiqariladi. Qilgan ishlari tarixda qoladi.")}</p>
    </>
  );
}
