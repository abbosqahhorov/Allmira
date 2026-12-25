import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Stars } from "@/components/shop/stars";
import { formatPhone } from "@/lib/format";
import { countInquiries, listMessages, listQuestions, listRestock, listReviews } from "@/server/inquiries";
import { requireRight } from "@/server/session";
import { closeInquiry, decideReview, replyQuestion } from "../../inquiry-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Murojaatlar") });

const FIT = { small: "kichik keldi", true: "aynan mos", large: "katta keldi" };
const marksOf = (r: { quality: number | null; comfort: number | null; likePhoto: number | null }) => ([["Sifati", r.quality], ["Qulayligi", r.comfort], ["Suratga mosligi", r.likePhoto]] as const).filter(([, n]) => n !== null);
const REVIEW_STATUS = { pending: ["Yangi", "new"], published: ["Saytda", "active"], hidden: ["Yashirin", "cancelled"] } as const;
const Phone = ({ value }: { value: string }) => <a className="link" href={`tel:${value}`}>{formatPhone(value)}</a>;
const None = ({ children }: { children: string }) => <p className="panel muted">{children}</p>;

async function Questions() {
  const t = await getT();
  const rows = await listQuestions();
  if (!rows.length) return <None>{t("Hozircha savol yo'q.")}</None>;
  return rows.map(({ question: q, product, slug }) => (
    <section key={q.id} className="panel stack">
      <div className="page-head"><b>{q.question}</b><span className={`status ${q.answer ? "active" : "new"}`}>{q.answer ? t("Javob berilgan") : t("Yangi")}</span></div>
      <p className="muted"><Link className="link" href={`/tovar/${slug}`}>{product}</Link>, {t.dateTime(q.createdAt)}, <Phone value={q.customerPhone} /></p>
      <ActionForm action={replyQuestion.bind(null, q.id)}>
        <label className="field"><span>{t("Javob")}</span><textarea name="answer" rows={2} required maxLength={2000} defaultValue={q.answer ?? ""} /></label>
        <label className="check"><input type="checkbox" name="isPublic" defaultChecked={q.answer ? q.isPublic : true} /> {t("Tovar sahifasida ham ko'rinsin")}</label>
        <button className={`button ${q.answer ? "soft" : ""}`}>{q.answer ? t("O'zgartirish") : t("Javob berish")}</button>
      </ActionForm>
    </section>
  ));
}

async function Reviews() {
  const t = await getT();
  const rows = await listReviews();
  if (!rows.length) return <None>{t("Hozircha sharh yo'q. Xaridor tovarni olgandan keyin yoza oladi.")}</None>;
  return rows.map(({ review: r, product, slug }) => {
    const [status, tone] = REVIEW_STATUS[r.status];
    return (
      <section key={r.id} className="panel stack">
        <div className="page-head"><span><b>{r.customerName}</b> <Stars value={r.rating} /></span><span className={`status ${tone}`}>{status}</span></div>
        {r.text && <p>{r.text}</p>}
        {r.photos.length > 0 && <div className="review-shots">{r.photos.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><Image src={src} alt={t("Xaridor yuborgan surat")} width={144} height={180} /></a>)}</div>}
        <p className="muted">
          <Link className="link" href={`/tovar/${slug}`}>{product}</Link>{r.sizeLabel && `, ${r.sizeLabel}`}{r.fit && `, ${t.say(FIT[r.fit])}`}{marksOf(r).map(([name, n]) => `, ${t.say(name).toLowerCase()} ${n}/5`)}{r.recommend !== null && `, ${r.recommend ? t("tavsiya qiladi") : t("tavsiya qilmaydi")}`}{r.childAge !== null && `, ${t("bolasi {n} yoshda", { n: r.childAge })}`}{r.height !== null && `, ${r.height} ${t("sm")}`}{r.weight !== null && `, ${r.weight} ${t("kg")}`}, {t.dateTime(r.createdAt)}{r.isSample && `, ${t("namuna sharh")}`}
        </p>
        <ActionForm action={decideReview.bind(null, r.id)}>
          <label className="field"><span>{t("Do'kon javobi (ixtiyoriy)")}</span><textarea name="reply" rows={2} maxLength={1000} defaultValue={r.reply ?? ""} /></label>
          <div className="buttons">
            <button className="button" name="action" value="publish">{r.status === "published" ? t("Javobni saqlash") : t("Saytga chiqarish")}</button>
            {r.status !== "hidden" && <button className="button soft" name="action" value="hide">{t("Yashirish")}</button>}
          </div>
        </ActionForm>
      </section>
    );
  });
}

