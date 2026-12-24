import Link from "next/link";
import { ReceiptForm } from "@/components/admin/receipt-form";
import { tashkentDay } from "@/lib/format";
import { listVariants } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { listSuppliers } from "@/server/suppliers";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yangi kirim") });

export default async function NewReceiptPage({ searchParams }: { searchParams: Promise<{ variant?: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const { variant } = await searchParams;
  const [stores, variants, suppliers] = await Promise.all([getStores(), listVariants(), listSuppliers()]);
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kirim">{t("Kirimlar")}</Link> / {t("Yangi kirim")}</nav>
      <h1>{t("Yangi kirim")}</h1>
      <ReceiptForm stores={stores} variants={variants} suppliers={suppliers.map(({ s }) => s.name)} today={tashkentDay()} variantId={variants.find((v) => String(v.id) === variant)?.id} />
    </>
  );
}
