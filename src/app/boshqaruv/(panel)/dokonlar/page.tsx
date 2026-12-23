import { ActionForm } from "@/components/admin/form";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { updateStore } from "../../inquiry-actions";

export const metadata = { title: "Do'konlar" };

export default async function StoresPage() {
  await requireStaff("owner");
  const stores = await getStores();
  return (
    <>
      <h1>Do'konlar</h1>
      <p className="muted">Bu yerda yozganingiz saytning “Do'konlar” sahifasida va buyurtma berishda chiqadi.</p>
      <div className="halves">
        {stores.map((s) => (
          <section key={s.id} className="panel">
            <h2>{s.name}</h2>
            <ActionForm action={updateStore.bind(null, s.id)}>
              <label className="field"><span>Nomi</span><input name="name" required maxLength={80} defaultValue={s.name} /></label>
              <label className="field"><span>Manzil</span><input name="address" maxLength={200} defaultValue={s.address} /></label>
              <label className="field"><span>Mo'ljal</span><input name="landmark" maxLength={200} defaultValue={s.landmark} /></label>
              <div className="two">
                <label className="field"><span>Ish vaqti</span><input name="hours" maxLength={80} defaultValue={s.hours} placeholder="Har kuni 9:00–21:00" /></label>
                <label className="field"><span>Telefon</span><input name="phone" type="tel" maxLength={30} defaultValue={s.phone} placeholder="+998" /></label>
              </div>
              <label className="field"><span>Xaritadagi havola</span><input name="mapUrl" type="url" defaultValue={s.mapUrl} placeholder="https://yandex.uz/maps/..." /></label>
              <button className="button">Saqlash</button>
            </ActionForm>
          </section>
        ))}
      </div>
    </>
  );
}
