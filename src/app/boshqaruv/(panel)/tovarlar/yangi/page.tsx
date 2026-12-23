import { NewProductForm } from "@/components/admin/new-product-form";
import { getCategories } from "@/server/catalog";
import { getVariantAxes } from "@/server/products";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Tovar qo'shish" };

export default async function NewProductPage() {
  await requireStaff("owner");
  const all = await getCategories();
  const leaves = all.filter((c) => !all.some((x) => x.parentId === c.id));
  const categories = await Promise.all(leaves.map(async (c) => ({
    id: c.id, name: c.name, group: all.find((p) => p.id === c.parentId)?.name ?? c.name, axes: await getVariantAxes(c.id),
  })));
  return <><h1>Tovar qo'shish</h1><NewProductForm categories={categories} /></>;
}
