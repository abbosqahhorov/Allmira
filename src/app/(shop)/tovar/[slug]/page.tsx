import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { CardRail, discount } from "@/components/shop/card";
import { JsonLd } from "@/components/shop/json-ld";
import { Price } from "@/components/shop/price";
import { BuyBox, Gallery, Together } from "@/components/shop/product-view";
import { ReviewList, ReviewSummary } from "@/components/shop/reviews";
import { MarkSeen, SeenRow } from "@/components/shop/seen";
import { Rating } from "@/components/shop/stars";
import { spreadColors } from "@/lib/filters";
import { breadcrumbs, productNode } from "@/lib/seo";
import { addDays, productCode, tashkentDay } from "@/lib/format";
import { getAllCards, getCategories, getCompanions, getProductDetails, getStores, inStock, type Card } from "@/server/catalog";
import { getZones } from "@/server/content";
import { deliveryPrice } from "@/server/orders";
import { getMyZone } from "@/server/prefs";
import { getProductReviews, getPublicQuestions } from "@/server/reviews";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { priceText } from "@/lib/i18n/core";
import { getT } from "@/server/i18n";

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
  const t = await getT();
  const { product, card } = await find(props);
  // Ranglar bitta tovar: qidiruvda bitta asosiy manzil, ulashilganda tanlangan rang surati
  return pageMeta({
    path: `/tovar/${product.slug}`, title: product.name, image: card.photos[0],
    description: `${priceText(t, card.price, card.priceVaries)}. ${product.description || product.category.name}`,
  });
}

const SHOWN_REVIEWS = 4;

