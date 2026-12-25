import { UserError } from "@/lib/errors";
import { PART } from "@/lib/video";
import { can } from "@/server/actor";
import { currentStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { saveVideoPart } from "@/server/storage";

/** Videoning bitta bo'lagi: /boshqaruv/video?nom=<nomi>&bolak=0 */
export async function PUT(request: Request) {
  const [actor, t] = [await currentStaff(), await getT()];
  if (!actor || !can(actor, "tovar_ozgartirish")) return Response.json({ error: t("Qaytadan kiring") }, { status: 403 });
  if (Number(request.headers.get("content-length")) > PART) return Response.json({ error: t("Video yuklanmadi. Qayta urining") }, { status: 413 });
  const { searchParams } = new URL(request.url);
  try {
    await saveVideoPart(searchParams.get("nom") ?? "", Number(searchParams.get("bolak")), new Uint8Array(await request.arrayBuffer()));
    return Response.json({});
  } catch (error) {
    if (!(error instanceof UserError)) console.error("Video bo'lagi saqlanmadi", error);
    return Response.json({ error: t("Video yuklanmadi. Qayta urining") }, { status: 400 });
  }
}
