import Link from "next/link";
import { ImportForm } from "@/components/admin/import-form";
import { getStores } from "@/server/catalog";
import { importLists } from "@/server/import";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Excel'dan yuklash") });

export default async function ImportPage() {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const [stores, lists] = await Promise.all([getStores(), importLists()]);
  return (
    <>
      <p><Link className="link" href="/boshqaruv/tovarlar">{t("Tovarlar")}</Link></p>
      <h1>{t("Excel'dan yuklash")}</h1>
      <ImportForm stores={stores.map(({ id, name }) => ({ id, name }))} lists={lists} />
    </>
  );
}
