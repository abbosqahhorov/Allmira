import { AttentionList } from "@/components/admin/charts";
import { Icon } from "@/components/icon";
import { getAttention } from "@/server/attention";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Bildirishnomalar") });

export default async function AlertsPage() {
  const t = await getT();
  const items = await getAttention(await requireStaff());
  return (
    <>
      <h1>{t("Bildirishnomalar")}</h1>
      {items.length ? (
        <section className="panel narrow-wide"><AttentionList items={items} /></section>
      ) : <div className="empty"><Icon name="check" /><b>{t("Hammasi joyida")}</b><p>{t("Kechikkan buyurtma, javobsiz savol va boshqa ish yo'q.")}</p></div>}
      <p className="muted">{t("Ish bajarilgach, bildirishnoma ro'yxatdan o'zi yo'qoladi.")}</p>
    </>
  );
}
