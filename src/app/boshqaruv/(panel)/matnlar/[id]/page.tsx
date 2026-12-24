import Link from "next/link";
import { notFound } from "next/navigation";
import { TextEditor } from "@/components/admin/text-editor";
import { isPageText, pageDefinition } from "@/lib/page-texts";
import { requireStaff } from "@/server/session";
import { getPageText } from "@/server/site";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Matnni tahrirlash") });

export default async function TextPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const { id } = await params;
  if (!isPageText(id)) notFound();
  const page = pageDefinition(id), text = await getPageText(id);
  return (
    <>
      <div className="page-head"><h1>{t.say(page.name)}</h1><div className="buttons"><Link className="button soft" href="/boshqaruv/matnlar">{t("Hamma matnlar")}</Link><Link className="button soft" href={page.path} target="_blank">{t("Saytda ko'rish")}</Link></div></div>
      <p className="muted">{page.help && t.say(page.help)}</p>
      <div className="narrow-wide">
        <TextEditor id={id} kind={page.kind} keep={page.keep ?? 0} parts={text.parts} defaults={page.parts} labels={(page.labels ?? []).map(t.say)} noTitle={page.noTitle ?? []} legal={Boolean(page.legal)} approved={text.approved} edited={text.edited} />
      </div>
    </>
  );
}
