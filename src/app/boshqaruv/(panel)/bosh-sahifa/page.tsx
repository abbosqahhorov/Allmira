import Link from "next/link";
import { HomeEditor } from "@/components/admin/home-editor";
import { Icon } from "@/components/icon";
import { tashkentDay } from "@/lib/format";
import { rowCards } from "@/lib/home";
import { getRawCards, getRawCategories, inStock, oneEach, withDescendants } from "@/server/catalog";
import { getRawBanners } from "@/server/content";
import { listLooks } from "@/server/looks";
import { listBanners, listCollections } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { getHomeSections } from "@/server/site";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Bosh sahifa") });

export default async function HomeAdminPage() {
  const t = await getT();
  await requireRight("sayt");
  const [sections, all, categories, collections, banners, live, looks] = await Promise.all([getHomeSections(), getRawCards(), getRawCategories(), listCollections(), listBanners(), getRawBanners(), listLooks()]);
  const cards = all.filter(inStock);
  const nameOf = (c: (typeof categories)[number]) => [categories.find((x) => x.id === c.parentId)?.name, c.name].filter(Boolean).join(", ");
  const counts = Object.fromEntries(sections.filter((s) => s.kind === "qator").map((s) => [s.source, oneEach(rowCards(s.source, cards, (id) => withDescendants(categories, id))).length]));
  const parts = [
    ["/bannerlar", "image", t("Bannerlar"), live.length ? t("Hozir saytda {n} ta, jami {of} ta", { n: live.length, of: banners.length }) : t("Hozir o'zi yig'ilgan banner chiqyapti")],
    ["/toplamlar", "grid", t("To'plamlar"), t("Jami {n} ta. Birinchi uchtasi bosh sahifada", { n: collections.length })],
    ["/obrazlar", "heart", t("Obrazlar"), t("Yoqilgani {n} ta", { n: looks.filter((l) => l.isActive).length })],
    ["/ona-bola", "users", t("Ona-bola to'plamlari"), t("Ona va bola kiyimi birga")],
    ["/matnlar", "message", t("Sayt matnlari"), t("Afzalliklar va boshqa yozuvlar")],
  ] as const;
  return (
    <>
      <div className="page-head"><h1>{t("Bosh sahifa")}</h1><Link className="button soft" href="/" target="_blank">{t("Saytni ochish")}</Link></div>
      <div className="columns main-first">
        <section className="panel">
          <p className="muted">{t("Belgini olsangiz, qism saytda ko'rinmaydi. Tovari yo'q qism o'zi yashirinadi.")}</p>
          <HomeEditor
            saved={sections} today={tashkentDay()} counts={counts}
            collections={collections.map((c) => ({ id: c.id, name: c.name }))}
            categories={categories.map((c) => ({ id: c.id, name: nameOf(c) }))}
            products={oneEach(all).map((c) => ({ id: c.productId, name: c.name }))}
          />
        </section>
        <section className="panel">
          <h2>{t("Ichidagi narsalar")}</h2>
          <ul className="attention">
            {parts.map(([href, icon, name, text]) => <li key={href}><Link href={`/boshqaruv${href}`}><Icon name={icon} /><span><b>{name}</b>{text}</span><Icon name="right" /></Link></li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
