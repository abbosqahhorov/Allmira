import writeXlsxFile from "write-excel-file/universal-single-thread";
import { previous, type Column, type Kind, type Section } from "./analytics";
import type { Period } from "./reports";
import type { StaffT } from "./staff-i18n";

type Cell = { value: string | number; fontWeight?: "bold"; format?: string } | null;

const FORMAT: Partial<Record<Kind, string>> = { som: "#,##0", count: "#,##0", minutes: "#,##0", days: "#,##0", percent: "0.0%" };
/** Birlik ustun nomida turadi, katakda faqat son: Excel'da qo'shsa va saralasa bo'ladi */
const UNIT: Partial<Record<Kind, string>> = { som: "so'm", minutes: "daqiqa", days: "kun" };

/** Har jadval alohida varaqda, birinchi varaqda asosiy ko'rsatkichlar */
export async function reportFile(t: StaffT, period: Period, sections: (Section & { name: string })[]) {
  const bold = (value: string): Cell => ({ value, fontWeight: "bold" });
  const cell = (value: string | number | null, kind: Kind): Cell =>
    value === null ? null : typeof value === "string" ? { value: kind === "word" ? t.say(value) : value } : { value: kind === "percent" ? value / 100 : value, format: FORMAT[kind] };
  const head = (c: Column) => bold(t.say(c.name) + (UNIT[c.kind] ? `, ${t.say(UNIT[c.kind]!)}` : ""));
  const used = new Set<string>();
  // Excel varaq nomida 31 belgidan ko'pini va []:*?/\\ belgilarini olmaydi
  const sheetName = (name: string) => {
    const base = name.replace(/[[\]:*?/\\]/g, " ").trim();
    let made = base.slice(0, 31);
    for (let i = 2; used.has(made.toLowerCase()); i++) made = `${base.slice(0, 28)} ${i}`;
    used.add(made.toLowerCase());
    return made;
  };
  const sheet = (name: string, data: Cell[][]) => ({ sheet: sheetName(name), data, columns: (data.find((r) => r.length > 1) ?? [null]).map((_, i) => ({ width: i ? 20 : 40 })) });
  const before = previous(period);
  const kpis = sections.flatMap((s) => s.kpis.map((k) => [{ value: t.say(s.name) }, { value: t.say(k.name) + (UNIT[k.kind] ? `, ${t.say(UNIT[k.kind]!)}` : "") }, cell(k.value, k.kind), cell(k.before ?? null, k.kind)] as Cell[]));
  const sheets = [
    sheet(t("Asosiy ko'rsatkichlar"), [[bold(t("Bo'lim")), bold(t("Ko'rsatkich")), bold(`${period.from} – ${period.to}`), bold(`${before.from} – ${before.to}`)], ...kpis]),
    ...sections.flatMap((s) => [
      ...(s.days ? [sheet(t("Kunlar"), [[bold(t("Kun")), bold(t.say("Buyurtmalar")), ...["Savdo", "Olingan narxi", "Foyda"].map((n) => head({ name: n, kind: "som" }))],
        ...s.days.map((d) => [{ value: d.day }, cell(d.orders, "count"), cell(d.revenue, "som"), cell(d.cost, "som"), cell(d.revenue - d.cost, "som")])])] : []),
      ...s.tables.map((table) => sheet(t.say(table.title), [table.columns.map(head), ...table.rows.map((r) => r.map((c, i) => cell(c, table.columns[i]!.kind)))])),
    ]),
  ];
  return writeXlsxFile(sheets).toArrayBuffer();
}
