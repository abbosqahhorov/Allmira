import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => {
  const t = await getT();
  return pageMeta({ path: "/oferta", title: t("Ommaviy oferta"), description: t("Saytdan buyurtma berish, to'lov, yetkazish va qaytarish qoidalari.") });
};

export default async function OfferPage() {
  const t = await getT();
  return <Legal title={t("Ommaviy oferta")} {...await getShownText("oferta")} />;
}
