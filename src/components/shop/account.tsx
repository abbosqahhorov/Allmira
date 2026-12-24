"use client";

import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { getMyOrders, type MyOrder } from "@/app/(shop)/actions";
import { signOut, signOutOthers } from "@/app/(shop)/kabinet/kirish/actions";
import { formatPhone, normalizePhone, ORDER_STATUS } from "@/lib/format";
import type { UiKey } from "@/lib/i18n/ui";
import { ADULT_LABELS, CHILD_LABELS } from "@/lib/sizes";
import { mySizes, NO_PREFS, type Prefs } from "@/lib/prefs";
import { stopPush } from "../push";
import { Icon, type IconName } from "../icon";
import { MySizes, storePrefs } from "./filters";
import { useUnread } from "./notices";
import { SizeFinder } from "./size-finder";
import { addToCart, forgetMe, rememberOrder, saveAddresses, saveProfile, setQty, useAddresses, useFavorites, useMyOrders, useProfile } from "./store";
import { toast } from "./toast";
import { Link, usePath, useRouter, useT } from "./i18n";

const MENU: [string, IconName, UiKey][] = [
  ["/kabinet", "user", "Kabinet"],
  ["/kabinet/buyurtmalar", "bag", "Buyurtmalarim"],
  ["/kabinet/xabarlar", "bell", "Xabarlar"],
  ["/kabinet/bonus", "wallet", "Bonusim"],
  ["/sevimlilar", "heart", "Sevimlilar"],
  ["/kabinet/razmerlarim", "ruler", "Razmerlarim"],
  ["/kabinet/manzillar", "store", "Manzillarim"],
  ["/kabinet/profil", "filter", "Ma'lumotlarim"],
];

export type Account = { name: string; phone: string };

