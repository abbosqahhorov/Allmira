import { ActionForm } from "@/components/admin/form";
import { STAFF_ROLE } from "@/lib/format";
import { MIN_PASSWORD } from "@/server/staff-auth";
import { requireStaff } from "@/server/session";
import { changePassword } from "../../actions";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const actor = await requireStaff();
  return (
    <>
      <h1>{actor.fullName}</h1>
      <p className="muted">{STAFF_ROLE[actor.role]}</p>
      <section className="panel" style={{ maxWidth: 480 }}>
        <h2>Parolni almashtirish</h2>
        <ActionForm action={changePassword} resetOnOk>
          <label className="field"><span>Hozirgi parol</span><input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="field"><span>Yangi parol, kamida {MIN_PASSWORD} belgi</span><input name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required /></label>
          <label className="field"><span>Yangi parol, yana bir marta</span><input name="repeat" type="password" autoComplete="new-password" required /></label>
          <button className="button">Almashtirish</button>
        </ActionForm>
      </section>
    </>
  );
}
