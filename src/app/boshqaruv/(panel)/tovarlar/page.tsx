import Link from "next/link";
import { ProductList } from "@/components/admin/product-list";
import { normalizeSearch, productCode, tashkentDay } from "@/lib/format";
import { listProductsForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Tovarlar" };

type Product = Awaited<ReturnType<typeof listProductsForAdmin>>[number];
const TABS: [string, string, (p: Product) => boolean][] = [
  ["", "Hammasi", () => true],
  ["saytda", "Saytda", (p) => p.status === "active"],
  ["qoralama", "Qoralama", (p) => p.status === "draft"],
  ["yashirin", "Yashirin", (p) => p.status === "hidden"],
  ["chegirma", "Chegirmada", (p) => p.salePrice !== null],
  ["tugagan", "Razmeri tugagan", (p) => p.soldOut > 0],
];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tur?: string; q?: string }> }) {
  await requireStaff("owner");
  const { tur, q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const all = await listProductsForAdmin();
  const [tab, , matches] = TABS.find((t) => t[0] === tur) ?? TABS[0]!;
  const words = normalizeSearch(query);
  const products = all.filter((p) => matches(p) && (!words || normalizeSearch(`${p.name} ${p.category} ${productCode(p.id)}`).includes(words)));
  return (
    <>
      <div className="page-head"><h1>Tovarlar</h1><div className="buttons"><Link className="button soft" href="/boshqaruv/tovarlar/excel">Excel'dan yuklash</Link><Link className="button" href="/boshqaruv/tovarlar/yangi">Tovar qo'shish</Link></div></div>
      <nav className="tabs" aria-label="Holat">
        {TABS.map(([id, name, match]) => <Link key={id} href={`?${new URLSearchParams({ ...(id && { tur: id }), ...(query && { q: query }) })}`} aria-current={id === tab ? "page" : undefined}>{name} <span>{all.filter(match).length}</span></Link>)}
      </nav>
      <form className="search-form wide" role="search">{tab && <input type="hidden" name="tur" value={tab} />}<input name="q" type="search" defaultValue={query} placeholder="Nomi, kategoriyasi yoki kodi" aria-label="Tovar qidirish" /><button className="button">Topish</button></form>
      {products.length
        // key: filtr almashsa, belgilar ham tozalanadi
        ? <ProductList key={`${tab}|${query}`} products={products} today={tashkentDay()} />
        : <div className="empty"><b>{all.length ? "Bunday tovar yo'q" : "Hali tovar yo'q"}</b><p>{all.length ? "Boshqa so'z yoki bo'limni tanlang." : "Birinchi tovarni qo'shing."}</p></div>}
    </>
  );
}
