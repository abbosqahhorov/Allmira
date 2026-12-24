import Image from "next/image";
import { DEFAULT_ABOUT_IMAGE, getShownLook, getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const [{ parts }, look] = await Promise.all([getShownText("haqimizda"), getShownLook()]);
  return pageMeta({ path: "/haqimizda", title: t("Biz haqimizda"), description: parts[0]!.text, image: look.aboutImage });
}

export default async function AboutPage() {
  const t = await getT();
  const [{ parts: [main, ...points] }, look] = await Promise.all([getShownText("haqimizda"), getShownLook()]);
  return (
    <div className="wrap section info">
      <div className="about-hero">
        <div>
          <h1>{main!.title}</h1>
          <p className="text">{main!.text}</p>
          <Link className="button" href="/dokonlar">{t("Do'konlarimiz")}</Link>
        </div>
        <Image src={look.aboutImage ?? DEFAULT_ABOUT_IMAGE} alt={look.logoText} width={900} height={1260} sizes="(max-width: 820px) 100vw, 640px" />
      </div>
      <div className="steps-row">{points.map(({ title, text }) => <div key={title} className="panel"><b>{title}</b><span>{text}</span></div>)}</div>
    </div>
  );
}
