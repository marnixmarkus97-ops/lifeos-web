// Jouw leven: het hoofdstuk van de dag en je standen in procenten.
// Zelfde regels als de Android-app (Course.kt en CourseViewModel.kt); verander ze samen.
import { monthReport } from "./rules.js";
import { addDays, taskKind } from "./home.js";

export const COURSE_HABIT = "Opdracht van de dag";
const SLEEP_GOAL = 420, STEP_GOAL = 8000, TRAIN_GOAL = 150, BUFFER_MONTHS = 3;

const pct = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100);
const mean = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const nl = (n, d = 0) => new Intl.NumberFormat("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const week = (end) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(end, -i));
const known = (map, days) => days.filter((d) => map[d] != null).map((d) => map[d]);

/** Elke dag een nieuw hoofdstuk vanaf je eerste opdracht; zolang je die niet deed blijft het hoofdstuk 1. */
export function coursePlace(start, today, size) {
  const days = start ? Math.max(0, daysBetween(start, today)) : 0;
  return { index: days % size, round: Math.floor(days / size) + 1 };
}

/** De hoeveelste dag sinds je begon; je eerste opdracht is dag 1. */
export const dayNumber = (start, today) => Math.max(0, daysBetween(start, today)) + 1;

/** Wat je vandaag al deed. Null als er nog niets is. */
export function doneToday(f, done, today) {
  const min = f.trained?.[today] || 0, n = f.doneTasks.filter(([, d]) => d === today).length;
  const parts = [min > 0 && `${min} min getraind`, done && "opdracht gedaan", n > 0 && `${n} ${n === 1 ? "taak" : "taken"} af`].filter(Boolean);
  return parts.length ? "Vandaag: " + parts.join(", ") : null;
}

/** Gelukscore 1 tot 10 uit de avondcheck-in, zie CheckIn.kt. */
export function happiness({ mood, energy, stress, satisfaction }) {
  const parts = [[mood, 2], [satisfaction, 2], [energy, 1], [stress == null ? null : 6 - stress, 1]].filter(([v]) => v != null);
  if (mood == null || parts.length < 3) return null;
  const avg = parts.reduce((s, [v, w]) => s + v * w, 0) / parts.reduce((s, [, w]) => s + w, 0);
  return Math.round((1 + ((avg - 1) / 4) * 9) * 10) / 10;
}

/** Routines tellen niet als verplichting. */
const isMust = (t) => taskKind(t) === 0, isRoutine = (t) => taskKind(t) === 2;

/** Van losse rijen naar feiten. dayKey rekent in Nederlandse tijd. */
export function facts(raw, today, dayKey) {
  const f = { happiness: {}, sleep: {}, steps: {}, trained: null, sessions: [], workouts28: 0, tasksDone7: 0, tasksDone28: 0, tasksOpen: 0, nextTask: null, doneTasks: [], due: [], accounts: [], months: [], balance: null, monthlySpent: null, monthlyLeft: null };
  (raw.moods || []).forEach((m) => { const h = happiness(m); if (h != null) f.happiness[m.mood_date] = h; });
  (raw.sleep || []).filter((s) => (s.duration_min || 0) >= 60).forEach((s) => { const d = dayKey(s.end_at); f.sleep[d] = (f.sleep[d] || 0) + s.duration_min; });
  (raw.steps || []).forEach((s) => { f.steps[dayKey(s.start_at)] = Math.trunc(+s.value); });
  if (raw.workouts) {
    const all = raw.workouts.filter((w) => w.kind !== "everyday" && w.sport !== "walking").map((w) => ({ ...w, day: dayKey(w.start_at) }));
    f.sessions = all.map((w) => ({ day: w.day, sport: w.sport, minutes: w.duration_min || 0, m: +w.distance_m || 0 }));
    const real = all.filter((w) => w.day > addDays(today, -28));
    f.trained = {}; f.workouts28 = real.length;
    real.forEach((w) => { const d = dayKey(w.start_at); f.trained[d] = (f.trained[d] || 0) + (w.duration_min || 0); });
  }
  const mine = (l) => (l || []).filter((t) => !t.parent_task_id && !isRoutine(t));
  const done = mine(raw.done).map((t) => [t.title, dayKey(t.completed_at)]).filter(([, d]) => d > addDays(today, -28)).sort((a, b) => (a[1] < b[1] ? 1 : -1));
  f.doneTasks = done;
  f.tasksDone7 = done.filter(([, d]) => d > addDays(today, -7)).length;
  f.tasksDone28 = done.length;
  const open = mine(raw.tasks).filter((t) => t.due_at && dayKey(t.due_at) <= today).sort((a, b) => isMust(b) - isMust(a) || new Date(a.due_at) - new Date(b.due_at));
  f.tasksOpen = open.length; f.nextTask = open[0]?.title ?? null; f.due = open;
  if (raw.money) {
    f.accounts = raw.money.accounts.filter((a) => a.balance != null);
    const balances = raw.money.accounts.map((a) => a.balance).filter((b) => b != null);
    f.balance = balances.length ? balances.reduce((s, b) => s + +b, 0) : null;
    const [y, m] = today.split("-").map(Number);
    const months = [1, 2, 3].map((n) => new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7)).map((k) => ({ ...monthReport(raw.money.tx, k), key: k })).filter((r) => r.spent > 0);
    f.months = months;
    if (months.length) {
      f.monthlySpent = mean(months.map((r) => r.spent));
      f.monthlyLeft = months.some((r) => r.income > 0) ? mean(months.map((r) => r.income - r.spent)) : null;
    }
  }
  return f;
}

