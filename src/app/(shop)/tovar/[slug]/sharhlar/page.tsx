import { notFound } from "next/navigation";
import { InfoPage } from "@/components/shop/page";
import { ProductLine } from "@/components/shop/product-line";
import { ReviewList, ReviewSummary } from "@/components/shop/reviews";
import { getAllCards } from "@/server/catalog";
import { getProductReviews, type Review } from "@/server/reviews";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import type { PageKey } from "@/lib/i18n/pages";
import type { UiKey } from "@/lib/i18n/ui";
import { getT } from "@/server/i18n";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const card = (await getAllCards()).find((c) => c.slug === slug) ?? notFound();
  return pageMeta({ path: `/tovar/${slug}/sharhlar`, title: t("{name}: sharhlar", { name: card.name }), description: t("{name} olgan xaridorlarning sharhlari", { name: card.name }), image: card.photos[0] });
}

const VIEWS: Record<string, [PageKey | UiKey, (r: Review) => boolean]> = {
  hammasi: ["Hammasi", () => true],
  besh: ["5 yulduz", (r) => r.rating === 5],
  kam: ["Kamchiligi bor", (r) => r.rating < 5],
  razmer: ["Razmeri mos kelmagan", (r) => r.fit === "small" || r.fit === "large"],
};

export default async function ReviewsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tur?: string }> }) {
  const t = await getT();
  const [{ slug }, { tur }] = await Promise.all([params, searchParams]);
  const card = (await getAllCards()).find((c) => c.slug === slug) ?? notFound();
  const reviews = await getProductReviews(card.productId);
  const view = tur && Object.hasOwn(VIEWS, tur) ? tur : "hammasi";
  const shown = reviews.filter(VIEWS[view]![1]);
  return (
    <InfoPage title={<>{t("Sharhlar")} <small>{t("{n} ta", { n: reviews.length })}</small></>}>
      <ProductLine card={card} />
      {reviews.length ? (
        <>
          <div className="subcategories">
            {Object.entries(VIEWS).map(([id, [name]]) => <Link key={id} href={id === "hammasi" ? `/tovar/${slug}/sharhlar` : `?tur=${id}`} replace scroll={false} aria-current={id === view ? "page" : undefined}>{t(name)}</Link>)}
          </div>
          <div className="reviews">
            <ReviewSummary reviews={reviews} />
            <div className="review-list">{shown.length ? <ReviewList reviews={shown} /> : <p className="panel muted">{t("Bunday sharh yo'q.")}</p>}</div>
          </div>
        </>
      ) : <p className="panel muted">{t("Hali sharh yo'q. Tovarni olgan xaridor buyurtma sahifasida sharh yoza oladi.")}</p>}
    </InfoPage>
  );
}
