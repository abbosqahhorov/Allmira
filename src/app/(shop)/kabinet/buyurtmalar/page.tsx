import { MyOrders } from "@/components/shop/account";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtmalarim") });

export default async function MyOrdersPage() {
  const t = await getT();
  return <><h1>{t("Buyurtmalarim")}</h1><MyOrders /></>;
}
