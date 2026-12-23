import Link from "next/link";
import { ImportForm } from "@/components/admin/import-form";
import { getStores } from "@/server/catalog";
import { importLists } from "@/server/import";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Excel'dan yuklash" };

export default async function ImportPage() {
  await requireStaff("owner");
  const [stores, lists] = await Promise.all([getStores(), importLists()]);
  return (
    <>
      <p><Link className="link" href="/boshqaruv/tovarlar">Tovarlar</Link></p>
      <h1>Excel'dan yuklash</h1>
      <ImportForm stores={stores.map(({ id, name }) => ({ id, name }))} lists={lists} />
    </>
  );
}
