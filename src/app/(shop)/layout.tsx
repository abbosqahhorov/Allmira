import "@/styles/shop.css";
import "@/styles/pages.css";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { AddedDrawer } from "@/components/shop/added";
import { BottomNav, Header } from "@/components/shop/header";
import { OfflineNotice } from "@/components/shop/offline";
import { Toaster } from "@/components/shop/toast";
import { getCategories, getCollections } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { getMyZone } from "@/server/prefs";

// Narx va qoldiq har so'rovda bazadan olinadi
export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const [categories, allCollections, contacts, zone] = await Promise.all([getCategories(), getCollections(), getContacts(), getMyZone()]);
  const collections = allCollections.map(({ slug, name }) => ({ slug, name }));
  const outside = (href: string, name: string) => href && <a href={href} target="_blank" rel="noreferrer">{name}</a>;
  return (
    <>
      <Suspense><Header categories={categories} collections={collections} zone={zone?.name ?? null} /></Suspense>
      <OfflineNotice />
      <main>{children}</main>
      <footer className="footer">
        <div className="wrap footer-telegram">
          <div><h2>Yangi tovarlar Telegram'da</h2><p>Yangi kelgan kiyimlar narxi va razmerlari bilan.</p></div>
          {contacts.telegram
            ? <a className="button" href={contacts.telegram} target="_blank" rel="noreferrer"><Icon name="send" /> Kanalga o'tish</a>
            : <Link className="button" href="/aloqa"><Icon name="send" /> Bizga yozish</Link>}
        </div>
        <div className="wrap footer-grid">
          <div>
            <b className="logo">Allmira</b>
            <p>Ayollar va bolalar kiyimlari do'konlari tarmog'i</p>
            <div className="footer-social">
              {outside(contacts.telegram, "Telegram")}{outside(contacts.instagram, "Instagram")}
              {contacts.phone && <a href={`tel:${contacts.phone}`}>{contacts.phone}</a>}
            </div>
          </div>
          <nav aria-label="Bo'limlar">
            <b>Bo'limlar</b>
            {categories.filter((c) => c.parentId === null).map((c) => <Link key={c.id} href={`/katalog/${c.slug}`}>{c.name}</Link>)}
            <Link href="/toplamlar">To'plamlar</Link>
            <Link href="/chegirmalar">Chegirmalar</Link>
          </nav>
          <nav aria-label="Xaridorga">
            <b>Xaridorga</b>
            <Link href="/kuzatish">Buyurtmam qayerda?</Link>
            <Link href="/yetkazish">Yetkazish va to'lov</Link>
            <Link href="/almashtirish">Almashtirish va qaytarish</Link>
            <Link href="/razmerlar">Razmer jadvali</Link>
            <Link href="/savollar">Ko'p so'raladigan savollar</Link>
          </nav>
          <nav aria-label="Kompaniya">
            <b>Kompaniya</b>
            <Link href="/haqimizda">Biz haqimizda</Link>
            <Link href="/dokonlar">Do'konlar</Link>
            <Link href="/aloqa">Aloqa</Link>
            <Link href="/ish">Ish joylari</Link>
            <Link href="/oferta">Ommaviy oferta</Link>
            <Link href="/maxfiylik">Shaxsiy ma'lumotlar</Link>
          </nav>
        </div>
        {process.env.NAMUNA === "1" && <p className="wrap footer-note">Bu sinov sayti. Tovar, narx, baho va sharhlar namuna, suratlarni sun'iy intellekt yaratgan.</p>}
      </footer>
      <BottomNav categories={categories} collections={collections} />
      <AddedDrawer />
      <Toaster />
    </>
  );
}
