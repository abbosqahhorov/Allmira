import "@fontsource-variable/onest";
import "@/styles/base.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { getLang } from "@/server/i18n";
import { isOpenToSearch, siteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Allmira: ayollar va bolalar kiyimlari", template: "%s | Allmira" },
  description: "Ayollar va bolalar kiyimlari. Uyga yetkazamiz yoki do'kondan olib ketasiz, pulni tovarni olganda to'laysiz.",
  // Sinov sayti Google'ga tushmasin
  robots: isOpenToSearch() ? { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } : { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#5b3fa8" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return <html lang={await getLang()}><body>{children}</body></html>;
}
