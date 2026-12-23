"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { normalizeSearch } from "@/lib/format";
import { ActionForm } from "./form";

type Item = { variantId: number; name: string; barcode: string | null; image: string | null; counted: number | null };

/**
 * Xodim bazadagi sonni ko'rmaydi: ko'rsa, sanamasdan shuni yozib qo'yishi mumkin.
 * Skaner shtrix-kodni yozib Enter bosadi, shunda o'sha tovarga bitta qo'shiladi.
 */
export function CountForm({ items, action }: { items: Item[]; action: (previous: FormResult, form: FormData) => Promise<FormResult> }) {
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

  function scan() {
    const code = query.trim();
    const item = items.find((i) => i.barcode && i.barcode === code);
    if (!item) return setScanned(code ? `“${code}” kodli tovar ro'yxatda yo'q` : "");
    step(item.variantId, 1);
    setScanned(`${item.name}: +1`);
    setQuery("");
    search.current?.focus();
  }

  return (
    <section className="panel stack">
      <div className="page-head"><h2>{done} / {items.length} sanaldi</h2></div>
      <label className="field">
        <span>Yorliqni skanerlang yoki nomini yozing</span>
        <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scan(); } }} />
      </label>
      <p role="status" className="muted">{scanned}</p>
      <ActionForm action={action}>
        {items.map((i) => (
          <div key={i.variantId} className="count-line" hidden={!visible(i)}>
            {i.image ? <Image className="thumb" src={i.image} alt="" width={88} height={108} /> : <span className="thumb" />}
            <span><b>{i.name}</b>{i.barcode && <span className="muted">{i.barcode}</span>}</span>
            <input type="hidden" name="variantId" value={i.variantId} />
            <span className="stepper">
              <button type="button" aria-label={`${i.name}: kamaytirish`} onClick={() => step(i.variantId, -1)}>−</button>
              <input name="counted" inputMode="numeric" aria-label={`${i.name}: sanaldi`} value={value(i.variantId)} onChange={(e) => set(i.variantId, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
              <button type="button" aria-label={`${i.name}: ko'paytirish`} onClick={() => step(i.variantId, 1)}>+</button>
            </span>
          </div>
        ))}
        <div className="buttons">
          <button className="button soft" name="action" value="save">Saqlab turish</button>
          <button className="button" name="action" value="submit">Egasiga yuborish</button>
        </div>
      </ActionForm>
    </section>
  );
}
