import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => {
  const t = await getT();
  return pageMeta({ path: "/maxfiylik", title: t("Shaxsiy ma'lumotlar siyosati"), description: t("Qanday ma'lumot yig'amiz, nima uchun va uni qanday o'chirasiz.") });
};

export default async function PrivacyPage() {
  const t = await getT();
  return <Legal title={t("Shaxsiy ma'lumotlar siyosati")} {...await getShownText("maxfiylik")} />;
}
