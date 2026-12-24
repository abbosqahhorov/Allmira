import { Legal } from "@/components/shop/legal";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";

export const generateMetadata = () => pageMeta({ path: "/maxfiylik", title: "Shaxsiy ma'lumotlar siyosati", description: "Qanday ma'lumot yig'amiz, nima uchun va uni qanday o'chirasiz." });

export default async function PrivacyPage() {
  return <Legal title="Shaxsiy ma'lumotlar siyosati" {...await getShownText("maxfiylik")} />;
}
