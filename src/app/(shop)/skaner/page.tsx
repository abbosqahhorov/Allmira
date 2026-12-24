import Image from "next/image";
import { Icon } from "@/components/icon";
import { Link } from "@/components/shop/i18n";
import { InfoPage } from "@/components/shop/page";
import { TagScan } from "@/components/shop/tag-scan";
import { findByCode, getStores } from "@/server/catalog";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yorliqni skanerlash"), robots: { index: false } });

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ kod?: string | string[] }> }) {
  const t = await getT(), { kod } = await searchParams;
  const code = typeof kod === "string" ? kod.trim().slice(0, 64) : "";
  const [found, stores] = await Promise.all([code ? findByCode(code) : null, getStores()]);
  return (
    <InfoPage title={t("Yorliqni skanerlash")}>
      <TagScan key={code} />
      {found && (
        <section className="panel stack">
          <Link className="scan-found" href={found.card.href}>
            {found.card.photos[0] && <Image src={found.card.photos[0]} alt="" width={168} height={210} />}
            <span><b>{found.card.name}</b><span className="muted">{[found.card.color?.name, found.variant.label].filter(Boolean).join(", ")}</span><b className={found.variant.price < found.card.regularPrice ? "sale" : undefined}>{t.som(found.variant.price)}</b><span className="link">{t("Tovarni ochish")}</span></span>
          </Link>
          <h2>{t("Qaysi do'konda bor")}</h2>
          <div className="scan-stock">
            <table>
              <thead><tr><th>{t("Razmer")}</th>{stores.map((s) => <th key={s.id}>{s.name}</th>)}</tr></thead>
              <tbody>
                {found.card.variants.map((v) => (
                  <tr key={v.id} className={v.id === found.variant.id ? "current" : undefined}>
                    <th>{v.label || t("Bitta razmer")}</th>
                    {stores.map((s) => <td key={s.id}>{v.stores[s.id] ? t("{n} ta", { n: v.stores[s.id]! }) : <span className="muted">{t("yo'q")}</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">{t("Kerakli razmer shu do'konda bo'lmasa, saytdan buyurtma bering: uyingizga yetkazamiz.")}</p>
        </section>
      )}
      {code && !found && (
        <div className="empty"><Icon name="scan" /><b>{t("Bu kod bizda topilmadi")}</b><p>{t("Yorliq boshqa do'konniki bo'lishi mumkin. Raqamni tekshirib, qo'lda yozib ko'ring.")}</p><Link className="button" href="/katalog">{t("Katalogni ochish")}</Link></div>
      )}
    </InfoPage>
  );
}
