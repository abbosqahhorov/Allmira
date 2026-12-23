import { formatSom } from "@/lib/format";

export function Price({ price, regularPrice, from }: { price: number; regularPrice: number; from?: boolean }) {
  const onSale = price < regularPrice;
  return (
    <span className="price">
      <b className={onSale ? "sale" : undefined}>{formatSom(price)}{from && "dan"}</b>
      {onSale && <s>{formatSom(regularPrice)}</s>}
    </span>
  );
}
