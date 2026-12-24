import { headers } from "next/headers";
import { z, ZodError } from "zod";
import { clientIp } from "@/server/request";
import { recordInterest, recordSearch, recordVisit } from "@/server/visits";

const id = z.number().int().positive().max(2_147_483_647);
const message = z.union([
  z.object({ path: z.string().max(300), from: z.string().max(1500).default("") }),
  z.object({ cart: id }),
  z.object({ like: id }),
  z.object({ query: z.string().max(80), found: z.boolean() }),
]);

/** Sahifa ochilgani, savatga qo'shilgani va qidiruvni brauzer aytadi: robotlar va oldindan yuklangan sahifalar hisobga tushmaydi */
export async function POST(request: Request) {
  const head = await headers();
  const done = new Response(null, { status: 204 });
  if (head.get("sec-fetch-site") && head.get("sec-fetch-site") !== "same-origin") return done;
  const body = await request.text();
  if (body.length > 2000) return done;
  try {
    const told = message.parse(JSON.parse(body));
    const visitor = { ip: await clientIp(), userAgent: head.get("user-agent") ?? "" };
    if ("path" in told) await recordVisit({ ...visitor, path: told.path, referrer: told.from, host: (head.get("host") ?? "").split(":")[0]! });
    else if ("query" in told) await recordSearch({ ...visitor, ...told });
    else await recordInterest("cart" in told ? { ...visitor, kind: "cart", variantId: told.cart } : { ...visitor, kind: "like", productId: told.like });
  } catch (error) {
    // Hisob yozilmasa ham xaridorga sezilmaydi
    if (!(error instanceof SyntaxError || error instanceof ZodError)) console.error("Tashrif yozilmadi", error);
  }
  return done;
}
