import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { StaffLanguages } from "@/components/admin/i18n";
import { findChallenge } from "@/server/second-code";
import { challengeToken, currentStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { enterCode } from "../../actions";

export const generateMetadata = async () => ({ title: (await getT())("Ikkinchi kod") });

export default async function SecondCodePage() {
  const t = await getT();
  if (await currentStaff()) redirect("/boshqaruv");
  if (!(await findChallenge(await challengeToken()))) redirect("/boshqaruv/kirish");
  return (
    <main className="login">
      <StaffLanguages />
      <div className="panel">
        <h1>{t("Ikkinchi kod")}</h1>
        <p>{t("Telefoningizdagi ilovani oching va Allmira yonidagi 6 raqamni yozing.")}</p>
        <ActionForm action={enterCode}>
          <label className="field"><span>{t("Ilovadagi kod yoki zaxira kod")}</span><input name="code" autoComplete="one-time-code" autoCapitalize="characters" required maxLength={20} autoFocus /></label>
          <button className="button wide">{t("Kirish")}</button>
        </ActionForm>
        <p className="muted">{t("Telefon yo'qolgan bo'lsa, zaxira kodlardan birini yozing. U ham bo'lmasa, do'kon egasi Xodimlar bo'limida ikkinchi kodni o'chirib beradi.")}</p>
        <Link className="link" href="/boshqaruv/kirish">{t("Boshqa login bilan kirish")}</Link>
      </div>
    </main>
  );
}