export function AccountMenu({ customer }: { customer: Account | null }) {
  const t = useT();
  const path = usePath();
  const saved = useProfile();
  const profile = saved ?? customer;
  const unread = useUnread();
  return (
    <>
      <aside aria-label={t("Kabinet")}>
        <div className="account-user"><i>{profile?.name[0]?.toUpperCase() ?? <Icon name="user" />}</i><span><b>{profile?.name ?? t("Mehmon")}</b>{profile?.phone}</span></div>
        {MENU.map(([href, icon, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon} />{t(name)}{href === "/kabinet/xabarlar" && unread > 0 && <em className="count">{unread}</em>}</Link>)}
      </aside>
      {path !== "/kabinet" && <Link className="link account-back" href="/kabinet"><Icon name="left" /> {t("Kabinet")}</Link>}
    </>
  );
}

/** Tugagan yoki bekor bo'lgan buyurtmani qaytadan savatga soladi. Sotuvda yo'q o'lcham savatga tushmaydi */
export function OrderAgain({ items, missing }: { items: { variantId: number; qty: number }[]; missing: number }) {
  const t = useT();
  const router = useRouter();
  return (
    <button
      type="button" className="button soft"
      onClick={() => {
        for (const { variantId, qty } of items) { addToCart(variantId); setQty(variantId, qty); }
        if (missing) toast({ text: t("{n} ta tovar hozir sotuvda yo'q", { n: missing }) });
        router.push("/savat");
      }}
    >
      {t("Yana buyurtma berish")}
    </button>
  );
}

/** Kuzatish sahifasi ochilganda buyurtma shu qurilmaning kabinetiga qo'shiladi */
export function RememberOrder({ token }: { token: string }) {
  useEffect(() => rememberOrder(token), [token]);
  return null;
}

function useOrders() {
  const tokens = useMyOrders();
  const [state, setState] = useState<{ orders: MyOrder[] | null; failed: boolean }>({ orders: null, failed: false });
  useEffect(() => {
    let current = true;
    getMyOrders(tokens).then(
      (orders) => { if (current) setState({ orders, failed: false }); },
      () => { if (current) setState({ orders: null, failed: true }); },
    );
    return () => { current = false; };
  }, [tokens]);
  return state;
}
const FINISHED = ["delivered", "cancelled"];

export function AccountHome({ prefs, customer, canSignIn, bonus }: { bonus: number; prefs: Prefs; customer: Account | null; canSignIn: boolean }) {
  const t = useT();
  const profile = useProfile() ?? customer;
  const { orders } = useOrders();
  const favorites = useFavorites().length;
  const addresses = useAddresses().length;
  const unread = useUnread();
  const active = orders?.find((o) => !FINISHED.includes(o.status));
  const tiles: [string, IconName, string, string][] = [
    ["/kabinet/buyurtmalar", "bag", t("Buyurtmalarim"), orders?.length ? t("{n} ta", { n: orders.length }) : t("Hali yo'q")],
    ["/kabinet/xabarlar", "bell", t("Xabarlar"), unread ? t("{n} ta yangi", { n: unread }) : t("Buyurtma va narx yangiliklari")],
    ["/kabinet/bonus", "wallet", t("Bonusim"), bonus ? t("{n} bonus", { n: bonus.toLocaleString("ru-RU") }) : t("Har xariddan yig'iladi")],
    ["/sevimlilar", "heart", t("Sevimlilar"), favorites ? t("{n} ta tovar", { n: favorites }) : t("Hali bo'sh")],
    ["/kabinet/razmerlarim", "ruler", t("Razmerlarim"), [prefs.adult && t("Men {adult}", { adult: prefs.adult }), prefs.child && t("bolam {child}", { child: prefs.child })].filter(Boolean).join(", ") || t("Belgilanmagan")],
    ["/kabinet/manzillar", "store", t("Manzillarim"), addresses ? t("{n} ta manzil", { n: addresses }) : t("Hali yo'q")],
    ["/kuzatish", "truck", t("Buyurtmani topish"), t("Raqam va telefon bilan")],
    ["/almashtirish", "exchange", t("Almashtirish"), t("Qoidalar va yo'li")],
    ["/savollar", "info", t("Savollar"), t("Tayyor javoblar")],
    ["/ilova", "phone", t("Telefon ilovasi"), t("Bepul o'rnating")],
    ["/kabinet/profil", "user", t("Ma'lumotlarim"), t("Ism va telefon")],
  ];
  return (
    <>
      <h1>{profile ? t("Salom, {name}", { name: profile.name }) : t("Kabinet")}</h1>
      {!customer && canSignIn && (
        <div className="panel sign-in-card">
          <Icon name="send" />
          <span><b>{t("Buyurtmalaringiz hamma qurilmada ko'rinsin")}</b>{t("Telegram orqali kiring, parol kerak emas.")}</span>
          <Link className="button" href="/kabinet/kirish">{t("Kirish")}</Link>
        </div>
      )}
      {active && (
        <Link className="active-order" href={`/buyurtma/${active.token}`}>
          <Icon name="truck" /><span><b>{t("Buyurtma № {id}", { id: active.id })}</b>{t(ORDER_STATUS[active.status])}</span>
          <i>{active.items.slice(0, 3).map((x, n) => x.image && <Image key={n} src={x.image} alt="" width={108} height={132} />)}</i>
        </Link>
      )}
      <div className="account-tiles">{tiles.map(([href, icon, name, note]) => <Link key={href} href={href}><Icon name={icon} /><b>{name}</b><span>{note}</span></Link>)}</div>
      <p className="hint"><Icon name="info" /><span>{customer
        ? t("{phone} raqamiga yozilgan buyurtmalar kirgan hamma qurilmangizda ko'rinadi. Savat, sevimlilar va manzillar shu qurilmada saqlanadi.", { phone: customer.phone })
        : t("Kabinet shu qurilmada ishlaydi, parol kerak emas. Boshqa qurilmada berilgan buyurtmani raqami va telefoningiz bilan topasiz.")}</span></p>
    </>
  );
}

export function MyOrders() {
  const t = useT();
  const { orders, failed } = useOrders();
  if (failed) return <p className="notice bad" role="alert">{t("Buyurtmalar yuklanmadi. Internetni tekshirib, sahifani yangilang.")}</p>;
  if (!orders) return <p className="muted" role="status">{t("Yuklanmoqda")}</p>;
  if (!orders.length) {
    return (
      <div className="empty">
        <Icon name="bag" /><b>{t("Hali buyurtma yo'q")}</b>
        <p>{t("Shu qurilmadan bergan buyurtmalaringiz shu yerda ko'rinadi. Boshqasini raqami bilan topasiz.")}</p>
        <Link className="button" href="/kuzatish">{t("Buyurtmani topish")}</Link>
      </div>
    );
  }
  return (
    <div className="my-orders">
      {orders.map((o) => (
        <Link key={o.token} href={`/buyurtma/${o.token}`}>
          <span><b>№ {o.id}</b><em className={`status ${o.status}`}>{t(ORDER_STATUS[o.status])}</em><small>{t.dateTime(o.createdAt)}</small></span>
          <span>{o.items.slice(0, 4).map((x, n) => x.image && <Image key={n} src={x.image} alt="" width={100} height={124} />)}<small>{o.items.map((x) => x.name).join("; ")}</small></span>
          <span><small>{o.pickup ? t("Do'kondan olish") : t("Uyga yetkazish")}</small><b>{t.som(o.total)}</b></span>
        </Link>
      ))}
    </div>
  );
}

export function SavedSizes({ initial }: { initial: Prefs }) {
  const t = useT();
  const router = useRouter();
  const [prefs, setPrefs] = useState(initial);
  const change = (next: Prefs) => { setPrefs(next); storePrefs(next); router.refresh(); };
  const finder = (group: "adult" | "child", labels: string[]) =>
    <SizeFinder group={group} options={labels.map((label, id) => ({ id, label, available: 1 }))} onPick={(id) => change({ ...prefs, [group]: labels[id]! })} />;
  return (
    <>
      <p className="muted">{t("Belgilab qo'ysangiz, katalogda faqat mos tovarlarni ko'rsatish mumkin. Majburiy emas.")}</p>
      <section className="panel"><MySizes prefs={prefs} onChange={change} /></section>
      <section className="panel stack">
        <h2>{t("Bo'y va vaznga qarab topish")}</h2>
        <p className="finder-row">{t("O'zimga")}: {finder("adult", ADULT_LABELS)}</p>
        <p className="finder-row">{t("Bolamga")}: {finder("child", CHILD_LABELS)}</p>
      </section>
      {mySizes(prefs).length > 0 && <div><Link className="button" href="/katalog?mening=1">{t("Mos tovarlarni ko'rish")}</Link></div>}
    </>
  );
}

export function SavedAddresses({ zones }: { zones: { id: number; name: string }[] }) {
  const t = useT();
  const list = useAddresses();
  return (
    <>
      <div className="address-list">
        {list.map((a, i) => (
          <div key={i} className="panel">
            <b>{a.title}{i === 0 && <em className="status">{t("Asosiy#manzil")}</em>}</b>
            <span>{zones.find((z) => z.id === a.zoneId)?.name ?? t("Bu hududga hozir yetkazilmaydi")}</span>
            <span className="muted">{[a.address, a.landmark && t("Mo'ljal: {landmark}", { landmark: a.landmark })].filter(Boolean).join(". ")}</span>
            <div>
              {i > 0 && <button type="button" className="link" onClick={() => saveAddresses([a, ...list.filter((x) => x !== a)])}>{t("Asosiy qilish")}</button>}
              <button type="button" className="link" onClick={() => { saveAddresses(list.filter((x) => x !== a)); toast({ text: t("{title} o'chirildi", { title: a.title }), undo: () => saveAddresses(list) }); }}>{t("O'chirish")}</button>
            </div>
          </div>
        ))}
      </div>
      <section className="panel">
        <h2>{t("Yangi manzil")}</h2>
        <form
          className="feedback"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const text = (name: string) => String(form.get(name) ?? "").trim();
            saveAddresses([...list, { title: text("title"), zoneId: Number(form.get("zoneId")), address: text("address"), landmark: text("landmark") }]);
            e.currentTarget.reset();
            toast({ text: t("Manzil saqlandi") });
          }}
        >
          <div className="two">
            <label className="field"><span>{t("Nomi")}</span><input name="title" required maxLength={40} placeholder={t("Masalan: uy, ish")} /></label>
            <label className="field"><span>{t("Hudud")}</span><select name="zoneId">{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
          </div>
          <label className="field"><span>{t("Ko'cha, uy, xonadon")}</span><input name="address" required maxLength={300} autoComplete="street-address" /></label>
          <label className="field"><span>{t("Mo'ljal (ixtiyoriy)")}</span><input name="landmark" maxLength={200} /></label>
          <button className="button">{t("Saqlash")}</button>
        </form>
      </section>
    </>
  );
}

