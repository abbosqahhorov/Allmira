import { Link } from "@/components/shop/i18n";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/shop/json-ld";
import { Listing } from "@/components/shop/listing";
import { parseFilters, type SearchParams } from "@/lib/filters";
import { bySold } from "@/lib/home";
import { listingText } from "@/lib/listing-text";
import { breadcrumbs } from "@/lib/seo";
import { getAllCards, inStock, type Card } from "@/server/catalog";
import { getT } from "@/server/i18n";
import { pageMeta } from "@/server/seo";

const LIMITS = [100_000, 200_000, 300_000, 500_000, 1_000_000];
/** Razmersiz tovar: sumka, sharf. Sovg'a oluvchining razmerini bilish shart emas */
const sizeless = (card: Card) => card.variants.every((v) => !v.values.length);
/** Razmersizlari oldin, keyin ko'p sotilgani */
const giftCards = async () => (await getAllCards()).filter(inStock).sort((a, b) => Number(sizeless(b)) - Number(sizeless(a)) || bySold(a, b));

export async function generateMetadata() {
  const t = await getT();
  return pageMeta({ path: "/sovgalar", title: t("Sovg'alar"), description: listingText(t, await giftCards(), t("Narxi bo'yicha sovg'a tanlang")) });
}

export default async function GiftsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, cards, params] = await Promise.all([getT(), giftCards(), searchParams]);
  const filters = parseFilters(params, []);
  // Narx va "kim uchun" birga tanlanadi: biri bosilganda ikkinchisi qoladi
  const to = (limit: number | null, who: number | null) => {
    const query = new URLSearchParams([...(limit ? [["narx_gacha", String(limit)]] : []), ...(who ? [["bolim", String(who)]] : [])]).toString();
    return `/sovgalar${query && `?${query}`}`;
  };
  const who = filters.departments.length === 1 ? filters.departments[0]! : null, limit = filters.priceTo;
  const forWhom = (c: Card) => !who || c.department.id === who;
  // Tovari yo'q narx chiqmaydi, hammasini o'z ichiga olgani esa bitta yetadi
  const most = Math.max(0, ...cards.map((c) => c.price));
  const limits = LIMITS.filter((n, i) => cards.some((c) => c.price <= n) && (i === 0 || LIMITS[i - 1]! < most));
  const people = [...new Map(cards.map((c) => [c.department.id, c.department.name]))];
  const count = (n: number) => new Set(cards.filter((c) => forWhom(c) && c.price <= n).map((c) => c.productId)).size;
  return (
    <Listing
      path="/sovgalar" title={t("Sovg'alar")} cards={cards} params={params} ranked
      intro={(
        <>
          <JsonLd data={breadcrumbs([[t("Sovg'alar"), "/sovgalar"]], t("Asosiy"))} />
          <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/">{t("Asosiy")}</Link> / {t("Sovg'alar")}</nav>
          <div className="gift-hero">
            <h1>{t("Sovg'alar")}</h1>
            <p>{t("Qancha sarflamoqchi ekaningizni va kim uchunligini tanlang.")}</p>
            <nav className="gift-prices" aria-label={t("Narxi bo'yicha")}>
              {limits.map((n) => <Link key={n} href={to(limit === n ? null : n, who)} aria-current={limit === n ? "true" : undefined} scroll={false}><b>{t("{som}gacha", { som: t.som(n) })}</b>{t("{n} ta tovar", { n: count(n) })}</Link>)}
            </nav>
            {people.length > 1 && <nav className="pills" aria-label={t("Kim uchun")}>{people.map(([id, name]) => <Link key={id} href={to(limit, who === id ? null : id)} aria-current={who === id ? "true" : undefined} scroll={false}>{name}</Link>)}</nav>}
            <ul>
              <li><Icon name="gift" />{t("Buyurtma berishda belgilasangiz, sovg'a qilib o'rab beramiz")}</li>
              <li><Icon name="ruler" />{t("Razmerini bilmasangiz, birinchi turgan razmersiz tovarlarni ko'ring")}</li>
            </ul>
          </div>
        </>
      )}
    />
  );
}
