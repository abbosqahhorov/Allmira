"use client";

import { useT } from "@/components/shop/i18n";
export default function ShopError({ reset }: { reset: () => void }) {
  const t = useT();
  return (
    <div className="wrap section">
      <div className="empty"><b>{t("Xatolik yuz berdi")}</b><p>{t("Savatingiz saqlanib turibdi. Birozdan keyin qayta urining.")}</p><button className="button" onClick={reset}>{t("Qayta urinish")}</button></div>
    </div>
  );
}
