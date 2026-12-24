import Link from "next/link";
import { Icon } from "@/components/icon";
import { PAGE_TEXTS, pageDefinition, type PageTextId } from "@/lib/page-texts";
import { requireStaff } from "@/server/session";
import { getPageText } from "@/server/site";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sayt matnlari") });

export default async function TextsPage() {
  const t = await getT();
  await requireStaff("owner");
  const rows = await Promise.all((Object.keys(PAGE_TEXTS) as PageTextId[]).map(async (id) => ({ id, page: pageDefinition(id), text: await getPageText(id) })));
  return (
    <>
      <h1>{t("Sayt matnlari")}</h1>
      <section className="panel narrow-wide">
        <ul className="attention">
          {rows.map(({ id, page, text }) => (
            <li key={id}>
              <Link href={`/boshqaruv/matnlar/${id}`}>
                <Icon name="message" />
                <span><b>{t.say(page.name)}</b>{page.legal && !text.approved ? t("Qoralama: yurist ko'rib chiqishi kerak") : text.edited ? t("O'zingiz o'zgartirgansiz") : t("{n} ta qism, asl matn", { n: text.parts.length })}</span>
                <Icon name="right" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <p className="muted">{t.rich("Banner yozuvlari {banners} bo'limida, bosh sahifa sarlavhalari {look}da, telefon va havolalar {settings}da.", {
        banners: <Link key="b" className="link" href="/boshqaruv/bannerlar">{t("Bannerlar")}</Link>, look: <Link key="l" className="link" href="/boshqaruv/korinish?tur=bosh">{t("Sayt ko'rinishi")}</Link>, settings: <Link key="s" className="link" href="/boshqaruv/sozlamalar">{t("Sozlamalar")}</Link>,
      })}</p>
    </>
  );
}
