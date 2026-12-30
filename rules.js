// Dezelfde rekenregels als de Android-app, zodat web en telefoon elkaar nooit tegenspreken.
// Geld: IncomeRules.kt en InsightsViewModel.kt. Reeksen: SeriesExpansion.kt. Terugkerende taken: TaskRepository.kt.

export const CATEGORY = {
  boodschappen: "Boodschappen", eten_drinken: "Eten en drinken", vervoer: "Vervoer", wonen: "Wonen", verzekering_zorg: "Verzekering en zorg",
  energie_telecom: "Energie en telecom", abonnementen: "Abonnementen", shopping: "Shopping", vrije_tijd: "Vrije tijd", gezondheid: "Gezondheid",
  belasting: "Belasting", inkomen: "Inkomen", personen: "Personen", sparen: "Sparen", cash: "Contant geld", overboeking: "Eigen overboekingen",
  alcohol: "Alcohol", roken: "Roken", drugs: "Drugs", uitgaan: "Uitgaan", overig: "Overig",
};
const PURPOSE = {
  "Boodschappen": "boodschappen", "Uitgaan": "uitgaan", "Alcohol": "alcohol", "Roken": "roken", "Drugs": "drugs", "Cadeau of lenen": "personen", "Overig": "overig",
  "Inkomen": "inkomen", "Terugbetaling": "terugontvangen", "Van iemand": "personen", "Eigen geld": "overboeking", "Huur huisgenoot": "inkomen",
  "Vervoer": "vervoer", "Eten en drinken": "eten_drinken", "Cadeau gekregen": "personen", "Iets verkocht": "terugontvangen", "Lening": "terugontvangen",
};
const NOT_SPENDING = new Set(["overboeking", "sparen", "terugontvangen", "onzeker"]);
const SALARY = /\b(salaris|loon|uitkering|toeslag|studiefinanciering)\b/i;

export const whoOf = (t) => ((t.counterparty || "").trim() || (t.description || "").trim() || "Onbekend");
export const catOf = (t) => PURPOSE[t.purpose] ?? t.category ?? null;
const keyOf = (t) => whoOf(t).toLowerCase();
const firstWord = (t) => keyOf(t).split(/[ *.]/)[0];

export function prepareIncome(all) {
  const answers = {}, months = {}, paidTo = new Set();
  [...all].sort((a, b) => a.booked_on.localeCompare(b.booked_on)).forEach((t) => {
    if (+t.amount > 0) { if (t.purpose != null) answers[keyOf(t)] = t.purpose; (months[keyOf(t)] ??= new Set()).add(t.booked_on.slice(0, 7)); }
    if (+t.amount < 0) paidTo.add(firstWord(t));
  });
  return all.map((raw) => {
    if (+raw.amount <= 0) return raw;
    const t = raw.purpose == null ? { ...raw, purpose: answers[keyOf(raw)] ?? null } : raw;
    if (t.purpose != null || SALARY.test(t.description || "")) return t;
    if (t.category === "inkomen") return months[keyOf(t)].size >= 2 ? t : { ...t, category: "onzeker" };
    if (["personen", "overboeking", "sparen"].includes(t.category)) return t;
    return +t.amount >= 25 && !paidTo.has(firstWord(t)) ? { ...t, category: "onzeker" } : t;
  });
}

const spendingOf = (t) => { const c = catOf(t); if (NOT_SPENDING.has(c) || (+t.amount > 0 && (c === "inkomen" || c === "personen"))) return 0; return -t.amount; };
const incomeOf = (t) => (catOf(t) === "inkomen" && +t.amount > 0 ? +t.amount : 0);

