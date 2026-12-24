import { cleanLang } from "@/lib/i18n/say";
import { darkColors } from "@/lib/theme";
import { tFor } from "@/server/i18n";
import { getSiteLook } from "@/server/site";

export const dynamic = "force-dynamic";
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Internet yo'q paytda ochiladigan sahifa. Hamma narsasi ichida: telefonda saqlanadi va tashqaridan hech narsa so'ramaydi */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, lang = cleanLang(query.get("til")), staff = query.get("kim") === "xodim";
  const t = tFor(lang), look = await getSiteLook(), c = darkColors(look);
  const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${safe(t("Internet yo'q"))}</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:${look.background};color:#1d1830}main{max-width:520px;margin:0 auto;padding:64px 20px}h1{margin:0 0 8px;font-size:28px}
button,a{display:block;box-sizing:border-box;width:100%;min-height:48px;padding:12px 16px;border-radius:11px;font:inherit;font-weight:600;text-decoration:none}
button{margin:20px 0 32px;border:0;background:${look.accent};color:#fff}h2{font-size:18px;margin:0 0 10px}a{margin-bottom:8px;background:#fff;color:${c.dark}}</style>
<main><h1>${safe(t("Internet yo'q"))}</h1><p>${safe(staff ? t("Ulanish tiklansa, ishni shu yerdan davom ettirasiz.") : t("Savatingiz saqlangan. Ulanish tiklansa, davom etasiz."))}</p>
<button onclick="location.reload()">${safe(t("Qayta urinish"))}</button>${staff ? "" : `<section hidden><h2>${safe(t("Oxirgi ko'rgan tovarlaringiz"))}</h2></section>`}</main>
<script>addEventListener("online",()=>location.reload());
(async()=>{const box=document.querySelector("section");if(!box||!window.caches)return;const store=await caches.open("allmira-sahifa");
for(const key of (await store.keys()).reverse().slice(0,20)){const url=new URL(key.url);if(!url.pathname.includes("/tovar/"))continue;
const page=new DOMParser().parseFromString(await(await store.match(key)).text(),"text/html"),name=page.querySelector("h1")?.textContent;if(!name)continue;
const link=document.createElement("a");link.href=url.pathname+url.search;link.textContent=name;box.append(link);box.hidden=false}})()</script></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
}
