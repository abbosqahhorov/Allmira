import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { normalizeSearch } from "@/lib/format";
import { LOW_STOCK, stockLevels } from "@/server/attention";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { correctStock } from "../../actions";

export const metadata = { title: "Qoldiq" };

export default async function StockPage({ searchParams }: { searchParams: Promise<{ tur?: string; q?: string }> }) {
  const actor = await requireStaff("owner", "operator", "seller");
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
  const owner = actor.role === "owner";
  const link = (t: string) => `/boshqaruv/qoldiq?${new URLSearchParams({ ...(t && { tur: t }), ...(query && { q: query }) })}`;
  return (
    <>
      <div className="page-head">
        <h1>Qoldiq</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kochirish">Ko'chirish</Link><Link className="button soft" href="/boshqaruv/sanoq">Sanash</Link>{owner && <Link className="button" href="/boshqaruv/kirim/yangi">Kirim qilish</Link>}</div>
      </div>
      <nav className="tabs" aria-label="Qoldiq turi">
        {[["", "Hammasi", all.length], ["kam", "Tugayapti", low.length], ["yoq", "Tugagan", out.length]].map(([id, name, n]) => (
          <Link key={id} href={link(String(id))} aria-current={tab === id ? "page" : undefined}>{name} <span>{n}</span></Link>
        ))}
      </nav>
      <form className="search-form wide" role="search">{tab && <input type="hidden" name="tur" value={tab} />}<input name="q" type="search" defaultValue={query} placeholder="Tovar nomi, razmeri yoki shtrix-kodi" aria-label="Qoldiqdan qidirish" /><button className="button">Topish</button></form>
      {!groups.length && <div className="empty"><b>{query ? "Bunday tovar yo'q" : "Bu yerda tovar yo'q"}</b></div>}
      {groups.map((variants) => {
        const p = variants[0]!;
        return (
          <section key={p.productId} className="panel">
            <div className="stock-head">
              {p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}
              <div><h2>{owner ? <Link href={`/boshqaruv/tovarlar/${p.productId}`}>{p.name}</Link> : p.name}</h2><span className="muted">Jami {variants.reduce((n, v) => n + Math.max(0, v.free), 0)} ta sotuvda</span></div>
            </div>
            <div className="scroll-x">
              <table className="table flat stock-table">
                <thead><tr><th>Rang va razmer</th>{stores.map((s) => <th key={s.id} className="number">{s.name}</th>)}<th className="number">Jami</th></tr></thead>
                <tbody>
                  {variants.map((v) => (
                    <tr key={v.id}>
                      <td><b>{v.label ?? "Bitta variant"}</b>{v.waiting > 0 && <div className="muted">{v.waiting} kishi kutmoqda</div>}</td>
                      {stores.map((s) => { const x = v.byStore[s.id]; const free = x ? x.onHand - x.reserved : 0; return <td key={s.id} className={`number ${free ? "" : "zero"}`}>{free}{x?.reserved ? <div className="muted">{x.reserved} band</div> : null}</td>; })}
                      <td className="number"><span className={`level ${v.free <= 0 ? "out" : v.free <= LOW_STOCK ? "low" : ""}`}>{Math.max(0, v.free)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {owner && (
              <details>
                <summary className="link">Sonini qo'lda tuzatish</summary>
                <StockFix variants={variants.map((v) => ({ id: v.id, label: v.label ?? "Bitta variant", byStore: v.byStore }))} stores={stores} />
              </details>
            )}
          </section>
        );
      })}
      <p className="muted">Qo'lda tuzatilgan son sababi bilan tarixga yoziladi. Band: buyurtma berilgan, hali topshirilmagan.</p>
    </>
  );
}

function StockFix({ variants, stores }: { variants: { id: number; label: string; byStore: Record<string, { onHand: number }> }[]; stores: { id: number; name: string }[] }) {
  return (
    <div className="stack">
      {variants.flatMap((v) => stores.map((s) => (
        <ActionForm key={`${v.id}-${s.id}`} action={correctStock.bind(null, v.id, s.id)}>
          <div className="inline">
            <label className="field"><span>{v.label}, {s.name}: haqiqiy soni</span><input name="onHand" inputMode="numeric" required defaultValue={v.byStore[s.id]?.onHand ?? 0} /></label>
            <label className="field"><span>Sababi</span><input name="note" required maxLength={200} placeholder="Masalan: do'konda sotilgan" /></label>
            <button className="button soft">Tuzatish</button>
          </div>
        </ActionForm>
      )))}
    </div>
  );
}
