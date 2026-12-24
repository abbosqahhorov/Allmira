"use client";

import { useState } from "react";
import { normalizeSearch } from "@/lib/format";
import type { TextPart } from "@/lib/page-texts";
import { useT } from "./i18n";

export function FaqList({ groups }: { groups: { title: string; items: TextPart[] }[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const words = normalizeSearch(query);
  const found = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => normalizeSearch(`${i.title} ${i.text}`).includes(words)) }))
    .filter((g) => g.items.length);
  return (
    <>
      <label className="field white"><span>{t("Savolni qidiring")}</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("yetkazish, razmer, to'lov")} /></label>
      {found.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.items.map((i) => <details key={i.title + Boolean(words)} className="qa" open={Boolean(words)}><summary>{i.title}</summary><p className="text">{i.text}</p></details>)}
        </section>
      ))}
      {!found.length && <p className="muted" role="status">{t("Bunday savol topilmadi. Bizga yozing, javob beramiz.")}</p>}
    </>
  );
}
