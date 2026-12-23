import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { listLooks } from "@/server/looks";
import { requireStaff } from "@/server/session";
import { editLook } from "../../site-actions";

export const metadata = { title: "Obrazlar" };

export default async function LooksPage() {
  await requireStaff("owner");
  const rows = await listLooks();
  return (
    <>
      <h1>Obrazlar</h1>
      <p className="muted">Bitta suratdagi hamma kiyimni xaridor birdan savatga soladi. Bosh sahifada bitta obraz turadi.</p>
      <div className="columns main-first">
        <div className="tile-grid">
          {rows.map((l) => (
            <Link key={l.id} className="panel tile" href={`/boshqaruv/obrazlar/${l.id}`}>
              <Image src={l.image} alt="" width={340} height={440} />
              <span><b>{l.title}</b><span className="muted">{l.points.length} ta tovar</span>{l.isActive && <span className="status active">Bosh sahifada</span>}</span>
            </Link>
          ))}
          {!rows.length && <div className="empty"><b>Hali obraz yo'q</b></div>}
        </div>
        <section className="panel">
          <h2>Yangi obraz</h2>
          <ActionForm action={editLook.bind(null, null)}>
            <label className="field"><span>Sarlavhasi</span><input name="title" required maxLength={80} placeholder="Qishki sayr uchun" /></label>
            <label className="field"><span>Izohi</span><input name="subtitle" maxLength={200} /></label>
            <label className="field"><span>Surati</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="file" required /></label>
            <button className="button">Davom etish</button>
          </ActionForm>
          <p className="muted note">Keyin suratda har kiyimni bosib, tovarini tanlaysiz.</p>
        </section>
      </div>
    </>
  );
}
