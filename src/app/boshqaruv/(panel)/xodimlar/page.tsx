import { ActionForm } from "@/components/admin/form";
import { PersonFields } from "@/components/admin/person-fields";
import { formatAgo, formatPhone, STAFF_ROLE } from "@/lib/format";
import { canGive, hasRight, RIGHTS, type Right } from "@/lib/rights";
import { getStores } from "@/server/catalog";
import { listStaff } from "@/server/people";
import { requireStaff } from "@/server/session";
import { addStaff, changeStaff } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Xodimlar") });

const RIGHT_KEYS = Object.keys(RIGHTS) as Right[];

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
                  {p.role !== "owner" && (
                    <ActionForm action={changeStaff.bind(null, p.id)} className="rights">
                      <h3>{t("Nimalarga ruxsati bor")}</h3>
                      <p className="muted">{t("Belgini qo'ying yoki oling va saqlang. Yangi huquq darhol ishlaydi, xodim qayta kirishi shart emas.")}</p>
                      <div className="rights-groups">
                        {[...Map.groupBy(RIGHT_KEYS.filter((r) => canGive(p.role, r)), (r) => RIGHTS[r][0])].map(([group, list]) => (
                          <fieldset key={group}>
                            <legend>{t.say(group)}</legend>
                            {list.map((r) => (
                              <label key={r} className="check">
                                <input type="checkbox" name="right" value={r} defaultChecked={hasRight(p, r)} />
                                <span>{t.say(RIGHTS[r][1])}{p.rights[r] !== undefined && <small>{p.rights[r] ? t("qo'shimcha berilgan") : t("olib qo'yilgan")}</small>}</span>
                              </label>
                            ))}
                          </fieldset>
                        ))}
                      </div>
                      <button className="button" name="action" value="rights">{t("Huquqlarni saqlash")}</button>
                    </ActionForm>
                  )}
                  <ActionForm action={changeStaff.bind(null, p.id)}>
                    <div className="buttons">
                      <button className="button soft" name="action" value="password">{t("Yangi parol berish")}</button>
                      {p.second && <button className="button soft" name="action" value="second">{t("Ikkinchi kodni o'chirish")}</button>}
                      <button className={`button ${p.isActive ? "danger" : "soft"}`} name="action" value={p.isActive ? "close" : "open"}>{p.isActive ? t("Kirishni yopish") : t("Kirishni ochish")}</button>
                    </div>
                  </ActionForm>
                  <details>
                    <summary className="link">{t("Xodimni o'chirish")}</summary>
                    <ActionForm action={changeStaff.bind(null, p.id)}>
                      <p>{t("{name} ro'yxatdan butunlay o'chadi va qayta kira olmaydi. Qilgan ishlari tarixda qoladi. Vaqtincha to'xtatish uchun kirishni yopish yetarli.", { name: p.fullName })}</p>
                      <button className="button danger" name="action" value="remove">{t("Ha, o'chirish")}</button>
                    </ActionForm>
                  </details>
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
