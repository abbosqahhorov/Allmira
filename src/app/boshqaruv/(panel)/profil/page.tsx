import { ActionForm } from "@/components/admin/form";
import { StaffLanguages } from "@/components/admin/i18n";
import { STAFF_ROLE } from "@/lib/format";
import { deviceName } from "@/lib/device";
import { requireStaff, sessionToken } from "@/server/session";
import { hashToken, listSessions, MIN_PASSWORD } from "@/server/staff-auth";
import { changePassword } from "../../actions";
import { closeSession } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Profil") });

export default async function ProfilePage() {
  const t = await getT();
  const actor = await requireStaff();
  const sessions = await listSessions(actor.id), current = hashToken((await sessionToken()) ?? "");
  return (
    <>
      <h1>{actor.fullName}</h1>
      <p className="muted">{t.say(STAFF_ROLE[actor.role])}</p>
      <section className="panel stack" style={{ maxWidth: 480 }}>
        <h2>{t("Boshqaruv tili")}</h2>
        <StaffLanguages />
        <p className="muted">{t("Faqat sizda o'zgaradi. Tovar nomlari va mijoz yozganlari asl tilida qoladi.")}</p>
      </section>
      <section className="panel" style={{ maxWidth: 480 }}>
        <h2>{t("Parolni almashtirish")}</h2>
        <ActionForm action={changePassword} resetOnOk>
          <label className="field"><span>{t("Hozirgi parol")}</span><input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="field"><span>{t("Yangi parol, kamida {n} belgi", { n: MIN_PASSWORD })}</span><input name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required /></label>
          <label className="field"><span>{t("Yangi parol, yana bir marta")}</span><input name="repeat" type="password" autoComplete="new-password" required /></label>
          <button className="button">{t("Almashtirish")}</button>
        </ActionForm>
      </section>
      <section className="panel stack" style={{ maxWidth: 480 }}>
        <h2>{t("Hozir kirgan qurilmalarim")}</h2>
        <div className="devices">
          {sessions.map((s) => (
            <div key={s.id}>
              <div><b>{deviceName(s.userAgent) || t("Noma'lum qurilma")}</b><span className="muted">{s.id === current ? t("Shu qurilma") : t("{time} da kirgan", { time: t.dateTime(s.since) })}</span></div>
              {s.id !== current && <ActionForm action={closeSession.bind(null, s.id)}><button className="button soft small">{t("Chiqarish")}</button></ActionForm>}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
