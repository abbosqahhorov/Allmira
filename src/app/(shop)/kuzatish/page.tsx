"use client";

import { useActionState } from "react";
import { trackOrder } from "../actions";

export default function TrackPage() {
  const [error, action, pending] = useActionState(trackOrder, null);
  return (
    <div className="wrap section order-page">
      <h1>Buyurtmam qayerda?</h1>
      <form action={action} className="panel checkout">
        <div className="two">
          <label className="field"><span>Buyurtma raqami</span><input name="number" inputMode="numeric" required placeholder="1042" /></label>
          <label className="field"><span>Telefon raqamingiz</span><input name="phone" type="tel" autoComplete="tel" required placeholder="+998 90 123 45 67" /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending}>Holatini ko'rish</button>
      </form>
    </div>
  );
}
