import { NewProductForm } from "@/components/admin/new-product-form";
import { getCategories } from "@/server/catalog";
import { getVariantAxes } from "@/server/products";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Tovar qo'shish") });

export default async function NewProductPage() {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const all = await getCategories();
  const leaves = all.filter((c) => !all.some((x) => x.parentId === c.id));
  const categories = await Promise.all(leaves.map(async (c) => ({
    id: c.id, name: c.name, group: all.find((p) => p.id === c.parentId)?.name ?? c.name, axes: await getVariantAxes(c.id),
  })));
  return <><h1>{t("Tovar qo'shish")}</h1><NewProductForm categories={categories} /></>;
}
