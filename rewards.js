// Prestaties en punten, berekend uit wat er al in LifeOS staat. Vaste regels, geen AI, niets in te vullen.
// Gelijk aan Rewards.kt in de app; test/rewards.json bewaakt dat.
import { addDays, mondayOf } from "./home.js";

/** Vanaf deze maandag telt alles mee. */
export const START = "2026-11-30";
const POINTS = { sport: 10, task: 2, promise: 3, night: 2, saved: 25, level: 50 };
export const STEP = 250; // zoveel punten per niveau
export const CATS = { drugs: ["drugs"], fun: ["uitgaan", "alcohol", "roken"] };
const weeks = (n) => (n === 1 ? "week" : `${n} weken`);
/** unit: waar je naartoe telt. say: wat je hoort als je het haalt. */
export const GOALS = [
  { key: "sport", title: "Sportweek", how: "Drie dagen sporten in een week, zo vaak mogelijk op rij", unit: "op rij", levels: [1, 2, 4, 8, 12, 26], say: (n) => (n === 1 ? "Yo, lekker man! Een hele week goed gesport." : `Lekker bezig! Al ${n} weken op rij goed gesport.`) },
  { key: "count", title: "Trainingen", how: "Elke dag waarop je traint telt", unit: "trainingen", levels: [10, 25, 50, 100, 200], say: (n) => `${n} trainingen! Dat pakt niemand je meer af.` },
  { key: "mix", title: "Alleskunner", how: "Drie verschillende sporten in een week", unit: "weken", levels: [1, 4, 10], say: (n) => (n === 1 ? "Drie sporten in een week. Zo word je triatleet." : `Al ${n} weken met drie sporten. Beest!`) },
  { key: "drugs", title: "Minder naar drugs", how: "Een week met duidelijk minder dan je normaal uitgeeft", unit: "op rij", levels: [1, 2, 4, 8, 12], say: (n) => `Goed bezig, joh! ${n === 1 ? "Een week" : `Al ${weeks(n)} op rij`} weinig geld naar drugs.` },
  { key: "fun", title: "Zuinig op stap", how: "Een week met minder naar uitgaan, alcohol en roken", unit: "op rij", levels: [1, 2, 4, 8, 12], say: (n) => `Netjes! ${n === 1 ? "Een week" : `Al ${weeks(n)} op rij`} minder uitgegeven aan uitgaan, alcohol en roken.` },
  { key: "tasks", title: "Afvinker", how: "Elke taak die je afmaakt telt", unit: "taken", levels: [10, 25, 50, 100, 250, 500], say: (n) => `${n} taken af. Zoveel hoef je er niet meer aan te denken.` },
  { key: "promise", title: "Woord gehouden", how: "Elke dag minstens één gewoonte halen", unit: "dagen op rij", levels: [3, 7, 14, 30, 60, 100], say: (n) => `${n} dagen op rij je woord gehouden. Sterk!` },
  { key: "sleep", title: "Goed geslapen", how: "Vijf nachten van zeven uur in een week", unit: "op rij", levels: [1, 2, 4, 8], say: (n) => `${n === 1 ? "Een week" : `Al ${weeks(n)} op rij`} goed geslapen. Dat voel je overal.` },
];
export const niveau = (points) => Math.floor(points / STEP) + 1;

const uniq = (l) => [...new Set(l)].sort();
/** hits: [{ at, day }], at is een week of dag; step is de afstand tussen twee op rij. Geeft per stap hoe lang de reeks is. */
const runs = (hits, step) => hits.reduce((all, h) => [...all, { ...h, n: all.length && addDays(all.at(-1).at, step) === h.at ? all.at(-1).n + 1 : 1 }], []);

