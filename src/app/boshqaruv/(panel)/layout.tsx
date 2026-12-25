import type { ReactNode } from "react";
import { Shell, type NavGroup } from "@/components/admin/shell";
import { KeepStaffPush } from "@/components/admin/staff-push";
import type { IconName } from "@/components/icon";
import { STAFF_ROLE, type StaffRole } from "@/lib/format";
import { canOpen } from "@/lib/rights";
import { can, isManager } from "@/server/actor";
import { countByStatus } from "@/server/admin-orders";
import { getAttention } from "@/server/attention";
import { countRequested } from "@/server/exchanges";
import { countInquiries, totalInquiries } from "@/server/inquiries";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

/** Kimga ko'rinishi src/lib/rights.ts dagi PAGE_RIGHT da */
const NAV: [string, [string, IconName, string][]][] = [
  ["Kunlik ish", [
    ["", "home", "Kunlik holat"], ["/buyurtmalar", "bag", "Buyurtmalar"], ["/yetkazish", "truck", "Yetkazish"],
    ["/kassa", "wallet", "Kuryerlardagi pul"], ["/almashtirish", "exchange", "Almashtirish"],
  ]],
  ["Tovar va qoldiq", [
    ["/tovarlar", "tag", "Tovarlar"], ["/kirim", "receive", "Kirimlar"], ["/qoldiq", "box", "Qoldiq"],
    ["/kochirish", "list", "Ko'chirish"], ["/sanoq", "check", "Inventarizatsiya"], ["/kategoriyalar", "grid", "Kategoriyalar"],
  ]],
  ["Mijozlar", [["/mijozlar", "users", "Mijozlar"], ["/murojaatlar", "message", "Murojaatlar"]]],
  ["Savdo", [
    ["/toplamlar", "grid", "To'plamlar"], ["/chegirmalar", "tag", "Chegirmalar"], ["/promo", "tag", "Promo-kodlar"], ["/bonus", "gift", "Bonus va eslatma"],
    ["/reklama", "megaphone", "Reklama"], ["/hisobot", "chart", "Hisobot"], ["/tashriflar", "users", "Saytga tashriflar"],
  ]],
  ["Sayt bezagi", [
    ["/bosh-sahifa", "home", "Bosh sahifa"], ["/korinish", "sliders", "Sayt ko'rinishi"], ["/matnlar", "message", "Sayt matnlari"], ["/tarjimalar", "message", "Tarjimalar"], ["/bannerlar", "image", "Bannerlar"], ["/ona-bola", "users", "Ona-bola to'plamlari"], ["/obrazlar", "heart", "Obrazlar"],
    ["/qidiruv-sozlari", "search", "Qidiruv lug'ati"], ["/topilish", "search", "Google va AI"],
  ]],
  ["Sozlamalar", [
    ["/dokonlar", "store", "Do'konlar"], ["/xodimlar", "user", "Xodimlar"], ["/hududlar", "truck", "Yetkazish hududlari"],
    ["/tarix", "clock", "O'zgarishlar tarixi"], ["/zaxira", "box", "Zaxira nusxa"], ["/sozlamalar", "sliders", "Sozlamalar"], ["/profil", "user", "Profil"],
  ]],
];
/** Telefonda pastda turadigan bo'limlar */
const DOCK: Record<StaffRole, string[]> = {
  owner: ["", "/buyurtmalar", "/tovarlar", "/hisobot"],
  operator: ["", "/buyurtmalar", "/yetkazish", "/murojaatlar"],
  seller: ["", "/buyurtmalar", "/qoldiq", "/almashtirish"],
  courier: ["", "/buyurtmalar", "/profil"],
};

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const actor = await requireStaff();
  const [counts, requested, waiting, attention] = await Promise.all([
    countByStatus(actor), can(actor, "almashtirish") ? countRequested(actor) : 0, can(actor, "murojaatlar") ? countInquiries().then(totalInquiries) : 0, getAttention(actor),
  ]);
  const t = await getT();
  const badges: Record<string, number | undefined> = { "/buyurtmalar": counts.new, "/almashtirish": requested, "/murojaatlar": waiting };
  const groups: NavGroup[] = NAV
    .map(([title, links]) => ({
      title: t.say(title),
      links: links.filter(([href]) => canOpen(actor, href)).map(([href, icon, name]) => ({ href: `/boshqaruv${href}`, icon, name: t.say(name), badge: badges[href] })),
    }))
    .filter((g) => g.links.length);
  return (
    <Shell groups={groups} bottom={DOCK[actor.role].filter((h) => canOpen(actor, h)).map((h) => `/boshqaruv${h}`)} user={{ name: actor.fullName, role: t.say(STAFF_ROLE[actor.role]) }} alerts={attention.length} search={isManager(actor)}>
      <KeepStaffPush />
      {children}
    </Shell>
  );
}
