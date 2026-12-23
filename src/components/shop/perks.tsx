import { formatSom } from "@/lib/format";
import { getZones } from "@/server/content";
import { Icon } from "../icon";

export async function Perks() {
  const zones = await getZones();
  const cheapest = Math.min(...zones.map((z) => z.price));
  return (
    <ul className="perks">
      <li><Icon name="truck" /><div><b>Uyga yetkazish</b><span>{zones.length ? `${formatSom(cheapest)}dan` : "Operator bilan kelishiladi"}</span></div></li>
      <li><Icon name="store" /><div><b>Do'kondan olish</b><span>Bepul, kiyib ko'rib olasiz</span></div></li>
      <li><Icon name="exchange" /><div><b>Razmer almashtirish</b><span>To'g'ri kelmasa, almashtirasiz</span></div></li>
      <li><Icon name="wallet" /><div><b>Olganda to'lash</b><span>Naqd yoki karta</span></div></li>
    </ul>
  );
}
