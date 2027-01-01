// Welke oefeningen je nu krijgt. Vaste regels, geen AI. Zelfde uitkomst op telefoon en computer, want alles volgt uit wat je deed.
import { ALL, BUY, HOME, STRETCH, family } from "./home-exercises.js";
const MOVES = ["hip", "core", "knee", "push", "pull"], LEGS = ["quads", "hamstrings", "glutes", "calves"];
const main = (k) => Object.keys(ALL[k].use).filter((m) => ALL[k].use[m] >= .8), touch = (k) => Object.keys(ALL[k].use), days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Heb je de spullen? Alleen wat je vaak moet kopen telt; [now] is wat je nu zelf koos. */
export const have = (k, prefs = {}, now = "") => ALL[k].gear.every((g) => !BUY.includes(g) || g === now || prefs.gear?.includes(g));
/** Steeds hetzelfde "toeval" bij dezelfde dag en oefening. */
const luck = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** Hoeveel oefeningen en rondes in deze tijd; work en rest in seconden, warm is losmaken vooraf. */
export function shape(minutes) {
  if (minutes <= 5) return { count: 2, rounds: 2, work: 40, rest: 20, warm: 1 };
  if (minutes <= 10) return { count: 3, rounds: 3, work: 40, rest: 20, warm: 1 };
  if (minutes <= 20) return { count: 5, rounds: 3, work: 40, rest: 20, warm: 3 };
  if (minutes <= 30) return { count: 6, rounds: 4, work: 40, rest: 20, warm: 3 };
  return { count: 7, rounds: Math.min(6, Math.floor((minutes - 5) / 7)), work: 40, rest: 20, warm: 4 };
}

/**
 * Mag deze oefening nu? x: { status: [{ key, sore, ready }], legsSoon, late, today }.
 * Flinke spierpijn: nooit. Beetje: liever niet als hoofdspier. Morgen je benen nodig: alleen lichte oefeningen voor je benen. Sprongen niet met spierpijn in je benen en niet laat.
 */
export function may(k, x) {
  const e = ALL[k], sore = (m) => (x.status || []).find((s) => s.key === m)?.sore || 0, list = touch(k);
  if (list.some((m) => sore(m) >= 2) || main(k).some((m) => sore(m) === 1)) return false;
  // De binnenkant van je been en je heup staan niet in de spierpijnlijst; die horen bij je benen.
  if (list.some((m) => ["inner", "hip"].includes(m)) && ["quads", "hamstrings"].some((m) => sore(m) >= 2)) return false;
  if (e.lowBack && sore("back")) return false;
  if (e.jump && (x.late || x.legsSoon || LEGS.some((m) => sore(m)))) return false;
  return !(x.legsSoon && !e.light && main(k).some((m) => [...LEGS, "inner"].includes(m)));
}

/** De stand per oefening uit je geschiedenis: hoeveel trainingen geleden (0 = de vorige). history: [{ day, keys }], oud naar nieuw. */
const ago = (k, history) => { for (let i = history.length - 1; i >= 0; i--) if (history[i].keys.includes(k)) return history.length - 1 - i; return Infinity; };

/**
 * Kiest een training. prefs: { fav: [], light: [], heavy: [], gear: [] } (te licht, te zwaar, wat je in huis hebt). pool: alleen hieruit (bij filteren). gear: de spullen waar je op filtert. skip: deze nu niet.
 * Er zitten nooit twee vormen van dezelfde beweging in één training (family).
 * Geeft { keys, why }. why is gevuld als rust beter is.
 */
