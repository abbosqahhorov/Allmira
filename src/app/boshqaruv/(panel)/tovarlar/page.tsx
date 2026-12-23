import Image from "next/image";
import Link from "next/link";
import { formatSom } from "@/lib/format";
import { listProductsForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Tovarlar" };
const STATUS = { draft: "Qoralama", active: "Saytda", hidden: "Yashirin" };

export default async function ProductsPage() {
  await requireStaff("owner");
  const products = await listProductsForAdmin();
  return (
    <>
      <div className="page-head"><h1>Tovarlar</h1><Link className="button" href="/boshqaruv/tovarlar/yangi">Tovar qo'shish</Link></div>
      {products.length ? (
        <table className="table cards">
          <thead><tr><th>Tovar</th><th>Kategoriya</th><th>Holat</th><th className="number">Variant</th><th className="number">Sotuvda</th><th className="number">Narxi</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td><div className="product-cell">{p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${p.id}`}>{p.name}</Link></div></td>
                <td data-label="Kategoriya">{p.category}</td>
                <td data-label="Holat"><span className={`status ${p.status}`}>{STATUS[p.status]}</span></td>
                <td data-label="Variant" className="number">{p.variants}</td>
                <td data-label="Sotuvda" className="number">{p.free} ta</td>
                <td data-label="Narxi" className="number">{formatSom(p.minPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty"><b>Hali tovar yo'q</b><p>Birinchi tovarni qo'shing.</p></div>}
    </>
  );
}
