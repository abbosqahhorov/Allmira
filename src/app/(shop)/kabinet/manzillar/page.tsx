import { SavedAddresses } from "@/components/shop/account";
import { getZones } from "@/server/content";

export const metadata = { title: "Manzillarim" };

export default async function MyAddressesPage() {
  return <><h1>Manzillarim</h1><SavedAddresses zones={(await getZones()).map(({ id, name }) => ({ id, name }))} /></>;
}
