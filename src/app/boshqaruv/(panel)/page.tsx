import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { formatSom } from "@/lib/format";
import { getDashboard, listOrders } from "@/server/admin-orders";
import { isManager } from "@/server/actor";
import { requireStaff } from "@/server/session";

export default async function DashboardPage() {
  const actor = await requireStaff();
  const [stats, latest] = await Promise.all([getDashboard(actor), listOrders(actor, {})]);
  return (
    <>
      <h1>Bugun</h1>
      <div className="stats">
        <Link href="/boshqaruv/buyurtmalar?holat=new" className={stats.late ? "alert" : undefined}>
          <b>{stats.newOrders}</b><span>Yangi buyurtma{stats.late > 0 && `, ${stats.late} tasi kechikkan`}</span>
        </Link>
        <Link href="/boshqaruv/buyurtmalar"><b>{stats.open}</b><span>Tugamagan buyurtma</span></Link>
        <Link href="/boshqaruv/buyurtmalar?holat=failed" className={stats.failed ? "alert" : undefined}><b>{stats.failed}</b><span>Topshirilmagan yoki qaytishi kerak</span></Link>
        {isManager(actor) && <div><b>{formatSom(stats.todayTotal)}</b><span>Bugungi {stats.todayOrders} ta buyurtma</span></div>}
      </div>
      <div className="page-head"><h2>Oxirgi buyurtmalar</h2><Link className="link" href="/boshqaruv/buyurtmalar">Hammasi</Link></div>
      <OrderTable orders={latest.slice(0, 10)} />
    </>
  );
}
