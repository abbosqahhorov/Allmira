"use client";

import { useRef, useState } from "react";
import { addReceipt } from "@/app/boshqaruv/actions";
import { DateInput } from "./date-input";
import { Icon } from "../icon";
import { ActionForm } from "./form";
import { useT } from "./i18n";

type Props = { stores: { id: number; name: string }[]; variants: { id: number; name: string; category: string }[]; suppliers: string[]; today: string; variantId?: number };

export function ReceiptForm({ stores, variants, suppliers, today, variantId }: Props) {
  const t = useT();
  const nextKey = useRef(1);
  const [rows, setRows] = useState([0]);
  return (
    <ActionForm
      className="panel"
      action={async (previous, form) => {
        const result = await addReceipt(previous, form);
        // Yozilgan kirim ikkinchi marta yuborilmasligi uchun qatorlar yangilanadi
        if (result?.ok) setRows([nextKey.current++]);
        return result;
      }}
    >
      <div className="inline">
        <label className="field"><span>{t("Do'kon")}</span><select name="storeId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="field"><span>{t("Sana")}</span><DateInput name="receivedOn" required defaultValue={today} max={today} /></label>
      </div>
      <label className="field"><span>{t("Yetkazib beruvchi (ixtiyoriy)")}</span><input name="supplier" list="suppliers" maxLength={120} /><datalist id="suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist></label>
      {rows.map((key) => (
        <div key={key} className="receipt-line">
          <label className="field"><span>{t("Tovar")}</span><select name="variantId" required defaultValue={(key === 0 && variantId) || ""}><option value="" disabled>{t("Tanlang")}</option>{variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          <label className="field"><span>{t("Soni")}</span><input name="qty" inputMode="numeric" required /></label>
          <label className="field"><span>{t("Olingan narxi, so'm")}</span><input name="cost" inputMode="numeric" required placeholder={t("1 donasi")} /></label>
          <button type="button" aria-label={t("Qatorni o'chirish")} disabled={rows.length === 1} onClick={() => setRows(rows.filter((k) => k !== key))}><Icon name="trash" /></button>
        </div>
      ))}
      <button type="button" className="link" onClick={() => setRows([...rows, nextKey.current++])}>{t("Yana tovar qo'shish")}</button>
      <label className="field"><span>{t("Izoh (ixtiyoriy)")}</span><input name="note" maxLength={500} /></label>
      <button className="button">{t("Kirimni saqlash")}</button>
    </ActionForm>
  );
}
