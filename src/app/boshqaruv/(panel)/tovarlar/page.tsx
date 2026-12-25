import Link from "next/link";
import { ProductList } from "@/components/admin/product-list";
import { normalizeSearch, productCode } from "@/lib/format";
import { productChecks } from "@/server/product-info";
import { listProductsForAdmin } from "@/server/products";
import { can } from "@/server/actor";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Tovarlar") });

type Product = Awaited<ReturnType<typeof listProductsForAdmin>>[number] & { percent: number };
/** Shundan pasti "Ma'lumoti kam" bo'limiga tushadi */
const ENOUGH = 80;
const TABS: [string, string, (p: Product) => boolean][] = [
  ["", "Hammasi", () => true],
  ["saytda", "Saytda", (p) => p.status === "active"],
  ["qoralama", "Qoralama", (p) => p.status === "draft"],
  ["yashirin", "Yashirin", (p) => p.status === "hidden"],
  ["chegirma", "Chegirmada", (p) => p.salePrice !== null],
  ["tugagan", "Razmeri tugagan", (p) => p.soldOut > 0],
  ["kam", "Ma'lumoti kam", (p) => p.percent < ENOUGH],
];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tur?: string; q?: string }> }) {
  const t = await getT();
  const edits = can(await requireRight("tovar_korish"), "tovar_ozgartirish");
  const { tur, q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [rows, checks] = await Promise.all([listProductsForAdmin(), productChecks()]);
  const all = rows.map((p) => ({ ...p, percent: checks.get(p.id)?.percent ?? 0 }));
  const [tab, , matches] = TABS.find((x) => x[0] === tur) ?? TABS[0]!;
  const words = normalizeSearch(query);
  const products = all.filter((p) => matches(p) && (!words || normalizeSearch(`${p.name} ${p.category} ${productCode(p.id)}`).includes(words)));
  return (
    <>
      <div className="page-head"><h1>{t("Tovarlar")}</h1>{edits && <div className="buttons"><Link className="button soft" href="/boshqaruv/tovarlar/excel">{t("Excel'dan yuklash")}</Link><Link className="button" href="/boshqaruv/tovarlar/yangi">{t("Tovar qo'shish")}</Link></div>}</div>
      <nav className="tabs" aria-label={t("Holat")}>
        {TABS.map(([id, name, match]) => <Link key={id} href={`?${new URLSearchParams({ ...(id && { tur: id }), ...(query && { q: query }) })}`} aria-current={id === tab ? "page" : undefined}>{t.say(name)} <span>{all.filter(match).length}</span></Link>)}
      </nav>
      <form className="search-form wide" role="search">{tab && <input type="hidden" name="tur" value={tab} />}<input name="q" type="search" defaultValue={query} placeholder={t("Nomi, kategoriyasi yoki kodi")} aria-label={t("Tovar qidirish")} /><button className="button">{t("Topish")}</button></form>
      {products.length
        // key: filtr almashsa, belgilar ham tozalanadi
        ? <ProductList key={`${tab}|${query}`} products={products} />
        : <div className="empty"><b>{all.length ? t("Bunday tovar yo'q") : t("Hali tovar yo'q")}</b><p>{all.length ? t("Boshqa so'z yoki bo'limni tanlang.") : t("Birinchi tovarni qo'shing.")}</p></div>}
    </>
  );
}