async function Messages() {
  const t = await getT();
  const rows = await listMessages();
  if (!rows.length) return <None>{t("Hozircha xabar yo'q.")}</None>;
  return rows.map((m) => (
    <section key={m.id} className="panel stack">
      <div className="page-head"><b>{m.name}</b><span className={`status ${m.handledAt ? "active" : "new"}`}>{m.handledAt ? t("Yopilgan") : m.kind === "job" ? t("Ish arizasi") : t("Xabar")}</span></div>
      {m.topic && <p>{t("Lavozim:")} <b>{t.say(m.topic)}</b></p>}
      {m.text && <p>{m.text}</p>}
      <p className="muted">{t.dateTime(m.createdAt)}, <Phone value={m.phone} /></p>
      {!m.handledAt && <ActionForm action={closeInquiry.bind(null, m.id)}><button className="button soft">{t("Javob berildi")}</button></ActionForm>}
    </section>
  ));
}

async function Restock({ owner }: { owner: boolean }) {
  const t = await getT();
  const rows = await listRestock();
  if (!rows.length) return <None>{t("Kelishini kutayotgan xaridor yo'q.")}</None>;
  return rows.map((r) => (
    <section key={r.variantId} className="panel stack">
      <div className="stock-head">
        {r.image ? <Image className="thumb" src={r.image} alt="" width={88} height={108} /> : <span className="thumb" />}
        <div><h2>{r.product}</h2><span className="muted">{r.label ?? t("Bitta variant")}</span></div>
        <span className={`status ${r.free > 0 ? "active" : ""}`}>{r.free > 0 ? t("{n} ta bor", { n: r.free }) : t("Hali yo'q")}</span>
      </div>
      <p><b>{t("{n} kishi kutmoqda.", { n: r.people.length })}</b> {t("Oxirgi so'rov: {day}", { day: t.dateTime(new Date(r.people[0]!.at)) })}</p>
      <div className="buttons">
        {owner && r.free <= 0 && <Link className="button" href={`/boshqaruv/kirim/yangi?variant=${r.variantId}`}>{t("Kirim qilish")}</Link>}
        <Link className="button soft" href={`/tovar/${r.slug}`}>{t("Tovarni ochish")}</Link>
      </div>
      <details open={r.free > 0}>
        <summary className="link">{t("Kutayotganlar raqami")}</summary>
        {r.people.map((p) => (
          <div key={p.id} className="sort-line">
            <span><Phone value={p.phone} /> <span className="muted">{t.dateTime(new Date(p.at))}</span></span>
            <ActionForm action={closeInquiry.bind(null, p.id)}><button className="button soft">{t("Xabar berildi")}</button></ActionForm>
          </div>
        ))}
      </details>
    </section>
  ));
}

const TABS = [
  ["savollar", "Savollar", "questions", Questions],
  ["sharhlar", "Sharhlar", "reviews", Reviews],
  ["xabarlar", "Xabarlar", "messages", Messages],
  ["razmer", "Razmer kutayotganlar", "restock", Restock],
] as const;

export default async function InquiriesPage({ searchParams }: { searchParams: Promise<{ tur?: string }> }) {
  const t = await getT();
  const actor = await requireRight("murojaatlar");
  const { tur } = await searchParams;
  const counts = await countInquiries();
  const [id, , , List] = TABS.find((x) => x[0] === tur) ?? TABS[0];
  return (
    <>
      <h1>{t("Murojaatlar")}</h1>
      <div className="subcategories">
        {TABS.map(([tab, name, key]) => <Link key={tab} href={`?tur=${tab}`} aria-current={tab === id ? "page" : undefined}>{t.say(name)}{counts[key] > 0 && ` (${counts[key]})`}</Link>)}
      </div>
      <div className="stack narrow"><List owner={actor.role === "owner"} /></div>
    </>
  );
}
