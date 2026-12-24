import { ActionForm } from "@/components/admin/form";
import { ZonePlace } from "@/components/admin/zone-place";
import { formatNumber } from "@/lib/format";
import { listZones } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { editZone } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yetkazish hududlari") });

type Zone = Awaited<ReturnType<typeof listZones>>[number];
const Fields = async ({ zone }: { zone?: Zone }) => {
  const t = await getT();
  return (
    <>
      <label className="field"><span>{t("Hudud nomi")}</span><input name="name" required maxLength={120} defaultValue={zone?.name} placeholder={t("Toshkent, Yakkasaroy")} /></label>
      <ZonePlace region={zone?.region} district={zone?.district} />
      <div className="two">
        <label className="field"><span>{t("Narxi, so'm (bepul: 0)")}</span><input name="price" inputMode="numeric" required defaultValue={zone && formatNumber(zone.price)} /></label>
        <label className="field"><span>{t("Necha so'mdan bepul (ixtiyoriy)")}</span><input name="freeFrom" inputMode="numeric" defaultValue={zone?.freeFrom ? formatNumber(zone.freeFrom) : ""} placeholder={t("Bepul yo'q")} /></label>
        <label className="field"><span>{t("Eng kami, kun")}</span><input name="daysMin" inputMode="numeric" required defaultValue={zone?.daysMin ?? 1} /></label>
        <label className="field"><span>{t("Eng ko'pi, kun")}</span><input name="daysMax" inputMode="numeric" required defaultValue={zone?.daysMax ?? 2} /></label>
      </div>
    </>
  );
};

export default async function ZonesPage() {
  const t = await getT();
  await requireRight("dokonlar");
  const zones = await listZones();
  return (
    <>
      <h1>{t("Yetkazish hududlari")}</h1>
      <div className="columns main-first">
        <section className="panel">
          <ul className="history">
            {zones.map((z) => (
              <li key={z.id}>
                <details>
                  <summary className="zone-line"><b>{z.name}</b><span>{[z.region, z.district].filter(Boolean).join(", ") || t("Viloyatni xaridor tanlaydi")}. {z.price ? t.som(z.price) : t("Bepul")}, {t.days(z)}{z.freeFrom && `, ${t("{som}dan bepul", { som: t.som(z.freeFrom) })}`}</span><span className={`status ${z.isActive ? "active" : "hidden"}`}>{z.isActive ? t("Yetkaziladi") : t("Yopiq")}</span></summary>
                  <ActionForm action={editZone.bind(null, z.id)}><Fields zone={z} /><label className="check"><input type="checkbox" name="isActive" defaultChecked={z.isActive} /> {t("Bu hududga yetkaziladi")}</label><button className="button">{t("Saqlash")}</button></ActionForm>
                </details>
              </li>
            ))}
            {!zones.length && <li>{t("Hali hudud yo'q.")}</li>}
          </ul>
        </section>
        <section className="panel"><h2>{t("Hudud qo'shish")}</h2><ActionForm action={editZone.bind(null, null)} resetOnOk><Fields /><button className="button">{t("Qo'shish")}</button></ActionForm></section>
      </div>
      <p className="muted">{t("Berilgan buyurtmalarning yetkazish narxi o'zgarmaydi.")}</p>
    </>
  );
}
