import Link from "next/link";
import { InfoPage } from "@/components/shop/page";
import { formatDays, formatSom } from "@/lib/format";
import { getZones } from "@/server/content";

export const metadata = { title: "Yetkazish va to'lov" };

export default async function DeliveryPage() {
  const zones = await getZones();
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
        <section className="panel"><h2>Do'kondan olish</h2><p>Bepul. Buyurtma tayyor bo'lgach, sahifangizda olib ketish kodi chiqadi. Do'konda kiyib ko'rib, keyin to'laysiz.</p></section>
        <section className="panel"><h2>To'lov</h2><p>Pulni tovarni olganda to'laysiz: naqd yoki karta bilan. Narx buyurtma bergan paytdagidek qoladi.</p></section>
      </div>
      <Link className="button soft" href="/shahar">Hududimni tanlash</Link>
    </InfoPage>
  );
}
