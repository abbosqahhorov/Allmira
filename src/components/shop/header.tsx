"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { CategoryNode } from "@/server/catalog";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { Search } from "./search";
import { useCart, useFavorites } from "./store";

const Count = ({ n }: { n: number }) => (n ? <em className="count" style={{ fontStyle: "normal" }}>{n}</em> : null);
const useCartCount = () => useCart().reduce((sum, i) => sum + i.qty, 0);
type Collection = { slug: string; name: string };
type MenuProps = { categories: CategoryNode[]; collections: Collection[] };

export function Header({ categories, collections, zone, logo }: MenuProps & { zone: string | null; logo: ReactNode }) {
  const path = usePathname();
  const nav = [
    ...categories.filter((c) => c.parentId === null).map((c) => [`/katalog/${c.slug}`, c.name] as const),
    ...collections.slice(0, 3).map((c) => [`/toplam/${c.slug}`, c.name] as const),
    ["/chegirmalar", "Chegirmalar"] as const,
  ];
  return (
    <header className="header">
      <div className="wrap header-top">
        {zone && <Link href="/shahar"><Icon name="store" />{zone}</Link>}
        <Link href="/dokonlar">Do'konlar</Link>
        <Link href="/yetkazish">Yetkazish va to'lov</Link>
        <Link href="/almashtirish">Almashtirish</Link>
        <Link href="/kuzatish">Buyurtmam qayerda?</Link>
      </div>
      <div className="wrap header-main">
        <Link className="logo" href="/">{logo}</Link>
        <CatalogMenu categories={categories} collections={collections} className="button catalog-button" icon="menu" />
        <Search />
        <div className="header-icons">
          <Link href="/kabinet"><Icon name="user" />Kabinet</Link>
          <Link href="/sevimlilar"><Icon name="heart" />Sevimli<Count n={useFavorites().length} /></Link>
          <Link href="/savat"><Icon name="bag" />Savat<Count n={useCartCount()} /></Link>
        </div>
      </div>
      <nav className="wrap header-nav" aria-label="Bo'limlar">
        {nav.map(([href, name]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={href === "/chegirmalar" ? "sale" : undefined}>{name}</Link>
        ))}
      </nav>
    </header>
  );
}

function CatalogMenu({ categories, collections, className, icon }: MenuProps & { className?: string; icon: "menu" | "grid" }) {
  const roots = categories.filter((c) => c.parentId === null);
  const [open, setOpen] = useState(false);
  const [rootId, setRootId] = useState(roots[0]?.id);
  const close = () => setOpen(false);
  const root = roots.find((r) => r.id === rootId) ?? roots[0];
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name={icon} /><span>Katalog</span></button>
      {open && root && (
        <Dialog title="Katalog" className="catalog-menu" onClose={close}>
          <div className="menu-roots">
            {roots.map((r) => (
              <button key={r.id} type="button" aria-pressed={r === root} onClick={() => setRootId(r.id)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setRootId(r.id); }}>
                {r.image && <Image src={r.image} alt="" width={76} height={88} />}<span>{r.name}</span><Icon name="right" />
              </button>
            ))}
            <Link href="/chegirmalar" className="sale" onClick={close}>Chegirmalar</Link>
          </div>
          <div className="menu-lists">
            <div>
              <b>{root.name}</b>
              <Link href={`/katalog/${root.slug}`} onClick={close}>Hammasi</Link>
              {categories.filter((c) => c.parentId === root.id).map((c) => <Link key={c.id} href={`/katalog/${c.slug}`} onClick={close}>{c.name}</Link>)}
            </div>
            {collections.length > 0 && (
              <div>
                <b>To'plamlar</b>
                {collections.map((c) => <Link key={c.slug} href={`/toplam/${c.slug}`} onClick={close}>{c.name}</Link>)}
                <Link href="/toplamlar" onClick={close}>Hamma to'plamlar</Link>
              </div>
            )}
          </div>
          {root.image && (
            <Link className="menu-photo" href={`/katalog/${root.slug}`} onClick={close}>
              <Image src={root.image} alt="" width={339} height={600} /><span>{root.name}: hammasi <Icon name="right" /></span>
            </Link>
          )}
        </Dialog>
      )}
    </>
  );
}

export function BottomNav({ categories, collections }: MenuProps) {
  const path = usePathname();
  const favorites = useFavorites().length;
  const cart = useCartCount();
  const current = (href: string) => (path === href || (href === "/kabinet" && path.startsWith("/kabinet/")) ? "page" as const : undefined);
  return (
    <nav className="bottom-nav" aria-label="Pastki menyu">
      <Link href="/" aria-current={current("/")}><Icon name="home" />Asosiy</Link>
      <CatalogMenu categories={categories} collections={collections} icon="grid" />
      <Link href="/sevimlilar" aria-current={current("/sevimlilar")}><Icon name="heart" />Sevimli<Count n={favorites} /></Link>
      <Link href="/savat" aria-current={current("/savat")}><Icon name="bag" />Savat<Count n={cart} /></Link>
      <Link href="/kabinet" aria-current={current("/kabinet")}><Icon name="user" />Kabinet</Link>
    </nav>
  );
}
