"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addProductRows, checkProductFile, checkProductRows } from "@/app/boshqaruv/import-actions";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { formatNumber } from "@/lib/format";
import { IMPORT_COLUMNS, type ImportCheck, type ImportField, type ImportRow } from "@/lib/import";
import { Icon } from "../icon";

type Props = { stores: { id: number; name: string }[]; lists: { category: string[]; color: string[]; size: string[] } };
const SHOWN = 100;
const OFFLINE = "Internet uzildi. Qayta urining";
const title = (field: ImportField) => IMPORT_COLUMNS.find((c) => c.key === field)!.title;

/** Fayl tekshiriladi, xatolar shu yerning o'zida tuzatiladi, keyin tayyorlari qoralamaga qo'shiladi */
export function ImportForm({ stores, lists }: Props) {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [edited, setEdited] = useState(false);
  const [acceptNew, setAcceptNew] = useState(false);
  const [storeId, setStoreId] = useState(stores.length === 1 ? stores[0]!.id : 0);
  const [message, setMessage] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const run = (work: () => Promise<void>) => start(async () => {
    setMessage(null);
    await work().catch((e: unknown) => {
      // Kirish muddati tugagan bo'lsa, Next o'zi kirish sahifasiga o'tkazadi
      if (e instanceof Error && e.message.startsWith("NEXT_")) throw e;
      setMessage({ error: OFFLINE });
    });
  });

  const openFile = (file: File | undefined) => {
    if (!file) return;
    run(async () => {
      const form = new FormData();
      form.set("file", file);
      const result = await checkProductFile(form);
      if (result.error) return setMessage({ error: result.error });
      setRows(result.rows!);
      setCheck(result.check!);
      setAcceptNew(false);
      setEdited(false);
    });
  };
  const recheck = (nextRows: ImportRow[], accept: boolean) => run(async () => {
    const result = await checkProductRows(nextRows, accept);
    if (result.error) return setMessage({ error: result.error });
    setCheck(result.check!);
    setAcceptNew(accept);
    setEdited(false);
  });
  const add = () => run(async () => {
    const result = await addProductRows(rows, acceptNew, storeId);
    setMessage(result);
    if (!result?.ok) return;
    // Qo'shilganlari endi bazada bor, ro'yxatda faqat tuzatiladiganlari qoladi
    const next = await checkProductRows(rows, acceptNew);
    const done = new Set(next.check?.duplicates.map((d) => d.line));
    const left = rows.filter((r) => !done.has(r.line));
    setRows(left);
    setCheck(next.check && left.length ? { ...next.check, duplicates: [] } : null);
  });

  const notice = (
    <>
      {message?.error && <p className="notice bad" role="alert">{message.error}</p>}
      {message?.ok && <p className="notice good" role="status">{message.ok}. <Link className="link" href="/boshqaruv/tovarlar?tur=qoralama">Suratini qo'shib, saytga chiqarish</Link></p>}
    </>
  );

  if (!check) {
    return (
      <>
        {notice}
        <div className="halves">
          <section className="panel stack">
            <h2>1. Namuna faylni oling</h2>
            <p>Ustunlari tayyor: nomi, kategoriya, rang, razmer, shtrix-kod, narx, soni va olingan narxi. Har qatorga bitta razmer yoziladi. Faylning ikkinchi varag'ida misol, uchinchisida kategoriya, rang va razmerlar ro'yxati bor.</p>
            <p><a className="button soft" href="/boshqaruv/eksport/namuna" download>Namunani yuklab olish</a></p>
          </section>
          <section className="panel stack">
            <h2>2. To'ldirilgan faylni tanlang</h2>
            <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!pending) openFile(e.dataTransfer.files[0]); }}>
              <Icon name="receive" />
              <b>{pending ? "Tekshirilmoqda…" : "Fayl tanlash"}</b>
              <span>Excel fayli (.xlsx), 1000 qatorgacha</span>
              <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={pending} onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </section>
        </div>
        <p className="muted">Yuklangan tovarlar avval qoralama bo'ladi. Suratini qo'shib, keyin saytga chiqarasiz.</p>
      </>
    );
  }

  const badLines = new Set(check.problems.map((p) => p.line)).size;
  const byLine = new Map(rows.map((r) => [r.line, r]));
  return (
    <>
      <div className="kpis">
        <div><span>Tayyor</span><b>{formatNumber(check.products)} ta tovar</b><small>{check.variants} ta razmer va rang{check.pieces > 0 && `, ${formatNumber(check.pieces)} dona`}</small></div>
        <div className={badLines ? "bad" : ""}><span>Xato</span><b>{badLines} qator</b><small>{check.waiting ? `Yana ${check.waiting} ta to'g'ri qator shu tovarlarniki, birga kutadi` : badLines ? "Tuzatish kerak" : "Hammasi to'g'ri"}</small></div>
        <div><span>Takror</span><b>{check.duplicates.length} qator</b><small>{check.duplicates.length ? "Bu tovarlar bazada bor, qo'shilmaydi" : "Bazada bor tovar uchramadi"}</small></div>
      </div>
      {notice}

      {check.newValues.length > 0 && (
        <section className="panel stack">
          <h2>Ro'yxatda yo'q rang va razmerlar</h2>
          {check.newValues.map((n) => <p key={n.name}><b>{n.name}:</b> {n.values.join(", ")}</p>)}
          <label className="check"><input type="checkbox" checked={acceptNew} disabled={pending} onChange={(e) => recheck(rows, e.target.checked)} />To'g'ri yozilgan, saytga qo'shilsin</label>
        </section>
      )}

      {check.problems.length > 0 && (
        <form className="panel flush" onSubmit={(e) => { e.preventDefault(); recheck(rows, acceptNew); }}>
          <div className="panel-head"><h2>Xato qatorlar</h2></div>
          <table className="table cards import-fixes">
            <thead><tr><th>Qator</th><th>Tovar</th><th>Nima xato</th><th>To'g'rilash</th></tr></thead>
            <tbody>
              {check.problems.slice(0, SHOWN).map((p) => {
                const row = byLine.get(p.line)!;
                return (
                  <tr key={`${p.line}-${p.field}-${p.message}`}>
                    <td data-label="Qator">{p.line}</td>
                    <td data-label="Tovar"><b>{row.name || "Nomsiz"}</b></td>
                    <td data-label="Nima xato" className="minus">{p.message}</td>
                    <td data-label={title(p.field)}>
                      <input
                        value={row[p.field]} aria-label={`${p.line}-qator, ${title(p.field)}`}
                        list={p.field === "category" || p.field === "color" || p.field === "size" ? `import-${p.field}` : undefined}
                        onChange={(e) => { setEdited(true); setRows(rows.map((r) => (r === row ? { ...r, [p.field]: e.target.value } : r))); }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(["category", "color", "size"] as const).map((k) => <datalist key={k} id={`import-${k}`}>{lists[k].map((v) => <option key={v} value={v} />)}</datalist>)}
          <div className="panel-foot">
            {check.problems.length > SHOWN && <p className="muted">Birinchi {SHOWN} ta xato ko'rsatildi. Ko'p bo'lsa, Excel'ning o'zida tuzatib, qayta yuklash osonroq.</p>}
            <button className={`button ${edited ? "" : "soft"}`} disabled={pending || !edited}>Qayta tekshirish</button>
          </div>
        </form>
      )}

      <section className="panel stack">
        {check.pieces > 0 && (
          <label className="field narrow"><span>Tovarlar qaysi do'konda turibdi</span>
            <select value={storeId || ""} onChange={(e) => setStoreId(Number(e.target.value))}><option value="" disabled>Tanlang</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
        )}
        <div className="buttons">
          <button type="button" className="button" disabled={pending || edited || !check.products || (check.pieces > 0 && !storeId)} onClick={add}>{pending ? "Kuting…" : check.products ? `${check.products} ta tovarni qo'shish` : "Tayyor tovar yo'q"}</button>
          <button type="button" className="button soft" disabled={pending} onClick={() => { setCheck(null); setRows([]); setMessage(null); }}>Boshqa fayl</button>
        </div>
        {edited && <p className="muted">O'zgartirdingiz. Avval "Qayta tekshirish"ni bosing.</p>}
      </section>
    </>
  );
}
