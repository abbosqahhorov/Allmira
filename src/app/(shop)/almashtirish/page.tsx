import Link from "next/link";
import { InfoPage } from "@/components/shop/page";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const { parts } = await getShownText("almashtirish");
  return pageMeta({ path: "/almashtirish", title: "Almashtirish va qaytarish", description: parts.slice(3).map((p) => `${p.title}: ${p.text}`).join(" ") });
}

export default async function ReturnsPage() {
  const { parts } = await getShownText("almashtirish");
  const [accept, refund] = parts.slice(3);
  return (
    <InfoPage title="Almashtirish va qaytarish">
      <div className="steps-row">
        {parts.slice(0, 3).map(({ title, text }, i) => <div key={title} className="panel"><i>{i + 1}</i><b>{title}</b><span>{text}</span></div>)}
      </div>
      <div className="two">
        <section className="panel"><h2>{accept!.title}</h2><p className="text">{accept!.text}</p></section>
        <section className="panel"><h2>{refund!.title}</h2><p className="text">{refund!.text}</p></section>
      </div>
      <Link className="button" href="/kabinet/buyurtmalar">Buyurtmamni almashtirish</Link>
    </InfoPage>
  );
}
