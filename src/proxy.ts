import { and, eq } from "drizzle-orm";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { db } from "@/db";
import { adLinks, adVisits } from "@/db/schema";
import { LANG_HEADER, splitPath } from "@/lib/i18n/core";
import { AD_COOKIE, AD_DAYS, AD_PARAM, VISITOR_COOKIE } from "@/lib/ads";

async function recordVisit(code: string, visitorId: string) {
  const [link] = await db.select({ id: adLinks.id }).from(adLinks).where(and(eq(adLinks.code, code), eq(adLinks.isActive, true)));
  if (link) await db.insert(adVisits).values({ adLinkId: link.id, visitorId }).onConflictDoNothing();
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Tildan tashqari manzillar: /ru/boshqaruv kabi yozilsa, tilsiz manzilga o'tadi */
const NO_LANGUAGE = /^\/(boshqaruv|telegram|og|icon|robots\.txt|sitemap\.xml|llms\.txt|namuna|rasm|video|belgi|ishlar|oflayn|sw\.js|ilova\.webmanifest)(\/|$)/;

/** /ru/katalog ichkarida /katalog bo'lib ochiladi, tili sarlavhada boradi. Brauzerdagi manzil o'zgarmaydi */
function inLanguage(request: NextRequest) {
  const { lang, path } = splitPath(request.nextUrl.pathname);
  const headers = new Headers(request.headers);
  headers.delete(LANG_HEADER);
  if (lang === "uz") return NextResponse.next({ request: { headers } });
  const url = request.nextUrl.clone();
  url.pathname = path;
  if (NO_LANGUAGE.test(path)) return NextResponse.redirect(url);
  headers.set(LANG_HEADER, lang);
  return NextResponse.rewrite(url, { request: { headers } });
}

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const code = request.nextUrl.searchParams.get(AD_PARAM);
  const response = inLanguage(request);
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
  matcher: [
    "/ru", "/ru/:path*", "/en", "/en/:path*",
    { source: "/((?!_next|boshqaruv|rasm|namuna).*)", has: [{ type: "query", key: "r" }] },
  ],
};
