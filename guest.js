// Wat iemand ziet die met een eigen login meekijkt, bijvoorbeeld mama: kleding groot, en links klein waar je is, agenda en geld.
// De server geeft alleen terug wat voor diegene aan staat; hier wordt niets verstopt wat wel binnenkomt.
import { occurrences } from "./rules.js";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const euro = (v) => (+v).toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
const TZ = "Europe/Amsterdam";
const keyOf = (x) => new Date(x).toLocaleDateString("sv-SE", { timeZone: TZ });
const clock = (x) => new Date(x).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const plus = (day, n) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const dayName = (day, today) => (day === today ? "Vandaag" : day === plus(today, 1) ? "Morgen" : cap(new Date(day + "T12:00:00Z").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })));
/** "1.234,50", "1234.5" of "€ 700". null als het geen bedrag is. */
export function amountOf(text) {
  let t = String(text).replace(/[€\s]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(t) && +t <= 1e7 ? +t : null;
}
export const ago = (s) => (s < 90 ? "net bijgewerkt" : s < 5400 ? `${Math.round(s / 60)} minuten geleden` : s < 129600 ? `${Math.round(s / 3600)} uur geleden` : `${Math.round(s / 86400)} dagen geleden`);

/** Afspraken per dag, vanaf vandaag. Zonder naam betekent: bezet. */
export function agendaDays(data, today, days = 14) {
  const from = new Date(today + "T00:00:00"), to = new Date(from); to.setDate(to.getDate() + days);
  const list = occurrences(data.events, data.series, from, to), out = [];
  for (let i = 0; i < days; i++) {
    const day = plus(today, i);
    const here = list.filter((e) => keyOf(e.starts_at) <= day && (keyOf(e.ends_at) > day || keyOf(e.starts_at) === day || (keyOf(e.ends_at) === day && !e.all_day && clock(e.ends_at) !== "00:00")));
    if (here.length) out.push({ day, list: here });
  }
  return out;
}

// ---------------------------------------------------------------- kleding samenstellen
const ROWS = [["boven", "Boven", ["knit", "top"]], ["onder", "Broek", ["bottom"]], ["schoenen", "Schoenen", ["shoes"]], ["erbij", "Jas of iets erbij", ["jacket", "other"], true]];
const mix = { day: null, pick: {}, body: "" };
/** Vanuit de agenda: voor welke dag leg je iets klaar? */
export const mixFor = (day) => { mix.day = day; mix.pick = {}; mix.body = ""; };
export const mixed = (rows, pick) => rows.map(([k]) => pick[k]).filter(Boolean);

/** s is wat closet.js las; pic tekent een kledingstuk. send en drop bewaren op de server. */
export function mixer({ s, pic, look, today, name }) {
  const hang = s.data.garments.filter((g) => !g.gone), plans = [...(s.plans || [])].sort((a, b) => a.day.localeCompare(b.day));
  const rows = ROWS.map(([k, n, kinds, free]) => [k, n, hang.filter((g) => kinds.includes(g.kind)).sort((a, b) => !!a.dirty - !!b.dirty), free]).filter(([, , l]) => l.length);
  mix.day = mix.day && mix.day >= today ? mix.day : plus(today, 1);
  const plan = plans.find((p) => p.day === mix.day);
  for (const [k, , l, free] of rows) if (!(k in mix.pick) || (mix.pick[k] && !l.some((g) => g.id === mix.pick[k]))) mix.pick[k] = plan ? l.find((g) => plan.items.includes(g.id))?.id ?? (free ? null : l[0].id) : free ? null : l[0].id;
  if (plan && !mix.body) mix.body = plan.body || "";
  const said = (p) => (p.answer === "yes" ? `${name} doet dit aan` : p.answer === "no" ? `${name} kiest iets anders` : "Nog geen antwoord");
  const html = !rows.length ? `<div class="card empty">Er hangt nog niets in de kast.</div>` : `
    <div class="chips" role="group" aria-label="Voor welke dag">${Array.from({ length: 14 }, (_, i) => plus(today, i)).map((d) => `<button class="chip" data-mix-day="${d}" aria-pressed="${d === mix.day}">${esc(dayName(d, today).split(" ").slice(0, 2).join(" "))}${plans.some((p) => p.day === d) ? " ✓" : ""}</button>`).join("")}</div>
    <section class="mix" aria-label="Kleding voor ${esc(dayName(mix.day, today))}">${rows.map(([k, n, l, free]) => `<div class="mix-row ${k}"><button class="mix-go" data-step="-1" aria-label="${n}: vorige">‹</button>
      <div class="mix-rail" data-row="${k}" tabindex="0" aria-label="${n}">${(free ? [null, ...l] : l).map((g) => `<figure data-id="${g ? esc(g.id) : ""}">${g ? pic(g) : `<span class="closet-name">${n}</span>`}${g?.dirty ? `<figcaption>In de was</figcaption>` : ""}</figure>`).join("")}</div>
      <button class="mix-go" data-step="1" aria-label="${n}: volgende">›</button></div>`).join("")}</section>
    <div data-shot></div>
    <form class="mix-send" data-mix-send><input name="t" maxlength="200" autocomplete="off" placeholder="Zeg er iets bij" aria-label="Zeg er iets bij" value="${esc(mix.body)}"><button class="btn">${plan ? "Wijzig" : "Leg klaar"}</button></form>
    ${plans.length ? `<h2>Klaargelegd</h2><div class="closet-grid big">${plans.map((p) => `<div class="card">${look(p.items)}<div class="head"><div><b>${esc(dayName(p.day, today))}</b><div class="sub">${esc(said(p))}</div></div><button class="link" data-mix-drop="${p.day}">Weghalen</button></div></div>`).join("")}</div>` : ""}`;
  function wire(app, { redraw, send, drop, changed = () => {} }) {
    app.querySelectorAll(".mix-rail").forEach((rail) => {
      const k = rail.dataset.row, figs = [...rail.children], at = Math.max(0, figs.findIndex((f) => f.dataset.id === (mix.pick[k] || "")));
      const nearest = () => Math.min(figs.length - 1, Math.max(0, Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth))));
      rail.scrollLeft = at * rail.clientWidth;
      let t = 0; rail.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => { if (rail.isConnected) { mix.pick[k] = figs[nearest()].dataset.id || null; changed(); } }, 90); }, { passive: true });
      const go = (n) => { const i = (nearest() + n + figs.length) % figs.length; mix.pick[k] = figs[i].dataset.id || null; rail.scrollTo({ left: i * rail.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
      rail.parentElement.querySelectorAll("[data-step]").forEach((b) => { b.onclick = () => go(+b.dataset.step); });
      rail.onkeydown = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(e.key === "ArrowRight" ? 1 : -1); } };
    });
    app.querySelectorAll("[data-mix-day]").forEach((b) => { b.onclick = () => { const keep = b.parentElement.scrollLeft; mix.day = b.dataset.mixDay; mix.body = ""; if (plans.some((p) => p.day === mix.day)) mix.pick = {}; redraw(); app.querySelector(".chips:has([data-mix-day])").scrollLeft = keep; }; });
    const f = app.querySelector("[data-mix-send]");
    if (f) { f.t.oninput = () => { mix.body = f.t.value; }; f.onsubmit = (e) => { e.preventDefault(); send({ day: mix.day, items: mixed(rows, mix.pick), body: f.t.value.trim() }); }; }
    app.querySelectorAll("[data-mix-drop]").forEach((b) => { b.onclick = () => { if (b.dataset.mixDrop === mix.day) mix.body = ""; drop(b.dataset.mixDrop); }; });
  }
  return { html, wire, ids: () => mixed(rows, mix.pick) };
}

