"use client";

import { useRef, useState } from "react";
import { sendTransfer } from "@/app/boshqaruv/stock-actions";
import { Icon } from "../icon";
import { ActionForm } from "./form";
import { useT } from "./i18n";

type Props = {
  stores: { id: number; name: string }[];
  stock: { storeId: number; variantId: number; name: string; free: number }[];
  /** Do'kon xodimi faqat o'z do'konidan jo'natadi */
  ownStoreId: number | null;
};

export function TransferForm({ stores, stock, ownStoreId }: Props) {
  const t = useT();
  const nextKey = useRef(1);
  const [rows, setRows] = useState([0]);
  const [from, setFrom] = useState(ownStoreId ?? stores[0]?.id ?? 0);
  const available = stock.filter((s) => s.storeId === from);
  const clear = () => setRows([nextKey.current++]);
  return (
    <section className="panel stack">
      <h2>{t("Yangi ko'chirish")}</h2>
      <ActionForm
        action={async (previous, form) => {
          const result = await sendTransfer(previous, form);
          if (result?.ok) clear();
          return result;
        }}
      >
        {ownStoreId
          ? <><input type="hidden" name="fromStoreId" value={ownStoreId} /><p>{t("Qayerdan:")} <b>{stores.find((s) => s.id === ownStoreId)?.name}</b></p></>
          : <label className="field"><span>{t("Qayerdan")}</span><select name="fromStoreId" value={from} onChange={(e) => { setFrom(Number(e.target.value)); clear(); }}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <label className="field"><span>{t("Qayerga")}</span><select key={from} name="toStoreId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{stores.filter((s) => s.id !== from).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {rows.map((key) => (
          <div key={key} className="receipt-line short">
            <label className="field"><span>{t("Tovar")}</span><select name="variantId" required defaultValue=""><option value="" disabled>{available.length ? t("Tanlang") : t("Bo'sh tovar yo'q")}</option>{available.map((v) => <option key={v.variantId} value={v.variantId}>{t("{name}, {n} ta bor", { name: v.name, n: v.free })}</option>)}</select></label>
            <label className="field"><span>{t("Soni")}</span><input name="qty" inputMode="numeric" required defaultValue="1" /></label>
            <button type="button" aria-label={t("Qatorni o'chirish")} disabled={rows.length === 1} onClick={() => setRows(rows.filter((k) => k !== key))}><Icon name="trash" /></button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => setRows([...rows, nextKey.current++])}>{t("Yana tovar qo'shish")}</button>
        <label className="field"><span>{t("Izoh (ixtiyoriy)")}</span><input name="note" maxLength={300} /></label>
        <button className="button">{t("Jo'natish")}</button>
      </ActionForm>
    </section>
  );
}
