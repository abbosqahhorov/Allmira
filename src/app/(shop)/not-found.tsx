import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap section">
      <div className="empty"><b>Sahifa topilmadi</b><p>Tovar sotuvdan olingan yoki havola eskirgan bo'lishi mumkin.</p><Link className="button" href="/katalog">Katalogga o'tish</Link></div>
    </div>
  );
}
