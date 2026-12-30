// Zelf kiezen wat je vandaag traint; de rest van je week schuift mee. Gelijk aan TrainingChoice.kt; web/test/choice.json bewaakt dat.
import { addDays } from "./home.js";
import { EXERCISE, PICK, dayOf, judge, list, muscleNames, muscleStatus, sportsIn, strengthAdvice } from "./training.js";

/** min: korter heeft geen zin. Een keuze is een gewone afspraak in je agenda, dus overal zichtbaar. */
export const KINDS = {
  gym: { name: "Sportschool", say: "naar de sportschool", title: "Krachttraining", sport: "fitness", min: 30 },
  home: { name: "Thuis, zonder spullen", say: "thuis trainen", title: "Thuistraining", sport: "fitness", min: 5 },
  running: { name: "Hardlopen", title: "Hardlopen", sport: "running", min: 10 },
  swimming: { name: "Zwemmen", title: "Zwemmen", sport: "swimming", min: 30 },
  cycling: { name: "Fietsen", title: "Fietsen", sport: "cycling", min: 30 },
  hockey: { name: "Hockey", title: "Hockey", sport: "hockey", min: 60 },
  rest: { name: "Rust", title: "Rustdag", sport: null, min: 0 },
};
export const TIMES = [5, 10, 20, 30, 60, 90];
/** Staat als notitie bij wat je hier koos, zodat een nieuwe keuze die vervangt en nooit een eigen afspraak. */
export const CHOSEN = "Zelf gekozen bij Training";
const LEGS_SPORT = ["running", "cycling", "hockey"], CARDIO = ["swimming", "cycling", "running"], KEEP = 10; // zo kort past naast een andere training
const AT_HOME = { quads: "squats", hamstrings: "heupbrug op één been", glutes: "heupbrug", calves: "kuitheffen", chest: "opdrukken", back: "superman", shoulders: "opdrukken met je heupen hoog", arms: "dips op een stoel", core: "plank" };

export const chosen = (e) => !!e.description?.startsWith(CHOSEN);
/** Haalt je keuze een geplande training naar voren, dan onthoudt de notitie waar die stond. Bedenk je je, dan gaat hij terug. */
const remember = (e) => `${CHOSEN}. Stond gepland: ${e.title}, ${dayOf(e.starts_at)} ${clock(e.starts_at)}, ${minutesOf(e)} min.${e.description ? "\n" + e.description : ""}`;
function original(e) {
  const m = chosen(e) && /^[^\n]*?\. Stond gepland: (.+), (\d{4}-\d\d-\d\d) (\d\d:\d\d), (\d+) min\.(?:\n([\s\S]*))?$/.exec(e.description);
  if (!m) return null;
  const a = new Date(`${m[2]}T${m[3]}:00`);
  return { title: m[1], description: m[5] || null, all_day: false, starts_at: a.toISOString(), ends_at: new Date(+a + m[4] * 6e4).toISOString() };
}
export const kindOf = (e) => (/rustdag/i.test(e.title) ? "rest" : /thuistraining/i.test(e.title) ? "home" : ((s) => (s === "fitness" ? "gym" : s))(sportsIn(e.title)[0]) || null);
/** Wat LifeOS zelf inplande mag schuiven. Hockey, wedstrijden, afspraken met anderen en wat je zelf invoerde blijven staan. */
export const movable = (e) => !e.all_day && !e.important && !chosen(e) && !/hockey|wedstrijd|\bmet\b/i.test(e.title)
  && ((!e.series_id && /^(Zwemmen|Fietsen|Hardlopen) \d+ min$/.test(e.title)) || (e.origin === "ai" && sportsIn(e.title).length > 0));
const sporty = (e) => !!kindOf(e), sportOn = (x, d) => x.events.filter((e) => sporty(e) && kindOf(e) !== "rest" && dayOf(e.starts_at) === d), /* hele dag = tijd volgt */ minutesOf = (e) => Math.round((new Date(e.ends_at) - new Date(e.starts_at)) / 6e4);
const clock = (iso) => new Date(iso).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
const overlaps = (e, a, b) => !e.all_day && new Date(e.starts_at) < b && new Date(e.ends_at) > a;
const weekend = (day) => [0, 6].includes(new Date(day + "T12:00:00Z").getUTCDay());

const strengthNow = (x) => strengthAdvice(x.status, x.done, sportOn(x, addDays(x.today, 1)).map((e) => e.title), x.sleepMin, x.today);
/** Welke spieren een krachttraining nu pakt. Kies je hem tegen het advies in, dan in elk geval niets wat pijn doet. */
export function strengthMuscles(x) {
  const s = strengthNow(x);
  return s.muscles.length ? s.muscles : PICK.filter((m) => !x.status.find((y) => y.key === m).sore).slice(0, 4);
}

