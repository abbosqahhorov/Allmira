import "@/styles/admin.css";
import type { ReactNode } from "react";
import { StaffI18n } from "@/components/admin/i18n";
import { AppHelper } from "@/components/install";
import { iconPath, manifestPath } from "@/lib/app";
import { getStaffLang, getT, staffClientWords } from "@/server/staff-i18n";

export async function generateMetadata() {
  const t = await getT(), name = t("Boshqaruv");
  return {
    manifest: manifestPath("xodim", t.lang), icons: { apple: iconPath("xodim", "telefon") }, appleWebApp: { capable: true, title: name, statusBarStyle: "default" as const },
    title: { default: name, template: `%s | ${name}` }, robots: { index: false, follow: false } };
}

export default async function AdminRoot({ children }: { children: ReactNode }) {
  const lang = await getStaffLang();
  return <StaffI18n lang={lang} words={staffClientWords(lang)}><AppHelper />{children}</StaffI18n>;
}
