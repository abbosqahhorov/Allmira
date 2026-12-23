import Link from "next/link";
import { Icon } from "@/components/icon";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Ruxsat yo'q" };

export default async function NoAccessPage() {
  await requireStaff();
  return (
    <div className="empty">
      <Icon name="info" />
      <b>Bu sahifani ko'rishga ruxsatingiz yo'q</b>
      <p>Bu bo'lim sizning lavozimingizga ochilmagan. Kerak bo'lsa, do'kon egasidan so'rang.</p>
      <Link className="button" href="/boshqaruv">Kunlik holatga qaytish</Link>
    </div>
  );
}
