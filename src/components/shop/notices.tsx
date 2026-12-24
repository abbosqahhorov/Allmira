"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { getMyNotices } from "@/app/(shop)/actions";
import type { Notice } from "@/server/notices";
import { Icon, type IconName } from "../icon";
import { Link, useT } from "./i18n";
import { markNoticesRead, useFavorites, useMyOrders, useNoticesRead } from "./store";

/** Menyu, kabinet va xabarlar sahifasi bitta javobdan foydalanadi */
const FRESH_MS = 30_000;
let last: { key: string; at: number; answer: Promise<Notice[]> } | null = null;
function load(key: string, tokens: string[], favorites: string[]) {
  if (!last || last.key !== key || Date.now() - last.at > FRESH_MS) {
    const own = { key, at: Date.now(), answer: getMyNotices(tokens, favorites) };
    last = own;
    own.answer.catch(() => { if (last === own) last = null; });
  }
  return last.answer;
}

function useNotices() {
  const tokens = useMyOrders(), favorites = useFavorites(), { lang } = useT();
  const [state, setState] = useState<{ list: Notice[] | null; failed: boolean }>({ list: null, failed: false });
  useEffect(() => {
    let current = true;
    load(JSON.stringify([lang, tokens, favorites]), tokens, favorites).then(
      (list) => { if (current) setState({ list, failed: false }); },
      () => { if (current) setState({ list: null, failed: true }); },
    );
    return () => { current = false; };
  }, [tokens, favorites, lang]);
  return state;
}

/** Hali o'qilmagan xabarlar soni */
export function useUnread() {
  const { list } = useNotices();
  const read = useNoticesRead();
  return list?.filter((n) => n.at > read).length ?? 0;
}

const ICON: Record<Notice["kind"], IconName> = { order: "truck", price: "wallet", stock: "bag" };

export function NoticeList() {
  const t = useT();
  const { list, failed } = useNotices();
  // Ochilgandagi belgi sahifa yopilguncha turadi, yangilari ajralib ko'rinadi
  const [before, setBefore] = useState<string | null>(null);
  const read = useNoticesRead();
  const newest = list?.[0]?.at;
  if (list && before === null) setBefore(read);
  useEffect(() => { if (newest) markNoticesRead(newest); }, [newest]);

  if (failed) return <p className="notice bad" role="alert">{t("Xabarlar yuklanmadi. Internetni tekshirib, sahifani yangilang.")}</p>;
  if (!list) return <p className="muted" role="status">{t("Yuklanmoqda")}</p>;
  if (!list.length) {
    return (
      <div className="empty">
        <Icon name="bell" /><b>{t("Hali xabar yo'q")}</b>
        <p>{t("Buyurtma holati o'zgarsa, sevimli tovaringiz arzonlashsa yoki qayta kelsa, shu yerda chiqadi.")}</p>
        <Link className="button" href="/katalog">{t("Katalogga o'tish")}</Link>
      </div>
    );
  }
  return (
    <ul className="notices">
      {list.map((n) => (
        <li key={n.id}>
          <Link href={n.href} className={n.at > (before ?? read) ? "unread" : undefined}>
            {n.image ? <Image src={n.image} alt="" width={100} height={124} /> : <i><Icon name={ICON[n.kind]} /></i>}
            <span><b>{n.title}</b>{n.text}<small>{t.dateTime(new Date(n.at))}</small></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
