// Het blok met het mannetje: je spieren in kleur, en per oefening de beweging met uitleg.
import { createFigure } from "./figure.js";
import { EXERCISES, fits, label, today } from "./exercises.js";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BADGE = { yes: "Past nu", light: "Licht", no: "Niet vandaag" };

/**
 * body: { status: [{ key, heat, sore, ready, note }], call, legsSoon }. note is de tekst bij een spier, zoals "gisteren getraind".
 * Geeft { update(body), destroy() } terug.
 */
export function figurePanel(root, body, { move = null } = {}) {
  let at = move, all = false, playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, fig = null;
  root.classList.add("fig");
  root.innerHTML = `<div class="fig-tabs" role="group" aria-label="Wat wil je zien?"></div>
    <div class="fig-stage"><canvas role="img"></canvas><div class="fig-views" role="group" aria-label="Kijk van"><button data-view="0">Voor</button><button data-view="-1.5708">Opzij</button><button data-view="3.1416">Achter</button><button data-play></button></div></div><div class="fig-text"></div>`;
  const canvas = root.querySelector("canvas"), tabs = root.querySelector(".fig-tabs"), text = root.querySelector(".fig-text"), play = root.querySelector("[data-play]");
  try { fig = createFigure(canvas, { move: at || "walk" }); } catch (e) { console.error(e); }
  if (!fig) root.querySelector(".fig-stage").innerHTML = `<p class="fig-none">Dit apparaat kan het mannetje niet tonen.</p>`;
  const heatNow = () => (at ? Object.fromEntries(Object.entries(EXERCISES[at].use).map(([k, v]) => [k, v >= .8 ? 1 : v >= .5 ? .5 : .22])) : Object.fromEntries(body.status.map((s) => [s.key, s.sore ? (s.sore > 1 ? -1 : -.6) : s.heat])));

  function draw() {
    // Alleen wat vandaag past. De rest staat achter één knop, met erbij waarom niet.
    const t = today(body); if (at && !all && t.rest.includes(at)) all = true;
    const tab = (k, n, hint) => `<button data-move="${k || ""}" aria-pressed="${at === k}">${n}${hint ? `<i>${hint}</i>` : ""}</button>`;
    tabs.innerHTML = (t.ok.length || all ? tab(null, "Mijn spieren") : "") + t.ok.map((k) => tab(k, EXERCISES[k].name, fits(k, body).fit === "light" ? "licht" : "")).join("") + (all ? t.rest.map((k) => tab(k, EXERCISES[k].name, "niet vandaag")).join("") : "") + (t.rest.length ? `<button class="fig-more" data-more aria-expanded="${all}">${all ? "Minder" : t.ok.length ? "Andere" : "Toch bekijken"}</button>` : "");
    tabs.querySelector("[data-more]")?.addEventListener("click", () => { all = !all; if (!all && t.rest.includes(at)) { at = null; fig?.set({ move: "walk", heat: heatNow() }); } draw(); tabs.querySelector("[data-more]")?.focus({ preventScroll: true }); });
    tabs.querySelectorAll("[data-move]").forEach((b) => { b.onclick = () => { at = b.dataset.move || null; fig?.set({ move: at || "walk", heat: heatNow() }); draw(); tabs.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); }; });
    play.textContent = playing ? "Pauze" : "Speel af";
    if (at) {
      const x = EXERCISES[at], f = fits(at, body), main = Object.keys(x.use).filter((k) => x.use[k] >= .8), help = Object.keys(x.use).filter((k) => x.use[k] >= .5 && x.use[k] < .8);
      canvas.setAttribute("aria-label", `Mannetje dat ${x.name.toLowerCase()} voordoet`);
      text.innerHTML = `<div class="fig-fit ${f.fit}"><b>${BADGE[f.fit]}</b><span>${esc(f.why)}</span></div>
        <div><h3>${esc(x.name)}</h3><p class="fig-sub">${esc(x.variant)}. ${esc(x.why)}</p></div>
        <p><b class="fig-red">Vooral</b> ${esc(main.map((k) => label(k).toLowerCase()).join(", "))}${help.length ? `<br><b class="fig-pink">Ook</b> ${esc(help.map((k) => label(k).toLowerCase()).join(", "))}` : ""}</p>
        <ol>${x.how.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <div><h4>Let op</h4><ul>${x.wrong.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>
        <p class="fig-sub">${x.partner ? "Vraag iemand om mee te kijken of gebruik veiligheidssteunen. " : ""}Begin licht. Stop bij scherpe pijn.</p>`;
    } else {
      const hot = body.status.filter((s) => s.sore || s.heat > 0).sort((a, b) => b.sore - a.sore || b.heat - a.heat), sore = hot.some((s) => s.sore), red = hot.some((s) => !s.sore);
      canvas.setAttribute("aria-label", hot.length ? `Nog niet hersteld: ${hot.map((s) => label(s.key).toLowerCase()).join(", ")}` : "Mannetje: alle spieren zijn hersteld");
      text.innerHTML = (t.why ? `<div class="fig-fit no"><b>Geen kracht vandaag</b><span>${esc(t.why)}</span></div>` : "") + (hot.length ? `<div class="fig-list">${hot.map((s) => `<div><i class="${s.sore ? "sore" : ""}" style="--h:${s.heat}"></i><b>${esc(label(s.key))}</b><span>${esc(s.sore ? s.note.split(",")[0] : s.note)}</span></div>`).join("")}</div><p class="fig-sub">${[sore && "Geel is spierpijn.", red && "Rood herstelt nog van een training. Hoe roder, hoe zwaarder of korter geleden."].filter(Boolean).join(" ")}</p>` : `<p class="fig-sub">Al je spieren zijn hersteld.</p>`);
    }
  }
  root.querySelectorAll("[data-view]").forEach((b) => { b.onclick = () => fig?.set({ view: [+b.dataset.view, .08] }); });
  play.onclick = () => { playing = !playing; fig?.set({ playing }); draw(); };
  fig?.set({ heat: heatNow(), playing, fit: body.fit }); draw();
  return { /** Terug naar je spieren. */ home() { if (at) { at = null; fig?.set({ move: "walk", heat: heatNow() }); draw(); } }, update(next) { body = next; fig?.set({ heat: heatNow(), fit: body.fit }); draw(); }, destroy() { fig?.destroy(); }, get move() { return at; }, get root() { return root; }, figure: fig };
}
