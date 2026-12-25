"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { suggest } from "@/app/(shop)/actions";
import { Icon } from "../icon";
import { Link, useRouter, useT } from "./i18n";

const COMMON = ["Palto", "Qizil ko'ylak", "Kurtka", "Jinsi", "Sumka"] as const;
type Suggestions = Awaited<ReturnType<typeof suggest>>;

export function Search() {
  const t = useT();
  const router = useRouter();
  const current = useSearchParams().get("q") ?? "";
  const [query, setQuery] = useState(current);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Suggestions | null>(null);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => setQuery(current), [current]);
  useEffect(() => {
    if (!open) return;
    let latest = true;
    const timer = setTimeout(() => {
      // Takliflar chiqmasa ham, Topish tugmasi ishlayveradi
      suggest(query).then((r) => { if (latest) setFound(r); }, () => {});
    }, query ? 220 : 0);
    return () => { latest = false; clearTimeout(timer); };
  }, [open, query]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", outside);
    return () => removeEventListener("pointerdown", outside);
  }, [open]);

  const go = (words: string) => {
    if (!words.trim()) return;
    setOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/qidiruv?q=${encodeURIComponent(words.trim())}`);
  };
  const close = () => setOpen(false);
  return (
    <form
      ref={box} className="search" role="search" action="/qidiruv"
      onSubmit={(e) => { e.preventDefault(); go(query); }}
      onKeyDown={(e) => { if (e.key === "Escape") close(); }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}
    >
      <Icon name="search" />
      <input
        name="q" type="search" value={query} maxLength={80} autoComplete="off" placeholder={t("Palto, qizil ko'ylak, kurtka")} aria-label={t("Tovar qidirish")}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
      />
      <Link className="photo-link" href="/surat" onClick={close} aria-label={t("Surat bo'yicha qidirish")} title={t("Surat bo'yicha qidirish")}><Icon name="image" /></Link>
      <button>{t("Topish")}</button>
      {open && found && (
        <div className="suggestions">
          {!query.trim() && (
            <>
              <b>{t("Tez qidirish")}</b>
              <div className="pills">{(found.tips.length >= 4 ? found.tips : COMMON.map((w) => t(w))).map((w) => <button key={w} type="button" onClick={() => go(w)}>{w}</button>)}</div>
              <Link className="link" href="/skaner" onClick={close}><Icon name="scan" /> {t("Do'kondagi yorliqni skanerlash")}</Link>
            </>
          )}
          {query.trim() && found.tips.length > 0 && <div className="search-tips">{found.tips.map((w) => <button key={w} type="button" onClick={() => go(w)}><Icon name="search" />{w}</button>)}</div>}
          {query.trim() && found.fixed && found.cards.length > 0 && <p className="muted">{t("“{fixed}” bo'yicha ko'rsatdik.", { fixed: found.fixed })}</p>}
          {found.categories.length > 0 && (
            <div className="pills">{found.categories.map((c) => <Link key={c.slug} href={`/katalog/${c.slug}`} onClick={close}>{t("{name} bo'limi", { name: c.name })}</Link>)}</div>
          )}
          {found.cards.length ? (
            <>
              <b>{query.trim() ? t("Tovarlar") : t("Ko'p tanlanadi")}</b>
              <div className="suggested">
                {found.cards.map((c) => (
                  <Link key={c.key} href={c.href} onClick={close}>
                    {c.photos[0] && <Image src={c.photos[0]} alt="" width={112} height={140} />}
                    <span>{c.name}<i>{c.color?.name}</i><b className={c.onSale ? "sale" : undefined}>{t.som(c.price)}</b></span>
                  </Link>
                ))}
              </div>
              {found.total > 0 && <button type="submit" className="link">{t("Hamma natijalar: {n} ta", { n: found.total })} <Icon name="right" /></button>}
            </>
          ) : <p className="muted">{t("Hech narsa topilmadi. Boshqa so'z bilan yozib ko'ring.")}</p>}
        </div>
      )}
    </form>
  );
}
