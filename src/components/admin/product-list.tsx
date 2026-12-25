"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { productCode } from "@/lib/format";
import type { listProductsForAdmin } from "@/server/products";
import { useT } from "./i18n";

const STATUS = { draft: "Qoralama", active: "Saytda", hidden: "Yashirin" };
type Product = Awaited<ReturnType<typeof listProductsForAdmin>>[number] & { percent: number };

/** Belgilangan tovarlar narxini birdan o'zgartirish yoki yorlig'ini chop etish mumkin */
export function ProductList({ products }: { products: Product[] }) {
  const t = useT();
  const [picked, setPicked] = useState<number[]>([]);
  const chosen = products.filter((p) => picked.includes(p.id));
  const all = chosen.length === products.length;
  return (
    <>
      {chosen.length > 0 && (
        <section className="panel bulk">
          <div className="panel-head"><h2>{t("{n} ta tovar belgilandi", { n: chosen.length })}</h2><button type="button" className="link" onClick={() => setPicked([])}>{t("Bekor qilish")}</button></div>
          <div className="buttons">
            <Link className="button" href={`/boshqaruv/tovarlar/narx?tovar=${picked.join(",")}`}>{t("Chegirma va narx")}</Link>
            <Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${picked.join(",")}`}>{t("Yorliq chop etish")}</Link>
          </div>
        </section>
      )}
      <table className="table cards bulk-table">
        <thead>
          <tr>
            <th className="tick"><input type="checkbox" checked={all} onChange={() => setPicked(all ? [] : products.map((p) => p.id))} aria-label={t("Hammasini belgilash")} /></th>
            <th>{t("Tovar")}</th><th>{t("Kategoriya")}</th><th>{t("Narxi")}</th><th className="number">{t("Qoldiq")}</th><th>{t("To'liqligi")}</th><th>{t("Holat")}</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="row-link">
              <td className="tick"><label><input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} aria-label={t("{name}ni belgilash", { name: p.name })} /></label></td>
              <td className="wide"><div className="product-cell">{p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}<span><Link href={`/boshqaruv/tovarlar/${p.id}`}>{p.name}</Link><div className="muted">{t("{id}, {n} ta variant", { id: productCode(p.id), n: p.variants })}</div></span></div></td>
              <td data-label={t("Kategoriya")}>{p.category}</td>
              <td data-label={t("Narxi")} className="nowrap price-cell">{p.salePrice ? <span><b className="sale">{t.som(p.salePrice)}</b> <s className="muted">{t.som(p.minPrice)}</s></span> : <b>{t.som(p.minPrice)}</b>}</td>
              <td data-label={t("Qoldiq")} className="number"><div>{t("{n} ta", { n: p.free })}{p.soldOut > 0 && <div className="minus">{t("{n} razmer tugagan", { n: p.soldOut })}</div>}</div></td>
              <td data-label={t("To'liqligi")} className="nowrap">{p.percent}%</td>
              <td data-label={t("Holat")}><span className={`status ${p.status}`}>{t.say(STATUS[p.status])}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
