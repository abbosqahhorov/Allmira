import { ActionForm } from "@/components/admin/form";
import { formatDays, formatNumber, formatSom } from "@/lib/format";
import { listZones } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { editZone } from "../../manage-actions";

export const metadata = { title: "Yetkazish hududlari" };

type Zone = Awaited<ReturnType<typeof listZones>>[number];
const Fields = ({ zone }: { zone?: Zone }) => (
  <>
    <label className="field"><span>Hudud nomi</span><input name="name" required maxLength={120} defaultValue={zone?.name} placeholder="Toshkent, Yakkasaroy" /></label>
    <div className="two">
      <label className="field"><span>Narxi, so'm (bepul: 0)</span><input name="price" inputMode="numeric" required defaultValue={zone && formatNumber(zone.price)} /></label>
      <label className="field"><span>Necha so'mdan bepul (ixtiyoriy)</span><input name="freeFrom" inputMode="numeric" defaultValue={zone?.freeFrom ? formatNumber(zone.freeFrom) : ""} placeholder="Bepul yo'q" /></label>
      <label className="field"><span>Eng kami, kun</span><input name="daysMin" inputMode="numeric" required defaultValue={zone?.daysMin ?? 1} /></label>
      <label className="field"><span>Eng ko'pi, kun</span><input name="daysMax" inputMode="numeric" required defaultValue={zone?.daysMax ?? 2} /></label>
    </div>
  </>
);

export default async function ZonesPage() {
  await requireStaff("owner");
  const zones = await listZones();
  return (
    <>
      <h1>Yetkazish hududlari</h1>
      <div className="columns main-first">
        <section className="panel">
          <ul className="history">
            {zones.map((z) => (
              <li key={z.id}>
                <details>
                  <summary className="zone-line"><b>{z.name}</b><span>{z.price ? formatSom(z.price) : "Bepul"}, {formatDays(z)}{z.freeFrom && `, ${formatSom(z.freeFrom)}dan bepul`}</span><span className={`status ${z.isActive ? "active" : "hidden"}`}>{z.isActive ? "Yetkaziladi" : "Yopiq"}</span></summary>
                  <ActionForm action={editZone.bind(null, z.id)}><Fields zone={z} /><label className="check"><input type="checkbox" name="isActive" defaultChecked={z.isActive} /> Bu hududga yetkaziladi</label><button className="button">Saqlash</button></ActionForm>
                </details>
              </li>
            ))}
            {!zones.length && <li>Hali hudud yo'q.</li>}
          </ul>
        </section>
        <section className="panel"><h2>Hudud qo'shish</h2><ActionForm action={editZone.bind(null, null)} resetOnOk><Fields /><button className="button">Qo'shish</button></ActionForm></section>
      </div>
      <p className="muted">Berilgan buyurtmalarning yetkazish narxi o'zgarmaydi.</p>
    </>
  );
}