function bodyParts(f, end, today) {
  const days = week(end);
  return [
    mean(known(f.sleep, days).map((m) => Math.min(1, m / SLEEP_GOAL))),
    mean(known(f.steps, days.filter((d) => d !== today)).map((s) => Math.min(1, s / STEP_GOAL))),
    f.trained ? Math.min(1, days.reduce((s, d) => s + (f.trained[d] || 0), 0) / TRAIN_GOAL) : null,
  ];
}
const score = (parts) => { const m = mean(parts.filter((p) => p != null)); return m == null ? null : pct(m); };

/** Telt alleen op dagen waarop je antwoord gaf: 1 is nagekomen, 0 niet. */
export const KEPT = "Afspraken nagekomen";
export const isWeekly = (h) => /FREQ=WEEKLY/.test(h.rrule || "");
export const isMonthly = (h) => /FREQ=MONTHLY/.test(h.rrule || "");
/** De eerste dag van de maand van [d], [back] maanden terug; en of er in die maand een keer is afgevinkt. */
const monthStart = (d, back = 0) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 - back, 1)); return t.toISOString().slice(0, 10); };
const monthHit = (h, counts, first) => Object.keys(counts[h.id] || {}).some((d) => d.slice(0, 7) === first.slice(0, 7) && hitOn(h, counts, d));
const hitOn = (h, counts, d) => (counts[h.id]?.[d] || 0) >= h.target_per_period;
/** Gedaan voor nu: vandaag, of bij iets wekelijks ergens in de laatste zeven dagen. */
export const isDone = (h, counts, today) => (isMonthly(h) ? monthHit(h, counts, today) : isWeekly(h) ? week(today).some((d) => hitOn(h, counts, d)) : hitOn(h, counts, today));

/** Zeven dagen of vier weken, oud naar nieuw; null telt niet mee. Zelfde regels als Promises.kt. */
function promiseDots(h, counts, end, today, dayKey) {
  const days = week(end).reverse(), since = h.created_at ? dayKey(h.created_at) : null;
  if (h.title === KEPT) return days.map((d) => (counts[h.id]?.[d] == null ? null : hitOn(h, counts, d)));
  if (isWeekly(h)) return [3, 2, 1, 0].map((w) => { const last = addDays(end, -7 * w); return week(last).some((d) => hitOn(h, counts, d)) ? true : (since ?? today) > addDays(last, -7) ? null : false; });
  if (isMonthly(h)) return [2, 1, 0].map((n) => { const first = monthStart(end, n); return monthHit(h, counts, first) ? true : (since ?? today) > first || (n === 0 && first.slice(0, 7) === today.slice(0, 7)) ? null : false; });
  return days.map((d) => (since && since > d ? null : hitOn(h, counts, d) ? true : d === today ? null : false));
}
function promiseRate(h, counts, end, today, dayKey) {
  const l = promiseDots(h, counts, end, today, dayKey).filter((x) => x != null);
  return l.length ? l.filter(Boolean).length / l.length : null;
}
/** Alles wat je jezelf beloofde telt even zwaar, of het nu elke dag is of elke week. */
const discipline = (habits, counts, end, today, dayKey) => mean(habits.map((h) => promiseRate(h, counts, end, today, dayKey)).filter((x) => x != null));

