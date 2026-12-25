import { FamilyCard } from "@/components/shop/family";
import { Link } from "@/components/shop/i18n";
import { InfoPage } from "@/components/shop/page";
import { getFamilySets } from "@/server/family";
import { getT } from "@/server/i18n";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const [t, sets] = await Promise.all([getT(), getFamilySets()]);
  return pageMeta({ path: "/ona-bola", title: t("Ona-bola to'plamlari"), description: t("Ona va bola uchun bir xil uslubdagi kiyimlar. Har birining razmerini alohida tanlaysiz."), image: sets[0]?.image ?? sets[0]?.cards[0]?.photos[0] });
}

export default async function FamilyPage() {
  const [t, sets] = await Promise.all([getT(), getFamilySets()]);
  return (
    <InfoPage title={t("Ona-bola to'plamlari")}>
      <p className="muted">{t("Ona va bola uchun bir xil uslubdagi kiyimlar. Har birining razmerini alohida tanlaysiz.")}</p>
      {sets.map((s) => <div key={s.id} id={`t${s.id}`} className="family-anchor"><FamilyCard set={s} /></div>)}
      {!sets.length && <div className="empty"><b>{t("Hozircha to'plam yo'q")}</b><Link className="button" href="/katalog">{t("Barcha tovarlar")}</Link></div>}
    </InfoPage>
  );
}
