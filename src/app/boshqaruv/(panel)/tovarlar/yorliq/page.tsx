import Link from "next/link";
import { giveBarcodes } from "@/app/boshqaruv/import-actions";
import { ActionForm } from "@/components/admin/form";
import { LabelSheet } from "@/components/admin/label-sheet";
import { listLabels, MAX_LABEL_PRODUCTS } from "@/server/labels";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Yorliq chop etish" };

export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ tovar?: string }> }) {
  await requireStaff("owner");
  const { tovar } = await searchParams;
  const asked = [...new Set(String(tovar ?? "").split(",").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0 && n < 2 ** 31))];
  const ids = asked.slice(0, MAX_LABEL_PRODUCTS);
  const labels = await listLabels(ids);
  const missing = labels.filter((l) => !l.barcode).length;
  return (
    <>
      <p><Link className="link" href="/boshqaruv/tovarlar">Tovarlar</Link></p>
      <h1>Yorliq chop etish</h1>
      {asked.length > ids.length && <p className="notice bad">Bir martada {MAX_LABEL_PRODUCTS} tagacha tovar chiqariladi. Qolgan {asked.length - ids.length} tasini keyin tanlang.</p>}
      {missing > 0 && (
        <section className="panel stack">
          <h2>{missing} ta razmerning shtrix-kodi yo'q</h2>
          <p>Zavod yorlig'ida kod bo'lsa, uni tovar sahifasida yozing. Bo'lmasa, do'konning o'z kodini berish mumkin.</p>
          <ActionForm action={giveBarcodes.bind(null, ids)}><button className="button soft">O'z kodimizni berish</button></ActionForm>
        </section>
      )}
      {labels.length
        ? <LabelSheet labels={labels} />
        : <div className="empty"><b>Tovar tanlanmagan</b><p>Tovarlar ro'yxatida keraklilarini belgilab, "Yorliq chop etish"ni bosing.</p><Link className="button" href="/boshqaruv/tovarlar">Tovarlarga o'tish</Link></div>}
    </>
  );
}
