import { RETURN_POLICY } from "@/lib/format";
import { getT } from "@/server/staff-i18n";

type Category = { name: string; returnPolicy: string; returnDays: number; description: string; isActive: boolean };

export const CategoryFields = async ({ category: c }: { category: Category }) => {
  const t = await getT();
  return (
    <>
      <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} defaultValue={c.name} /></label>
      <label className="field"><span>{t("Qaytarish qoidasi")}</span><select name="returnPolicy" defaultValue={c.returnPolicy}>{Object.entries(RETURN_POLICY).map(([v, name]) => <option key={v} value={v}>{t.say(name)}</option>)}</select></label>
      <label className="field"><span>{t("Muddati, kun")}</span><input name="returnDays" inputMode="numeric" required defaultValue={c.returnDays} /></label>
      <label className="field"><span>{t("Bo'lim haqida matn (ixtiyoriy)")}</span><textarea name="description" rows={5} maxLength={2000} defaultValue={c.description} placeholder={t("Bu yerda qanday kiyimlar bor, kimga va qaysi faslga mos")} /></label>
      <p className="muted note">{t("Bo'lim sahifasining pastida va Google natijasida chiqadi.")}</p>
      <label className="check"><input type="checkbox" name="isActive" defaultChecked={c.isActive} /> {t("Saytda ko'rinsin")}</label>
      <button className="button">{t("Saqlash")}</button>
    </>
  );
};
