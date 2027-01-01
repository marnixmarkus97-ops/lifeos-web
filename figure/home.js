// Thuis trainen en rekken met het mannetje: de training van nu, wisselen, alle oefeningen en meedoen op de klok. Eén keer gebouwd, voor computer en telefoon.
import { createFigure } from "./figure.js";
import "./home-moves.js"; import "./more-moves.js"; import "./stretch-moves.js";
import { ALL, BUY, HOME, MUSCLE, STRETCH, family } from "./home-exercises.js";
import { have, hurts, lessons, may, note, past, pick, shape, step, stretches, swap, trained, warmup } from "./pick.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), cap = (s) => s[0].toUpperCase() + s.slice(1);
const heat = (k) => Object.fromEntries(Object.entries(ALL[k].use).map(([m, v]) => [m, v >= .8 ? 1 : .5])), words = (k, main) => Object.entries(ALL[k].use).filter(([, v]) => (v >= .8) === main).map(([m]) => MUSCLE[m]).join(", ");
const needs = (k) => ALL[k].gear.filter((g) => !["muur", "deur"].includes(g)), GEAR = [...new Set(Object.keys(ALL).flatMap(needs))];
/** Hoe lang je op de klok werkt; sprongen en zware houdingen korter. */
const seconds = (e) => (e.jump ? 20 : e.dose.startsWith("10 tot 20 sec") ? 30 : 40);

/** Alle stappen op de klok: losmaken, rondes met rust, of rekken. */
export function timeline(keys, minutes, x) {
  const out = [], both = (k, sec, kind, more) => { if (ALL[k].sides) out.push({ k, sec: sec / 2, kind, side: 0, ...more }, { k, sec: sec / 2, kind, side: 1, ...more }); else out.push({ k, sec, kind, ...more }); };
  if (keys.every((k) => STRETCH[k])) { keys.forEach((k) => { out.push({ k, sec: 5, kind: "rest" }); both(k, STRETCH[k].sides ? 60 : 30, "hold"); }); return out; }
  const s = shape(minutes), warm = warmup(keys, { 1: 2, 3: 5, 4: 7 }[s.warm], x);
  out.push({ k: warm[0] || keys[0], sec: 5, kind: "rest" }); warm.forEach((k) => both(k, ALL[k].sides ? 40 : 30, "warm"));
  // Zijn er minder oefeningen dan er in je tijd passen, dan doe je er meer rondes van.
  const rounds = Math.max(s.rounds, Math.min(5, Math.round((s.count * s.rounds) / keys.length)));
  for (let r = 1; r <= rounds; r++) for (const k of keys) { const work = seconds(ALL[k]); out.push({ k, sec: 60 - work, kind: "rest", round: r }); both(k, work, "work", { round: r, of: rounds }); }
  return out;
}

/**
 * body: { status, call, legsSoon, today, late, fit, minutes, workouts: [{ start_at, notes }] }.
 * tools: { save({ keys, minutes, muscles, notes, stretch }), awake(on), page(name) }.
 */