/** Wat je precies gaat doen. */
export function session(kind, minutes, x) {
  if (kind === "rest") return "Je spieren worden sterker terwijl je rust. Een wandeling mag altijd.";
  if (!["gym", "home"].includes(kind)) return "";
  const muscles = strengthMuscles(x);
  if (kind === "gym") return `Doe ${minutes >= 60 ? "3 of 4" : "2 of 3"} keer 8 tot 12: ${list(muscles.map((m) => EXERCISE[m]))}.`;
  const moves = muscles.slice(0, minutes <= 5 ? 3 : 4), warm = minutes <= 5 ? 1 : 2, rounds = Math.min(5, Math.max(1, Math.floor((minutes - warm) / Math.max(1, moves.length))));
  return `${warm} min warm worden, dan ${rounds} ${rounds === 1 ? "ronde" : "rondes"}: ${list(moves.map((m) => AT_HOME[m]))}. Steeds 40 seconden werk, 20 rust.${minutes <= KEEP ? " Dit houdt je op peil, meer niet." : ""}`;
}

/** Past dit vandaag? go = ja, easy = rustig aan, warn = liever niet; jij beslist. */
export function fit(kind, x) {
  if (kind === "rest") return { fit: "go", why: "" };
  if (KINDS[kind].sport === "fitness") {
    const s = strengthNow(x);
    if (s.call === "train" || s.call === "done") return { fit: "go", why: s.call === "done" ? s.why : "" };
    return { fit: s.call === "rest" ? "warn" : "easy", why: s.why };
  }
  const v = judge(KINDS[kind].title, x.status), names = muscleNames(v.muscles), one = v.muscles.length === 1 && ["back", "chest", "core"].includes(v.muscles[0]);
  if (v.call === "move") return { fit: "warn", why: `Je hebt spierpijn in je ${names}.` };
  if (v.call === "easy") return { fit: "easy", why: `Je ${names} ${v.sore ? `${one ? "voelt" : "voelen"} nog wat stijf` : `${one ? "herstelt" : "herstellen"} nog`}. Hou het rustig, zodat je kunt praten.` };
  const next = LEGS_SPORT.includes(kind) && sportOn(x, addDays(x.today, 1)).find((e) => sportsIn(e.title).some((s) => LEGS_SPORT.includes(s)));
  return next ? { fit: "easy", why: "Morgen heb je je benen weer nodig. Hou het rustig." } : { fit: "go", why: "Je spieren hiervoor zijn hersteld." };
}

/** Wat LifeOS vandaag zou doen in deze tijd. */
export function advise(minutes, x) {
  if (x.done.some((w) => w.day === x.today && w.minutes >= 20) || (x.sleepMin && x.sleepMin < 360)) return "rest";
  const can = (k) => minutes >= KINDS[k].min, planned = sportOn(x, x.today).find((e) => !chosen(e));
  if (planned && can(kindOf(planned)) && fit(kindOf(planned), x).fit !== "warn") return kindOf(planned);
  if (strengthNow(x).call === "train") return can("gym") ? "gym" : "home";
  const last = (k) => x.done.filter((w) => w.sport === k).reduce((d, w) => (w.day > d ? w.day : d), "");
  return CARDIO.filter((k) => can(k) && fit(k, x).fit === "go").sort((a, b) => (last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : 0))[0] || "rest";
}
/** Bij een slechte keuze: wat wel lekker gaat. */
export const lighter = (kind, minutes, x) => ["swimming", "cycling", "home"].find((k) => k !== kind && minutes >= KINDS[k].min && fit(k, x).fit === "go") || "rest";

/** Eerste gat vandaag dat lang genoeg is, vanaf nu op een kwartier afgerond en niet voor 07:00. Past het nergens, dan gewoon nu. */
function slotToday(minutes, events, now) {
  const q = 15 * 6e4, first = new Date(Math.ceil(+now / q) * q);
  for (let a = Math.max(+first, +new Date(`${dayOf(now)}T07:00:00`)); dayOf(new Date(a)) === dayOf(first) && clock(new Date(a)) < "22:00"; a += q) if (!events.some((e) => overlaps(e, new Date(a), new Date(a + minutes * 6e4)))) return new Date(a);
  return first;
}
const later = (a, b) => (a > b ? a : b);
/** Eerste dag vanaf [from] zonder andere sport, op dezelfde tijd. Een training overdag schuift niet naar een werkdag. */
function place(e, from, events) {
  const time = clock(e.starts_at), len = new Date(e.ends_at) - new Date(e.starts_at);
  for (let i = 0; i < 12; i++) {
    const day = addDays(from, i), a = new Date(`${day}T${time}:00`), b = new Date(+a + len);
    if (time < "17:00" && !weekend(day) && weekend(dayOf(e.starts_at))) continue;
    if (!events.some((o) => o.id !== e.id && ((sporty(o) && dayOf(o.starts_at) === day) || overlaps(o, a, b)))) return { starts_at: a.toISOString(), ends_at: b.toISOString() };
  }
  return null;
}

