import { Devices, ProfileForm } from "@/components/shop/account";
import { deviceName } from "@/lib/device";
import { getDevices } from "@/server/customer-session";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Ma'lumotlarim") });

export default async function ProfilePage() {
  const [t, devices] = await Promise.all([getT(), getDevices()]);
  return (
    <>
      <h1>{t("Ma'lumotlarim")}</h1>
      <ProfileForm />
      {devices && <Devices list={devices.map((d) => ({ name: deviceName(d.userAgent), since: d.since, current: d.current }))} />}
    </>
  );
}
