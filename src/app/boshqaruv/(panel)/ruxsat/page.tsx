import Link from "next/link";
import { Icon } from "@/components/icon";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Ruxsat yo'q") });

export default async function NoAccessPage() {
  const t = await getT();
  await requireStaff();
  return (
    <div className="empty">
      <Icon name="info" />
      <b>{t("Bu sahifani ko'rishga ruxsatingiz yo'q")}</b>
      <p>{t("Bu bo'lim sizning lavozimingizga ochilmagan. Kerak bo'lsa, do'kon egasidan so'rang.")}</p>
      <Link className="button" href="/boshqaruv">{t("Kunlik holatga qaytish")}</Link>
    </div>
  );
}
