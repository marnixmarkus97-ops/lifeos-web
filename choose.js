// De keuzekaart op het trainingsscherm: hoeveel tijd, wat ga je doen, en wat er daardoor verschuift.
import { addDays } from "./home.js";
import { dayOf } from "./training.js";
import { KINDS, TIMES, advise, chosen, clock, fit, kindOf, lighter, minutesOf, plan, planToday, session, strengthMuscles, undo, weekAhead } from "./choice.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const say = (k) => KINDS[k].say || KINDS[k].name.toLowerCase();
const SHARED = ["swimming", "running", "cycling", "hockey"];
let ui = { day: "", minutes: null, ask: null, note: "", meet: null };

/** tools: { weekday, keep(change, undo, save), create(event), move(e, old, next), drop(e), log(workout), unlog(id), redraw } */
export function chooseCard(m, data, today, tools) {
  if (ui.day !== today) ui = { day: today, minutes: null, ask: null, note: "", meet: null };
  const x = { status: m.status, done: m.done, soreness: data.training.soreness, sleepMin: m.sleepMin, events: data.events, today, now: new Date() };
  const now = planToday(x), kind = now && kindOf(now), mine = now && chosen(now), long = now && !now.all_day ? minutesOf(now) : null;
  const minutes = ui.minutes ?? (long ? TIMES.reduce((a, b) => (Math.abs(b - long) < Math.abs(a - long) ? b : a)) : 30), best = advise(minutes, x);
  const day = (d) => (d === today ? "Vandaag" : d === addDays(today, 1) ? "Morgen" : new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase()));
  const strong = ["gym", "home"].includes(kind), f = now ? fit(kind, x) : null, doneSport = now && kind !== "rest" && !strong && x.done.some((w) => w.day === today && w.sport === kind);
  const ran = m.made, move = !mine && m.planned[0]?.event === now && m.planned[0]?.to ? m.planned[0] : null;
  const why = !now ? "" : doneSport || (strong && ran) ? "Gedaan. De rest van de dag is herstel." : strong ? session(kind, long, x) : kind === "rest" ? session("rest") : f.why;
  const html = `<div class="card train choose"><h2>Wat ga je doen?</h2>
    ${now ? `<div><b class="call">${esc(now.title)}</b><div class="sub">${now.all_day ? "Vandaag" : mine ? `<label>Vandaag om <input type="time" value="${esc(clock(now.starts_at))}" data-at aria-label="Begintijd"></label>, ${long} min` : `Vandaag om ${esc(clock(now.starts_at))}, ${long} min`}</div>${why ? `<div>${esc(why)}</div>` : ""}</div>
      <div class="acts">${move ? `<button class="btn" data-move>Zet op ${esc(tools.weekday(move.to.day))}</button>` : ""}${strong && !ran ? `<button class="btn" data-log>Ik heb dit gedaan</button>` : ""}${ran ? `<button class="link" data-unstrength>Toch niet gedaan</button>` : ""}${mine && !ran ? `<button class="link" data-cancel>Toch niet</button>` : ""}</div>` : ""}
    ${ui.note ? `<div class="note" role="status">${esc(ui.note)}</div>` : ""}
    <div class="field"><span>Hoeveel tijd heb je?</span><div class="seg" role="group" aria-label="Minuten">${TIMES.map((t) => `<button data-min="${t}" aria-label="${t} minuten" aria-pressed="${t === minutes}">${t}</button>`).join("")}</div></div>
    <div class="kinds" role="group" aria-label="Wat ga je doen?">${Object.entries(KINDS).map(([k, v]) => { const short = minutes < v.min; return `<button data-kind="${k}" aria-pressed="${kind === k}" ${short ? "disabled" : ""}><b>${v.name}</b>${short ? `<i>vanaf ${v.min} min</i>` : k === best && kind !== k ? `<i class="best">Advies</i>` : ""}</button>`; }).join("")}</div>
    ${ui.ask ? `<div class="ask" role="alert"><b>${esc(fit(ui.ask, x).why)}</b><div class="acts"><button class="btn" data-go="${lighter(ui.ask, minutes, x)}">Liever ${esc(say(lighter(ui.ask, minutes, x)))}</button><button class="link" data-go="${ui.ask}">Toch ${esc(say(ui.ask))}</button></div></div>` : ""}
    ${ui.meet ? `<div class="meet"><b>Afgesproken met anderen</b><div class="chips">${SHARED.map((k) => `<button class="chip" data-with="${k}" aria-pressed="${ui.meet.kind === k}">${KINDS[k].name}</button>`).join("")}</div>
      <div class="chips">${Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => `<button class="chip" data-on="${d}" aria-pressed="${ui.meet.day === d}">${esc(day(d))}</button>`).join("")}</div>
      <div class="acts"><button class="chip" data-open aria-pressed="${!ui.meet.time}">Tijd volgt</button><input type="time" value="${esc(ui.meet.time)}" data-time aria-label="Hoe laat"><button class="btn" data-meet-save>Zet in agenda</button><button class="link" data-meet-close>Sluiten</button></div></div>` : `<button class="link" data-meet>Met anderen afgesproken?</button>`}
    ${((l) => (l.length ? `<div class="ahead"><h3>De komende dagen</h3>${l.map((e) => `<div><b>${esc(day(dayOf(e.starts_at)))}</b><span>${esc(e.title)}</span><i>${e.all_day ? "" : esc(clock(e.starts_at))}</i></div>`).join("")}</div>` : ""))(weekAhead(x))}</div>`;

  const there = (e) => `Staat al in je agenda${e.all_day ? "" : `, om ${clock(e.starts_at)}`}.`;
  function apply(choice) {
    const r = plan({ day: today, minutes, ...choice }, x), before = data.events, saved = new Map(before.map((e) => [e, { ...e }]));
    if (r.already && !r.remove.length) { ui = { ...ui, ask: null, meet: null, note: there(r.already) }; return tools.redraw(); }
    const made = r.event && !r.id ? { id: crypto.randomUUID(), series_id: null, recurrence_id: null, kind: choice.kind === "hockey" ? "hockey_training" : "sport", origin: "manual", important: false, location_text: null, ...r.event } : null;
    const note = [r.already && there(r.already), choice.withWho && `Staat in je agenda.`, ...r.moves.map((v) => `${v.to.title || v.event.title} staat nu op ${tools.weekday(dayOf(v.to.starts_at))}.`)].filter(Boolean).join(" ");
    ui = { ...ui, minutes: choice.withWho ? ui.minutes : minutes, ask: null, meet: null, note };
    tools.keep(() => {
      data.events = before.filter((e) => !r.remove.includes(e)).concat(made || []);
      if (r.id) Object.assign(r.target, r.event); r.moves.forEach((v) => Object.assign(v.event, v.to));
    }, () => { ui.note = ""; saved.forEach((old, e) => Object.assign(e, old)); data.events = before; }, async () => {
      // Eerst de nieuwe afspraak, dan pas opruimen: valt het weg, dan raak je niets kwijt.
      if (made) await tools.create(made); if (r.id) await tools.move({ ...saved.get(r.target) }, saved.get(r.target), r.event, r.target);
      for (const v of r.moves) await tools.move({ ...saved.get(v.event) }, saved.get(v.event), v.to, v.event);
      for (const e of r.remove) await tools.drop(e);
    });
  }

  const wire = (root) => {
    const box = root.querySelector(".choose"), on = (sel, f, type = "click") => box.querySelectorAll(sel).forEach((b) => b.addEventListener(type, () => f(b)));
    on("[data-min]", (b) => { ui.minutes = +b.dataset.min; ui.ask = null; ui.note = ""; if (mine && kind !== "rest" && !ran && ui.minutes >= KINDS[kind].min) apply({ kind, minutes: ui.minutes, start: new Date(now.starts_at) }); else tools.redraw(); });
    on("[data-kind]", (b) => { const k = b.dataset.kind; if (k === kind && !ui.ask) return; if (fit(k, x).fit === "warn" && k !== kind) { ui.ask = k; ui.note = ""; tools.redraw(); } else apply({ kind: k }); });
    on("[data-go]", (b) => (b.dataset.go === kind ? ((ui.ask = null), tools.redraw()) : apply({ kind: b.dataset.go })));
    on("[data-at]", (b) => { if (b.value) apply({ kind, minutes: long, start: new Date(`${today}T${b.value}:00`) }); }, "change");
    on("[data-cancel]", () => { const before = data.events, to = undo(now, x), old = { ...now }; ui.note = to ? `${to.title} staat weer op ${tools.weekday(dayOf(to.starts_at))}.` : "";
      if (to) return tools.keep(() => Object.assign(now, to), () => { ui.note = ""; Object.assign(now, old); }, () => tools.move({ ...old }, old, to, now)); tools.keep(() => { data.events = before.filter((e) => e !== now); }, () => { data.events = before; }, () => tools.drop(now)); });
    on("[data-log]", () => { const end = new Date(); tools.log({ id: crypto.randomUUID(), sport: "fitness", kind: "training", start_at: new Date(end - long * 6e4).toISOString(), end_at: end.toISOString(), duration_min: long, perceived_effort: long <= 10 ? 5 : 6, muscles: strengthMuscles(x), origin: "manual" }); });
    on("[data-meet]", () => { ui.meet = { kind: "swimming", day: addDays(today, 1), time: "" }; tools.redraw(); });
    on("[data-open]", () => { ui.meet.time = ""; tools.redraw(); });
    on("[data-meet-close]", () => { ui.meet = null; tools.redraw(); });
    on("[data-with]", (b) => { ui.meet.kind = b.dataset.with; tools.redraw(); }); on("[data-on]", (b) => { ui.meet.day = b.dataset.on; tools.redraw(); });
    on("[data-time]", (b) => { ui.meet.time = b.value; box.querySelector("[data-open]").setAttribute("aria-pressed", String(!b.value)); }, "change");
    on("[data-meet-save]", () => { const w = ui.meet; apply({ kind: w.kind, day: w.day, minutes: Math.max(60, KINDS[w.kind].min), start: w.time ? new Date(`${w.day}T${w.time}:00`) : null, open: !w.time, withWho: "vrienden" }); });
  };
  return { html, wire };
}
