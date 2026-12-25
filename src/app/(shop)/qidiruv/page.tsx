import { Listing } from "@/components/shop/listing";
import { Searched } from "@/components/shop/visit";
import type { SearchParams } from "@/lib/filters";
import type { Card } from "@/server/catalog";
import { Icon } from "@/components/icon";
import { getT } from "@/server/i18n";
import { searchCatalog, type SearchResult } from "@/server/search";

const EMPTY: SearchResult = { cards: [] as Card[], fixed: null, near: false, wish: { priceFrom: null, priceTo: null, age: null, sale: false, fresh: false, cheap: false } };

export const generateMetadata = async () => ({ title: (await getT())("Qidiruv"), robots: { index: false } });

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  const params = await searchParams;
  const query = String([params.q ?? ""].flat()[0]).trim().slice(0, 80);
  const { cards, fixed, near, wish } = query ? await searchCatalog(query) : EMPTY;
  // Gapdan nima tushunilgani yoziladi: xaridor nega shu tovarlar chiqqanini biladi
  const understood = [
    wish.age && t(wish.age.months ? "{x} oy" : "{x} yosh", { x: wish.age.from === wish.age.to ? wish.age.from : `${wish.age.from}–${wish.age.to}`, n: wish.age.to }),
    wish.priceFrom !== null && t("{som}dan", { som: t.som(wish.priceFrom) }), wish.priceTo !== null && t("{som}gacha", { som: t.som(wish.priceTo) }),
    wish.sale && t("chegirmada"), wish.fresh && t("yangi kelgan"), wish.cheap && t("arzoni oldin"),
  ].filter(Boolean).join(", ");
  const notice = cards.length > 0 && (near || fixed || understood) && (
    <p className="hint search-hint" role="status"><Icon name="info" /><span>
      {fixed && <><b>{t("“{fixed}” bo'yicha ko'rsatdik.", { fixed })}</b> </>}
      {near ? t("Yozganingizning hammasiga mos tovar hozir yo'q, eng yaqinlari shular.") : understood && t("Tanlangan shart: {list}.", { list: understood })}
    </span></p>
  );
  return (
    <>
      <Searched query={query} found={cards.length > 0 && !near} />
      <Listing path="/qidiruv" title={query ? t("“{query}” bo'yicha", { query }) : t("Qidiruv")} cards={cards} params={params} notice={notice || undefined} ranked emptyText={query ? t("Hech narsa topilmadi") : t("Qidiruvga so'z yozing")} />
    </>
  );
}
