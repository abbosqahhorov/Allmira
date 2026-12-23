import { normalizeSearch } from "./format";

/** Yangi rang qo'shilganda saytdagi doirachasi uchun. Ro'yxatda yo'q rang doirachasiz chiqadi */
const SWATCHES: Record<string, string> = {
  qora: "#1f1d24", oq: "#ffffff", kulrang: "#9a979f", sariq: "#eac04a", pushti: "#eba6bd", bej: "#dcc9ae", "toq kok": "#26345c",
  "toq yashil": "#24503a", "och yashil": "#a9cfa0", oltinrang: "#c9a24b", kumushrang: "#c3c5ca", malina: "#b3275a", shaftoli: "#f3b795",
};
export const swatchFor = (name: string) => SWATCHES[normalizeSearch(name)] ?? null;
