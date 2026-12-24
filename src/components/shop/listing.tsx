import type { ReactNode } from "react";
import { activeCount, applyFilters, buildFacets, parseFilters, type SearchParams } from "@/lib/filters";
import { faqPage } from "@/lib/seo";
import { mySizes } from "@/lib/prefs";
import { getAllCards, getStores, popular, type Card } from "@/server/catalog";
import { listingFaq } from "@/server/faq";
import { getPrefs } from "@/server/prefs";
import { Icon } from "../icon";
import { CardGrid, CardRail } from "./card";
import { ActiveFilters, ClearFilters, FilterButton, FilterPanel, SortSelect } from "./filters";
import { Answers } from "./faq-list";
import { JsonLd } from "./json-ld";
import { SeenRow } from "./seen";
import { Link } from "./i18n";
import { getT } from "@/server/i18n";

const FEW = 5;

/** Ko'p sotilgan yoki yuqori baholangan tovarlar qatori: bo'sh yoki kam tovarli sahifalar ostida */
export async function PopularRail({ title, except = [] }: { title?: string; except?: number[] }) {
  const t = await getT();
  const cards = popular(await getAllCards()).filter((c) => !except.includes(c.productId)).slice(0, 10);
  if (!cards.length) return null;
  const name = title ?? t("Boshqa xaridorlar tanlagani");
  return (
    <section className="wrap section">
      <div className="section-head"><div><h2>{name}</h2></div><Link className="link" href="/katalog">{t("Hammasi")} <Icon name="right" /></Link></div>
      <CardRail cards={cards} label={name} />
    </section>
  );
}

/** Katalog, chegirmalar, to'plam va qidiruv natijasi uchun umumiy sahifa */
export async function Listing({ title, cards, params, tabs = [], emptyText, about, intro, faq = false }: {
  title: string;
  cards: Card[];
  params: SearchParams;
  tabs?: { href: string; name: string; current: boolean }[];
  emptyText?: string;
  /** Ro'yxat ostidagi matn, egasi bo'lim sozlamasida yozadi */
  about?: string;
  /** Sarlavha o'rniga chiqadigan katta qism */
  intro?: ReactNode;
  /** Bo'lim ostida narx, razmer va do'konlar haqida savol-javob */
  faq?: boolean;
}) {
  const t = await getT();
  const [prefs, stores] = await Promise.all([getPrefs(), getStores()]);
  const filters = parseFilters(params, mySizes(prefs));
  const shown = applyFilters(cards, filters);
  const count = activeCount(filters);
  const found = buildFacets(cards, filters, stores);
  const facets = { ...found, prices: found.prices.map((p) => ({ ...p, name: t(p.name) })) };
  const questions = faq ? await listingFaq(t, title, cards, stores) : [];
  const panel = { facets, filters, prefs };
  return (
    <>
      <div className="wrap section">
        {intro ?? (
          <>
            <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/">{t("Asosiy")}</Link> / {title}</nav>
            <h1 className="listing-title">{title} <small>{t("{n} ta", { n: shown.length })}</small></h1>
          </>
        )}
        {cards.length ? (
          <div className="listing">
            <aside className="filters" aria-label={t("Filtr")}><FilterPanel {...panel} /></aside>
            <div>
              <div className="listing-tools">
                <FilterButton {...panel} count={count} total={shown.length} />
                <div className="subcategories">
                  {tabs.map((t) => <Link key={t.href} href={t.href} aria-current={t.current ? "page" : undefined}>{t.name}</Link>)}
                </div>
                <SortSelect value={filters.sort} />
              </div>
              <ActiveFilters facets={facets} filters={filters} />
              {shown.length ? <CardGrid cards={shown} /> : (
                <div className="empty"><Icon name="search" /><b>{t("Mos tovar topilmadi")}</b><p>{t("Filtrlardan birini olib tashlab ko'ring.")}</p><ClearFilters /></div>
              )}
            </div>
          </div>
        ) : (
          <div className="empty">
            <Icon name="search" />
            <b>{emptyText ?? t("Bu bo'limda hozircha tovar yo'q")}</b>
            <p>{t("Boshqa so'z bilan qidiring yoki katalogdan tanlang.")}</p>
            <Link className="button" href="/katalog">{t("Barcha tovarlar")}</Link>
          </div>
        )}
      </div>
      {about && <section className="wrap section about"><div><h2>{title}</h2><p className="text">{about}</p></div></section>}
      {questions.length > 0 && (
        <section className="wrap section">
          <JsonLd data={faqPage(questions)} />
          <div className="section-head"><h2>{t("Savol va javoblar")}</h2><Link className="link" href="/savollar">{t("Hammasi")} <Icon name="right" /></Link></div>
          <Answers list={questions} />
        </section>
      )}
      {shown.length < FEW && <PopularRail except={shown.map((c) => c.productId)} />}
      <SeenRow />
    </>
  );
}
