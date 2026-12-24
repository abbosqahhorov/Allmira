import { ImageResponse } from "next/og";
import { ICON_SHAPES, isApp, type IconShape } from "@/lib/app";
import { darkColors } from "@/lib/theme";
import { getSiteLook } from "@/server/site";

export const dynamic = "force-dynamic";

/** Ilova belgisi: do'kon nomining birinchi harfi, sayt rangida. Xodimniki to'q rangda, ikkalasi adashmaydi */
export async function GET(_: Request, { params }: { params: Promise<{ nom: string }> }) {
  const [app, shape] = (await params).nom.split("-");
  if (!isApp(app) || !shape || !Object.hasOwn(ICON_SHAPES, shape)) return new Response(null, { status: 404 });
  const size = ICON_SHAPES[shape as IconShape], look = await getSiteLook(), colors = darkColors(look);
  // Android xabar qatorida faqat oq shakl chiqadi, foni shaffof bo'lishi kerak
  const mark = shape === "xabar", round = shape === "192" || shape === "512";
  return new ImageResponse(
    <div style={{
      width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700,
      background: mark ? "transparent" : app === "xodim" ? colors.deep : look.accent, borderRadius: round ? size * 0.22 : 0, fontSize: size * (mark ? 0.95 : shape === "maska" ? 0.5 : 0.66),
    }}>
      {look.logoText[0]!.toUpperCase()}
    </div>,
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
