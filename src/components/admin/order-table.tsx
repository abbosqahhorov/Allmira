import Link from "next/link";
import { formatDateTime, formatPhone, formatSom, ORDER_STATUS } from "@/lib/format";
import type { listOrders } from "@/server/admin-orders";

export function OrderTable({ orders }: { orders: Awaited<ReturnType<typeof listOrders>> }) {
  if (!orders.length) return <div className="empty"><b>Buyurtma yo'q</b></div>;
  return (
    <table className="table cards">
      <thead><tr><th>Buyurtma</th><th>Mijoz</th><th>Tovar</th><th>Olish</th><th>Holat</th><th className="number">Jami</th></tr></thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id}>
            <td><Link href={`/boshqaruv/buyurtmalar/${o.id}`}>№ {o.id}</Link><div className="muted">{formatDateTime(o.createdAt)}</div></td>
            <td data-label="Mijoz"><div>{o.name}<div className="muted">{formatPhone(o.phone)}</div></div></td>
            <td data-label="Tovar" className="items">{o.items}</td>
            <td data-label="Olish">{o.deliveryType === "pickup" ? o.store : "Yetkazish"}</td>
            <td data-label="Holat">
              <span className={`status ${o.late ? "late" : o.status}`}>{ORDER_STATUS[o.status]}{o.late && ", kechikdi"}</span>
              {o.returnPending && <span className="status late">Tovar qaytmagan</span>}
            </td>
            <td data-label="Jami" className="number">{formatSom(o.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
