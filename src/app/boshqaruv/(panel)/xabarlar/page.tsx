import { AttentionList } from "@/components/admin/charts";
import { Icon } from "@/components/icon";
import { getAttention } from "@/server/attention";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Bildirishnomalar" };

export default async function AlertsPage() {
  const items = await getAttention(await requireStaff());
  return (
    <>
      <h1>Bildirishnomalar</h1>
      {items.length ? (
        <section className="panel narrow-wide"><AttentionList items={items} /></section>
      ) : <div className="empty"><Icon name="check" /><b>Hammasi joyida</b><p>Kechikkan buyurtma, javobsiz savol va boshqa ish yo'q.</p></div>}
      <p className="muted">Ish bajarilgach, bildirishnoma ro'yxatdan o'zi yo'qoladi.</p>
    </>
  );
}
