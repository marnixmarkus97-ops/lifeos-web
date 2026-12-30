// Spieren, herstel en wat vandaag slim is. Gelijk aan Muscles.kt in de Android-app; web/test/training.json bewaakt dat beide hetzelfde zeggen.
import { addDays } from "./home.js";

export const MUSCLES = { quads: "bovenbenen voor", hamstrings: "bovenbenen achter", glutes: "billen", calves: "kuiten", chest: "borst", back: "rug", shoulders: "schouders", arms: "armen", core: "buik en romp" };
export const SORE = ["Geen", "Beetje", "Flink", "Heel erg"];
const LEGS = ["quads", "hamstrings", "glutes", "calves"];
/** Bij gelijke stand eerst wat een sporter het vaakst laat liggen. */
export const PICK = ["back", "core", "glutes", "chest", "hamstrings", "shoulders", "quads", "arms", "calves"];
/** Hoeveel een sport van elke spiergroep vraagt, van 0 tot 1. */
const SHARE = {
  running: { calves: 1, quads: .8, hamstrings: .8, glutes: .6, core: .3 },
  cycling: { quads: 1, glutes: .8, hamstrings: .6, calves: .5, core: .2 },
  swimming: { back: 1, shoulders: 1, arms: .8, core: .6, chest: .5, quads: .3 },
  hockey: { quads: 1, hamstrings: 1, glutes: .8, calves: .8, core: .6, back: .4 },
  football: { quads: 1, hamstrings: 1, glutes: .8, calves: .8, core: .4 },
  tennis: { shoulders: .8, arms: .6, quads: .8, calves: .8, core: .6 },
  // Krachttraining zonder spiergroepen erbij: we weten niet wat, dus alles een beetje.
  fitness: Object.fromEntries(Object.keys(MUSCLES).map((m) => [m, .6])),
};
const MAIN = .6; // vanaf hier leunt de sport op die spier
export const EXERCISE = { quads: "squat", hamstrings: "Roemeense deadlift", glutes: "hip thrust", calves: "kuitheffen", chest: "opdrukken", back: "roeien", shoulders: "schouderdrukken", arms: "biceps curl en dips", core: "plank" };

const sharesOf = (w) => (w.muscles?.length ? Object.fromEntries(w.muscles.map((m) => [m, 1])) : SHARE[w.sport] || {});
const restDays = (load) => (load < 60 ? 0 : load < 150 ? 1 : load <= 350 ? 2 : 3);
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
/** Hoe rood een spier op het mannetje is, van 0 tot 1: zwaarder is feller, en het vervaagt tot hij hersteld is. */
export const redness = (load, days) => (load < 30 || (days > 0 && days >= restDays(load)) ? 0 : Math.min(1, .25 + load / 450) * (1 - days / (restDays(load) + 1)));
const later = (a, b) => (!a || (b && b > a) ? b : a);

/**
 * Een meting die per ongeluk liep. Geldt alleen voor metingen van horloge of telefoon; wat je zelf invoert telt altijd. Gelijk aan Muscles.kt.
 * Korter dan 5 minuten is nooit een training. Fietsen onder 1 km en hardlopen onder een halve kilometer ook niet.
 * Zonder afstand kan het een hometrainer of loopband zijn: dan telt het vanaf 10 minuten. Zwemmen, kracht en teamsport hebben geen afstand nodig.
 */
export function isMisfire({ sport, duration_min, distance_m, origin }) {
  if (origin === "manual") return false;
  const min = duration_min || 0, least = { cycling: 1000, running: 500 }[sport], far = +distance_m || 0;
  return min < 5 || (!!least && (far > 0 ? far < least : min < 10));
}

