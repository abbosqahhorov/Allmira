type Category = { name: string; returnPolicy: string; returnDays: number; description: string; isActive: boolean };
const POLICY = { exchange_and_refund: "Almashtiriladi va puli qaytariladi", exchange_only: "Faqat almashtiriladi", defect_only: "Faqat nuqsoni bo'lsa" };

export const CategoryFields = ({ category: c }: { category: Category }) => (
  <>
    <label className="field"><span>Nomi</span><input name="name" required maxLength={120} defaultValue={c.name} /></label>
    <label className="field"><span>Qaytarish qoidasi</span><select name="returnPolicy" defaultValue={c.returnPolicy}>{Object.entries(POLICY).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
    <label className="field"><span>Muddati, kun</span><input name="returnDays" inputMode="numeric" required defaultValue={c.returnDays} /></label>
    <label className="field"><span>Bo'lim haqida matn (ixtiyoriy)</span><textarea name="description" rows={5} maxLength={2000} defaultValue={c.description} placeholder="Bu yerda qanday kiyimlar bor, kimga va qaysi faslga mos" /></label>
    <p className="muted note">Bo'lim sahifasining pastida va Google natijasida chiqadi.</p>
    <label className="check"><input type="checkbox" name="isActive" defaultChecked={c.isActive} /> Saytda ko'rinsin</label>
    <button className="button">Saqlash</button>
  </>
);
