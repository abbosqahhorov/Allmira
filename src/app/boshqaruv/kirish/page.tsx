import { redirect } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { currentStaff } from "@/server/session";
import { login } from "../actions";

export const metadata = { title: "Kirish" };

export default async function LoginPage() {
  if (await currentStaff()) redirect("/boshqaruv");
  return (
    <main className="login">
      <div className="panel">
        <h1>Boshqaruvga kirish</h1>
        <ActionForm action={login}>
          <label className="field"><span>Login</span><input name="login" autoComplete="username" autoCapitalize="none" required /></label>
          <label className="field"><span>Parol</span><input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button wide">Kirish</button>
        </ActionForm>
        <p className="muted">Parolni unutdingizmi? Do'kon egasi Xodimlar bo'limida yangisini beradi.</p>
      </div>
    </main>
  );
}