/**
 * Wat er in de agenda verandert als je dit kiest. choice: { kind, minutes, day, start?, withWho?, from? }. from: deze training verzet je.
 * open: de dag staat vast maar de tijd volgt nog. already: het staat er al. event + id: nieuw (id null) of deze bestaande afspraak aanpassen. remove: een eerdere keuze die vervalt. moves: wat meeschuift.
 */
export function plan({ kind, minutes, day, start = null, withWho = "", open = false, from = null }, x) {
  const on = (e) => dayOf(e.starts_at) === day, before = x.events.filter((e) => on(e) && chosen(e) && !withWho && e !== from), rest = kind === "rest", whole = rest || open;
  const there = x.events.find((e) => on(e) && !rest && kindOf(e) === kind && !movable(e) && !chosen(e));
  // Een keuze waarvoor een geplande training naar voren kwam: die training zelf gaat terug, tenzij je dezelfde sport houdt.
  const back = before.filter((e) => original(e) && (there || kindOf(e) !== kind)).map((e) => ({ ...e, ...original(e), of: e }));
  const done = (moves, others) => [...moves, ...back.filter((e) => !moves.some((m) => m.event === e)).map((e) => ({ event: e, to: (!on(e) && place(e, later(dayOf(e.starts_at), x.today), others)) || {} }))]
    .map(({ event: e, to }) => (e.of ? { event: e.of, to: { ...original(e.of), ...to } } : { event: e, to }));
  if (there) return { already: there, id: null, event: null, remove: before.filter((e) => !original(e)), moves: done([], x.events.filter((e) => !before.includes(e))) };
  // Dezelfde sport die al gepland stond haal je hiermee naar voren, zodat hij niet dubbel komt.
  const same = from ? (movable(from) ? from : null) : CARDIO.includes(kind) && !before.some((e) => kindOf(e) === kind) ? x.events.filter((e) => movable(e) && kindOf(e) === kind && dayOf(e.starts_at) >= x.today).sort((a, b) => on(b) - on(a) || (a.starts_at < b.starts_at ? -1 : 1))[0] : null;
  const free = before.filter((e) => !back.some((o) => o.of === e)), target = from || same || free.find((e) => kindOf(e) === kind) || free[0] || null, others = [...x.events.filter((e) => e !== target && !before.includes(e)), ...back];
  const shifts = (e) => !!e.of || movable(e), shift = !(kind === "home" && minutes <= KEEP), busy = shift ? others.filter((e) => !(on(e) && shifts(e))) : others;
  const keep = !start && same && on(same) && new Date(same.starts_at) > x.now ? new Date(same.starts_at) : null;
  const a = whole ? new Date(`${day}T00:00:00`) : start || keep || slotToday(minutes, busy, x.now), b = whole ? a : new Date(+a + minutes * 6e4);
  const event = { title: KINDS[kind].title + (withWho ? ` met ${withWho}` : ""), description: withWho ? null : same ? remember(same) : target && original(target) ? target.description : CHOSEN, starts_at: a.toISOString(), ends_at: b.toISOString(), all_day: whole };
  const moves = [], now = () => [...others.map((e) => ({ ...e, ...moves.find((m) => m.event === e)?.to })), { ...event, id: "nieuw" }];
  if (shift) for (const e of others.filter((o) => on(o) && shifts(o))) { const to = place(e, addDays(day, 1), now()); if (to) moves.push({ event: e, to }); }
  if (!rest) {
    // Wat vlak hierna op dezelfde spieren leunt, wacht tot die hersteld zijn.
    const extra = { day, sport: KINDS[kind].sport, minutes, rpe: 6, muscles: KINDS[kind].sport === "fitness" ? strengthMuscles(x) : null };
    for (const e of others.filter((o) => shifts(o) && !on(o) && dayOf(o.starts_at) > day && dayOf(o.starts_at) <= addDays(day, 3)).sort((p, q) => (p.starts_at < q.starts_at ? -1 : 1))) {
      const d = dayOf(e.starts_at), with_ = judge(e.title, muscleStatus([...x.done, extra], x.soreness, d)), without = judge(e.title, muscleStatus(x.done, x.soreness, d));
      if (with_.call === "go" || without.call !== "go") continue;
      const to = place(e, with_.until, now()); if (to) moves.push({ event: e, to });
    }
  }
  return { already: null, id: target?.id ?? null, target, event, remove: free.filter((e) => e !== target), moves: done(moves, now()) };
}

