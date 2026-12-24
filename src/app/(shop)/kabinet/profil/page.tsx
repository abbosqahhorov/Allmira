import { ProfileForm } from "@/components/shop/account";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Ma'lumotlarim") });

export default async function ProfilePage() {
  const t = await getT();
  return <><h1>{t("Ma'lumotlarim")}</h1><ProfileForm /></>;
}
