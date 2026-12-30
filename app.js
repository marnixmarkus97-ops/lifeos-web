// LifeOS in de browser en als app op je iPhone. Zelfde Supabase en zelfde Google-account als de Android-app.
// Het dagboek blijft op je telefoon: dat is versleuteld en wordt hier nooit geladen.
import { SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_CLIENT_ID } from "./config.js";
import { demoData } from "./demo.js";
import { COURSE_HABIT, TOTAL, areas, chapterDay, coursePlace, dayNumber, detailOf, doneToday, inARow, isDone, isMonthly, isWeekly, joinAnswers, KEPT, mineOf, facts, splitAnswers, totalOf, yearAhead } from "./course.js";
import * as notes from "./notes.js";
import { catOf, monthReport, whoOf, occurrences, nextDue } from "./rules.js";
import { taskKind, groupTasks, dueToday, homeOrder, onDay, mondayOf, addDays, layout, streakOf, focusYear, hasDate, isFixed, finalFrom, dated, yearPart, tripsOf, clashes, weekSteps } from "./home.js";
import { openMenu, openTask, wireMenu, effortLabel } from "./taskmenu.js";
import { MUSCLES, SORE, bodyLine, effortWord, isMisfire, loadRatio, muscleNames, plainTitle, trainingDay } from "./training.js";
import { closetPage } from "./closet.js";
import { guestPart } from "./guest.js";
import { coachPage } from "./coach.js";
import { housePart } from "./house.js";
import { figurePanel } from "./figure/panel.js";
import { fitness } from "./figure/fit.js";
import { chooseCard } from "./choose.js";
import { kindOf } from "./choice.js";
import { START as REWARDS_FROM, rewards, rewardsHtml } from "./rewards.js";

const { createClient } = window.supabase; // supabase.js 2.49.1, zelf meegeleverd zodat er geen code van een andere site draait
const DEMO = new URLSearchParams(location.search).has("demo");
const sb = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const app = document.getElementById("app");
const tabs = document.getElementById("tabs");
const PRICE_KWH = 0.27, PRICE_GAS = 1.54;

// ---------- hulpjes ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const eur = (n, d = 0) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
const num = (n, d = 1) => new Intl.NumberFormat("nl-NL", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
const dayKey = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const today = () => dayKey(new Date());
const time = (d) => new Date(d).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
const dayName = (d) => new Date(d).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Amsterdam" });
const shortDay = (d) => new Date(d).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content; };

// Oude stand meteen tonen, stil verversen. Alleen op dit apparaat bewaard.
const PRE = DEMO ? "demo:" : "c:"; // voorbeeldgegevens en echte gegevens nooit door elkaar
const cache = {
  get: (k) => { try { return JSON.parse(sessionStorage.getItem(PRE + k)); } catch { return null; } },
  drop: (k) => sessionStorage.removeItem(PRE + k),
  set: (k, v) => { try { sessionStorage.setItem(PRE + k, JSON.stringify(v)); } catch {} },
};

// ---------- uiterlijk ----------
const LOOK_KEYS = { mode: "glow", accent: "blue", style: "soft", text: "normal" };
function look() { try { return { ...LOOK_KEYS, ...JSON.parse(localStorage.getItem("look") || "{}") }; } catch { return { ...LOOK_KEYS }; } }
function setLook(k, v) {
  const l = { ...look(), [k]: v };
  localStorage.setItem("look", JSON.stringify(l));
  document.documentElement.dataset[k] = v;
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
}

// ---------- gegevens ----------
async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }

const load = {
  async tasks() {
    if (DEMO) return demoData.tasks;
    return q(sb.from("tasks").select("id,parent_task_id,title,notes,due_at,due_all_day,priority,status,category,rrule,effort_minutes,next_step,prepared").is("deleted_at", null)
      .in("status", ["open", "in_progress", "waiting"]).order("due_at", { ascending: true, nullsFirst: false }).limit(200));
  },
  async events(days = 14, start = today()) {
    if (DEMO) return demoData.events.map((e) => ({ ...e, title: plainTitle(e.title) }));
    const from = new Date(start + "T00:00:00");
    const to = new Date(from); to.setDate(to.getDate() + days);
    const cols = "id,series_id,recurrence_id,is_cancelled,title,description,starts_at,ends_at,all_day,location_text,kind,origin,important";
    const back = new Date(from); back.setDate(back.getDate() - 31);
    const [inRange, moved, series] = await Promise.all([
      q(sb.from("events").select(cols).is("deleted_at", null).gte("ends_at", from.toISOString()).lt("starts_at", to.toISOString())),
      q(sb.from("events").select(cols).is("deleted_at", null).gte("recurrence_id", back.toISOString()).lt("recurrence_id", to.toISOString())),
      q(sb.from("recurring_events").select("id,title,description,location_text,kind,origin,important,all_day,dtstart,duration,rrule,until_at").is("deleted_at", null).lt("dtstart", to.toISOString())),
    ]);
    const rows = [...new Map([...inRange, ...moved].map((r) => [r.id, r])).values()];
    return occurrences(rows, series, from, to).map((e) => ({ ...e, title: plainTitle(e.title) }));
  },
  async money() {
    if (DEMO) return demoData.money;
    const since = new Date(); since.setDate(1); since.setMonth(since.getMonth() - 5);
    const [accounts, tx] = await Promise.all([
      q(sb.from("bank_accounts").select("id,name,balance,balance_at,account_type").is("deleted_at", null)),
      q(sb.from("transactions").select("booked_on,amount,counterparty,description,category,purpose,is_fixed_cost").gte("booked_on", dayKey(since)).order("booked_on", { ascending: false }).limit(3000)),
    ]);
    return { accounts, tx };
  },
  async energy() {
    if (DEMO) return demoData.energy;
    const since = new Date(Date.now() - 16 * 864e5);
    return q(sb.from("energy_readings").select("at,import_t1,import_t2,gas_m3").gte("at", since.toISOString()).order("at").limit(1000));
  },
  /** Gewoontes, doelen en je horloge, met dezelfde regels als Home op je telefoon. */
  async life() {
    if (DEMO) return demoData.life;
    const since = addDays(today(), -90), week = new Date(addDays(today(), -7) + "T00:00:00").toISOString();
    const [habits, logs, goals, sleep, steps] = await Promise.all([
      q(sb.from("habits").select("id,title,goal_id,target_per_period,rrule").eq("active", true).is("deleted_at", null).order("created_at")),
      q(sb.from("habit_logs").select("habit_id,log_date,value").gte("log_date", since).order("log_date", { ascending: false }).limit(1000)),
      q(sb.from("goals").select("id,title,measure,starts_on,ends_on,target_value,unit,current_value").eq("status", "active").is("deleted_at", null).or("pot.is.null,pot.neq.locked").order("created_at")),
      q(sb.from("sleep_records").select("end_at,duration_min").gte("end_at", week)).catch(() => []),
      q(sb.from("health_metrics").select("start_at,value").eq("metric", "steps").eq("aggregation", "day_total").gte("start_at", week)).catch(() => []),
    ]);
    return { habits, logs, goals, sleep, steps };
  },
  /** Vakanties en andere lange afspraken tot het eind van je doelenjaar. */
  async trips() {
    if (DEMO) return demoData.trips;
    const t = today(), end = focusYear(t) + 1 + "-01-01";
    return tripsOf(await load.events(Math.round((new Date(end) - new Date(t)) / 864e5), t));
  },
  async doneToday() {
    if (DEMO) return demoData.doneToday;
    return (await q(sb.from("tasks").select("id").is("deleted_at", null).is("parent_task_id", null).eq("status", "done").gte("completed_at", new Date(today() + "T00:00:00").toISOString()).limit(200))).length;
  },
  /** Wat je trainde en waar je spierpijn had: genoeg om te weten welke spieren hersteld zijn. */
  async training() {
    if (DEMO) return demoData.training;
    const [workouts, soreness, sleep] = await Promise.all([
      q(sb.from("workouts").select("id,start_at,duration_min,distance_m,sport,kind,perceived_effort,muscles,origin,notes").is("deleted_at", null).gte("start_at", new Date(addDays(today(), -56) + "T00:00:00").toISOString())),
      q(sb.from("muscle_soreness").select("day,muscle,level").gte("day", addDays(today(), -10))),
      q(sb.from("sleep_records").select("end_at,duration_min").gte("end_at", new Date(today() + "T00:00:00").toISOString())).catch(() => []),
    ]);
    return { workouts: workouts.filter((w) => !isMisfire(w)), soreness, sleep };
  },
  /** Alles waar je punten mee haalt, vanaf het begin. Per duizend, want meer geeft de server niet in één keer. */
  async rewards() {
    if (DEMO) return { today: today(), ...demoData.rewards };
    const from = new Date(REWARDS_FROM + "T00:00:00").toISOString(), money = addDays(REWARDS_FROM, -28);
    const all = async (make) => { const out = []; for (let i = 0; ; i += 1000) { const l = await q(make().range(i, i + 999)); out.push(...l); if (l.length < 1000) return out; } };
    const [workouts, tasks, logs, nights, tx] = await Promise.all([
      all(() => sb.from("workouts").select("start_at,duration_min,distance_m,origin,sport,kind").is("deleted_at", null).gte("start_at", from).order("start_at").order("id")),
      all(() => sb.from("tasks").select("completed_at").is("deleted_at", null).is("parent_task_id", null).eq("status", "done").gte("completed_at", from).order("completed_at").order("id")),
      all(() => sb.from("habit_logs").select("habit_id,log_date,value").gte("log_date", REWARDS_FROM).gt("value", 0).order("log_date").order("habit_id")),
      all(() => sb.from("sleep_records").select("end_at,duration_min").gte("end_at", from).order("end_at").order("id")),
      all(() => sb.from("transactions").select("booked_on,amount,category,purpose").gte("booked_on", money).order("booked_on").order("id")),
    ]);
    const day = (iso) => dayKey(new Date(iso));
    return { today: today(), workouts: workouts.filter((w) => w.kind !== "everyday" && w.sport !== "walking" && !isMisfire(w)).map((w) => ({ day: day(w.start_at), sport: w.sport, minutes: w.duration_min || 0 })), tasks: tasks.map((t) => day(t.completed_at)),
      promises: logs.map((l) => ({ id: l.habit_id, day: l.log_date })), nights: nights.map((n) => ({ day: day(n.end_at), minutes: n.duration_min || 0 })), money: tx.map((t) => ({ day: t.booked_on, amount: +t.amount, category: catOf(t) })) };
  },
  async shopping() {
    if (DEMO) return demoData.shopping;
    const lists = await q(sb.from("shopping_lists").select("id,name").eq("is_default", true).is("deleted_at", null).limit(1));
    if (!lists.length) return { list: null, items: [] };
    const items = await q(sb.from("shopping_items").select("id,name,checked,quantity,unit").eq("list_id", lists[0].id).is("deleted_at", null).order("checked").order("sort_order").limit(300));
    return { list: lists[0], items };
  },
};

// Verbruik per dag uit de uurstanden van de meter.
function energyDays(readings) {
  const byDay = new Map();
  for (let i = 1; i < readings.length; i++) {
    const a = readings[i - 1], b = readings[i];
    const kwh = (+b.import_t1 + +b.import_t2) - (+a.import_t1 + +a.import_t2);
    const gas = b.gas_m3 != null && a.gas_m3 != null ? b.gas_m3 - a.gas_m3 : null;
    if (kwh < 0 || kwh > 30) continue; // meterwissel of gat
    const k = dayKey(new Date(new Date(b.at).getTime() - 1)); // het uur hoort bij de dag waarin het begon
    const d = byDay.get(k) || { day: k, kwh: 0, gas: 0, hours: 0 };
    d.kwh += kwh; if (gas != null && gas >= 0) d.gas += gas; d.hours++;
    byDay.set(k, d);
  }
  return [...byDay.values()].sort((x, y) => x.day.localeCompare(y.day));
}

// Deze maand, met dezelfde regels als de app: eigen overboekingen, sparen en onzekere bedragen tellen niet mee.
function monthStory(money) {
  const r = monthReport(money.tx, today().slice(0, 7));
  return { ...r, top: r.categories.slice(0, 6), balance: money.accounts.reduce((s, a) => s + (+a.balance || 0), 0), recent: money.tx.slice(0, 12) };
}