export function pick(x, minutes, { history = [], prefs = {}, pool = null, gear = "", skip = [] } = {}) {
  // Doet bijna alles flink pijn, dan is een losse oefening voor je armen ook geen goed idee.
  if (!pool && (x.status || []).filter((s) => s.sore >= 2).length >= 6) return { keys: [], why: "Je spieren hebben rust nodig. Een wandeling of even rekken is genoeg." };
  const n = shape(minutes).count, out = [], seed = `${x.today}|${history.length}`, left = Object.keys(HOME).filter((k) => (!pool || pool.includes(k)) && !skip.includes(k) && have(k, prefs, gear) && may(k, x) && (pool || history.length >= 3 || !HOME[k].tough)), marked = new Set([...(prefs.light || []), ...(prefs.heavy || [])]);
  const moveAgo = (m) => { for (let i = history.length - 1; i >= 0; i--) if (history[i].keys.some((k) => HOME[k]?.move === m)) return history.length - 1 - i; return 99; };
  const twice = (k) => out.some((o) => family(o) === family(k)), famAgo = (k) => { for (let i = history.length - 1; i >= 0; i--) if (history[i].keys.some((o) => family(o) === family(k))) return history.length - 1 - i; return 99; };
  // Heup en romp zitten in elke training, daarna wat het langst geleden is.
  const order = [...MOVES.slice(0, 2), ...MOVES.slice(2).sort((a, b) => moveAgo(b) - moveAgo(a) || luck(seed + b) - luck(seed + a))];
  const bladeDue = !history.some((h) => days(h.day, x.today) < 6 && h.keys.some((k) => HOME[k]?.blade));
  const best = (list) => {
    const fresh = list.filter((k) => ago(k, history) >= 2), from = fresh.length ? fresh : pool ? list : [], okay = from.filter((k) => !marked.has(k)), use = okay.length ? okay : from;
    // Steeds iets anders voor dezelfde spieren: wat al gekozen is telt mee.
    const same = (k) => out.filter((o) => main(o)[0] === main(k)[0]).length, score = (k) => Math.min(8, ago(k, history)) * (prefs.fav?.includes(k) ? 1.6 : 1) + 3 * luck(seed + k) + Math.min(3, famAgo(k)) - 4 * same(k) - 3 * main(k).filter((o) => (x.status || []).find((s) => s.key === o)?.ready === false).length;
    return use.sort((a, b) => score(b) - score(a))[0];
  };
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const m = order[i % order.length], list = left.filter((k) => HOME[k].move === m && !twice(k)); if (!list.length) continue;
    // Elke beweging heeft een vaste oefening die ongeveer elke vierde keer terugkomt, zodat je ziet dat je sterker wordt.
    let fixed = list.find((k) => HOME[k].fixed); if (fixed && marked.has(fixed)) { const next = HOME[fixed][prefs.light?.includes(fixed) ? "hard" : "easy"]; fixed = list.includes(next) ? next : null; }
    const since = fixed ? ago(fixed, history) : 0, due = i < order.length && !pool && fixed && (since === 3 || (since > 3 && since < Infinity) || (since === Infinity && history.length >= 1 + MOVES.indexOf(m) % 4)); // elke beweging op een ander moment, anders komt steeds dezelfde combinatie terug
    const blades = m === "pull" && bladeDue ? list.filter((k) => HOME[k].blade) : [];
    const k = blades.length ? best(blades) || best(list) : due ? fixed : best(list);
    if (k) out.push(k);
  }
  // Precies dezelfde training als kortgeleden: wissel de laatste, tot het klopt.
  const name = (l) => [...l].sort().join(), before = new Set(history.slice(-9).map((h) => name(h.keys)));
  if (!pool && before.has(name(out))) for (const k of left.filter((o) => HOME[o].move === HOME[out.at(-1)].move && !out.slice(0, -1).some((q) => family(q) === family(o)) && o !== out.at(-1) && ago(o, history) >= 2)) if (!before.has(name([...out.slice(0, -1), k]))) { out[out.length - 1] = k; break; }
  if (pool ? out.length : out.length >= 2 && new Set(out.map((k) => HOME[k].move)).size >= 2) return { keys: out, why: "" };
  return { keys: [], why: pool ? "Deze oefeningen passen nu niet bij je lijf. Kies een andere spier." : "Je spieren hebben rust nodig. Een wandeling of even rekken is genoeg." };
}

/** Een andere oefening voor dezelfde beweging. now: wat er nu staat; daar komt geen tweede vorm van bij. */
export function swap(k, now, x, { history = [], prefs = {}, tried = [], pool = null, gear = "" } = {}) {
  const same = Object.keys(HOME).filter((o) => o !== k && HOME[o].move === HOME[k].move && !now.some((q) => q === o || (q !== k && family(q) === family(o))) && (!pool || pool.includes(o)) && have(o, prefs, gear) && may(o, x)), fresh = same.filter((o) => !tried.includes(o)), list = fresh.length ? fresh : same, marked = [...(prefs.light || []), ...(prefs.heavy || [])], seed = `${x.today}|${tried.length}`;
  return list.sort((a, b) => marked.includes(a) - marked.includes(b) || (ago(a, history) < 2) - (ago(b, history) < 2) || (family(a) === family(k)) - (family(b) === family(k)) || (main(b)[0] === main(k)[0]) - (main(a)[0] === main(k)[0]) || luck(seed + a) - luck(seed + b))[0] || null;
}
/** Eén stap lichter of zwaarder; null als er alleen een tip is of als het nu niet past. */
export const step = (k, way, x, prefs) => { const to = ALL[k][way]; return HOME[to] && may(to, x) && have(to, prefs) ? to : null; };

