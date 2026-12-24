"use client";

import { useState } from "react";
import { REGIONS } from "@/lib/regions";
import { useT } from "./i18n";

/** Hudud bitta tuman bo'lsa, buyurtma shu tumanga yoziladi. Kengroq bo'lsa, qolganini xaridor tanlaydi */
export function ZonePlace({ region: first = "", district = "" }: { region?: string; district?: string }) {
  const t = useT();
  const [region, setRegion] = useState(first);
  return (
    <div className="two">
      <label className="field"><span>{t("Viloyat")}</span><select name="region" value={region} onChange={(e) => setRegion(e.target.value)}><option value="">{t("Bir nechta, xaridor tanlaydi")}</option>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</select></label>
      <label className="field"><span>{t("Tuman yoki shahar")}</span><select key={region} name="district" defaultValue={region === first ? district : ""} disabled={!region}><option value="">{t("Bir nechta, xaridor tanlaydi")}</option>{(REGIONS[region] ?? []).map((d) => <option key={d}>{d}</option>)}</select></label>
    </div>
  );
}
