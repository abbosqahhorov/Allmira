"use client";

import { useState } from "react";
import type { Faq } from "@/lib/faq";
import { normalizeSearch } from "@/lib/format";

export function FaqList({ groups }: { groups: Faq[] }) {
  const [query, setQuery] = useState("");
  const words = normalizeSearch(query);
  const found = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => normalizeSearch(`${i.question} ${i.answer}`).includes(words)) }))
    .filter((g) => g.items.length);
  return (
    <>
      <label className="field white"><span>Savolni qidiring</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="yetkazish, razmer, to'lov" /></label>
      {found.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.items.map((i) => <details key={i.question + Boolean(words)} className="qa" open={Boolean(words)}><summary>{i.question}</summary><p>{i.answer}</p></details>)}
        </section>
      ))}
      {!found.length && <p className="muted" role="status">Bunday savol topilmadi. Bizga yozing, javob beramiz.</p>}
    </>
  );
}
