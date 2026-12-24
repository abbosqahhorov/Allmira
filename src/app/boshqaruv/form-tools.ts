import { ZodError } from "zod";
import { UserError } from "@/lib/errors";
import { getT } from "@/server/staff-i18n";

/** Natija va xato kodda o'zbekcha turadi, xodimga o'z tilida chiqadi */
const say = async (text: string) => (await getT()).say(text);

export type FormResult = { ok?: string; error?: string } | null;

/** Foydalanuvchi xatosini matn qilib qaytaradi, qolganini yozib qo'yib, umumiy xabar beradi */
export async function attempt(run: () => Promise<string>): Promise<FormResult> {
  try {
    return { ok: await say(await run()) };
  } catch (error) {
    if (error instanceof UserError) return { error: await say(error.message) };
    if (error instanceof ZodError) return { error: await say(error.issues[0]!.message) };
    console.error("Boshqaruv amali bajarilmadi", error);
    return { error: await say("Bajarilmadi. Sahifani yangilab, qayta urining") };
  }
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** "120 000" -> 120000, bo'sh yoki noto'g'ri yozuv -> NaN */
export function wholeNumber(value: FormDataEntryValue | null | undefined) {
  const raw = String(value ?? "").replace(/\s/g, "");
  return /^\d+$/.test(raw) ? Number(raw) : NaN;
}
export const amount = (form: FormData, name: string) => wholeNumber(form.get(name));
