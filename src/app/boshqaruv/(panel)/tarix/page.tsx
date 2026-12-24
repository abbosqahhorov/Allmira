import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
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

const ACTION: Record<string, string> = {
  sign_in: "Boshqaruvga kirdi", password_changed: "Parolini almashtirdi", evening_on: "Kechki hisobotni Telegram'iga uladi", evening_off: "Kechki hisobotni to'xtatdi", second_on: "Kirishda ikkinchi kodni yoqdi", second_off: "Kirishda ikkinchi kodni o'chirdi", second_dropped: "Xodimning ikkinchi kodini o'chirdi", password_reset: "Xodimga yangi parol berdi",
  staff_created: "Xodim qo'shdi", staff_updated: "Xodimni o'zgartirdi", staff_closed: "Xodimning kirishini yopdi", staff_opened: "Xodimning kirishini ochdi",
  product_created: "Tovar ochdi", products_imported: "Excel'dan tovar yukladi", barcodes_assigned: "Shtrix-kod berdi", product_updated: "Tovarni o'zgartirdi", product_active: "Tovarni saytga chiqardi", product_hidden: "Tovarni yashirdi",
  photos_added: "Surat yukladi", photo_removed: "Suratni olib tashladi", stock_corrected: "Qoldiqni qo'lda tuzatdi", discount_set: "Chegirma qo'ydi", discount_removed: "Chegirmani olib tashladi",
  exchange_completed: "Almashtirishni yopdi", cash_accepted: "Kuryerdan pul oldi", inquiry_handled: "Murojaatni yopdi", contacts_saved: "Aloqani o'zgartirdi", store_saved: "Do'konni o'zgartirdi",
  banner_saved: "Bannerni saqladi", banner_shown: "Bannerni saytga chiqardi", banner_hidden: "Bannerni yashirdi", collection_saved: "To'plamni saqladi", ad_created: "Reklama havolasi ochdi",
  question_answered: "Savolga javob berdi", review_moderated: "Fikrni ko'rib chiqdi", receipt_created: "Kirim qildi", count_approved: "Sanoqni tasdiqladi",
  transfer_cancelled: "Ko'chirishni bekor qildi", transfer_missing: "Ko'chirishda kam chiqdi", product_draft: "Tovarni qoralamaga qaytardi",
  telegram_connected: "Telegram botni uladi", telegram_disconnected: "Telegram botni uzdi", telegram_group_set: "Telegram guruhini tanladi",
  look_changed: "Sayt ko'rinishini o'zgartirdi", prices_changed: "Asosiy narxni o'zgartirdi", variants_added: "Yangi rang yoki razmer qo'shdi", variant_shown: "Variantni qayta chiqardi", variant_hidden: "Variantni yashirdi",
  attribute_saved: "Xususiyatlar ro'yxatini o'zgartirdi", attribute_value_deleted: "Ro'yxatdan qiymat o'chirdi", brand_saved: "Brendni saqladi", brand_deleted: "Brendni o'chirdi",
  supplier_saved: "Yetkazib beruvchini saqladi", look_saved: "Obrazni saqladi", look_deleted: "Obrazni o'chirdi", backup_made: "Zaxira nusxa oldi", backup_downloaded: "Zaxira nusxani yuklab oldi", site_closed: "Saytni texnik ishlar uchun yopdi", site_opened: "Saytni ochdi", late_saved: "Kechikish chegarasini o'zgartirdi", page_saved: "Sayt matnini o'zgartirdi", page_reset: "Sayt matnini asl holiga qaytardi",
  zone_saved: "Yetkazish hududini saqladi", category_saved: "Kategoriyani saqladi", translations_saved: "Tarjimalarni saqladi", search_codes_saved: "Google va Yandex kodlarini saqladi", category_created: "Kategoriya qo'shdi",
  sign_in_failed: "Kira olmadi", sign_out: "Chiqdi", session_closed: "Qurilmani chiqardi", customer_note_saved: "Mijozga izoh yozdi", ad_saved: "Reklama havolasini o'zgartirdi",
  transfer_sent: "Boshqa do'konga jo'natdi", transfer_received: "Ko'chirilgan tovarni qabul qildi", count_started: "Sanoq boshladi", count_submitted: "Sanoqni tasdiqlashga yubordi",
  exchange_approved: "Almashtirishga ruxsat berdi", exchange_rejected: "Almashtirishni rad etdi", collection_product_added: "To'plamga tovar qo'shdi", collection_product_removed: "To'plamdan tovar oldi",
};
const ENTITY = {
  order: "Buyurtma", product: "Tovar", variant: "Qoldiq", receipt: "Kirim", transfer: "Ko'chirish", stock_count: "Sanoq", exchange: "Almashtirish", discount: "Narx va chegirma", category: "Kategoriya",
  staff: "Xodim", customer: "Mijoz", banner: "Banner", collection: "To'plam", look: "Obraz", settings: "Sozlamalar", translations: "Tarjimalar", stores: "Do'kon", zone: "Hudud", ad: "Reklama",
};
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
    d.onHand !== undefined && t("endi {n} ta", { n: Number(d.onHand) }), d.note && t.say(String(d.note)), d.count !== undefined && t("{n} ta", { n: Number(d.count) }),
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
          <label className="field"><span>{t("Qaysi kun")}</span><input type="date" name="kun" defaultValue={day} max={tashkentDay()} /></label>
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
