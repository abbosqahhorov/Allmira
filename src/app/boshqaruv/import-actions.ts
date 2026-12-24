"use server";

import { revalidatePath } from "next/cache";
import { UserError } from "@/lib/errors";
import type { ImportCheck, ImportRow } from "@/lib/import";
import { checkImport, importProducts, readProductFile } from "@/server/import";
import { assignBarcodes } from "@/server/labels";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { attempt, type FormResult } from "./form-tools";

/** Qator xatolari xodim tilida */
async function translated(check: ImportCheck): Promise<ImportCheck> {
  const t = await getT();
  return { ...check, problems: check.problems.map((p) => ({ ...p, message: t.say(p.message) })) };
}

type Checked = { rows: ImportRow[]; check: ImportCheck };

export async function checkProductFile(form: FormData): Promise<Partial<Checked> & { error?: string }> {
  const actor = await requireRight("tovar_ozgartirish");
  let checked: Checked | undefined;
  const result = await attempt(async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Fayl tanlang");
    const rows = await readProductFile(file);
    checked = { rows, check: await translated(await checkImport(actor, rows, false)) };
    return "Tekshirildi";
  });
  return result?.error ? { error: result.error } : { ...checked };
}

export async function checkProductRows(rows: ImportRow[], acceptNew: boolean): Promise<{ check?: ImportCheck; error?: string }> {
  const actor = await requireRight("tovar_ozgartirish");
  let check: ImportCheck | undefined;
  const result = await attempt(async () => { check = await translated(await checkImport(actor, rows, acceptNew === true)); return "Tekshirildi"; });
  return result?.error ? { error: result.error } : { check };
}

export async function addProductRows(rows: ImportRow[], acceptNew: boolean, storeId: number): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    const added = await importProducts(actor, { rows, acceptNew: acceptNew === true, storeId: Number.isSafeInteger(storeId) && storeId > 0 ? storeId : null });
    return `${added} ta tovar qoralamaga qo'shildi`;
  });
  revalidatePath("/boshqaruv", "layout");
  return result;
}

export async function giveBarcodes(productIds: number[], _: FormResult): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => `${await assignBarcodes(actor, productIds)} ta kod berildi`);
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}
