"use client";

import { useState } from "react";
import { normalizeSearch } from "@/lib/format";
import type { TextPart } from "@/lib/page-texts";
import { useT } from "./i18n";

/** Yopiq turadigan savollar, bosilsa javobi ochiladi */
export const Answers = ({ list, open = false }: { list: Pick<TextPart, "title" | "text">[]; open?: boolean }) => (
  <>{list.map((q) => <details key={`${q.title}-${open}`} className="qa" open={open}><summary>{q.title}</summary><p className="text">{q.text}</p></details>)}</>
);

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
          <Answers list={g.items} open={Boolean(words)} />
        </section>
      ))}
      {!found.length && <p className="muted" role="status">{t("Bunday savol topilmadi. Bizga yozing, javob beramiz.")}</p>}
    </>
  );
}
