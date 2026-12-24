import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { Banners } from "@/components/shop/banners";
import { CardRail, discount } from "@/components/shop/card";
import { Countdown } from "@/components/shop/countdown";
import { AddLook, AgePicker, ProductTabs, type AgeGroup } from "@/components/shop/home-tabs";
import { JsonLd } from "@/components/shop/json-ld";
import { Perks } from "@/components/shop/perks";
import { Price } from "@/components/shop/price";
import { SeenRow } from "@/components/shop/seen";
import { Stars } from "@/components/shop/stars";
import { StoreGrid } from "@/components/shop/stores";
import { spreadColors } from "@/lib/filters";
import { organization } from "@/lib/seo";
import { formatDay, formatSom, tashkentDay } from "@/lib/format";
import { AGE_GROUPS, CHILD_LABELS } from "@/lib/sizes";
import { getAllCards, getCategories, getCollections, getLook, inStock, popular, type Card, type CategoryNode } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { getBanners } from "@/server/content";
import { getTopReviews } from "@/server/reviews";
import type { HomeSectionId } from "@/lib/page-texts";
import { pageMeta } from "@/server/seo";
import { getHomeSections, getShownText, getSiteLook } from "@/server/site";

const hasSize = (card: Card, sizes: string[]) => card.variants.some((v) => v.available > 0 && sizes.includes(v.label));

/** Chap ro'yxat: birinchi bo'limning turlari, keyin qolgan bo'limlar. Tovari yo'qlari chiqmaydi */
function sideLinks(categories: CategoryNode[], cards: Card[]) {
  const roots = categories.filter((c) => c.parentId === null);
  const inside = (id: number) => cards.find((c) => c.category.id === id || categories.some((x) => x.id === c.category.id && x.parentId === id));
  const children = categories.filter((c) => c.parentId === roots[0]?.id);
  return [...children, ...roots.slice(1)]
    .flatMap((c) => { const card = inside(c.id); return card ? [{ ...c, photo: card.photos[0] }] : []; })
    .slice(0, 9);
}

export async function generateMetadata() {
  const [main] = (await getShownText("umumiy")).parts;
  // Bosh sahifa sarlavhasiga do'kon nomi ikkinchi marta qo'shilmaydi
  return { ...(await pageMeta({ path: "/", title: main!.title, description: main!.text })), title: { absolute: main!.title } };
}

