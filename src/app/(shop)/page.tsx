import Image from "next/image";
import { Fragment, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { Banners, type BannerItem } from "@/components/shop/banners";
import { CardRail } from "@/components/shop/card";
import { Countdown } from "@/components/shop/countdown";
import { AddLook, AgePicker, ProductTabs, type AgeGroup } from "@/components/shop/home-tabs";
import { JsonLd } from "@/components/shop/json-ld";
import { FamilyCard } from "@/components/shop/family";
import { Perks } from "@/components/shop/perks";
import { Price } from "@/components/shop/price";
import { SeenRow } from "@/components/shop/seen";
import { Stars } from "@/components/shop/stars";
import { StoreGrid } from "@/components/shop/stores";
import { discount, isNew, spreadColors } from "@/lib/filters";
import { organization } from "@/lib/seo";
import { tashkentDay } from "@/lib/format";
import { AGE_GROUPS, ageText, CHILD_LABELS } from "@/lib/sizes";
import { getAllCards, getCategories, getCollections, getLook, inStock, oneEach, popular, withDescendants, type Card, type CategoryNode } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { getBanners } from "@/server/content";
import { getFamilySets } from "@/server/family";
import { getTopReviews } from "@/server/reviews";
import { ofTheDay, placeClass, ROW_CARDS, rowCards, sourceIds, type Place } from "@/lib/home";
import { sectionState, type HomeSectionId } from "@/lib/page-texts";
import { pageMeta } from "@/server/seo";
import { getShownSections, getShownText, getSiteLook } from "@/server/site";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

/** Bosh sahifadagi har tanlovda ko'pi bilan shuncha, qolgani katalogda */
const TAB_CARDS = 30;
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

/** Kun tovari shuncha eng katta chegirma orasidan almashadi */
const DEALS = 7;

/** Xodim banner qo'ymagan paytda bosh sahifa bo'sh turmaydi: chegirma va yangi tovarlardan o'zi yig'iladi */
function autoBanners(t: Awaited<ReturnType<typeof getT>>, cards: Card[], onSale: Card[]): BannerItem[] {
  const images = (list: Card[]) => oneEach(list).flatMap((c) => c.cutout ?? []).slice(0, 3);
  const fresh = cards.filter(isNew);
  return [
    ...(onSale.length ? [{ id: -1, title: t("{n}% gacha chegirma", { n: discount(onSale[0]!) }), subtitle: t("Hozir {n} ta tovar arzonlashgan", { n: oneEach(onSale).length }), buttonText: t("Ko'rish"), href: "/chegirmalar", theme: "violet", images: images(onSale), place: "hamma" as const }] : []),
    ...(fresh.length ? [{ id: -2, title: t("Yangi kelganlar"), subtitle: t("Oxirgi 30 kunda {n} ta yangi tovar", { n: oneEach(fresh).length }), buttonText: t("Ko'rish"), href: "/yangi", theme: "green", images: images(fresh), place: "hamma" as const }] : []),
  ];
}

export async function generateMetadata() {
  const [main] = (await getShownText("umumiy")).parts;
  // Bosh sahifa sarlavhasiga do'kon nomi ikkinchi marta qo'shilmaydi
  return { ...(await pageMeta({ path: "/", title: main!.title, description: main!.text })), title: { absolute: main!.title } };
}

export default async function HomePage() {
  const t = await getT();
  const [banners, categories, collections, all, look, topReviews, sections, familySets] = await Promise.all([
    getBanners(), getCategories(), getCollections(), getAllCards(), getLook(), getTopReviews(4), getShownSections(), getFamilySets(),
  ]);
  const cards = spreadColors(all.filter(inStock));
  const onSale = cards.filter((c) => c.onSale).sort((a, b) => discount(b) - discount(a));
  const today = tashkentDay(), family = ofTheDay(familySets, today), hero = sections.find((s) => s.kind === "hero");
  // Kun tovari: xodim tanlagani, bo'lmasa eng katta chegirmalardan har kuni navbatdagisi
  const deal = (hero?.source && rowCards(hero.source, cards, () => new Set())[0]) || ofTheDay(oneEach(onSale).slice(0, DEALS), today);
  const saleEnd = onSale.map((c) => c.saleUntil).filter((d) => d !== null).sort()[0];
  const tiles = [
    ...categories.filter((c) => c.parentId === null).map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, image: c.image })),
    ...collections.map((c) => ({ href: `/toplam/${c.slug}`, name: c.name, image: c.image })),
  ].slice(0, 8);
  const tabs = [
    { name: t("Yangi kelganlar"), cards },
    { name: t("Ko'p sotilganlar"), cards: cards.some((c) => c.sold) ? popular(cards) : [] },
    { name: t("200 minggacha"), cards: cards.filter((c) => c.price < 200_000) },
    { name: t("Bolalarga"), cards: cards.filter((c) => hasSize(c, CHILD_LABELS)) },
  ].flatMap((t) => (t.cards.length ? [{ name: t.name, cards: t.cards.slice(0, TAB_CARDS) }] : []));
  const ages: AgeGroup[] = AGE_GROUPS.flatMap((g, i) => {
    const fit = cards.filter((c) => hasSize(c, g.sizes));
    return fit.length
      ? [{ id: g.id, name: ageText(t, g.name), sizes: g.sizes.length > 1 ? `${g.sizes[0]}–${g.sizes.at(-1)}` : g.sizes[0]!, image: fit[(i * 2) % fit.length]!.cutout, cards: fit.slice(0, 12) }]
      : [];
  });

  const text = (id: HomeSectionId) => sections.find((s) => s.id === id)!;
  const slides = banners.length ? banners : autoBanners(t, cards, onSale);
  const slidesFor = (side: Place) => slides.filter((b) => b.place === "hamma" || b.place === side);
  const split = slides.some((b) => b.place !== "hamma");
  const inside = (id: number) => withDescendants(categories, id);
  const rowLink = (source: string) => {
    const kind = source.split(":")[0], [id] = sourceIds(source);
    const slug = (kind === "toplam" ? collections : categories).find((x) => x.id === id)?.slug;
    return { yangi: "/yangi", kop: "/katalog?saralash=mashhur", chegirma: "/chegirmalar", narx: `/katalog?narx_gacha=${id}`, toplam: slug && `/toplam/${slug}`, bolim: slug && `/katalog/${slug}` }[kind!];
  };
  /** Xodim qo'shgan qism. Tovari yo'q qator chiqmaydi */
  const extra = (s: (typeof sections)[number]) => {
    if (s.kind === "elon") {
      const inner = <><span><b>{s.title}</b>{s.subtitle}</span>{s.href && <Icon name="right" />}</>;
      return <section className="wrap section">{s.href ? <Link className="home-note" href={s.href}>{inner}</Link> : <div className="home-note">{inner}</div>}</section>;
    }
    const row = rowCards(s.source, cards, inside).slice(0, ROW_CARDS), href = s.href || rowLink(s.source);
    return row.length > 0 && (
      <section className="wrap section">
        <div className="section-head"><div><h2>{s.title}</h2>{s.subtitle && <p>{s.subtitle}</p>}</div>{href && <Link className="link" href={href}>{t("Hammasi")} <Icon name="right" /></Link>}</div>
        <CardRail cards={row} label={s.title} />
      </section>
    );
  };
  const blocks: Record<HomeSectionId, ReactNode> = {
    hero: (
      <div className="wrap hero">
        <nav className="hero-side" aria-label={t("Katalog")}>
          {sideLinks(categories, cards).map((c) => (
            <Link key={c.id} href={`/katalog/${c.slug}`}>{c.photo && <Image src={c.photo} alt="" width={68} height={72} />}<span>{c.name}</span><Icon name="right" /></Link>
          ))}
        </nav>
        {split ? <><div className="only-site"><Banners items={slidesFor("sayt")} /></div><div className="only-app"><Banners items={slidesFor("ilova")} /></div></> : <Banners items={slides} />}
        {deal && (
          <Link className="deal" href={deal.href}>
            <span className="deal-head"><b>{t("Kun tovari")}</b>{deal.saleUntil && <Countdown until={deal.saleUntil} />}</span>
            <Image src={deal.cutout ?? deal.photos[0] ?? ""} alt={deal.name} width={339} height={600} sizes="210px" />
            <span className="deal-price"><Price price={deal.price} regularPrice={deal.regularPrice} /><span>{deal.name}</span></span>
          </Link>
        )}
      </div>
    ),
    perks: <section className="wrap section perks-row"><Perks /></section>,
    tiles: (
      <section className="wrap section tiles" aria-label={t("Bo'limlar")}>
        {tiles.map((t) => <Link key={t.href} href={t.href}><span>{t.image && <Image className={t.image.endsWith("-k.webp") ? undefined : "full"} src={t.image} alt="" width={339} height={600} sizes="160px" />}</span>{t.name}</Link>)}
      </section>
    ),
    sale: onSale.length > 0 && (
      <div className="sale-band">
        <section className="wrap section">
          <div className="section-head">
            <div><h2>{text("sale").title}</h2>{saleEnd && <p>{t("Chegirma {day}gacha amal qiladi", { day: t.day(tashkentDay(new Date(saleEnd))) })}</p>}</div>
            {saleEnd && <Countdown until={saleEnd} />}
            <Link className="link" href="/chegirmalar">{t("Hammasi")} <Icon name="right" /></Link>
          </div>
          <CardRail cards={onSale.slice(0, 12)} label={t("Chegirmadagi tovarlar")} showLeft />
        </section>
      </div>
    ),
    promos: collections.length > 0 && (
      <section className="wrap section promos" aria-label={t("To'plamlar")}>
        {collections.slice(0, 3).map((c) => (
          <Link key={c.id} href={`/toplam/${c.slug}`}>
            <div><b>{c.name}</b><span>{c.subtitle}</span><u>{t("Tanlash")}</u></div>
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
              <span>{card.name}<small>{card.color?.name}</small></span><b>{t.som(card.price)}</b>
            </Link>
          ))}
          <div className="look-total">
            <span>{t("Jami {n} ta", { n: look.points.length })}<b>{t.som(look.points.reduce((sum, p) => sum + p.card.price, 0))}</b></span>
            <AddLook variantIds={look.points.map((p) => p.card.variants.find((v) => v.available > 0)!.id)} />
          </div>
        </div>
      </section>
    ),
    family: family && (
      <section className="wrap section">
        <div className="section-head"><div><h2>{text("family").title}</h2><p>{text("family").subtitle}</p></div><Link className="link" href="/ona-bola">{t("Hammasi")} <Icon name="right" /></Link></div>
        <FamilyCard set={family} />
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
                  <small>{review.customerName}{review.sizeLabel && `, ${review.sizeLabel}`}{review.isSample && <em className="sample">{t("Namuna")}</em>}</small>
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
      {sections.filter((s) => s.show && sectionState(s, today) === "hozir").map((s) => {
        const block = s.kind in blocks ? blocks[s.kind as HomeSectionId] : extra(s);
        return s.place === "hamma" ? <Fragment key={s.id}>{block}</Fragment> : <div key={s.id} className={placeClass(s.place)}>{block}</div>;
      })}
    </>
  );
}
