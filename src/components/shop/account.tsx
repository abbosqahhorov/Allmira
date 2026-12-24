"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getMyOrders, type MyOrder } from "@/app/(shop)/actions";
import { signOut } from "@/app/(shop)/kabinet/kirish/actions";
import { formatDateTime, formatPhone, formatSom, normalizePhone, ORDER_STATUS } from "@/lib/format";
import { mySizes, NO_PREFS, type Prefs } from "@/lib/prefs";
import { Icon, type IconName } from "../icon";
import { MySizes, storePrefs } from "./filters";
import { forgetMe, rememberOrder, saveAddresses, saveProfile, useAddresses, useFavorites, useMyOrders, useProfile } from "./store";
import { toast } from "./toast";

const MENU: [string, IconName, string][] = [
  ["/kabinet", "user", "Kabinet"],
  ["/kabinet/buyurtmalar", "bag", "Buyurtmalarim"],
  ["/sevimlilar", "heart", "Sevimlilar"],
  ["/kabinet/razmerlarim", "ruler", "Razmerlarim"],
  ["/kabinet/manzillar", "store", "Manzillarim"],
  ["/kabinet/profil", "filter", "Ma'lumotlarim"],
];

export type Account = { name: string; phone: string };

export function AccountMenu({ customer }: { customer: Account | null }) {
  const path = usePathname();
  const saved = useProfile();
  const profile = saved ?? customer;
  return (
    <>
      <aside aria-label="Kabinet">
        <div className="account-user"><i>{profile?.name[0]?.toUpperCase() ?? <Icon name="user" />}</i><span><b>{profile?.name ?? "Mehmon"}</b>{profile?.phone}</span></div>
        {MENU.map(([href, icon, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon} />{name}</Link>)}
      </aside>
      {path !== "/kabinet" && <Link className="link account-back" href="/kabinet"><Icon name="left" /> Kabinet</Link>}
    </>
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

export function AccountHome({ prefs, customer, canSignIn }: { prefs: Prefs; customer: Account | null; canSignIn: boolean }) {
  const profile = useProfile() ?? customer;
  const { orders } = useOrders();
  const favorites = useFavorites().length;
  const addresses = useAddresses().length;
  const active = orders?.find((o) => !FINISHED.includes(o.status));
  const tiles: [string, IconName, string, string][] = [
    ["/kabinet/buyurtmalar", "bag", "Buyurtmalarim", orders?.length ? `${orders.length} ta` : "Hali yo'q"],
    ["/sevimlilar", "heart", "Sevimlilar", favorites ? `${favorites} ta tovar` : "Hali bo'sh"],
    ["/kabinet/razmerlarim", "ruler", "Razmerlarim", [prefs.adult && `Men ${prefs.adult}`, prefs.child && `bolam ${prefs.child}`].filter(Boolean).join(", ") || "Belgilanmagan"],
    ["/kabinet/manzillar", "store", "Manzillarim", addresses ? `${addresses} ta manzil` : "Hali yo'q"],
    ["/kuzatish", "truck", "Buyurtmani topish", "Raqam va telefon bilan"],
    ["/almashtirish", "exchange", "Almashtirish", "Qoidalar va yo'li"],
    ["/savollar", "info", "Savollar", "Tayyor javoblar"],
    ["/kabinet/profil", "user", "Ma'lumotlarim", "Ism va telefon"],
  ];
  return (
    <>
      <h1>{profile ? `Salom, ${profile.name}` : "Kabinet"}</h1>
      {!customer && canSignIn && (
        <div className="panel sign-in-card">
          <Icon name="send" />
          <span><b>Buyurtmalaringiz hamma qurilmada ko'rinsin</b>Telegram orqali kiring, parol kerak emas.</span>
          <Link className="button" href="/kabinet/kirish">Kirish</Link>
        </div>
      )}
      {active && (
        <Link className="active-order" href={`/buyurtma/${active.token}`}>
          <Icon name="truck" /><span><b>Buyurtma № {active.id}</b>{ORDER_STATUS[active.status]}</span>
          <i>{active.items.slice(0, 3).map((x, n) => x.image && <Image key={n} src={x.image} alt="" width={108} height={132} />)}</i>
        </Link>
      )}
      <div className="account-tiles">{tiles.map(([href, icon, name, note]) => <Link key={href} href={href}><Icon name={icon} /><b>{name}</b><span>{note}</span></Link>)}</div>
      <p className="hint"><Icon name="info" /><span>{customer
        ? `${customer.phone} raqamiga yozilgan buyurtmalar kirgan hamma qurilmangizda ko'rinadi. Savat, sevimlilar va manzillar shu qurilmada saqlanadi.`
        : "Kabinet shu qurilmada ishlaydi, parol kerak emas. Boshqa qurilmada berilgan buyurtmani raqami va telefoningiz bilan topasiz."}</span></p>
    </>
  );
}

export function MyOrders() {
  const { orders, failed } = useOrders();
  if (failed) return <p className="notice bad" role="alert">Buyurtmalar yuklanmadi. Internetni tekshirib, sahifani yangilang.</p>;
  if (!orders) return <p className="muted" role="status">Yuklanmoqda</p>;
  if (!orders.length) {
    return (
      <div className="empty">
        <Icon name="bag" /><b>Hali buyurtma yo'q</b>
        <p>Shu qurilmadan bergan buyurtmalaringiz shu yerda ko'rinadi. Boshqasini raqami bilan topasiz.</p>
        <Link className="button" href="/kuzatish">Buyurtmani topish</Link>
      </div>
    );
  }
  return (
    <div className="my-orders">
      {orders.map((o) => (
        <Link key={o.token} href={`/buyurtma/${o.token}`}>
          <span><b>№ {o.id}</b><em className={`status ${o.status}`}>{ORDER_STATUS[o.status]}</em><small>{formatDateTime(o.createdAt)}</small></span>
          <span>{o.items.slice(0, 4).map((x, n) => x.image && <Image key={n} src={x.image} alt="" width={100} height={124} />)}<small>{o.items.map((x) => x.name).join("; ")}</small></span>
          <span><small>{o.pickup ? "Do'kondan olish" : "Uyga yetkazish"}</small><b>{formatSom(o.total)}</b></span>
        </Link>
      ))}
    </div>
  );
}

export function SavedSizes({ initial }: { initial: Prefs }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initial);
  return (
    <>
      <p className="muted">Belgilab qo'ysangiz, katalogda faqat mos tovarlarni ko'rsatish mumkin. Majburiy emas.</p>
      <section className="panel"><MySizes prefs={prefs} onChange={(next) => { setPrefs(next); storePrefs(next); router.refresh(); }} /></section>
      {mySizes(prefs).length > 0 && <div><Link className="button" href="/katalog?mening=1">Mos tovarlarni ko'rish</Link></div>}
    </>
  );
}

export function SavedAddresses({ zones }: { zones: { id: number; name: string }[] }) {
  const list = useAddresses();
  return (
    <>
      <div className="address-list">
        {list.map((a, i) => (
          <div key={i} className="panel">
            <b>{a.title}{i === 0 && <em className="status">Asosiy</em>}</b>
            <span>{zones.find((z) => z.id === a.zoneId)?.name ?? "Bu hududga hozir yetkazilmaydi"}</span>
            <span className="muted">{[a.address, a.landmark && `Mo'ljal: ${a.landmark}`].filter(Boolean).join(". ")}</span>
            <div>
              {i > 0 && <button type="button" className="link" onClick={() => saveAddresses([a, ...list.filter((x) => x !== a)])}>Asosiy qilish</button>}
              <button type="button" className="link" onClick={() => { saveAddresses(list.filter((x) => x !== a)); toast({ text: `${a.title} o'chirildi`, undo: () => saveAddresses(list) }); }}>O'chirish</button>
            </div>
          </div>
        ))}
      </div>
      <section className="panel">
        <h2>Yangi manzil</h2>
        <form
          className="feedback"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const text = (name: string) => String(form.get(name) ?? "").trim();
            saveAddresses([...list, { title: text("title"), zoneId: Number(form.get("zoneId")), address: text("address"), landmark: text("landmark") }]);
            e.currentTarget.reset();
            toast({ text: "Manzil saqlandi" });
          }}
        >
          <div className="two">
            <label className="field"><span>Nomi</span><input name="title" required maxLength={40} placeholder="Masalan: uy, ish" /></label>
            <label className="field"><span>Hudud</span><select name="zoneId">{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
          </div>
          <label className="field"><span>Ko'cha, uy, xonadon</span><input name="address" required maxLength={300} autoComplete="street-address" /></label>
          <label className="field"><span>Mo'ljal (ixtiyoriy)</span><input name="landmark" maxLength={200} /></label>
          <button className="button">Saqlash</button>
        </form>
      </section>
    </>
  );
}

export function ProfileForm() {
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
            setError(phone ? "" : "Raqamni to'liq yozing: +998 90 123 45 67");
            if (!phone) return;
            saveProfile({ name: String(form.get("name")).trim(), phone: formatPhone(phone) });
            toast({ text: "Saqlandi" });
          }}
        >
          <div className="two">
            <label className="field"><span>Ism</span><input name="name" required maxLength={80} autoComplete="given-name" defaultValue={profile?.name} /></label>
            <label className="field"><span>Telefon</span><input name="phone" type="tel" required autoComplete="tel" placeholder="+998 90 123 45 67" defaultValue={profile?.phone} aria-invalid={error ? true : undefined} /></label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button">Saqlash</button>
        </form>
      </section>
      <section className="panel stack">
        <h2>Shu qurilmadan chiqish</h2>
        <p className="muted">Ism, manzil, razmerlar, savat, sevimlilar va buyurtmalar ro'yxati shu brauzerdan o'chadi. Berilgan buyurtmalar bekor bo'lmaydi.</p>
        <div className="button-row">
          {asking && <button type="button" className="button danger" onClick={async () => { await signOut(); forgetMe(); storePrefs(NO_PREFS); router.push("/kabinet"); router.refresh(); }}>Ha, o'chirilsin</button>}
          <button type="button" className="button soft" onClick={() => setAsking(!asking)}>{asking ? "Yo'q, qolsin" : "Ma'lumotlarni o'chirish"}</button>
        </div>
      </section>
    </>
  );
}
