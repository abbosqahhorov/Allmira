
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";
export default async function NotFound() {
  const t = await getT();
  return (
    <div className="wrap section">
      <div className="empty"><b>{t("Sahifa topilmadi")}</b><p>{t("Tovar sotuvdan olingan yoki havola eskirgan bo'lishi mumkin.")}</p><Link className="button" href="/katalog">{t("Katalogga o'tish")}</Link></div>
    </div>
  );
}
