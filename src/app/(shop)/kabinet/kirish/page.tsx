import { redirect } from "next/navigation";
import { SignIn } from "@/components/shop/sign-in";
import { isLoginAlive, startCodeOf } from "@/server/customer-auth";
import { currentCustomer, pendingLogin } from "@/server/customer-session";
import { loginBot } from "@/server/telegram";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kirish") });

export default async function SignInPage() {
  const t = await getT();
  if (await currentCustomer()) redirect("/kabinet");
  const [bot, secret] = await Promise.all([loginBot(), pendingLogin()]);
  if (!bot) {
    return (
      <>
        <h1>{t("Kabinetga kirish")}</h1>
        <section className="panel stack">
          <p>{t("Telegram orqali kirish hozir ishlamayapti. Buyurtmangizni raqami va telefoningiz bilan topasiz.")}</p>
          <div><Link className="button" href="/kuzatish">{t("Buyurtmani topish")}</Link></div>
        </section>
      </>
    );
  }
  const link = secret && (await isLoginAlive(secret)) ? `https://t.me/${bot}?start=${startCodeOf(secret)}` : null;
  return <><h1>{t("Kabinetga kirish")}</h1><SignIn bot={bot} link={link} /></>;
}
