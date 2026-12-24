import { notFound } from "next/navigation";
import { ExchangeForm } from "@/components/exchange-form";
import { isManager } from "@/server/actor";
import { getOrderForStaff } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { getExchangeOptions } from "@/server/exchanges";
import { canSeeOrder } from "@/server/orders";
import { requireStaff } from "@/server/session";
import { openExchange } from "../../../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Almashtirish ochish") });

export default async function NewExchangePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const actor = await requireStaff("owner", "operator", "seller");
  const id = Number((await params).id);
  const data = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getOrderForStaff(id) : null;
  if (!data || !canSeeOrder(actor, data.order)) notFound();
  const manager = isManager(actor);
  const [items, stores] = await Promise.all([getExchangeOptions(data.order, manager), getStores()]);
  return (
    <>
      <h1>{t("Almashtirish yoki qaytarish, № {id}", { id })}</h1>
      <ExchangeForm
        items={items}
        stores={manager ? stores : stores.filter((s) => s.id === actor.storeId)}
        courier={data.order.deliveryType === "delivery"}
        submit={openExchange.bind(null, id)}
      />
    </>
  );
}
