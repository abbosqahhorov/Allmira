import type { ReactNode } from "react";
import { Shell, type NavGroup } from "@/components/admin/shell";
import { KeepStaffPush } from "@/components/admin/staff-push";
import type { IconName } from "@/components/icon";
import { STAFF_ROLE, type StaffRole } from "@/lib/format";
import { isManager } from "@/server/actor";
import { countByStatus } from "@/server/admin-orders";
import { getAttention } from "@/server/attention";
import { countRequested } from "@/server/exchanges";
import { countInquiries, totalInquiries } from "@/server/inquiries";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

const ALL: StaffRole[] = ["owner", "operator", "seller", "courier"];
const WORKS: StaffRole[] = ["owner", "operator", "seller"];
const MANAGERS: StaffRole[] = ["owner", "operator"];
const OWNER: StaffRole[] = ["owner"];

const NAV: [string, [string, IconName, string, StaffRole[]][]][] = [
  ["Kunlik ish", [
    ["", "home", "Kunlik holat", ALL], ["/buyurtmalar", "bag", "Buyurtmalar", ALL], ["/yetkazish", "truck", "Yetkazish", MANAGERS],
    ["/kassa", "wallet", "Kuryerlardagi pul", WORKS], ["/almashtirish", "exchange", "Almashtirish", WORKS],
  ]],
  ["Tovar va qoldiq", [
    ["/tovarlar", "tag", "Tovarlar", OWNER], ["/kirim", "receive", "Kirimlar", OWNER], ["/qoldiq", "box", "Qoldiq", WORKS],
    ["/kochirish", "list", "Ko'chirish", WORKS], ["/sanoq", "check", "Inventarizatsiya", WORKS], ["/kategoriyalar", "grid", "Kategoriyalar", OWNER],
  ]],
  ["Mijozlar", [["/mijozlar", "users", "Mijozlar", MANAGERS], ["/murojaatlar", "message", "Murojaatlar", MANAGERS]]],
  ["Savdo", [
    ["/toplamlar", "grid", "To'plamlar", OWNER], ["/chegirmalar", "tag", "Chegirmalar", OWNER],
    ["/reklama", "megaphone", "Reklama", OWNER], ["/hisobot", "chart", "Hisobot", OWNER], ["/tashriflar", "users", "Saytga tashriflar", OWNER],
  ]],
  ["Sayt bezagi", [
    ["/korinish", "sliders", "Sayt ko'rinishi", OWNER], ["/matnlar", "message", "Sayt matnlari", OWNER], ["/tarjimalar", "message", "Tarjimalar", OWNER], ["/bannerlar", "image", "Bannerlar", OWNER], ["/obrazlar", "heart", "Obrazlar", OWNER],
    ["/topilish", "search", "Google va AI", OWNER],
  ]],
  ["Sozlamalar", [
    ["/dokonlar", "store", "Do'konlar", OWNER], ["/xodimlar", "user", "Xodimlar", OWNER], ["/hududlar", "truck", "Yetkazish hududlari", OWNER],
    ["/tarix", "clock", "O'zgarishlar tarixi", OWNER], ["/zaxira", "box", "Zaxira nusxa", OWNER], ["/sozlamalar", "sliders", "Sozlamalar", OWNER], ["/profil", "user", "Profil", ALL],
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
  const works = actor.role !== "courier";
  const [counts, requested, waiting, attention] = await Promise.all([
    countByStatus(actor), works ? countRequested(actor) : 0, isManager(actor) ? countInquiries().then(totalInquiries) : 0, getAttention(actor),
  ]);
  const t = await getT();
  const badges: Record<string, number | undefined> = { "/buyurtmalar": counts.new, "/almashtirish": requested, "/murojaatlar": waiting };
  const groups: NavGroup[] = NAV
    .map(([title, links]) => ({
      title: t.say(title),
      links: links.filter(([, , , roles]) => roles.includes(actor.role)).map(([href, icon, name]) => ({ href: `/boshqaruv${href}`, icon, name: t.say(name), badge: badges[href] })),
    }))
    .filter((g) => g.links.length);
  return (
    <Shell groups={groups} bottom={DOCK[actor.role].map((h) => `/boshqaruv${h}`)} user={{ name: actor.fullName, role: t.say(STAFF_ROLE[actor.role]) }} alerts={attention.length} search={isManager(actor)}>
      <KeepStaffPush />
      {children}
    </Shell>
  );
}
