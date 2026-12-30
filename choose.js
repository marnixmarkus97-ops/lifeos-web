// De kaart op het trainingsscherm: één voorstel met "Begin nu" en "Plan in". Tijd, andere sporten, met anderen en de week zitten achter "Iets anders".
import { addDays } from "./home.js";
import { dayOf } from "./training.js";
import { KINDS, TIMES, advise, alsoOn, chosen, clash, clock, fit, kindOf, lead, lighter, minutesOf, movable, onDay, plan, planToday, session, strengthMuscles, suggest, undo, weekAhead } from "./choice.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const say = (k) => KINDS[k].say || KINDS[k].name.toLowerCase();
const SHARED = ["swimming", "running", "cycling", "hockey"];
let ui = { day: "", minutes: null, ask: null, note: "", form: null, more: false };

/** tools: { weekday, keep(change, undo, save), create(event), move(e, old, next), drop(e), log(workout), unlog(id), train(minutes, view), redraw } */
export function chooseCard(m, data, today, tools) {
  if (ui.day !== today) ui = { day: today, minutes: null, ask: null, note: "", form: null, more: false };
  const x = { status: m.status, done: m.done, soreness: data.training.soreness, sleepMin: m.sleepMin, events: data.events, today, now: new Date() };
  const now = planToday(x), kind = now && kindOf(now), mine = now && chosen(now), long = now && !now.all_day ? minutesOf(now) : null;
  const minutes = ui.minutes ?? (long ? TIMES.reduce((a, b) => (Math.abs(b - long) < Math.abs(a - long) ? b : a)) : 30), best = advise(minutes, x);
  const day = (d) => (d === today ? "Vandaag" : d === addDays(today, 1) ? "Morgen" : new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase()));
  const strong = ["gym", "home"].includes(kind), f = now ? fit(kind, x) : null, doneSport = now && kind !== "rest" && !strong && x.done.some((w) => w.day === today && w.sport === kind);
  // Bezig vanaf de begintijd; daarvoor kun je hem naar nu halen of verzetten.
  const ran = m.made, over = doneSport || (strong && ran), can = now && kind !== "rest" && (mine || movable(now)) && !over, busy = now && !now.all_day && x.now >= new Date(now.starts_at) && x.now < new Date(now.ends_at), start = can && !busy;
  const why = !now ? "" : over ? "Gedaan. De rest van de dag is herstel." : busy && !strong && kind !== "rest" ? "Start de meting op je horloge, dan telt je training mee." : strong ? session(kind, long, x) : kind === "rest" ? session("rest") : f.why;
  const tip = lead(x, minutes), rest = tip.kind === "rest", planned = rest && now ? `<div class="sub">Gepland: ${esc(now.title)}, ${esc(clock(now.starts_at))}</div>` : "";
  const tipWhy = tip.why || (["gym", "home"].includes(tip.kind) ? session(tip.kind, minutes, x) : fit(tip.kind, x).why);
  // Wanneer? LifeOS stelt een dag en tijd voor; jij past aan wat je wilt. Ook om te verzetten, en voor een afspraak met anderen (dan mag de tijd nog volgen).
  const f0 = ui.form, at = f0?.time ? new Date(`${f0.day}T${f0.time}:00`) : null, past = at && +at + 3e5 < +x.now, other = at && clash(at, f0.minutes, x, f0.from), fits = f0 && fit(f0.kind, onDay(x, f0.day));
  const say2 = !f0 ? "" : past ? "Dit moment is al geweest." : other ? `Dan staat er al: ${other.title}.` : f0.shared ? "" : ((e) => (e ? `Die dag heb je ook ${e.title}.` : fits.why))(alsoOn(f0.day, x, f0.from));
  const form = f0 && `<div class="meet"><b class="call">${f0.shared ? "Met anderen afgesproken" : f0.from ? `${KINDS[f0.kind].name} verzetten` : "Plan in"}</b>
      ${f0.from ? "" : `<div class="chips" role="group" aria-label="Wat">${(f0.shared ? SHARED : Object.keys(KINDS).filter((k) => k !== "rest")).map((k) => `<button class="chip" data-with="${k}" aria-pressed="${f0.kind === k}">${KINDS[k].name}</button>`).join("")}</div>`}
      <div class="chips" role="group" aria-label="Welke dag">${Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => `<button class="chip" data-on="${d}" aria-pressed="${f0.day === d}">${esc(day(d))}</button>`).join("")}</div>
      <div class="acts">${f0.shared ? `<button class="chip" data-open aria-pressed="${!f0.time}">Tijd volgt</button>` : ""}<input type="time" value="${esc(f0.time)}" data-time aria-label="Hoe laat"><span class="sub">${f0.minutes} min</span></div>
      ${say2 ? `<div class="${past || other || fits.fit === "warn" ? "err" : "sub"}" role="status">${esc(say2)}</div>` : ""}
      <button class="btn" data-save ${past || (!at && !f0.shared) ? "disabled" : ""}>Zet in agenda</button><button class="link" data-close>Sluiten</button></div>`;
  // Een training die je al deed en die niet van je horloge komt.
  const a0 = ui.add, adding = a0 && `<div class="meet"><b class="call">Training toevoegen</b>
      <div class="chips" role="group" aria-label="Wat">${["fitness", "running", "swimming", "cycling", "hockey"].map((k) => `<button class="chip" data-did="${k}" aria-pressed="${a0.sport === k}">${k === "fitness" ? "Kracht" : KINDS[k].name}</button>`).join("")}</div>
      <div class="acts"><input type="date" value="${a0.day}" max="${today}" data-when aria-label="Welke dag"><input type="time" value="${a0.time}" data-hour aria-label="Hoe laat"><label><input type="number" min="5" max="600" value="${a0.minutes}" data-long aria-label="Hoeveel minuten"> min</label></div>
      <div class="field"><span>Hoe zwaar was het?</span><div class="seg" role="group" aria-label="Hoe zwaar">${[[3, "Licht"], [5, "Gemiddeld"], [8, "Zwaar"]].map(([v, n]) => `<button data-hard="${v}" aria-pressed="${a0.rpe === v}">${n}</button>`).join("")}</div></div>
      <button class="btn" data-keep>Opslaan</button><button class="link" data-close>Sluiten</button></div>`;
  const html = form || adding ? `<div class="card train choose">${form || adding}</div>` : `<div class="card train choose"><h2>Vandaag</h2>
    ${tip.why || !now ? `<div><b class="call">${rest ? "Neem rust" : esc(KINDS[tip.kind].name)}</b>${rest ? "" : `<div class="sub">${minutes} min</div>`}<div>${esc(tipWhy)}</div>${planned}</div>
      ${!rest ? `<button class="btn" data-begin>Begin nu</button><button class="btn ghost" data-plan>Plan in</button>` : now ? `<button class="btn" data-go="rest">Vandaag rust</button>` : `<button class="btn" data-plan>Plan de volgende in</button>`}${rest ? `<button class="btn ghost" data-train="learn">Leer de oefeningen</button>` : ""}` : `<div><b class="call">${esc(now.title)}</b><div class="sub">${now.all_day ? "Vandaag" : busy && !over ? `Bezig tot ${esc(clock(now.ends_at))}` : `Vandaag om ${esc(clock(now.starts_at))}, ${long} min`}</div>${why ? `<div>${esc(why)}</div>` : ""}</div>
      ${start ? `<button class="btn" data-begin>Begin nu</button>` : kind === "home" && !ran ? `<button class="btn" data-train>Open je training</button>` : strong && !ran ? `<button class="btn" data-log>Ik heb dit gedaan</button>` : ""}
      <div class="acts">${start ? `<button class="link" data-shift>Verzet</button>` : ""}${(start && strong) || (kind === "home" && !ran && !start) ? `<button class="link" data-log>Al gedaan</button>` : ""}${strong && ran ? `<button class="link" data-unstrength>Toch niet gedaan</button>` : ""}${mine && !ran ? `<button class="link" data-cancel>Toch niet</button>` : ""}</div>`}
    ${ui.note ? `<div class="note" role="status">${esc(ui.note)}</div>` : ""}
    <button class="link" data-other aria-expanded="${ui.more}">${ui.more ? "Minder" : "Iets anders"}</button>
    ${ui.more ? `<div class="field"><span>Hoeveel minuten heb je?</span><div class="seg" role="group" aria-label="Minuten">${TIMES.map((t) => `<button data-min="${t}" aria-label="${t} minuten" aria-pressed="${t === minutes}">${t}</button>`).join("")}</div></div>
    <div class="kinds" role="group" aria-label="Wat ga je doen?">${Object.entries(KINDS).map(([k, v]) => { const short = minutes < v.min; return `<button data-kind="${k}" aria-pressed="${kind === k}" ${short ? "disabled" : ""}><b>${v.name}</b>${short ? `<i>vanaf ${v.min} min</i>` : k === best && kind !== k ? `<i class="best">Advies</i>` : ""}</button>`; }).join("")}</div>
    ${ui.ask ? `<div class="ask" role="alert"><b>${esc(fit(ui.ask, x).why)}</b><div class="acts"><button class="btn" data-go="${lighter(ui.ask, minutes, x)}">Liever ${esc(say(lighter(ui.ask, minutes, x)))}</button><button class="link" data-go="${ui.ask}">Toch ${esc(say(ui.ask))}</button></div></div>` : ""}
    <div class="acts"><button class="link" data-train="all">Alle oefeningen</button><button class="link" data-train="stretch">Even rekken</button>${rest ? "" : `<button class="link" data-train="learn">Leer de oefeningen</button>`}<button class="link" data-meet>Met anderen afgesproken</button><button class="link" data-add>Zelf een training toevoegen</button></div>
    ${((l) => (l.length ? `<div class="ahead"><h3>De komende dagen</h3>${l.map((e) => `<div><b>${esc(day(dayOf(e.starts_at)))}</b><span>${esc(e.title)}</span><i>${e.all_day ? "" : esc(clock(e.starts_at))}</i></div>`).join("")}</div>` : ""))(weekAhead(x))}` : ""}</div>`;

  const there = (e) => `Staat al in je agenda${e.all_day ? "" : `, om ${clock(e.starts_at)}`}.`;
  function apply(choice) {
    ui.more = !!choice.keep; // gekozen: dan is alleen je training weer in beeld
    const c = { day: today, minutes, ...choice }, r = plan(c, x), before = data.events, saved = new Map(before.map((e) => [e, { ...e }]));
    if (r.already && !r.remove.length) { ui = { ...ui, ask: null, form: null, note: there(r.already) }; return tools.redraw(); }
    const made = r.event && !r.id ? { id: crypto.randomUUID(), series_id: null, recurrence_id: null, kind: choice.kind === "hockey" ? "hockey_training" : "sport", origin: "manual", important: false, location_text: null, ...r.event } : null;
    const note = [r.already && there(r.already), choice.withWho && `Staat in je agenda.`, !r.already && !choice.withWho && c.day > today && `${r.event.title} staat ${tools.weekday(c.day)} om ${clock(r.event.starts_at)} in je agenda.`, ...r.moves.map((v) => `${v.to.title || v.event.title} staat nu op ${tools.weekday(dayOf(v.to.starts_at))}.`)].filter(Boolean).join(" ");
    ui = { ...ui, minutes: choice.withWho || c.day > today ? ui.minutes : c.minutes, ask: null, form: null, note };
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
    on("[data-min]", (b) => { ui.minutes = +b.dataset.min; ui.ask = null; ui.note = ""; if (mine && kind !== "rest" && !ran && ui.minutes >= KINDS[kind].min) apply({ kind, minutes: ui.minutes, start: new Date(now.starts_at), keep: true }); else tools.redraw(); });
    on("[data-kind]", (b) => { const k = b.dataset.kind; if (k === kind && !ui.ask) return; if (fit(k, x).fit === "warn" && k !== kind) { ui.ask = k; ui.note = ""; tools.redraw(); } else apply({ kind: k }); });
    on("[data-go]", (b) => (b.dataset.go === kind ? ((ui.ask = null), tools.redraw()) : apply({ kind: b.dataset.go })));
    const open = (s, more = {}) => { ui.note = ""; ui.form = { kind: s.kind, minutes: s.minutes, day: s.day, time: s.start ? clock(s.start) : "", ...more }; tools.redraw(); };
    on("[data-begin]", () => { const d = new Date(); d.setSeconds(0, 0); apply(now ? { kind, minutes: long, start: d, from: now } : { kind: tip.kind, start: d }); if ((now ? kind : tip.kind) === "home") tools.train(now ? long : minutes); });
    on("[data-train]", (b) => tools.train(b.dataset.train ? minutes : long, b.dataset.train || "today"));
    on("[data-plan]", () => open(suggest(minutes, x, rest ? null : tip.kind)));
    on("[data-shift]", () => open({ kind, minutes: long, day: today, start: new Date(now.starts_at) > x.now ? new Date(now.starts_at) : suggest(long, { ...x, events: x.events.filter((e) => e !== now) }, kind).start }, { from: now }));
    on("[data-meet]", () => open({ kind: "swimming", minutes: 60, day: addDays(today, 1) }, { shared: true }));
    on("[data-add]", () => { ui.note = ""; ui.add = { sport: "fitness", day: today, time: clock(new Date(x.now - 36e5)), minutes: 45, rpe: 5 }; tools.redraw(); });
    on("[data-did]", (b) => { ui.add.sport = b.dataset.did; tools.redraw(); }); on("[data-hard]", (b) => { ui.add.rpe = +b.dataset.hard; tools.redraw(); });
    on("[data-when]", (b) => { ui.add.day = b.value; }, "change"); on("[data-hour]", (b) => { ui.add.time = b.value; }, "change"); on("[data-long]", (b) => { ui.add.minutes = +b.value; }, "change");
    on("[data-keep]", () => { const w = ui.add, begin = new Date(`${w.day}T${w.time || "12:00"}:00`); if (!w.day || !(w.minutes >= 1 && w.minutes <= 600) || begin > new Date()) { ui.note = ""; return box.querySelector(w.minutes >= 1 && w.minutes <= 600 ? "[data-when]" : "[data-long]").focus(); }
      ui.add = null; ui.more = false; ui.note = "Je training is toegevoegd.";
      tools.log({ id: crypto.randomUUID(), sport: w.sport, kind: "training", start_at: begin.toISOString(), end_at: new Date(+begin + w.minutes * 6e4).toISOString(), duration_min: Math.round(w.minutes), perceived_effort: w.rpe, muscles: null, origin: "manual" }); });
    on("[data-cancel]", () => { const before = data.events, to = undo(now, x), old = { ...now }; ui.note = to ? `${to.title} staat weer op ${tools.weekday(dayOf(to.starts_at))}.` : "";
      if (to) return tools.keep(() => Object.assign(now, to), () => { ui.note = ""; Object.assign(now, old); }, () => tools.move({ ...old }, old, to, now)); tools.keep(() => { data.events = before.filter((e) => e !== now); }, () => { data.events = before; }, () => tools.drop(now)); });
    on("[data-log]", () => { const end = new Date(); tools.log({ id: crypto.randomUUID(), sport: "fitness", kind: "training", start_at: new Date(end - long * 6e4).toISOString(), end_at: end.toISOString(), duration_min: long, perceived_effort: long <= 10 ? 5 : 6, muscles: strengthMuscles(x), origin: "manual" }); });
    if ((ui.form || ui.add) && !ui.seen) { ui.seen = true; box.scrollIntoView({ block: "nearest" }); } else if (!ui.form && !ui.add) ui.seen = false; // je tikte misschien onderaan
    on("[data-other]", () => { ui.more = !ui.more; ui.ask = null; tools.redraw(); });
    on("[data-open]", () => { ui.form.time = ""; tools.redraw(); });
    on("[data-close]", () => { ui.form = ui.add = null; tools.redraw(); });
    on("[data-with]", (b) => { const k = b.dataset.with; if (ui.form.shared) { ui.form.kind = k; ui.form.minutes = Math.max(60, KINDS[k].min); tools.redraw(); } else open(suggest(minutes, x, k)); });
    on("[data-on]", (b) => { ui.form.day = b.dataset.on; tools.redraw(); });
    on("[data-time]", (b) => { ui.form.time = b.value; tools.redraw(); }, "change");
    on("[data-save]", () => { const w = ui.form; apply({ kind: w.kind, day: w.day, minutes: w.minutes, start: w.time ? new Date(`${w.day}T${w.time}:00`) : null, open: !w.time, withWho: w.shared ? "vrienden" : "", from: w.from || null }); });
  };
  return { html, wire };
}
