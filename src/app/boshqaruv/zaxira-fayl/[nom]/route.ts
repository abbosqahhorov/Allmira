import { downloadBackup } from "@/server/backup";
import { currentStaff } from "@/server/session";

export async function GET(request: Request, { params }: { params: Promise<{ nom: string }> }) {
  const actor = await currentStaff();
  if (!actor) return Response.redirect(new URL("/boshqaruv/kirish", request.url));
  if (actor.role !== "owner") return new Response(null, { status: 403 });
  const { nom } = await params;
  const file = await downloadBackup(actor, nom);
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="${nom}"`, "cache-control": "no-store" },
  });
}