export function homeTraining(root, body, tools) {
  let view = "today", minutes = [5, 10, 20, 30].reduce((a, b) => (Math.abs(b - (body.minutes || 10)) < Math.abs(a - (body.minutes || 10)) ? b : a)), keys = [], why = "", kind = "home", one = null, from = "today", tried = [], say = "", touched = false, pool = null;
  let find = { text: "", muscle: "", gear: "", kind: "home" }, open = "", play = null, timer = 0, playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, fig = null, marks = {}, spent = 0, sound = null, did = [];
  root.classList.add("fig", "home");
  root.innerHTML = `<div data-top></div><div class="fig-stage"><canvas role="img"></canvas><div class="fig-views" role="group" aria-label="Kijk van"><button data-view="0">Voor</button><button data-view="-1.5708">Opzij</button><button data-view="3.1416">Achter</button><button data-play></button></div></div><div data-main></div>`;
  const $ = (s) => root.querySelector(s), top = $("[data-top]"), main = $("[data-main]"), stage = $(".fig-stage"), canvas = $("canvas");
  try { fig = createFigure(canvas, { move: "airSquat" }); } catch (e) { console.error(e); }
  if (!fig) stage.innerHTML = `<p class="fig-none">Dit apparaat kan het mannetje niet tonen.</p>`;

  // Voorkeuren gaan mee met elke bewaarde training; tot die tijd staan ze op dit apparaat.
  const stored = () => { try { return JSON.parse(localStorage.getItem("lifeos-home")) || {}; } catch { return {}; } };
  const read = () => { const p = past(body.workouts || []), l = stored(); return { ...p, prefs: l.prefs && l.at > p.at ? l.prefs : p.prefs }; };
  let was = read();
  const keep = () => { try { localStorage.setItem("lifeos-home", JSON.stringify({ prefs: was.prefs, at: new Date().toISOString() })); } catch { /* zonder opslag gaat het mee met je training */ } };
  const mark = (k, how) => { for (const p of ["light", "heavy"]) was.prefs[p] = was.prefs[p].filter((o) => o !== k); if (how) was.prefs[how] = [...was.prefs[how], k]; keep(); };
  const choose = () => { say = ""; tried = []; if (kind === "home") ({ keys, why } = pick(body, minutes, { history: was.strength, prefs: was.prefs, pool, gear: pool ? find.gear : "" })); else { keys = stretches(minutes, body, { history: was.stretch, after: did, pool }); why = keys.length ? "" : "Voor deze keuze is er nu geen oefening die past bij je lijf."; } };
  // Leren: waar je gebleven was blijft op dit apparaat. Dit is kijken; het wordt nooit als training bewaard.
  let course = [], lesson = 0; const known = () => { try { return JSON.parse(localStorage.getItem("lifeos-learn")) || []; } catch { return []; } };
  const learn = () => { const k = new Set(known()), all = lessons(body); course = all.filter((o) => !k.has(o)); if (!course.length) { course = all; try { localStorage.removeItem("lifeos-learn"); } catch { /* geen opslag */ } } lesson = 0; go("learn"); };
  let shown = "";
  const show = (k, side = 0) => { if (!fig || shown === `${k}|${side}`) return; const same = shown.split("|")[0] === k; shown = `${k}|${side}`; fig.set(same ? { mirror: !!side } : { move: k, heat: heat(k), mirror: !!side }); canvas.setAttribute("aria-label", `Mannetje dat ${ALL[k].name.toLowerCase()} voordoet`); };
  const go = (to) => { view = to; say = ""; draw(); (root.closest("[data-scroll]") || document.scrollingElement)?.scrollTo?.(0, 0); };
  const row = (k, extra = "") => `<button class="home-row" data-one="${k}"><b>${esc(ALL[k].name)}</b><span>${esc(extra || cap(words(k, true)))}</span>${was.prefs.fav.includes(k) ? `<i aria-label="Favoriet">★</i>` : ""}</button>`;
  const seg = (name, list, on) => `<div class="home-seg" role="group" aria-label="${name}">${list.map(([v, n]) => `<button data-${name === "Minuten" ? "min" : "kind"}="${v}" aria-pressed="${v === on}">${n}</button>`).join("")}</div>`;
  const back = () => `<button class="home-back" data-back>‹ Terug</button>`;

  function draw() {
    stage.hidden = view === "all" || view === "done" || (view === "today" && !keys.length); stage.classList.toggle("low", view === "today"); tools.page?.(view);
    root.dataset.view = view; fig?.set({ speed: view === "learn" ? .6 : 1 });
    const pb = $("[data-play]"); if (pb) pb.textContent = playing ? "Pauze" : "Speel af";
    if (view === "today") {
      const again = kind === "home" && was.strength.at(-1)?.day === body.today;
      top.innerHTML = (pool || kind === "stretch" ? back() : "") + seg("Minuten", (kind === "home" ? [5, 10, 20, 30] : [5, 10]).map((m) => [m, `${m} min`]), minutes);
      if (keys.length) show(keys[0]);
      main.innerHTML = keys.length ? `${again ? `<p class="fig-sub">Je hebt vandaag al getraind. Nog een keer mag, rust ook.</p>` : ""}<div class="home-list">${keys.map((k) => row(k)).join("")}</div><button class="home-big" data-start>Begin</button>${kind === "home" && !pool ? `<div class="home-links"><button data-all>Alle oefeningen</button><button data-stretch>Even rekken</button><button data-learn>Leer de oefeningen</button></div>` : ""}`
        : `<p>${esc(why)}</p>${kind === "home" && !pool ? `<button class="home-big" data-learn>Leer de oefeningen</button><div class="home-links"><button data-stretch>Even rekken</button><button data-all>Alle oefeningen</button></div>` : ""}`;
    } else if (view === "one") {
      const e = ALL[one], fav = was.prefs.fav.includes(one), inPlan = from === "today" && HOME[one] && kind === "home", ok = STRETCH[one] || may(one, body);
      top.innerHTML = `<div class="home-head">${back()}<button data-fav aria-pressed="${fav}" aria-label="Favoriet">${fav ? "★" : "☆"}</button></div>`; show(one);
      main.innerHTML = `<div class="fig-text"><div><h3>${esc(e.name)}</h3><p class="fig-sub">${esc(e.goal)}</p></div>
        ${ok ? "" : `<div class="fig-fit no"><b>Nu liever niet</b><span>Je hebt spierpijn of je hebt je benen binnenkort nodig.</span></div>`}
        <p><b class="fig-red">${e.stretch ? "Rekt" : "Vooral"}</b> ${esc(words(one, true))}${words(one, false) ? `<br><b class="fig-pink">Ook</b> ${esc(words(one, false))}` : ""}</p>
        <p class="fig-sub">${esc([cap(e.dose) + (e.sides && !/per kant/.test(e.dose) ? " per kant" : ""), e.gear.length ? `Nodig: ${e.gear.join(" en ")}` : ""].filter(Boolean).join(". "))}</p>
        ${e.gear.filter((g) => BUY.includes(g)).map((g) => `<div class="home-links"><button data-own="${g}" aria-pressed="${!!was.prefs.gear?.includes(g)}">${was.prefs.gear?.includes(g) ? "✓ " : ""}Ik heb ${g === "optrekstang" ? "een optrekstang" : g}</button></div>`).join("")}
        ${inPlan ? `<button class="home-big" data-swap>Wissel deze</button>` : ""}
        ${HOME[one] ? `<div class="home-links"><button data-step="easy">Makkelijker</button><button data-step="hard">Zwaarder</button></div>` : ""}${say ? `<p class="home-say" role="status">${esc(say)}</p>` : ""}
        <ol>${e.how.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><div><h4>Let op</h4><ul>${e.wrong.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div><p class="fig-sub">Stop bij scherpe pijn.</p></div>`;
    } else if (view === "learn") {
      const k = course[lesson], e = ALL[k], sore = hurts(k, body).map((m) => MUSCLE[m]); top.innerHTML = back(); show(k);
      main.innerHTML = `<div class="fig-text"><div><h3>${esc(e.name)}</h3><p class="fig-sub">${esc(e.goal)}</p></div>
        ${sore.length ? `<div class="fig-fit no"><b>Alleen kijken</b><span>Je hebt spierpijn in je ${esc(sore.join(" en "))}. Doe deze nu niet mee.</span></div>` : ""}
        <p><b class="fig-red">${e.stretch ? "Rekt" : "Vooral"}</b> ${esc(words(k, true))}${words(k, false) ? `<br><b class="fig-pink">Ook</b> ${esc(words(k, false))}` : ""}</p>
        <ol>${e.how.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><div><h4>Let op</h4><ul>${e.wrong.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>
        <p class="fig-sub">Kijk rustig mee. Dit telt niet als training.</p></div>
        <div class="home-next"><button class="home-big" data-next>${lesson + 1 < course.length ? "Volgende" : "Klaar"}</button></div>${lesson ? `<div class="home-links"><button data-prev>Vorige</button></div>` : ""}`;
    } else if (view === "all") {
      const set = find.kind === "home" ? HOME : STRETCH, muscles = Object.keys(MUSCLE).filter((m) => Object.values(set).some((e) => e.use[m] >= .8)), gear = GEAR.filter((g) => Object.keys(set).some((k) => needs(k).includes(g)));
      top.innerHTML = `${back()}${seg("Soort", [["home", "Trainen"], ["stretch", "Rekken"]], find.kind)}<input type="search" placeholder="Zoek een oefening" aria-label="Zoek een oefening" value="${esc(find.text)}">
        <div class="home-filters"><select data-f="muscle" aria-label="Spier"><option value="">Spier</option>${muscles.map((m) => `<option value="${m}" ${find.muscle === m ? "selected" : ""}>${cap(MUSCLE[m])}</option>`).join("")}</select>
        <select data-f="gear" aria-label="Spullen"><option value="">Spullen</option><option value="-" ${find.gear === "-" ? "selected" : ""}>Zonder spullen</option>${gear.map((g) => `<option ${find.gear === g ? "selected" : ""}>${g}</option>`).join("")}</select>
        <select data-f="min" aria-label="Tijd">${(find.kind === "home" ? [5, 10, 20, 30] : [5, 10]).map((m) => `<option value="${m}" ${m === minutes ? "selected" : ""}>${m} min</option>`).join("")}</select></div>`;
      list();
    } else if (view === "done") {
      top.innerHTML = ""; main.innerHTML = `<div class="fig-text"><div><h3>Goed gedaan</h3><p class="fig-sub">${spent} ${spent === 1 ? "minuut" : "minuten"} ${kind === "home" ? `getraind. ${spent <= 10 ? "Dat houdt je op peil." : "Je spieren worden sterker in de rust hierna."}` : "gerekt."}</p></div>
        ${kind === "home" ? `<p>Hoe zwaar was het? Dan past de volgende keer beter.</p><div class="home-list">${did.map((k) => `<div class="home-rate"><b>${esc(ALL[k].name)}</b><div class="home-seg" role="group" aria-label="${esc(ALL[k].name)}">${[["light", "Te licht"], ["", "Goed"], ["heavy", "Te zwaar"]].map(([v, n]) => `<button data-rate="${k}" data-v="${v}" aria-pressed="${(marks[k] || "") === v}">${n}</button>`).join("")}</div></div>`).join("")}</div>` : ""}
        <button class="home-big" data-save>Opslaan</button><div class="home-links"><button data-drop>Niet bewaren</button></div></div>`;
    } else if (view === "saved") {
      top.innerHTML = ""; show("childPose"); main.innerHTML = `<div class="fig-text"><h3>Klaar voor vandaag</h3><p>Rek nog even na, met de spieren die je net gebruikte.</p><button class="home-big" data-after>Nog 5 minuten rekken</button><div class="home-links"><button data-home>Klaar</button></div></div>`;
    } else if (view === "play") drawPlay();
  }
  const fits = () => { const t = find.text.trim().toLowerCase(), set = find.kind === "home" ? HOME : STRETCH; return Object.keys(set).filter((k) => (!t || `${set[k].name} ${set[k].goal} ${words(k, true)}`.toLowerCase().includes(t)) && (!find.muscle || set[k].use[find.muscle] >= .8) && (!find.gear || (find.gear === "-" ? !needs(k).length : needs(k).includes(find.gear)))).sort((a, b) => was.prefs.fav.includes(b) - was.prefs.fav.includes(a)); };
  function list() {
    const l = fits(), on = find.text.trim() || find.muscle || find.gear;
    main.innerHTML = `${on && l.length ? `<button class="home-big" data-pool>Train ${minutes} minuten hiermee</button>`.replace("Train", find.kind === "home" ? "Train" : "Rek") : ""}<p class="fig-sub" role="status">${l.length} ${l.length === 1 ? "oefening" : "oefeningen"}</p><div class="home-list">${rows(l)}</div>`;
  }
  /** Vormen van dezelfde beweging staan achter één regel. Zoek je op naam, dan zie je ze los. */
  function rows(l) {
    const one = (k) => row(k, HOME[k] && !may(k, body) ? "Nu liever niet" : find.muscle || open ? cap(needs(k).join(" en ") || "zonder spullen") : ""), order = Object.keys(MUSCLE), first = (k) => order.indexOf(Object.keys(ALL[k].use)[0]), sets = new Map();
    [...l].sort((a, b) => (find.muscle ? 0 : was.prefs.fav.includes(b) - was.prefs.fav.includes(a) || first(a) - first(b))).forEach((k) => sets.set(family(k), [...(sets.get(family(k)) || []), k]));
    return [...sets].map(([name, keys]) => {
      if (keys.length === 1 || find.text.trim() || find.kind !== "home") return keys.map(one).join("");
      const on = open === name, star = keys.some((k) => was.prefs.fav.includes(k));
      return `<button class="home-row home-group" data-group="${esc(name)}" aria-expanded="${on}"><b>${esc(name)}</b><span>${keys.length} vormen</span>${star ? `<i aria-label="Favoriet">★</i>` : ""}</button>${on ? `<div class="home-forms">${keys.map(one).join("")}</div>` : ""}`;
    }).join("");
  }

  // ---------- meedoen op de klok ----------
  const beep = (high) => { try { const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime; o.frequency.value = high ? 880 : 523; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .26); } catch { /* geen geluid is ook goed */ } navigator.vibrate?.(high ? 180 : 80); };
  function start() {
    try { sound ??= new AudioContext(); sound.resume(); } catch { /* zonder geluid */ }
    play = { steps: timeline(keys, minutes, body), at: 0, left: 0, last: performance.now(), on: true, active: 0, seen: new Set() }; play.left = play.steps[0].sec; did = []; marks = {}; tools.awake?.(true); playing = !matchMedia("(prefers-reduced-motion: reduce)").matches; fig?.set({ playing }); go("play"); clearInterval(timer); timer = setInterval(tick, 200);
  }
  function tick() {
    if (!play) return; const now = performance.now(), dt = (now - play.last) / 1000; play.last = now; if (!play.on) return;
    // Was het scherm even uit, dan staat de klok stil in plaats van stappen over te slaan.
    if (dt > 5) return hold(false);
    play.left -= dt; play.active += dt; const s = play.steps[play.at]; if (s.kind === "work" || s.kind === "hold") play.seen.add(s.k);
    if (play.left <= 0) next(); else clock();
  }
  function next() {
    play.at++; if (play.at >= play.steps.length) return finish();
    const s = play.steps[play.at]; play.left = s.sec; beep(s.kind !== "rest"); drawPlay();
  }
  const hold = (on) => { play.on = on; play.last = performance.now(); fig?.set({ playing: on && playing }); drawPlay(); };
  function finish() {
    clearInterval(timer); spent = Math.max(1, Math.round(play.active / 60)); did = keys.filter((k) => play.seen.has(k)); const enough = did.length && play.active >= 60; play = null; tools.awake?.(false); fig?.set({ playing });
    go(enough ? "done" : "today");
  }
  const clock = () => { const c = $("[data-clock]"), n = String(Math.ceil(play.left)); if (c && c.textContent !== n) c.textContent = n; const b = $("[data-bar]"); if (b) b.style.transform = `scaleX(${1 - play.left / play.steps[play.at].sec})`; };
  function drawPlay() {
    const s = play.steps[play.at], e = ALL[s.k], rest = s.kind === "rest", after = play.steps.slice(play.at + 1).find((n) => n.kind !== "rest" && n.k !== s.k); show(s.k, s.side || 0);
    top.innerHTML = "";
    main.innerHTML = `<div class="home-play"><div class="home-clock ${rest ? "rest" : ""}"><b data-clock role="timer">${Math.ceil(play.left)}</b><i data-bar></i></div>
      <h3 aria-live="polite">${rest ? (s.round ? "Rust. Straks: " : "Straks: ") : ""}${esc(e.name)}</h3><p class="fig-sub">${esc(rest ? e.how[0] : [s.kind === "warm" ? "Losmaken" : s.round ? `Ronde ${s.round} van ${s.of}` : "", s.side != null ? (s.side ? "Andere kant" : "Eerste kant") : "", after ? `Daarna ${ALL[after.k].name.toLowerCase()}` : "Dit is de laatste"].filter(Boolean).join(" · "))}</p>
      <button class="home-big" data-hold>${play.on ? "Pauze" : "Ga verder"}</button><div class="home-links"><button data-skip>Sla over</button><button data-stop>Stop</button></div></div>`; clock();
  }

  const goBack = () => {
    if (view === "play") { finish(); return true; }
    if (view === "one") { go(from); return true; }
    if (view === "all" || view === "learn") { go("today"); return true; }
    if (view === "done" || view === "saved") { reset(); return true; }
    if (pool) { pool = null; const to = "all"; kind = "home"; minutes = Math.max(5, minutes); choose(); go(to); return true; }
    if (kind === "stretch") { reset(); return true; }
    return false;
  };
  const reset = () => { kind = "home"; pool = null; did = []; touched = false; choose(); go("today"); };
  root.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b || !root.contains(b)) return; const d = b.dataset;
    if (d.view != null) return fig?.set({ view: [+d.view, .08] });
    if ("play" in d) { playing = !playing; fig?.set({ playing }); b.textContent = playing ? "Pauze" : "Speel af"; return; }
    if ("back" in d) return goBack();
    if (d.min) { minutes = +d.min; choose(); return draw(); }
    if (d.kind) { open = ""; find = { ...find, kind: d.kind, muscle: "", gear: "" }; if (d.kind === "stretch" && minutes > 10) minutes = 10; return draw(); }
    if (d.one) { from = view; one = d.one; return go("one"); }
    if ("all" in d) return go("all");
    if ("stretch" in d) { kind = "stretch"; pool = null; minutes = Math.min(10, minutes); choose(); return go("today"); }
    if ("pool" in d) { pool = fits(); kind = find.kind; choose(); return go("today"); }
    if ("fav" in d) { was.prefs.fav = was.prefs.fav.includes(one) ? was.prefs.fav.filter((k) => k !== one) : [...was.prefs.fav, one]; keep(); return draw(); }
    if (d.own) { const g = was.prefs.gear || []; was.prefs.gear = g.includes(d.own) ? g.filter((o) => o !== d.own) : [...g, d.own]; keep(); return draw(); }
    if (d.group) { open = open === d.group ? "" : d.group; list(); return main.querySelector(`[data-group="${d.group}"]`)?.focus({ preventScroll: true }); }
    if ("swap" in d) { const to = swap(one, keys, body, { history: was.strength, prefs: was.prefs, tried, pool, gear: pool ? find.gear : "" }); if (!to) { say = "Er is nu geen andere oefening die past bij je lijf."; return draw(); } tried.push(one); return replace(to); }
    if (d.step) {
      const to = step(one, d.step, body, was.prefs), text = HOME[one][d.step]; if (from === "today" && kind === "home") mark(one, d.step === "hard" ? "light" : "heavy");
      const same = from === "today" && HOME[text] && keys.find((k) => k !== one && family(k) === family(text));
      if (to && !same) return from === "today" ? replace(to) : ((one = to), go("one"));
      say = HOME[text] ? (same ? `${HOME[same].name} lijkt daar te veel op en staat al in je training.` : !have(text, was.prefs) ? `Voor ${HOME[text].name.toLowerCase()} heb je ${needs(text).join(" en ")} nodig.` : `${HOME[text].name} past nu niet bij je lijf.`) : text; return draw();
    }
    if ("learn" in d) return learn();
    if ("next" in d) { try { localStorage.setItem("lifeos-learn", JSON.stringify([...new Set([...known(), course[lesson]])])); } catch { /* geen opslag */ } if (++lesson < course.length) return go("learn"); return go("today"); }
    if ("prev" in d) { lesson--; return go("learn"); }
    if ("start" in d) return start();
    if ("hold" in d) return hold(!play.on);
    if ("skip" in d) { const k = play.steps[play.at].k; while (play.steps[play.at + 1]?.k === k && play.steps[play.at].kind !== "rest") play.at++; return next(); }
    if ("stop" in d) return finish();
    if (d.rate) { marks[d.rate] = d.v; mark(d.rate, d.v); return draw(); }
    if ("save" in d) {
      const at = new Date().toISOString(), text = note(did, was.prefs); tools.save({ keys: did, minutes: spent, muscles: trained(did), notes: text, stretch: kind === "stretch" });
      body = { ...body, workouts: [...(body.workouts || []), { start_at: at, notes: text }] }; was = read(); return kind === "home" ? go("saved") : reset();
    }
    if ("drop" in d) return reset();
    if ("after" in d) { kind = "stretch"; pool = null; minutes = 5; choose(); return go("today"); }
    if ("home" in d) return reset();
  });
  const replace = (to) => { keys = keys.map((k) => (k === one ? to : k)); one = to; touched = true; go("one"); };
  root.addEventListener("input", (ev) => { if (ev.target.type === "search") { find.text = ev.target.value; list(); } });
  root.addEventListener("change", (ev) => { const f = ev.target.dataset.f; if (f === "min") minutes = +ev.target.value; else if (f) open = "", find[f] = ev.target.value; if (f) list(); });
  const hidden = () => { if (document.hidden && play?.on) hold(false); };
  document.addEventListener("visibilitychange", hidden);
  fig?.set({ playing, fit: body.fit }); choose(); draw();
  return {
    root, back: goBack, figure: fig, get view() { return view; },
    /** Nieuwe gegevens. Wat je aan het doen bent blijft staan. */
    update(n) { const saved = body.workouts || []; body = { ...n, workouts: [...(n.workouts || []), ...saved.filter((w) => !(n.workouts || []).some((o) => o.notes === w.notes))] }; was = read(); fig?.set({ fit: body.fit }); if (view === "today" && kind === "home" && !pool && !touched) { const old = keys.join(); choose(); if (old !== keys.join()) draw(); } },
    /** Opnieuw geopend, met de tijd die je koos. */
    open(min, to = "today") {
      if (view === "play" || view === "done") return;
      kind = "home"; pool = null; touched = false; if (min) minutes = [5, 10, 20, 30].reduce((a, b) => (Math.abs(b - min) < Math.abs(a - min) ? b : a));
      if (to === "stretch") { kind = "stretch"; minutes = Math.min(10, minutes); } choose(); if (to === "learn") return learn(); go(to === "all" ? "all" : "today");
    },
    leave() { if (play?.on) hold(false); tools.awake?.(false); },
    destroy() { clearInterval(timer); document.removeEventListener("visibilitychange", hidden); fig?.destroy(); },
  };
}
