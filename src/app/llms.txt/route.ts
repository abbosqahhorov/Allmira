import { isOpenToSearch } from "@/lib/seo";
import { llmsText } from "@/server/seo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isOpenToSearch()) return new Response("Sinov sayti\n", { status: 404 });
  return new Response(await llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
