import "@/styles/admin.css";
import type { ReactNode } from "react";

export const metadata = { title: { default: "Boshqaruv", template: "%s | Boshqaruv" }, robots: { index: false, follow: false } };

export default function AdminRoot({ children }: { children: ReactNode }) {
  return children;
}
