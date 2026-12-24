import Image from "next/image";
import { InstallSteps } from "@/components/install";
import { InfoPage } from "@/components/shop/page";
import { iconPath } from "@/lib/app";
import { getT } from "@/server/i18n";
import { pageMeta } from "@/server/seo";
import { getShownLook } from "@/server/site";

export async function generateMetadata() {
  const t = await getT(), { logoText } = await getShownLook();
  return pageMeta({ path: "/ilova", title: t("{name} ilovasi", { name: logoText }), description: t("Ilovani telefoningizga bepul o'rnating: bir bosishda ochiladi, buyurtma holati haqida xabar beradi, internet yo'qligida ham ko'rgan tovarlaringiz ochiladi.") });
}

export default async function AppPage() {
  const t = await getT(), { logoText } = await getShownLook();
  return (
    <InfoPage title={t("{name} ilovasi", { name: logoText })}>
      <div className="two">
        <section className="panel stack app-card">
          <Image src={iconPath("sayt", "192")} alt="" width={84} height={84} unoptimized />
          <p>{t("Ilovani telefoningizga bepul o'rnating: bir bosishda ochiladi, buyurtma holati haqida xabar beradi, internet yo'qligida ham ko'rgan tovarlaringiz ochiladi.")}</p>
        </section>
        <section className="panel stack">
          <h2>{t("Qanday o'rnatiladi")}</h2>
          <InstallSteps />
          <p className="muted">{t("Joy deyarli egallamaydi va o'zi yangilanadi.")}</p>
        </section>
      </div>
    </InfoPage>
  );
}
