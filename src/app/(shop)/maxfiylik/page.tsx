import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";

export const metadata = { title: "Shaxsiy ma'lumotlar siyosati" };

export default async function PrivacyPage() {
  return <Legal title="Shaxsiy ma'lumotlar siyosati" {...await getShownText("maxfiylik")} />;
}