/** Dagen of weken op rij. */
export function inARow(h, counts, today) {
  if (isMonthly(h)) { let n = 0, back = monthHit(h, counts, monthStart(today)) ? 0 : 1; while (monthHit(h, counts, monthStart(today, back))) { n++; back++; } return n; }
  const step = isWeekly(h) ? 7 : 1, ok = (d) => (isWeekly(h) ? week(d).some((x) => hitOn(h, counts, x)) : hitOn(h, counts, d));
  let end = ok(today) ? today : addDays(today, -step), n = 0;
  while (ok(end)) { n++; end = addDays(end, -step); }
  return n;
}
const dotText = (dots) => (dots.every((x) => x == null) ? "begint nu" : `${dots.filter((x) => x === true).length} van ${dots.filter((x) => x != null).length}`);

function disciplineBlocks(habits, counts, today, dayKey) {
  const rows = (l) => l.map((h) => { const dots = promiseDots(h, counts, today, today, dayKey); return [h.title, dotText(dots), null, dots]; });
  const kept = habits.filter((h) => h.title === KEPT), rest = habits.filter((h) => h.title !== KEPT), weekly = rest.filter(isWeekly), monthly = rest.filter(isMonthly), daily = rest.filter((h) => !isWeekly(h) && !isMonthly(h));
  return [
    daily.length && { title: "Elke dag", rows: rows(daily), note: "De laatste zeven dagen. Vandaag telt pas mee als het gelukt is." },
    weekly.length && { title: "Elke week", rows: rows(weekly), note: "De laatste vier weken. Eén keer in zeven dagen is genoeg." },
    monthly.length && { title: "Elke maand", rows: rows(monthly), note: "De laatste drie maanden. Eén keer per maand is genoeg." },
    kept.length && { title: "Afspraken", rows: rows(kept), note: "Alleen dagen waarop je antwoord gaf tellen mee." },
    rest.length && { title: "Op de lange termijn", rows: [...daily, ...weekly, ...monthly].map((h) => {
      const n = inARow(h, counts, today), to = (isMonthly(h) ? [3, 12] : isWeekly(h) ? [4, 12] : [7, 30, 90]).find((x) => x > n), unit = isMonthly(h) ? "maanden" : isWeekly(h) ? "weken" : "dagen";
      return [h.title, to ? `${n} van ${to} ${unit} op rij` : `${n} ${unit} op rij`, Math.min(1, n / (to ?? n))];
    }), note: "Eerst een week volhouden, dan een maand, dan drie maanden. Dit telt niet mee in je percentage; een keer missen is geen ramp." },
  ].filter(Boolean);
}

// ---------- doelen: zelfde regels als GoalScore.kt en TriathlonPlan.kt ----------
const SPORTS = { swimming: ["Zwemmen", 35], cycling: ["Fietsen", 400], running: ["Hardlopen", 150] };
const monday = (d) => addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const km = (m) => nl(m / 1000, m % 1000 ? 1 : 0);
/** Afstand in meters uit een naam als "Haagse Beemden Loop, 10 km". */
export function distanceIn(title) {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:km|kilometer)\b/i.exec(title);
  return m ? +m[1].replace(",", ".") * 1000 : /halve marathon/i.test(title) ? 21100 : /marathon/i.test(title) ? 42200 : null;
}

