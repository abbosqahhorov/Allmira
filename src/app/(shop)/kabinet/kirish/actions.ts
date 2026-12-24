"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { UserError } from "@/lib/errors";
import { formatPhone } from "@/lib/format";
import { finishLogin, findCustomer, openForTelegram, startLogin } from "@/server/customer-auth";
import { closeCustomerSession, closeOtherSessions, currentCustomer, openCustomerSession, pendingLogin, savePendingLogin } from "@/server/customer-session";
import { muteCart } from "@/server/cart-reminders";
import { muteOrderNews } from "@/server/customer-news";
import { sayError } from "@/server/i18n";
import { clientIp } from "@/server/request";
import { readLaunch } from "@/server/telegram";
import type { Account } from "@/components/shop/account";

export type LoginResult = { error: string } | { account: Account } | null;

async function attempt(run: () => Promise<LoginResult>): Promise<LoginResult> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof UserError) return { error: await sayError(error.message) };
    console.error("Xaridor kirolmadi", error);
    return { error: await sayError("Hozir kirib bo'lmadi. Birozdan keyin qayta urining") };
  }
}

export async function begin(): Promise<LoginResult> {
  return attempt(async () => {
    await savePendingLogin(await startLogin(await clientIp()));
    return null;
  });
}

export async function confirm(_: LoginResult, form: FormData): Promise<LoginResult> {
  return attempt(async () => {
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) throw new UserError("Botdan kelgan 6 ta raqamni yozing");
    const secret = await pendingLogin();
    if (!secret) throw new UserError("Kod eskirgan. Kirishni qaytadan boshlang");
    const token = await finishLogin(secret, code, (await headers()).get("user-agent") ?? "");
    await openCustomerSession(token);
    const customer = (await findCustomer(token))!;
    return { account: { name: customer.name, phone: formatPhone(customer.phone) } };
  });
}

/**
 * Do'kon Telegram ichida ochilganda. "in": endi kirdi, "same": oldindan kirgan, "phone": raqami hali ulanmagan.
 * null: Telegram imzosi mos emas yoki do'kon o'chirilgan, sayt odatdagidek ishlayveradi.
 */
export async function enterFromTelegram(launch: string, framed: boolean): Promise<"in" | "same" | "phone" | null> {
  try {
    const user = await readLaunch(String(launch));
    if (!user) return null;
    const now = await currentCustomer();
    const opened = await openForTelegram(user.id, (await headers()).get("user-agent") ?? "", now?.id ?? null);
    if (opened) {
      if (opened.token) await openCustomerSession(opened.token, framed === true);
      return opened.token ? "in" : "same";
    }
    // Telegram'da boshqa hisobga o'tilgan: oldingi odamning kabineti ochiq qolmaydi
    if (now) await closeCustomerSession();
    return "phone";
  } catch (error) {
    console.error("Telegram'dan kirilmadi", error);
    return null;
  }
}

export async function signOutOthers() {
  await closeOtherSessions();
  revalidatePath("/", "layout");
}

export async function switchOrderNews(on: boolean) {
  const customer = await currentCustomer();
  if (customer) await muteOrderNews({ id: customer.id }, !on);
  revalidatePath("/", "layout");
}

export async function switchCartNews(on: boolean) {
  const customer = await currentCustomer();
  if (customer) await muteCart({ id: customer.id }, !on);
  revalidatePath("/", "layout");
}

export async function signOut() {
  await closeCustomerSession();
}
