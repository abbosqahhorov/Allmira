"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LANG_INFO, LANGS, localPath, type Lang } from "@/lib/i18n/core";
import type { CategoryNode } from "@/server/catalog";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { Search } from "./search";
import { useCart, useFavorites } from "./store";
import { Link, usePath, useT } from "./i18n";

const Count = ({ n }: { n: number }) => (n ? <em className="count" style={{ fontStyle: "normal" }}>{n}</em> : null);
const useCartCount = () => useCart().reduce((sum, i) => sum + i.qty, 0);
type Collection = { slug: string; name: string };
type MenuProps = { categories: CategoryNode[]; collections: Collection[] };

export function Header({ categories, collections, zone, logo }: MenuProps & { zone: string | null; logo: ReactNode }) {
  const t = useT();
  const path = usePath();
  const nav = [
    ...categories.filter((c) => c.parentId === null).map((c) => [`/katalog/${c.slug}`, c.name] as const),
    ...collections.slice(0, 3).map((c) => [`/toplam/${c.slug}`, c.name] as const),
    ["/sovgalar", t("Sovg'alar")] as const, ["/chegirmalar", t("Chegirmalar")] as const,
  ];
  return (
    <header className="header">
      <div className="wrap header-top">
        {zone && <Link href="/shahar"><Icon name="store" />{zone}</Link>}
        <Link href="/dokonlar">{t("Do'konlar")}</Link>
        <Link href="/yetkazish">{t("Yetkazish va to'lov")}</Link>
        <Link href="/almashtirish">{t("Almashtirish")}</Link>
        <Link href="/kuzatish">{t("Buyurtmam qayerda?")}</Link>
        <Languages />
      </div>
      <div className="wrap header-main">
        <Link className="logo" href="/">{logo}</Link>
        <CatalogMenu categories={categories} collections={collections} className="button catalog-button" icon="menu" />
        <Search />
        <LanguageSelect />
        <div className="header-icons">
          <Link href="/kabinet"><Icon name="user" />{t("Kabinet")}</Link>
          <Link href="/sevimlilar"><Icon name="heart" />{t("Sevimli")}<Count n={useFavorites().length} /></Link>
          <Link href="/savat"><Icon name="bag" />{t("Savat")}<Count n={useCartCount()} /></Link>
        </div>
      </div>
      <nav className="wrap header-nav" aria-label={t("Bo'limlar")}>
        {nav.map(([href, name]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={href === "/chegirmalar" ? "sale" : undefined}>{name}</Link>
        ))}
      </nav>
    </header>
  );
}

/** Telefonda tepada turadi: joy kam, shuning uchun ro'yxat */
function LanguageSelect() {
  const { lang } = useT();
  const path = usePath(), query = useSearchParams().toString();
  return (
    <select className="language-select" aria-label="Til, язык, language" value={lang} onChange={(e) => location.assign(localPath(e.target.value as Lang, path) + (query && `?${query}`))}>
      {LANGS.map((l) => <option key={l} value={l}>{LANG_INFO[l].short}</option>)}
    </select>
  );
}

/** Oddiy havola: til almashganda sahifa to'liq yangilanadi. Filtr va qidiruv so'zi saqlanadi */
export function Languages({ full }: { full?: boolean }) {
  const { lang } = useT();
  const path = usePath(), query = useSearchParams().toString();
  return (
    <nav className={full ? "languages full" : "languages"} aria-label="Til, язык, language">
      {LANGS.map((l) => (
        <a key={l} href={localPath(l, path) + (query && `?${query}`)} hrefLang={l} lang={l} aria-label={LANG_INFO[l].name} aria-current={l === lang ? "true" : undefined}>
          {full ? LANG_INFO[l].name : LANG_INFO[l].short}
        </a>
      ))}
    </nav>
  );
}

function CatalogMenu({ categories, collections, className, icon }: MenuProps & { className?: string; icon: "menu" | "grid" }) {
  const t = useT();
  const roots = categories.filter((c) => c.parentId === null);
  const [open, setOpen] = useState(false);
  const [rootId, setRootId] = useState(roots[0]?.id);
  const close = () => setOpen(false);
  const root = roots.find((r) => r.id === rootId) ?? roots[0];
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name={icon} /><span>{t("Katalog")}</span></button>
      {open && root && (
        <Dialog title={t("Katalog")} className="catalog-menu" onClose={close}>
          <div className="menu-roots">
            {roots.map((r) => (
              <button key={r.id} type="button" aria-pressed={r === root} onClick={() => setRootId(r.id)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setRootId(r.id); }}>
                {r.image && <Image src={r.image} alt="" width={76} height={88} />}<span>{r.name}</span><Icon name="right" />
              </button>
            ))}
            <Link href="/chegirmalar" className="sale" onClick={close}>{t("Chegirmalar")}</Link>
          </div>
          <div className="menu-lists">
            <div>
              <b>{root.name}</b>
              <Link href={`/katalog/${root.slug}`} onClick={close}>{t("Hammasi")}</Link>
              {categories.filter((c) => c.parentId === root.id).map((c) => <Link key={c.id} href={`/katalog/${c.slug}`} onClick={close}>{c.name}</Link>)}
            </div>
            {collections.length > 0 && (
              <div>
                <b>{t("To'plamlar")}</b>
                {collections.map((c) => <Link key={c.slug} href={`/toplam/${c.slug}`} onClick={close}>{c.name}</Link>)}
                <Link href="/ona-bola" onClick={close}>{t("Ona-bola to'plamlari")}</Link>
                <Link href="/sovgalar" onClick={close}>{t("Sovg'alar")}</Link>
                <Link href="/toplamlar" onClick={close}>{t("Hamma to'plamlar")}</Link>
              </div>
            )}
          </div>
          {root.image && (
            <Link className="menu-photo" href={`/katalog/${root.slug}`} onClick={close}>
              <Image src={root.image} alt="" width={339} height={600} /><span>{t("{name}: hammasi", { name: root.name })} <Icon name="right" /></span>
            </Link>
          )}
        </Dialog>
      )}
    </>
  );
}

export function BottomNav({ categories, collections }: MenuProps) {
  const t = useT();
  const path = usePath();
  const favorites = useFavorites().length;
  const cart = useCartCount();
  const current = (href: string) => (path === href || (href === "/kabinet" && path.startsWith("/kabinet/")) ? "page" as const : undefined);
  return (
    <nav className="bottom-nav" aria-label={t("Pastki menyu")}>
      <Link href="/" aria-current={current("/")}><Icon name="home" />{t("Asosiy")}</Link>
      <CatalogMenu categories={categories} collections={collections} icon="grid" />
      <Link href="/sevimlilar" aria-current={current("/sevimlilar")}><Icon name="heart" />{t("Sevimli")}<Count n={favorites} /></Link>
      <Link href="/savat" aria-current={current("/savat")}><Icon name="bag" />{t("Savat")}<Count n={cart} /></Link>
      <Link href="/kabinet" aria-current={current("/kabinet")}><Icon name="user" />{t("Kabinet")}</Link>
    </nav>
  );
}
