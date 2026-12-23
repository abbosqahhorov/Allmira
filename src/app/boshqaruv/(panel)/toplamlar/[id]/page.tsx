import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { getCollectionForAdmin } from "@/server/marketing";
import { listProductsForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";
import { collectionProduct, editCollection } from "../../../manage-actions";

export const metadata = { title: "To'plam" };

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const collection = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCollectionForAdmin(id) : null;
  if (!collection) notFound();
  const others = (await listProductsForAdmin()).filter((p) => !collection.products.some((x) => x.id === p.id));
  return (
    <>
      <div className="page-head"><h1>{collection.name}</h1>{collection.isActive && <Link className="button soft" href={`/toplam/${collection.slug}`} target="_blank">Saytda ko'rish</Link>}</div>
      <div className="columns main-first">
        <section className="panel stack">
          <h2>Ichidagi tovarlar</h2>
          {collection.products.length ? (
            <ul className="lines">
              {collection.products.map((p) => (
                <li key={p.id}>
                  {p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{p.name}</b>{p.status !== "active" && <div className="muted">Saytda ko'rinmaydi</div>}</div>
                  <ActionForm action={collectionProduct.bind(null, id)}><input type="hidden" name="productId" value={p.id} /><button className="link">Olib tashlash</button></ActionForm>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Hali tovar yo'q. Pastdan qo'shing.</p>}
          {others.length > 0 && (
            <ActionForm action={collectionProduct.bind(null, id)}>
              <input type="hidden" name="action" value="add" />
              <div className="inline"><label className="field"><span>Tovar qo'shish</span><select key={collection.products.length} name="productId" required defaultValue=""><option value="" disabled>Tanlang</option>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="button soft">Qo'shish</button></div>
            </ActionForm>
          )}
        </section>
        <section className="panel">
          <h2>Ko'rinishi</h2>
          {collection.image && <Image className="collection-image" src={collection.image} alt="" width={339} height={600} />}
          <ActionForm action={editCollection.bind(null, id)}>
            <label className="field"><span>Nomi</span><input name="name" required maxLength={120} defaultValue={collection.name} /></label>
            <label className="field"><span>Tavsifi</span><input name="subtitle" maxLength={200} defaultValue={collection.subtitle} /></label>
            <label className="field"><span>Yangi surat (ixtiyoriy)</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="file" /></label>
            <label className="check"><input type="checkbox" name="isActive" defaultChecked={collection.isActive} /> Saytda ko'rinsin</label>
            <button className="button">Saqlash</button>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
