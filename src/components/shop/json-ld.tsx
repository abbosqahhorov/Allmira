import { localPath, type Lang } from "@/lib/i18n/core";
import { siteUrl } from "@/lib/seo";
import { getLang } from "@/server/i18n";

const LINKS = new Set(["url", "item", "merchantReturnLink"]);

/** Sahifa havolalari shu tildagi manzilga o'tadi. @id o'zgarmaydi: do'kon va tovar hamma tilda bitta */
function inLanguage(lang: Lang, value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((v) => inLanguage(lang, v));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === "inLanguage" ? lang : inLanguage(lang, v, k)]));
  const root = siteUrl();
  return typeof value === "string" && LINKS.has(key) && value.startsWith(root) ? siteUrl(localPath(lang, `/${value.slice(root.length)}`)) : value;
}

/** "<" almashtiriladi: tovar nomi yoki sharh orqali sahifaga kod kirita olmaydi */
export async function JsonLd({ data }: { data: unknown }) {
  const lang = await getLang();
  const shown = lang === "uz" ? data : inLanguage(lang, data);
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(shown).replace(/</g, "\\u003c") }} />;
}
