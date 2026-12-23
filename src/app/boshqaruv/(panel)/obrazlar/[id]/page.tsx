import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { LookEditor } from "@/components/admin/look-editor";
import { getAllCards } from "@/server/catalog";
import { getLookForAdmin } from "@/server/looks";
import { requireStaff } from "@/server/session";
import { switchLook } from "../../../site-actions";

export const metadata = { title: "Obraz" };

export default async function LookPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const look = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getLookForAdmin(id) : null;
  if (!look) notFound();
  const options = (await getAllCards()).map((c) => ({ key: c.key, productId: c.productId, valueId: c.color?.id ?? null, name: [c.name, c.color?.name.toLowerCase()].filter(Boolean).join(", ") }));
  return (
    <>
      <div className="page-head">
        <h1>{look.title}</h1>
        <div className="buttons">
          <Link className="button soft" href="/boshqaruv/obrazlar">Hamma obrazlar</Link>
          <ActionForm action={switchLook.bind(null, id)}><button className={`button ${look.isActive ? "danger" : ""}`} name="action" value={look.isActive ? "hide" : "show"}>{look.isActive ? "Bosh sahifadan olish" : "Bosh sahifaga chiqarish"}</button></ActionForm>
        </div>
      </div>
      <LookEditor look={look} options={options} />
      {!look.isActive && <details><summary className="link">Obrazni o'chirish</summary><ActionForm action={switchLook.bind(null, id)}><button className="button danger" name="action" value="delete">Ha, o'chirilsin</button></ActionForm></details>}
    </>
  );
}