/** Losmaken vooraf, passend bij wat je gaat doen. */
export function warmup(keys, count, x) {
  const need = new Set(keys.flatMap(touch)), seed = `${x.today}|warm`, hurt = (k) => touch(k).some((m) => (x.status || []).find((s) => s.key === m)?.sore >= 2);
  return Object.keys(STRETCH).filter((k) => STRETCH[k].loose && !hurt(k)).sort((a, b) => touch(b).filter((m) => need.has(m)).length - touch(a).filter((m) => need.has(m)).length || luck(seed + a) - luck(seed + b)).slice(0, count);
}
/** Even rekken: elke keer een andere mix, met wat je net trainde voorop. Flinke spierpijn slaan we over. 30 seconden per houding of per kant. */
export function stretches(minutes, x, { history = [], after = [], pool = null } = {}) {
  const seed = `${x.today}|${history.length}|rek`, used = new Set(after.flatMap(main)), sore = (k) => touch(k).some((m) => (x.status || []).find((s) => s.key === m)?.sore >= 2), out = []; let left = minutes * 60; const times = {};
  const list = Object.keys(STRETCH).filter((k) => !STRETCH[k].loose && (!pool || pool.includes(k)) && !sore(k)), score = (k) => (used.has(main(k)[0]) ? 6 : 0) + Math.min(6, ago(k, history)) + 3 * luck(seed + k) - 5 * out.filter((o) => main(o)[0] === main(k)[0]).length;
  while (left >= 30) {
    // Niet langer dan een minuut per spier per kant.
    const k = list.filter((o) => !out.includes(o) && (times[main(o)[0]] || 0) < 2 && (STRETCH[o].sides ? 70 : 35) <= left + 5).sort((a, b) => score(b) - score(a))[0]; if (!k) break;
    out.push(k); times[main(k)[0]] = (times[main(k)[0]] || 0) + 1; left -= STRETCH[k].sides ? 70 : 35;
  }
  return out;
}

const hurts = (k, x) => touch(k).filter((m) => (x.status || []).find((s) => s.key === (m === "inner" || m === "hip" ? "quads" : m))?.sore);
/** Leren: alles één keer langs, zonder iets te hoeven. Eerst wat geen pijnlijke spier raakt en wat rustig is, steeds een andere beweging, met na elke vijf een rekoefening. */
export function lessons(x) {
  const order = (set) => Object.keys(set).sort((a, b) => !!hurts(a, x).length - !!hurts(b, x).length), rank = (k) => (HOME[k].jump ? 3 : HOME[k].tough ? 2 : HOME[k].fixed ? 0 : 1), stretch = order(STRETCH), out = [];
  for (const sore of [false, true]) { const groups = MOVES.map((m) => Object.keys(HOME).filter((k) => HOME[k].move === m && !!hurts(k, x).length === sore).sort((a, b) => rank(a) - rank(b)));
    while (groups.some((g) => g.length)) { groups.forEach((g) => { if (g.length) out.push(g.shift()); }); const s = stretch[0]; if (s && !!hurts(s, x).length === sore) out.push(stretch.shift()); }
    while (stretch.length && !!hurts(stretch[0], x).length === sore) out.push(stretch.shift()); }
  return out;
}
export { hurts };

// ---------- bewaren als leesbare notitie bij je training ----------
const byName = Object.fromEntries(Object.entries(ALL).map(([k, e]) => [e.name.toLowerCase(), k])), names = (l) => l.map((k) => ALL[k].name).join("; "), keysOf = (s) => s.split(";").map((n) => byName[n.trim().toLowerCase()]).filter(Boolean);
const LINES = { keys: "Oefeningen", fav: "Favoriet", light: "Te licht", heavy: "Te zwaar", gear: "Heb ik" };
export const note = (keys, prefs = {}) => [["keys", keys], ...["fav", "light", "heavy", "gear"].map((p) => [p, prefs[p] || []])].filter(([p, l]) => p === "keys" || l.length).map(([p, l]) => `${LINES[p]}: ${p === "gear" ? l.join("; ") : names(l)}`).join("\n");
/** Leest een notitie terug, of null als er geen oefeningen in staan. */
export function read(text) {
  const line = (p) => new RegExp(`^${LINES[p]}: (.*)$`, "m").exec(text || "")?.[1] || "", get = (p) => keysOf(line(p)), keys = get("keys");
  return keys.length ? { keys, prefs: { fav: get("fav"), light: get("light"), heavy: get("heavy"), gear: line("gear").split("; ").filter((g) => BUY.includes(g)) } } : null;
}
/** Van bewaarde trainingen [{ start_at, notes }] naar geschiedenis en voorkeuren. Rekken staat apart. */
export function past(workouts) {
  const all = workouts.map((w) => ({ day: w.start_at.slice(0, 10), at: w.start_at, ...read(w.notes) })).filter((w) => w.keys).sort((a, b) => (a.at < b.at ? -1 : 1)), last = all.at(-1);
  return { strength: all.filter((w) => w.keys.some((k) => HOME[k])).map(({ day, keys }) => ({ day, keys })), stretch: all.filter((w) => w.keys.some((k) => STRETCH[k] && !STRETCH[k].loose)).map(({ day, keys }) => ({ day, keys })), prefs: last?.prefs || { fav: [], light: [], heavy: [], gear: [] }, at: last?.at || "" };
}
/** Welke spieren je echt trainde, voor het herstel. De plekken zonder eigen spiergroep tellen bij een buur. */
export const trained = (keys) => [...new Set(keys.filter((k) => HOME[k]).flatMap(main).filter((m) => !["inner", "hip", "neck"].includes(m)))];
