import { ActionForm } from "@/components/admin/form";
import { formatNumber } from "@/lib/format";
import { backupProblem, backupState, listBackups } from "@/server/backup";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { takeBackup } from "../../setup-actions";

export const generateMetadata = async () => ({ title: (await getT())("Zaxira nusxa") });
export const maxDuration = 300;

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default async function BackupPage() {
  const t = await getT();
  await requireStaff("owner");
  const [files, state, problem] = await Promise.all([listBackups(), backupState(), backupProblem()]);
  return (
    <>
      <div className="page-head"><h1>{t("Zaxira nusxa")}</h1>{state && <span className={`status ${problem ? "failed" : "active"}`}>{problem ? t.say(problem) : t("Joyida")}</span>}</div>
      <p className="muted">{t("Har kecha baza ma'lumotining nusxasi olinadi va qayta o'qib tekshiriladi. Oxirgi 14 kunniki va har oydan bittasi bir yil saqlanadi.")}</p>
      <div className="columns main-first">
        <section className="panel stack">
          <h2>{t("Nusxalar")}</h2>
          {files.length ? (
            <div className="scroll">
              <table className="table">
                <thead><tr><th>{t("Vaqt")}</th><th>{t("Hajmi")}</th><th /></tr></thead>
                <tbody>{files.map((f) => <tr key={f.name}><td>{t.dateTime(f.at)}</td><td>{size(f.size)}</td><td><a className="link" href={`/boshqaruv/zaxira-fayl/${f.name}`} download>{t("Yuklab olish")}</a></td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="muted">{t("Hali nusxa yo'q. Birinchisi bugun kechasi olinadi.")}</p>}
        </section>
        <section className="panel stack">
          <h2>{t("Hozir olish")}</h2>
          {state?.ok && <p>{t("Oxirgisi: {time}, {n} ta yozuv.", { time: t.dateTime(new Date(state.at)), n: formatNumber(state.rows ?? 0) })}</p>}
          <ActionForm action={takeBackup}><button className="button">{t("Zaxira nusxa olish")}</button></ActionForm>
          <p>{t("Oyda bir marta bittasini kompyuteringizga yuklab qo'ying. Faylda mijozlarning telefoni va manzili bor, uni hech kimga yubormang.")}</p>
          <p className="muted">{t("Nusxaga buyurtma, mijoz, tovar, narx, qoldiq va tarix kiradi. Yuklangan suratlar, Telegram kaliti va ochiq kirishlar kirmaydi.")}</p>
        </section>
      </div>
    </>
  );
}
