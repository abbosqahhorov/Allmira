import Link from "next/link";
import { FaqList } from "@/components/shop/faq-list";
import { InfoPage } from "@/components/shop/page";
import { buildFaq } from "@/lib/faq";
import { formatSom } from "@/lib/format";
import { getReturnDays, getZones } from "@/server/content";

export const metadata = { title: "Ko'p so'raladigan savollar" };

export default async function FaqPage() {
  const [zones, returnDays] = await Promise.all([getZones(), getReturnDays()]);
  const cheapest = zones.length ? formatSom(Math.min(...zones.map((z) => z.price))) : null;
  return (
    <InfoPage title="Ko'p so'raladigan savollar" narrow>
      <FaqList groups={buildFaq({ cheapest, returnDays })} />
      <Link className="button soft" href="/aloqa">Boshqa savolim bor</Link>
    </InfoPage>
  );
}
