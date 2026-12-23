import type { ReactNode } from "react";
import { NavLink } from "@/components/admin/nav-link";
import { STAFF_ROLE } from "@/lib/format";
import { countByStatus } from "@/server/admin-orders";
import { requireStaff } from "@/server/session";
import { logout } from "../actions";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const actor = await requireStaff();
  const counts = await countByStatus(actor);
  return (
    <div className="admin">
      <nav className="side" aria-label="Boshqaruv">
        <span className="brand">Allmira</span>
        <NavLink href="/boshqaruv">Bugun</NavLink>
        <NavLink href="/boshqaruv/buyurtmalar">Buyurtmalar{counts.new ? <em>{counts.new}</em> : null}</NavLink>
        {actor.role === "owner" && <NavLink href="/boshqaruv/tovarlar">Tovarlar</NavLink>}
        {actor.role === "owner" && <NavLink href="/boshqaruv/kirim">Kirim</NavLink>}
        <NavLink href="/boshqaruv/profil">Profil</NavLink>
        <div className="side-user"><b>{actor.fullName}</b>{STAFF_ROLE[actor.role]}</div>
        <form action={logout}><button>Chiqish</button></form>
      </nav>
      <main>{children}</main>
    </div>
  );
}
