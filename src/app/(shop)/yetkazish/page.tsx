import { formatSom } from "@/lib/format";
import { getZones } from "@/server/content";

export const metadata = { title: "Yetkazish va to'lov" };

export default async function DeliveryPage() {
  const zones = await getZones();
  return (
    <div className="wrap section order-page">
      <h1>Yetkazish va to'lov</h1>
      <section className="panel">
        <h2>Uyga yetkazish</h2>
        <dl className="facts">
          {zones.map((z) => (
            <div key={z.id}>
              <dt>{z.name}, {z.daysMin === z.daysMax ? z.daysMin : `${z.daysMin}–${z.daysMax}`} kun</dt>
              <dd>{formatSom(z.price)}{z.freeFrom !== null && <><br />{formatSom(z.freeFrom)}dan bepul</>}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="panel"><h2>Do'kondan olib ketish</h2><p>Bepul. Buyurtma tayyor bo'lgach, sahifangizda olib ketish kodi chiqadi. Kiyib ko'rib, keyin to'laysiz.</p></section>
      <section className="panel"><h2>To'lov</h2><p>Pulni tovarni olganda to'laysiz: naqd yoki karta orqali.</p></section>
    </div>
  );
}
