import "@/styles/shop.css";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BottomNav, Header } from "@/components/shop/header";
import { Toaster } from "@/components/shop/toast";
import { getCategories } from "@/server/catalog";

// Narx va qoldiq har so'rovda bazadan olinadi
export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const categories = await getCategories();
  return (
    <>
      <Suspense><Header categories={categories} /></Suspense>
      <main>{children}</main>
      <footer className="footer">
        <div className="wrap footer-grid">
          <div><b className="logo">Allmira</b><p>Ayollar va bolalar kiyimlari do'konlari tarmog'i</p></div>
          <nav aria-label="Bo'limlar">
            <b>Bo'limlar</b>
            {categories.filter((c) => c.parentId === null).map((c) => <Link key={c.id} href={`/katalog/${c.slug}`}>{c.name}</Link>)}
            <Link href="/chegirmalar">Chegirmalar</Link>
          </nav>
          <nav aria-label="Xaridorga">
            <b>Xaridorga</b>
            <Link href="/kuzatish">Buyurtmam qayerda?</Link>
            <Link href="/yetkazish">Yetkazish va to'lov</Link>
            <Link href="/dokonlar">Do'konlar</Link>
          </nav>
        </div>
      </footer>
      <BottomNav categories={categories} />
      <Toaster />
    </>
  );
}
