import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Stars } from "@/components/shop/stars";
import { formatDateTime, formatPhone } from "@/lib/format";
import { countInquiries, listMessages, listQuestions, listRestock, listReviews } from "@/server/inquiries";
import { requireStaff } from "@/server/session";
import { closeInquiry, decideReview, replyQuestion } from "../../inquiry-actions";

export const metadata = { title: "Murojaatlar" };

const FIT = { small: "kichik keldi", true: "aynan mos", large: "katta keldi" };
const REVIEW_STATUS = { pending: ["Yangi", "new"], published: ["Saytda", "active"], hidden: ["Yashirin", "cancelled"] } as const;
const Phone = ({ value }: { value: string }) => <a className="link" href={`tel:${value}`}>{formatPhone(value)}</a>;
const None = ({ children }: { children: string }) => <p className="panel muted">{children}</p>;

async function Questions() {
  const rows = await listQuestions();
  if (!rows.length) return <None>Hozircha savol yo'q.</None>;
  return rows.map(({ question: q, product, slug }) => (
    <section key={q.id} className="panel stack">
      <div className="page-head"><b>{q.question}</b><span className={`status ${q.answer ? "active" : "new"}`}>{q.answer ? "Javob berilgan" : "Yangi"}</span></div>
      <p className="muted"><Link className="link" href={`/tovar/${slug}`}>{product}</Link>, {formatDateTime(q.createdAt)}, <Phone value={q.customerPhone} /></p>
      <ActionForm action={replyQuestion.bind(null, q.id)}>
        <label className="field"><span>Javob</span><textarea name="answer" rows={2} required maxLength={2000} defaultValue={q.answer ?? ""} /></label>
        <label className="check"><input type="checkbox" name="isPublic" defaultChecked={q.answer ? q.isPublic : true} /> Tovar sahifasida ham ko'rinsin</label>
        <button className={`button ${q.answer ? "soft" : ""}`}>{q.answer ? "O'zgartirish" : "Javob berish"}</button>
      </ActionForm>
    </section>
  ));
}

async function Reviews() {
  const rows = await listReviews();
  if (!rows.length) return <None>Hozircha sharh yo'q. Xaridor tovarni olgandan keyin yoza oladi.</None>;
  return rows.map(({ review: r, product, slug }) => {
    const [status, tone] = REVIEW_STATUS[r.status];
    return (
      <section key={r.id} className="panel stack">
        <div className="page-head"><span><b>{r.customerName}</b> <Stars value={r.rating} /></span><span className={`status ${tone}`}>{status}</span></div>
        <p>{r.text}</p>
        <p className="muted">
          <Link className="link" href={`/tovar/${slug}`}>{product}</Link>{r.sizeLabel && `, ${r.sizeLabel}`}{r.fit && `, ${FIT[r.fit]}`}, {formatDateTime(r.createdAt)}{r.isSample && ", namuna sharh"}
        </p>
        <ActionForm action={decideReview.bind(null, r.id)}>
          <label className="field"><span>Do'kon javobi (ixtiyoriy)</span><textarea name="reply" rows={2} maxLength={1000} defaultValue={r.reply ?? ""} /></label>
          <div className="buttons">
            <button className="button" name="action" value="publish">{r.status === "published" ? "Javobni saqlash" : "Saytga chiqarish"}</button>
            {r.status !== "hidden" && <button className="button soft" name="action" value="hide">Yashirish</button>}
          </div>
        </ActionForm>
      </section>
    );
  });
}

async function Messages() {
  const rows = await listMessages();
  if (!rows.length) return <None>Hozircha xabar yo'q.</None>;
  return rows.map((m) => (
    <section key={m.id} className="panel stack">
      <div className="page-head"><b>{m.name}</b><span className={`status ${m.handledAt ? "active" : "new"}`}>{m.handledAt ? "Yopilgan" : m.kind === "job" ? "Ish arizasi" : "Xabar"}</span></div>
      {m.topic && <p>Lavozim: <b>{m.topic}</b></p>}
      {m.text && <p>{m.text}</p>}
      <p className="muted">{formatDateTime(m.createdAt)}, <Phone value={m.phone} /></p>
      {!m.handledAt && <ActionForm action={closeInquiry.bind(null, m.id)}><button className="button soft">Javob berildi</button></ActionForm>}
    </section>
  ));
}

async function Restock({ owner }: { owner: boolean }) {
  const rows = await listRestock();
  if (!rows.length) return <None>Kelishini kutayotgan xaridor yo'q.</None>;
  return rows.map((r) => (
    <section key={r.variantId} className="panel stack">
      <div className="stock-head">
        {r.image ? <Image className="thumb" src={r.image} alt="" width={88} height={108} /> : <span className="thumb" />}
        <div><h2>{r.product}</h2><span className="muted">{r.label ?? "Bitta variant"}</span></div>
        <span className={`status ${r.free > 0 ? "active" : ""}`}>{r.free > 0 ? `${r.free} ta bor` : "Hali yo'q"}</span>
      </div>
      <p><b>{r.people.length} kishi kutmoqda.</b> Oxirgi so'rov: {formatDateTime(new Date(r.people[0]!.at))}</p>
      <div className="buttons">
        {owner && r.free <= 0 && <Link className="button" href={`/boshqaruv/kirim/yangi?variant=${r.variantId}`}>Kirim qilish</Link>}
        <Link className="button soft" href={`/tovar/${r.slug}`}>Tovarni ochish</Link>
      </div>
      <details open={r.free > 0}>
        <summary className="link">Kutayotganlar raqami</summary>
        {r.people.map((p) => (
          <div key={p.id} className="sort-line">
            <span><Phone value={p.phone} /> <span className="muted">{formatDateTime(new Date(p.at))}</span></span>
            <ActionForm action={closeInquiry.bind(null, p.id)}><button className="button soft">Xabar berildi</button></ActionForm>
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
  const actor = await requireStaff("owner", "operator");
  const { tur } = await searchParams;
  const counts = await countInquiries();
  const [id, , , List] = TABS.find((t) => t[0] === tur) ?? TABS[0];
  return (
    <>
      <h1>Murojaatlar</h1>
      <div className="subcategories">
        {TABS.map(([tab, name, key]) => <Link key={tab} href={`?tur=${tab}`} aria-current={tab === id ? "page" : undefined}>{name}{counts[key] > 0 && ` (${counts[key]})`}</Link>)}
      </div>
      <div className="stack narrow"><List owner={actor.role === "owner"} /></div>
    </>
  );
}
