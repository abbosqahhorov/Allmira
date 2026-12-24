import type { ReactNode } from "react";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtmam qayerda?"), robots: { index: false } });

export default ({ children }: { children: ReactNode }) => children;
