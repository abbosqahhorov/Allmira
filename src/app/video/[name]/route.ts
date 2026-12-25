import { PART, readRange, readVideoName } from "@/lib/video";
import { readVideoPart } from "@/server/storage";

export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const video = readVideoName(name);
  if (!video) return new Response("Topilmadi", { status: 404 });
  const range = readRange(request.headers.get("range"), video.size);
  if (!range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${video.size}` } });
  const part = Math.floor(range.start / PART);
  const bytes = await readVideoPart(name, part);
  if (!bytes) return new Response("Topilmadi", { status: 404 });
  const { start, end } = range;
  return new Response(new Uint8Array(bytes.subarray(start - part * PART, end + 1 - part * PART)), {
    status: 206,
    headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${video.size}`, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
