import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { StaffRole } from "@/lib/format";
import type { Right } from "@/lib/rights";
import { can } from "./actor";
import { CHALLENGE_MINUTES, findSession, SESSION_HOURS } from "./staff-auth";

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
/** Parol to'g'ri, ikkinchi kod kutilmoqda. Bu cookie bilan boshqaruvga kirib bo'lmaydi */
const CHALLENGE = "allmira_kod";
export async function keepChallenge(challenge: string) {
  (await cookies()).set(CHALLENGE, challenge, {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https:"),
    sameSite: "strict", path: "/boshqaruv", maxAge: CHALLENGE_MINUTES * 60,
  });
}
export const challengeToken = async () => (await cookies()).get(CHALLENGE)?.value ?? "";
export const dropChallenge = async () => (await cookies()).delete({ name: CHALLENGE, path: "/boshqaruv" });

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

/** Sanalgan huquqlarning hammasi kerak */
export async function requireRight(...rights: Right[]) {
  const actor = await requireStaff();
  if (!rights.every((r) => can(actor, r))) redirect("/boshqaruv/ruxsat");
  return actor;
}
