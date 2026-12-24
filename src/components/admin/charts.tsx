import Link from "next/link";
import { formatMillion, formatNumber, weekday } from "@/lib/format";
import type { Attention } from "@/server/attention";
import type { DaySales } from "@/server/reports";
import { Icon } from "../icon";
import { getT } from "@/server/staff-i18n";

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
export async function Bars({ days }: { days: { day: string; value: number; text: string; label: string; title?: string }[] }) {
  const t = await getT();
  const top = Math.max(...days.map((d) => d.value), 1);
  const dense = days.length > 10;
  return (
    <div className={`bars ${dense ? "dense" : ""}`} role="img" aria-label={days.map((d) => d.label).join(", ")}>
      {days.map((d, i) => (
        <div key={d.day} title={d.title ?? d.label}>
          <b>{d.value > 0 && d.text}</b>
          <i style={{ height: `${Math.max(d.value > 0 ? 2 : 0.6, (d.value / top) * 76)}%` }} />
          <span>{i === days.length - 1 ? t("Bugun") : dense ? Number(d.day.slice(8)) : t.say(weekday(d.day)).slice(0, 4)}</span>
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
