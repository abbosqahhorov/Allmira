import { ImageResponse } from "next/og";
import { getSiteLook } from "@/server/site";

export const size = { width: 96, height: 96 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

/** Brauzer va Google natijasidagi belgi: do'kon nomining birinchi harfi, sayt rangida */
export default async function SiteIcon() {
  const look = await getSiteLook();
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 22, background: look.accent, color: "#fff", fontSize: 66, fontWeight: 700 }}>
      {look.logoText[0]!.toUpperCase()}
    </div>,
    { ...size, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
