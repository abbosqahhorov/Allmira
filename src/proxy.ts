import { and, eq } from "drizzle-orm";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { db } from "@/db";
import { adLinks, adVisits } from "@/db/schema";
import { AD_COOKIE, AD_DAYS, AD_PARAM, VISITOR_COOKIE } from "@/lib/ads";

async function recordVisit(code: string, visitorId: string) {
  const [link] = await db.select({ id: adLinks.id }).from(adLinks).where(and(eq(adLinks.code, code), eq(adLinks.isActive, true)));
  if (link) await db.insert(adVisits).values({ adLinkId: link.id, visitorId }).onConflictDoNothing();
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const code = request.nextUrl.searchParams.get(AD_PARAM);
  const response = NextResponse.next();
  if (!code || code.length > 40) return response;
  const saved = request.cookies.get(VISITOR_COOKIE)?.value;
  const visitorId = saved && UUID.test(saved) ? saved : crypto.randomUUID();
  const options = { maxAge: AD_DAYS * 86_400, httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" } as const;
  response.cookies.set(AD_COOKIE, code, options);
  response.cookies.set(VISITOR_COOKIE, visitorId, options);
  event.waitUntil(recordVisit(code, visitorId).catch((error: unknown) => console.error("Reklama yozilmadi", error)));
  return response;
}

export const config = {
  matcher: [{ source: "/((?!_next|boshqaruv|rasm|namuna).*)", has: [{ type: "query", key: "r" }] }],
};