export function goalScore(g, f, habits, counts, today, dayKey) {
  const steps = habits.filter((h) => h.goal_id && h.goal_id === g.id), name = `‘${g.title.trim()}’`;
  const stepRows = steps.map((h) => { const dots = promiseDots(h, counts, today, today, dayKey); return [h.title, dotText(dots), null, dots]; });
  const open = steps.find((h) => !isDone(h, counts, today)), todo = open ? `Doe vandaag: ${open.title.toLowerCase()}.` : null;
  const recent = (sport) => f.sessions.filter((s) => s.sport === sport && s.day >= addDays(today, -56));
  const row = (sport, need, label = SPORTS[sport][0]) => {
    const far = Math.max(0, ...recent(sport).map((s) => s.m)), guess = Math.max(0, ...recent(sport).map((s) => s.m || s.minutes * SPORTS[sport][1]));
    const part = Math.min(1, Math.max(far / need, 0.5 * Math.min(1, guess / need)));
    return [label, far <= 0 && part > 0 ? "afstand onbekend, telt half" : `${km(far)} van ${km(need)} km`, part];
  };
  if (+g.target_value > 0) {
    const part = Math.min(1, Math.max(0, g.current_value / g.target_value));
    return { g, part, rows: stepRows, how: `Je bent op ${`${amount(g.current_value)} van ${amount(g.target_value)} ${g.unit || ""}`.trim()}.`, next: part >= 1 ? `${name} is gehaald.` : todo ?? `Zet vandaag één stap voor ${name}.` };
  }
  if ((g.measure || "").startsWith("triathlon")) {
    const rows = [row("swimming", 1900), row("cycling", 80000), row("running", 18000)], m = monday(today);
    const base = f.sessions.filter((s) => s.day >= addDays(m, -28) && s.day < m).reduce((a, s) => a + s.minutes, 0) / 4;
    const ready = Math.trunc((0.2 * rows[0][2] + 0.25 * rows[1][2] + 0.25 * rows[2][2] + 0.3 * Math.min(1, base / 433.5)) * 100);
    const total = Math.max(1, daysBetween(g.starts_on, addDays(g.ends_on, -14))), plan = Math.trunc(Math.min(1, Math.max(0, daysBetween(g.starts_on, today) / total)) * 100);
    const weak = [...rows].sort((a, b) => a[2] - b[2])[0];
    return { g, part: ready / 100, how: `Zo klaar ben je voor de start, uit je verste trainingen van acht weken en hoeveel je per week traint. Volgens het schema zou je nu op ${plan}% zitten.`,
      rows: [...rows, ["Per week", `${Math.trunc(base)} min`, Math.min(1, base / 433.5)], ...stepRows], next: `Plan deze week een training ${weak[0].toLowerCase()}. Daar win je het meest voor ${name}.` };
  }
  if (g.measure === "event") {
    const sport = /fiets|toertocht|wieler/i.test(g.title) ? "cycling" : /zwem/i.test(g.title) ? "swimming" : "running", verb = { running: "loop", cycling: "rit", swimming: "zwemtraining" }[sport];
    const need = distanceIn(g.title), n = f.sessions.filter((s) => s.sport === sport && s.day > addDays(today, -28) && s.day <= today).length, often = Math.min(1, n / 8);
    const far = need ? row(sport, need, `Verste ${verb}`) : null, dist = far ? far[2] : 1;
    return { g, part: far ? 0.6 * dist + 0.4 * often : often, how: far ? `Je verste ${verb} van acht weken telt voor 60%, twee keer per week trainen voor 40%.` : "Twee keer per week trainen is 100%.",
      rows: [...(far ? [far] : []), ["Laatste vier weken", `${n} van 8 keer`, often], ...stepRows],
      next: often < dist ? `Plan deze week twee keer ${SPORTS[sport][0].toLowerCase()}, ook als het kort is.` : dist < 1 ? `Maak je langste ${verb} deze week een klein stukje langer.` : `Je kunt de afstand aan. Houd dit vast tot ${name}.` };
  }
  if (steps.length) return { g, part: mean(steps.map((h) => promiseRate(h, counts, today, today, dayKey)).filter((x) => x != null)), rows: stepRows, how: "Hoe goed je je stappen volhoudt.", next: todo ?? `Je stappen voor ${name} zijn gedaan. Morgen weer.` };
  return { g, part: null, rows: [], how: "Dit doel heeft nog geen vaste stap. Kies op je telefoon iets kleins dat je er elke dag of elke week voor doet. Dan zie je hier of je het volhoudt.", next: `Kies één kleine stap voor ${name}, dan telt het mee.` };
}

