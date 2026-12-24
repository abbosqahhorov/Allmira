import { iconPath, isApp } from "@/lib/app";
import { localPath } from "@/lib/i18n/core";
import { cleanLang } from "@/lib/i18n/say";
import { darkColors } from "@/lib/theme";
import { tFor } from "@/server/i18n";
import { getSiteLook } from "@/server/site";
import { staffTFor } from "@/server/staff-i18n";

export const dynamic = "force-dynamic";

/** Telefon ilovani shu ma'lumot bilan o'rnatadi: nomi, belgisi, rangi, qaysi sahifadan ochilishi */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, lang = cleanLang(query.get("til"));
  const kim = query.get("kim"), app = isApp(kim) ? kim : "sayt";
  const look = await getSiteLook(), t = tFor(lang), s = staffTFor(lang);
  const icons = [
    ...(["192", "512"] as const).map((shape) => ({ src: iconPath(app, shape), sizes: `${shape}x${shape}`, type: "image/png", purpose: "any" })),
    { src: iconPath(app, "maska"), sizes: "512x512", type: "image/png", purpose: "maskable" },
  ];
  const link = (name: string, url: string) => ({ name, url, icons: icons.slice(0, 1) });
  const own = (path: string) => localPath(lang, path);
  const body = app === "xodim" ? {
    id: "/boshqaruv", name: `${look.logoText}: ${s("Boshqaruv")}`, short_name: s("Boshqaruv"), start_url: "/boshqaruv", scope: "/boshqaruv",
    theme_color: "#ffffff", background_color: darkColors(look).deep,
    shortcuts: [link(s("Buyurtmalar"), "/boshqaruv/buyurtmalar"), link(s("Qoldiq"), "/boshqaruv/qoldiq")],
  } : {
    id: "/", name: look.logoText, short_name: look.logoText, start_url: own("/"), scope: "/",
    theme_color: look.accent, background_color: look.background, categories: ["shopping"],
    shortcuts: [link(t("Katalog"), own("/katalog")), link(t("Savat"), own("/savat")), link(t("Buyurtmalarim"), own("/kabinet/buyurtmalar"))],
  };
  return Response.json({ ...body, lang, dir: "ltr", display: "standalone", orientation: "any", icons }, {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
