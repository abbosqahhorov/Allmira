"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { logout } from "@/app/boshqaruv/actions";
import { Icon, type IconName } from "../icon";
import { useT } from "./i18n";

export type NavGroup = { title: string; links: { href: string; icon: IconName; name: string; badge?: number }[] };
type Props = { groups: NavGroup[]; bottom: string[]; user: { name: string; role: string }; alerts: number; search: boolean; children: ReactNode };

const BASE = "/boshqaruv";

export function Shell({ groups, bottom, user, alerts, search, children }: Props) {
  const t = useT();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isCurrent = (href: string) => (href === BASE ? path === BASE : path === href || path.startsWith(`${href}/`));
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menuButton.current?.focus(); } };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open]);
  // Uzun menyuda ochiq bo'lim ko'rinib tursin
  useEffect(() => { document.querySelector(".side [aria-current]")?.scrollIntoView({ block: "nearest" }); }, [path]);
  const links = groups.flatMap((g) => g.links);

  return (
    <div className="admin">
      <nav className={`side ${open ? "open" : ""}`} aria-label={t("Boshqaruv")}>
        <div className="side-head">
          <Link className="brand" href={BASE} onClick={() => setOpen(false)}>Allmira</Link>
          <button type="button" className="side-close" aria-label={t("Menyuni yopish")} onClick={() => setOpen(false)}><Icon name="close" /></button>
        </div>
        {groups.map((g) => (
          <div key={g.title} className="side-group">
            <b>{g.title}</b>
            {g.links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined} onClick={() => setOpen(false)}>
                <Icon name={l.icon} /><span>{l.name}</span>{l.badge ? <em>{l.badge}</em> : null}
              </Link>
            ))}
          </div>
        ))}
        <form action={logout}><button><Icon name="left" /><span>{t("Chiqish")}</span></button></form>
      </nav>
      {open && <button type="button" className="side-shade" aria-label={t("Menyuni yopish")} onClick={() => setOpen(false)} />}
      <div className="admin-body">
        <header className="topbar">
          <button ref={menuButton} type="button" className="menu-button" aria-label={t("Menyu")} aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <Link className="brand" href={BASE}>Allmira</Link>
          {search && (
            <form className="topbar-search" role="search" onSubmit={(e) => { e.preventDefault(); router.push(`${BASE}/qidiruv?q=${encodeURIComponent(String(new FormData(e.currentTarget).get("q") ?? ""))}`); }}>
              <Icon name="search" /><input name="q" type="search" placeholder={t("Buyurtma raqami, mijoz yoki tovar")} aria-label={t("Boshqaruvda qidirish")} />
            </form>
          )}
          <Link className="topbar-bell" href={`${BASE}/xabarlar`} aria-label={t("Bildirishnomalar, {n} ta", { n: alerts })}><Icon name="bell" />{alerts > 0 && <em>{alerts}</em>}</Link>
          <Link className="topbar-user" href={`${BASE}/profil`}><i>{user.name.slice(0, 1)}</i><span><b>{user.name}</b>{user.role}</span></Link>
        </header>
        <main>{children}</main>
      </div>
      <nav className="dock" aria-label={t("Tezkor menyu")}>
        {links.filter((l) => bottom.includes(l.href)).map((l) => (
          <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined}><Icon name={l.icon} /><span>{l.href === BASE ? t("Bugun") : l.name}</span>{l.badge ? <em>{l.badge}</em> : null}</Link>
        ))}
        <button type="button" onClick={() => setOpen(true)}><Icon name="menu" /><span>{t("Menyu")}</span></button>
      </nav>
    </div>
  );
}
