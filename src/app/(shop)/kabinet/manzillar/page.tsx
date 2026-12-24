import { SavedAddresses } from "@/components/shop/account";
import { getZones } from "@/server/content";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Manzillarim") });

export default async function MyAddressesPage() {
  const t = await getT();
  return <><h1>{t("Manzillarim")}</h1><SavedAddresses zones={(await getZones()).map(({ id, name }) => ({ id, name }))} /></>;
}