/** Hoe het er op die dag voor staat, als alles wat ervoor gepland is ook echt doorgaat. */
export function onDay(x, d) {
  if (d === x.today) return x;
  const first = x.events.filter((e) => sporty(e) && kindOf(e) !== "rest" && dayOf(e.starts_at) >= x.today && dayOf(e.starts_at) < d)
    .map((e) => ({ day: dayOf(e.starts_at), sport: KINDS[kindOf(e)].sport, minutes: minutesOf(e), rpe: 6, muscles: null })).filter((w) => !x.done.some((y) => y.day === w.day && y.sport === w.sport));
  const done = [...x.done, ...first];
  return { ...x, done, status: muscleStatus(done, x.soreness, d), sleepMin: null, today: d, now: new Date(`${d}T08:00:00`) };
}
/** Eerste gat op die dag: door de week na je werk, in het weekend overdag, met een half uur lucht eromheen en klaar om half tien. */
function freeAt(d, minutes, x) {
  const q = 15 * 6e4, air = 30 * 6e4, first = new Date(`${d}T${weekend(d) ? "10:00" : "17:30"}:00`), last = +new Date(`${d}T21:30:00`) - minutes * 6e4;
  for (let a = Math.max(+first, d === x.today ? Math.ceil(+x.now / q) * q : 0); a <= last; a += q) if (!x.events.some((e) => overlaps(e, new Date(a - air), new Date(a + minutes * 6e4 + air)))) return new Date(a);
  return null;
}
/** Wanneer past een training het best? Eerst een dag zonder andere sport waarop je hersteld bent, dan rustig aan, en nooit op een dag dat rust beter is. */
export function suggest(minutes, x, kind = null) {
  for (const round of [0, 1, 2]) for (let i = 0; i < 7; i++) {
    const day = addDays(x.today, i), y = onDay(x, day);
    if (round < 2 && sportOn(x, day).length) continue;
    const best = advise(minutes, y), k = kind || best, len = Math.max(minutes, KINDS[k].min), f = fit(k, y).fit;
    if (best === "rest" || f === "warn" || (!round && f !== "go")) continue;
    const start = freeAt(day, len, x); if (start) return { kind: k, minutes: len, day, start };
  }
  const day = addDays(x.today, 1), k = kind || "home";
  return { kind: k, minutes: Math.max(minutes, KINDS[k].min), day, start: new Date(`${day}T18:00:00`) };
}
/** Welke andere sport er die dag al staat. */
export const alsoOn = (day, x, except = null) => sportOn(x, day).find((e) => e !== except) || null;
/** Wat er op dat moment al staat, zodat je niets dubbel plant. */
export const clash = (start, minutes, x, except = null) => x.events.find((e) => e !== except && overlaps(e, start, new Date(+start + minutes * 6e4))) || null;

/** Toch niet: waar de geplande training weer heen gaat, of null als de keuze gewoon weg kan. */
export function undo(e, x) {
  const o = original(e);
  return o && { ...o, ...(dayOf(o.starts_at) === dayOf(e.starts_at) ? {} : place({ ...e, ...o }, later(dayOf(o.starts_at), x.today), x.events.filter((v) => v !== e))) };
}

/** De komende dagen in één lijstje. */
export const weekAhead = (x) => x.events.filter((e) => sporty(e) && dayOf(e.starts_at) >= x.today && dayOf(e.starts_at) < addDays(x.today, 7)).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
export const planToday = (x) => { const l = x.events.filter((e) => sporty(e) && dayOf(e.starts_at) === x.today); return l.find(chosen) || l[0] || null; };
export { minutesOf, clock };
/** Eén voorstel voor vandaag. why is alleen gevuld als rust beter is; wat je zelf koos of vaststaat, gaat altijd voor. */
export function lead(x, minutes = 30) {
  const now = planToday(x), planned = now && kindOf(now);
  if (now && (!movable(now) || x.done.some((w) => w.day === x.today && w.sport === KINDS[planned].sport))) return { kind: planned, now, why: null };
  const best = advise(now ? minutesOf(now) : minutes, x), f = planned && fit(planned, x), bad = f?.fit === "warn";
  if (best !== "rest" && !bad) return { kind: planned || best, now, why: null };
  return { kind: "rest", now, why: x.done.some((w) => w.day === x.today && w.minutes >= 20) ? "Je hebt vandaag al getraind. De rest van de dag is herstel."
    : x.sleepMin && x.sleepMin < 360 ? "Je sliep minder dan zes uur. Slaap eerst bij." : bad ? `${f.why} Rust helpt nu meer dan trainen.` : "Je lijf herstelt nog. Een wandeling is genoeg." };
}
