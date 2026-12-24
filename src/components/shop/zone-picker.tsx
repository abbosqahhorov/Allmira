"use client";

import { useState } from "react";
import type { Prefs } from "@/lib/prefs";
import { storePrefs } from "./filters";
import { toast } from "./toast";
import { useRouter, useT } from "./i18n";

type Zone = { id: number; name: string; price: number; daysMin: number; daysMax: number };

export function ZonePicker({ zones, current, prefs }: { zones: Zone[]; current: number | null; prefs: Prefs }) {
  const t = useT();
  const router = useRouter();
  const [picked, setPicked] = useState(current);
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        storePrefs({ ...prefs, zoneId: picked });
        toast({ text: t("Hudud saqlandi") });
        router.push("/");
        router.refresh();
      }}
    >
      {zones.map((z) => (
        <label key={z.id} className="choice">
          <input type="radio" name="zone" checked={picked === z.id} onChange={() => setPicked(z.id)} />
          <span><b>{z.name}</b>{t.days(z)}, {t.som(z.price)}</span>
        </label>
      ))}
      <button className="button" disabled={picked === null}>{t("Shu hududni saqlash")}</button>
    </form>
  );
}
