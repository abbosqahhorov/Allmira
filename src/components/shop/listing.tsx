import Link from "next/link";
import { activeCount, applyFilters, buildFacets, parseFilters, type SearchParams } from "@/lib/filters";
import type { Card } from "@/server/catalog";
import { CardGrid } from "./card";
import { FilterButton, FilterPanel, SortSelect } from "./filters";

/** Katalog, chegirmalar, to'plam va qidiruv natijasi uchun umumiy sahifa */
export function Listing({ title, cards, params, tabs = [], emptyText }: {
  title: string;
  cards: Card[];
  params: SearchParams;
  tabs?: { href: string; name: string; current: boolean }[];
  emptyText?: string;
}) {
  const filters = parseFilters(params);
  const shown = applyFilters(cards, filters);
  const count = activeCount(filters);
  const panel = { facets: buildFacets(cards, filters), filters };
  return (
    <div className="wrap section">
      <nav className="crumbs" aria-label="Yo'l"><Link href="/">Asosiy</Link> / {title}</nav>
      <h1 className="listing-title">{title} <small>{shown.length} ta</small></h1>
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
            {shown.length ? <CardGrid cards={shown} /> : (
              <div className="empty"><b>Mos tovar topilmadi</b><p>Filtrlardan birini olib tashlab ko'ring.</p></div>
            )}
          </div>
        </div>
      ) : (
        <div className="empty">
          <b>{emptyText ?? "Bu bo'limda hozircha tovar yo'q"}</b>
          <p>Boshqa bo'limlarni ko'rib chiqing.</p>
          <Link className="button" href="/katalog">Barcha tovarlar</Link>
        </div>
      )}
    </div>
  );
}