export function monthReport(tx, month) {
  const cur = prepareIncome(tx).filter((t) => t.booked_on.startsWith(month));
  const cats = new Map();
  cur.forEach((t) => { const c = catOf(t); if (!NOT_SPENDING.has(c) && c !== "inkomen") cats.set(c, (cats.get(c) || 0) + spendingOf(t)); });
  const categories = [...cats].filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).map(([c, v]) => [CATEGORY[c] ?? "Nog niet ingedeeld", v]);
  return {
    income: cur.reduce((s, t) => s + incomeOf(t), 0),
    spent: categories.reduce((s, [, v]) => s + v, 0),
    fixed: cur.filter((t) => t.is_fixed_cost).reduce((s, t) => s + spendingOf(t), 0),
    categories,
  };
}

// ---------- herhalen ----------
// k perioden verder, gerekend vanaf de start: 31 januari wordt 28 februari en daarna weer 31 maart. De kloktijd blijft gelijk bij zomer- en wintertijd.
function step(start, freq, n) {
  const d = new Date(start);
  if (freq === "DAILY") d.setDate(d.getDate() + n);
  else if (freq === "WEEKLY") d.setDate(d.getDate() + 7 * n);
  else {
    const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + (freq === "YEARLY" ? 12 * n : n));
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d;
}
function rule(rrule) {
  const p = Object.fromEntries((rrule || "").replace(/^RRULE:/, "").split(";").map((x) => x.split("=")));
  return ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(p.FREQ) ? { freq: p.FREQ, every: Math.max(1, parseInt(p.INTERVAL) || 1) } : null;
}
function interval(text) { // Postgres: "1 day 02:30:00"
  let days = 0, ms = 0;
  const re = /(-?\d+)\s+(year|mon|day)|(-?)(\d+):(\d+)(?::([\d.]+))?/g;
  for (let m; (m = re.exec(text || "01:00:00"));) {
    if (m[2]) days += +m[1] * { year: 365, mon: 30, day: 1 }[m[2]];
    else ms += (m[3] ? -1 : 1) * (+m[4] * 36e5 + +m[5] * 6e4 + (+m[6] || 0) * 1e3);
  }
  return { days, ms };
}

/** Losse afspraken plus alle keren van een reeks in [from, to); gewijzigde of verwijderde keren vervangen het origineel. */
export function occurrences(rows, series, from, to) {
  const out = rows.filter((r) => !r.is_cancelled && new Date(r.starts_at) < to && new Date(r.ends_at) >= from);
  const replaced = new Set(rows.filter((r) => r.series_id && r.recurrence_id).map((r) => r.series_id + +new Date(r.recurrence_id)));
  for (const s of series) {
    const r = rule(s.rrule); if (!r) continue;
    const start = new Date(s.dtstart), until = s.until_at ? new Date(s.until_at) : null, len = interval(s.duration);
    for (let k = 0; k < 20000; k++) {
      const a = step(start, r.freq, k * r.every);
      if (a >= to || (until && a > until)) break;
      const b = s.all_day ? step(a, "DAILY", len.days + Math.floor(len.ms / 864e5)) : new Date(step(a, "DAILY", len.days).getTime() + len.ms);
      if (b < from || replaced.has(s.id + +a)) continue;
      out.push({ id: s.id + ":" + k, series_id: s.id, recurrence_id: a.toISOString(), kind: s.kind, origin: s.origin, important: s.important, description: s.description, title: s.title, location_text: s.location_text, all_day: s.all_day, starts_at: a.toISOString(), ends_at: b.toISOString() });
    }
  }
  return out.sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at) || y.all_day - x.all_day);
}

/** Volgende datum van een terugkerende taak, altijd na vandaag. null als de taak niet terugkomt. */
export function nextDue(task, now = new Date()) {
  const r = rule(task.rrule); if (!r) return null;
  const endToday = new Date(now); endToday.setHours(23, 59, 59, 999);
  let d = step(task.due_at ? new Date(task.due_at) : new Date(new Date(now).setHours(0, 0, 0, 0)), r.freq, 1);
  while (d <= endToday) d = step(d, r.freq, 1);
  return d;
}