/** Je lijf in één regel. Gelijk aan Muscles.kt. */
export function bodyLine(status) {
  const sore = status.filter((s) => s.sore).map((s) => s.key), busy = status.filter((s) => !s.sore && !s.ready).map((s) => s.key);
  return [sore.length && `Spierpijn: ${muscleNames(sore)}.`, busy.length && `Herstelt nog: ${muscleNames(busy)}.`].filter(Boolean).join(" ") || "Al je spieren zijn hersteld.";
}
/** Hoe zwaar je een training vond, in één woord. Gelijk aan Muscles.kt. */
export const effortWord = (rpe) => (rpe <= 3 ? "Licht" : rpe <= 6 ? "Gemiddeld" : rpe <= 8 ? "Zwaar" : "Heel zwaar");
/** Haalt vaktaal uit de naam van een training: "Rustig lopen (30 min, RPE 4-5)" wordt "Rustig lopen (30 min)". Gelijk aan Muscles.kt. */
export const plainTitle = (t) => t.replace(/,?\s*\bRPE\s*\d+(\s*[-–]\s*\d+)?,?/gi, "").replaceAll("( ", "(").replace(/\s*\(\s*\)/g, "").trim();
/** Zwaarder of lichter dan normaal: deze week tegen het gemiddelde van de vier weken ervoor. null = te weinig om iets te zeggen. */
export function loadRatio(done, today) {
  const monday = addDays(today, -((new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7));
  const week = (i) => { const a = addDays(monday, -7 * i), b = addDays(a, 7); return done.filter((w) => w.day >= a && w.day < b).reduce((n, w) => n + (w.minutes || 0) * (w.rpe || 0), 0); };
  const usual = (week(1) + week(2) + week(3) + week(4)) / 4;
  return usual < 150 ? null : week(0) / usual;
}

/** Per spiergroep: wanneer getraind, waarmee, hoe pijnlijk en vanaf welke dag hij weer kan. workouts: {day, sport, minutes, rpe, muscles}; soreness: {day, muscle, level}. */
export function muscleStatus(workouts, soreness, today) {
  return Object.keys(MUSCLES).map((key) => {
    let last = null, by = null, loadedUntil = null, heat = 0;
    for (const w of workouts) {
      const share = sharesOf(w)[key] || 0;
      if (w.day > today || share < .3) continue;
      if (!last || w.day > last) { last = w.day; by = w.sport; }
      const load = share * (w.minutes || 0) * (w.rpe || 5);
      loadedUntil = later(loadedUntil, addDays(w.day, restDays(load)));
      heat = Math.max(heat, redness(load, daysBetween(w.day, today)));
    }
    const said = soreness.filter((s) => s.muscle === key && s.day <= today).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
    const soreUntil = said?.level ? addDays(said.day, said.level) : null, sore = soreUntil > today ? said.level : 0;
    const loaded = loadedUntil > today;
    return { key, last, by, sore, loaded, heat, readyOn: later(loaded ? loadedUntil : null, sore ? soreUntil : null) || today, ready: !sore && !loaded };
  });
}

const SPORTS = [["running", /hardlo|rennen|\bloop|\blopen|duurloop|interval/i], ["cycling", /fiets|wielren|spinning/i], ["swimming", /zwem/i], ["hockey", /hockey/i], ["fitness", /kracht|fitness|gym|sportschool|thuistraining/i]];
/** Welke sport hoort bij een afspraak? "Fietsen of zwemmen" geeft er twee. */
export const sportsIn = (title) => SPORTS.filter(([, r]) => r.test(title)).map(([s]) => s);
const NAMES = { running: "hardlopen", cycling: "fietsen", swimming: "zwemmen", hockey: "hockey", fitness: "krachttraining" };
export const list = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " en " + l.at(-1));
/** Samen zijn het gewoon je benen; dat leest prettiger. */
export const muscleNames = (keys) => { const legs = LEGS.filter((m) => keys.includes(m)); return list([...(legs.length > 2 ? ["benen"] : legs.map((m) => MUSCLES[m])), ...keys.filter((m) => !LEGS.includes(m)).map((m) => MUSCLES[m])]); };