function goalArea(scores, today) {
  const known = scores.filter((s) => s.part != null), none = scores.length - known.length, m = mean(known.map((s) => s.part));
  const first = scores.find((s) => s.part == null) ?? known.filter((s) => s.part < 1 && s.g.ends_on >= today).sort((a, b) => (a.g.ends_on < b.g.ends_on ? -1 : 1))[0];
  return {
    name: "Doelen", percent: m == null ? null : pct(m), change: null,
    how: !scores.length ? "Je hebt nog geen doel gekozen." : !known.length ? (none === 1 ? "Je doel heeft nog geen vaste stap." : `Je ${none} doelen hebben nog geen vaste stap.`)
      : `Zo ver ben je gemiddeld met ${known.length === 1 ? "je doel" : `je ${known.length} doelen`}.${none ? ` Nog ${none} zonder vaste stap.` : ""}`,
    lift: first?.next ?? (scores.length ? "Alles gehaald. Tijd voor iets groters." : "Kies één doel voor dit jaar en één kleine stap die je er elke week voor doet."),
  };
}
const goalBlocks = (scores, today) => [...scores].sort((a, b) => (a.g.ends_on < b.g.ends_on ? -1 : 1)).map((s) => {
  const left = daysBetween(today, s.g.ends_on), time = left < 0 ? "" : left === 0 ? " Vandaag is de dag." : left === 1 ? " Nog 1 dag." : left < 60 ? ` Nog ${left} dagen.` : ` Nog ${Math.floor(left / 7)} weken.`;
  return { title: s.g.title, value: s.part == null ? "–" : pct(s.part) + "%", rows: s.rows, quiet: true, note: s.how + time };
});