// ---------- schermen ----------
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ROUTES = {
  vandaag: { label: "Vandaag", icon: svg('<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'), render: viewToday },
  leven: { label: "Leven", icon: svg('<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>'), render: viewLife },
  taken: { label: "Taken", icon: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.5 2.4 4.6-5"/>'), render: viewTasks },
  agenda: { label: "Agenda", icon: svg('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5"/>'), render: viewAgenda },
  geld: { label: "Geld", icon: svg('<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10.5h17M7 15h3"/>'), render: viewMoney },
  meer: { label: "Meer", narrow: true, icon: svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>'), render: viewMore },
};
const ICONS = {
  prestaties: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.7 4M16 6h3.5a3.5 3.5 0 0 1-3.7 4M12 13v4M8.5 20h7M12 17c-1.500 0-2.500 1-2.500 3h5c0-2-1-3-2.500-3z"/>'),
  sport: svg('<circle cx="12" cy="5" r="2.200"/><path d="M12 8v6M7 10.500l5-1.500 5 1.500M12 14l-3 6M12 14l3 6"/>'),
  training: svg('<path d="M3 12h2M19 12h2M7 7v10M17 7v10M7 12h10"/>'),
  energie: svg('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'), boodschappen: svg('<path d="M3.5 5h2.2l2 10h9.6l2-7H6.4"/><circle cx="9.5" cy="19" r="1.2"/><circle cx="16" cy="19" r="1.2"/>'),
  kleding: svg('<path d="M12 8.5V7.6a2.1 2.1 0 1 0-2.1-2.1M12 8.5l8.3 6.2a1.3 1.3 0 0 1-.8 2.3h-15a1.3 1.3 0 0 1-.8-2.3z"/>'),
  coach: svg('<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-7l-4.500 3.500v-3.500H5A1.500 1.500 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z"/>'),
  locatie: svg('<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>'),
  agenda: svg('<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>'),
  geld: svg('<rect x="3.500" y="6" width="17" height="12.500" rx="2.500"/><path d="M3.500 10h17M7 15h3"/>'),
  meer: svg('<path d="M12 5.500v.01M12 12v.01M12 18.500v.01" stroke-width="3"/>'),
  uiterlijk: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>'),
};
const SUB = {
  coach: () => coachPage({ sb, demo: DEMO, app, h, esc, header, here: () => route() === "meer/coach" }), training: viewTraining, thuis: viewHomeTraining, sport: viewSport, prestaties: viewRewards, energie: viewEnergy, boodschappen: viewShopping, kleding: viewCloset, uiterlijk: viewLook };

// Wie alleen meekijkt in de kast van een ander heeft zelf geen gegevens: die ziet alleen de kledingpagina.
let guest = DEMO ? new URLSearchParams(location.search).get("demo") === "mama" : localStorage.getItem("guest") === "1";
let guestPages = DEMO ? ["kleding", "locatie", "agenda", "geld", "huis"] : (localStorage.getItem("guest-pages") || "kleding").split(","); // wat er met een gast gedeeld is
let house = null;
const housing = () => (house ??= housePart({ sb, demo: DEMO ? demoData.house : null, toast, redraw, save: queue }));
/** Voor wie de huislijst met je deelt: geen boodschappen en niets anders van LifeOS. */
async function viewHouse() {
  const part = housing();
  await withData("house", part.read, (s) => {
    app.replaceChildren(h(`${header("Spullen voor huis")}${s.id ? part.html(s, false) : `<div class="card"><p>Deze lijst wordt niet meer met je gedeeld.</p></div>`}<button class="link" data-out>Uitloggen</button>`));
    part.wire(app, s); app.querySelector("[data-out]").addEventListener("click", signOut);
  });
}
/** Wat is er met mij gedeeld als ik zelf geen LifeOS heb? null: niet te zien, []: niets of ik heb mijn eigen gegevens. */
async function sharedWithMe(me) {
  const [closets, shares, lists] = await Promise.all([q(sb.rpc("my_closets")).catch(() => null), guests().shares().catch(() => null), q(sb.from("shopping_lists").select("user_id").is("deleted_at", null)).catch(() => null)]);
  if (!lists) return null;
  if (closets?.some((c) => c.mine) || lists.some((l) => l.user_id === me)) return [];
  const has = (p) => shares?.includes(p);
  return [...(closets?.length ? ["kleding"] : []), ...(has("place") ? ["locatie"] : []), ...(has("agenda") ? ["agenda"] : []), ...(has("money") ? ["geld"] : []), ...(lists.length ? ["huis"] : [])];
}
let guestView = null;
const guests = () => (guestView ??= guestPart({ sb, demo: DEMO ? demoData.guest : null, app, h, today, toast, show: withData, goto: (p) => { location.hash = "#/" + p; } }));
const GUEST = { kleding: ["Kleding", () => viewCloset()], locatie: ["Locatie", () => guests().place()], agenda: ["Agenda", () => guests().agenda()], geld: ["Geld", () => guests().money()], huis: ["Spullen voor huis", () => viewHouse()] };
/** Wie meekijkt: kleding vult het scherm, links staan kleine icoontjes onder elkaar. De rest zit achter de drie puntjes. */
function renderGuest(r) {
  const page = guestPages.includes(r.split("/").pop()) ? r.split("/").pop() : guestPages[0], rail = guestPages.filter((p) => p !== "huis" || guestPages.length === 1);
  document.body.classList.add("guest"); tabs.hidden = false; guests().leave(); guests().dress(guestPages.includes("kleding"));
  tabs.replaceChildren(h(rail.map((p) => `<a href="#/${p}" aria-label="${GUEST[p][0]}" title="${GUEST[p][0]}" ${p === page ? 'aria-current="page"' : ""}>${ICONS[p === "huis" ? "boodschappen" : p]}</a>`).join("") + `<button class="guest-more" aria-label="Meer" aria-expanded="false">${ICONS.meer}</button><div class="menu guest-menu" hidden>${guestPages.includes("huis") && guestPages.length > 1 ? `<button data-to="huis">Spullen voor huis</button>` : ""}<button data-look>Licht of donker</button><button data-out>Uitloggen</button></div>`));
  const menu = tabs.querySelector(".guest-menu"), more = tabs.querySelector(".guest-more");
  const open = (yes) => { menu.hidden = !yes; more.setAttribute("aria-expanded", yes); if (yes) menu.querySelector("button").focus(); };
  more.onclick = () => open(menu.hidden); tabs.onkeydown = (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); more.focus(); } };
  tabs.onfocusout = (e) => { if (!menu.hidden && !tabs.contains(e.relatedTarget)) open(false); };
  menu.querySelector("[data-to]")?.addEventListener("click", () => { location.hash = "#/huis"; });
  menu.querySelector("[data-look]").onclick = () => { const el = document.documentElement, dark = getComputedStyle(el).colorScheme === "dark"; setLook("mode", dark ? "light" : "dark"); open(false); };
  menu.querySelector("[data-out]").onclick = signOut;
  return GUEST[page][1]();
}
let closet = null;
async function viewCloset() {
  closet ??= closetPage({
    sb, demo: DEMO ? demoData.closet : null, app, h, header, today, toast, onOut: signOut,
    onGuest: (yes) => { yes ||= guest && guestPages.some((p) => p !== "kleding"); if (yes === guest) return; guest = yes; if (yes) localStorage.setItem("guest", "1"); else localStorage.removeItem("guest"); render(true); },
  });
  await withData("closet", closet.read, closet.draw);
}
async function signOut() { await sb.auth.signOut(); await notes.dropKey(); sessionStorage.clear(); ["guest", "guest-pages", "known", "lifeos-home", "lifeos-learn"].forEach((k) => localStorage.removeItem(k)); location.hash = ""; location.reload(); }

function greeting() { const u = new Date().getHours(); return u < 6 ? "Goedenacht" : u < 12 ? "Goedemorgen" : u < 18 ? "Goedemiddag" : "Goedenavond"; }

// Laat de oude stand staan en ververs stil; meld alleen een fout.
let rerun = () => {}, shown = null;
/** Een wijziging meteen laten zien; de andere schermen halen straks verse gegevens op. */
function redraw() {
  if (!shown) return;
  const { key, data, draw } = shown;
  ["today", "tasks", "course", "training"].forEach((k) => cache.drop(k)); cache.set(key, data); draw(data);
}
/** Bewaren gaat één voor één, zodat een oude stand nooit over een nieuwe heen valt. */
function queue(save) {
  dirty++;
  const mine = writes.then(save); writes = mine.then(() => { dirty--; }, () => { dirty--; });
  return mine;
}
async function withData(key, loader, paint) {
  const draw = (data) => { shown = { key, data, draw }; return paint(data); };
  const old = cache.get(key), at = route(); rerun = draw;
  if (old) draw(old); else app.replaceChildren(h(`<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`));
  try { await writes; const fresh = await loader(); if (dirty) return; cache.set(key, fresh); if (route() === at) draw(fresh); }
  catch (e) { console.error(e); if (!old && route() === at) app.replaceChildren(h(`<h1>Even niet</h1><div class="card"><p class="err">Kon je gegevens niet laden. Probeer het zo opnieuw.</p><button class="btn" data-reload>Opnieuw</button></div>`)); }
}

const yearNow = () => focusYear(today());
const homeTabs = (on) => `<div class="seg page-seg">${[["#/vandaag", "Vandaag"], ["#/agenda", "Week"], ["#/vandaag/doelen", yearNow()]].map(([to, n], i) => `<a href="${to}" ${i === on ? 'aria-current="true"' : ""}>${n}</a>`).join("")}</div>`;

const counts = (life) => { const m = new Map(); life.logs.forEach((l) => m.set(l.habit_id + l.log_date, Math.trunc(+l.value))); return m; };
const isWater = (x) => x.title.toLowerCase() === "water";

function ring(done, total) {
  const c = 2 * Math.PI * 27, part = total ? Math.min(1, done / total) : 0;
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${done} van ${total} gedaan"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="6"/><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-dasharray="${part * c} ${c}" transform="rotate(-90 32 32)"/><text x="32" y="37" text-anchor="middle">${done}/${total}</text></svg>`;
}

