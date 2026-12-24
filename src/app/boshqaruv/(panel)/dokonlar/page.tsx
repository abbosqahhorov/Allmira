import { ActionForm } from "@/components/admin/form";
import { getStores } from "@/server/catalog";
import { requireRight } from "@/server/session";
import { updateStore } from "../../inquiry-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Do'konlar") });

export default async function StoresPage() {
  const t = await getT();
  await requireRight("dokonlar");
  const stores = await getStores();
  return (
    <>
      <h1>{t("Do'konlar")}</h1>
      <p className="muted">{t("Bu yerda yozganingiz saytning “Do'konlar” sahifasida va buyurtma berishda chiqadi.")}</p>
      <div className="halves">
        {stores.map((s) => (
          <section key={s.id} className="panel">
            <h2>{s.name}</h2>
            <ActionForm action={updateStore.bind(null, s.id)}>
              <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={80} defaultValue={s.name} /></label>
              <label className="field"><span>{t("Manzil")}</span><input name="address" maxLength={200} defaultValue={s.address} /></label>
              <label className="field"><span>{t("Mo'ljal")}</span><input name="landmark" maxLength={200} defaultValue={s.landmark} /></label>
              <div className="two">
                <label className="field"><span>{t("Ish vaqti")}</span><input name="hours" maxLength={80} defaultValue={s.hours} placeholder={t("Har kuni 9:00–21:00")} /></label>
                <label className="field"><span>{t("Telefon")}</span><input name="phone" type="tel" maxLength={30} defaultValue={s.phone} placeholder="+998" /></label>
              </div>
              <label className="field"><span>{t("Xaritadagi havola")}</span><input name="mapUrl" type="url" defaultValue={s.mapUrl} placeholder="https://yandex.uz/maps/..." /></label>
              <button className="button">{t("Saqlash")}</button>
            </ActionForm>
          </section>
        ))}
      </div>
    </>
  );
}
