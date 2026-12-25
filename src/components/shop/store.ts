"use client";

import { useSyncExternalStore } from "react";
import type { Place } from "@/lib/regions";
import type { Measure, SizeGroup } from "@/lib/sizes";
import { tell } from "./tell";

/** Savat va sevimlilar brauzerda turadi. Narx saqlanmaydi, u har safar serverdan olinadi. */
export type CartItem = { variantId: number; qty: number };
export const MAX_QTY = 99;

function createStore<T>(key: string, isItem: (value: unknown) => value is T) {
  const empty: T[] = [];
  const listeners = new Set<() => void>();
  let cachedText: string | null = null;
  let cached = empty;

  const read = () => {
    let text: string | null = null;
    try { text = localStorage.getItem(key); } catch { /* xotira yopiq bo'lsa, bo'sh ro'yxat */ }
    if (text === cachedText) return cached;
    cachedText = text;
    try {
      const value: unknown = JSON.parse(text ?? "[]");
      cached = Array.isArray(value) ? value.filter(isItem) : empty;
    } catch { cached = empty; }
    return cached;
  };
  const write = (next: T[]) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* xotira yopiq */ }
    listeners.forEach((notify) => notify());
  };
  const subscribe = (notify: () => void) => {
    listeners.add(notify);
    addEventListener("storage", notify);
    return () => { listeners.delete(notify); removeEventListener("storage", notify); };
  };
  const use = () => useSyncExternalStore(subscribe, read, () => empty);
  return { read, write, use };
}

const cart = createStore<CartItem>("allmira-savat", (v): v is CartItem =>
  typeof v === "object" && v !== null && "variantId" in v && "qty" in v &&
  Number.isSafeInteger(v.variantId) && Number.isSafeInteger(v.qty) && Number(v.qty) > 0);

const favorites = createStore<string>("allmira-sevimli", (v): v is string => typeof v === "string");

export const useCart = cart.use;
export const clearCart = () => cart.write([]);
export const removeFromCart = (variantId: number) => cart.write(cart.read().filter((i) => i.variantId !== variantId));

export function setQty(variantId: number, qty: number) {
  cart.write(cart.read().map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(MAX_QTY, Math.max(1, qty)) } : i)));
}

/** Razmer almashtirilganda qator o'rnida qoladi, savatda shu razmer bo'lsa, soni qo'shiladi */
export function changeVariant(from: number, to: number) {
  const items = cart.read();
  const moved = items.find((i) => i.variantId === from);
  if (!moved || from === to) return;
  const same = items.find((i) => i.variantId === to);
  cart.write(same
    ? items.filter((i) => i !== moved).map((i) => (i === same ? { ...i, qty: Math.min(MAX_QTY, i.qty + moved.qty) } : i))
    : items.map((i) => (i === moved ? { ...i, variantId: to } : i)));
}

export const restoreCart = (items: CartItem[]) => cart.write(items);

export function addToCart(variantId: number) {
  tell({ cart: variantId });
  const items = cart.read();
  const existing = items.find((i) => i.variantId === variantId);
  if (existing) setQty(variantId, existing.qty + 1);
  else cart.write([...items, { variantId, qty: 1 }]);
}

export const useFavorites = favorites.use;
export function toggleFavorite(key: string) {
  const keys = favorites.read();
  if (!keys.includes(key)) tell({ like: parseInt(key, 10) });
  favorites.write(keys.includes(key) ? keys.filter((k) => k !== key) : [key, ...keys].slice(0, 200));
}

/** Yaqinda ko'rilgan kartochkalar, oxirgisi birinchi */
const seen = createStore<string>("allmira-korilgan", (v): v is string => typeof v === "string");
export const useSeen = seen.use;
export const markSeen = (key: string) => seen.write([key, ...seen.read().filter((k) => k !== key)].slice(0, 12));

/** Shu qurilmadan berilgan buyurtmalarning kuzatish kalitlari */
const myOrders = createStore<string>("allmira-buyurtma", (v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v));
export const useMyOrders = myOrders.use;
export function rememberOrder(token: string) {
  if (!myOrders.read().includes(token)) myOrders.write([token, ...myOrders.read()].slice(0, 30));
}

/** Oxirgi o'qilgan xabarning vaqti */
const noticesRead = createStore<string>("allmira-oqilgan", (v): v is string => typeof v === "string");
export const useNoticesRead = () => noticesRead.use()[0] ?? "";
export const markNoticesRead = (at: string) => { if (at > (noticesRead.read()[0] ?? "")) noticesRead.write([at]); };

export type Profile = { name: string; phone: string };
const isText = (v: unknown): v is string => typeof v === "string";
const profile = createStore<Profile>("allmira-profil", (v): v is Profile =>
  typeof v === "object" && v !== null && "name" in v && "phone" in v && isText(v.name) && isText(v.phone));
export const useProfile = () => profile.use()[0] ?? null;
export const saveProfile = (value: Profile) => profile.write([value]);

/** Birinchisi asosiy: buyurtma berishda o'zi yoziladi */
export type SavedAddress = { title: string; zoneId: number; address: string; landmark: string };
const addresses = createStore<SavedAddress>("allmira-manzil", (v): v is SavedAddress =>
  typeof v === "object" && v !== null && "title" in v && "zoneId" in v && "address" in v && "landmark" in v &&
  isText(v.title) && Number.isSafeInteger(v.zoneId) && isText(v.address) && isText(v.landmark));
export const useAddresses = addresses.use;
export const saveAddresses = (list: SavedAddress[]) => addresses.write(list.slice(0, 10));

/** Oxirgi buyurtmadagi viloyat va tuman */
const NOWHERE: Place = { region: "", district: "" };
const lastPlace = createStore<Place>("allmira-joy", (v): v is Place => typeof v === "object" && v !== null && "region" in v && "district" in v && isText(v.region) && isText(v.district));
export const usePlace = () => lastPlace.use()[0] ?? NOWHERE;
export const savePlace = (value: Place) => lastPlace.write([value]);

/** Razmer maslahati uchun bo'y va vazn: o'ziniki va bolasiniki. Serverga yuborilmaydi */
const isMeasure = (v: unknown): v is Measure =>
  typeof v === "object" && v !== null && "height" in v && "weight" in v && "loose" in v &&
  Number.isFinite(v.height) && (v.weight === null || Number.isFinite(v.weight)) && typeof v.loose === "boolean";
const measures = { adult: createStore<Measure>("allmira-olchov", isMeasure), child: createStore<Measure>("allmira-olchov-bola", isMeasure) };
export const useMeasure = (group: SizeGroup): Measure | undefined => measures[group].use()[0];
export const saveMeasure = (group: SizeGroup, value: Measure) => measures[group].write([value]);

/** "Foydali bo'ldi" deb belgilangan sharhlar */
const helped = createStore<number>("allmira-foydali", (v): v is number => Number.isSafeInteger(v));
export const useHelped = helped.use;
export const addHelped = (id: number) => helped.write([id, ...helped.read()].slice(0, 200));

/** Umumiy kompyuterda: ism, manzil, buyurtma va sevimlilar shu qurilmadan o'chadi */
export function forgetMe() {
  for (const list of [cart, favorites, seen, myOrders, noticesRead, profile, addresses, lastPlace, helped, measures.adult, measures.child]) list.write([]);
}
