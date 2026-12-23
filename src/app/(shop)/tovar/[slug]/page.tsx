import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { CardRail, Price } from "@/components/shop/card";
import { BuyBox, Gallery } from "@/components/shop/product-view";
import { spreadColors } from "@/lib/filters";
import { addDays, formatDay, formatSom, tashkentDay } from "@/lib/format";
import { getAllCards, getCategories, getProductDetails, getStores, inStock } from "@/server/catalog";
import { getZones } from "@/server/content";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ rang?: string | string[] }> };

async function find({ params, searchParams }: Props) {
  const [{ slug }, { rang }] = await Promise.all([params, searchParams]);
  const [product, cards] = await Promise.all([getProductDetails(slug), getAllCards()]);
  const own = cards.filter((c) => c.slug === slug);
  const card = own.find((c) => c.color && String(c.color.id) === rang) ?? own.find(inStock) ?? own[0];
  if (!product || !card) notFound();
  return { product, own, card, cards };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { product, card } = await find(props);
  return {
    title: product.name,
    description: product.description || undefined,
    alternates: { canonical: card.href },
    openGraph: card.photos[0] ? { images: [card.photos[0]] } : undefined,
  };
}

export default async function ProductPage(props: Props) {
  const { product, own, card, cards } = await find(props);
  const [zones, stores, categories] = await Promise.all([getZones(), getStores(), getCategories()]);
  const parent = categories.find((c) => c.id === product.category.parentId);
  const zone = zones[0];
  const today = tashkentDay();
  const similar = spreadColors(cards.filter((c) => c.productId !== product.id && inStock(c)))
    .sort((a, b) => Number(b.categoryId === product.categoryId) - Number(a.categoryId === product.categoryId))
    .slice(0, 10);

  return (
    <>
      <div className="wrap section">
        <nav className="crumbs" aria-label="Yo'l">
          <Link href="/">Asosiy</Link>
          {parent && <> / <Link href={`/katalog/${parent.slug}`}>{parent.name}</Link></>}
          {" / "}<Link href={`/katalog/${product.category.slug}`}>{product.category.name}</Link>
        </nav>
        {/* key: rang almashganda tanlangan razmer va surat yangidan boshlanadi */}
        <div className="product" key={card.key}>
          <Gallery name={product.name} cardKey={card.key} photos={card.photos} cutout={card.cutout} />
          <div className="buy">
            <h1>{product.name}</h1>
            <div>
              <Price price={card.price} regularPrice={card.regularPrice} from={card.priceVaries} />
              {card.onSale && <span className="saving">{formatSom(card.regularPrice - card.price)} tejaysiz</span>}
            </div>
            {own.length > 1 && (
              <div>
                <span>Rangi: <b>{card.color?.name}</b></span>
                <div className="color-links">
                  {own.map((c) => (
                    <Link key={c.key} href={c.href} replace scroll={false} aria-label={c.color?.name} aria-current={c === card ? "true" : undefined}>
                      {c.photos[0] && <Image src={c.photos[0]} alt="" width={124} height={152} />}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <BuyBox options={card.variants} stores={stores.map(({ id, name }) => ({ id, name }))}>
              {zone && (
                <li>
                  <Icon name="truck" />
                  <span>
                    <b>Uyga: {formatDay(addDays(today, zone.daysMin))}dan {formatDay(addDays(today, zone.daysMax))}gacha</b>
                    {zone.name}: {formatSom(zone.price)}
                  </span>
                </li>
              )}
            </BuyBox>
          </div>
        </div>
      </div>
      <section className="wrap section about">
        <div><h2>Tovar haqida</h2><p>{product.description}</p></div>
        <dl className="facts">{product.facts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}</dl>
      </section>
      {similar.length > 0 && (
        <section className="wrap section">
          <div className="section-head"><div><h2>Yana ko'ring</h2></div></div>
          <CardRail cards={similar} label="Boshqa tovarlar" />
        </section>
      )}
    </>
  );
}