const RANK = { go: 0, easy: 1, move: 2 };
function judgeSport(sport, status) {
  // Bij kracht kies je zelf je spieren: twee herstelde groepen is genoeg.
  if (sport === "fitness" && status.filter((s) => s.ready).length > 1) return { sport, call: "go", mine: [], sore: false, until: null };
  const mine = status.filter((s) => (SHARE[sport]?.[s.key] || 0) >= MAIN && !s.ready);
  const bad = mine.filter((s) => s.sore >= 2 || (s.sore && s.loaded));
  return { sport, call: bad.length ? "move" : mine.length ? "easy" : "go", mine: (bad.length ? bad : mine).map((s) => s.key), sore: mine.some((s) => s.sore), until: (bad.length ? bad : mine).reduce((d, s) => later(d, s.readyOn), null) };
}

/**
 * Kan deze geplande training vandaag? go = ja, easy = kort en rustig, move = beter op [until].
 * Staan er twee sporten in de titel, dan wint de sport die je lijf nu het best aankan.
 */
export function judge(title, status) {
  const all = sportsIn(title).map((s) => judgeSport(s, status)).sort((a, b) => RANK[a.call] - RANK[b.call]);
  if (!all.length) return null;
  const best = all[0], names = muscleNames(best.mine);
  const why = best.call === "go" ? (all.length > 1 && all.at(-1).call !== "go" ? `Kies ${NAMES[best.sport]}. Daarvoor ben je hersteld.` : "Je spieren zijn hersteld.")
    : best.call === "easy" ? `${best.sore ? `Je hebt nog wat spierpijn in je ${names}.` : `Je ${names} herstellen nog.`} Hou het bij 20 minuten, zo rustig dat je kunt praten.`
    : `Je hebt spierpijn in je ${names}. Rust helpt nu meer dan trainen.`;
  return { ...best, muscles: best.mine, why };
}

/**
 * Krachttraining naast je sport: twee keer per week, wat het langst niet aan de beurt was eerst, en geen benen vlak voor hardlopen of hockey.
 * nextTitles zijn de sportafspraken van vandaag en morgen.
 */
export function strengthAdvice(status, workouts, nextTitles, sleepMin, today) {
  if (sleepMin && sleepMin < 360) return { call: "rest", muscles: [], why: "Je sliep minder dan zes uur. Slaap eerst bij." };
  // Vijf of tien minuten thuis telt niet als een hele krachttraining.
  const week = workouts.filter((w) => w.sport === "fitness" && (w.minutes || 0) >= 20 && w.day > addDays(today, -7) && w.day <= today);
  if (week.some((w) => w.day === today)) return { call: "done", muscles: [], why: "Je deed vandaag al kracht." };
  if (week.length >= 2) return { call: "enough", muscles: [], why: "Al twee keer kracht deze week. Dat is genoeg naast je andere sport." };
  const legsSoon = nextTitles.some((t) => sportsIn(t).some((s) => ["running", "hockey", "cycling"].includes(s))), legsSore = status.some((s) => LEGS.includes(s.key) && s.sore), legsBusy = legsSoon || legsSore; // met zere benen ook geen andere beenoefening
  const swimSoon = nextTitles.some((t) => sportsIn(t).includes("swimming")), SWIM = ["back", "shoulders"];
  const strength = {};
  workouts.filter((w) => w.sport === "fitness" && w.day <= today).forEach((w) => Object.keys(sharesOf(w)).forEach((m) => { strength[m] = later(strength[m], w.day); }));
  const free = status.filter((s) => s.ready && !(legsBusy && LEGS.includes(s.key)) && !(swimSoon && SWIM.includes(s.key)))
    .map((s) => ({ key: s.key, at: strength[s.key] || "", i: PICK.indexOf(s.key) })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i)).slice(0, 4).map((x) => x.key);
  if (free.length < 2) return { call: "rest", muscles: [], why: "Bijna alles is nog aan het herstellen. Een wandeling is genoeg." };
  return { call: "train", muscles: free, why: `${legsSore ? "Je benen krijgen rust. " : legsSoon ? "Je benen heb je nodig voor je volgende training. " : ""}${swimSoon ? "Je schouders en rug bewaar je voor het zwemmen. " : ""}Doe 2 of 3 keer 8 tot 12: ${list(free.map((m) => EXERCISE[m]))}.` };
}