async function viewToday() {
  if (route() === "vandaag/doelen") return viewGoals();
  await withData("today", async () => {
    const [tasks, events, readings, life, shopping, done, course, training] = await Promise.all([load.tasks(), load.events(8), load.energy().catch(() => []), load.life(), load.shopping().catch(() => null), load.doneToday(), loadCourse().catch((e) => { console.error(e); return null; }), load.training().catch((e) => { console.error(e); return null; })]);
    if (course) cache.set("course", course);
    return { day: today(), tasks, events, readings, life, shopping, done, course, training };
  }, (d) => {
    if (d.day !== today()) return; // stand van gisteren: de verse komt er zo aan
    const { tasks, events, readings, life, shopping } = d, t = d.day;
    const top = tasks.filter((x) => !x.parent_task_id), due = dueToday(top, t).filter((x) => taskKind(x) !== 2).sort(homeOrder);
    const todays = events.filter((e) => onDay(e, t));
    const move = d.training && trainingDay(d.training, events, t);
    const next = todays.find((e) => !e.all_day && new Date(e.ends_at) > new Date());
    const n = counts(life), habits = life.habits.filter((x) => x.title !== COURSE_HABIT && x.title !== KEPT), daily = habits.filter((x) => !isWeekly(x) && !isMonthly(x)), water = habits.find(isWater);
    const count = (x) => n.get(x.id + t) || 0;
    const hits = (x) => life.logs.filter((l) => l.habit_id === x.id && l.log_date <= t && (isMonthly(x) ? l.log_date.slice(0, 7) === t.slice(0, 7) : l.log_date > addDays(t, isWeekly(x) ? -7 : -1)) && +l.value >= x.target_per_period).map((l) => l.log_date), ok = (x) => hits(x).length > 0;
    const doneN = d.done + daily.filter(ok).length, total = d.done + due.length + daily.length;
    const minutes = life.sleep.filter((x) => x.duration_min >= 60 && dayKey(x.end_at) === t).reduce((a, x) => a + x.duration_min, 0);
    const steps = life.steps.find((x) => dayKey(x.start_at) === t);
    const buy = shopping?.list ? shopping.items.filter((x) => !x.checked).length : null;
    const e = energyDays(readings).find((x) => x.day === t);
    const date = new Date().toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }).replace(/\./g, "");
    const weeks = weekSteps(life.goals, weekBases(life.goals), t), now = weeks.filter((x) => x.open || x.done);
    const chapter = d.course && book ? courseState({ ...d.course, logs: life.logs }) : null;
    app.replaceChildren(h(`
      ${homeTabs(0)}
      <div class="hello"><div class="grow"><h1>${greeting()}</h1><div class="sub">${esc(date)} · ${next ? esc(time(next.starts_at) + " " + next.title) : todays.some((x) => !x.all_day) ? "niets meer vandaag" : "een vrije dag"}</div></div>${ring(doneN, total)}</div>
      ${chapter ? courseTop(chapter) : ""}
      <div class="cols">
        <div class="stack">
          <div class="card"><div class="head"><h2>Eerst dit, dan ben je vrij</h2><a class="link" href="#/taken">${due.length > 3 ? `Alle ${due.length} taken` : "Alle taken"} ›</a></div><div id="due"></div></div>
          ${habits.some((x) => !isWater(x)) ? `<div class="chips">${habits.filter((x) => !isWater(x)).map((x) => `<button class="chip" data-habit="${x.id}" aria-pressed="${ok(x)}">${ok(x) ? "✓ " : ""}${esc(x.title)}</button>`).join("")}</div>` : ""}
          <div class="card strip">
            <button data-water aria-label="Een glas water erbij"><b>${water ? count(water) : 0}/${water?.target_per_period || 8}</b><span>+ water</span></button>
            <div><b>${minutes ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}` : "–"}</b><span>slaap</span></div>
            <div><b>${steps ? num(+steps.value, 0) : "–"}</b><span>stappen</span></div>
            <a href="#/meer/boodschappen"><b>${buy ?? "–"}</b><span>te kopen</span></a>
          </div>
        </div>
        <div class="stack">
          ${move ? trainingCard(move) : ""}
          ${now.length ? `<div class="card"><div class="head"><h2>Voor je doel</h2><a class="link" href="#/vandaag/doelen">Alle doelen ›</a></div>${stepRow(now[0])}</div>` : ""}
          <div class="card"><div class="head"><h2>Vandaag in je agenda</h2><a class="link" href="#/agenda">Week ›</a></div><div>${todays.map((e) => eventRow(e)).join("") || `<div class="empty-note">Geen afspraken.</div>`}</div></div>
          ${e ? `<a class="tile" href="#/meer/energie" style="text-decoration:none"><div class="t">Energie vandaag</div><div class="v">${eur(e.kwh * PRICE_KWH + e.gas * PRICE_GAS, 2)}</div><div class="s">${num(e.kwh)} kWh stroom en ${num(e.gas, 2)} m³ gas</div></a>` : ""}
        </div>
      </div>
    `));
    if (chapter) showMine(app, chapter).catch((err) => console.error(err)); // lukt lezen niet, dan blijft het vlak gewoon klein
    taskList(document.getElementById("due"), due.slice(0, 3), "Vandaag");
    if (move) wireTraining(move, d.training, d);
    wireSteps(now, "today", d);
    // Tikken telt meteen; één schrijfactie tegelijk, zodat snel tikken nooit een oude stand bewaart.
    const set = (x, value, k = t) => {
      if (today() !== t) return render();
      life.logs = life.logs.filter((l) => !(l.habit_id === x.id && l.log_date === k)); if (value > 0) life.logs.push({ habit_id: x.id, log_date: k, value });
      cache.set("today", d); cache.drop("course"); dirty++; rerun(d);
      writes = writes.then(() => saveCount(x.id, k, value)).then(() => { dirty--; }, (err) => { console.error(err); dirty--; toast("Opslaan lukte niet"); cache.drop("today"); if (route() === "vandaag") setTimeout(viewToday); });
    };
    app.querySelectorAll("[data-habit]").forEach((b) => b.addEventListener("click", () => { const x = habits.find((y) => y.id === b.dataset.habit); const on = hits(x); if (on.length) on.forEach((k) => set(x, 0, k)); else set(x, x.target_per_period); }));
    app.querySelector("[data-water]").addEventListener("click", async (ev) => {
      if (water) return set(water, Math.min(20, count(water) + 1));
      ev.currentTarget.disabled = true;
      const made = { id: crypto.randomUUID(), title: "Water", goal_id: null, target_per_period: 8 };
      try { if (!DEMO) await q(sb.from("habits").insert({ id: made.id, title: made.title, target_per_period: 8 })); habits.push(made); set(made, 1); }
      catch (err) { console.error(err); toast("Opslaan lukte niet"); viewToday(); }
    });
  });
}
let writes = Promise.resolve(), dirty = 0;
async function saveCount(habit, day, value) {
  if (DEMO) return;
  if (value <= 0) await q(sb.from("habit_logs").delete().eq("habit_id", habit).eq("log_date", day));
  else await q(sb.from("habit_logs").upsert({ habit_id: habit, log_date: day, value }, { onConflict: "habit_id,log_date" }));
}

/** Je doelen voor het jaar, met de gewoontes die erbij horen. Toevoegen en bijwerken doe je op je telefoon. */
const dayText = (d) => new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short" }).replace(/\./g, "");

/** Waar elk doel maandag stond, alleen in deze browser. */
function weekBases(goals) {
  const monday = mondayOf(today()); let old = {};
  try { old = JSON.parse(localStorage.getItem("goal_week") || "{}"); } catch { /* onleesbaar: opnieuw beginnen */ }
  const bases = old.monday === monday ? old.bases : {};
  goals.forEach((g) => { bases[g.id] ??= +g.current_value; });
  if (!DEMO) localStorage.setItem("goal_week", JSON.stringify({ monday, bases }));
  return DEMO ? Object.fromEntries(goals.map((g) => [g.id, g.base ?? +g.current_value])) : bases;
}
const stepRow = (s) => `<div class="step"><div class="grow"><div class="sub">${esc(s.g.title)}</div><b>${esc(s.ask)}</b><div class="${s.behind && !s.done ? "err" : "sub"}">${esc(s.more)}</div></div>${s.amount == null ? "" : `<button class="btn ${s.done ? "quiet" : ""}" data-step="${s.g.id}" aria-pressed="${s.done}">${s.done ? "✓ Gedaan" : "Gedaan"}</button>`}</div>`;
/** Gedaan telt het op bij je doel; nog een tik haalt het er weer af. */
function wireSteps(steps, key, data) {
  app.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", async () => {
    const s = steps.find((x) => x.g.id === b.dataset.step), old = +s.g.current_value, value = s.done ? s.base : Math.max(old, s.base + s.amount), again = rerun;
    b.disabled = true;
    try { if (!DEMO) await q(sb.from("goals").update({ current_value: value }).eq("id", s.g.id)); s.g.current_value = value; ["today", "goals", "course"].forEach((k) => cache.drop(k)); cache.set(key, data); }
    catch (err) { console.error(err); toast("Opslaan lukte niet"); }
    if (b.isConnected) again(data);
  }));
}

/** Al je doelen met een datum op één tijdlijn. Dik is de laatste vier weken; de gekleurde baan is waar het botst. */
function yearCards(goals, trips, t) {
  if (!goals.length) return "";
  const y = yearNow(), list = dated(goals, t), found = clashes(goals, trips, t), at = (d) => (yearPart(d, y) * 100).toFixed(2), open = goals.filter((g) => !hasDate(g)).length;
  const band = (a, b, cls) => `<i class="${cls}" style="left:${at(a)}%;width:max(8px, ${(at(b) - at(a)).toFixed(2)}%)"></i>`;
  if (!list.length) return `<div class="card"><h2>Je jaar</h2><div class="sub">Geef je doelen hieronder een datum, dan zie je hier waar ze botsen.</div></div>`;
  return `<div class="cols"><div class="card"><h2>Je jaar</h2>
      <div class="line-row heads"><span></span><div class="quarters">${["jan", "apr", "jul", "okt"].map((n) => `<span>${n}</span>`).join("")}</div></div>
      ${list.map((g) => `<div class="line-row"><div><b>${esc(g.title)}</b> <span class="sub">${esc(dayText(g.ends_on))}</span></div><div class="track">${found.map((c) => band(c.from, c.to, "clash")).join("")}${band(finalFrom(g), g.ends_on, "final")}<i class="end" style="left:${at(g.ends_on)}%"></i></div></div>`).join("")}
      <div class="sub">Dik = de laatste vier weken.${open ? ` Nog zonder datum: ${open}.` : ""}</div></div>
    <div class="card"><h2>${found.length ? "Hier botst het" : "Botsingen"}</h2>${found.map((c) => `<div class="clash-note"><span class="err">${esc(dayText(c.from))} – ${esc(dayText(c.to))}</span><b>${esc(c.title)}</b><span class="sub">${esc(c.advice)}</span></div>`).join("") || `<div>Niets botst. Je doelen zitten ver genoeg uit elkaar.</div>`}</div></div>`;
}

async function viewGoals() {
  await withData("goals", async () => { const [life, trips] = await Promise.all([load.life(), load.trips().catch(() => [])]); return { life, trips }; }, (all) => {
    if (document.activeElement?.type === "date") return; // niet onder je handen vandaan verversen
    const weeks = weekSteps(all.life.goals, weekBases(all.life.goals), today());
    const { life, trips } = all, t = today(), byHabit = new Map(); counts(life).forEach((v, k) => { const id = k.slice(0, -10); if (!byHabit.has(id)) byHabit.set(id, new Map()); byHabit.get(id).set(k.slice(-10), v); });
    app.replaceChildren(h(`
      ${homeTabs(2)}
      ${weeks.length ? `<div class="card"><h2>Deze week voor je doelen</h2>${weeks.map(stepRow).join("")}</div>` : ""}
      ${yearCards(life.goals, trips, t)}
      <div class="flow">${life.goals.map((g) => {
        const part = +g.target_value > 0 ? Math.min(1, +g.current_value / +g.target_value) : null;
        const left = Math.round((new Date(g.ends_on + "T12:00:00Z") - new Date(t + "T12:00:00Z")) / 864e5);
        const steps = life.habits.filter((x) => x.goal_id === g.id);
        return `<section><div class="card"><div class="head"><h2>${esc(g.title)}</h2><span class="sub">${left < 0 ? "voorbij" : left === 0 ? "vandaag" : `nog ${left} ${left === 1 ? "dag" : "dagen"}`}</span></div>
          ${part != null ? `<div><b style="font-size:1.7rem">${Math.floor(part * 100)}%</b> <span class="sub">${num(+g.current_value, 0)} van ${num(+g.target_value, 0)} ${esc(g.unit || "")}</span></div><div class="meter"><i style="width:${part * 100}%"></i></div>` : ""}
          ${steps.length ? `<div>${steps.map((x) => { const s = isWeekly(x) || isMonthly(x) ? inARow(x, { [x.id]: Object.fromEntries(byHabit.get(x.id) || []) }, t) : streakOf(byHabit.get(x.id) || new Map(), x.target_per_period, t), [one, more] = isMonthly(x) ? ["maand", "maanden"] : isWeekly(x) ? ["week", "weken"] : ["dag", "dagen"]; return `<div class="row"><div class="grow title">${esc(x.title)}</div><div class="when">${s ? `${s} ${s === 1 ? one : more} op rij` : "nog niet begonnen"}</div></div>`; }).join("")}</div>` : ""}
          ${isFixed(g) ? "" : `<div class="goal-date"><label class="sub" for="d-${g.id}">Klaar op</label><input type="date" id="d-${g.id}" data-goal="${g.id}" min="${t}" value="${hasDate(g) ? esc(g.ends_on) : ""}"></div>`}
        </div></section>`; }).join("") || `<div class="card"><div class="empty-note">Nog geen doelen voor ${yearNow()}. Voeg ze toe op je telefoon.</div></div>`}</div>`));
    wireSteps(weeks, "goals", all);
    // Leegmaken betekent weer: het hele jaar. Pas opslaan als je klaar bent, want tijdens het typen is een datum nog half.
    app.querySelectorAll("[data-goal]").forEach((i) => {
      i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") i.blur(); });
      const save = async () => {
        const g = life.goals.find((x) => x.id === i.dataset.goal), day = i.value || yearNow() + "-12-31";
        if (i.validity.badInput || day === g.ends_on || day < t) return;
        const next = { ends_on: day, starts_on: g.starts_on && g.starts_on > day ? day : g.starts_on };
        i.disabled = true;
        try { if (!DEMO) await q(sb.from("goals").update(next).eq("id", g.id)); Object.assign(g, next); cache.set("goals", all); }
        catch (err) { console.error(err); toast("Datum opslaan lukte niet"); }
        if (route() === "vandaag/doelen") viewGoals();
      };
      i.addEventListener("blur", save);
    });
  });
}

const tile = (t, v, s, href, alert = false) =>
  `<a class="tile" href="${href}" style="text-decoration:none"><div class="t">${esc(t)}</div><div class="v">${esc(v)}</div><div class="s ${alert ? "alert" : ""}">${esc(s)}</div></a>`;

/** Een training van vandaag brengt je meteen naar Training, om te beginnen. */
const eventRow = (e) => `<${sportToday(e) ? `a class="row to-training" href="#/meer/training"` : `div class="row"`}><span class="dot" aria-hidden="true"></span><div class="grow"><div class="title">${esc(e.title)}</div>${e.location_text ? `<div class="sub">${esc(e.location_text)}</div>` : ""}</div><div class="when">${sportToday(e) ? `${e.all_day ? "" : esc(time(e.starts_at)) + " · "}Begin ›` : e.all_day ? "hele dag" : esc(time(e.starts_at) + "–" + time(e.ends_at))}</div></${sportToday(e) ? "a" : "div"}>`;
const sportToday = (e) => dayKey(e.starts_at) === today() && (e.all_day || new Date(e.ends_at) > new Date()) && !["rest", null].includes(kindOf(e));

function dueLabel(x) {
  if (!x.due_at) return "";
  const d = dayKey(x.due_at), t = today();
  const tomorrow = dayKey(Date.now() + 864e5);
  const base = d < t ? "te laat" : d === t ? "vandaag" : d === tomorrow ? "morgen" : shortDay(x.due_at);
  return x.due_all_day ? base : `${base} ${time(x.due_at)}`;
}

// Afvinken zoals in de app: herinnering uit, en bij een terugkerende taak staat de volgende keer meteen klaar.
async function completeTask(t) {
  const now = new Date().toISOString();
  const done = await q(sb.from("tasks").update({ status: "done", completed_at: now }).eq("id", t.id).neq("status", "done").select("id"));
  if (!done.length) return; // al afgevinkt op je telefoon of horloge
  const reminders = await q(sb.from("reminders").update({ status: "cancelled" }).eq("task_id", t.id).eq("status", "scheduled").select("remind_at"));
  const next = nextDue(t); if (!next) return;
  const id = crypto.randomUUID();
  const { error } = await sb.from("tasks").insert({
    id, parent_task_id: t.parent_task_id, title: t.title, notes: t.notes, category: t.category, priority: t.priority, rrule: t.rrule, effort_minutes: t.effort_minutes, next_step: t.next_step,
    due_at: next.toISOString(), due_all_day: t.due_all_day, origin: "automation", recurrence_parent_id: t.id,
  });
  if (error?.code === "23505") return; // de telefoon was ons voor
  if (error) throw error;
  if (reminders[0] && t.due_at) await q(sb.from("reminders").insert({ task_id: id, title: t.title, remind_at: new Date(+next + (new Date(reminders[0].remind_at) - new Date(t.due_at))).toISOString() }));
}

/** Bewaart wat je aan een taak veranderde. { day } wordt een echte datum; de tijd blijft staan en je herinnering schuift mee. */
async function saveTask(t, change) {
  const { day, ...patch } = change, old = { ...t };
  if (day !== undefined) {
    if (day) { patch.due_all_day = t.due_at ? t.due_all_day : true; patch.due_at = new Date(`${day}T${patch.due_all_day ? "00:00" : time(t.due_at)}:00`).toISOString(); }
    else Object.assign(patch, { due_at: null, due_all_day: true, rrule: null }); // zonder datum kan een taak niet terugkomen
  }
  const row = document.activeElement?.closest?.(".row[data-id]")?.dataset.id;
  Object.assign(t, patch); redraw();
  if (row) app.querySelector(`.row[data-id="${row}"] [data-more]`)?.focus({ preventScroll: true });
  try {
    await queue(async () => {
      if (DEMO) return;
      const saved = await q(sb.from("tasks").update(patch).eq("id", t.id).neq("status", "done").is("deleted_at", null).select("id"));
      if (!saved.length) throw new Error("taak is er niet meer");
      if (day !== undefined && old.due_at) await moveReminder("task_id", t.id, patch.due_at && new Date(patch.due_at) - new Date(old.due_at));
    });
    return true;
  } catch (e) { console.error(e); Object.assign(t, old); redraw(); toast("Opslaan lukte niet"); return false; }
}
/** shift in milliseconden; null = de herinnering vervalt. */
async function moveReminder(col, id, shift) {
  const list = await q(sb.from("reminders").select("id,remind_at").eq(col, id).eq("status", "scheduled").is("deleted_at", null));
  for (const r of list) {
    const at = shift == null ? null : new Date(+new Date(r.remind_at) + shift);
    await q(sb.from("reminders").update(at && at > new Date() ? { remind_at: at.toISOString() } : { status: "cancelled" }).eq("id", r.id));
  }
}

/** Vraagt een antwoord aan, alleen als jij erom vraagt. Het tweede keer openen kost niets: dan is het al bewaard. */
async function prepareTask(t, refresh, seen) {
  if (DEMO) { await new Promise((r) => setTimeout(r, 500)); t.prepared = { ...demoData.prepared }; return t.prepared; }
  const { data, error } = await sb.functions.invoke("task-prepare", { body: { task_id: t.id, refresh, ...seen } });
  if (error) {
    const said = await error.context?.json?.().catch(() => null);
    throw new Error(said?.message || "Een antwoord maken lukt nu niet. Probeer het zo nog eens.");
  }
  t.prepared = data.prepared;
  if (!data.saved) await saveTask(t, { prepared: data.prepared });
  ["today", "tasks", "course"].forEach((k) => cache.drop(k));
  return data.prepared;
}
const showTask = (t, options) => openTask(t, { save: (change) => saveTask(t, change), prepare: (refresh, seen) => prepareTask(t, refresh, seen), toast }, options);

function taskList(root, items, under = "") {
  const find = (row) => items.find((x) => x.id === row.dataset.id);
  const about = (x) => [{ urgent: "Urgent", high: "Hoog" }[x.priority], effortLabel(x.effort_minutes), x.prepared ? "antwoord klaar" : "", x.rrule ? "komt terug" : "", x.next_step].filter(Boolean).join(" · ");
  root.replaceChildren(h(items.map((x) => `
    <div class="row" data-id="${x.id}">
      <button class="check" aria-label="${esc(x.title)} afvinken"></button>
      <button class="grow open-task"><span class="title">${esc(x.title)}</span>${about(x) ? `<span class="sub">${esc(about(x))}</span>` : ""}</button>
      <div class="when ${x.due_at && dayKey(x.due_at) < today() ? "err" : ""}">${esc(under ? dueLabel(x).replace(new RegExp("^" + under + " ?", "i"), "") : dueLabel(x))}</div>
      <button class="more" data-more aria-haspopup="menu" aria-label="Meer voor ${esc(x.title)}">⋮</button>
    </div>`).join("") || `<div class="empty-note">Niets te doen.</div>`));
  const finish = async (row) => {
    const b = row.querySelector(".check"), id = row.dataset.id;
    if (b.disabled) return;
    b.disabled = true; b.classList.add("on"); row.classList.add("done");
    try {
      if (DEMO) demoData.tasks = demoData.tasks.filter((x) => x.id !== id); else await completeTask(find(row));
      sessionStorage.clear();
      setTimeout(() => row.remove(), 600);
    } catch (e) { console.error(e); b.disabled = false; b.classList.remove("on"); row.classList.remove("done"); toast("Afvinken lukte niet"); }
  };
  root.querySelectorAll(".check").forEach((b) => b.addEventListener("click", () => finish(b.closest(".row"))));
  root.querySelectorAll(".open-task").forEach((b) => b.addEventListener("click", () => showTask(find(b.closest(".row")))));
  wireMenu(root, (row, at) => {
    const t = find(row);
    openMenu(t, row.querySelector("[data-more]"), at, { open: (focus) => showTask(t, { focus }), done: () => finish(row), prepare: () => showTask(t, { prepare: true }), set: (change) => saveTask(t, change) });
  });
}

// ---------- jouw leven ----------
let book = null; // de hoofdstukken veranderen niet terwijl je kijkt
let courseTab = "vandaag", pastChapter = null;

async function loadBook() { book ??= await fetch("course/chapters.json").then((r) => { if (!r.ok) throw new Error("hoofdstukken"); return r.json(); }); }

async function loadCourse() {
  await loadBook();
  const t = today();
  const opt = (p) => p.catch((e) => { console.error(e); return null; }); // onbekend is geen nul
  if (DEMO) return { ...demoData.life, ...demoData.course, tasks: demoData.tasks, money: demoData.money, written: demoData.life.logs.filter((l) => l.habit_id === "c") };
  const since = (n) => new Date(addDays(t, -n) + "T00:00:00").toISOString();
  const [habits, goals, tasks, done, moods, sleep, steps, workouts, money] = await Promise.all([
    q(sb.from("habits").select("id,title,goal_id,target_per_period,rrule,created_at").eq("active", true).is("deleted_at", null).order("created_at")),
    q(sb.from("goals").select("id,title,starts_on,ends_on,measure,target_value,current_value,unit").eq("status", "active").is("deleted_at", null).or("pot.is.null,pot.neq.locked")),
    load.tasks(),
    opt(q(sb.from("tasks").select("title,parent_task_id,priority,rrule,completed_at").is("deleted_at", null).eq("status", "done").gte("completed_at", since(28)).limit(1000))),
    opt(q(sb.from("journal_moods").select("mood_date,mood,energy,stress,satisfaction").gte("mood_date", addDays(t, -14)))),
    opt(q(sb.from("sleep_records").select("end_at,duration_min").gte("end_at", since(14)))),
    opt(q(sb.from("health_metrics").select("start_at,value").eq("metric", "steps").eq("aggregation", "day_total").gte("start_at", since(14)).order("start_at"))),
    opt(q(sb.from("workouts").select("start_at,duration_min,distance_m,origin,sport,kind").is("deleted_at", null).gte("start_at", since(62)))),
    opt(load.money()),
  ]);
  const mine = habits.find((x) => x.title === COURSE_HABIT);
  const [logs, written] = await Promise.all([
    q(sb.from("habit_logs").select("habit_id,log_date,value").gte("log_date", addDays(t, -91)).order("log_date", { ascending: false }).limit(1000)),
    mine ? q(sb.from("habit_logs").select("log_date,value,note").eq("habit_id", mine.id).order("log_date", { ascending: false }).limit(1000)) : [],
  ]);
  return { written, habits, goals, tasks, done, moods, sleep, steps, workouts: workouts?.filter((w) => !isMisfire(w)), money, logs };
}

/** Alles wat de schermen nodig hebben, uit de ruwe rijen. */
function courseState(raw) {
  const t = today(), f = facts(raw, t, dayKey), counts = {};
  raw.logs.forEach((l) => { (counts[l.habit_id] ??= {})[l.log_date] = +l.value; });
  const habit = raw.habits.find((x) => x.title === COURSE_HABIT);
  const list = areas(f, raw.habits, counts, raw.goals, t, dayKey);
  const written = new Map((raw.written || []).map((l) => [l.log_date, l]));
  const done = (habit && counts[habit.id]?.[t] >= 1) || false, start = habit ? dayKey(habit.created_at) : null;
  return { day1: start ? dayNumber(start, t) : null, did: doneToday(f, done, t), f, list, written, detail: (n) => detailOf(n, list, f, raw.habits, counts, raw.goals, t, dayKey), total: totalOf(list), year: yearAhead(f), habit, done, place: coursePlace(start, t, book.chapters.length) };
}

/** Bewaart of je de opdracht deed en, met een tekst erbij, wat je schreef. De rij blijft altijd staan, zodat je tekst nooit verdwijnt. */
async function saveCourse(s, on, text) {
  const t = s.day; // de dag van het hoofdstuk dat je leest, ook net na middernacht
  const row = { log_date: t, value: on ? 1 : 0 };
  if (text !== undefined) row.note = text.trim() ? await notes.seal(s.key, t, text.trim()) : null;
  if (DEMO) { const c = demoData.life, old = c.logs.find((l) => l.habit_id === s.habit.id && l.log_date === t); c.logs = c.logs.filter((l) => l !== old).concat({ ...old, habit_id: s.habit.id, ...row }); return; }
  // Je telefoon kan hem intussen gemaakt hebben: eerst kijken, dan pas maken.
  const found = s.habit ? [s.habit] : await q(sb.from("habits").select("id").eq("title", COURSE_HABIT).eq("active", true).is("deleted_at", null).order("created_at").limit(1));
  const id = found[0]?.id ?? (await q(sb.from("habits").insert({ title: COURSE_HABIT, target_per_period: 1 }).select("id")))[0].id;
  await q(sb.from("habit_logs").upsert({ habit_id: id, ...row }, { onConflict: "habit_id,log_date" }));
}

const partOf = (i) => book.parts[Math.floor(i / (book.chapters.length / book.parts.length))];
const chapterLabel = (p) => `Hoofdstuk ${p.index + 1}${p.round > 1 ? ` · ronde ${p.round}` : ""} · ${partOf(p.index)}`;
const meter = (p) => `<div class="meter"><i style="width:${p ?? 0}%"></i></div>`;
const showPct = (p) => (p == null ? "–" : p + "%");

/** Groot bovenaan Vandaag: het hoofdstuk en waar je staat. Is het gedaan, dan is het klein, met wat jij schreef. */
async function showMine(root, s) {
  const box = root.querySelector("[data-mine]"), l = s.written.get(today()); if (!box || !l?.note) return;
  const key = DEMO ? demoKey : await notes.loadKey(), text = key ? mineOf(book.chapters[s.place.index].fill, await notes.open(key, l.log_date, l.note)) : "";
  if (text) { box.textContent = text; box.hidden = false; }
}
function courseTop(s) {
  const ch = book.chapters[s.place.index];
  return `<div class="life ${s.done ? "ready" : ""}">
    ${s.done ? `<a class="card chapter-done" href="#/leven"><b><span class="ok" aria-label="Gedaan">✓</span> ${esc(ch.title)}</b><div class="sub" data-mine hidden></div></a>` : `<a class="hero chapter" href="#/leven"><div class="kicker">${esc(chapterLabel(s.place))}</div><div class="serif t1">${esc(ch.title)}</div><p>${esc(ch.lead)}</p><span class="go">Lees je hoofdstuk</span></a>`}
    <div class="card standing">
      <a class="total" href="#/leven/stand"><span class="serif">${showPct(s.total)}</span><div><b>${s.day1 ? `Dag ${s.day1} van je nieuwe begin` : "Zover ben je"}</b><div class="sub">${s.did ?? `${s.list.filter((a) => a.percent != null).length} van ${s.list.length} kanten gemeten`}</div></div></a>
      <div class="six">${s.list.map((a) => `<a href="#/leven/stand/${a.name}"><div class="nm"><span>${esc(a.name)}</span><b>${showPct(a.percent)}</b></div>${meter(a.percent)}</a>`).join("")}</div>
    </div></div>`;
}

/** Opschrijven wat je deed en afvinken. Lezen en schrijven kan pas als deze browser je code kent. */
function doingHtml(s, ch) {
  const e = s.entry, edit = s.key && !e.locked && (!e.text || s.editing);
  const parts = splitAnswers(ch.fill, e.text);
  return `${s.done ? `<p>Gedaan. Morgen staat het volgende hoofdstuk klaar.</p>` : ""}
    ${edit ? (parts ? ch.fill.map((f, i) => `<div class="fill"><label for="note${i}">${esc(f.ask)}</label><textarea id="note${i}" class="note" rows="2" maxlength="1200" placeholder="Bijv. ${esc(f.hint)}">${esc(parts[i])}</textarea></div>`).join("") : `<div class="fill"><label for="note">Wat heb je gedaan?</label><textarea id="note" class="note" rows="4" maxlength="4000">${esc(e.text)}</textarea></div>`) : e.text ? `<p class="mine">${esc(e.text)}</p>` : e.locked ? `<p>${s.key ? "Wat je schreef is met een andere sleutel gemaakt en hier niet te lezen." : "Je schreef hier iets bij."}</p>` : ""}
    ${s.key ? "" : `<details><summary>${e.locked ? "Lezen wat je schreef" : "Opschrijven wat je deed"}</summary><form id="unlock"><label for="code">Vul één keer de code van je telefoon in. Die staat in LifeOS bij Leven, Hoofdstukken, helemaal onderaan.</label><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="go plain">Openen</button></form></details>`}
    <div class="acts">${s.done ? `${edit ? `<button class="go" data-save="1">Bewaar</button>` : e.text ? `<button class="go plain" id="edit">Aanpassen</button>` : ""}<button class="go plain" id="undo">Toch niet gedaan</button>`
      : `<button class="go" data-save="1">Ik heb het gedaan</button>${edit ? `<button class="go plain" data-save="0">Bewaar, ik ben nog bezig</button>` : s.key && e.text ? `<button class="go plain" id="edit">Aanpassen</button>` : ""}`}</div>`;
}

/** Voor wie meer wil weten: vragen die openklappen, en het onderzoek of een video erbij. */
function moreHtml(ch) {
  if (!ch.more) return "";
  const link = (url, words, name) => `<a class="btn quiet" target="_blank" rel="noopener noreferrer" href="${url}${encodeURIComponent(words)}">${name} ↗</a>`;
  return `<section class="card deeper"><h2 class="serif">Hoe zit het echt?</h2>${ch.more.map((m) => `<details><summary>${esc(m.q)}</summary><p>${esc(m.a)}</p></details>`).join("")}
    <div class="acts">${link("https://www.youtube.com/results?search_query=", ch.who.replaceAll(" en ", " ") + " psychology talk", "Zoek een video")}${link("https://scholar.google.com/scholar?q=", ch.source.split(";")[0], "Het onderzoek")}<a class="btn quiet" href="#/meer/coach">Vraag het de coach</a></div></section>`;
}

function readerHtml(i, place, s) {
  const ch = book.chapters[i], now = i === place.index, day = chapterDay(i, place, today(), book.chapters.length);
  return `<article class="read">
    <header><div class="kicker">${esc(chapterLabel({ index: i, round: place.round }))}</div><h1 class="serif">${esc(ch.title)}</h1><p class="lead">${esc(ch.lead)}</p></header>
    ${ch.body.map((p) => `<p class="body">${esc(p)}</p>`).join("")}
    <div class="pair">
      <section class="card"><div class="kicker">Wat de wetenschap zegt</div><h2 class="serif">${esc(ch.who)}</h2><div>${esc(ch.found)}</div><div class="sub">${esc(ch.source)}</div></section>
      <section class="card"><div class="kicker">Uit het boek</div><h2 class="serif"><em>${esc(ch.book)}</em></h2><div class="sub">${esc(ch.author)}</div><div>${esc(ch.idea)}</div></section>
    </div>
    <h2 class="serif t2">Zo leef je het</h2>
    <div class="points">${[["Dit hoort erbij", ch.duty], ["De vrijheid die het geeft", ch.freedom], ["De lol ervan", ch.fun]].map(([k, v]) => `<div><div class="kicker">${k}</div>${esc(v)}</div>`).join("")}</div>
    <section class="hero task"><div class="kicker">${now ? "Jouw opdracht vandaag" : "De opdracht"}</div><div class="serif t3">${esc(ch.action)}</div>
      ${ch.dare ? `<div class="kicker">Durf je meer?</div><p>${esc(ch.dare)}</p>` : ""}
      ${now ? doingHtml(s, ch) : `${+s.written.get(day)?.value > 0 ? `<p>✓ Gedaan op ${esc(new Date(day + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "long" }))}</p>` : ""}${s.texts.get(day) ? `<div class="kicker">Wat jij deed</div><p class="mine">${esc(s.texts.get(day))}</p>` : ""}`}
    </section>
    ${moreHtml(ch)}</article>`;
}

function standHtml(s) {
  const weak = s.list.filter((a) => a.percent != null).sort((a, b) => a.percent - b.percent)[0];
  return `<a class="giant" href="#/leven/stand/${TOTAL}"><span class="serif">${showPct(s.total)}</span><p>Zover ben je nu. Dit is het gemiddelde van wat gemeten is. Klik op een getal om te zien hoe het komt.</p></a>
    ${weak && weak.percent < 100 ? `<section class="hero task"><div class="kicker">Hier zit je meeste winst · ${esc(weak.name)}</div><div class="serif t3">${esc(weak.lift)}</div></section>` : ""}
    <div class="areas">${s.list.map((a) => `<a class="card open" href="#/leven/stand/${a.name}"><div class="nm big"><h2 class="serif">${esc(a.name)}</h2><span>${a.change ? `<span class="sub">${a.change > 0 ? "+" : ""}${a.change} deze week</span> ` : ""}<b class="serif">${showPct(a.percent)}</b></span></div>${meter(a.percent)}<div class="sub">${esc(a.how)}</div>${a === weak ? "" : `<div>${esc(a.lift)}</div>`}</a>`).join("")}</div>
    ${s.f.due.length ? `<section class="card"><h2 class="serif">Eerst dit, dan ben je vrij</h2><div id="due"></div></section>` : ""}
    ${s.year.length ? `<h2 class="serif t2">Zo ziet je jaar eruit in dit tempo</h2><div class="year">${s.year.map(([v, l, m]) => `<a href="#/leven/stand/${encodeURIComponent(l)}"><span class="serif">${esc(v)}</span> <b>${esc(l)}</b><div class="sub">${esc(m)}</div></a>`).join("")}</div>` : ""}`;
}

const SOURCE = { Lichaam: null, Verplichtingen: ["#/taken", "Naar je taken"], Discipline: ["#/vandaag", "Naar je gewoontes"], Vrijheid: ["#/geld", "Naar je geld"], Doelen: ["#/vandaag/doelen", "Naar je doelen"] };

/** Zo komt een getal tot stand: de som, en elke meting waar hij uit komt. */
function detailHtml(d) {
  const go = SOURCE[d.name], dot = (o) => `<i class="${o === true ? "yes" : o === false ? "no" : ""}"></i>`;
  const row = (b, [n, v, part, dots]) => { const el = b.link ? "a" : "div"; return `<${el} class="line" ${b.link ? `href="#/leven/stand/${n}"` : ""}><div class="nm"><span>${esc(n)}</span><span class="sub">${esc(v)}${b.link ? " ›" : ""}</span></div>${part == null ? "" : meter(Math.min(100, Math.max(0, part * 100)))}${dots ? `<div class="dots">${dots.map(dot).join("")}</div>` : ""}</${el}>`; };
  return `<h1 class="serif t2">${esc(d.name)}</h1><div class="giant"><span class="serif">${esc(d.value)}</span></div>
    <div class="why"><div class="kicker">Zo komt dit getal er</div><p class="body">${esc(d.sum)}</p></div>
    <div class="areas">${d.blocks.map((b) => `<section class="card"><div class="nm big"><h2 class="serif">${esc(b.title)}</h2>${b.value == null ? "" : `<b class="serif">${esc(b.value)}</b>`}</div>${b.rows.map((r) => row(b, r)).join("") || (b.quiet ? "" : `<div class="sub">Niets.</div>`)}${b.note ? `<div class="sub">${esc(b.note)}</div>` : ""}</section>`).join("")}</div>
    ${d.lift ? `<section class="hero task"><div class="kicker">Zo gaat het omhoog</div><div class="serif t3">${esc(d.lift)}</div>${go ? `<a class="go" href="${go[0]}">${go[1]}</a>` : ""}</section>` : ""}`;
}

function listHtml({ place, written }) {
  const per = book.chapters.length / book.parts.length;
  return `<div class="areas">${book.parts.map((p, n) => `<section><h2 class="serif t2">${esc(p)}</h2><div class="card toc">${book.chapters.slice(n * per, (n + 1) * per).map((ch, k) => {
    const i = n * per + k, open = i <= place.index || place.round > 1, left = i - place.index, did = +written.get(chapterDay(i, place, today(), book.chapters.length))?.value > 0;
    return `<button data-ch="${i}" ${open ? "" : "disabled"} ${left === 0 ? 'aria-current="true"' : ""}><span class="serif">${i + 1}</span><span class="grow">${esc(ch.title)}</span>${did ? `<b class="ok" aria-label="gedaan">✓</b>` : ""}${left === 0 ? "<small>Vandaag</small>" : open ? "" : `<small>${left === 1 ? "Morgen" : `Over ${left} dagen`}</small>`}</button>`;
  }).join("")}</div></section>`).join("")}</div>`;
}

/** Je tekst en je sleutel erbij. Leesbare tekst staat alleen in het geheugen, nooit in de opslag van je browser. */
async function withNotes(s) {
  s.day = today(); s.key = (DEMO ? demoKey : await notes.loadKey()) || null; s.texts = new Map();
  if (s.key) await Promise.all([...s.written.values()].filter((l) => l.note).map(async (l) => s.texts.set(l.log_date, await notes.open(s.key, l.log_date, l.note))));
  const text = s.texts.get(s.day) || "";
  s.entry = { text, locked: !!s.written.get(s.day)?.note && !text };
  return s;
}
let demoKey = null;

async function viewLife(sub, quiet = false) {
  const typed = () => { const c = document.getElementById("code"); return [...document.querySelectorAll(".note")].some((n) => n.value !== n.defaultValue) || c?.value; };
  if (quiet && typed()) return; // niet onder je handen vandaan verversen
  courseTab = ["stand", "hoofdstukken"].includes(sub) ? sub : "vandaag"; if (!quiet) pastChapter = null;
  const at = route(), name = decodeURIComponent(at.split("/")[2] || ""); let turn = 0;
  await withData("course", loadCourse, async (raw) => {
    if (!book) return;
    const mine = ++turn, s = await withNotes(courseState(raw));
    if (mine !== turn || route() !== at || typed()) return;
    const again = () => { sessionStorage.clear(); viewLife(courseTab); };
    const draw = () => {
      const detail = courseTab === "stand" && name ? s.detail(name) : null;
      const tabsHtml = `<div class="seg page-seg" role="group">${[["vandaag", "Vandaag"], ["stand", "Mijn stand"], ["hoofdstukken", "Hoofdstukken"]].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === courseTab}">${n}</button>`).join("")}</div>`;
      app.replaceChildren(h(`<div class="wide-page">${detail ? `<a class="link" href="#/leven/stand">‹ Mijn stand</a>` : pastChapter == null ? tabsHtml : `<button class="link" id="back">‹ Hoofdstukken</button>`}
        ${detail ? detailHtml(detail) : pastChapter != null ? readerHtml(pastChapter, s.place, s) : courseTab === "stand" ? standHtml(s) : courseTab === "hoofdstukken" ? listHtml(s) : readerHtml(s.place.index, s.place, s)}</div>`));
      app.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { location.hash = "#/leven" + (b.dataset.tab === "vandaag" ? "" : "/" + b.dataset.tab); }));
      app.querySelectorAll("[data-ch]").forEach((b) => b.addEventListener("click", () => { if (+b.dataset.ch === s.place.index) location.hash = "#/leven"; else { pastChapter = +b.dataset.ch; draw(); scrollTo(0, 0); } }));
      document.getElementById("back")?.addEventListener("click", () => { pastChapter = null; draw(); });
      const due = document.getElementById("due"); if (due) taskList(due, s.f.due.slice(0, 5));
      document.getElementById("edit")?.addEventListener("click", () => { s.editing = true; draw(); app.querySelector(".note").focus(); });
      document.getElementById("unlock")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const raw16 = await notes.readCode(document.getElementById("code").value);
        if (!raw16) return toast("Deze code klopt niet. Kijk hem nog eens na.");
        const key = await notes.importKey(raw16);
        try { if (DEMO) demoKey = key; else await notes.saveKey(key); document.getElementById("code").value = ""; again(); } catch (e) { console.error(e); toast("Bewaren lukte niet in deze browser"); }
      });
      const save = async (on, withText) => {
        const n = [...app.querySelectorAll(".note")], fill = book.chapters[s.place.index].fill, now = n.length > 1 ? joinAnswers(fill, n.map((x) => x.value)) : n[0]?.value.trim();
        const text = n.length && withText && now !== s.entry.text ? now : undefined;
        const buttons = app.querySelectorAll(".acts button"); buttons.forEach((b) => { b.disabled = true; });
        try { await saveCourse(s, on, text); n.forEach((x) => x.remove()); again(); } // mislukt het, dan blijft je tekst staan
        catch (e) { console.error(e); buttons.forEach((b) => { b.disabled = false; }); toast("Opslaan lukte niet"); }
      };
      app.querySelectorAll("[data-save]").forEach((b) => b.addEventListener("click", () => save(b.dataset.save === "1", true)));
      document.getElementById("undo")?.addEventListener("click", () => save(false, true));
    };
    if (pastChapter == null) draw(); // niet onder je vandaan verversen terwijl je een ouder hoofdstuk leest
  });
}

