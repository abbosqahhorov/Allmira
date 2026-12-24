import { Icon } from "@/components/icon";
import { CardGrid } from "@/components/shop/card";
import { PopularRail } from "@/components/shop/listing";
import { PhotoSearch } from "@/components/shop/photo-search";
import { getAllCards, getCategories } from "@/server/catalog";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Surat bo'yicha qidirish"), robots: { index: false } });

export default async function PhotoSearchPage({ searchParams }: { searchParams: Promise<{ n?: string | string[] }> }) {
  const t = await getT();
  const { n } = await searchParams;
  const keys = typeof n === "string" ? n.split(",").slice(0, 20) : null;
  const [all, categories] = await Promise.all([getAllCards(), getCategories()]);
  const cards = (keys ?? []).flatMap((key) => all.find((c) => c.key === key) ?? []);
  return (
    <>
      <div className="wrap section">
        <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/">{t("Asosiy")}</Link> / {t("Surat bo'yicha qidirish")}</nav>
        <h1 className="listing-title">{t("Surat bo'yicha qidirish")}</h1>
        <PhotoSearch categories={categories.filter((c) => c.parentId === null).map(({ id, name }) => ({ id, name }))}>
          {keys && (cards.length ? (
            <>
              <h2>{t("O'xshash tovarlar")}</h2>
              <p className="muted">{t("Rangi va bichimiga qarab tartiblangan. Aynan o'shasi chiqishi shart emas.")}</p>
              <CardGrid cards={cards} />
            </>
          ) : (
            <div className="empty"><Icon name="image" /><b>{t("O'xshashi topilmadi")}</b><p>{t("Kiyim kattaroq ko'ringan boshqa surat tanlang yoki katalogdan qarang.")}</p><Link className="button" href="/katalog">{t("Katalogni ochish")}</Link></div>
          ))}
        </PhotoSearch>
      </div>
      {keys && !cards.length && <PopularRail />}
    </>
  );
}
