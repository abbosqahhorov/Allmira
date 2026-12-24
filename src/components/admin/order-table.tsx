import Image from "next/image";
import Link from "next/link";
import { formatAgo, formatPhone, ORDER_STATUS } from "@/lib/format";
import type { listOrders } from "@/server/admin-orders";
import { getT } from "@/server/staff-i18n";

export async function OrderTable({ orders, empty }: { orders: Awaited<ReturnType<typeof listOrders>>; empty?: string }) {
  const t = await getT();
  if (!orders.length) return <div className="empty"><b>{empty ?? t("Buyurtma yo'q")}</b></div>;
  return (
    <table className="table cards orders">
      <thead><tr><th>{t("Raqam")}</th><th>{t("Mijoz")}</th><th>{t("Tovar")}</th><th>{t("Olish")}</th><th>{t("Holat")}</th><th>{t("Vaqt")}</th><th className="number">{t("Jami")}</th></tr></thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id} className="row-link">
            <td><Link href={`/boshqaruv/buyurtmalar/${o.id}`}>№ {o.id}</Link></td>
            <td className="who"><div>{o.name}<div className="muted nowrap">{formatPhone(o.phone)}</div></div></td>
            <td className="wide"><div className="product-cell">{o.images.map((src, i) => <Image key={i} className="thumb" src={src} alt="" width={88} height={108} />)}<span>{o.items}</span></div></td>
            <td className="how">{o.deliveryType === "pickup" ? o.store : o.courier ?? t("Yetkazish")}</td>
            <td className="state">
              <span className={`status ${o.status}`}>{t.say(ORDER_STATUS[o.status])}</span>
              {o.returnPending && <span className="status late">{t("Tovar qaytmagan")}</span>}
            </td>
            <td className={`when ${o.late ? "minus" : ""}`}>{t.say(formatAgo(o.createdAt))}{o.late && `, ${t("kechikdi")}`}</td>
            <td className="number"><b>{t.som(o.total)}</b></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
