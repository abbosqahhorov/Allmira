import Link from "next/link";
import { giveBarcodes } from "@/app/boshqaruv/import-actions";
import { ActionForm } from "@/components/admin/form";
import { LabelSheet } from "@/components/admin/label-sheet";
import { listLabels, MAX_LABEL_PRODUCTS } from "@/server/labels";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yorliq chop etish") });

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ tovar?: string }> }) {
  const t = await getT();
  await requireRight("tovar_korish");
  const { tovar } = await searchParams;
  const asked = [...new Set(String(tovar ?? "").split(",").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0 && n < 2 ** 31))];
  const ids = asked.slice(0, MAX_LABEL_PRODUCTS);
  const labels = await listLabels(ids);
  const missing = labels.filter((l) => !l.barcode).length;
  return (
    <>
      <p><Link className="link" href="/boshqaruv/tovarlar">{t("Tovarlar")}</Link></p>
      <h1>{t("Yorliq chop etish")}</h1>
      {asked.length > ids.length && <p className="notice bad">{t("Bir martada {max} tagacha tovar chiqariladi. Qolgan {n} tasini keyin tanlang.", { max: MAX_LABEL_PRODUCTS, n: asked.length - ids.length })}</p>}
      {missing > 0 && (
        <section className="panel stack">
          <h2>{t("{n} ta razmerning shtrix-kodi yo'q", { n: missing })}</h2>
          <p>{t("Zavod yorlig'ida kod bo'lsa, uni tovar sahifasida yozing. Bo'lmasa, do'konning o'z kodini berish mumkin.")}</p>
          <ActionForm action={giveBarcodes.bind(null, ids)}><button className="button soft">{t("O'z kodimizni berish")}</button></ActionForm>
        </section>
      )}
      {labels.length
        ? <LabelSheet labels={labels} />
        : <div className="empty"><b>{t("Tovar tanlanmagan")}</b><p>{t("Tovarlar ro'yxatida keraklilarini belgilab, \"Yorliq chop etish\"ni bosing.")}</p><Link className="button" href="/boshqaruv/tovarlar">{t("Tovarlarga o'tish")}</Link></div>}
    </>
  );
}
