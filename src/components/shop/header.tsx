"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { CategoryNode } from "@/server/catalog";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { useCart, useFavorites } from "./store";

const Count = ({ n }: { n: number }) => (n ? <em className="count" style={{ fontStyle: "normal" }}>{n}</em> : null);
const useCartCount = () => useCart().reduce((sum, i) => sum + i.qty, 0);

export function Header({ categories }: { categories: CategoryNode[] }) {
  const path = usePathname();
  const query = useSearchParams().get("q") ?? "";
  const roots = categories.filter((c) => c.parentId === null);
  const nav = [...roots.map((c) => [`/katalog/${c.slug}`, c.name] as const), ["/chegirmalar", "Chegirmalar"] as const];
  return (
    <header className="header">
      <div className="wrap header-top">
        <Link href="/dokonlar">Do'konlar</Link>
        <Link href="/yetkazish">Yetkazish va to'lov</Link>
        <Link href="/kuzatish">Buyurtmam qayerda?</Link>
      </div>
      <div className="wrap header-main">
        <Link className="logo" href="/">Allmira</Link>
        <CatalogMenu categories={categories} className="button catalog-button" icon="menu" />
        <form className="search" role="search" action="/qidiruv">
          <Icon name="search" />
          <input key={query} name="q" type="search" defaultValue={query} required maxLength={80} placeholder="Palto, qizil ko'ylak, kurtka" aria-label="Tovar qidirish" />
          <button>Topish</button>
        </form>
        <div className="header-icons">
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

function CatalogMenu({ categories, className, icon }: { categories: CategoryNode[]; className?: string; icon: "menu" | "grid" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name={icon} /><span>Katalog</span></button>
      {open && (
        <Dialog title="Katalog" className="catalog-menu" onClose={close}>
          {categories.filter((c) => c.parentId === null).map((root) => (
            <section key={root.id}>
              <h3>
                <Link href={`/katalog/${root.slug}`} onClick={close}>
                  {root.image && <Image src={root.image} alt="" width={96} height={112} />}
                  {root.name}
                </Link>
              </h3>
              <ul>
                {categories.filter((c) => c.parentId === root.id).map((c) => (
                  <li key={c.id}><Link href={`/katalog/${c.slug}`} onClick={close}>{c.name}</Link></li>
                ))}
              </ul>
            </section>
          ))}
        </Dialog>
      )}
    </>
  );
}

export function BottomNav({ categories }: { categories: CategoryNode[] }) {
  const path = usePathname();
  const favorites = useFavorites().length;
  const cart = useCartCount();
  const current = (href: string) => (path === href ? "page" as const : undefined);
  return (
    <nav className="bottom-nav" aria-label="Pastki menyu">
      <Link href="/" aria-current={current("/")}><Icon name="home" />Asosiy</Link>
      <CatalogMenu categories={categories} icon="grid" />
      <Link href="/sevimlilar" aria-current={current("/sevimlilar")}><Icon name="heart" />Sevimli<Count n={favorites} /></Link>
      <Link href="/savat" aria-current={current("/savat")}><Icon name="bag" />Savat<Count n={cart} /></Link>
    </nav>
  );
}
