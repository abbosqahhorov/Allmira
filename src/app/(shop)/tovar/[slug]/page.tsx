import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { CardRail } from "@/components/shop/card";
import { FamilyCard } from "@/components/shop/family";
import { Answers } from "@/components/shop/faq-list";
import { JsonLd } from "@/components/shop/json-ld";
import { Price } from "@/components/shop/price";
import { BuyBox, Gallery, Together } from "@/components/shop/product-view";
import { ReviewList, ReviewSummary } from "@/components/shop/reviews";
import { MarkSeen, SeenRow } from "@/components/shop/seen";
import { Rating } from "@/components/shop/stars";
import { discount, spreadColors } from "@/lib/filters";
import { breadcrumbs, productNode } from "@/lib/seo";
import { fitAdvice, sizeKey } from "@/lib/product-details";
import { addDays, productCode, tashkentDay } from "@/lib/format";
import { getAllCards, getCategories, getCompanions, getProductDetails, getStores, inStock, type Card } from "@/server/catalog";
import { getFamilySets } from "@/server/family";
import { productFaq } from "@/server/faq";
import { deliveryPrice } from "@/server/orders";
import { getMyZone } from "@/server/prefs";
import { getProductReviews, getPublicQuestions } from "@/server/reviews";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { priceText } from "@/lib/i18n/core";
import { getT, getTr, trLabel } from "@/server/i18n";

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
/** Hamma tovarda bir xil tartib: mato, keyin bichim, oxirida parvarish. Ro'yxatda yo'g'i o'rtada qoladi */
const FACT_ORDER = [/^brend/, /mato/, /tarkib/, /astar/, /qalin/, /choz/, /fasl|mavsum/, /bichim/, /uzun/, /yeng/, /qayer/, /davlat/, /yuv|parvarish/];
const factOrder = (slug: string) => { const at = FACT_ORDER.findIndex((x) => x.test(slug)); return at < 0 ? FACT_ORDER.length - 2.5 : at; };

export default async function ProductPage(props: Props) {
  const [t, tr] = await Promise.all([getT(), getTr()]);
  const { product, own, card, cards } = await find(props);
  const [zone, stores, categories, reviews, questions, companions, families] = await Promise.all([
    getMyZone(), getStores(), getCategories(), getProductReviews(product.id), getPublicQuestions(product.id), getCompanions([product.id]), getFamilySets(),
  ]);
  const family = families.find((s) => s.cards.some((c) => c.productId === product.id));
  const parent = categories.find((c) => c.id === product.category.parentId);
  const today = tashkentDay();
  const exchangeDays = product.category.returnPolicy === "defect_only" ? 0 : product.category.returnDays;
  const parentOf = (c: Card) => categories.find((x) => x.id === c.category.id)?.parentId;
  const closeness = (c: Card) => (c.category.id === product.categoryId ? 2 : parentOf(c) === product.category.parentId ? 1 : 0);
  const similar = spreadColors(cards.filter((c) => c.productId !== product.id && inStock(c)))
    .sort((a, b) => closeness(b) - closeness(a))
    .slice(0, 10);
  const faq = await productFaq(t, { product, own, reviews, stores, exchangeDays });

  const colorKey = String(card.color?.id ?? 0), model = product.models[colorKey];
  // Bitta rangning videosi boshqasida ham ko'rinadi: harakatda matosi va bichimi bir xil
  const video = product.videos[colorKey] ?? Object.values(product.videos)[0] ?? null;
  const advice = fitAdvice(product.fit, reviews);
  const sizes = card.variants.map((v) => ({ id: v.id, label: v.label, row: product.measures[sizeKey(v.values.map((x) => x.valueId))] ?? {} })).filter((s) => product.measured.some((m) => s.row[m.key] !== undefined));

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
          <Gallery name={product.name} cardKey={card.key} photos={card.photos} cutout={card.cutout} video={video}
            caption={model && (model.size ? t("Modelning bo'yi {n} sm, {size} razmer kiygan", { n: model.height, size: trLabel(tr, model.size) }) : t("Modelning bo'yi {n} sm", { n: model.height }))} />
          <div className="buy">
            <h1>{product.name}</h1>
            <div className="buy-top">
              {card.rating ? <a href="#sharhlar"><Rating rating={card.rating} /></a> : <span>{t("Hali sharh yo'q")}</span>}
              <span>{t("Kod: {id}", { id: productCode(product.id) })}</span>
            </div>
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
              options={card.variants} advice={advice} measures={product.measured.map((m) => ({ key: m.key, name: t(m.name) }))} rows={sizes} stores={stores.map(({ id, name }) => ({ id, name }))}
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
          {[...product.facts].sort((a, b) => factOrder(a.slug) - factOrder(b.slug)).map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}
        </dl>
      </section>
      {sizes.length > 0 && (
        <section className="wrap section" id="olchamlar">
          <div className="section-head"><h2>{t("Kiyimning o'lchamlari")}</h2></div>
          <div className="panel">
            <div className="scroll-x">
              <table className="size-table">
                <thead><tr><th>{t("Razmer")}</th>{product.measured.map((m) => <th key={m.key}>{t(m.name)}</th>)}</tr></thead>
                <tbody>{sizes.map((s) => <tr key={s.id}><th scope="row">{s.label || product.name}</th>{product.measured.map((m) => <td key={m.key}>{s.row[m.key]?.toLocaleString("ru-RU") ?? "–"}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <p className="muted">{t("Santimetrda. Kiyim tekis yoyib o'lchangan, 1 sm farq bo'lishi mumkin. O'zingizga yaxshi turadigan kiyimni ham shunday o'lchab, solishtiring.")}</p>
          </div>
        </section>
      )}
      {family && (
        <section className="wrap section">
          <div className="section-head"><h2>{t("Ona va bola uchun birga")}</h2><Link className="link" href="/ona-bola">{t("Hammasi")} <Icon name="right" /></Link></div>
          <FamilyCard set={family} />
        </section>
      )}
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
            <ReviewSummary reviews={reviews} href={`/tovar/${product.slug}/sharhlar`} />
            <div className="review-list">
              <ReviewList reviews={reviews.slice(0, SHOWN_REVIEWS)} />
              {reviews.length > SHOWN_REVIEWS && <Link className="button soft" href={`/tovar/${product.slug}/sharhlar`}>{t("Barcha {n} ta sharh", { n: reviews.length })}</Link>}
            </div>
          </div>
        ) : <p className="panel muted">{t("Hali sharh yo'q. Tovarni olgan xaridor buyurtma sahifasida sharh yoza oladi.")}</p>}
      </section>
      <section className="wrap section">
        <div className="section-head"><h2>{t("Savol va javoblar")}</h2></div>
        <Answers list={[...questions.map((q) => ({ title: q.question, text: q.answer! })), ...faq]} />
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
