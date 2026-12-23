import type { ReactNode } from "react";
import { NavLink } from "@/components/admin/nav-link";
import { STAFF_ROLE } from "@/lib/format";
import { isManager } from "@/server/actor";
import { countByStatus } from "@/server/admin-orders";
import { countRequested } from "@/server/exchanges";
import { countInquiries, totalInquiries } from "@/server/inquiries";
import { requireStaff } from "@/server/session";
import { logout } from "../actions";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const actor = await requireStaff();
  const works = actor.role !== "courier";
  const manages = isManager(actor);
  const [counts, requested, waiting] = await Promise.all([
    countByStatus(actor), works ? countRequested(actor) : 0, manages ? countInquiries().then(totalInquiries) : 0,
  ]);
  return (
    <div className="admin">
      <nav className="side" aria-label="Boshqaruv">
        <span className="brand">Allmira</span>
        <NavLink href="/boshqaruv">Bugun</NavLink>
        <NavLink href="/boshqaruv/buyurtmalar">Buyurtmalar{counts.new ? <em>{counts.new}</em> : null}</NavLink>
        {works && <NavLink href="/boshqaruv/almashtirish">Almashtirish{requested ? <em>{requested}</em> : null}</NavLink>}
        {manages && <NavLink href="/boshqaruv/murojaatlar">Murojaatlar{waiting ? <em>{waiting}</em> : null}</NavLink>}
        {works && <NavLink href="/boshqaruv/kochirish">Ko'chirish</NavLink>}
        {works && <NavLink href="/boshqaruv/sanoq">Inventarizatsiya</NavLink>}
        {actor.role === "owner" && <NavLink href="/boshqaruv/tovarlar">Tovarlar</NavLink>}
        {actor.role === "owner" && <NavLink href="/boshqaruv/kirim">Kirim</NavLink>}
        {actor.role === "owner" && <NavLink href="/boshqaruv/sozlamalar">Sozlamalar</NavLink>}
        <NavLink href="/boshqaruv/profil">Profil</NavLink>
        <div className="side-user"><b>{actor.fullName}</b>{STAFF_ROLE[actor.role]}</div>
        <form action={logout}><button>Chiqish</button></form>
      </nav>
      <main>{children}</main>
    </div>
  );
}