let taskFilter = 0;
async function viewTasks() {
  await withData("tasks", load.tasks, (tasks) => {
    if (app.querySelector("#add input")?.value) return; // niet onder je handen vandaan verversen
    const t = today(), top = tasks.filter((x) => !x.parent_task_id);
    const shown = top.filter((x) => taskFilter === 0 || (taskFilter === 1 ? x.due_at && dayKey(x.due_at) <= t : x.due_at));
    const groups = groupTasks(shown, t);
    app.replaceChildren(h(`
      ${header("Taken")}
      <div class="seg page-seg" role="group">${["Alles", "Vandaag", "Gepland"].map((n, i) => `<button data-f="${i}" aria-pressed="${i === taskFilter}">${n}</button>`).join("")}</div>
      <form class="add" id="add"><input name="t" placeholder="${taskFilter === 1 ? "Taak voor vandaag toevoegen" : "Snel een taak toevoegen"}" autocomplete="off" aria-label="Nieuwe taak" maxlength="500"><button class="btn">Voeg toe</button></form>
      <div class="flow">${groups.map(([n, l], i) => `<section><div class="label ${n === "Moet" ? "err" : ""}">${n} ${l.length}</div><div class="card"><div id="g${i}"></div></div></section>`).join("") || `<div class="card"><div class="empty-note">Alles is af. Lekker.</div></div>`}</div>
    `));
    groups.forEach(([n, l], i) => taskList(document.getElementById("g" + i), l, n));
    app.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { taskFilter = +b.dataset.f; viewTasks(); }));
    document.getElementById("add").addEventListener("submit", async (ev) => {
      ev.preventDefault(); const inp = ev.target.t; const title = inp.value.trim(); if (!title) return;
      inp.value = "";
      const due = taskFilter === 1 ? { due_at: new Date(today() + "T00:00:00").toISOString(), due_all_day: true } : {};
      try { if (DEMO) demoData.tasks.push({ id: crypto.randomUUID(), title, due_at: null, due_all_day: true, ...due }); else await q(sb.from("tasks").insert({ title, origin: "manual", ...due })); sessionStorage.clear(); viewTasks(); }
      catch (e) { console.error(e); inp.value = title; toast("Opslaan lukte niet"); }
    });
  });
}

