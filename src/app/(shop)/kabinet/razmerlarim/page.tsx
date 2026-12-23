import { SavedSizes } from "@/components/shop/account";
import { getPrefs } from "@/server/prefs";

export const metadata = { title: "Razmerlarim" };

export default async function MySizesPage() {
  return <><h1>Razmerlarim</h1><SavedSizes initial={await getPrefs()} /></>;
}
