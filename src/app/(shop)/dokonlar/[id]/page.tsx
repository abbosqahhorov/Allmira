import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardRail } from "@/components/shop/card";
import { JsonLd } from "@/components/shop/json-ld";
import { spreadColors } from "@/lib/filters";
import { breadcrumbs, hasAddress, storeNode } from "@/lib/seo";
import { getAllCards, getStores } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { getSiteLook } from "@/server/site";

type Props = { params: Promise<{ id: string }> };

const find = async (params: Props["params"]) => {
  const { id } = await params;
  return (await getStores()).find((s) => String(s.id) === id) ?? notFound();
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await find(params);
  return pageMeta({ path: `/dokonlar/${s.id}`, title: s.name, description: [hasAddress(s) && `Manzil: ${s.address}`, s.landmark && `mo'ljal: ${s.landmark}`, s.hours && `ish vaqti: ${s.hours}`, s.phone && `telefon: ${s.phone}`].filter(Boolean).join(", ") || s.name });
}

export default async function StorePage({ params }: Props) {
  const store = await find(params);
  const cards = spreadColors((await getAllCards()).filter((c) => c.variants.some((v) => (v.stores[store.id] ?? 0) > 0)));
  const facts = [["Manzil", store.address], ["Mo'ljal", store.landmark], ["Ish vaqti", store.hours], ["Telefon", store.phone]].filter(([, v]) => v);
  const node = storeNode(store, (await getSiteLook()).logoText);
  return (
    <>
      <JsonLd data={[breadcrumbs([["Do'konlar", "/dokonlar"], [store.name, `/dokonlar/${store.id}`]]), ...(node ? [node] : [])]} />
      <div className="wrap section info">
        <nav className="crumbs" aria-label="Yo'l"><Link href="/dokonlar">Do'konlar</Link> / {store.name}</nav>
        <h1 className="listing-title">{store.name}</h1>
        <section className="panel store-facts">
          <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="button-row">
            {store.mapUrl && <a className="button" href={store.mapUrl} target="_blank" rel="noreferrer">Yo'l ko'rsatish</a>}
            {store.phone && <a className="button soft" href={`tel:${store.phone}`}>Qo'ng'iroq</a>}
            <Link className="button soft" href="/dokonlar">Boshqa do'konlar</Link>
          </div>
        </section>
      </div>
      {cards.length > 0 && (
        <section className="wrap section">
          <div className="section-head"><div><h2>Shu do'konda bor</h2></div></div>
          <CardRail cards={cards.slice(0, 12)} label={`${store.name}da bor tovarlar`} />
        </section>
      )}
    </>
  );
}
