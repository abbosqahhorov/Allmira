import Link from "next/link";
import { Icon } from "@/components/icon";
import { PAGE_TEXTS, pageDefinition, type PageTextId } from "@/lib/page-texts";
import { requireStaff } from "@/server/session";
import { getPageText } from "@/server/site";

export const metadata = { title: "Sayt matnlari" };

export default async function TextsPage() {
  await requireStaff("owner");
  const rows = await Promise.all((Object.keys(PAGE_TEXTS) as PageTextId[]).map(async (id) => ({ id, page: pageDefinition(id), text: await getPageText(id) })));
  return (
    <>
      <h1>Sayt matnlari</h1>
      <section className="panel narrow-wide">
        <ul className="attention">
          {rows.map(({ id, page, text }) => (
            <li key={id}>
              <Link href={`/boshqaruv/matnlar/${id}`}>
                <Icon name="message" />
                <span><b>{page.name}</b>{page.legal && !text.approved ? "Qoralama: yurist ko'rib chiqishi kerak" : text.edited ? "O'zingiz o'zgartirgansiz" : `${text.parts.length} ta qism, asl matn`}</span>
                <Icon name="right" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <p className="muted">Banner yozuvlari <Link className="link" href="/boshqaruv/bannerlar">Bannerlar</Link> bo'limida, bosh sahifa sarlavhalari <Link className="link" href="/boshqaruv/korinish?tur=bosh">Sayt ko'rinishi</Link>da, telefon va havolalar <Link className="link" href="/boshqaruv/sozlamalar">Sozlamalar</Link>da.</p>
    </>
  );
}
