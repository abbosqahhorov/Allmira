import { Answers } from "@/components/shop/faq-list";
import { InfoPage } from "@/components/shop/page";
import { faqTopic } from "@/server/faq";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const { parts } = await getShownText("almashtirish");
  return pageMeta({ path: "/almashtirish", title: t("Almashtirish va qaytarish"), description: parts.slice(3).map((p) => `${p.title}: ${p.text}`).join(" ") });
}

export default async function ReturnsPage() {
  const t = await getT();
  const { parts } = await getShownText("almashtirish");
  const [accept, refund] = parts.slice(3);
  const questions = await faqTopic("Almashtirish");
  return (
    <InfoPage title={t("Almashtirish va qaytarish")}>
      <div className="steps-row">
        {parts.slice(0, 3).map(({ title, text }, i) => <div key={title} className="panel"><i>{i + 1}</i><b>{title}</b><span>{text}</span></div>)}
      </div>
      <div className="two">
        <section className="panel"><h2>{accept!.title}</h2><p className="text">{accept!.text}</p></section>
        <section className="panel"><h2>{refund!.title}</h2><p className="text">{refund!.text}</p></section>
      </div>
      {questions.length > 0 && <section><h2>{t("Savol va javoblar")}</h2><Answers list={questions} /></section>}
      <Link className="button" href="/kabinet/buyurtmalar">{t("Buyurtmamni almashtirish")}</Link>
    </InfoPage>
  );
}
