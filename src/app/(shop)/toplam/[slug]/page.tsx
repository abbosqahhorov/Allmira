import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { AddLook } from "@/components/shop/home-tabs";
import { JsonLd } from "@/components/shop/json-ld";
import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { listingText } from "@/lib/listing-text";
import { breadcrumbs, itemList } from "@/lib/seo";
import { getCollectionCards, getCollections, inStock, oneEach } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

async function find(params: Props["params"]) {
  const { slug } = await params;
  return (await getCollections()).find((c) => c.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const collection = await find(params);
  const cards = await getCollectionCards(collection.id);
  return pageMeta({ path: `/toplam/${collection.slug}`, title: collection.name, description: listingText(t, cards, collection.subtitle || collection.name), image: collection.image ?? cards[0]?.photos[0] });
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const t = await getT();
  const collection = await find(params);
  const [cards, all] = await Promise.all([getCollectionCards(collection.id), getCollections()]);
  const set = oneEach(cards).filter(inStock).slice(0, 3);
  const total = set.reduce((sum, c) => sum + c.price, 0);
  return (
    <Listing
      path={`/toplam/${collection.slug}`}
      title={collection.name}
      cards={cards}
      params={await searchParams}
      tabs={all.map((c) => ({ href: `/toplam/${c.slug}`, name: c.name, current: c.id === collection.id }))}
      intro={(
        <>
          <JsonLd data={[breadcrumbs([[t("To'plamlar"), "/toplamlar"], [collection.name, `/toplam/${collection.slug}`]], t("Asosiy")), itemList(collection.name, cards)]} />
          <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/toplamlar">{t("To'plamlar")}</Link> / {collection.name}</nav>
          <div className="collection-hero">
            <div>
              <h1>{collection.name}</h1>
              <p>{collection.subtitle}.{set.length > 1 && ` ${t("{n} tasini birga olsangiz {som}.", { n: set.length, som: t.som(total) })}`}</p>
              {set.length > 1 && <AddLook variantIds={set.map((c) => c.variants.find((v) => v.available > 0)!.id)} />}
            </div>
            {set.map((c) => <Link key={c.key} href={c.href}><Image src={c.cutout ?? c.photos[0] ?? ""} alt={c.name} width={339} height={600} /></Link>)}
          </div>
        </>
      )}
    />
  );
}
