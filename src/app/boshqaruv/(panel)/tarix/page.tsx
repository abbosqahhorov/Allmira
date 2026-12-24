import { formatDateTime, formatNumber, STAFF_ROLE, type StaffRole } from "@/lib/format";
import { listAudit, listStaff } from "@/server/people";
import { requireStaff } from "@/server/session";

export const metadata = { title: "O'zgarishlar tarixi" };

const ACTION: Record<string, string> = {
  sign_in: "Boshqaruvga kirdi", password_changed: "Parolini almashtirdi", password_reset: "Xodimga yangi parol berdi",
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
  supplier_saved: "Yetkazib beruvchini saqladi", look_saved: "Obrazni saqladi", look_deleted: "Obrazni o'chirdi", late_saved: "Kechikish chegarasini o'zgartirdi", page_saved: "Sayt matnini o'zgartirdi", page_reset: "Sayt matnini asl holiga qaytardi",
  zone_saved: "Yetkazish hududini saqladi", category_saved: "Kategoriyani saqladi", translations_saved: "Tarjimalarni saqladi", search_codes_saved: "Google va Yandex kodlarini saqladi", category_created: "Kategoriya qo'shdi",
};
const ENTITY = { product: "Tovar", variant: "Qoldiq", staff: "Xodim", kirish: "Boshqaruvga kirishlar", exchange: "Almashtirish", discount: "Chegirma", stores: "Do'kon", zone: "Hudud" };

/** Yozuvdagi tushunarli qismlar. Qolgan texnik maydonlar ko'rsatilmaydi */
function describe(details: unknown, entity: string, id: string) {
  const d = (details ?? {}) as Record<string, unknown>;
  const money = (v: unknown) => `${formatNumber(Number(v))} so'm`;
  return [
    d.name, d.role && STAFF_ROLE[d.role as StaffRole], d.products && `${d.percent ? `${d.percent}%` : money(d.sum)}${d.up ? " qimmatroq" : ""}, ${d.products} ta tovar`,
    d.price !== undefined && money(d.price), d.expected !== undefined ? `${money(d.expected)}dan ${money(d.amount)}` : null,
    d.onHand !== undefined && `endi ${d.onHand} ta`, d.note, d.count && `${d.count} ta`, d.orderId && `buyurtma № ${d.orderId}`,
  ].filter(Boolean).join(", ") || (entity === "product" ? `№ ${id}` : "");
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ kim?: string; nima?: string }> }) {
  await requireStaff("owner");
  const { kim, nima } = await searchParams;
  const people = await listStaff();
  const staffId = people.find((p) => String(p.id) === kim)?.id;
  const entity = nima && nima in ENTITY ? nima : undefined;
  const rows = await listAudit({ staffId, entity: entity === "kirish" ? "staff" : entity, signIns: entity === "kirish" });
  return (
    <>
      <h1>O'zgarishlar tarixi</h1>
      <section className="panel flush">
        <form className="filters-row">
          <label className="field"><span>Kim</span><select name="kim" defaultValue={staffId ?? ""}><option value="">Hamma</option>{people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}</select></label>
          <label className="field"><span>Nima</span><select name="nima" defaultValue={entity ?? ""}><option value="">Hammasi</option>{Object.entries(ENTITY).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
          <button className="button soft">Ko'rsatish</button>
        </form>
        {rows.length ? (
          <table className="table cards">
            <thead><tr><th>Qachon</th><th>Kim</th><th>Nima qildi</th><th>Tafsiloti</th></tr></thead>
            <tbody>{rows.map(({ log, staff }) => <tr key={log.id}><td className="nowrap">{formatDateTime(log.createdAt)}</td><td data-label="Kim"><b>{staff ?? "Tizim"}</b></td><td data-label="Nima qildi">{ACTION[log.action] ?? log.action}</td><td data-label="Tafsiloti">{describe(log.details, log.entity, log.entityId)}</td></tr>)}</tbody>
          </table>
        ) : <div className="empty"><b>Bunday yozuv yo'q</b></div>}
      </section>
      <p className="muted">Buyurtma holatlari har buyurtmaning o'zida, narxlar tarixi tovar sahifasida. Bu yozuvlarni o'chirib bo'lmaydi.</p>
    </>
  );
}
