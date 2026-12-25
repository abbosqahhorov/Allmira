import Link from "next/link";
import { DateInput } from "@/components/admin/date-input";
import { ActionForm } from "@/components/admin/form";
import { ACTION, ENTITY } from "@/lib/activity-names";
import { deviceName } from "@/lib/device";
import { ORDER_STATUS, STAFF_ROLE, tashkentDay, type OrderStatus, type StaffRole } from "@/lib/format";
import { ACTIVITY_PAGE, listActivity, staffResults } from "@/server/activity";
import type { Change } from "@/server/changes";
import { listStaff } from "@/server/people";
import { lastDays } from "@/server/reports";
import { requireStaff } from "@/server/session";
import { listSessions } from "@/server/staff-auth";
import { getT, type StaffT } from "@/server/staff-i18n";
import { closeSession } from "../../manage-actions";

export const generateMetadata = async () => ({ title: (await getT())("O'zgarishlar tarixi") });

/** Qatordagi yozuv shu sahifaga olib boradi */
const PATH: Record<string, string> = { order: "buyurtmalar", product: "tovarlar", receipt: "kirim", stock_count: "sanoq", exchange: "almashtirish", customer: "mijozlar", category: "kategoriyalar", collection: "toplamlar", look: "obrazlar" };

/** Yozuvdagi tushunarli qismlar. Qolgan texnik maydonlar ko'rsatilmaydi */
function describe(t: StaffT, details: unknown, entity: string) {
  const d = (details ?? {}) as Record<string, unknown>;
  const money = (v: unknown) => t.som(Number(v));
  if (entity === "order") return [t.say(ORDER_STATUS[d.status as OrderStatus]), d.note && t.say(String(d.note))].filter(Boolean).join(". ");
  return [
    // Sozlama, banner va shu kabilarning nomi dasturning o'z so'zi, tovar va mijoz nomi egasiniki
    d.name && (entity === "settings" ? t.say(String(d.name)) : String(d.name)), d.role && t.say(STAFF_ROLE[d.role as StaffRole]),
    d.products && [d.percent ? `${d.percent}%` : money(d.sum), d.up && t("qimmatroq"), t("{n} ta tovar", { n: Number(d.products) })].filter(Boolean).join(", "), d.names,
    d.price !== undefined && money(d.price), d.expected !== undefined && t("{som}dan {amount}", { som: money(d.expected), amount: money(d.amount) }),
    d.bonus !== undefined && t("{n} bonus", { n: `${Number(d.bonus) > 0 ? "+" : "−"}${Math.abs(Number(d.bonus)).toLocaleString("ru-RU")}` }), d.onHand !== undefined && t("endi {n} ta", { n: Number(d.onHand) }), d.note && t.say(String(d.note)), d.count !== undefined && t("{n} ta", { n: Number(d.count) }),
    d.orderId && t("buyurtma № {id}", { id: Number(d.orderId) }), d.device, d.ip && `IP ${d.ip}`,
  ].filter(Boolean).join(", ");
}

function Changes({ t, list }: { t: StaffT; list: Change[] }) {
  const show = (value: Change[1], kind: Change[3]) => value === null ? t("bo'sh") : typeof value === "boolean" ? (value ? t("Ha") : t("Yo'q")) : kind === "som" ? t.som(Number(value)) : kind === "word" ? t.say(String(value)) : String(value);
  const lines = list.map(([name, before, after, kind, of], i) => (
    <li key={i}>
      <b>{t.say(name)}{of && ` (${of})`}:</b> {kind === "image" ? (after ? t("yangi surat qo'yildi") : t("surat olib tashlandi")) : <><del>{show(before, kind)}</del> → <ins>{show(after, kind)}</ins></>}
    </li>
  ));
  return lines.length > 3
    ? <details className="changes"><summary className="link">{t("{n} ta o'zgarish", { n: lines.length })}</summary><ul>{lines}</ul></details>
    : <ul className="changes">{lines}</ul>;
}

