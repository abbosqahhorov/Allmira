import Link from "next/link";
import type { ReactNode } from "react";
import { activeCount, applyFilters, buildFacets, parseFilters, type SearchParams } from "@/lib/filters";
import { mySizes } from "@/lib/prefs";
import { getAllCards, popular, type Card } from "@/server/catalog";
import { getPrefs } from "@/server/prefs";
import { Icon } from "../icon";
import { CardGrid, CardRail } from "./card";
import { ActiveFilters, ClearFilters, FilterButton, FilterPanel, SortSelect } from "./filters";
import { SeenRow } from "./seen";

const FEW = 5;

/** Ko'p sotilgan yoki yuqori baholangan tovarlar qatori: bo'sh yoki kam tovarli sahifalar ostida */
export async function PopularRail({ title = "Boshqa xaridorlar tanlagani", except = [] }: { title?: string; except?: number[] }) {
  const cards = popular(await getAllCards()).filter((c) => !except.includes(c.productId)).slice(0, 10);
  if (!cards.length) return null;
  return (
    <section className="wrap section">
      <div className="section-head"><div><h2>{title}</h2></div><Link className="link" href="/katalog">Hammasi <Icon name="right" /></Link></div>
      <CardRail cards={cards} label={title} />
    </section>
  );
}

/** Katalog, chegirmalar, to'plam va qidiruv natijasi uchun umumiy sahifa */
export async function Listing({ title, cards, params, tabs = [], emptyText, about, intro }: {
  title: string;
  cards: Card[];
  params: SearchParams;
  tabs?: { href: string; name: string; current: boolean }[];
  emptyText?: string;
  /** Ro'yxat ostidagi matn, egasi bo'lim sozlamasida yozadi */
  about?: string;
  /** Sarlavha o'rniga chiqadigan katta qism */
  intro?: ReactNode;
}) {
  const prefs = await getPrefs();
  const filters = parseFilters(params, mySizes(prefs));
  const shown = applyFilters(cards, filters);
  const count = activeCount(filters);
  const facets = buildFacets(cards, filters);
  const panel = { facets, filters, prefs };
  return (
    <>
      <div className="wrap section">
        {intro ?? (
          <>
            <nav className="crumbs" aria-label="Yo'l"><Link href="/">Asosiy</Link> / {title}</nav>
            <h1 className="listing-title">{title} <small>{shown.length} ta</small></h1>
          </>
        )}
        {cards.length ? (
          <div className="listing">
            <aside className="filters" aria-label="Filtr"><FilterPanel {...panel} /></aside>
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
                <div className="empty"><Icon name="search" /><b>Mos tovar topilmadi</b><p>Filtrlardan birini olib tashlab ko'ring.</p><ClearFilters /></div>
              )}
            </div>
          </div>
        ) : (
          <div className="empty">
            <Icon name="search" />
            <b>{emptyText ?? "Bu bo'limda hozircha tovar yo'q"}</b>
            <p>Boshqa so'z bilan qidiring yoki katalogdan tanlang.</p>
            <Link className="button" href="/katalog">Barcha tovarlar</Link>
          </div>
        )}
      </div>
      {about && <section className="wrap section about"><div><h2>{title}</h2><p className="text">{about}</p></div></section>}
      {shown.length < FEW && <PopularRail except={shown.map((c) => c.productId)} />}
      <SeenRow />
    </>
  );
}
