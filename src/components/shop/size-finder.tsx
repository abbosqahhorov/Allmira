"use client";

import { useState } from "react";
import { adviseChild, adviseWoman, LIMITS, sizeFor, WOMEN_SIZES, type Measure, type SizeGroup } from "@/lib/sizes";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import type { SizeOption } from "./buttons";
import { useT } from "./i18n";
import { saveMeasure, useMeasure } from "./store";

function Range({ label, value, unit, min, max, onChange }: { label: string; value: number; unit: "{cm} sm" | "{n} kg"; min: number; max: number; onChange: (value: number) => void }) {
  const t = useT();
  return (
    <label className="size-range">
      <span>{label}: <b>{unit === "{cm} sm" ? t(unit, { cm: value }) : t(unit, { n: value })}</b></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Choice({ options, value, onChange }: { options: [boolean, string][]; value: boolean; onChange: (value: boolean) => void }) {
  return <div className="chips halves">{options.map(([key, name]) => <button key={name} type="button" className="chip" aria-pressed={key === value} onClick={() => onChange(key)}>{name}</button>)}</div>;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Bo'y va vaznga (yoki ko'krak aylanasiga) qarab razmer maslahati. O'lchov faqat shu qurilmada saqlanadi */
export function SizeFinder({ group, options, onPick }: { group: SizeGroup; options: SizeOption[]; onPick?: (id: number) => void }) {
  const t = useT();
  const adult = group === "adult";
  const labels = options.map((o) => o.label);
  const numbers = labels.map(Number).sort((a, b) => a - b);
  const height = adult ? LIMITS.adult.height : { min: numbers[0]! - 6, max: numbers.at(-1)!, start: numbers[1] ?? numbers[0]! };
  const saved = useMeasure(group);
  const [open, setOpen] = useState(false);
  const [byChest, setByChest] = useState(false);
  const [chest, setChest] = useState(90);

  const measure: Measure = saved
    ? { ...saved, height: clamp(saved.height, height.min, height.max) }
    : { height: height.start, weight: adult ? LIMITS.adult.weight.start : null, loose: false };
  const change = (next: Partial<Measure>) => saveMeasure(group, { ...measure, ...next });
  const woman = adult && !byChest ? adviseWoman(measure) : null;
  const child = adult ? null : adviseChild(measure, labels);
  const size = woman ? woman.size : child ? child.size : sizeFor(group, chest, labels);
  const has = (label: string | undefined) => options.find((o) => o.label === label && o.available > 0);
  const option = has(size);
  const larger = adult ? WOMEN_SIZES[WOMEN_SIZES.findIndex((s) => s.size === size) + 1]?.size : numbers.find((n) => n > Number(size))?.toString();
  // Bolaning bo'yi bu tovar razmerlariga to'g'ri kelmasa, tugmada eski maslahat yozilmaydi
  const known = saved && saved.height === measure.height && !byChest && size && labels.includes(size);
  const pick = (id: number) => { onPick?.(id); setOpen(false); };
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}><Icon name="ruler" /> {known ? t("Sizga mosi: {size}", { size }) : t("Razmerimni topish")}</button>
      {open && (
        <Dialog title={t("Razmerni topish")} className="size-dialog" onClose={() => setOpen(false)}>
          {adult && <Choice options={[[false, t("Bo'y va vazn")], [true, t("Ko'krak aylanasi")]]} value={byChest} onChange={setByChest} />}
          {byChest ? <Range label={t("Ko'krak aylanasi")} unit="{cm} sm" min={84} max={106} value={chest} onChange={setChest} /> : (
            <>
              <Range label={adult ? t("Bo'yingiz") : t("Bolaning bo'yi")} unit="{cm} sm" min={height.min} max={height.max} value={measure.height} onChange={(v) => change({ height: v })} />
              {adult
                ? <Range label={t("Vazningiz")} unit="{n} kg" {...LIMITS.adult.weight} value={measure.weight ?? LIMITS.adult.weight.start} onChange={(v) => change({ weight: v })} />
                : (
                  <label className="field"><span>{t("Vazni, kg (yozmasangiz ham bo'ladi)")}</span>
                    <input type="number" inputMode="numeric" min={LIMITS.child.weight.min} max={LIMITS.child.weight.max} autoComplete="off" value={measure.weight ?? ""}
                      onChange={(e) => change({ weight: e.target.value === "" ? null : clamp(Math.round(Number(e.target.value)) || 1, 1, LIMITS.child.weight.max) })} />
                  </label>
                )}
              <Choice options={[[false, t("Tanaga yaqin")], [true, t("Erkinroq")]]} value={measure.loose} onChange={(loose) => change({ loose })} />
            </>
          )}
          <div className="size-answer" role="status">
            {size ? <p>{t.rich(onPick && !option ? "Sizga {size} razmer mos, lekin hozir tugagan" : "Sizga {size} razmer mos", { size: <b key="size">{size}</b> })}</p> : <p>{t("Bunday razmer yo'q")}</p>}
            {woman?.next && <p>{t("{size} razmerga ham yaqinsiz. Erkin turishini xohlasangiz, {next} oling.", { size: woman.next, next: woman.next })}</p>}
            {child?.bigger && <p>{t("Erkin tursin deb, bir razmer kattasi tanlandi.")}</p>}
            {onPick && option && <button type="button" className="button wide" onClick={() => pick(option.id)}>{t("{size} razmerni tanlash", { size: size! })}</button>}
            {onPick && size && !option && has(larger) && <button type="button" className="button soft wide" onClick={() => pick(has(larger)!.id)}>{t("{size} bor, sal erkin turadi", { size: larger! })}</button>}
          </div>
          {!byChest && <p className="muted">{adult ? t("Bu taxminiy maslahat. Ko'krak aylanasini o'lchasangiz, aniqroq chiqadi.") : t("Bola razmeri bo'yiga teng: 116 razmer 116 sm gacha bo'lgan bolaga.")} {t("O'lchovingiz faqat shu qurilmada saqlanadi.")}</p>}
          {adult && (
            <table className="size-table">
              <thead><tr><th>{t("Razmer")}</th><th>{t("Ko'krak")}</th><th>{t("Bel")}</th><th>{t("Son")}</th></tr></thead>
              <tbody>{WOMEN_SIZES.map((s) => <tr key={s.size}><th>{s.size}</th><td>{s.chest}</td><td>{s.waist}</td><td>{s.hips}</td></tr>)}</tbody>
            </table>
          )}
          {adult && <p className="muted">{t("O'lchamlar santimetrda.")}</p>}
        </Dialog>
      )}
    </>
  );
}