/** Je week zoals in de app: op de computer als raster met uren, op een smal scherm als lijst. */
let monday = null;
async function viewAgenda() {
  monday ??= mondayOf(today());
  const from = monday, wide = matchMedia("(min-width: 900px)").matches;
  await withData("week:" + from, () => load.events(7, from), (events) => {
    if (from !== monday) return;
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(from, i)), t = today();
    const name = (d, o) => new Date(d + "T12:00:00").toLocaleDateString("nl-NL", o).replace(/\./g, "");
    const min = (iso) => { const [a, b] = time(iso).split(":"); return +a * 60 + +b; };
    const timed = days.map((d) => events.filter((e) => !e.all_day && onDay(e, d)).map((e) => ({ e, a: dayKey(e.starts_at) < d ? 0 : min(e.starts_at), b: dayKey(e.ends_at) > d ? 1440 : min(e.ends_at) })));
    const nowMin = min(new Date()), all = timed.flat();
    const first = Math.min(7, ...all.map((x) => Math.floor(x.a / 60))), last = Math.max(21, ...all.map((x) => Math.ceil(x.b / 60))), rows = last - first, y = (m) => ((m - first * 60) / 60) * 44;
    const grid = () => `<div class="card week" style="--rows:${rows}">
      <div></div>${days.map((d) => `<div class="dayhead ${d === t ? "now" : ""}">${esc(name(d, { weekday: "short" }))}<b>${+d.slice(8)}</b></div>`).join("")}
      <div></div>${days.map((d) => `<div class="all">${events.filter((e) => e.all_day && onDay(e, d)).map((e) => `<div class="ev" title="${esc(e.title)}"><b>${esc(e.title)}</b></div>`).join("")}</div>`).join("")}
      <div class="hours">${Array.from({ length: rows - 1 }, (_, i) => `<span style="top:${(i + 1) * 44}px">${first + i + 1}:00</span>`).join("")}</div>
      ${days.map((d, i) => `<div class="col">${d === t && nowMin >= first * 60 && nowMin <= last * 60 ? `<div class="nowline" style="top:${y(nowMin)}px"></div>` : ""}${layout(timed[i]).map((x) => `<${sportToday(x.e) ? `a href="#/meer/training"` : "div"} class="ev" title="${esc(`${time(x.e.starts_at)}–${time(x.e.ends_at)} ${x.e.title}${x.e.location_text ? ", " + x.e.location_text : ""}`)}" style="top:${y(x.a) + 1}px;height:${Math.max(24, y(x.b) - y(x.a) - 2)}px;left:calc(${(x.col / x.cols) * 100}% + 2px);width:calc(${100 / x.cols}% - 4px)"><b>${esc(x.e.title)}</b>${x.b - x.a >= 45 ? esc(time(x.e.starts_at)) : ""}</${sportToday(x.e) ? "a" : "div"}>`).join("")}</div>`).join("")}
    </div>`;
    const list = () => days.filter((d) => events.some((e) => onDay(e, d))).map((d) => `<div class="label">${d === t ? "Vandaag" : esc(name(d, { weekday: "long", day: "numeric", month: "long" }))}</div><div class="card"><div>${events.filter((e) => onDay(e, d)).map((e) => eventRow(e)).join("")}</div></div>`).join("") || `<div class="card"><div class="empty-note">Niets deze week. Ruimte genoeg.</div></div>`;
    app.replaceChildren(h(`
      ${header(`${name(days[0], { day: "numeric", month: "short" })} – ${name(days[6], { day: "numeric", month: "short" })}`, null, `${from === mondayOf(t) ? "" : `<button class="link" data-w="0">Vandaag</button>`}<button class="icon-btn" data-w="-7" aria-label="Vorige week">‹</button><button class="icon-btn" data-w="7" aria-label="Volgende week">›</button>`)}
      ${wide ? grid() : list()}`));
    app.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", () => { monday = +b.dataset.w ? addDays(monday, +b.dataset.w) : mondayOf(today()); viewAgenda(); }));
  });
}
matchMedia("(min-width: 900px)").addEventListener("change", () => { if (route() === "agenda") viewAgenda(); });

