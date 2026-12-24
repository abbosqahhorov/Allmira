import type { ReactNode } from "react";
import { AccountMenu } from "@/components/shop/account";
import { getAccount } from "@/server/customer-session";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kabinet"), robots: { index: false } });

export default async function AccountLayout({ children }: { children: ReactNode }) {
  return <div className="wrap section account"><AccountMenu customer={await getAccount()} /><div className="stack">{children}</div></div>;
}
