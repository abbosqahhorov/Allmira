import { notFound } from "next/navigation";
import { InfoPage } from "@/components/shop/page";
import { ProductLine } from "@/components/shop/product-line";
import { ReviewList, ReviewSummary } from "@/components/shop/reviews";
import { getAllCards } from "@/server/catalog";
import { mySizes } from "@/lib/prefs";
import { getPrefs } from "@/server/prefs";
import { getProductReviews, type Review } from "@/server/reviews";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const card = (await getAllCards()).find((c) => c.slug === slug) ?? notFound();
  return pageMeta({ path: `/tovar/${slug}/sharhlar`, title: t("{name}: sharhlar", { name: card.name }), description: t("{name} olgan xaridorlarning sharhlari", { name: card.name }), image: card.photos[0] });
}

type Params = { yulduz?: string; surat?: string; razmer?: string; mos?: string };
const RULES: Record<keyof Params, (r: Review, value: string, mine: string[]) => boolean> = {
  yulduz: (r, value) => r.rating === Number(value),
  surat: (r) => r.photos.length > 0,
  razmer: (r, _, mine) => r.sizeLabel.split(", ").some((x) => mine.includes(x)),
  mos: (r) => r.fit === "small" || r.fit === "large",
};

export default async function ReviewsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, prefs, { slug }, query] = await Promise.all([getT(), getPrefs(), params, searchParams]);
  const card = (await getAllCards()).find((c) => c.slug === slug) ?? notFound();
  const reviews = await getProductReviews(card.productId);
  const path = `/tovar/${slug}/sharhlar`, mine = mySizes(prefs);
  const on: Params = {
    yulduz: /^[1-5]$/.test(String(query.yulduz)) ? String(query.yulduz) : undefined,
    surat: query.surat === "1" ? "1" : undefined, razmer: query.razmer === "1" && mine.length ? "1" : undefined, mos: query.mos === "1" ? "1" : undefined,
  };
  const active = (Object.keys(RULES) as (keyof Params)[]).filter((k) => on[k]);
  const shown = reviews.filter((r) => active.every((k) => RULES[k](r, on[k]!, mine)));
  /** Bosilgani yoqilsa, o'chadi. Qolgan tanlovlar joyida turadi */
  const toggle = (key: keyof Params, value = "1") => {
    const next = { ...on, [key]: on[key] === value ? undefined : value };
    const text = Object.entries(next).flatMap(([k, v]) => (v ? [`${k}=${v}`] : [])).join("&");
    return text ? `${path}?${text}` : path;
  };
  const has = (key: keyof Params, value = "1") => reviews.some((r) => RULES[key](r, value, mine));
  const chips: { key: keyof Params; value: string; name: string }[] = [
    { key: "surat" as const, value: "1", name: t("Suratli") }, { key: "razmer" as const, value: "1", name: t("Mening razmerim: {list}", { list: mine.join(", ") }) },
    ...[5, 4, 3, 2, 1].map((n) => ({ key: "yulduz" as const, value: String(n), name: `${n} ★` })), { key: "mos" as const, value: "1", name: t("Razmeri mos kelmagan") },
  ].filter((c) => on[c.key] === c.value || has(c.key, c.value));
  return (
    <InfoPage title={<>{t("Sharhlar")} <small>{t("{n} ta", { n: reviews.length })}</small></>}>
      <ProductLine card={card} />
      {reviews.length ? (
        <>
          <div className="subcategories">
            <Link href={path} replace scroll={false} aria-current={active.length ? undefined : "page"}>{t("Hammasi")}</Link>
            {chips.map((c) => <Link key={`${c.key}-${c.value}`} href={toggle(c.key, c.value)} replace scroll={false} aria-current={on[c.key] === c.value ? "page" : undefined}>{c.name}</Link>)}
          </div>
          <div className="reviews">
            <ReviewSummary reviews={reviews} href={path} />
            <div className="review-list">{shown.length ? <ReviewList reviews={shown} /> : <p className="panel muted">{t("Bunday sharh yo'q.")}</p>}</div>
          </div>
        </>
      ) : <p className="panel muted">{t("Hali sharh yo'q. Tovarni olgan xaridor buyurtma sahifasida sharh yoza oladi.")}</p>}
    </InfoPage>
  );
}
