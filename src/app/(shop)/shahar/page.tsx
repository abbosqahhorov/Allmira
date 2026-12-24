import { InfoPage } from "@/components/shop/page";
import { ZonePicker } from "@/components/shop/zone-picker";
import { getZones } from "@/server/content";
import { getMyZone, getPrefs } from "@/server/prefs";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yetkazish hududi") });

export default async function ZonePage() {
  const t = await getT();
  const [zones, mine, prefs] = await Promise.all([getZones(), getMyZone(), getPrefs()]);
  return <InfoPage title={t("Yetkazish hududini tanlang")} narrow><ZonePicker zones={zones} current={mine?.id ?? null} prefs={prefs} /></InfoPage>;
}
