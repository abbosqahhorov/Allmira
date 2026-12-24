import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { StockScan } from "@/components/admin/stock-scan";
import { normalizeSearch } from "@/lib/format";
import { can } from "@/server/actor";
import { LOW_STOCK, stockLevels } from "@/server/attention";
import { getStores } from "@/server/catalog";
import { requireRight } from "@/server/session";
import { correctStock } from "../../actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Qoldiq") });

export default async function StockPage({ searchParams }: { searchParams: Promise<{ tur?: string; q?: string }> }) {
  const t = await getT();
  const actor = await requireRight("qoldiq");
  const { tur, q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [all, stores] = await Promise.all([stockLevels(), getStores()]);
  const low = all.filter((v) => v.free > 0 && v.free <= LOW_STOCK), out = all.filter((v) => v.free <= 0);
  const tab = tur === "kam" || tur === "yoq" ? tur : "";
  const words = normalizeSearch(query);
  const rows = (tab === "kam" ? low : tab === "yoq" ? out : all)
    .filter((v) => !words || normalizeSearch(`${v.name} ${v.label ?? ""} ${v.barcode ?? ""}`).includes(words))
    .sort((a, b) => (tab === "yoq" ? b.waiting - a.waiting : 0));
  const groups = [...Map.groupBy(rows, (r) => r.productId).values()].slice(0, 60);
  const fixes = can(actor, "sanoq_tasdiq"), opens = can(actor, "tovar_korish");
  const link = (t: string) => `/boshqaruv/qoldiq?${new URLSearchParams({ ...(t && { tur: t }), ...(query && { q: query }) })}`;
  return (
    <>
      <div className="page-head">
        <h1>{t("Qoldiq")}</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kochirish">{t("Ko'chirish")}</Link><Link className="button soft" href="/boshqaruv/sanoq">{t("Sanash")}</Link>{can(actor, "kirim") && <Link className="button" href="/boshqaruv/kirim/yangi">{t("Kirim qilish")}</Link>}</div>
      </div>
      <nav className="tabs" aria-label={t("Qoldiq turi")}>
        {[["", t("Hammasi"), all.length], ["kam", t("Tugayapti"), low.length], ["yoq", t("Tugagan"), out.length]].map(([id, name, n]) => (
          <Link key={id} href={link(String(id))} aria-current={tab === id ? "page" : undefined}>{name} <span>{n}</span></Link>
        ))}
      </nav>
      <form className="search-form wide" role="search">{tab && <input type="hidden" name="tur" value={tab} />}<input name="q" type="search" defaultValue={query} placeholder={t("Tovar nomi, razmeri yoki shtrix-kodi")} aria-label={t("Qoldiqdan qidirish")} /><button className="button">{t("Topish")}</button></form>
      <StockScan key={query} />
      {!groups.length && <div className="empty"><b>{query ? t("Bunday tovar yo'q") : t("Bu yerda tovar yo'q")}</b></div>}
      {groups.map((variants) => {
        const p = variants[0]!;
        return (
          <section key={p.productId} className="panel">
            <div className="stock-head">
              {p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}
              <div><h2>{opens ? <Link href={`/boshqaruv/tovarlar/${p.productId}`}>{p.name}</Link> : p.name}</h2><span className="muted">{t("Jami {n} ta sotuvda", { n: variants.reduce((n, v) => n + Math.max(0, v.free), 0) })}</span></div>
            </div>
            <div className="scroll-x">
              <table className="table flat stock-table">
                <thead><tr><th>{t("Rang va razmer")}</th>{stores.map((s) => <th key={s.id} className="number">{s.name}</th>)}<th className="number">{t("Jami")}</th></tr></thead>
                <tbody>
                  {variants.map((v) => (
                    <tr key={v.id}>
                      <td><b>{v.label ?? t("Bitta variant")}</b>{v.waiting > 0 && <div className="muted">{t("{n} kishi kutmoqda", { n: v.waiting })}</div>}</td>
                      {stores.map((s) => { const x = v.byStore[s.id]; const free = x ? x.onHand - x.reserved : 0; return <td key={s.id} className={`number ${free ? "" : "zero"}`}>{free}{x?.reserved ? <div className="muted">{t("{reserved} band", { reserved: x.reserved })}</div> : null}</td>; })}
                      <td className="number"><span className={`level ${v.free <= 0 ? "out" : v.free <= LOW_STOCK ? "low" : ""}`}>{Math.max(0, v.free)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {fixes && (
              <details>
                <summary className="link">{t("Sonini qo'lda tuzatish")}</summary>
                <StockFix variants={variants.map((v) => ({ id: v.id, label: v.label ?? t("Bitta variant"), byStore: v.byStore }))} stores={stores} />
              </details>
            )}
          </section>
        );
      })}
      <p className="muted">{t("Qo'lda tuzatilgan son sababi bilan tarixga yoziladi. Band: buyurtma berilgan, hali topshirilmagan.")}</p>
    </>
  );
}

async function StockFix({ variants, stores }: { variants: { id: number; label: string; byStore: Record<string, { onHand: number }> }[]; stores: { id: number; name: string }[] }) {
  const t = await getT();
  return (
    <div className="stack">
      {variants.flatMap((v) => stores.map((s) => (
        <ActionForm key={`${v.id}-${s.id}`} action={correctStock.bind(null, v.id, s.id)}>
          <div className="inline">
            <label className="field"><span>{t("{label}, {name}: haqiqiy soni", { label: v.label, name: s.name })}</span><input name="onHand" inputMode="numeric" required defaultValue={v.byStore[s.id]?.onHand ?? 0} /></label>
            <label className="field"><span>{t("Sababi")}</span><input name="note" required maxLength={200} placeholder={t("Masalan: do'konda sotilgan")} /></label>
            <button className="button soft">{t("Tuzatish")}</button>
          </div>
        </ActionForm>
      )))}
    </div>
  );
}
