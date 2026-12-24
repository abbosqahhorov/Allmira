import Link from "next/link";
import { FaqList } from "@/components/shop/faq-list";
import { JsonLd } from "@/components/shop/json-ld";
import { InfoPage } from "@/components/shop/page";
import { faqPage } from "@/lib/seo";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const { parts } = await getShownText("savollar");
  return pageMeta({ path: "/savollar", title: "Ko'p so'raladigan savollar", description: parts.slice(0, 3).map((p) => p.title).join(" ") });
}

export default async function FaqPage() {
  const { parts } = await getShownText("savollar");
  return (
    <InfoPage title="Ko'p so'raladigan savollar" narrow>
      <JsonLd data={faqPage(parts)} />
      <FaqList groups={[...Map.groupBy(parts, (p) => p.group ?? "")].map(([title, items]) => ({ title, items }))} />
      <Link className="button soft" href="/aloqa">Boshqa savolim bor</Link>
    </InfoPage>
  );
}
