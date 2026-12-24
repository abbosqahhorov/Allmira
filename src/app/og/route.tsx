import { ImageResponse } from "next/og";
import { getShownText, getSiteLook } from "@/server/site";

export const dynamic = "force-dynamic";

/** Havola Telegram yoki Instagram'da ulashilganda chiqadigan surat: do'kon nomi va rangi */
export async function GET() {
  const [look, { parts }] = await Promise.all([getSiteLook(), getShownText("umumiy")]);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 90, background: look.accent, color: "#fff" }}>
      <div style={{ fontSize: 150, fontWeight: 700, letterSpacing: -5 }}>{look.logoText}</div>
      <div style={{ fontSize: 46, marginTop: 24, opacity: 0.9 }}>{parts[1]!.text}</div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