const VIEWS = { "": "O'zgarishlar", kirishlar: "Kirishlar", xodimlar: "Xodimlar ishi" };
type Query = { bolim?: string; kim?: string; nima?: string; kun?: string; davr?: string; sahifa?: string };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Query> }) {
  const actor = await requireStaff("owner");
  const t = await getT();
  const query = await searchParams;
  const view = query.bolim && Object.hasOwn(VIEWS, query.bolim) ? query.bolim : "";
  return (
    <>
      <div className="page-head">
        <h1>{t("O'zgarishlar tarixi")}</h1>
        <nav className="segments" aria-label={t("Bo'lim")}>{Object.entries(VIEWS).map(([id, name]) => <Link key={id} href={id ? `?bolim=${id}` : "/boshqaruv/tarix"} aria-current={id === view ? "page" : undefined}>{t.say(name)}</Link>)}</nav>
      </div>
      {view === "xodimlar" ? <Results t={t} period={query.davr} /> : <Log t={t} query={query} signs={view === "kirishlar"} actorId={actor.id} />}
    </>
  );
}

async function Log({ t, query, signs, actorId }: { t: StaffT; query: Query; signs: boolean; actorId: number }) {
  const people = await listStaff();
  const staffId = people.find((p) => String(p.id) === query.kim)?.id;
  const entity = !signs && query.nima && Object.hasOwn(ENTITY, query.nima) ? query.nima : undefined;
  const day = query.kun && /^\d{4}-\d\d-\d\d$/.test(query.kun) && !Number.isNaN(Date.parse(query.kun)) ? query.kun : undefined;
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(query.sahifa)) || 1));
  const [{ rows, more }, sessions] = await Promise.all([listActivity({ staffId, entity, signs, day, page }), signs ? listSessions() : []]);
  const to = (n: number) => `?${new URLSearchParams({ ...(signs && { bolim: "kirishlar" }), ...(staffId && { kim: String(staffId) }), ...(entity && { nima: entity }), ...(day && { kun: day }), ...(n > 1 && { sahifa: String(n) }) })}`;
  return (
    <>
      {signs && (
        <section className="panel stack">
          <h2>{t("Hozir kirgan qurilmalar")}</h2>
          <div className="devices">
            {sessions.map((s) => (
              <div key={s.id}>
                <div><b>{s.name}{s.staffId === actorId && ` (${t("siz")})`}</b><span className="muted">{deviceName(s.userAgent) || t("Noma'lum qurilma")}. {t("{time} da kirgan", { time: t.dateTime(s.since) })}</span></div>
                <ActionForm action={closeSession.bind(null, s.id)}><button className="button soft small">{t("Chiqarish")}</button></ActionForm>
              </div>
            ))}
          </div>
          <p className="muted">{t("Tanimagan qurilmani ko'rsangiz, uni chiqaring va shu xodimga yangi parol bering.")}</p>
        </section>
      )}
      <section className="panel flush">
        <form className="filters-row">
          {signs && <input type="hidden" name="bolim" value="kirishlar" />}
          <label className="field"><span>{t("Kim")}</span><select name="kim" defaultValue={staffId ?? ""}><option value="">{t("Hamma")}</option>{people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}</select></label>
          {!signs && <label className="field"><span>{t("Nima")}</span><select name="nima" defaultValue={entity ?? ""}><option value="">{t("Hammasi")}</option>{Object.entries(ENTITY).map(([v, name]) => <option key={v} value={v}>{t.say(name)}</option>)}</select></label>}
          <label className="field"><span>{t("Qaysi kun")}</span><DateInput name="kun" defaultValue={day} max={tashkentDay()} /></label>
          <button className="button soft">{t("Ko'rsatish")}</button>
        </form>
        {rows.length ? (
          <table className="table cards">
            <thead><tr><th>{t("Qachon")}</th><th>{t("Kim")}</th><th>{t("Nima qildi")}</th><th>{signs ? t("Qurilma") : t("Tafsiloti")}</th></tr></thead>
            <tbody>{rows.map((r) => {
              const changes = (r.details as { changes?: Change[] } | null)?.changes;
              const text = describe(t, r.details, r.entity) || (r.entity in PATH ? `№ ${r.entityId}` : ""), link = r.entity in PATH && /^\d+$/.test(r.entityId) && !r.action.endsWith("_deleted");
              return (
                <tr key={r.id}>
                  <td className="nowrap">{t.dateTime(r.at)}</td>
                  <td data-label={t("Kim")}><b>{r.staff ?? t("Noma'lum")}</b></td>
                  <td data-label={t("Nima qildi")} className={r.action === "sign_in_failed" ? "minus" : undefined}>{r.entity === "order" ? t("Buyurtma № {id}", { id: r.entityId }) : t.say(ACTION[r.action] ?? r.action)}</td>
                  <td data-label={signs ? t("Qurilma") : t("Tafsiloti")}><div>{link ? <Link className="link" href={`/boshqaruv/${PATH[r.entity]}/${r.entityId}`}>{text}</Link> : text}{changes && <Changes t={t} list={changes} />}</div></td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <div className="empty"><b>{t("Bunday yozuv yo'q")}</b></div>}
      </section>
      {(page > 1 || more) && <div className="buttons">{page > 1 && <Link className="button soft" href={to(page - 1)}>{t("Yangiroqlari")}</Link>}{more && <Link className="button soft" href={to(page + 1)}>{t("Eskiroqlari")}</Link>}</div>}
      <p className="muted">{signs ? t("Qurilma nomini brauzerning o'zi aytadi, shuning uchun u taxminiy. IP manzil internetga qayerdan ulanganini bildiradi.") : t("Bu yozuvlarni boshqaruvdan o'zgartirib ham, o'chirib ham bo'lmaydi. Har sahifada {n} tadan yozuv.", { n: ACTIVITY_PAGE })}</p>
    </>
  );
}

const PERIODS = { "1": 1, "7": 7, "30": 30 };

async function Results({ t, period = "7" }: { t: StaffT; period?: string }) {
  const n = Object.hasOwn(PERIODS, period) ? PERIODS[period as keyof typeof PERIODS] : 7;
  const rows = await staffResults(lastDays(n));
  const columns = [["signIns", t("Kirgan")], ["orders", t("Buyurtma bilan ishlagan")], ["delivered", t("Topshirgan")], ["stock", t("Qoldiq amallari")], ["changes", t("O'zgarishlar")]] as const;
  return (
    <>
      <nav className="segments" aria-label={t("Davr")}>{Object.values(PERIODS).map((d) => <Link key={d} href={`?bolim=xodimlar&davr=${d}`} aria-current={d === n ? "page" : undefined}>{d === 1 ? t("Bugun") : t("{n} kun", { n: d })}</Link>)}</nav>
      <section className="panel flush">
        <table className="table cards">
          <thead><tr><th>{t("Xodim")}</th>{columns.map(([key, name]) => <th key={key} className="number">{name}</th>)}<th>{t("Oxirgi ishi")}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><b><Link href={`/boshqaruv/tarix?kim=${r.id}`}>{r.name}</Link></b><div className="muted">{t.say(STAFF_ROLE[r.role as StaffRole])}{!r.active && `, ${t("Kirishi yopiq")}`}</div></td>
              {columns.map(([key, name]) => <td key={key} data-label={name} className="number">{r[key]}</td>)}
              <td data-label={t("Oxirgi ishi")} className="nowrap">{r.last ? t.dateTime(r.last) : t("Hali yo'q")}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      <p className="muted">{t("Buyurtma bir necha marta o'zgartirilsa ham, bitta sanaladi. Xodim nomini bossangiz, nima qilgani birma-bir ochiladi.")}</p>
    </>
  );
}
