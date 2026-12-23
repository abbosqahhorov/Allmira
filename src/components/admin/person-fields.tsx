"use client";

import { useState } from "react";
import { formatPhone, STAFF_ROLE, type StaffRole } from "@/lib/format";

const CAN: Record<StaffRole, string> = {
  owner: "Hammasini ko'radi va o'zgartiradi.",
  operator: "Buyurtma, mijoz, yetkazish va murojaatlar. Foyda va olingan narxni ko'rmaydi.",
  seller: "O'z do'konidagi buyurtma, qoldiq, almashtirish, ko'chirish va sanoq.",
  courier: "Faqat o'ziga biriktirilgan buyurtmalar.",
};
type Person = { fullName: string; phone: string; role: StaffRole; storeId: number | null };

export function PersonFields({ person, stores }: { person?: Person; stores: { id: number; name: string }[] }) {
  const [role, setRole] = useState<StaffRole>(person?.role ?? "seller");
  return (
    <>
      <label className="field"><span>Ismi</span><input name="fullName" required maxLength={80} defaultValue={person?.fullName} /></label>
      <label className="field"><span>Telefon (ixtiyoriy)</span><input name="phone" type="tel" defaultValue={person?.phone && formatPhone(person.phone)} placeholder="+998 90 123 45 67" /></label>
      <label className="field"><span>Lavozimi</span><select name="role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>{Object.entries(STAFF_ROLE).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
      <p className="muted">{CAN[role]}</p>
      {role === "seller" && <label className="field"><span>Do'koni</span><select name="storeId" required defaultValue={person?.storeId ?? ""}><option value="" disabled>Tanlang</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    </>
  );
}
