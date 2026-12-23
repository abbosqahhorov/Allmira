import { getMyZone } from "@/server/prefs";
import { getShownText } from "@/server/site";
import { Icon } from "../icon";

const ICONS = ["truck", "store", "exchange", "wallet"] as const;

export async function Perks() {
  const { parts } = await getShownText("afzallik", await getMyZone());
  return <ul className="perks">{parts.map((p, i) => <li key={i}><Icon name={ICONS[i]!} /><div><b>{p.title}</b><span>{p.text}</span></div></li>)}</ul>;
}
