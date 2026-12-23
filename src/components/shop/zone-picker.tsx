"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDays, formatSom } from "@/lib/format";
import type { Prefs } from "@/lib/prefs";
import { storePrefs } from "./filters";
import { toast } from "./toast";

type Zone = { id: number; name: string; price: number; daysMin: number; daysMax: number };

export function ZonePicker({ zones, current, prefs }: { zones: Zone[]; current: number | null; prefs: Prefs }) {
  const router = useRouter();
  const [picked, setPicked] = useState(current);
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        storePrefs({ ...prefs, zoneId: picked });
        toast({ text: "Hudud saqlandi" });
        router.push("/");
        router.refresh();
      }}
    >
      {zones.map((z) => (
        <label key={z.id} className="choice">
          <input type="radio" name="zone" checked={picked === z.id} onChange={() => setPicked(z.id)} />
          <span><b>{z.name}</b>{formatDays(z)}, {formatSom(z.price)}</span>
        </label>
      ))}
      <button className="button" disabled={picked === null}>Shu hududni saqlash</button>
    </form>
  );
}