/** Telegram orqali kirgan qurilmalar. Nomini brauzerning o'zi aytadi */
export function Devices({ list }: { list: { name: string; since: Date; current: boolean }[] }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <section className="panel stack">
      <h2>{t("Kirgan qurilmalaringiz")}</h2>
      <ul className="devices">
        {list.map((d, i) => <li key={i}><b>{d.name || t("Boshqa qurilma")}{d.current && <em className="status">{t("Shu qurilma")}</em>}</b><span className="muted">{t("{time} da kirilgan", { time: t.dateTime(d.since) })}</span></li>)}
      </ul>
      <p className="muted">{t("Bu ro'yxatni faqat siz ko'rasiz. Tanimagan qurilma bo'lsa, boshqalaridan chiqing.")}</p>
      {list.length > 1 && <div><button type="button" className="button soft" disabled={pending} onClick={() => start(async () => { await signOutOthers(); toast({ text: t("Boshqa qurilmalardan chiqildi") }); })}>{t("Boshqa qurilmalardan chiqish")}</button></div>}
    </section>
  );
}

export function ProfileForm() {
  const t = useT();
  const router = useRouter();
  const profile = useProfile();
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  return (
    <>
      <section className="panel">
        <form
          key={profile?.phone} className="feedback"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const phone = normalizePhone(String(form.get("phone")));
            setError(phone ? "" : t("Raqamni to'liq yozing: +998 90 123 45 67"));
            if (!phone) return;
            saveProfile({ name: String(form.get("name")).trim(), phone: formatPhone(phone) });
            toast({ text: t("Saqlandi") });
          }}
        >
          <div className="two">
            <label className="field"><span>{t("Ism")}</span><input name="name" required maxLength={80} autoComplete="given-name" defaultValue={profile?.name} /></label>
            <label className="field"><span>{t("Telefon")}</span><input name="phone" type="tel" required autoComplete="tel" placeholder="+998 90 123 45 67" defaultValue={profile?.phone} aria-invalid={error ? true : undefined} /></label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button">{t("Saqlash")}</button>
        </form>
      </section>
      <section className="panel stack">
        <h2>{t("Shu qurilmadan chiqish")}</h2>
        <p className="muted">{t("Ism, manzil, razmerlar, savat, sevimlilar va buyurtmalar ro'yxati shu brauzerdan o'chadi. Berilgan buyurtmalar bekor bo'lmaydi.")}</p>
        <div className="button-row">
          {asking && <button type="button" className="button danger" onClick={async () => { await stopPush(); await signOut(); forgetMe(); storePrefs(NO_PREFS); router.push("/kabinet"); router.refresh(); }}>{t("Ha, o'chirilsin")}</button>}
          <button type="button" className="button soft" onClick={() => setAsking(!asking)}>{asking ? t("Yo'q, qolsin") : t("Ma'lumotlarni o'chirish")}</button>
        </div>
      </section>
    </>
  );
}