export default async function HomePage() {
  const [banners, categories, collections, all, look, topReviews, sections] = await Promise.all([
    getBanners(), getCategories(), getCollections(), getAllCards(), getLook(), getTopReviews(4), getHomeSections(),
  ]);
  const cards = spreadColors(all.filter(inStock));
  const onSale = cards.filter((c) => c.onSale).sort((a, b) => discount(b) - discount(a));
  const deal = onSale[0];
  const saleEnd = onSale.map((c) => c.saleUntil).filter((d) => d !== null).sort()[0];
  const tiles = [
    ...categories.filter((c) => c.parentId === null).map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, image: c.image })),
    ...collections.map((c) => ({ href: `/toplam/${c.slug}`, name: c.name, image: c.image })),
  ].slice(0, 8);
  const tabs = [
    { name: "Yangi kelganlar", cards },
    { name: "Ko'p sotilganlar", cards: cards.some((c) => c.sold) ? popular(cards) : [] },
    { name: "200 minggacha", cards: cards.filter((c) => c.price < 200_000) },
    { name: "Bolalarga", cards: cards.filter((c) => hasSize(c, CHILD_LABELS)) },
  ].filter((t) => t.cards.length);
  const ages: AgeGroup[] = AGE_GROUPS.flatMap((g, i) => {
    const fit = cards.filter((c) => hasSize(c, g.sizes));
    return fit.length
      ? [{ id: g.id, name: g.name, sizes: g.sizes.length > 1 ? `${g.sizes[0]}–${g.sizes.at(-1)}` : g.sizes[0]!, image: fit[(i * 2) % fit.length]!.cutout, cards: fit.slice(0, 12) }]
      : [];
  });

  const text = (id: HomeSectionId) => sections.find((s) => s.id === id)!;
  const blocks: Record<HomeSectionId, ReactNode> = {
    hero: (
      <div className="wrap hero">
        <nav className="hero-side" aria-label="Katalog">
          {sideLinks(categories, cards).map((c) => (
            <Link key={c.id} href={`/katalog/${c.slug}`}>{c.photo && <Image src={c.photo} alt="" width={68} height={72} />}<span>{c.name}</span><Icon name="right" /></Link>
          ))}
        </nav>
        <Banners items={banners} />
        {deal && (
          <Link className="deal" href={deal.href}>
            <span className="deal-head"><b>Kun tovari</b>{deal.saleUntil && <Countdown until={deal.saleUntil} />}</span>
            <Image src={deal.cutout ?? deal.photos[0] ?? ""} alt={deal.name} width={339} height={600} sizes="210px" />
            <span className="badge">−{discount(deal)}%</span>
            <span className="deal-price"><Price price={deal.price} regularPrice={deal.regularPrice} /><span>{deal.name}</span></span>
          </Link>
        )}
      </div>
    ),
    perks: <section className="wrap section perks-row"><Perks /></section>,
    tiles: (
      <section className="wrap section tiles" aria-label="Bo'limlar">
        {tiles.map((t) => <Link key={t.href} href={t.href}><span>{t.image && <Image className={t.image.endsWith("-k.webp") ? undefined : "full"} src={t.image} alt="" width={339} height={600} sizes="160px" />}</span>{t.name}</Link>)}
      </section>
    ),
    sale: onSale.length > 0 && (
      <div className="sale-band">
        <section className="wrap section">
          <div className="section-head">
            <div><h2>{text("sale").title}</h2>{saleEnd && <p>Chegirma {formatDay(tashkentDay(new Date(saleEnd)))}gacha amal qiladi</p>}</div>
            {saleEnd && <Countdown until={saleEnd} />}
            <Link className="link" href="/chegirmalar">Hammasi <Icon name="right" /></Link>
          </div>
          <CardRail cards={onSale.slice(0, 12)} label="Chegirmadagi tovarlar" showLeft />
        </section>
      </div>
    ),
    promos: collections.length > 0 && (
      <section className="wrap section promos" aria-label="To'plamlar">
        {collections.slice(0, 3).map((c) => (
          <Link key={c.id} href={`/toplam/${c.slug}`}>
            <div><b>{c.name}</b><span>{c.subtitle}</span><u>Tanlash</u></div>
            {c.image && <Image src={c.image} alt="" width={339} height={600} sizes="160px" />}
          </Link>
        ))}
      </section>
    ),
    tabs: tabs.length > 0 && <section className="wrap section"><ProductTabs tabs={tabs} /></section>,
    ages: ages.length > 0 && (
      <div className="age-band">
        <section className="wrap section">
          <div className="section-head"><div><h2>{text("ages").title}</h2><p>{text("ages").subtitle}</p></div></div>
          <AgePicker groups={ages} />
        </section>
      </div>
    ),
    look: look && (
      <section className="wrap section look">
        <div className="look-photo">
          <Image src={look.image} alt={look.points.map((p) => p.card.name).join(", ")} width={960} height={1344} sizes="(max-width: 820px) 100vw, 480px" />
          {look.points.map((p, i) => <Link key={p.card.key} href={p.card.href} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={p.card.name}>{i + 1}</Link>)}
        </div>
        <div className="look-list">
          <h2>{look.title}</h2>
          <p className="muted">{look.subtitle}</p>
          {look.points.map(({ card }, i) => (
            <Link key={card.key} href={card.href}>
              <i>{i + 1}</i>{card.photos[0] && <Image src={card.photos[0]} alt="" width={116} height={140} />}
              <span>{card.name}<small>{card.color?.name}</small></span><b>{formatSom(card.price)}</b>
            </Link>
          ))}
          <div className="look-total">
            <span>Jami {look.points.length} ta<b>{formatSom(look.points.reduce((sum, p) => sum + p.card.price, 0))}</b></span>
            <AddLook variantIds={look.points.map((p) => p.card.variants.find((v) => v.available > 0)!.id)} />
          </div>
        </div>
      </section>
    ),
    reviews: topReviews.length > 0 && (
      <section className="wrap section">
        <div className="section-head"><div><h2>{text("reviews").title}</h2><p>{text("reviews").subtitle}</p></div></div>
        <div className="review-tiles">
          {topReviews.map(({ review, slug }) => {
            const photo = all.find((c) => c.slug === slug)?.photos[0];
            return (
              <Link key={review.id} href={`/tovar/${slug}/sharhlar`}>
                {photo && <Image src={photo} alt="" width={680} height={544} />}
                <span>
                  <Stars value={review.rating} />{review.text}
                  <small>{review.customerName}{review.sizeLabel && `, ${review.sizeLabel}`}{review.isSample && <em className="sample">Namuna</em>}</small>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    ),
    seen: <SeenRow />,
    stores: (
      <section className="wrap section">
        <div className="section-head"><div><h2>{text("stores").title}</h2><p>{text("stores").subtitle}</p></div></div>
        <StoreGrid />
      </section>
    ),
  };
  const [site, { parts }, contacts] = await Promise.all([getSiteLook(), getShownText("umumiy"), getContacts()]);
  return (
    <>
      <JsonLd data={organization({ name: site.logoText, logo: site.logoImage, description: parts[0]!.text, contacts })} />
      {sections.filter((s) => s.show).map((s) => <Fragment key={s.id}>{blocks[s.id]}</Fragment>)}
    </>
  );
}
