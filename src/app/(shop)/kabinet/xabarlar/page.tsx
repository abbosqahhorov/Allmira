import { NoticeList } from "@/components/shop/notices";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Xabarlar") });

export default async function NoticesPage() {
  const t = await getT();
  return <><h1>{t("Xabarlar")}</h1><NoticeList /></>;
}
