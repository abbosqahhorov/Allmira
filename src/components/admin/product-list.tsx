"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { setDiscount } from "@/app/boshqaruv/manage-actions";
import { formatSom, productCode } from "@/lib/format";
import type { listProductsForAdmin } from "@/server/products";
import { ActionForm } from "./form";

const STATUS = { draft: "Qoralama", active: "Saytda", hidden: "Yashirin" };
type Product = Awaited<ReturnType<typeof listProductsForAdmin>>[number];

/** Belgilangan tovarlarga birdan chegirma qo'yish mumkin */
export function ProductList({ products, today }: { products: Product[]; today: string }) {
  const [picked, setPicked] = useState<number[]>([]);
  const chosen = products.filter((p) => picked.includes(p.id));
  const all = chosen.length === products.length;
  return (
    <>
      {chosen.length > 0 && (
        <section className="panel bulk">
          <div className="panel-head"><h2>{chosen.length} ta tovar belgilandi</h2><button type="button" className="link" onClick={() => setPicked([])}>Bekor qilish</button></div>
          <p><Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${picked.join(",")}`}>Yorliq chop etish</Link></p>
          <ActionForm action={setDiscount}>
            {chosen.map((p) => <input key={p.id} type="hidden" name="productId" value={p.id} />)}
            <div className="filters-row bare">
              <label className="field"><span>Chegirma, %</span><input name="percent" inputMode="numeric" required maxLength={2} placeholder="20" /></label>
              <label className="field"><span>Boshlanishi</span><input name="from" type="date" min={today} defaultValue={today} /></label>
              <label className="field"><span>Oxirgi kuni (ixtiyoriy)</span><input name="until" type="date" min={today} /></label>
              <button className="button">Chegirma qo'yish</button>
            </div>
            <p className="muted">Foiz asosiy narxdan hisoblanadi, eski chegirma o'rniga yangisi yoziladi. Muddat tugagach, asosiy narx o'zi qaytadi.</p>
          </ActionForm>
        </section>
      )}
      <table className="table cards bulk-table">
        <thead>
          <tr>
            <th className="tick"><input type="checkbox" checked={all} onChange={() => setPicked(all ? [] : products.map((p) => p.id))} aria-label="Hammasini belgilash" /></th>
            <th>Tovar</th><th>Kategoriya</th><th>Narxi</th><th className="number">Qoldiq</th><th>Holat</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="row-link">
              <td className="tick"><label><input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} aria-label={`${p.name}ni belgilash`} /></label></td>
              <td className="wide"><div className="product-cell">{p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}<span><Link href={`/boshqaruv/tovarlar/${p.id}`}>{p.name}</Link><div className="muted">{productCode(p.id)}, {p.variants} ta variant</div></span></div></td>
              <td data-label="Kategoriya">{p.category}</td>
              <td data-label="Narxi" className="nowrap price-cell">{p.salePrice ? <span><b className="sale">{formatSom(p.salePrice)}</b> <s className="muted">{formatSom(p.minPrice)}</s></span> : <b>{formatSom(p.minPrice)}</b>}</td>
              <td data-label="Qoldiq" className="number"><div>{p.free} ta{p.soldOut > 0 && <div className="minus">{p.soldOut} razmer tugagan</div>}</div></td>
              <td data-label="Holat"><span className={`status ${p.status}`}>{STATUS[p.status]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
