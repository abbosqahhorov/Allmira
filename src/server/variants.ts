import { sql } from "drizzle-orm";
import { attributes, attributeValues, variantValues } from "@/db/schema";

/**
 * "Qizil, M". So'rovda product_variants jadvali qatnashishi kerak.
 * Ustun to'liq nomi bilan yozilgan: bitta jadvalli so'rovda Drizzle jadval nomini tushirib qoldiradi.
 */
export const variantLabel = sql<string | null>`(
  select string_agg(av.value, ', ' order by a.is_visual desc, a.id)
  from ${variantValues} vv
  join ${attributeValues} av on av.id = vv.value_id
  join ${attributes} a on a.id = vv.attribute_id
  where vv.variant_id = product_variants.id
)`;

export const variantName = (product: string, label: string | null) => (label ? `${product}: ${label}` : product);

/** Variant surati: avval o'z rangidagi, bo'lmasa tovarning birinchi surati */
export const variantImage = sql<string | null>`(
  select m.path from product_media m
  where m.product_id = product_variants.product_id and m.kind = 'photo'
  order by exists(select 1 from ${variantValues} vv where vv.variant_id = product_variants.id and vv.value_id = m.value_id) desc, m.sort, m.id
  limit 1
)`;
