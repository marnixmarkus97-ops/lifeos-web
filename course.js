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
  const f = { happiness: {}, sleep: {}, steps: {}, trained: null, workouts28: 0, tasksDone7: 0, tasksDone28: 0, tasksOpen: 0, nextTask: null, doneTasks: [], due: [], accounts: [], months: [], balance: null, monthlySpent: null, monthlyLeft: null };
  (raw.moods || []).forEach((m) => { const h = happiness(m); if (h != null) f.happiness[m.mood_date] = h; });
  (raw.sleep || []).filter((s) => (s.duration_min || 0) >= 60).forEach((s) => { const d = dayKey(s.end_at); f.sleep[d] = (f.sleep[d] || 0) + s.duration_min; });
  (raw.steps || []).forEach((s) => { f.steps[dayKey(s.start_at)] = Math.trunc(+s.value); });
  if (raw.workouts) {
    const real = raw.workouts.filter((w) => w.kind !== "everyday" && w.sport !== "walking");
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

function discipline(habits, counts, end, today, dayKey) {
  let done = 0, all = 0;
  habits.forEach((h) => week(end).forEach((d) => {
    if (h.created_at && dayKey(h.created_at) > d) return;
    const ok = (counts[h.id]?.[d] || 0) >= h.target_per_period;
    if (ok) done++;
    if (ok || d !== today) all++;
  }));
  return [done, all];
}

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

  const [d, all] = discipline(habits, counts, today, today, dayKey), [pd, pall] = discipline(habits, counts, before, today, dayKey);
  const left = habits.find((x) => (counts[x.id]?.[today] || 0) < x.target_per_period);
  const steady = {
    name: "Discipline", percent: all ? pct(d / all) : null, change: all && pall ? pct(d / all) - pct(pd / pall) : null,
    how: all ? `${d} van ${all} keer deed je wat je jezelf beloofde: je gewoontes en je opdracht.` : "Nog niet gemeten. Dit begint met je eerste opdracht.",
    lift: !all ? "Doe de opdracht van vandaag." : left ? `Nog te doen vandaag: ${left.title.toLowerCase()}.` : "Vandaag heb je alles gedaan wat je beloofde.",
  };

  const months = f.balance != null && f.monthlySpent > 0 ? Math.max(0, f.balance / f.monthlySpent) : null;
  const freedom = {
    name: "Vrijheid", percent: months == null ? null : pct(months / BUFFER_MONTHS), change: null,
    how: months == null ? "Nog niet gemeten. Dit komt van je bankkoppeling." : `Van wat er op je rekeningen staat kun je ${nl(months, 1)} ${nl(months, 1) === "1,0" ? "maand" : "maanden"} leven. Drie maanden is 100%.`,
    lift: months == null ? "Koppel je bank bij Rekeningen op je telefoon." : months < BUFFER_MONTHS ? "Zet op de dag na je salaris meteen een vast bedrag opzij." : "Je buffer staat. Alles wat je nu spaart is echte keuzeruimte.",
  };

  const measured = goals.filter((g) => +g.target_value > 0).map((g) => [g, Math.min(1, Math.max(0, g.current_value / g.target_value))]);
  const low = measured.filter(([, p]) => p < 1).sort((x, y) => x[1] - y[1])[0]?.[0];
  const aims = {
    name: "Doelen", percent: measured.length ? pct(mean(measured.map(([, p]) => p))) : null, change: null,
    how: measured.length ? `Gemiddeld over ${measured.length} ${measured.length === 1 ? "doel" : "doelen"} met een getal.` : "Nog geen doel met een getal erbij.",
    lift: low ? `Zet vandaag één stap voor ${low.title[0].toLowerCase() + low.title.slice(1)}.` : measured.length ? "Alles gehaald. Tijd voor iets groters." : "Kies één doel voor dit jaar, met een getal en een datum.",
  };
  return [happy, body, duties, steady, freedom, aims];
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
    const [d, all] = discipline(habits, counts, today, today, dayKey);
    return detail(`${d} van de ${all} keer gelukt. Dat is ${per}.`, { title: "Per gewoonte, laatste zeven dagen", rows: habits.map((x) => {
      const dots = [...days].reverse().map((k) => (x.created_at && dayKey(x.created_at) > k ? null : (counts[x.id]?.[k] || 0) >= x.target_per_period ? true : k === today ? null : false));
      return [x.title, `${dots.filter((o) => o === true).length} van ${dots.filter((o) => o != null).length}`, null, dots];
    }), note: "Een gewoonte telt vanaf de dag dat je begon. Vandaag telt pas mee als het gelukt is." });
  }
  if (name === "Vrijheid") {
    const m = f.balance != null && f.monthlySpent > 0 ? Math.max(0, f.balance / f.monthlySpent) : 0;
    return detail(`${euro(f.balance ?? 0)} gedeeld door ${euro(f.monthlySpent ?? 0)} per maand is ${nl(m, 1)} ${nl(m, 1) === "1,0" ? "maand" : "maanden"}. Drie maanden is 100%, dus je staat op ${per}.`,
      { title: "Op je rekeningen", value: f.balance == null ? null : euro(f.balance), rows: f.accounts.map((x) => [x.name, euro(+x.balance)]) },
      { title: "Uitgegeven per maand", value: f.monthlySpent == null ? null : euro(f.monthlySpent), rows: f.months.map((x) => [cap(month(x.key)), euro(x.spent)]), note: "Het gemiddelde van de laatste hele maanden, hooguit drie. Geld tussen je eigen rekeningen telt niet mee." });
  }
  const n = goals.filter((g) => +g.target_value > 0).length;
  return detail(n === 1 ? "Eén doel met een getal, dus dat is ook je stand." : `Het gemiddelde van je ${n} doelen met een getal is ${per}.`,
    { title: "Je doelen", rows: goals.map((g) => (+g.target_value > 0 ? [g.title, `${amount(g.current_value)} van ${amount(g.target_value)} ${g.unit || ""}`.trim(), Math.min(1, Math.max(0, g.current_value / g.target_value))] : [g.title, "geen getal, telt niet mee"])) });
}
