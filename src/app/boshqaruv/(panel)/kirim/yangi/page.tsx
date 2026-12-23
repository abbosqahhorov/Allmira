import Link from "next/link";
import { ReceiptForm } from "@/components/admin/receipt-form";
import { tashkentDay } from "@/lib/format";
import { listVariants } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { listSuppliers } from "@/server/suppliers";

export const metadata = { title: "Yangi kirim" };

export default async function NewReceiptPage({ searchParams }: { searchParams: Promise<{ variant?: string }> }) {
  await requireStaff("owner");
  const { variant } = await searchParams;
  const [stores, variants, suppliers] = await Promise.all([getStores(), listVariants(), listSuppliers()]);
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kirim">Kirimlar</Link> / Yangi kirim</nav>
      <h1>Yangi kirim</h1>
      <ReceiptForm stores={stores} variants={variants} suppliers={suppliers.map(({ s }) => s.name)} today={tashkentDay()} variantId={variants.find((v) => String(v.id) === variant)?.id} />
    </>
  );
}
