import "@fontsource-variable/onest";
import "@/styles/base.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3000"),
  title: { default: "Allmira: ayollar va bolalar kiyimlari", template: "%s | Allmira" },
  description: "Ayollar va bolalar kiyimlari. Uyga yetkazamiz yoki do'kondan olib ketasiz, pulni tovarni olganda to'laysiz.",
  // Sinov sayti Google'ga tushmasin
  ...(process.env.NAMUNA === "1" && { robots: { index: false, follow: false } }),
};
export const viewport: Viewport = { themeColor: "#5b3fa8" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="uz"><body>{children}</body></html>;
}
