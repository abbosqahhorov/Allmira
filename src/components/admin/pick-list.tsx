"use client";

import Image from "next/image";
import { useState } from "react";
import { sameCode } from "@/lib/scan";
import { ScanButton } from "../scanner";
import { useT } from "./i18n";

type Item = { id: number; name: string; label: string; barcode: string | null; image: string | null; qty: number };
type Said = { text: string; bad: boolean };

/** Yig'ishda har tovar skanerlanadi: boshqa razmer yoki rang qutiga tushib qolmaydi. Majburiy emas, kodi yo'q tovar qo'lda belgilanadi */
export function PickList({ items }: { items: Item[] }) {
  const t = useT();
  const [taken, setTaken] = useState<Record<number, number>>({});
  const [said, setSaid] = useState<Said | null>(null);
  const [typed, setTyped] = useState("");
  const count = (i: Item) => taken[i.id] ?? 0;
  const left = items.reduce((n, i) => n + i.qty - count(i), 0);
  const name = (i: Item) => `${i.name}, ${i.label}`;

  function scan(raw: string) {
    const code = raw.trim();
    if (!code) return;
    setTyped("");
    const same = items.filter((i) => sameCode(i.barcode, code));
    const item = same.find((i) => count(i) < i.qty);
    if (item) { setTaken({ ...taken, [item.id]: count(item) + 1 }); setSaid({ text: `${name(item)}: ${count(item) + 1} / ${item.qty}`, bad: false }); }
    else if (same[0]) setSaid({ text: t("{name} yetarli, ortiqchasini olmang", { name: name(same[0]) }), bad: true });
    else setSaid({ text: t("Bu tovar shu buyurtmada yo'q. Razmeri va rangini tekshiring. Kod: {code}", { code }), bad: true });
  }

  return (
    <section className="panel stack">
      <h2>{t("Yig'ish")}</h2>
      {left === 0
        ? <p className="notice good" role="status">{t("Hammasi to'g'ri yig'ildi. Endi “Yig'ildi” tugmasini bosing.")}</p>
        : <p className="muted">{t("Har tovar yorlig'ini skanerlang. Yana {n} ta qoldi.", { n: left })}</p>}
      {said && left > 0 && <p className={`notice ${said.bad ? "bad" : "good"}`} role={said.bad ? "alert" : "status"}>{said.text}</p>}
      {left > 0 && (
        <>
          <ScanButton onCode={scan} />
          <form className="inline" onSubmit={(e) => { e.preventDefault(); scan(typed); }}>
            <label className="field"><span>{t("Yoki kodni yozing")}</span><input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" maxLength={64} /></label>
            <button className="button soft">{t("Tekshirish")}</button>
          </form>
        </>
      )}
      <ul className="pick">
        {items.map((i) => (
          <li key={i.id} className={count(i) === i.qty ? "done" : undefined}>
            {i.image ? <Image className="thumb" src={i.image} alt="" width={88} height={108} /> : <span className="thumb" />}
            <span><b>{i.name}</b><span className="muted">{i.label}{!i.barcode && `. ${t("Kodi yo'q")}`}</span></span>
            <span className="number">{count(i)} / {i.qty}</span>
            {!i.barcode && count(i) < i.qty && <button type="button" className="button soft small" onClick={() => setTaken({ ...taken, [i.id]: i.qty })}>{t("Oldim")}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
