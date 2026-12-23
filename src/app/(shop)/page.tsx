import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { Banners } from "@/components/shop/banners";
import { CardGrid, CardRail, discount } from "@/components/shop/card";
import { Perks } from "@/components/shop/perks";
import { StoreGrid } from "@/components/shop/stores";
import { spreadColors } from "@/lib/filters";
import { formatSom } from "@/lib/format";
import { getAllCards, getCategories, getCollections, inStock } from "@/server/catalog";
import { getBanners } from "@/server/content";

export default async function HomePage() {
  const [banners, categories, collections, all] = await Promise.all([getBanners(), getCategories(), getCollections(), getAllCards()]);
  const cards = spreadColors(all.filter(inStock));
  const onSale = cards.filter((c) => c.onSale).sort((a, b) => discount(b) - discount(a));
  const deal = onSale[0];
  const roots = categories.filter((c) => c.parentId === null);
  const tiles = [
    ...roots.map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, image: c.image })),
    ...collections.map((c) => ({ href: `/toplam/${c.slug}`, name: c.name, image: c.image })),
  ].slice(0, 8);

  return (
    <>
      <div className="wrap hero">
        <nav className="hero-side" aria-label="Katalog">
          {roots.map((c) => <Link key={c.id} href={`/katalog/${c.slug}`}>{c.name}<Icon name="right" /></Link>)}
          <Link href="/chegirmalar" className="sale">Chegirmalar<Icon name="right" /></Link>
        </nav>
        <Banners items={banners} />
        {deal && (
          <Link className="deal" href={deal.href}>
            <b>Eng katta chegirma</b>
            <Image src={deal.cutout ?? deal.photos[0] ?? ""} alt={deal.name} width={339} height={600} sizes="210px" />
            <span className="badge">−{discount(deal)}%</span>
            <span className="deal-price"><b className="sale">{formatSom(deal.price)}</b> <s>{formatSom(deal.regularPrice)}</s><span>{deal.name}</span></span>
          </Link>
        )}
      </div>
      <section className="wrap section"><Perks /></section>
      <section className="wrap section tiles" aria-label="Bo'limlar">
        {tiles.map((t) => <Link key={t.href} href={t.href}><span>{t.image && <Image src={t.image} alt="" width={339} height={600} sizes="160px" />}</span>{t.name}</Link>)}
      </section>
      {onSale.length > 0 && (
        <div className="sale-band">
          <section className="wrap section">
            <div className="section-head"><div><h2>Chegirmadagi tovarlar</h2></div><Link className="link" href="/chegirmalar">Hammasi <Icon name="right" /></Link></div>
            <CardRail cards={onSale.slice(0, 12)} label="Chegirmadagi tovarlar" />
          </section>
        </div>
      )}
      {collections.length > 0 && (
        <section className="wrap section promos" aria-label="To'plamlar">
          {collections.slice(0, 3).map((c) => (
            <Link key={c.id} href={`/toplam/${c.slug}`}>
              <div><b>{c.name}</b><span>{c.subtitle}</span><u>Tanlash</u></div>
              {c.image && <Image src={c.image} alt="" width={339} height={600} sizes="160px" />}
            </Link>
          ))}
        </section>
      )}
      <section className="wrap section">
        <div className="section-head"><div><h2>Yangi kelganlar</h2></div><Link className="link" href="/katalog">Barcha tovarlar <Icon name="right" /></Link></div>
        <CardGrid cards={cards.slice(0, 10)} />
      </section>
      <section className="wrap section">
        <div className="section-head"><div><h2>Do'konlarimiz</h2><p>Saytda tanlang, do'konda kiyib ko'ring</p></div></div>
        <StoreGrid />
      </section>
    </>
  );
}
