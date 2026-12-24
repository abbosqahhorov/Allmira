"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { normalizeSearch } from "@/lib/format";
import { sameCode } from "@/lib/scan";
import { ScanButton } from "../scanner";
import { ActionForm } from "./form";
import { useT } from "./i18n";

type Item = { variantId: number; name: string; barcode: string | null; image: string | null; counted: number | null };

/**
 * Xodim bazadagi sonni ko'rmaydi: ko'rsa, sanamasdan shuni yozib qo'yishi mumkin.
 * Skaner shtrix-kodni yozib Enter bosadi, shunda o'sha tovarga bitta qo'shiladi.
 */
export function CountForm({ items, action }: { items: Item[]; action: (previous: FormResult, form: FormData) => Promise<FormResult> }) {
  const t = useT();
  const [counted, setCounted] = useState(() => new Map(items.map((i) => [i.variantId, i.counted === null ? "" : String(i.counted)])));
  const [query, setQuery] = useState("");
  const [scanned, setScanned] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const value = (id: number) => counted.get(id) ?? "";
  const set = (id: number, next: string) => setCounted((old) => new Map(old).set(id, next));
  const step = (id: number, by: number) => set(id, String(Math.max(0, (Number(value(id)) || 0) + by)));
  const wanted = normalizeSearch(query);
  const visible = (i: Item) => !wanted || normalizeSearch(i.name).includes(wanted) || i.barcode === query.trim();
  const done = items.filter((i) => value(i.variantId) !== "").length;

  function scan(code: string) {
    const item = items.find((i) => sameCode(i.barcode, code));
    if (!item) return setScanned(code ? t("“{code}” kodli tovar ro'yxatda yo'q", { code }) : "");
    step(item.variantId, 1);
    setScanned(`${item.name}: +1`);
    setQuery("");
    // Kamera ochiq bo'lsa, telefon klaviaturasi chiqib to'sib qo'ymasin
    if (code === query.trim()) search.current?.focus();
  }

  return (
    <section className="panel stack">
      <div className="page-head"><h2>{t("{done} / {total} sanaldi", { done, total: items.length })}</h2></div>
      <label className="field">
        <span>{t("Yorliqni skanerlang yoki nomini yozing")}</span>
        <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scan(query.trim()); } }} />
      </label>
      <ScanButton onCode={scan} />
      <p role="status" className="scan-said">{scanned}</p>
      <ActionForm action={action}>
        {items.map((i) => (
          <div key={i.variantId} className="count-line" hidden={!visible(i)}>
            {i.image ? <Image className="thumb" src={i.image} alt="" width={88} height={108} /> : <span className="thumb" />}
            <span><b>{i.name}</b>{i.barcode && <span className="muted">{i.barcode}</span>}</span>
            <input type="hidden" name="variantId" value={i.variantId} />
            <span className="stepper">
              <button type="button" aria-label={t("{name}: kamaytirish", { name: i.name })} onClick={() => step(i.variantId, -1)}>−</button>
              <input name="counted" inputMode="numeric" aria-label={t("{name}: sanaldi", { name: i.name })} value={value(i.variantId)} onChange={(e) => set(i.variantId, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
              <button type="button" aria-label={t("{name}: ko'paytirish", { name: i.name })} onClick={() => step(i.variantId, 1)}>+</button>
            </span>
          </div>
        ))}
        <div className="buttons">
          <button className="button soft" name="action" value="save">{t("Saqlab turish")}</button>
          <button className="button" name="action" value="submit">{t("Egasiga yuborish")}</button>
        </div>
      </ActionForm>
    </section>
  );
}
