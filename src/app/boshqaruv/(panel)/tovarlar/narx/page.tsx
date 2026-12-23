import Link from "next/link";
import { RepriceForm } from "@/components/admin/reprice-form";
import { tashkentDay } from "@/lib/format";
import { listProductsForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Narxni birdan o'zgartirish" };

export default async function RepricePage({ searchParams }: { searchParams: Promise<{ tovar?: string }> }) {
  await requireStaff("owner");
  const ids = new Set(String((await searchParams).tovar ?? "").split(",").map(Number));
  const products = (await listProductsForAdmin()).filter((p) => ids.has(p.id));
  return (
    <>
      <div className="page-head"><h1>Chegirma va narx</h1><Link className="button soft" href="/boshqaruv/tovarlar">Tovarlar</Link></div>
      {products.length
        ? <RepriceForm products={products.map(({ id, name, image, minPrice, salePrice, variants }) => ({ id, name, image, price: minPrice, salePrice, variants }))} today={tashkentDay()} />
        : <div className="empty"><b>Tovar belgilanmagan</b><p>Tovarlar ro'yxatida keraklilarini belgilab, “Chegirma va narx” tugmasini bosing.</p></div>}
    </>
  );
}
