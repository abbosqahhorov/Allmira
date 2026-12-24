import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { CardRail } from "@/components/shop/card";
import { JsonLd } from "@/components/shop/json-ld";
import { spreadColors } from "@/lib/filters";
import { breadcrumbs, hasAddress, storeNode } from "@/lib/seo";
import { getAllCards, getStores } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { getSiteLook } from "@/server/site";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

type Props = { params: Promise<{ id: string }> };

const find = async (params: Props["params"]) => {
  const { id } = await params;
  return (await getStores()).find((s) => String(s.id) === id) ?? notFound();
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const s = await find(params);
  return pageMeta({ path: `/dokonlar/${s.id}`, title: s.name, description: [hasAddress(s) && t("Manzil: {address}", { address: s.address }), s.landmark && t("mo'ljal: {landmark}", { landmark: s.landmark }), s.hours && t("ish vaqti: {hours}", { hours: s.hours }), s.phone && t("telefon: {phone}", { phone: s.phone })].filter(Boolean).join(", ") || s.name });
}

export default async function StorePage({ params }: Props) {
  const t = await getT();
  const store = await find(params);
  const cards = spreadColors((await getAllCards()).filter((c) => c.variants.some((v) => (v.stores[store.id] ?? 0) > 0)));
  const facts = [[t("Manzil"), store.address], [t("Mo'ljal"), store.landmark], [t("Ish vaqti"), store.hours], [t("Telefon"), store.phone]].filter(([, v]) => v);
  const node = storeNode(store, (await getSiteLook()).logoText);
  return (
    <>
      <JsonLd data={[breadcrumbs([[t("Do'konlar"), "/dokonlar"], [store.name, `/dokonlar/${store.id}`]], t("Asosiy")), ...(node ? [node] : [])]} />
      <div className="wrap section info">
        <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/dokonlar">{t("Do'konlar")}</Link> / {store.name}</nav>
        <h1 className="listing-title">{store.name}</h1>
        <section className="panel store-facts">
          <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="button-row">
            {store.mapUrl && <a className="button" href={store.mapUrl} target="_blank" rel="noreferrer">{t("Yo'l ko'rsatish")}</a>}
            {store.phone && <a className="button soft" href={`tel:${store.phone}`}>{t("Qo'ng'iroq")}</a>}
            <Link className="button soft" href="/dokonlar">{t("Boshqa do'konlar")}</Link>
          </div>
        </section>
      </div>
      {cards.length > 0 && (
        <section className="wrap section">
          <div className="section-head"><div><h2>{t("Shu do'konda bor")}</h2></div><Link className="link" href={`/katalog?dokon=${store.id}`}>{t("Hammasi")} <Icon name="right" /></Link></div>
          <CardRail cards={cards.slice(0, 12)} label={t("{name}da bor tovarlar", { name: store.name })} />
        </section>
      )}
    </>
  );
}
