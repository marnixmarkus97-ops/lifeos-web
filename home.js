// Regels van Home, Taken en de week, gelijk aan TaskFormat.kt, Habits.kt, AgendaModels.kt en WeekGrid.kt in de Android-app.
export const dayKey = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
export const addDays = (day, n) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const mondayOf = (day) => addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
/** In december kijk je al naar het volgende jaar. */
export const focusYear = (day) => +day.slice(0, 4) + (day.slice(5, 7) === "12" ? 1 : 0);

const RANK = { urgent: 3, high: 2, normal: 1, low: 0 };
const rank = (t) => RANK[t.priority] ?? 1;
/** 0 = moet, 1 = taak, 2 = routine. */
export const taskKind = (t) => (rank(t) >= 2 ? 0 : t.priority === "low" || /FREQ=DAILY/.test(t.rrule || "") ? 2 : 1);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const order = (a, b) => cmp(a.due_at ? dayKey(a.due_at) : "9", b.due_at ? dayKey(b.due_at) : "9") || cmp(!!a.due_all_day, !!b.due_all_day) || (a.due_all_day ? 0 : cmp(a.due_at || "", b.due_at || "")) || rank(b) - rank(a);
export const homeOrder = (a, b) => taskKind(a) - taskKind(b) || order(a, b);
export const dueToday = (tasks, t) => tasks.filter((x) => x.due_at && dayKey(x.due_at) <= t);

export function groupTasks(tasks, t) {
  const g = { Moet: [], Verlopen: [], Vandaag: [], Morgen: [], "Komende 7 dagen": [], Later: [], "Zonder datum": [], Routines: [] };
  for (const x of tasks) {
    const k = taskKind(x), d = x.due_at && dayKey(x.due_at);
    g[k === 0 ? "Moet" : k === 2 ? "Routines" : !d ? "Zonder datum" : d < t ? "Verlopen" : d === t ? "Vandaag" : d === addDays(t, 1) ? "Morgen" : d <= addDays(t, 7) ? "Komende 7 dagen" : "Later"].push(x);
  }
  return Object.entries(g).filter(([, l]) => l.length).map(([n, l]) => [n, l.sort(order)]);
}

/** Valt een afspraak op die dag? Bij een hele dag is het einde de laatste dag zelf. */
export function onDay(e, day) {
  const s = dayKey(e.starts_at), end = e.all_day ? dayKey(e.ends_at) : dayKey(new Date(e.ends_at) - 1);
  return s <= day && (end < s ? s : end) >= day;
}

/** Zet overlappende afspraken naast elkaar: elk groepje dat elkaar raakt deelt de breedte. */
export function layout(items) {
  const out = []; let group = [], ends = [], until = -1;
  const close = () => { group.forEach((x) => (x.cols = ends.length)); group = []; ends = []; };
  for (const x of [...items].sort((p, q) => p.a - q.a || q.b - p.b)) {
    if (x.a >= until) close();
    let col = ends.findIndex((e) => e <= x.a); if (col < 0) col = ends.length;
    const end = Math.max(x.b, x.a + 30); // korte afspraken worden groter getekend
    ends[col] = end; until = Math.max(group.length ? until : -1, end);
    const y = { ...x, col, cols: 1 }; group.push(y); out.push(y);
  }
  close(); return out;
}

/** Dagen op rij gehaald. Vandaag breekt de reeks niet als het nog moet. */
export function streakOf(counts, target, t) {
  let d = (counts.get(t) || 0) >= target ? t : addDays(t, -1), n = 0;
  while ((counts.get(d) || 0) >= target) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- je jaar: gelijk aan YearPlan.kt in de Android-app ----------
const FINAL_DAYS = 28;
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const maxDay = (a, b) => (a > b ? a : b), minDay = (a, b) => (a < b ? a : b);
/** 31 december is de standaard van een nieuw doel: dat geldt het hele jaar en heeft geen eigen moment. */
export const hasDate = (g) => g.ends_on.slice(5) !== "12-31";
/** Een wedstrijd of evenement: die dag kun je zelf niet verschuiven. */
export const isFixed = (g) => (g.measure || "manual") !== "manual";
export const finalFrom = (g) => maxDay(addDays(g.ends_on, 1 - FINAL_DAYS), g.starts_on || "");
export const dated = (goals, t) => goals.filter((g) => hasDate(g) && g.ends_on >= t && +g.ends_on.slice(0, 4) <= focusYear(t)).sort((a, b) => cmp(a.ends_on, b.ends_on));
/** Plaats van een dag in het jaar, van 0 tot 1. */
export const yearPart = (day, year) => Math.min(1, Math.max(0, (daysBetween(year + "-01-01", day) + 0.5) / (daysBetween(year + "-01-01", year + 1 + "-01-01"))));
/** Een afspraak van minstens drie dagen, zoals een vakantie. */
export const tripsOf = (events) => events.map((e) => ({ title: e.title, start: dayKey(e.starts_at), end: dayKey(e.ends_at) })).filter((x) => x.end >= addDays(x.start, 2));

export function clashes(goals, trips, t) {
  const list = dated(goals, t), groups = [];
  for (const g of list) {
    const last = groups.at(-1)?.at(-1);
    if (last && daysBetween(last.ends_on, g.ends_on) < FINAL_DAYS) groups.at(-1).push(g); else groups.push([g]);
  }
  const names = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " en " + l.at(-1));
  const pileAdvice = (l) => {
    const free = l.filter((g) => !isFixed(g)).map((g) => g.title);
    if (!free.length) return "Deze data staan vast, dus verdeel je training ruim van tevoren.";
    if (free.length < l.length) return `${names(l.filter(isFixed).map((g) => g.title))} staat vast, dus verzet ${names(free)} of zorg dat het eerder klaar is.`;
    return `Schuif er één op, of zorg dat ${l[0].title} eerder klaar is.`;
  };
  const piles = groups.filter((l) => l.length > 1).map((l) => {
    const n = daysBetween(l[0].ends_on, l.at(-1).ends_on);
    return { from: l.map(finalFrom).reduce(minDay), to: l.at(-1).ends_on, title: `${names(l.map((g) => g.title))} eindigen ${n === 0 ? "op dezelfde dag" : n === 1 ? "één dag na elkaar" : `binnen ${n} dagen`}`,
      advice: "De zwaarste weken vallen samen. " + pileAdvice(l) };
  });
  const seen = new Set();
  const away = list.flatMap((g) => trips.filter((x) => x.start <= g.ends_on && x.end >= maxDay(finalFrom(g), t)).filter((x) => { const k = g.id + x.title + x.start; return !seen.has(k) && seen.add(k); }).map((x) => ({
    from: maxDay(x.start, finalFrom(g)), to: minDay(x.end, g.ends_on), title: `${x.title} valt vlak voor ${g.title}`, advice: "Dan heb je minder tijd in de laatste vier weken. " + (isFixed(g) ? `${g.title} staat vast, dus begin eerder.` : "Begin eerder, of verzet er één.") })));
  return [...piles, ...away].sort((a, b) => cmp(a.from, b.from));
}
