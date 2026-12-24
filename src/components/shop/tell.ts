type Told = { path: string; from: string } | { cart: number } | { like: number } | { query: string; found: boolean };

/** Tashriflar hisobiga xabar. Yetib bormasa ham xaridorga sezilmaydi */
export const tell = (what: Told) => { navigator.sendBeacon?.("/tashrif", JSON.stringify(what)); };
