/*
 * Ilovaning telefondagi yordamchisi: internet yo'qligida saqlangan sahifani ochadi, xabarlarni ko'rsatadi.
 * Kabinet, savat, buyurtma va boshqaruv sahifalari telefonda saqlanmaydi: ular shaxsiy.
 */
const PAGES = "allmira-sahifa", FILES = "allmira-fayl", OFFLINE = "allmira-oflayn";
const MAX = { [PAGES]: 30, [FILES]: 250 };
const LANGS = ["uz", "ru", "en"];
const PUBLIC = /^(\/(ru|en))?(\/?$|\/(tovar|katalog|toplam|toplamlar|yangi|chegirmalar|dokonlar|razmerlar|savollar|yetkazish|almashtirish|aloqa)(\/|$))/;
const langOf = (path) => LANGS.find((l) => path === `/${l}` || path.startsWith(`/${l}/`)) ?? "uz";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(OFFLINE)
    .then((c) => c.addAll([...LANGS.map((l) => `/oflayn?til=${l}`), "/oflayn?kim=xodim"]))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  const known = [PAGES, FILES, OFFLINE];
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith("allmira-") && !known.includes(n)).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

async function keep(name, request, response) {
  const cache = await caches.open(name);
  // Qayta saqlangani ro'yxat oxiriga o'tadi, eng eskisi o'chadi
  await cache.delete(request);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX[name])).map((k) => cache.delete(k)));
}

async function openPage(event, url) {
  try {
    const response = await fetch(event.request);
    if (response.ok && !response.redirected && PUBLIC.test(url.pathname)) event.waitUntil(keep(PAGES, url.pathname + url.search, response.clone()).catch(() => {}));
    return response;
  } catch {
    const staff = url.pathname === "/boshqaruv" || url.pathname.startsWith("/boshqaruv/");
    return (!staff && await caches.match(url.pathname + url.search, { cacheName: PAGES }))
      || await caches.match(staff ? "/oflayn?kim=xodim" : `/oflayn?til=${langOf(url.pathname)}`, { cacheName: OFFLINE })
      || Response.error();
  }
}

/** Nomi hech qachon qayta ishlatilmaydigan fayllar: bir marta olinadi */
async function openFile(event) {
  const saved = await caches.match(event.request, { cacheName: FILES });
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(keep(FILES, event.request, response.clone()).catch(() => {}));
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") event.respondWith(openPage(event, url));
  else if (/^\/(_next\/(static|image)|namuna|rasm)(\/|$)/.test(url.pathname)) event.respondWith(openFile(event));
});

/** Ilova ichida ochilgan tovar: sahifa o'zi yuklanmaydi, shuning uchun nusxasi alohida so'raladi */
self.addEventListener("message", (event) => {
  const path = event.data?.keep;
  if (typeof path !== "string" || !PUBLIC.test(path.split("?")[0])) return;
  event.waitUntil(fetch(path).then((r) => (r.ok && !r.redirected ? keep(PAGES, path, r) : null)).catch(() => {}));
});

self.addEventListener("push", (event) => {
  let note;
  try { note = event.data.json(); } catch { return; }
  const app = note.url.startsWith("/boshqaruv") ? "xodim" : "sayt";
  event.waitUntil(self.registration.showNotification(note.title, { body: note.body, tag: note.tag, renotify: true, icon: `/belgi/${app}-192`, badge: `/belgi/${app}-xabar`, data: { url: note.url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, location.origin);
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
    const open = windows.find((w) => new URL(w.url).pathname === url.pathname);
    // Ochiq sahifa ustidan yozilmaydi: unda to'ldirilayotgan oyna bo'lishi mumkin
    return open ? open.focus() : self.clients.openWindow(url.href);
  }));
});