/** Je leven in zes standen. Onbekend is null en telt niet mee; het is nooit nul. */
export function areas(f, habits, counts, goals, today, dayKey) {
  const before = addDays(today, -7);
  const h = mean(known(f.happiness, week(today))), hb = mean(known(f.happiness, week(before)));
  const happy = {
    name: "Geluk", percent: h == null ? null : pct(h / 10), change: h != null && hb != null ? pct(h / 10) - pct(hb / 10) : null,
    how: h == null ? "Nog niet gemeten. Dit komt uit je avondcheck-in op je telefoon." : `Gemiddeld een ${nl(h, 1)} uit je check-ins van de laatste zeven dagen.`,
    lift: h == null ? "Doe vanavond de check-in, dan zie je hier waar je staat." : h < 6 ? "Plan vandaag iets met iemand die je energie geeft." : "Schrijf op wat je vandaag goed deed, en doe het morgen weer.",
  };

  const b = bodyParts(f, today, today), pb = bodyParts(f, before, today);
  const nights = known(f.sleep, week(today)), walked = known(f.steps, week(today).filter((d) => d !== today));
  const minutes = f.trained ? week(today).reduce((s, d) => s + (f.trained[d] || 0), 0) : null;
  const has = nights.length > 0 || walked.length > 0 || minutes > 0;
  const s = Math.round(mean(nights) ?? 0);
  const how = [
    nights.length ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} slaap per nacht` : null,
    walked.length ? `${nl(Math.round(mean(walked)))} stappen per dag` : null,
    minutes != null ? `${minutes} van ${TRAIN_GOAL} minuten getraind` : null,
  ].filter(Boolean).join(", ");
  const lifts = ["Lig vanavond op tijd in bed voor ruim zeven uur slaap.", "Loop vandaag een extra rondje van twintig minuten.", `Nog ${Math.max(0, TRAIN_GOAL - (minutes || 0))} minuten trainen en dit deel is vol.`];
  const weak = b.map((v, i) => [v, lifts[i]]).filter(([v]) => v != null && v < 1).sort((x, y) => x[0] - y[0])[0];
  const body = {
    name: "Lichaam", percent: has ? score(b) : null, change: has && (pb[0] != null || pb[1] != null) ? score(b) - score(pb) : null,
    how: has ? how[0].toUpperCase() + how.slice(1) + "." : "Nog niet gemeten. Dit komt van je horloge en telefoon.",
    lift: weak && has ? weak[1] : has ? "Alles vol. Houd dit ritme vast." : "Zet je horloge om, dan vult dit zich vanzelf.",
  };

  const total = f.tasksDone7 + f.tasksOpen;
  const duties = {
    name: "Verplichtingen", percent: total ? pct(f.tasksDone7 / total) : null, change: null,
    how: total ? `${f.tasksDone7} afgerond in zeven dagen, ${f.tasksOpen} ${f.tasksOpen === 1 ? "staat" : "staan"} nog open.` : "Er stond de laatste week niets op je lijst.",
    lift: f.nextTask ? `Doe ‘${f.nextTask}’ en je staat op ${pct((f.tasksDone7 + 1) / total)}%.` : total ? "Alles is af. De rest van je dag is van jou." : "Zet één ding op je lijst dat je al te lang uitstelt.",
  };

  const now = discipline(habits, counts, today, today, dayKey), was = discipline(habits, counts, before, today, dayKey);
  const left = habits.find((x) => x.title !== KEPT && !isDone(x, counts, today)), counted = habits.filter((x) => promiseRate(x, counts, today, today, dayKey) != null).length;
  const steady = {
    name: "Discipline", percent: now == null ? null : pct(now), change: now != null && was != null ? pct(now) - pct(was) : null,
    how: now == null ? "Nog niet gemeten. Dit begint met je eerste opdracht." : counted === 1 ? "Zo vaak deed je wat je jezelf beloofde." : `Zo vaak deed je de ${counted} dingen die je jezelf beloofde.`,
    lift: left ? `Nog te doen ${isMonthly(left) ? "deze maand" : isWeekly(left) ? "deze week" : "vandaag"}: ${left.title.toLowerCase()}.` : now == null ? "Doe de opdracht van vandaag." : "Vandaag heb je alles gedaan wat je beloofde.",
  };

  const months = f.balance != null && f.monthlySpent > 0 ? Math.max(0, f.balance / f.monthlySpent) : null;
  const freedom = {
    name: "Vrijheid", percent: months == null ? null : pct(months / BUFFER_MONTHS), change: null,
    how: months == null ? "Nog niet gemeten. Dit komt van je bankkoppeling." : `Van wat er op je rekeningen staat kun je ${nl(months, 1)} ${nl(months, 1) === "1,0" ? "maand" : "maanden"} leven. Drie maanden is 100%.`,
    lift: months == null ? "Koppel je bank bij Rekeningen op je telefoon." : months < BUFFER_MONTHS ? "Zet op de dag na je salaris meteen een vast bedrag opzij." : "Je buffer staat. Alles wat je nu spaart is echte keuzeruimte.",
  };

  return [happy, body, duties, steady, freedom, goalArea(goals.map((g) => goalScore(g, f, habits, counts, today, dayKey)), today)];
}

export const totalOf = (list) => { const m = mean(list.map((a) => a.percent).filter((p) => p != null)); return m == null ? null : Math.round(m); };

/** Wat je jaar wordt als je zo doorgaat, en wat een klein beetje meer doet. */
export function yearAhead(f) {
  const out = [];
  if (f.workouts28) out.push([`${f.workouts28 * 13}`, "trainingen", `Eén extra per week maakt er ${f.workouts28 * 13 + 52} van.`, `${f.workouts28} keer getraind in vier weken. Een jaar is dertien keer zo lang: ${f.workouts28} × 13 = ${f.workouts28 * 13}.`]);
  if (f.tasksDone28) out.push([`${f.tasksDone28 * 13}`, "dingen afgerond", `Elke dag één erbij: ${f.tasksDone28 * 13 + 365}.`, `${f.tasksDone28} dingen afgerond in vier weken. Een jaar is dertien keer zo lang: ${f.tasksDone28} × 13 = ${f.tasksDone28 * 13}.`]);
  if (f.monthlyLeft != null) {
    const year = Math.round(f.monthlyLeft * 12);
    const how = `Gemiddeld ${year >= 0 ? "over" : "tekort"} per maand: ${euro(Math.abs(f.monthlyLeft))}. Keer twaalf is dat ${euro(Math.abs(year))} per jaar.`;
    out.push(year >= 0 ? [`€ ${nl(year)}`, "over", `Vijftig euro per maand minder uitgeven maakt er € ${nl(year + 600)} van.`, how]
      : [`€ ${nl(-year)}`, "tekort", `Dat is € ${nl(Math.round(-f.monthlyLeft))} per maand. Elke vijftig euro minder scheelt € 600 per jaar.`, how]);
  }
  return out;
}

export const TOTAL = "Totaal";
const euro = (n) => `${n < 0 ? "−" : ""}€ ${nl(Math.abs(Math.round(n)))}`;
const amount = (n) => nl(+n, +n % 1 ? 1 : 0);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const label = (d, today) => (d === today ? "Vandaag" : d === addDays(today, -1) ? "Gisteren" : new Date(d + "T12:00:00Z").toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(/\./g, ""));
const month = (k) => new Date(k + "-15T12:00:00Z").toLocaleDateString("nl-NL", { month: "long", timeZone: "UTC" });

/** Op welke dag hoofdstuk i aan de beurt was, vanaf waar je nu bent. */
export const chapterDay = (i, place, today, size) => addDays(today, i - place.index - (i > place.index ? size : 0));

/** De uitleg achter een stand of jaarcijfer, zelfde regels als Details.kt. Regels: [naam, waarde, deel 0 tot 1, zeven bolletjes]. */
export function detailOf(name, list, f, habits, counts, goals, today, dayKey) {
  const y = yearAhead(f).find((x) => x[1] === name);
  if (y) {
    const rows = name === "trainingen" ? Object.entries(f.trained).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, m]) => [label(d, today), `${m} min`])
      : name === "dingen afgerond" ? f.doneTasks.map(([t, d]) => [t, label(d, today)])
      : f.months.map((m) => [cap(month(m.key)), `${euro(m.income)} in, ${euro(m.spent)} uit`]);
    return { name: cap(name), value: y[0], sum: y[3], lift: y[2], blocks: [{ title: name === "over" || name === "tekort" ? "Per maand" : "Laatste vier weken", rows }] };
  }
  if (name === TOTAL) {
    const known = list.map((a) => a.percent).filter((p) => p != null), total = totalOf(list);
    if (total == null) return { name, value: "–", sum: "Er is nog niets gemeten.", blocks: [] };
    return { name, value: total + "%", sum: known.length === 1 ? "Er is één kant gemeten, dus dat is ook je totaal." : `(${known.join(" + ")}) : ${known.length} = ${total}%.`,
      blocks: [{ title: "De zes kanten", link: true, rows: list.map((a) => [a.name, a.percent == null ? "–" : a.percent + "%", a.percent == null ? null : a.percent / 100]), note: "Alles telt even zwaar. Wat niet gemeten is telt niet mee; het is geen nul." }] };
  }
  const a = list.find((x) => x.name === name); if (!a) return null;
  const days = week(today), per = a.percent == null ? "–" : a.percent + "%";
  const detail = (sum, ...blocks) => ({ name, value: per, sum: a.percent == null ? a.how : sum, blocks, lift: a.lift });
  const p = (v) => (v == null ? null : pct(v) + "%");
  if (name === "Geluk") {
    const now = mean(known(f.happiness, days)) ?? 0, was = mean(known(f.happiness, week(addDays(today, -7))));
    return detail(`Gemiddeld een ${nl(now, 1)} van de 10. Dat is ${per}.${was == null ? "" : ` De week ervoor was het een ${nl(was, 1)}.`}`,
      { title: "Je check-ins", rows: days.map((d) => { const v = f.happiness[d]; return [label(d, today), v == null ? "geen check-in" : nl(v, 1), v == null ? null : v / 10]; }), note: "Je cijfer komt uit vier vragen. Je stemming en hoe tevreden je bent tellen dubbel, energie en rust één keer." });
  }
  if (name === "Lichaam") {
    const [s, w, t] = bodyParts(f, today, today), parts = [["slaap", s], ["stappen", w], ["training", t]].filter(([, v]) => v != null).map(([n, v]) => `${n} ${p(v)}`);
    const tr = days.filter((d) => f.trained?.[d] > 0).map((d) => [label(d, today), `${f.trained[d]} min`]);
    return detail(parts.length === 1 ? `Alleen ${parts[0]} is gemeten.` : `Het gemiddelde van ${parts.slice(0, -1).join(", ")} en ${parts.at(-1)} is ${per}.`,
      { title: "Slaap", value: p(s), rows: days.map((d) => { const m = f.sleep[d]; return [label(d, today), m == null ? "niet gemeten" : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, m == null ? null : m / SLEEP_GOAL]; }), note: "Zeven uur per nacht is 100%. Langer slapen telt niet extra." },
      { title: "Stappen", value: p(w), rows: days.map((d) => { const n = f.steps[d]; return [label(d, today), n == null ? "niet gemeten" : nl(n) + (d === today ? ", telt morgen mee" : ""), n == null ? null : n / STEP_GOAL]; }), note: `${nl(STEP_GOAL)} stappen per dag is 100%.` },
      { title: "Training", value: p(t), rows: tr.length ? tr : [["Deze week nog geen training", ""]], note: `${TRAIN_GOAL} minuten per week is 100%. Gewoon wandelen telt bij je stappen.` });
  }
  if (name === "Verplichtingen") {
    const done = f.doneTasks.filter(([, d]) => d > addDays(today, -7));
    return detail(`${f.tasksDone7} afgerond en ${f.tasksOpen} open. Dus ${f.tasksDone7} van de ${f.tasksDone7 + f.tasksOpen} is ${per}.`,
      { title: "Staat nog open", value: f.tasksOpen, rows: f.due.map((x) => { const n = daysBetween(dayKey(x.due_at), today); return [x.title, n === 0 ? "vandaag" : n === 1 ? "1 dag te laat" : `${n} dagen te laat`]; }) },
      { title: "Afgerond in zeven dagen", value: done.length, rows: done.map(([t, d]) => [t, label(d, today)]), note: "Routines en onderdelen van een taak tellen niet mee. Taken voor later ook niet." });
  }
  if (name === "Discipline") {
    const n = habits.filter((x) => promiseRate(x, counts, today, today, dayKey) != null).length;
    return detail(n === 1 ? `Eén ding telt mee, dus dat is ook je stand: ${per}.` : `Van elk ding tellen we hoe vaak het lukte. Het gemiddelde van die ${n} is ${per}.`, ...disciplineBlocks(habits, counts, today, dayKey));
  }
  if (name === "Vrijheid") {
    const m = f.balance != null && f.monthlySpent > 0 ? Math.max(0, f.balance / f.monthlySpent) : 0;
    return detail(`${euro(f.balance ?? 0)} gedeeld door ${euro(f.monthlySpent ?? 0)} per maand is ${nl(m, 1)} ${nl(m, 1) === "1,0" ? "maand" : "maanden"}. Drie maanden is 100%, dus je staat op ${per}.`,
      { title: "Op je rekeningen", value: f.balance == null ? null : euro(f.balance), rows: f.accounts.map((x) => [x.name, euro(+x.balance)]) },
      { title: "Uitgegeven per maand", value: f.monthlySpent == null ? null : euro(f.monthlySpent), rows: f.months.map((x) => [cap(month(x.key)), euro(x.spent)]), note: "Het gemiddelde van de laatste hele maanden, hooguit drie. Geld tussen je eigen rekeningen telt niet mee." });
  }
  const scores = goals.map((g) => goalScore(g, f, habits, counts, today, dayKey)), n = scores.filter((x) => x.part != null).length;
  return detail(n === 1 ? `Eén doel telt mee, dus dat is ook je stand: ${per}.` : `Het gemiddelde van je ${n} doelen is ${per}.`, ...goalBlocks(scores, today));
}

/** De vakjes van de opdracht als één tekst, en terug. Zelfde vorm als Answers.kt op je telefoon; verander ze samen. */
export const joinAnswers = (fill, answers) => fill.map((f, i) => [f.ask, (answers[i] || "").trim()]).filter(([, a]) => a).map(([q, a]) => `${q}\n${a}`).join("\n\n");
export function splitAnswers(fill, text) {
  if (!fill?.length) return null;
  if (!text.trim()) return fill.map(() => "");
  const full = "\n\n" + text.trim(); let from = 0;
  const starts = fill.map((f) => { const at = full.indexOf(`\n\n${f.ask}\n`, from); if (at >= 0) from = at + 1; return at; });
  if (starts.find((x) => x >= 0) !== 0) return null;
  return fill.map((f, i) => (starts[i] < 0 ? "" : full.slice(starts[i] + f.ask.length + 3, starts.slice(i + 1).find((x) => x >= 0) ?? full.length).trim()));
}
/** Alleen wat jij schreef, zonder de vragen, voor het kleine vlak op Vandaag. */
export const mineOf = (fill, text) => (splitAnswers(fill, text || "") ?? [text]).map((a) => a.trim().replace(/\s+/g, " ")).filter(Boolean).join(" · ");