// ---------------------------------------------------------------- locatie, agenda en geld
let leaflet = null;
const loadMap = () => (leaflet ??= new Promise((ok, no) => {
  const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "live/leaflet.css" }), js = Object.assign(document.createElement("script"), { src: "live/leaflet.js" });
  js.onload = () => ok(window.L); js.onerror = () => { leaflet = null; js.remove(); no(new Error("kaart")); };
  document.head.append(css, js);
}));

export function guestPart({ sb, demo, app, h, today, toast, show, goto }) {
  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; };
  let owner = null, name = demo ? "Sam" : "";
  const closed = `<div class="card"><p>Dit wordt nu niet met je gedeeld.</p></div>`;
  let timer = 0, map = null, more = false;

  /** Wat er met mij gedeeld is. */
  async function shares() {
    if (demo) { owner = "o"; name = "Sam"; return ["closet", "place", "agenda", "money"]; }
    const [one] = await rpc("my_shares"); if (!one) return [];
    owner = one.owner_id; name = one.name.split(" ")[0]; return one.pages;
  }
  const who = async () => { if (!owner) await shares(); return owner; };
  const get = async (fn, key) => (demo ? demo[key] : (await who()) ? rpc(fn, { p_owner: owner }) : null);
  function leave() { clearTimeout(timer); map?.remove(); map = null; }

  async function place() {
    leave();
    let marker, circle, follow = true;
    app.replaceChildren(h(`<h1>${name ? `Waar is ${esc(name)}?` : "Locatie"}</h1><div class="guest-map" id="guest-map"></div><div class="card guest-at"><div class="grow"><b data-at aria-live="polite">Even zoeken</b></div><a class="btn ghost" data-maps target="_blank" rel="noopener" hidden>Route</a></div>`));
    const box = document.getElementById("guest-map"), line = app.querySelector("[data-at]"), link = app.querySelector("[data-maps]");
    async function tick() {
      clearTimeout(timer);
      if (!box.isConnected) return;
      try {
        const [p, L] = await Promise.all([get("guest_place", "place"), loadMap()]);
        if (!box.isConnected) return;
        if (name) app.querySelector("h1").textContent = `Waar is ${name}?`;
        if (!p) { line.textContent = "Er is nu geen plek te zien."; map?.remove(); map = null; link.hidden = true; } else {
          const at = [p.lat, p.lng];
          if (!map) {
            map = L.map(box, { zoomControl: false }).setView(at, 15);
            L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
            circle = L.circle(at, { radius: p.accuracy || 0, color: "#14b85a", weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
            marker = L.marker(at, { icon: L.divIcon({ className: "guest-me", iconSize: [26, 26] }), interactive: false, keyboard: false }).addTo(map);
            map.on("dragstart", () => { follow = false; });
          }
          marker.setLatLng(at); circle.setLatLng(at).setRadius(p.accuracy || 0); if (follow) map.panTo(at);
          line.textContent = cap(ago(p.age)); link.hidden = false; link.href = `https://www.google.com/maps/search/?api=1&query=${p.lat}%2C${p.lng}`;
        }
      } catch (e) { console.error(e); if (box.isConnected && !map) line.textContent = "Laden lukt nu niet, we proberen het zo opnieuw."; }
      if (!document.hidden) timer = setTimeout(tick, 30_000);
    }
    await tick();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && document.getElementById("guest-map")) place(); });

  const agenda = () => show("guest-agenda", () => get("guest_agenda", "agenda"), (d) => {
    const days = d && agendaDays(d, today());
    app.replaceChildren(h(`<h1>Agenda${name ? ` van ${esc(name)}` : ""}</h1>${!d ? closed : !days.length ? `<div class="card empty">De komende twee weken staat er niets.</div>` : days.map(({ day, list }) => `<section class="card"><div class="head"><h2>${esc(dayName(day, today()))}</h2>${demo || dressing ? `<button class="link" data-dress="${day}">Kleding kiezen</button>` : ""}</div>
      ${list.map((e) => `<div class="row"><div class="when guest-when">${e.all_day ? "Hele dag" : keyOf(e.starts_at) < day ? `tot ${clock(e.ends_at)}` : clock(e.starts_at)}</div><div class="grow title${e.title ? "" : " sub"}">${esc(e.title || "Bezet")}</div></div>`).join("")}</section>`).join("")}`));
    app.querySelectorAll("[data-dress]").forEach((b) => { b.onclick = () => { mixFor(b.dataset.dress); goto("kleding"); }; });
  });
  let dressing = false;

  const money = () => show("guest-money", () => get("guest_money", "money"), function draw(d) {
    if (!d) return app.replaceChildren(h(`<h1>Geld</h1>${closed}`));
    const pays = more ? d.payments : d.payments.slice(0, 12), at = (x) => (x ? `Opgehaald ${dayName(keyOf(x), today()).toLowerCase()} om ${clock(x)}` : "Nog niet opgehaald");
    app.replaceChildren(h(`<h1>Geld</h1>
      ${d.accounts.map((a) => `<section class="card"><div class="label">${esc(a.saving ? "ING sparen" : "ING")}</div><div class="guest-sum">${a.balance == null ? "–" : euro(a.balance)}</div><div class="sub">${esc(at(a.at))}</div></section>`).join("") || `<div class="card empty">ING is nog niet gekoppeld.</div>`}
      <section class="card"><h2>Sparen</h2>${d.pots.map((p) => `<div class="goal"><div class="head"><b>${esc(p.title)}</b><span class="amount">${euro(p.saved)}${p.target ? ` van ${euro(p.target)}` : ""}</span></div>${p.target ? `<div class="meter"><i style="width:${Math.min(100, Math.max(0, 100 * p.saved / p.target))}%"></i></div>` : ""}${p.monthly ? `<div class="sub">${euro(p.monthly)} per maand erbij</div>` : ""}</div>`).join("")}
        <form class="guest-save" data-save><label for="guest-saved">Hoeveel staat er op de spaarrekening?</label><div class="add"><input id="guest-saved" name="t" inputmode="decimal" autocomplete="off" placeholder="€ 0" value="${d.reported ? esc((+d.reported.amount).toLocaleString("nl-NL", { minimumFractionDigits: +d.reported.amount % 1 ? 2 : 0 })) : ""}" aria-describedby="guest-save-note"><button class="btn">Bewaar</button></div><div class="sub" id="guest-save-note" aria-live="polite">${d.reported ? `Ingevuld ${esc(dayName(keyOf(d.reported.at), today()).toLowerCase())}` : ""}</div></form></section>
      ${d.bunq ? `<section class="card"><div class="head"><div><div class="label">bunq</div><b>${euro(d.bunq.week).replace(/,00$/, "")} per week</b></div><div class="amount">${d.bunq.balance == null ? "" : `${euro(d.bunq.balance)} over`}</div></div></section>` : ""}
      <section class="card"><h2>Wat er op de ING gebeurt</h2>${pays.map((p) => `<div class="row"><div class="grow"><div class="title">${esc(p.who)}</div><div class="sub">${esc(dayName(p.on, today()))}</div></div><div class="amount ${p.amount > 0 ? "in" : ""}">${p.amount > 0 ? "+" : ""}${euro(p.amount)}</div></div>`).join("") || `<div class="empty-note">Nog niets in de afgelopen twee maanden.</div>`}
        ${d.payments.length > pays.length ? `<button class="link" data-more>Laat alles zien</button>` : ""}</section>`));
    app.querySelector("[data-more]")?.addEventListener("click", () => { more = true; draw(d); });
    app.querySelector("[data-save]").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, v = amountOf(f.t.value), note = document.getElementById("guest-save-note");
      if (v === null) { note.textContent = "Vul een bedrag in, bijvoorbeeld 700."; note.classList.add("err"); f.t.focus(); return; }
      const button = f.querySelector("button"); button.disabled = true;
      try {
        if (!demo) await rpc("guest_savings", { p_owner: owner || await who(), p_amount: v });
        const fresh = demo ? d : await get("guest_money", "money");
        if (demo) d.reported = { amount: v, at: new Date().toISOString() };
        toast("Bewaard"); if (f.isConnected) draw(fresh);
      } catch (x) { console.error(x); toast("Bewaren lukte niet"); button.disabled = false; }
    };
  });
  return { shares, place, agenda, money, leave, dress: (yes) => { dressing = yes; } };
}
