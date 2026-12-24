import Link from "next/link";
import { InfoPage } from "@/components/shop/page";
import { formatDays, formatSom } from "@/lib/format";
import { getZones } from "@/server/content";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const [zones, { parts }] = await Promise.all([getZones(), getShownText("yetkazish")]);
  return pageMeta({ path: "/yetkazish", title: "Yetkazish va to'lov", description: `${zones.slice(0, 2).map((z) => `${z.name}: ${formatSom(z.price)}, ${formatDays(z)}.`).join(" ")} ${parts[1]!.text}` });
}

export default async function DeliveryPage() {
  const [zones, { parts }] = await Promise.all([getZones(), getShownText("yetkazish")]);
  const hasFree = zones.some((z) => z.freeFrom !== null);
  return (
    <InfoPage title="Yetkazish va to'lov">
      <section className="panel">
        <h2>Hududlar va narxlar</h2>
        <table className="size-table zones">
          <thead><tr><th>Hudud</th><th>Muddati</th>{hasFree && <th>Bepul</th>}<th>Narxi</th></tr></thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.id}><th>{z.name}</th><td>{formatDays(z)}</td>{hasFree && <td>{z.freeFrom === null ? "" : `${formatSom(z.freeFrom)}dan`}</td>}<td>{formatSom(z.price)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="two">
        {parts.map((p) => <section key={p.title} className="panel"><h2>{p.title}</h2><p className="text">{p.text}</p></section>)}
      </div>
      <Link className="button soft" href="/shahar">Hududimni tanlash</Link>
    </InfoPage>
  );
}
