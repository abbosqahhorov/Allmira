"use client";

export default function ShopError({ reset }: { reset: () => void }) {
  return (
    <div className="wrap section">
      <div className="empty"><b>Xatolik yuz berdi</b><p>Savatingiz saqlanib turibdi. Birozdan keyin qayta urining.</p><button className="button" onClick={reset}>Qayta urinish</button></div>
    </div>
  );
}
