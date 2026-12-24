import { timingSafeEqual } from "node:crypto";
import { makeBackup } from "@/server/backup";
import { remindCarts } from "@/server/cart-reminders";
import { sendEvening } from "@/server/evening";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Belgilangan soatda o'zi bajariladigan ishlar. Jadvali vercel.json'da, boshqa serverda cron shu manzilni chaqiradi */
const JOBS: Record<string, () => Promise<{ ok: boolean }>> = { zaxira: makeBackup, hisobot: sendEvening, savat: remindCarts };

function allowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? ""), right = Buffer.from(`Bearer ${secret}`);
  return given.length === right.length && timingSafeEqual(given, right);
}

export async function GET(request: Request, { params }: { params: Promise<{ nima: string }> }) {
  if (!allowed(request)) return new Response(null, { status: 401 });
  const { nima } = await params;
  if (!Object.hasOwn(JOBS, nima)) return new Response(null, { status: 404 });
  const { ok } = await JOBS[nima]!();
  return Response.json({ ok }, { status: ok ? 200 : 500 });
}
