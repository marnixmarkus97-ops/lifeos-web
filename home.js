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
