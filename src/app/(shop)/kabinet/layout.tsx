import type { ReactNode } from "react";
import { AccountMenu } from "@/components/shop/account";

export const metadata = { title: "Kabinet", robots: { index: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <div className="wrap section account"><AccountMenu /><div className="stack">{children}</div></div>;
}