/** Eerste dag vanaf [from] waarop deze training past: zelfde tijd, niets eroverheen en geen andere sport. null = deze week niet. */
export function freeDay(event, from, events) {
  const start = new Date(event.starts_at), len = new Date(event.ends_at) - start, clock = start.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
  for (let i = 0; i < 6; i++) {
    const day = addDays(from, i), a = new Date(`${day}T${clock}:00`), b = new Date(+a + len);
    const clash = events.some((e) => e.id !== event.id && (e.all_day ? false : (new Date(e.starts_at) < b && new Date(e.ends_at) > a) || (sportsIn(e.title).length && dayOf(e.starts_at) === day)));
    if (!clash) return { day, starts_at: a.toISOString(), ends_at: b.toISOString() };
  }
  return null;
}
export const dayOf = (iso) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });

/** Alles voor het trainingskaartje en het trainingsscherm, uit de ruwe rijen. */
export function trainingDay({ workouts, soreness, sleep = [] }, events, today) {
  const sleepMin = sleep.filter((x) => x.duration_min >= 60 && dayOf(x.end_at) === today).reduce((n, x) => n + x.duration_min, 0);
  const done = workouts.filter((w) => w.kind !== "everyday" && w.sport !== "walking").map((w) => ({ id: w.id, origin: w.origin, day: dayOf(w.start_at), sport: w.sport, minutes: w.duration_min, rpe: w.perceived_effort, muscles: w.muscles }));
  const status = muscleStatus(done, soreness, today);
  const sport = events.filter((e) => !e.all_day && sportsIn(e.title).length);
  const planned = sport.filter((e) => dayOf(e.starts_at) === today).map((e) => {
    const did = done.some((w) => w.day === today && sportsIn(e.title).includes(w.sport)), verdict = did ? { call: "done", why: "Gedaan. De rest van de dag is herstel." } : judge(e.title, status);
    const fixed = e.important || /wedstrijd|match/i.test(e.title);
    if (fixed && verdict.call === "move") return { event: e, call: "easy", why: `${verdict.why} Deze staat vast: warm lang op en stop als het pijn doet.` };
    return { event: e, ...verdict, to: verdict.call === "move" ? freeDay(e, verdict.until, events) : null };
  });
  const soon = events.filter((e) => sport.includes(e) || (e.all_day && sportsIn(e.title).length)).filter((e) => { const d = dayOf(e.starts_at); return d === addDays(today, 1) || (d === today && !planned.some((p) => p.event.id === e.id && ["move", "done"].includes(p.call))); }).map((e) => e.title);
  // Waar je nu spierpijn van kunt hebben: de spieren van je laatste training, tot drie dagen terug.
  const latest = done.filter((w) => w.day >= addDays(today, -3) && w.day <= today).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const tender = latest ? Object.entries(sharesOf(latest)).filter(([, v]) => v >= MAIN).map(([m]) => m) : [];
  return { status, done, sleepMin, planned, restDay: events.some((e) => e.all_day && /rustdag/i.test(e.title) && dayOf(e.starts_at) === today), legsSoon: soon.some((t) => sportsIn(t).some((s) => ["running", "hockey", "cycling"].includes(s))), strength: strengthAdvice(status, done, soon, sleepMin, today), latest, tender, said: soreness.some((x) => x.day === today && tender.includes(x.muscle)), made: done.find((w) => w.day === today && w.sport === "fitness" && w.origin === "manual") };
}
