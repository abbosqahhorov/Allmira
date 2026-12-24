import { cookies } from "next/headers";
import { cache } from "react";
import { formatPhone } from "@/lib/format";
import { CUSTOMER_DAYS, endCustomerSession, endOtherSessions, findCustomer, listCustomerSessions, LOGIN_MINUTES } from "./customer-auth";

const SESSION = "allmira_xaridor";
const PENDING = "allmira_kirish";

// "lax": xaridor Telegram'dan saytga qaytganda ham cookie keladi
const options = (maxAge: number) => ({
  httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https:"), sameSite: "lax", path: "/", maxAge,
}) as const;

export const pendingLogin = async () => (await cookies()).get(PENDING)?.value;
export const savePendingLogin = async (secret: string) => (await cookies()).set(PENDING, secret, options(LOGIN_MINUTES * 60));

/** framed: brauzerdagi Telegram saytni o'z oynasi ichida ochgan. U yerda faqat shu oynaga bog'langan (partitioned) cookie ishlaydi */
export async function openCustomerSession(token: string, framed = false) {
  const jar = await cookies();
  jar.set(SESSION, token, { ...options(CUSTOMER_DAYS * 86_400), ...(framed && { sameSite: "none", secure: true, partitioned: true }) });
  jar.delete(PENDING);
}
export async function closeCustomerSession() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) await endCustomerSession(token);
  jar.delete(SESSION);
}

export const currentCustomer = cache(async () => {
  const token = (await cookies()).get(SESSION)?.value;
  return token ? findCustomer(token) : null;
});

/** Kirmagan xaridorda null */
export async function getDevices() {
  const customer = await currentCustomer(), token = (await cookies()).get(SESSION)?.value;
  return customer && token ? listCustomerSessions(customer.id, token) : null;
}
export async function closeOtherSessions() {
  const customer = await currentCustomer(), token = (await cookies()).get(SESSION)?.value;
  if (customer && token) await endOtherSessions(customer.id, token);
}

/** Sahifada ko'rsatiladigan qismi */
export async function getAccount() {
  const customer = await currentCustomer();
  return customer && { name: customer.name || "Xaridor", phone: formatPhone(customer.phone) };
}
