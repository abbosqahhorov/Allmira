import { FaqList } from "@/components/shop/faq-list";
import { JsonLd } from "@/components/shop/json-ld";
import { InfoPage } from "@/components/shop/page";
import { faqPage } from "@/lib/seo";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const { parts } = await getShownText("savollar");
  return pageMeta({ path: "/savollar", title: t("Ko'p so'raladigan savollar"), description: parts.slice(0, 3).map((p) => p.title).join(" ") });
}

export default async function FaqPage() {
  const t = await getT();
  const { parts } = await getShownText("savollar");
  return (
    <InfoPage title={t("Ko'p so'raladigan savollar")} narrow>
      <JsonLd data={faqPage(parts)} />
      <FaqList groups={[...Map.groupBy(parts, (p) => p.group ?? "")].map(([title, items]) => ({ title, items }))} />
      <Link className="button soft" href="/aloqa">{t("Boshqa savolim bor")}</Link>
    </InfoPage>
  );
}