export default async function ProductPage(props: Props) {
  const t = await getT();
  const { product, own, card, cards } = await find(props);
  const [zone, zones, stores, categories, reviews, questions, companions] = await Promise.all([
    getMyZone(), getZones(), getStores(), getCategories(), getProductReviews(product.id), getPublicQuestions(product.id), getCompanions([product.id]),
  ]);
  const parent = categories.find((c) => c.id === product.category.parentId);
  const today = tashkentDay();
  const exchangeDays = product.category.returnPolicy === "defect_only" ? 0 : product.category.returnDays;
  const parentOf = (c: Card) => categories.find((x) => x.id === c.category.id)?.parentId;
  const closeness = (c: Card) => (c.category.id === product.categoryId ? 2 : parentOf(c) === product.category.parentId ? 1 : 0);
  const similar = spreadColors(cards.filter((c) => c.productId !== product.id && inStock(c)))
    .sort((a, b) => closeness(b) - closeness(a))
    .slice(0, 10);
  const sizes = [...new Set(own.flatMap((c) => c.variants.filter((v) => v.available > 0 && v.label).map((v) => v.label)))];
  const cheapest = Math.min(...own.map((c) => c.price));
  const varies = own.some((c) => c.priceVaries || c.price !== cheapest);
  const faq = [
    {
      question: t("{name} narxi qancha?", { name: product.name }),
      answer: `${priceText(t, cheapest, varies)}. ${sizes.length ? t("Hozir bor razmerlar: {join}.", { join: sizes.join(", ") }) : own.some(inStock) ? t("Hozir sotuvda bor.") : t("Hozir tugagan.")}`,
    },
    ...(zones.length ? [{ question: t("Yetkazish qancha turadi?"), answer: t("Hududga qarab {som}dan. Do'kondan olib ketish bepul.", { som: t.som(Math.min(...zones.map((z) => z.price))) }) }] : []),
    { question: t("Buyurtma qilsam, do'konda kiyib ko'rsam bo'ladimi?"), answer: t("Ha. Buyurtmada Do'kondan olamanni tanlang, kiyib ko'rib, keyin to'laysiz.") },
    ...(exchangeDays ? [{ question: t("Razmeri to'g'ri kelmasa nima qilaman?"), answer: t("{n} kun ichida boshqa razmerga almashtirasiz. Buyurtma sahifasidagi Almashtirish tugmasini bosing.", { n: exchangeDays }) }] : []),
  ];

  const trail: [string, string][] = [parent, product.category].flatMap((c) => (c ? [[c.name, `/katalog/${c.slug}`]] : []));
  return (
    <>
      <JsonLd
        data={[
          breadcrumbs([...trail, [product.name, `/tovar/${product.slug}`]], t("Asosiy")),
          productNode({ ...product, code: productCode(product.id), category: product.category.name }, own, reviews, exchangeDays, product.category.returnPolicy !== "exchange_only"),
        ]}
      />
      <MarkSeen cardKey={card.key} />
      <div className="wrap section">
        <nav className="crumbs" aria-label={t("Yo'l")}>
          <Link href="/">{t("Asosiy")}</Link>
          {parent && <> / <Link href={`/katalog/${parent.slug}`}>{parent.name}</Link></>}
          {" / "}<Link href={`/katalog/${product.category.slug}`}>{product.category.name}</Link>
        </nav>
        {/* key: rang almashganda tanlangan razmer va surat yangidan boshlanadi */}
        <div className="product" key={card.key}>
          <Gallery name={product.name} cardKey={card.key} photos={card.photos} cutout={card.cutout} badge={card.onSale && <span className="badge">−{discount(card)}%</span>} />
          <div className="buy">
            <div className="buy-top">
              {card.rating ? <a href="#sharhlar"><Rating rating={card.rating} /></a> : <span>{t("Hali sharh yo'q")}</span>}
              <span>{t("Kod: {id}", { id: productCode(product.id) })}</span>
            </div>
            <h1>{product.name}</h1>
            <div>
              <Price price={card.price} regularPrice={card.regularPrice} from={card.priceVaries} />
              {card.onSale && <span className="saving">{t("{som} tejaysiz", { som: t.som(card.regularPrice - card.price) })}</span>}
              {card.lowest && <span className="saving">{t("30 kunda eng arzon")}</span>}
            </div>
            {own.length > 1 && (
              <div>
                <span>{t("Rangi")}: <b>{card.color?.name}</b></span>
                <div className="color-links">
                  {own.map((c) => (
                    <Link key={c.key} href={c.href} replace scroll={false} aria-label={c.color?.name} aria-current={c === card ? "true" : undefined}>
                      {c.photos[0] && <Image src={c.photos[0]} alt="" width={124} height={152} />}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            <BuyBox
              price={<b className={card.onSale ? "sale" : undefined}>{t.som(card.price)}</b>} color={card.color?.name}
              options={card.variants} stores={stores.map(({ id, name }) => ({ id, name }))}
              after={exchangeDays > 0 && <li><Icon name="exchange" /><span><b>{t("{n} kun ichida almashtirasiz", { n: exchangeDays })}</b>{t("Razmeri to'g'ri kelmasa, istalgan do'konda")}</span></li>}
            >
              {zone && (
                <li>
                  <Icon name="truck" />
                  <span>
                    <b>{zone.daysMax > zone.daysMin ? t("Uyga: {from}dan {to}gacha", { from: t.day(addDays(today, zone.daysMin)), to: t.day(addDays(today, zone.daysMax)) }) : t("Uyga: {day}", { day: t.day(addDays(today, zone.daysMin)) })}</b>
                    <Link href="/shahar"><u>{zone.name}</u></Link>: {t.rich("{som}, birga jami {total}", { som: t.som(zone.price), total: <strong key="total">{t.som(card.price + deliveryPrice(zone, card.price))}</strong> })}
                  </span>
                </li>
              )}
            </BuyBox>
          </div>
        </div>
      </div>
      <section className="wrap section about">
        <div><h2>{t("Tovar haqida")}</h2><p>{product.description}</p></div>
        <dl className="facts">
          <div><dt>{t("Bo'lim")}</dt><dd>{parent ? `${parent.name}, ${product.category.name.toLowerCase()}` : product.category.name}</dd></div>
          {product.facts.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}
        </dl>
      </section>
      {companions.length > 0 && inStock(card) && (
        <section className="wrap section">
          <div className="section-head"><h2>{t("Birga olsangiz")}</h2></div>
          <Together cards={[card, ...companions.slice(0, 2)]} />
        </section>
      )}
      <section className="wrap section" id="sharhlar">
        <div className="section-head"><h2>{t("Sharhlar")}</h2></div>
        {reviews.length ? (
          <div className="reviews">
            <ReviewSummary reviews={reviews} />
            <div className="review-list">
              <ReviewList reviews={reviews.slice(0, SHOWN_REVIEWS)} />
              {reviews.length > SHOWN_REVIEWS && <Link className="button soft" href={`/tovar/${product.slug}/sharhlar`}>{t("Barcha {n} ta sharh", { n: reviews.length })}</Link>}
            </div>
          </div>
        ) : <p className="panel muted">{t("Hali sharh yo'q. Tovarni olgan xaridor buyurtma sahifasida sharh yoza oladi.")}</p>}
      </section>
      <section className="wrap section">
        <div className="section-head"><h2>{t("Savol va javoblar")}</h2></div>
        {[...questions, ...faq].map((q) => <details key={q.question} className="qa"><summary>{q.question}</summary><p>{q.answer}</p></details>)}
        <Link className="link" href={`/tovar/${product.slug}/savol`}>{t("Savol berish")} <Icon name="right" /></Link>
      </section>
      {similar.length > 0 && (
        <section className="wrap section">
          <div className="section-head">
            <div><h2>{t("O'xshash tovarlar")}</h2></div>
            <Link className="link" href={parent ? `/katalog/${parent.slug}` : "/katalog"}>{t("Hammasi")} <Icon name="right" /></Link>
          </div>
          <CardRail cards={similar} label={t("O'xshash tovarlar")} />
        </section>
      )}
      <SeenRow except={card.key} />
    </>
  );
}
