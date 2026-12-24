import type { MetadataRoute } from "next";
import { LANGS, localPath } from "@/lib/i18n/core";
import { isOpenToSearch, siteUrl } from "@/lib/seo";

/** Hamma qidiruv va AI robotiga bir xil ruxsat: ro'yxatdagi yopiq sahifalardan boshqasi ochiq */
const PRIVATE = ["/boshqaruv", "/telegram", "/kabinet", "/savat", "/qidiruv", "/surat", "/skaner"];
/** Filtr va saralash bir xil tovarlarni minglab manzilda takrorlaydi */
const FILTERED = ["/katalog*?", "/toplam/*?", "/chegirmalar?"];
const everyLang = (paths: string[]) => LANGS.flatMap((lang) => paths.map((path) => localPath(lang, path)));
const AI_BOTS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent", "Bytespider", "Amazonbot",
];

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (isOpenToSearch()) return { rules: { userAgent: "*", allow: "/", disallow: everyLang([...PRIVATE, ...FILTERED]) }, sitemap: siteUrl("/sitemap.xml") };
  // Sinov sayti: Google sahifadagi "noindex"ni o'qiy olishi uchun unga yo'l ochiq, AI robotlariga yopiq
  return { rules: [{ userAgent: AI_BOTS, disallow: "/" }, { userAgent: "*", disallow: everyLang(PRIVATE) }] };
}
