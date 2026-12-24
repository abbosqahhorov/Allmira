import Link from "next/link";
import { formatDuration, formatMillion, formatNumber, weekday } from "@/lib/format";
import type { Column, Kind, Kpi, Table } from "@/server/analytics";
import type { Attention } from "@/server/attention";
import type { DaySales } from "@/server/reports";
import { Icon } from "../icon";
import { getT, type StaffT } from "@/server/staff-i18n";

/** Kunlik savdo ustunlari */
export async function DayBars({ days }: { days: DaySales[] }) {
  const t = await getT();
  return (
    <Bars days={days.map((d) => ({
      day: d.day, value: d.revenue, text: formatMillion(d.revenue), label: t("{day}: {sum} million so'm", { day: t.day(d.day), sum: formatMillion(d.revenue) }),
      title: t("{day}: {som}, {n} ta buyurtma", { day: t.day(d.day), som: t.som(d.revenue), n: d.orders }),
    }))} />
  );
}

/** Oxirgi ustun bugun */
export async function Bars({ days }: { days: { day: string; value: number; text: string; label: string; title?: string; /** Ustun ostidagi yozuv. Berilmasa, hafta kuni */ tick?: string }[] }) {
  const t = await getT();
  const top = Math.max(...days.map((d) => d.value), 1);
  const dense = days.length > 10;
  return (
    <div className={`bars ${dense ? "dense" : ""}`} role="img" aria-label={days.map((d) => d.label).join(", ")}>
      {days.map((d, i) => (
        <div key={d.day} title={d.title ?? d.label}>
          <b>{d.value > 0 && d.text}</b>
          <i style={{ height: `${Math.max(d.value > 0 ? 2 : 0.6, (d.value / top) * 76)}%` }} />
          <span>{d.tick ?? (i === days.length - 1 ? t("Bugun") : dense ? Number(d.day.slice(8)) : t.say(weekday(d.day)).slice(0, t.lang === "uz" ? 4 : 3))}</span>
        </div>
      ))}
    </div>
  );
}

export function Meter({ rows, unit = "", format = formatNumber, empty }: { rows: { name: string; value: number; href?: string; note?: string }[]; unit?: string; format?: (n: number) => string; empty: string }) {
  if (!rows.some((r) => r.value > 0)) return <p className="muted">{empty}</p>;
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <dl className="meter">
      {rows.map((r) => (
        <div key={r.name}>
          <dt>{r.href ? <Link href={r.href}>{r.name}</Link> : r.name}</dt>
          <dd><i style={{ width: `${Math.max(1.5, (Math.max(0, r.value) / top) * 100)}%` }} /><b>{format(r.value)}</b>{r.note && <small>{r.note}</small>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Hisobot qiymati ekranda qanday yoziladi. Excel'ga xom son ketadi */
export function shown(t: StaffT, value: string | number | null, kind: Kind) {
  if (value === null) return "–";
  if (typeof value === "string") return kind === "word" ? t.say(value) : value;
  switch (kind) {
    case "som": return t.som(value);
    case "percent": return `${value.toFixed(value !== 0 && Math.abs(value) < 10 ? 1 : 0).replace(".", ",")}%`;
    case "minutes": return t.say(formatDuration(value));
    case "days": return t("{n} kun", { n: value });
    default: return formatNumber(value);
  }
}

/** Ko'rsatkich va oldingi shuncha kunga nisbatan o'zgarishi */
export function Compared({ t, items }: { t: StaffT; items: Kpi[] }) {
  return (
    <div className="kpis wrap">{items.map((k) => {
      const now = k.value ?? 0, before = k.before ?? 0;
      // Foizning foizi chalkashtiradi: foizli ko'rsatkichda farqning o'zi yoziladi
      const change = k.before === undefined || k.before === null || k.value === null ? null : k.kind === "percent" ? now - before : before ? ((now - before) / Math.abs(before)) * 100 : null;
      const rounded = change === null ? 0 : Math.round(change);
      return (
        <div key={k.name}>
          <span>{t.say(k.name)}</span><b>{shown(t, k.value, k.kind)}</b>
          {k.before !== undefined && k.before !== null && (
            <small className="change">
              {change !== null && rounded !== 0 && <em className={rounded > 0 === !k.lessIsBetter ? "good" : "bad"}>{rounded > 0 ? "▲" : "▼"} {Math.abs(rounded)}%</em>} {t("oldin {value}", { value: shown(t, k.before, k.kind) })}
            </small>
          )}
          {k.note && <small>{t.say(k.note)}</small>}
        </div>
      );
    })}</div>
  );
}

/** Jadvalda birlik ustun nomida turadi, raqamlar tor joyga ham sig'adi */
const inTable = (t: StaffT, value: string | number | null, kind: Kind) => shown(t, value, kind === "som" ? "count" : kind);
const NUMERIC = (kind: Kind) => kind !== "text" && kind !== "word";
export const TABLE_ROWS = 15;

export function ReportTable({ t, table, wide }: { t: StaffT; table: Table; wide: boolean }) {
  const top = table.bar === undefined ? 0 : Math.max(...table.rows.map((r) => Number(r[table.bar!] ?? 0)), 1);
  const title = (c: Column) => t.say(c.name) + (c.kind === "som" ? `, ${t.say("so'm")}` : "");
  const row = (cells: Table["rows"][number], i: number) => {
    const link = table.links?.[i], name = shown(t, cells[0]!, table.columns[0]!.kind);
    return (
      <tr key={i}>{cells.map((c, j) => (
        <td key={j} data-label={j ? title(table.columns[j]!) : undefined} className={NUMERIC(table.columns[j]!.kind) ? `number ${typeof c === "number" && c < 0 ? "minus" : ""}` : undefined}>
          {j ? inTable(t, c, table.columns[j]!.kind) : <>{link ? <Link href={link}>{name}</Link> : <b>{name}</b>}{top > 0 && <i className="share" style={{ width: `${Math.max(0, (Number(cells[table.bar!] ?? 0) / top) * 100)}%` }} />}</>}
        </td>
      ))}</tr>
    );
  };
  return (
    <section className={`panel ${wide ? "whole" : ""}`}>
      <h2>{t.say(table.title)}</h2>
      {table.note && <p className="muted">{t.say(table.note)}</p>}
      {table.rows.length ? (
        <div className="scroll"><table className="table flat cards report">
          <thead><tr>{table.columns.map((c) => <th key={c.name} className={NUMERIC(c.kind) ? "number" : undefined}>{title(c)}</th>)}</tr></thead>
          <tbody>{table.rows.slice(0, TABLE_ROWS).map(row)}</tbody>
        </table></div>
      ) : <p className="muted">{t.say(table.empty)}</p>}
      {table.rows.length > TABLE_ROWS && <p className="muted">{t("Yana {n} ta qator Excel faylida.", { n: table.rows.length - TABLE_ROWS })}</p>}
    </section>
  );
}

export const Kpis = ({ items }: { items: { name: string; value: string; note: string; bad?: boolean }[] }) => (
  <div className="kpis">{items.map((k) => <div key={k.name} className={k.bad ? "bad" : undefined}><span>{k.name}</span><b>{k.value}</b><small>{k.note}</small></div>)}</div>
);

export async function AttentionList({ items }: { items: Attention[] }) {
  const t = await getT();
  return (
    <ul className="attention">
      {items.map((a) => (
        <li key={a.href + a.title}><Link href={a.href} className={a.urgent ? "urgent" : undefined}><Icon name={a.icon} /><span><b>{t.say(a.title)}</b>{t.say(a.text)}</span><Icon name="right" /></Link></li>
      ))}
    </ul>
  );
}
