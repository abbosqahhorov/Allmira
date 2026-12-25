import "@/styles/shop.css";
import "@/styles/pages.css";
import "@/styles/fonts.css";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { AddedDrawer } from "@/components/shop/added";
import { CartKeeper } from "@/components/shop/cart-keeper";
import { ClosedPage } from "@/components/shop/closed";
import { BottomNav, Header, Languages } from "@/components/shop/header";
import { OfflineNotice } from "@/components/shop/offline";
import { MiniApp } from "@/components/shop/telegram";
import { Toaster } from "@/components/shop/toast";
import { Visit } from "@/components/shop/visit";
import { getCategories, getCollections } from "@/server/catalog";
import { getClosedFor } from "@/server/closed";
import { currentCustomer } from "@/server/customer-session";
import { getContacts } from "@/server/contacts";
import { getMyZone } from "@/server/prefs";
import { getSearchCodes } from "@/server/seo";
import { getShownLook, getShownText } from "@/server/site";
import { themeColors, themeCss } from "@/lib/theme";
import { Logo } from "@/components/shop/logo";
import { PreviewBar } from "@/components/shop/preview-bar";
import { I18nProvider, Link } from "@/components/shop/i18n";
import { AppHelper } from "@/components/install";
import { DeliveryDay } from "@/components/shop/delivery-day";
import { addDays, tashkentDay } from "@/lib/format";
import { iconPath, manifestPath } from "@/lib/app";
import { clientWords, getLang, getT } from "@/server/i18n";

// Narx va qoldiq har so'rovda bazadan olinadi
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [[main], look, codes] = await Promise.all([getShownText("umumiy").then((t) => t.parts), getShownLook(), getSearchCodes()]);
  return {
    manifest: manifestPath("sayt", await getLang()), icons: { apple: iconPath("sayt", "telefon") }, appleWebApp: { capable: true, title: look.logoText, statusBarStyle: "default" },
    title: { default: main!.title, template: `%s | ${look.logoText}` }, description: main!.text,
    verification: { google: codes.google || undefined, yandex: codes.yandex || undefined, other: codes.bing ? { "msvalidate.01": codes.bing } : undefined },
  };
}
export async function generateViewport() {
  return { themeColor: themeColors(await getShownLook()).accent };
}

/** Shu hududga eng yaqin yetkazish kuni, xaridor hududini tanlagan bo'lsa */
function deliveryDay(t: Awaited<ReturnType<typeof getT>>, daysMin: number) {
  if (daysMin <= 0) return t("Bugun yetkazamiz");
  return daysMin === 1 ? t("Ertaga yetkazamiz") : t("{day} yetkazamiz", { day: t.day(addDays(tashkentDay(), daysMin)) });
}

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  const [categories, allCollections, contacts, zone, look, { parts: texts }, customer] = await Promise.all([
    getCategories(), getCollections(), getContacts(), getMyZone(), getShownLook(), getShownText("umumiy"), currentCustomer(),
  ]);
  const logo = <Logo text={look.logoText} image={look.logoImage} />;
  const collections = allCollections.map(({ slug, name }) => ({ slug, name }));
  const outside = (href: string, name: string) => href && <a href={href} target="_blank" rel="noreferrer">{name}</a>;
  const { lang } = t;
  const closed = await getClosedFor();
  if (closed && !closed.passed) return <><style dangerouslySetInnerHTML={{ __html: themeCss(look) }} /><ClosedPage logo={logo} until={closed.until} contacts={contacts} /></>;
  return (
    <I18nProvider lang={lang} words={clientWords(lang)}>
      {/* Ranglar cleanTheme'dan o'tgan: bu yerga faqat #rrggbb va ro'yxatdagi shrift nomi tushadi */}
      <style dangerouslySetInnerHTML={{ __html: themeCss(look) }} />
      {look.isPreview && <PreviewBar />}
      {closed && <p className="offline">Sayt xaridorlarga yopiq, uni faqat siz ko'ryapsiz. <a href="/boshqaruv/sozlamalar"><u>Sozlamalar</u></a></p>}
      <Suspense><Header logo={logo} categories={categories} collections={collections} zone={zone?.name ?? null} /></Suspense>
      <OfflineNotice />
      {customer && <CartKeeper />}
      <DeliveryDay value={zone && deliveryDay(t, zone.daysMin)}><main>{children}</main></DeliveryDay>
      <footer className="footer">
        <div className="wrap footer-telegram">
          <div><h2>{texts[2]!.title}</h2><p>{texts[2]!.text}</p></div>
          {contacts.telegram
            ? <a className="button" href={contacts.telegram} target="_blank" rel="noreferrer"><Icon name="send" /> {t("Kanalga o'tish")}</a>
            : <Link className="button" href="/aloqa"><Icon name="send" /> {t("Bizga yozish")}</Link>}
        </div>
        <div className="wrap footer-grid">
          <div>
            <div className="logo">{logo}</div>
            <p>{texts[1]!.text}</p>
            <div className="footer-social">
              {outside(contacts.telegram, "Telegram")}{outside(contacts.instagram, "Instagram")}
              {contacts.phone && <a href={`tel:${contacts.phone}`}>{contacts.phone}</a>}
            </div>
            <Suspense><Languages full /></Suspense>
          </div>
          <nav aria-label={t("Bo'limlar")}>
            <b>{t("Bo'limlar")}</b>
            {categories.filter((c) => c.parentId === null).map((c) => <Link key={c.id} href={`/katalog/${c.slug}`}>{c.name}</Link>)}
            <Link href="/toplamlar">{t("To'plamlar")}</Link>
            <Link href="/ona-bola">{t("Ona-bola to'plamlari")}</Link>
            <Link href="/sovgalar">{t("Sovg'alar")}</Link>
            <Link href="/yangi">{t("Yangi kelganlar")}</Link>
            <Link href="/chegirmalar">{t("Chegirmalar")}</Link>
          </nav>
          <nav aria-label={t("Xaridorga")}>
            <b>{t("Xaridorga")}</b>
            <Link href="/kuzatish">{t("Buyurtmam qayerda?")}</Link>
            <Link href="/ilova">{t("Telefon ilovasi")}</Link>
            <Link href="/yetkazish">{t("Yetkazish va to'lov")}</Link>
            <Link href="/almashtirish">{t("Almashtirish va qaytarish")}</Link>
            <Link href="/razmerlar">{t("Razmer jadvali")}</Link>
            <Link href="/parvarish">{t("Kiyimni parvarish qilish")}</Link>
            <Link href="/savollar">{t("Ko'p so'raladigan savollar")}</Link>
          </nav>
          <nav aria-label={t("Kompaniya")}>
            <b>{t("Kompaniya")}</b>
            <Link href="/haqimizda">{t("Biz haqimizda")}</Link>
            <Link href="/dokonlar">{t("Do'konlar")}</Link>
            <Link href="/aloqa">{t("Aloqa")}</Link>
            <Link href="/ish">{t("Ish joylari")}</Link>
            <Link href="/oferta">{t("Ommaviy oferta")}</Link>
            <Link href="/maxfiylik">{t("Shaxsiy ma'lumotlar")}</Link>
          </nav>
        </div>
        {process.env.NAMUNA === "1" && <p className="wrap footer-note">{t("Bu sinov sayti. Tovar, narx, baho va sharhlar namuna, suratlarni sun'iy intellekt yaratgan.")}</p>}
      </footer>
      <BottomNav categories={categories} collections={collections} />
      <AddedDrawer />
      <Toaster />
      <AppHelper />
      <MiniApp />
      {!look.isPreview && <Visit />}
    </I18nProvider>
  );
}