async function viewMoney() {
  await withData("money", load.money, (money) => {
    const s = monthStory(money);
    const left = s.income - s.spent;
    app.replaceChildren(h(`
      ${header("Geld")}
      <div class="cols"><div class="stack">
      <div class="hero">
        <div class="sub">Op je rekeningen</div>
        <div class="big">${eur(s.balance)}</div>
        <div class="sub">Deze maand ${left >= 0 ? `hou je tot nu toe ${eur(left)} over` : `geef je ${eur(-left)} meer uit dan er binnenkwam`}</div>
      </div>
      <div class="grid">
        ${tile("Binnen", eur(s.income), "deze maand", "#/geld")}
        ${tile("Uitgegeven", eur(s.spent), s.fixed ? `waarvan ${eur(s.fixed)} vaste lasten` : "deze maand", "#/geld")}
      </div>
      ${s.top.length ? `<div class="card"><h2>Waar het heen ging</h2><div>${s.top.map(([k, v]) => `<div class="row"><div class="grow title">${esc(k)}</div><div class="amount">${eur(v)}</div></div>`).join("")}</div></div>` : ""}
      ${money.accounts.length ? `<div class="card"><h2>Rekeningen</h2><div>${money.accounts.map((a) => `<div class="row"><div class="grow title">${esc(a.name)}</div><div class="amount">${a.balance != null ? eur(+a.balance, 2) : "—"}</div></div>`).join("")}</div></div>` : ""}
      </div><div class="stack">
      <div class="card"><h2>Laatste bij- en afschrijvingen</h2><div>
        ${s.recent.map((t) => `<div class="row"><div class="grow"><div class="title">${esc(whoOf(t))}</div><div class="sub">${esc(shortDay(t.booked_on + "T12:00:00"))}</div></div><div class="amount ${t.amount > 0 ? "in" : ""}">${t.amount > 0 ? "+" : ""}${eur(+t.amount, 2)}</div></div>`).join("") || `<div class="empty-note">Nog geen transacties.</div>`}
      </div></div></div></div>
    `));
  });
}

function viewMore() {
  app.replaceChildren(h(`
    ${header("Meer")}
    <div class="grid">
      ${tile("Coach", "Overleggen", "over je dag, doelen en geld", "#/meer/coach")}
      ${tile("Training", "Wat ga je doen", "één voorstel voor vandaag", "#/meer/training")}
      ${tile("Sport", "Hoe gaat het", "je week, je spieren en je herstel", "#/meer/sport")}
      ${tile("Prestaties", "Je punten", "wat je haalde en wat eraan komt", "#/meer/prestaties")}
      ${tile("Energie", "Stroom en gas", "per dag, met kosten", "#/meer/energie")}
      ${tile("Boodschappen", "Lijst", "toevoegen en afvinken", "#/meer/boodschappen")}
      ${tile("Kleding", "Je kast", "combinaties en wat je aanhad", "#/meer/kleding")}
      ${tile("Uiterlijk", "Stijl en kleur", "licht, donker, zwart", "#/meer/uiterlijk")}
      ${tile("Als app", "Installeren", "op je computer of iPhone", "#/meer/uiterlijk")}
    </div>
    <div class="card">
      <div class="sub">Je dagboek en ideeën blijven op je telefoon. Die zijn versleuteld en worden hier niet geopend.</div>
      ${DEMO ? "" : `<button class="link" id="out">Uitloggen</button>`}
    </div>
  `));
  document.getElementById("out")?.addEventListener("click", signOut);
}

async function viewRewards() {
  await withData("rewards", load.rewards, (x) => {
    const page = rewardsHtml(rewards(x), today());
    app.replaceChildren(h(`${header("Prestaties", "#/meer")}<div class="stack">${page.html}</div>`));
    page.seen();
  });
}