/** Weken waarin je duidelijk minder uitgaf dan het gemiddelde van de vier weken ervoor. Een week telt pas mee als de bank ook van erna betalingen kent. */
function savings(money, cats, today) {
  if (!money.length) return { hits: [], saved: 0, known: false };
  const first = money.map((t) => t.day).sort()[0], last = money.map((t) => t.day).sort().at(-1), sum = {};
  money.filter((t) => t.amount < 0 && cats.includes(t.category)).forEach((t) => { const w = mondayOf(t.day); sum[w] = (sum[w] || 0) - t.amount; });
  const hits = []; let saved = 0, end = null, w0 = mondayOf(first); if (w0 < first) w0 = addDays(w0, 7); // een halve eerste week telt niet
  for (let w = START; addDays(w, 7) <= last && addDays(w, 8) <= today; w = addDays(w, 7)) {
    end = w; const before = [1, 2, 3, 4].map((i) => addDays(w, -7 * i)).filter((b) => b >= w0);
    const avg = before.length >= 2 ? before.reduce((s, b) => s + (sum[b] || 0), 0) / before.length : 0, now = sum[w] || 0;
    const ever = Object.keys(sum).some((k) => k < w);
    if (before.length >= 2 && ever && w >= w0 && (now === 0 || now <= avg * .8)) { hits.push({ at: w, day: addDays(w, 7), saved: Math.max(0, avg - now) }); saved += Math.max(0, avg - now); }
  }
  return { hits, saved, end, known: Object.keys(sum).length > 0 };
}

/**
 * x: { today, workouts: [{ day, sport, minutes }], tasks: [dag], promises: [{ id, day }], nights: [{ day, minutes }], money: [{ day, amount, category }] }
 * Geeft { points, week, goals: [{ ...GOALS, value, next, earned: [{ level, day }], saved }] }. Een doel zonder gegevens blijft weg.
 */
export function rewards(x) {
  const ok = (d) => d >= START && d <= x.today, perWeek = (l) => l.reduce((m, v) => ((m[mondayOf(v.day)] ||= []).push(v), m), {});
  const sport = x.workouts.filter((w) => ok(w.day) && w.minutes >= 10), days = uniq(sport.map((w) => w.day)), tasks = x.tasks.filter(ok).sort();
  const promises = uniq(x.promises.filter((p) => ok(p.day)).map((p) => p.day + "|" + p.id)).map((s) => ({ day: s.slice(0, 10) })), nights = uniq(x.nights.filter((n) => ok(n.day) && n.minutes >= 420).map((n) => n.day)).map((day) => ({ day }));
  const thisWeek = mondayOf(x.today), late = (w) => w >= addDays(thisWeek, -7); // deze week kan nog, dus vorige week houdt de reeks levend
  const weekly = (list, n) => runs(Object.entries(perWeek(list)).sort(([a], [b]) => (a < b ? -1 : 1)).filter(([, l]) => l.length >= n).map(([at, l]) => ({ at, day: l[n - 1].day })), 7);
  const streak = (r, alive) => ({ value: r.length && alive(r.at(-1).at) ? r.at(-1).n : 0, at: (n) => r.find((h) => h.n >= n)?.day });
  const count = (l) => ({ value: l.length, at: (n) => l[n - 1] });
  const mix = Object.entries(perWeek(sport)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, l]) => { const s = l.sort((a, b) => (a.day < b.day ? -1 : 1)), seen = new Set(); return s.find((w) => seen.add(w.sport).size === 3)?.day; }).filter(Boolean);
  const cut = Object.fromEntries(Object.entries(CATS).map(([k, c]) => [k, savings(x.money, c, x.today)]));
  const spend = (k) => ({ ...streak(runs(cut[k].hits, 7), (w) => w === cut[k].end), saved: Math.round(cut[k].saved), hide: !cut[k].known });
  const all = { sport: streak(weekly(days.map((day) => ({ day })), 3), late), count: count(days), mix: count(mix), drugs: spend("drugs"), fun: spend("fun"), tasks: count(tasks),
    promise: streak(runs(uniq(promises.map((p) => p.day)).map((d) => ({ at: d, day: d })), 1), (d) => d >= addDays(x.today, -1)), sleep: { ...streak(weekly(nights, 5), late), hide: !x.nights.length } };
  const goals = GOALS.filter((g) => !all[g.key].hide).map((g) => {
    const v = all[g.key], earned = g.levels.map((level) => ({ level, day: v.at(level) })).filter((e) => e.day);
    return { ...g, value: v.value, next: g.levels[earned.length] ?? null, earned, saved: v.saved || 0 };
  });
  const cap = (l, max) => { const n = {}; return l.filter((d) => (n[d] = (n[d] || 0) + 1) <= max); };
  const got = [...days.map((d) => [d, POINTS.sport]), ...cap(tasks, 5).map((d) => [d, POINTS.task]), ...cap(promises.map((p) => p.day), 3).map((d) => [d, POINTS.promise]), ...nights.map((n) => [n.day, POINTS.night]),
    ...Object.values(cut).flatMap((c) => c.hits.map((h) => [h.day, POINTS.saved])), ...goals.flatMap((g) => g.earned.map((e) => [e.day, POINTS.level]))];
  const total = (l) => l.reduce((s, [, p]) => s + p, 0);
  return { points: total(got), week: total(got.filter(([d]) => d >= thisWeek)), goals };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SEEN = "rewards-seen";
