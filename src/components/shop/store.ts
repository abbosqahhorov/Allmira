"use client";

import { useSyncExternalStore } from "react";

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

export function addToCart(variantId: number) {
  const items = cart.read();
  const existing = items.find((i) => i.variantId === variantId);
  if (existing) setQty(variantId, existing.qty + 1);
  else cart.write([...items, { variantId, qty: 1 }]);
}

export const useFavorites = favorites.use;
export function toggleFavorite(key: string) {
  const keys = favorites.read();
  favorites.write(keys.includes(key) ? keys.filter((k) => k !== key) : [key, ...keys].slice(0, 200));
}
