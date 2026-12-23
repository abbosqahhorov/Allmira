import { formatDays, formatSom } from "@/lib/format";
import { getReturnDays } from "@/server/content";
import { getMyZone } from "@/server/prefs";
import { Icon } from "../icon";

export async function Perks() {
  const [zone, returnDays] = await Promise.all([getMyZone(), getReturnDays()]);
  return (
    <ul className="perks">
      <li><Icon name="truck" /><div><b>Uyga yetkazish</b><span>{zone ? `${formatDays(zone)}da, ${formatSom(zone.price)}` : "Operator bilan kelishiladi"}</span></div></li>
      <li><Icon name="store" /><div><b>Do'kondan olish</b><span>Bepul, kiyib ko'rib olasiz</span></div></li>
      <li><Icon name="exchange" /><div><b>Razmer almashtirish</b><span>{returnDays} kun ichida</span></div></li>
      <li><Icon name="wallet" /><div><b>Olganda to'lash</b><span>Naqd yoki karta</span></div></li>
    </ul>
  );
}
