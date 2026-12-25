"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addProductRows, checkProductFile, checkProductRows } from "@/app/boshqaruv/import-actions";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { formatNumber } from "@/lib/format";
import { IMPORT_COLUMNS, type ImportCheck, type ImportField, type ImportRow } from "@/lib/import";
import { Icon } from "../icon";
import { useT } from "./i18n";

type Props = { stores: { id: number; name: string }[]; lists: { category: string[]; color: string[]; size: string[] } };
const SHOWN = 100;
const OFFLINE = "Internet uzildi. Qayta urining";
const column = (field: string) => IMPORT_COLUMNS.find((c) => c.key === field);
const valueOf = (row: ImportRow, field: string) => (column(field) ? row[field as ImportField] : row.extra?.[field] ?? "");
const withValue = (row: ImportRow, field: string, value: string): ImportRow => (column(field) ? { ...row, [field]: value } : { ...row, extra: { ...row.extra, [field]: value } });

/** Fayl tekshiriladi, xatolar shu yerning o'zida tuzatiladi, keyin tayyorlari qoralamaga qo'shiladi */
export function ImportForm({ stores, lists }: Props) {
  const t = useT();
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
      setMessage({ error: t(OFFLINE) });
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
      {message?.ok && <p className="notice good" role="status">{message.ok}. <Link className="link" href="/boshqaruv/tovarlar?tur=qoralama">{t("Suratini qo'shib, saytga chiqarish")}</Link></p>}
    </>
  );

  if (!check) {
    return (
      <>
        {notice}
        <div className="halves">
          <section className="panel stack">
            <h2>{t("1. Namuna faylni oling")}</h2>
            <p>{t("Ustunlari tayyor: nomi, kategoriya, rang, razmer, shtrix-kod, narx, soni va olingan narxi. Har qatorga bitta razmer yoziladi. Faylning ikkinchi varag'ida misol, uchinchisida kategoriya, rang va razmerlar ro'yxati bor. O'ng tomondagi mato, fasl va santimetrdagi o'lcham ustunlari ixtiyoriy.")}</p>
            <p><a className="button soft" href="/boshqaruv/eksport/namuna" download>{t("Namunani yuklab olish")}</a></p>
          </section>
          <section className="panel stack">
            <h2>{t("2. To'ldirilgan faylni tanlang")}</h2>
            <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!pending) openFile(e.dataTransfer.files[0]); }}>
              <Icon name="receive" />
              <b>{pending ? t("Tekshirilmoqda…") : t("Fayl tanlash")}</b>
              <span>{t("Excel fayli (.xlsx), 1000 qatorgacha")}</span>
              <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={pending} onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </section>
        </div>
        <p className="muted">{t("Yuklangan tovarlar avval qoralama bo'ladi. Suratini qo'shib, keyin saytga chiqarasiz.")}</p>
      </>
    );
  }

  /** "Uzunligi (sm)" kabi ustun nomi ham tarjima qilinadi */
  const name = (field: string) => { const own = column(field)?.title ?? field; return own.endsWith(" (sm)") ? `${t.say(own.slice(0, -5))} (${t("sm")})` : t.say(own); };
  const badLines = new Set(check.problems.map((p) => p.line)).size;
  const byLine = new Map(rows.map((r) => [r.line, r]));
  return (
    <>
      <div className="kpis">
        <div><span>{t("Tayyor")}</span><b>{t("{n} ta tovar", { n: formatNumber(check.products) })}</b><small>{t("{n} ta razmer va rang", { n: check.variants })}{check.pieces > 0 && `, ${t("{n} dona", { n: formatNumber(check.pieces) })}`}</small></div>
        <div className={badLines ? "bad" : ""}><span>{t("Xato")}</span><b>{t("{n} qator", { n: badLines })}</b><small>{check.waiting ? t("Yana {n} ta to'g'ri qator shu tovarlarniki, birga kutadi", { n: check.waiting }) : badLines ? t("Tuzatish kerak") : t("Hammasi to'g'ri")}</small></div>
        <div><span>{t("Takror")}</span><b>{t("{n} qator", { n: check.duplicates.length })}</b><small>{check.duplicates.length ? t("Bu tovarlar bazada bor, qo'shilmaydi") : t("Bazada bor tovar uchramadi")}</small></div>
      </div>
      {notice}

      {check.newValues.length > 0 && (
        <section className="panel stack">
          <h2>{t("Ro'yxatda yo'q rang, razmer va boshqa qiymatlar")}</h2>
          {check.newValues.map((n) => <p key={n.name}><b>{t.say(n.name)}:</b> {n.values.join(", ")}</p>)}
          <label className="check"><input type="checkbox" checked={acceptNew} disabled={pending} onChange={(e) => recheck(rows, e.target.checked)} />{t("To'g'ri yozilgan, saytga qo'shilsin")}</label>
        </section>
      )}

      {check.problems.length > 0 && (
        <form className="panel flush" onSubmit={(e) => { e.preventDefault(); recheck(rows, acceptNew); }}>
          <div className="panel-head"><h2>{t("Xato qatorlar")}</h2></div>
          <table className="table cards import-fixes">
            <thead><tr><th>{t("Qator")}</th><th>{t("Tovar")}</th><th>{t("Nima xato")}</th><th>{t("To'g'rilash")}</th></tr></thead>
            <tbody>
              {check.problems.slice(0, SHOWN).map((p) => {
                const row = byLine.get(p.line)!;
                return (
                  <tr key={`${p.line}-${p.field}-${p.message}`}>
                    <td data-label={t("Qator")}>{p.line}</td>
                    <td data-label={t("Tovar")}><b>{row.name || t("Nomsiz")}</b></td>
                    <td data-label={t("Nima xato")} className="minus">{p.message}</td>
                    <td data-label={name(p.field)}>
                      <input
                        value={valueOf(row, p.field)} aria-label={`${t("{line}-qator", { line: p.line })}, ${name(p.field)}`}
                        list={p.field === "category" || p.field === "color" || p.field === "size" ? `import-${p.field}` : undefined}
                        onChange={(e) => { setEdited(true); setRows(rows.map((r) => (r === row ? withValue(r, p.field, e.target.value) : r))); }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(["category", "color", "size"] as const).map((k) => <datalist key={k} id={`import-${k}`}>{lists[k].map((v) => <option key={v} value={v} />)}</datalist>)}
          <div className="panel-foot">
            {check.problems.length > SHOWN && <p className="muted">{t("Birinchi {n} ta xato ko'rsatildi. Ko'p bo'lsa, Excel'ning o'zida tuzatib, qayta yuklash osonroq.", { n: SHOWN })}</p>}
            <button className={`button ${edited ? "" : "soft"}`} disabled={pending || !edited}>{t("Qayta tekshirish")}</button>
          </div>
        </form>
      )}

      <section className="panel stack">
        {check.pieces > 0 && (
          <label className="field narrow"><span>{t("Tovarlar qaysi do'konda turibdi")}</span>
            <select value={storeId || ""} onChange={(e) => setStoreId(Number(e.target.value))}><option value="" disabled>{t("Tanlang")}</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
        )}
        <div className="buttons">
          <button type="button" className="button" disabled={pending || edited || !check.products || (check.pieces > 0 && !storeId)} onClick={add}>{pending ? t("Kuting…") : check.products ? t("{n} ta tovarni qo'shish", { n: check.products }) : t("Tayyor tovar yo'q")}</button>
          <button type="button" className="button soft" disabled={pending} onClick={() => { setCheck(null); setRows([]); setMessage(null); }}>{t("Boshqa fayl")}</button>
        </div>
        {edited && <p className="muted">{t("O'zgartirdingiz. Avval \"Qayta tekshirish\"ni bosing.")}</p>}
      </section>
    </>
  );
}
