import type { ReactNode } from "react";
import { AccountMenu } from "@/components/shop/account";
import { getAccount } from "@/server/customer-session";

export const metadata = { title: "Kabinet", robots: { index: false } };

export default async function AccountLayout({ children }: { children: ReactNode }) {
  return <div className="wrap section account"><AccountMenu customer={await getAccount()} /><div className="stack">{children}</div></div>;
}
