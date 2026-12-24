import { redirect } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { StaffLanguages } from "@/components/admin/i18n";
import { currentStaff } from "@/server/session";
import { login } from "../actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kirish") });

export default async function LoginPage() {
  const t = await getT();
  if (await currentStaff()) redirect("/boshqaruv");
  return (
    <main className="login">
      <StaffLanguages />
      <div className="panel">
        <h1>{t("Boshqaruvga kirish")}</h1>
        <ActionForm action={login}>
          <label className="field"><span>{t("Login")}</span><input name="login" autoComplete="username" autoCapitalize="none" required /></label>
          <label className="field"><span>{t("Parol")}</span><input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button wide">{t("Kirish")}</button>
        </ActionForm>
        <p className="muted">{t("Parolni unutdingizmi? Do'kon egasi Xodimlar bo'limida yangisini beradi.")}</p>
      </div>
    </main>
  );
}
