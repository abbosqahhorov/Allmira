import { SavedSizes } from "@/components/shop/account";
import { getPrefs } from "@/server/prefs";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Razmerlarim") });

export default async function MySizesPage() {
  const t = await getT();
  return <><h1>{t("Razmerlarim")}</h1><SavedSizes initial={await getPrefs()} /></>;
}
