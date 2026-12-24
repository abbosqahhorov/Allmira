import { Devices, ProfileForm } from "@/components/shop/account";
import { PushStatus } from "@/components/push";
import { deviceName } from "@/lib/device";
import { currentCustomer, getDevices } from "@/server/customer-session";
import { orderNewsState } from "@/server/customer-news";
import { switchOrderNews } from "../kirish/actions";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Ma'lumotlarim") });

export default async function ProfilePage() {
  const [t, devices, customer] = await Promise.all([getT(), getDevices(), currentCustomer()]);
  const news = customer && await orderNewsState(customer.id);
  return (
    <>
      <h1>{t("Ma'lumotlarim")}</h1>
      <ProfileForm />
      {news && (
        <section className="panel stack">
          <h2>{t("Telegram xabarlari")}</h2>
          <p>{news === "on" ? t("Buyurtma holati o'zgarsa, botdan xabar keladi.") : t("Buyurtma xabarlari o'chirilgan.")}</p>
          <form action={switchOrderNews.bind(null, news === "off")}><button className="button soft">{news === "on" ? t("Xabarni to'xtatish") : t("Xabarni yoqish")}</button></form>
        </section>
      )}
      <PushStatus />
      {devices && <Devices list={devices.map((d) => ({ name: deviceName(d.userAgent), since: d.since, current: d.current }))} />}
    </>
  );
}
