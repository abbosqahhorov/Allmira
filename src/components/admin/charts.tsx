import Link from "next/link";
import { formatMillion, formatNumber, formatSom, weekday, formatDay } from "@/lib/format";
import type { Attention } from "@/server/attention";
import type { DaySales } from "@/server/reports";
import { Icon } from "../icon";

/** Kunlik savdo ustunlari. Oxirgi ustun bugun */
export function DayBars({ days }: { days: DaySales[] }) {
  const top = Math.max(...days.map((d) => d.revenue), 1);
  const dense = days.length > 10;
  return (
    <div className={`bars ${dense ? "dense" : ""}`} role="img" aria-label={days.map((d) => `${formatDay(d.day)}: ${formatMillion(d.revenue)} million so'm`).join(", ")}>
      {days.map((d, i) => (
        <div key={d.day} title={`${formatDay(d.day)}: ${formatSom(d.revenue)}, ${d.orders} ta buyurtma`}>
          <b>{d.revenue > 0 && formatMillion(d.revenue)}</b>
          <i style={{ height: `${Math.max(d.revenue > 0 ? 2 : 0.6, (d.revenue / top) * 76)}%` }} />
          <span>{i === days.length - 1 ? "Bugun" : dense ? Number(d.day.slice(8)) : weekday(d.day).slice(0, 4)}</span>
        </div>
      ))}
    </div>
  );
}

export function Meter({ rows, unit = "", format = formatNumber, empty }: { rows: { name: string; value: number; href?: string }[]; unit?: string; format?: (n: number) => string; empty: string }) {
  if (!rows.some((r) => r.value > 0)) return <p className="muted">{empty}</p>;
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <dl className="meter">
      {rows.map((r) => (
        <div key={r.name}>
          <dt>{r.href ? <Link href={r.href}>{r.name}</Link> : r.name}</dt>
          <dd><i style={{ width: `${Math.max(1.5, (Math.max(0, r.value) / top) * 100)}%` }} /><b>{format(r.value)}{unit}</b></dd>
        </div>
      ))}
    </dl>
  );
}

export const Kpis = ({ items }: { items: { name: string; value: string; note: string; bad?: boolean }[] }) => (
  <div className="kpis">{items.map((k) => <div key={k.name} className={k.bad ? "bad" : undefined}><span>{k.name}</span><b>{k.value}</b><small>{k.note}</small></div>)}</div>
);

export const AttentionList = ({ items }: { items: Attention[] }) => (
  <ul className="attention">
    {items.map((a) => (
      <li key={a.href + a.title}><Link href={a.href} className={a.urgent ? "urgent" : undefined}><Icon name={a.icon} /><span><b>{a.title}</b>{a.text}</span><Icon name="right" /></Link></li>
    ))}
  </ul>
);
