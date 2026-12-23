import Image from "next/image";
import Link from "next/link";
import { formatAgo, formatPhone, formatSom, ORDER_STATUS } from "@/lib/format";
import type { listOrders } from "@/server/admin-orders";

export function OrderTable({ orders, empty = "Buyurtma yo'q" }: { orders: Awaited<ReturnType<typeof listOrders>>; empty?: string }) {
  if (!orders.length) return <div className="empty"><b>{empty}</b></div>;
  return (
    <table className="table cards orders">
      <thead><tr><th>Raqam</th><th>Mijoz</th><th>Tovar</th><th>Olish</th><th>Holat</th><th>Vaqt</th><th className="number">Jami</th></tr></thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id} className="row-link">
            <td><Link href={`/boshqaruv/buyurtmalar/${o.id}`}>№ {o.id}</Link></td>
            <td data-label="Mijoz"><div>{o.name}<div className="muted nowrap">{formatPhone(o.phone)}</div></div></td>
            <td className="wide"><div className="product-cell">{o.images.map((src, i) => <Image key={i} className="thumb" src={src} alt="" width={88} height={108} />)}<span>{o.items}</span></div></td>
            <td data-label="Olish">{o.deliveryType === "pickup" ? o.store : o.courier ?? "Yetkazish"}</td>
            <td data-label="Holat">
              <span className={`status ${o.status}`}>{ORDER_STATUS[o.status]}</span>
              {o.returnPending && <span className="status late">Tovar qaytmagan</span>}
            </td>
            <td data-label="Vaqt" className={o.late ? "minus" : undefined}>{formatAgo(o.createdAt)}{o.late && ", kechikdi"}</td>
            <td data-label="Jami" className="number"><b>{formatSom(o.total)}</b></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
