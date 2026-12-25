import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { listSearchWords, missedQueries } from "@/server/search";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { dropSearchWords, editSearchWords } from "../../setup-actions";

export const generateMetadata = async () => ({ title: (await getT())("Qidiruv lug'ati") });

export default async function SearchWordsPage({ searchParams }: { searchParams: Promise<{ soz?: string }> }) {
  const [t, { soz }] = await Promise.all([getT(), searchParams, requireRight("sayt")]);
  const [rows, missed] = await Promise.all([listSearchWords(), missedQueries()]);
  const start = String(soz ?? "").slice(0, 40);
  return (
    <>
      <div className="page-head"><h1>{t("Qidiruv lug'ati")}</h1></div>
      <div className="halves">
        <section className="panel stack">
          <h2>{t("Bir ma'nodagi so'zlar")}</h2>
          <p>{t("Xaridorlar bitta narsani har xil ataydi. Shu so'zlarni bir qatorga yozsangiz, qaysi biri qidirilsa ham tovar topiladi.")}</p>
          <ActionForm key={start} action={editSearchWords.bind(null, null)} resetOnOk>
            <label className="field"><span>{t("So'zlar, vergul bilan")}</span><textarea name="words" rows={2} required maxLength={900} defaultValue={start && `${start}, `} placeholder={t("Masalan: dublyonka, po'stin, дублёнка")} /></label>
            <button className="button">{t("Qo'shish")}</button>
          </ActionForm>
          <p className="muted">{t("Kirill va lotin, imlo xatosi, -lar va -ni kabi qo'shimchalar, ruscha va inglizcha asosiy kiyim nomlarini qidiruvning o'zi tushunadi. Ularni yozish shart emas.")}</p>
        </section>
        <section className="panel stack">
          <h2>{t("Topilmagan qidiruvlar")}</h2>
          <p className="muted">{t("Oxirgi 30 kunda xaridorlar shularni qidirib, mos tovar topmagan. Bosing: boshqa nomi bo'lsa, yoniga yozasiz.")}</p>
          {missed.length
            ? <div className="pills">{missed.map((m) => <Link key={m.query} href={`/boshqaruv/qidiruv-sozlari?soz=${encodeURIComponent(m.query)}`}>{m.query} <small>{t("{n} marta", { n: m.times })}</small></Link>)}</div>
            : <p>{t("Hozircha hammasi topilgan.")}</p>}
        </section>
      </div>
      {rows.map((r) => (
        <section key={r.id} className="panel">
          <ActionForm action={editSearchWords.bind(null, r.id)}>
            <div className="inline">
              <label className="field grow"><span>{t("So'zlar, vergul bilan")}</span><input name="words" required maxLength={900} defaultValue={r.words.join(", ")} /></label>
              <button className="button soft">{t("Saqlash")}</button>
            </div>
          </ActionForm>
          <ActionForm action={dropSearchWords.bind(null, r.id)}><button className="link danger">{t("O'chirish")}</button></ActionForm>
        </section>
      ))}
    </>
  );
}
