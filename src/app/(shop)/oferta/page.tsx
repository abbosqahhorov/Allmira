import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";

export const generateMetadata = () => pageMeta({ path: "/oferta", title: "Ommaviy oferta", description: "Saytdan buyurtma berish, to'lov, yetkazish va qaytarish qoidalari." });

export default async function OfferPage() {
  return <Legal title="Ommaviy oferta" {...await getShownText("oferta")} />;
}
