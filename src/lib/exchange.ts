import { formatSom } from "./format";

export const DEFECT = "Nuqsoni bor";
export const EXCHANGE_REASONS = ["Kichik keldi", "Katta keldi", "Rangi boshqacha ekan", DEFECT, "Boshqa sabab"] as const;

/**
 * Mijoz to'lagan narxga ikki razmerning bugungi narxidagi farq qo'shiladi.
 * Shunda chegirma tugab, hamma razmer qimmatlagan bo'lsa ham, mijoz razmer uchun qo'shimcha to'lamaydi.
 */
export const replacementPrice = (paid: number, oldNow: number, newNow: number) => Math.max(0, paid + newNow - oldNow);

export type ExchangeRequest = {
  orderItemId: number;
  qty: number;
  reason: string;
  /** Bo'sh bo'lsa, pul qaytariladi */
  newVariantId: number | null;
  storeId: number;
  byCourier: boolean;
};

/** Holat belgisining rangi */
export const EXCHANGE_TONE = { requested: "new", approved: "in_transit", received: "in_transit", completed: "delivered", rejected: "cancelled" };

export const priceDifferenceText = (difference: number) =>
  difference === 0 ? "Yo'q" : difference > 0 ? `Mijoz ${formatSom(difference)} qo'shadi` : `Mijozga ${formatSom(-difference)} qaytadi`;
