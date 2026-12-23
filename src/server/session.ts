import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { StaffRole } from "@/lib/format";
import { findSession, SESSION_HOURS } from "./staff-auth";

const COOKIE = "allmira_xodim";

export async function openSession(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https:"),
    sameSite: "strict",
    path: "/boshqaruv",
    maxAge: SESSION_HOURS * 3600,
  });
}
export const sessionToken = async () => (await cookies()).get(COOKIE)?.value;
export const dropSessionCookie = async () => (await cookies()).delete({ name: COOKIE, path: "/boshqaruv" });

export const currentStaff = cache(async () => {
  const token = await sessionToken();
  return token ? findSession(token) : null;
});

/** Har boshqaruv sahifasi va amali shundan boshlanadi. Menyuni yashirish yetarli emas */
export async function requireStaff(...roles: StaffRole[]) {
  const actor = await currentStaff();
  if (!actor) redirect("/boshqaruv/kirish");
  if (roles.length && !roles.includes(actor.role)) redirect("/boshqaruv/ruxsat");
  return actor;
}
