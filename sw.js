// Bewaart alleen de app zelf (html, css, js, iconen) zodat hij snel opent. Je gegevens worden niet in deze cache bewaard.
const V = "lifeos-web-25";
const SHELL = ["./", "index.html", "style.css", "app.js", "look.js", "supabase.js", "config.js", "demo.js", "rules.js", "home.js", "taskmenu.js", "training.js", "closet.js", "guest.js", "coach.js", "house.js", "choice.js", "choose.js", "rewards.js", "figure/figure.js", "figure/exercises.js", "figure/panel.js", "figure/figure.css", "figure/home.js", "figure/pick.js", "figure/home-exercises.js", "figure/home-moves.js", "figure/more-exercises.js", "figure/more-moves.js", "figure/stretch-moves.js", "figure/fit.js", "figure/three.js", "figure/clothes3d.js", "figure/check.js", "figure/body.js", "figure/body-data.js", "figure/head.js", "figure/face.js", "figure/room.js", "figure/wardrobe.js", "figure/wardrobe.css", "course.js", "notes.js", "course/chapters.json", "manifest.webmanifest", "icons/icon.svg"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/live/")) return; // Supabase, Google en de live kaart altijd vers van het net
  e.respondWith(fetch(e.request).then((r) => { if (!r.ok) return r; const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
