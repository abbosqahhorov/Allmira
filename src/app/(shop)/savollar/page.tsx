import Link from "next/link";
import { FaqList } from "@/components/shop/faq-list";
import { InfoPage } from "@/components/shop/page";
import { getShownText } from "@/server/site";

export const metadata = { title: "Ko'p so'raladigan savollar" };

export default async function FaqPage() {
  const { parts } = await getShownText("savollar");
  return (
    <InfoPage title="Ko'p so'raladigan savollar" narrow>
      <FaqList groups={[...Map.groupBy(parts, (p) => p.group ?? "")].map(([title, items]) => ({ title, items }))} />
      <Link className="button soft" href="/aloqa">Boshqa savolim bor</Link>
    </InfoPage>
  );
}
