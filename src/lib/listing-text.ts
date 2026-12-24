import type { Card } from "@/server/catalog";
import type { PageKey } from "./i18n/pages";
import type { T } from "./i18n/core";

/** Ro'yxat sahifasining tavsifi: nechta tovar, qaysi narxda. "Eng yaxshi" kabi maqtovsiz */
export function listingText(t: T<PageKey>, cards: Card[], lead: string) {
  const shown = cards.filter((c) => c.variants.some((v) => v.available > 0));
  if (!shown.length) return lead;
  const names = [...new Set(shown.map((c) => c.name))].slice(0, 3).join(", ");
  return `${lead.replace(/[.\s]+$/, "")}. ${t("{n} ta tovar, narxi {som}dan: {names}.", { n: new Set(shown.map((c) => c.productId)).size, som: t.som(Math.min(...shown.map((c) => c.price))), names })}`;
}
