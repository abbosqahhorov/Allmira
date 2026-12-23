import { InfoPage } from "@/components/shop/page";
import { ZonePicker } from "@/components/shop/zone-picker";
import { getZones } from "@/server/content";
import { getMyZone, getPrefs } from "@/server/prefs";

export const metadata = { title: "Yetkazish hududi" };

export default async function ZonePage() {
  const [zones, mine, prefs] = await Promise.all([getZones(), getMyZone(), getPrefs()]);
  return <InfoPage title="Yetkazish hududini tanlang" narrow><ZonePicker zones={zones} current={mine?.id ?? null} prefs={prefs} /></InfoPage>;
}