async function viewEnergy() {
  await withData("energy", load.energy, (readings) => {
    const days = energyDays(readings).slice(-14);
    const t = days.find((d) => d.day === today());
    const full = days.filter((d) => d.day !== today() && d.hours >= 20);
    const avg = full.length ? full.reduce((s, d) => s + d.kwh, 0) / full.length : 0;
    const max = Math.max(...days.map((d) => d.kwh), avg, 0.1);
    app.replaceChildren(h(`
      ${header("Energie", "#/meer")}
      <div class="grid four">
        ${tile("Vandaag", t ? num(t.kwh) + " kWh" : "—", t ? `zoveel als ${Math.round(t.kwh / 0.1)} keer water koken` : "nog geen meting", "#/meer/energie")}
        ${tile("Gas vandaag", t ? num(t.gas, 2) + " m³" : "—", t ? `zo'n ${Math.max(0, Math.round(t.gas / 0.4))} keer douchen` : "", "#/meer/energie")}
        ${tile("Gemiddeld", avg ? num(avg) + " kWh" : "—", avg ? `${eur(avg * PRICE_KWH * 30)} per maand aan stroom` : "per hele dag", "#/meer/energie")}
        ${tile("Kosten vandaag", t ? eur(t.kwh * PRICE_KWH + t.gas * PRICE_GAS, 2) : "—", "stroom en gas", "#/meer/energie")}
      </div>
      <div class="card"><h2>Stroom per dag</h2>
        ${days.length ? `<div class="bars" role="img" aria-label="Stroomverbruik per dag, laatste ${days.length} dagen">
          ${days.map((d) => `<div class="b" tabindex="0" style="height:${(d.kwh / max) * 100}%" data-tip="${esc(shortDay(d.day + "T12:00:00"))}: ${num(d.kwh)} kWh${d.gas ? ", " + num(d.gas, 2) + " m³ gas" : ""}${d.hours < 20 ? " (deels gemeten)" : ""}"></div>`).join("")}
          ${avg ? `<div class="avg" style="bottom:calc((100% - 8px) * ${avg / max})" title="gemiddeld"></div>` : ""}
        </div>
        <div class="axis"><span>${esc(shortDay(days[0].day + "T12:00:00"))}</span><span>gestreept = gemiddeld</span><span>vandaag</span></div>
        <table class="sr-only" style="position:absolute;left:-9999px"><caption>Stroom per dag</caption>${days.map((d) => `<tr><th>${d.day}</th><td>${num(d.kwh)} kWh</td><td>${num(d.gas, 2)} m³</td></tr>`).join("")}</table>`
        : `<div class="empty-note">Nog geen metingen. Die komen via je thuisserver.</div>`}
      </div>
    `));
    tips(app);
  });
}

async function viewShopping() {
  const part = housing();
  await withData("shopping", async () => { const [shopping, home] = await Promise.all([load.shopping(), part.read().catch((e) => { console.error(e); return null; })]); return { ...shopping, home }; }, ({ list, items, home }) => {
    app.replaceChildren(h(`
      ${header("Boodschappen", "#/meer")}
      ${list ? `<form class="add" id="add"><input name="t" placeholder="Wat moet er nog in huis?" autocomplete="off" aria-label="Product toevoegen" maxlength="200"><button class="btn">Voeg toe</button></form>
      <div class="card"><div id="items">${items.map((x) => `<div class="row ${x.checked ? "done" : ""}" data-id="${x.id}"><button class="check ${x.checked ? "on" : ""}" aria-label="${esc(x.name)} ${x.checked ? "terugzetten" : "afvinken"}" aria-pressed="${x.checked}"></button><div class="grow title">${esc(x.name)}</div>${x.quantity ? `<div class="when">${esc(num(x.quantity, 0))} ${esc(x.unit || "")}</div>` : ""}</div>`).join("") || `<div class="empty-note">De lijst is leeg.</div>`}</div></div>`
      : `<div class="card"><div class="empty-note">Je hebt nog geen boodschappenlijst. Maak er een in de app op je telefoon.</div></div>`}
      ${home ? part.html(home) : ""}
    `));
    if (home) part.wire(app, home);
    document.querySelectorAll("#items .check").forEach((b) => b.addEventListener("click", async () => {
      const row = b.closest(".row"); const on = !b.classList.contains("on");
      b.classList.toggle("on", on); row.classList.toggle("done", on); b.setAttribute("aria-pressed", on);
      try { if (!DEMO) await q(sb.from("shopping_items").update({ checked: on, checked_at: on ? new Date().toISOString() : null }).eq("id", row.dataset.id)); sessionStorage.removeItem(PRE + "shopping"); }
      catch (e) { console.error(e); b.classList.toggle("on", !on); row.classList.toggle("done", !on); toast("Lukte niet"); }
    }));
    document.getElementById("add")?.addEventListener("submit", async (ev) => {
      ev.preventDefault(); const name = ev.target.t.value.trim(); if (!name) return; ev.target.t.value = "";
      try { if (DEMO) demoData.shopping.items.push({ id: crypto.randomUUID(), name, checked: false }); else await q(sb.from("shopping_items").insert({ list_id: list.id, name })); sessionStorage.removeItem(PRE + "shopping"); viewShopping(); }
      catch (e) { console.error(e); ev.target.t.value = name; toast("Opslaan lukte niet"); }
    });
  });
}

// ---------- training ----------
const weekday = (d) => (d === addDays(today(), 1) ? "morgen" : new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long" }));
const CALL = { go: "Trainen kan", easy: "Kort en rustig", move: "Vandaag niet", done: "Gedaan", rest: "Rust", enough: "Kracht is klaar", train: "Kracht past nu" };

/** Wat kan je lijf vandaag, met één tik voor spierpijn. Na je antwoord is die vraag weg; wijzigen kan per spier bij Sport. Zelf kiezen doe je op het trainingsscherm. */
function trainingCard(m) {
  const p = m.planned[0], s = m.strength, sore = m.tender.map((k) => m.status.find((x) => x.key === k)), level = Math.max(0, ...sore.map((x) => x.sore));
  const strength = (!p || p.call === "move" || p.call === "done") && s.call === "train";
  if (m.restDay && !p) return `<div class="card train"><div class="head"><h2>Je training</h2><a class="link" href="#/meer/training">Kies zelf ›</a></div><div><b class="call">Rustdag</b><div>Je spieren worden sterker terwijl je rust.</div></div></div>`;
  return `<div class="card train"><div class="head"><h2>Je training</h2><a class="link" href="#/meer/training">Kies zelf ›</a></div>
    ${p ? `<div><b class="call">${CALL[p.call]}</b><div class="sub">${esc(p.event.title)}, ${esc(time(p.event.starts_at))}</div><div>${esc(p.why)}</div></div>${p.to ? `<button class="btn" data-move>Zet op ${esc(weekday(p.to.day))}</button>` : ""}` : ""}
    ${strength ? `<div><b class="call">${p && s.call === "train" ? "Wel kracht voor" : CALL[s.call]}${s.call === "train" ? `${p ? " " : ": "}${esc(muscleNames(s.muscles))}` : ""}</b><div>${esc(s.why)}</div></div>${s.call === "train" ? `<button class="btn ghost" data-strength>Ik heb dit gedaan</button>` : m.made ? `<button class="link" data-unstrength>Toch niet gedaan</button>` : ""}` : !p ? `<div class="sub">${esc(s.why)}</div>` : ""}
    ${m.tender.length && !m.said ? `<div class="field"><span>Spierpijn in je ${esc(muscleNames(m.tender))}?</span><div class="seg" role="group" aria-label="Spierpijn">${[0, 1, 2].map((l) => `<button data-sore="${l}" aria-pressed="${level > 0 && Math.min(level, 2) === l}">${SORE[l]}</button>`).join("")}</div></div>` : ""}</div>`;
}

/** raw = { workouts, soreness }; data = wat er op het scherm staat en de afspraken bevat. */
function wireTraining(m, raw, data, choose) {
  const t = today();
  const keep = async (change, undo, save) => {
    change(); redraw();
    try { await queue(async () => { if (!DEMO) await save(); }); } catch (e) { console.error(e); undo(); redraw(); toast("Opslaan lukte niet"); }
  };
  const sore = (muscles, level) => {
    const old = raw.soreness, rows = muscles.map((muscle) => ({ day: t, muscle, level }));
    keep(() => { raw.soreness = old.filter((x) => x.day !== t || !muscles.includes(x.muscle)).concat(rows); }, () => { raw.soreness = old; },
      () => q(sb.from("muscle_soreness").upsert(rows, { onConflict: "user_id,day,muscle" })));
  };
  app.querySelectorAll("[data-sore]").forEach((b) => b.addEventListener("click", () => sore(b.dataset.muscle ? [b.dataset.muscle] : m.tender, +b.dataset.sore)));
  app.querySelector("[data-move]")?.addEventListener("click", () => {
    const { event: e, to } = m.planned[0], old = { starts_at: e.starts_at, ends_at: e.ends_at }, next = { starts_at: to.starts_at, ends_at: to.ends_at };
    keep(() => Object.assign(e, next), () => Object.assign(e, old), () => moveEvent(e, old, next));
  });
  app.querySelector("[data-strength]")?.addEventListener("click", () => {
    const end = new Date(), w = { id: crypto.randomUUID(), sport: "fitness", kind: "training", start_at: new Date(end - 30 * 6e4).toISOString(), end_at: end.toISOString(), duration_min: 30, perceived_effort: 6, muscles: m.strength.muscles, origin: "manual" };
    keep(() => raw.workouts.push(w), () => { raw.workouts = raw.workouts.filter((x) => x !== w); }, () => q(sb.from("workouts").insert(w)));
  });
  choose?.({ keep, redraw, weekday,
    create: (e) => q(sb.from("events").insert({ ...e, timezone: "Europe/Amsterdam" })),
    // De opslag werkt met de oude stand; een los gemaakte keer uit een reeks krijgt daarna zijn eigen nummer.
    move: async (copy, old, next, shownEvent) => { await moveEvent(copy, old, next); shownEvent.id = copy.id; },
    drop: (e) => q(sb.from("events").update(e.series_id ? { is_cancelled: true } : { deleted_at: new Date().toISOString() }).eq("id", e.id)),
    log: (w) => keep(() => raw.workouts.push(w), () => { raw.workouts = raw.workouts.filter((y) => y !== w); }, () => q(sb.from("workouts").insert(w))) });
  app.querySelector("[data-unstrength]")?.addEventListener("click", () => {
    const old = raw.workouts;
    keep(() => { raw.workouts = old.filter((x) => x.id !== m.made.id); }, () => { raw.workouts = old; }, () => q(sb.from("workouts").update({ deleted_at: new Date().toISOString() }).eq("id", m.made.id)));
  });
}

/** Alleen deze keer. Bij een reeks blijft de rest staan, net als "alleen deze" op je telefoon. */
async function moveEvent(e, old, next) {
  if (!e.id.includes(":")) {
    await q(sb.from("events").update(next).eq("id", e.id));
    return moveReminder("event_id", e.id, new Date(next.starts_at) - new Date(old.starts_at));
  }
  const id = crypto.randomUUID();
  await q(sb.from("events").insert({ id, series_id: e.series_id, recurrence_id: e.recurrence_id, title: e.title, description: e.description, location_text: e.location_text, kind: e.kind, all_day: false, important: !!e.important, origin: "manual", timezone: "Europe/Amsterdam", ...next }));
  e.id = id;
  const [series] = await q(sb.from("recurring_events").select("default_reminder_minutes").eq("id", e.series_id));
  const at = series?.default_reminder_minutes?.length ? new Date(new Date(next.starts_at) - series.default_reminder_minutes[0] * 6e4) : null;
  if (at > new Date()) await q(sb.from("reminders").insert({ event_id: id, title: e.title, remind_at: at.toISOString() }));
}

const loadSport = async () => { const [training, events] = await Promise.all([load.training(), load.events(14)]); return { training, events }; };
/** Alleen wat je vandaag gaat doen. Hoe het met je lijf en je sport gaat staat bij Sport. */
async function viewTraining() {
  await withData("training", loadSport, (d) => {
    const t = today(), m = trainingDay(d.training, d.events, t);
    let tools = null; // komt van wireTraining, zodat bewaren en terugdraaien overal gelijk gaat
    const card = chooseCard(m, d, t, { weekday, keep: (...a) => tools.keep(...a), redraw, create: (e) => tools.create(e), move: (...a) => tools.move(...a), drop: (e) => tools.drop(e), log: (w) => tools.log(w), train: (minutes, view) => { homeAsk = { minutes, view }; location.hash = "#/meer/thuis"; } });
    app.replaceChildren(h(`${header("Training", "#/meer")}<div class="narrow-page">${card.html}</div>`));
    wireTraining(m, d.training, d, (t) => { tools = t; }); card.wire(app);
  });
}

let atHome = null, homeAsk = null; // de training blijft bestaan, ook als het scherm ververst
/** Thuis trainen of rekken met het mannetje erbij. */
async function viewHomeTraining() {
  const { homeTraining } = await import("./figure/home.js"); if (route() !== "meer/thuis") return; // pas laden als je het opent
  await withData("training", loadSport, (d) => {
    const t = today(), m = trainingDay(d.training, d.events, t); let tools = null;
    app.replaceChildren(h(`${header("Thuis trainen", "#/meer/training")}<div class="narrow-page"><section class="card"><div id="home-training"></div></section></div>`));
    wireTraining(m, d.training, d, (x) => { tools = x; });
    const body = { status: m.status, call: m.strength.call, legsSoon: m.legsSoon, today: t, late: new Date().getHours() >= 20, fit: fitness(m.done.map((w) => ({ date: w.day, minutes: w.minutes, effort: w.rpe })), t), minutes: homeAsk?.minutes, workouts: d.training.workouts.filter((w) => w.notes) };
    app.querySelector(".bar-top .back")?.addEventListener("click", (e) => { if (atHome?.back()) e.preventDefault(); });
    const spot = document.getElementById("home-training");
    const save = (r) => { const end = new Date(); tools.log({ id: crypto.randomUUID(), sport: r.stretch ? "yoga" : "fitness", kind: r.stretch ? "everyday" : "training", start_at: new Date(end - r.minutes * 6e4).toISOString(), end_at: end.toISOString(), duration_min: r.minutes, perceived_effort: r.stretch ? null : r.minutes <= 10 ? 5 : 6, muscles: r.stretch ? null : r.muscles, origin: "manual", notes: r.notes }); };
    if (atHome) { spot.replaceWith(atHome.root); atHome.save = save; atHome.update(body); }
    else { let lock = null; atHome = homeTraining(spot, body, { save: (r) => atHome.save(r), awake: async (on) => { try { if (on) lock = await navigator.wakeLock?.request("screen"); else { await lock?.release(); lock = null; } } catch { /* mag niet, dan gaat het scherm gewoon uit */ } } }); atHome.save = save; }
    if (homeAsk) { atHome.open(homeAsk.minutes, homeAsk.view); homeAsk = null; }
  });
}
addEventListener("hashchange", () => { if (route() !== "meer/thuis") atHome?.leave(); });

const SPORT_NAME = { fitness: "Kracht", running: "Hardlopen", swimming: "Zwemmen", cycling: "Fietsen", hockey: "Hockey", yoga: "Yoga", football: "Voetbal", tennis: "Tennis" };
let figure = null; // één mannetje dat blijft bestaan, ook als het scherm ververst
let sportOpen = { fold: "", moves: false };
/** Alleen kijken: het mannetje, je lijf in één regel en je week in één regel. Iets kiezen of plannen doe je bij Training. */
async function viewSport() {
  await withData("training", loadSport, (d) => {
    const t = today(), m = trainingDay(d.training, d.events, t), monday = mondayOf(t), week = m.done.filter((w) => w.day >= monday);
    const how = (s) => [s.sore ? "Spierpijn" : s.ready ? "Hersteld" : "Herstelt", s.ready ? "" : `weer goed ${s.readyOn <= t ? "vandaag" : weekday(s.readyOn)}`].filter(Boolean).join(", ");
    const rows = d.training.workouts.filter((w) => w.kind !== "everyday" && w.sport !== "walking").sort((a, b) => (a.start_at < b.start_at ? 1 : -1)), ratio = loadRatio(m.done, t);
    const fold = (key, title, inside) => `<details class="fold" data-fold="${key}" ${sportOpen.fold === key ? "open" : ""}><summary>${title}</summary><div>${inside}</div></details>`;
    const last = (s) => (s.last ? `${s.last === t ? "vandaag" : s.last === addDays(t, -1) ? "gisteren" : dayText(s.last)} getraind` : "lang niet getraind");
    app.replaceChildren(h(`
      ${header("Sport", "#/meer")}<div class="narrow-page stack">
      <section class="card"><div id="figure"></div><button class="link" data-moves aria-expanded="${sportOpen.moves}">${sportOpen.moves ? "Oefeningen sluiten" : "Oefeningen bekijken"}</button>
        <div>${esc(bodyLine(m.status))}</div><div class="sub">${week.length ? `Deze week ${week.length} ${week.length === 1 ? "training" : "trainingen"}, ${num(week.reduce((n, w) => n + (w.minutes || 0), 0), 0)} minuten.` : "Deze week nog niet getraind."}</div></section>
      <div class="card">${fold("spieren", "Je spieren", `<div class="muscles">${[...m.status].sort((a, b) => a.ready - b.ready || b.sore - a.sore).map((s) => `<div class="muscle"><i class="${s.sore ? "sore" : s.ready ? "ready" : "busy"}"></i><div class="grow"><b>${esc(MUSCLES[s.key][0].toUpperCase() + MUSCLES[s.key].slice(1))}</b><div class="sub">${esc(how(s))} · ${esc(last(s))}</div></div><div class="seg" role="group" aria-label="Spierpijn in ${esc(MUSCLES[s.key])}">${SORE.slice(0, 3).map((n, l) => `<button data-muscle="${s.key}" data-sore="${l}" aria-pressed="${Math.min(2, s.sore) === l}">${n}</button>`).join("")}</div></div>`).join("")}</div>`)}
      ${fold("lijst", "Alle trainingen", rows.length ? rows.map((w) => `<div class="row"><div class="grow"><div class="title">${esc(SPORT_NAME[w.sport] || "Sport")}</div><div class="sub">${esc([dayText(dayKey(w.start_at)), w.duration_min && `${w.duration_min} min`, +w.distance_m > 0 && `${num(w.distance_m / 1000, 1)} km`].filter(Boolean).join(", "))}</div></div><div class="when">${w.perceived_effort ? effortWord(w.perceived_effort) : ""}</div></div>`).join("") : `<div class="sub">Nog geen trainingen.</div>`)}
      ${fold("zwaar", "Hoe zwaar was je week?", `<div class="${ratio > 1.5 ? "err" : "sub"}">${ratio === null ? "Nog te weinig om te vergelijken. Vul na je training in hoe zwaar hij was, dan zie je hier of je meer of minder doet dan normaal." : ratio > 1.5 ? "Flink zwaarder dan normaal. Neem genoeg rust." : ratio > 1.2 ? "Iets zwaarder dan normaal." : ratio < 0.8 ? "Lichter dan normaal." : "Ongeveer zoals normaal."}</div>`)}</div></div>`));
    app.querySelectorAll(".fold").forEach((f) => f.addEventListener("toggle", () => { if (f.open) { sportOpen.fold = f.dataset.fold; app.querySelectorAll(".fold").forEach((o) => { if (o !== f) o.open = false; }); } else if (sportOpen.fold === f.dataset.fold) sportOpen.fold = ""; }));
    const body = { status: m.status.map((s) => ({ ...s, note: [s.sore ? `${["", "beetje", "flinke", "veel"][s.sore]} spierpijn` : "", s.last && last(s)].filter(Boolean).join(", ") })), call: m.strength.call, legsSoon: m.legsSoon, fit: fitness(m.done.map((w) => ({ date: w.day, minutes: w.minutes, effort: w.rpe })), t) };
    const spot = document.getElementById("figure");
    if (figure) { spot.replaceWith(figure.root); figure.update(body); } else figure = figurePanel(spot, body);
    figure.root.classList.toggle("brief", !sportOpen.moves);
    app.querySelector("[data-moves]").addEventListener("click", () => { sportOpen.moves = !sportOpen.moves; if (!sportOpen.moves) figure.home(); redraw(); });
    wireTraining(m, d.training, d);
  });
}

function viewLook() {
  const l = look();
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${l[k] === v}">${n}</button>`).join("")}</div>`;
  const accents = [["blue", "Blauw", "#3B6CF6"], ["green", "Groen", "#0F7F58"], ["purple", "Paars", "#7A4CF0"], ["coral", "Koraal", "#D2482F"], ["pink", "Roze", "#D63F8C"], ["graphite", "Grafiet", "#3F4656"]];
  const styles = [["soft", "Zacht", "Ronde kaarten die zweven"], ["clean", "Strak", "Vlak, dunne lijnen, rustig"], ["compact", "Compact", "Meer op je scherm"], ["playful", "Speels", "Extra rond met een vleugje kleur"]];
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  app.replaceChildren(h(`
    ${header("Uiterlijk", "#/meer")}
    <div class="label">Licht of donker</div>
    <div class="card">${seg("mode", [["glow", "Gloed"], ["auto", "Auto"], ["light", "Licht"], ["dark", "Donker"], ["black", "Zwart"]])}</div>
    <div class="label">Stijl</div>
    <div class="card"><div class="styles">${styles.map(([v, n, d]) => `<button class="style-opt" data-k="style" data-v="${v}" aria-pressed="${l.style === v}"><b>${n}</b><span>${d}</span></button>`).join("")}</div></div>
    ${l.mode === "glow" ? "" : `<div class="label">Kleur</div>
    <div class="card"><div class="swatches">${accents.map(([v, n, c]) => `<button class="swatch" data-k="accent" data-v="${v}" aria-pressed="${l.accent === v}" aria-label="${n}" style="background:${c}">${l.accent === v ? "✓" : ""}</button>`).join("")}</div></div>`}
    <div class="label">Tekst</div>
    <div class="card">${seg("text", [["small", "Klein"], ["normal", "Normaal"], ["large", "Groot"]])}</div>
    ${standalone ? "" : `<div class="label">Als app</div><div class="card"><div>Op de computer: klik in Chrome of Edge rechts in de adresbalk op het installeer-icoon. LifeOS krijgt dan een eigen venster.</div><div>Op je iPhone: open deze pagina in Safari, tik op de deelknop <b>⬆︎</b> en kies <b>Zet op beginscherm</b>. Dan opent LifeOS als een gewone app, zonder adresbalk.</div></div>`}
  `));
  app.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { setLook(b.dataset.k, b.dataset.v); viewLook(); }));
}

// ---------- kleine onderdelen ----------
/** Kop van elk scherm: pijl terug, titel, knoppen rechts. De computer heeft het menu links, dus daar is de pijl niet nodig. */
function header(title, back = null, actions = "") {
  return `<div class="bar-top">${back ? `<a class="back only-narrow" href="${back}" aria-label="Terug">‹</a>` : ""}<h1>${esc(title)}</h1>${actions}</div>`;
}
function tips(root) {
  let tip;
  const show = (el) => { hide(); tip = document.createElement("div"); tip.className = "tip"; tip.textContent = el.dataset.tip; document.body.append(tip);
    const r = el.getBoundingClientRect(); const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px"; tip.style.top = (r.top - 36) + "px"; };
  const hide = () => { tip?.remove(); tip = null; };
  root.querySelectorAll("[data-tip]").forEach((el) => { el.addEventListener("mouseenter", () => show(el)); el.addEventListener("focus", () => show(el)); el.addEventListener("click", () => show(el)); el.addEventListener("mouseleave", hide); el.addEventListener("blur", hide); });
}

function toast(msg) {
  const t = document.createElement("div"); t.className = "tip"; t.textContent = msg; t.setAttribute("role", "status");
  t.style.left = "50%"; t.style.transform = "translateX(-50%)"; t.style.bottom = "100px"; document.body.append(t); setTimeout(() => t.remove(), 2500);
}

// ---------- inloggen ----------
async function sha256(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

async function viewLogin(message) {
  tabs.hidden = true;
  app.replaceChildren(h(`
    <div class="login card" style="background:none;box-shadow:none;border:0">
      <img class="logo" src="icons/icon.svg" alt="">
      <h1>LifeOS</h1>
      <p class="sub">Log in met hetzelfde Google-account als op je telefoon.</p>
      <div id="gbtn"></div>
      ${message ? `<p class="err">${esc(message)}</p>` : ""}
    </div>`));
  const raw = crypto.randomUUID() + crypto.randomUUID();
  const hashed = await sha256(raw);
  await new Promise((res) => { if (window.google?.accounts) return res(); const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = res; s.onerror = res; document.head.append(s); });
  if (!window.google?.accounts) { app.querySelector("#gbtn").replaceChildren(h(`<p class="err">Google-inloggen laadt niet. Controleer je verbinding.</p>`)); return; }
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID, nonce: hashed, ux_mode: "popup", use_fedcm_for_prompt: true,
    callback: async ({ credential }) => {
      const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: credential, nonce: raw });
      if (error) { console.error(error); viewLogin("Inloggen lukte niet. Probeer het opnieuw."); } else start();
    },
  });
  google.accounts.id.renderButton(app.querySelector("#gbtn"), { theme: "filled_blue", size: "large", shape: "pill", text: "signin_with", locale: "nl" });
}

app.addEventListener("click", (e) => { if (e.target.closest("[data-reload]")) location.reload(); });

// ---------- navigatie ----------
let currentRoute = "";
const route = () => (location.hash.replace(/^#\/?/, "") || "vandaag");

function drawTabs(r) {
  const [top, sub] = r.split("/"), at = (on) => (on ? 'aria-current="page"' : "");
  tabs.hidden = false;
  tabs.replaceChildren(h(`<div class="name">LifeOS</div>` + Object.entries(ROUTES).map(([k, v]) => `<a href="#/${k}" ${v.narrow ? 'class="narrow"' : ""} ${at(k === top)}>${v.icon}${v.label}</a>`).join("")
    + [["coach", "Coach"], ["training", "Training"], ["sport", "Sport"], ["prestaties", "Prestaties"], ["energie", "Energie"], ["boodschappen", "Boodschappen"], ["kleding", "Kleding"], ["uiterlijk", "Uiterlijk"]].map(([k, n]) => `<a class="wide" href="#/meer/${k}" ${at(top === "meer" && sub === k)}>${ICONS[k]}${n}</a>`).join("")
    + (DEMO ? "" : `<a class="wide" href="#/meer" ${at(r === "meer")} style="margin-top:auto">${ROUTES.meer.icon}Meer</a>`)));
}

function render(quiet) {
  const r = route(); currentRoute = r;
  const [top, sub] = r.split("/");
  if (guest) { if (quiet !== true) window.scrollTo(0, 0); return renderGuest(r); }
  document.body.classList.remove("guest");
  drawTabs(r);
  if (quiet !== true) window.scrollTo(0, 0);
  if (top === "meer" && SUB[sub]) return SUB[sub]();
  (ROUTES[top] || ROUTES.vandaag).render(sub, quiet === true);
}

async function start() {
  if (!DEMO) {
    const { data } = await sb.auth.getSession();
    if (!data.session) return viewLogin();
    // Wie via een uitnodiging komt, ziet alleen wat er gedeeld is: de spullen voor huis, de kleding of allebei.
    if (guest || !localStorage.getItem("known")) {
      const pages = await sharedWithMe(data.session.user.id);
      if (pages?.length) { guest = true; guestPages = pages; localStorage.setItem("guest", "1"); localStorage.setItem("guest-pages", pages.join(",")); }
      else if (pages && !guest) localStorage.setItem("known", "1");
    }
  }
  await loadBook().catch(console.error);
  window.onhashchange = render;
  // Op de computer blijft dit venster vaak open staan: kom je terug, dan ververst het stil.
  let left = 0;
  document.addEventListener("visibilitychange", () => { if (document.hidden) left = Date.now(); else if (Date.now() - left > 6e4 && document.activeElement?.tagName !== "INPUT") render(true); });
  render();
}

if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register("sw.js").catch(() => {});
start();
