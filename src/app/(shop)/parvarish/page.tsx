import { Link } from "@/components/shop/i18n";
import { InfoPage } from "@/components/shop/page";
import { getT } from "@/server/i18n";
import { pageMeta } from "@/server/seo";
import { getShownText } from "@/server/site";

export async function generateMetadata() {
  const t = await getT();
  const { parts } = await getShownText("parvarish");
  return pageMeta({ path: "/parvarish", title: t("Kiyimni parvarish qilish"), description: parts.slice(0, 2).map((p) => `${p.title}: ${p.text}`).join(" ") });
}

export default async function CarePage() {
  const t = await getT();
  const { parts } = await getShownText("parvarish");
  return (
    <InfoPage title={t("Kiyimni parvarish qilish")}>
      <div className="two">{parts.map((p) => <section key={p.title} className="panel"><h2>{p.title}</h2><p className="text">{p.text}</p></section>)}</div>
      <Link className="button soft" href="/savollar">{t("Ko'p so'raladigan savollar")}</Link>
    </InfoPage>
  );
}
