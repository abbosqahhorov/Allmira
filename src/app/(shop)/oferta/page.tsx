import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";

export const metadata = { title: "Ommaviy oferta" };

export default async function OfferPage() {
  return <Legal title="Ommaviy oferta" {...await getShownText("oferta")} />;
}
