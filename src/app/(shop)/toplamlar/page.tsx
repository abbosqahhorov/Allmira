import Image from "next/image";
import Link from "next/link";
import { InfoPage } from "@/components/shop/page";
import { getAllCards, getCollections } from "@/server/catalog";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const list = await getCollections();
  return pageMeta({ path: "/toplamlar", title: "To'plamlar", description: `Tayyor to'plamlar: ${list.map((c) => c.name).join(", ")}` });
}

export default async function CollectionsPage() {
  const [collections, cards] = await Promise.all([getCollections(), getAllCards()]);
  return (
    <InfoPage title="To'plamlar">
      <div className="collection-tiles">
        {collections.map((c) => (
          <Link key={c.id} href={`/toplam/${c.slug}`}>
            <span><b>{c.name}</b>{c.subtitle}<u>{cards.filter((x) => x.collections.some((y) => y.id === c.id)).length} ta tovar</u></span>
            {c.image && <Image src={c.image} alt="" width={339} height={600} />}
          </Link>
        ))}
      </div>
    </InfoPage>
  );
}
