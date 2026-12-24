import type { Card } from "@/server/catalog";
import { formatSom } from "./format";

/** Ro'yxat sahifasining tavsifi: nechta tovar, qaysi narxda. "Eng yaxshi" kabi maqtovsiz */
export function listingText(cards: Card[], lead: string) {
  const shown = cards.filter((c) => c.variants.some((v) => v.available > 0));
  if (!shown.length) return lead;
  const names = [...new Set(shown.map((c) => c.name))].slice(0, 3).join(", ");
  return `${lead.replace(/[.\s]+$/, "")}. ${new Set(shown.map((c) => c.productId)).size} ta tovar, narxi ${formatSom(Math.min(...shown.map((c) => c.price)))}dan: ${names}.`;
}
