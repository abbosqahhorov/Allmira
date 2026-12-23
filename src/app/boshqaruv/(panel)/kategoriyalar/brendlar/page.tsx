import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { listBrands } from "@/server/attributes";
import { requireStaff } from "@/server/session";
import { editBrand } from "../../../setup-actions";

export const metadata = { title: "Brendlar" };

export default async function BrandsPage() {
  await requireStaff("owner");
  const rows = await listBrands();
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kategoriyalar">Kategoriyalar</Link> / Brendlar</nav>
      <h1>Brendlar</h1>
      <div className="columns main-first">
        <section className="panel">
          {rows.length ? (
            <ul className="history">
              {rows.map((b) => (
                <li key={b.id}>
                  <details>
                    <summary className="zone-line"><b>{b.name}</b><span>{b.products} ta tovar</span></summary>
                    <ActionForm action={editBrand.bind(null, b.id)}>
                      <label className="field"><span>Nomi</span><input name="name" required maxLength={80} defaultValue={b.name} /></label>
                      <div className="buttons"><button className="button" name="action" value="save">Saqlash</button>{!b.products && <button className="button danger" name="action" value="delete">O'chirish</button>}</div>
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>
          ) : <div className="empty"><b>Hali brend yo'q</b><p>Brend qo'shilsa, tovar sahifasida nomi yoziladi.</p></div>}
        </section>
        <section className="panel">
          <h2>Brend qo'shish</h2>
          <ActionForm action={editBrand.bind(null, null)} resetOnOk>
            <label className="field"><span>Nomi</span><input name="name" required maxLength={80} /></label>
            <button className="button">Qo'shish</button>
          </ActionForm>
          <p className="muted note">Tovarga brendni uning sahifasidagi “Turi va xususiyatlari” qismida tanlaysiz.</p>
        </section>
      </div>
    </>
  );
}
