// Volgpagina voor een live locatie. De sleutel staat achter het hekje in de link en gaat dus niet naar de plek waar deze pagina staat.
"use strict";
const API = "https://qckycqoumxalgchfibmg.supabase.co/functions/v1/live";
const EVERY = 10_000;
const $ = (id) => document.getElementById(id);

let token = location.hash.slice(1), map, marker, circle, follow = true, last = null, timer = 0, run = 0;

const span = (s) => s < 60 ? "minder dan een minuut" : s < 5400 ? Math.round(s / 60) + (Math.round(s / 60) === 1 ? " minuut" : " minuten") : Math.round(s / 3600) + " uur";
const clock = (ms) => new Date(ms).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });

function end(text) {
  last = null;
  clearTimeout(timer);
  if (map) { map.remove(); map = null; }
  document.body.classList.add("ended");
  $("buttons").hidden = true;
  $("maps").removeAttribute("href");
  $("state").textContent = text;
  $("detail").textContent = "Er is geen locatie meer te zien.";
}

function show(p) {
  const at = [p.lat, p.lng];
  if (!map) {
    map = L.map("map", { zoomControl: false }).setView(at, 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
    circle = L.circle(at, { radius: p.accuracy || 0, color: "#14b85a", weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
    marker = L.marker(at, { icon: L.divIcon({ className: "me", iconSize: [26, 26] }), interactive: false, keyboard: false }).addTo(map);
    map.on("dragstart", () => { follow = false; });
    $("buttons").hidden = false;
  }
  marker.setLatLng(at);
  circle.setLatLng(at).setRadius(p.accuracy || 0);
  if (follow) map.panTo(at);
  $("maps").href = `https://www.google.com/maps/search/?api=1&query=${p.lat}%2C${p.lng}`;
  last = { seen: Date.now() - p.age * 1000, until: p.left === null ? Infinity : Date.now() + p.left * 1000 };
}

function label(trouble) {
  if (!last) return;
  if (Date.now() >= last.until) return end("Delen is afgelopen");
  const age = (Date.now() - last.seen) / 1000, always = last.until === Infinity, old = age > (always ? 1800 : 150);
  document.body.classList.toggle("old", old);
  $("state").textContent = old ? `Laatste plek van ${span(age)} geleden` : "Live locatie";
  $("detail").textContent = trouble ? "Geen verbinding, we proberen het opnieuw." : (old ? "De telefoon heeft misschien geen bereik. " : "") + (always ? `Bijgewerkt om ${clock(last.seen)}.` : `Te volgen tot ${clock(last.until)}.`);
}

async function load() {
  clearTimeout(timer);
  const mine = ++run;
  let trouble = false;
  try {
    const r = await fetch(API, { method: "POST", body: JSON.stringify({ token }), cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (mine !== run) return;
    if (r.status === 410) return end("Delen is gestopt");
    if (!r.ok) throw 0;
    const p = await r.json();
    if (mine !== run) return;
    show(p);
  } catch {
    if (mine !== run) return;
    trouble = true;
    if (!last) { $("state").textContent = "Locatie laden lukt nu niet"; $("detail").textContent = "We proberen het zo opnieuw."; }
  }
  label(trouble);
  if (!document.hidden && !document.body.classList.contains("ended")) timer = setTimeout(load, EVERY);
}

$("center").onclick = () => { follow = true; if (map) map.setView(marker.getLatLng(), Math.max(map.getZoom(), 16)); };
document.addEventListener("visibilitychange", () => { if (!document.hidden && !document.body.classList.contains("ended")) load(); });
addEventListener("hashchange", () => location.reload());
if (/^[A-Za-z0-9_-]{43}$/.test(token)) load(); else end("Deze link klopt niet");
