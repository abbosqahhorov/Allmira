import Link from "next/link";
import { Icon } from "@/components/icon";
import { CardGrid } from "@/components/shop/card";
import { PopularRail } from "@/components/shop/listing";
import { PhotoSearch } from "@/components/shop/photo-search";
import { getAllCards, getCategories } from "@/server/catalog";

export const metadata = { title: "Surat bo'yicha qidirish", robots: { index: false } };

export default async function PhotoSearchPage({ searchParams }: { searchParams: Promise<{ n?: string | string[] }> }) {
  const { n } = await searchParams;
  const keys = typeof n === "string" ? n.split(",").slice(0, 20) : null;
  const [all, categories] = await Promise.all([getAllCards(), getCategories()]);
  const cards = (keys ?? []).flatMap((key) => all.find((c) => c.key === key) ?? []);
  return (
    <>
      <div className="wrap section">
        <nav className="crumbs" aria-label="Yo'l"><Link href="/">Asosiy</Link> / Surat bo'yicha qidirish</nav>
        <h1 className="listing-title">Surat bo'yicha qidirish</h1>
        <PhotoSearch categories={categories.filter((c) => c.parentId === null).map(({ id, name }) => ({ id, name }))}>
          {keys && (cards.length ? (
            <>
              <h2>O'xshash tovarlar</h2>
              <p className="muted">Rangi va bichimiga qarab tartiblangan. Aynan o'shasi chiqishi shart emas.</p>
              <CardGrid cards={cards} />
            </>
          ) : (
            <div className="empty"><Icon name="image" /><b>O'xshashi topilmadi</b><p>Kiyim kattaroq ko'ringan boshqa surat tanlang yoki katalogdan qarang.</p><Link className="button" href="/katalog">Katalogni ochish</Link></div>
          ))}
        </PhotoSearch>
      </div>
      {keys && !cards.length && <PopularRail />}
    </>
  );
}