/** Het scherm. Wat je sinds de vorige keer haalde staat bovenaan in het feestelijk. */
export function rewardsHtml(r, today) {
  let seen; try { seen = new Set(JSON.parse(localStorage.getItem(SEEN) || "[]")); } catch { seen = new Set(); }
  const ids = r.goals.flatMap((g) => g.earned.map((e) => `${g.key}:${e.level}`)), fresh = r.goals.flatMap((g) => { const e = g.earned.at(-1); return e && !seen.has(`${g.key}:${e.level}`) ? [{ g, e }] : []; }).sort((a, b) => (a.e.day < b.e.day ? 1 : -1)).slice(0, 3);
  const n = niveau(r.points), left = n * STEP - r.points, when = (d) => (d === today ? "vandaag" : new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "long" }));
  const card = (g) => { const top = g.earned.at(-1); return `<div class="card prize ${top ? "won" : ""}"><div class="medal" aria-hidden="true">${top ? top.level : "–"}</div><div class="grow"><h3>${esc(g.title)}</h3>
      <p>${esc(top ? g.say(top.level) : g.how)}</p>${g.saved ? `<p class="plus">€ ${g.saved} minder dan normaal</p>` : ""}
      ${g.next ? `<div class="meter" role="progressbar" aria-label="${esc(g.title)}" aria-valuemin="0" aria-valuemax="${g.next}" aria-valuenow="${Math.min(g.value, g.next)}"><i style="width:${Math.min(100, g.value / g.next * 100)}%"></i></div><span class="sub">${g.value} van ${g.next} ${esc(g.unit)}</span>` : `<span class="sub">Alles gehaald</span>`}</div></div>`; };
  return { html: `<div class="card score"><div><b>${r.points.toLocaleString("nl-NL")}</b> punten</div><div class="sub">Niveau ${n}${r.week ? `, deze week ${r.week} erbij` : ""}</div><div class="meter" aria-hidden="true"><i style="width:${(STEP - left) / STEP * 100}%"></i></div><span class="sub">Nog ${left} tot niveau ${n + 1}</span></div>
    ${fresh.map(({ g, e }) => `<div class="card fresh" role="status"><div class="medal" aria-hidden="true">${e.level}</div><div><b>${esc(g.say(e.level))}</b><div class="sub">${esc(g.title)}, gehaald ${when(e.day)}. 50 punten erbij.</div></div></div>`).join("")}
    <div class="prizes">${[...r.goals].sort((a, b) => !!b.earned.length - !!a.earned.length).map(card).join("")}</div>`,
  seen: () => { try { localStorage.setItem(SEEN, JSON.stringify(ids)); } catch {} } };
}
