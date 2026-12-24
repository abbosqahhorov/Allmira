"use client";

import { useState } from "react";
import { formatPhone, STAFF_ROLE, type StaffRole } from "@/lib/format";
import { useT } from "./i18n";

const CAN: Record<StaffRole, string> = {
  owner: "Hammasini ko'radi va o'zgartiradi.",
  operator: "Buyurtma, mijoz, yetkazish va murojaatlar. Ruxsatini keyin kengaytirsa bo'ladi.",
  seller: "O'z do'konidagi buyurtma, qoldiq, almashtirish, ko'chirish va sanoq. Ruxsatini keyin kengaytirsa bo'ladi.",
  courier: "Faqat o'ziga biriktirilgan buyurtmalar.",
};
type Person = { fullName: string; phone: string; role: StaffRole; storeId: number | null };

export function PersonFields({ person, stores }: { person?: Person; stores: { id: number; name: string }[] }) {
  const t = useT();
  const [role, setRole] = useState<StaffRole>(person?.role ?? "seller");
  return (
    <>
      <label className="field"><span>{t("Ismi")}</span><input name="fullName" required maxLength={80} defaultValue={person?.fullName} /></label>
      <label className="field"><span>{t("Telefon (ixtiyoriy)")}</span><input name="phone" type="tel" defaultValue={person?.phone && formatPhone(person.phone)} placeholder="+998 90 123 45 67" /></label>
      <label className="field"><span>{t("Lavozimi")}</span><select name="role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>{Object.entries(STAFF_ROLE).map(([v, name]) => <option key={v} value={v}>{t.say(name)}</option>)}</select></label>
      <p className="muted">{t.say(CAN[role])}</p>
      {role === "seller" && <label className="field"><span>{t("Do'koni")}</span><select name="storeId" required defaultValue={person?.storeId ?? ""}><option value="" disabled>{t("Tanlang")}</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    </>
  );
}
