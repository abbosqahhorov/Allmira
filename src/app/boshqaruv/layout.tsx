import "@/styles/admin.css";
import type { ReactNode } from "react";
import { StaffI18n } from "@/components/admin/i18n";
import { getStaffLang, getT, staffClientWords } from "@/server/staff-i18n";

export async function generateMetadata() {
  const name = (await getT())("Boshqaruv");
  return { title: { default: name, template: `%s | ${name}` }, robots: { index: false, follow: false } };
}

export default async function AdminRoot({ children }: { children: ReactNode }) {
  const lang = await getStaffLang();
  return <StaffI18n lang={lang} words={staffClientWords(lang)}>{children}</StaffI18n>;
}
