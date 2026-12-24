import { ActionForm } from "@/components/admin/form";
import { StaffLanguages } from "@/components/admin/i18n";
import { STAFF_ROLE } from "@/lib/format";
import { deviceName } from "@/lib/device";
import { requireStaff, sessionToken } from "@/server/session";
import { hashToken, listSessions, MIN_PASSWORD } from "@/server/staff-auth";
import { changePassword, turnOffSecond } from "../../actions";
import { secondState } from "@/server/second-code";
import { InstallSteps } from "@/components/install";
import { StaffPush } from "@/components/admin/staff-push";
import { SecondSetupForm } from "@/components/admin/second-setup";
import { closeSession } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Profil") });

export default async function ProfilePage() {
  const t = await getT();
  const actor = await requireStaff();
  const sessions = await listSessions(actor.id), current = hashToken((await sessionToken()) ?? "");
  const second = await secondState(actor.id);
  return (
    <>
      <h1>{actor.fullName}</h1>
      <p className="muted">{t.say(STAFF_ROLE[actor.role])}</p>
      <section className="panel stack" style={{ maxWidth: 480 }}>
        <h2>{t("Boshqaruv tili")}</h2>
        <StaffLanguages />
        <p className="muted">{t("Faqat sizda o'zgaradi. Tovar nomlari va mijoz yozganlari asl tilida qoladi.")}</p>
      </section>
      <section className="panel stack" style={{ maxWidth: 480 }}>
        <h2>{t("Telefonga ilova qilib o'rnatish")}</h2>
        <p className="muted">{t("Boshqaruv alohida belgi bo'lib turadi va to'liq ekranda ochiladi.")}</p>
        <InstallSteps />
      </section>
      <section className="panel stack" style={{ maxWidth: 480 }}>
        <h2>{t("Shu qurilmaga xabar")}</h2>
        <p className="muted">{actor.role === "courier" ? t("Sizga buyurtma biriktirilsa, telefoningizga xabar keladi.") : t("Yangi buyurtma va almashtirish so'rovi kelsa, telefoningizga xabar keladi.")} {t("Boshqaruvdan chiqsangiz yoki kirganingizga 12 soat bo'lsa, qayta kirguningizcha xabar kelmaydi.")}</p>
        <StaffPush />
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
      <section className="panel stack" style={{ maxWidth: 480 }} id="ikkinchi-kod">
        <div className="page-head"><h2>{t("Kirishda ikkinchi kod")}</h2><span className={`status ${second ? "active" : "cancelled"}`}>{second ? t("Yoqilgan") : t("Yoqilmagan")}</span></div>
        <p className="muted">{t("Parolni begona odam bilib olsa ham kira olmaydi: telefoningizdagi ilova har 30 soniyada yangi kod beradi, kirishda u ham so'raladi.")}</p>
        {second ? (
          <>
            <p>{t("Zaxira kodlardan {n} tasi qoldi.", { n: second.spares })} {second.spares < 3 && t("Yangilash uchun ikkinchi kodni o'chirib, qaytadan yoqing.")}</p>
            <ActionForm action={turnOffSecond}>
              <label className="field"><span>{t("Ilovadagi kod yoki zaxira kod")}</span><input name="code" autoComplete="one-time-code" required maxLength={20} /></label>
              <button className="button soft">{t("Ikkinchi kodni o'chirish")}</button>
            </ActionForm>
          </>
        ) : <SecondSetupForm />}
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
