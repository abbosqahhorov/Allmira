import Link from "next/link";
import { notFound } from "next/navigation";
import { TextEditor } from "@/components/admin/text-editor";
import { isPageText, pageDefinition } from "@/lib/page-texts";
import { requireStaff } from "@/server/session";
import { getPageText } from "@/server/site";

export const metadata = { title: "Matnni tahrirlash" };

export default async function TextPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const { id } = await params;
  if (!isPageText(id)) notFound();
  const page = pageDefinition(id), text = await getPageText(id);
  return (
    <>
      <div className="page-head"><h1>{page.name}</h1><div className="buttons"><Link className="button soft" href="/boshqaruv/matnlar">Hamma matnlar</Link><Link className="button soft" href={page.path} target="_blank">Saytda ko'rish</Link></div></div>
      <p className="muted">{page.help}</p>
      <div className="narrow-wide">
        <TextEditor id={id} kind={page.kind} keep={page.keep ?? 0} parts={text.parts} defaults={page.parts} labels={page.labels ?? []} noTitle={page.noTitle ?? []} legal={Boolean(page.legal)} approved={text.approved} edited={text.edited} />
      </div>
    </>
  );
}
