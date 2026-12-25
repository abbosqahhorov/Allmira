import Image from "next/image";
import { InfoPage } from "@/components/shop/page";
import { getAllCards, getCollections } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const list = await getCollections();
  return pageMeta({ path: "/toplamlar", title: t("To'plamlar"), description: t("Tayyor to'plamlar: {join}", { join: list.map((c) => c.name).join(", ") }) });
}

export default async function CollectionsPage() {
  const t = await getT();
  const [collections, cards] = await Promise.all([getCollections(), getAllCards()]);
  return (
    <InfoPage title={t("To'plamlar")}>
      <div className="collection-tiles">
        {collections.map((c) => (
          <Link key={c.id} href={`/toplam/${c.slug}`}>
            <span><b>{c.name}</b>{c.subtitle}<u>{t("{n} ta tovar", { n: cards.filter((x) => x.collections.some((y) => y.id === c.id)).length })}</u></span>
            {c.image && <Image src={c.image} alt="" width={339} height={600} />}
          </Link>
        ))}
        <Link href="/ona-bola"><span><b>{t("Ona-bola to'plamlari")}</b>{t("Ona va bola uchun bir xil uslubda")}</span></Link>
        <Link href="/sovgalar"><span><b>{t("Sovg'alar")}</b>{t("Narxi bo'yicha sovg'a tanlang")}</span></Link>
      </div>
    </InfoPage>
  );
}
