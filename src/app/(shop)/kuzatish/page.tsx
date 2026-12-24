"use client";

import { startTransition, useActionState } from "react";
import { trackOrder } from "../actions";
import { useT } from "@/components/shop/i18n";

export default function TrackPage() {
  const t = useT();
  const [error, action, pending] = useActionState(trackOrder, null);
  return (
    <div className="wrap section order-page">
      <h1>{t("Buyurtmam qayerda?")}</h1>
      {/* onSubmit orqali: topilmasa, yozilgan raqam va telefon o'chib ketmaydi */}
      <form className="panel checkout" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
        <div className="two">
          <label className="field"><span>{t("Buyurtma raqami")}</span><input name="number" inputMode="numeric" required placeholder="1042" /></label>
          <label className="field"><span>{t("Telefon raqamingiz")}</span><input name="phone" type="tel" autoComplete="tel" required placeholder="+998 90 123 45 67" /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending}>{t("Holatini ko'rish")}</button>
      </form>
    </div>
  );
}
