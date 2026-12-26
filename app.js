// LifeOS in de browser en als app op je iPhone. Zelfde Supabase en zelfde Google-account als de Android-app.
// Het dagboek blijft op je telefoon: dat is versleuteld en wordt hier nooit geladen.
import { SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_CLIENT_ID } from "./config.js";
import { demoData } from "./demo.js";
import { monthReport, whoOf, occurrences, nextDue } from "./rules.js";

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
  set: (k, v) => { try { sessionStorage.setItem(PRE + k, JSON.stringify(v)); } catch {} },
};

// ---------- uiterlijk ----------
const LOOK_KEYS = { mode: "auto", accent: "blue", style: "soft", text: "normal" };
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
    return q(sb.from("tasks").select("id,parent_task_id,title,notes,due_at,due_all_day,priority,status,category,rrule").is("deleted_at", null)
      .in("status", ["open", "in_progress", "waiting"]).order("due_at", { ascending: true, nullsFirst: false }).limit(200));
  },
  async events(days = 14) {
    if (DEMO) return demoData.events;
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const to = new Date(from); to.setDate(to.getDate() + days);
    const cols = "id,series_id,recurrence_id,is_cancelled,title,starts_at,ends_at,all_day,location_text";
    const back = new Date(from); back.setDate(back.getDate() - 31);
    const [inRange, moved, series] = await Promise.all([
      q(sb.from("events").select(cols).is("deleted_at", null).gte("ends_at", from.toISOString()).lt("starts_at", to.toISOString())),
      q(sb.from("events").select(cols).is("deleted_at", null).gte("recurrence_id", back.toISOString()).lt("recurrence_id", to.toISOString())),
      q(sb.from("recurring_events").select("id,title,location_text,all_day,dtstart,duration,rrule,until_at").is("deleted_at", null).lt("dtstart", to.toISOString())),
    ]);
    const rows = [...new Map([...inRange, ...moved].map((r) => [r.id, r])).values()];
    return occurrences(rows, series, from, to);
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
const ROUTES = {
  vandaag: { label: "Vandaag", icon: "☀", render: viewToday },
  taken: { label: "Taken", icon: "✓", render: viewTasks },
  agenda: { label: "Agenda", icon: "▦", render: viewAgenda },
  geld: { label: "Geld", icon: "€", render: viewMoney },
  meer: { label: "Meer", icon: "⋯", render: viewMore },
};
const SUB = { energie: viewEnergy, boodschappen: viewShopping, uiterlijk: viewLook };

function greeting() { const u = new Date().getHours(); return u < 6 ? "Goedenacht" : u < 12 ? "Goedemorgen" : u < 18 ? "Goedemiddag" : "Goedenavond"; }

// Laat de oude stand staan en ververs stil; meld alleen een fout.
async function withData(key, loader, draw) {
  const old = cache.get(key);
  if (old) draw(old); else app.replaceChildren(h(`<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`));
  try { const fresh = await loader(); cache.set(key, fresh); if (route() === currentRoute) draw(fresh); }
  catch (e) { console.error(e); if (!old) app.replaceChildren(h(`<h1>Even niet</h1><div class="card"><p class="err">Kon je gegevens niet laden. Probeer het zo opnieuw.</p><button class="btn" data-reload>Opnieuw</button></div>`)); }
}

async function viewToday() {
  await withData("today", async () => {
    const [tasks, events, readings] = await Promise.all([load.tasks(), load.events(2), load.energy().catch(() => [])]);
    return { tasks, events, readings };
  }, ({ tasks, events, readings }) => {
    const t = today();
    const todays = events.filter((e) => dayKey(e.starts_at) === t || (e.all_day && dayKey(e.starts_at) <= t && dayKey(e.ends_at) >= t));
    const due = tasks.filter((x) => x.due_at && dayKey(x.due_at) <= t);
    const late = due.filter((x) => dayKey(x.due_at) < t).length;
    const next = todays.find((e) => new Date(e.ends_at) > new Date() && !e.all_day);
    const days = energyDays(readings); const e = days.find((d) => d.day === t);
    app.replaceChildren(h(`
      <h1>${greeting()}</h1>
      <div class="hero">
        <div class="sub">${esc(dayName(new Date()))}</div>
        <div class="big">${next ? esc(time(next.starts_at)) + " " + esc(next.title) : todays.length ? "Niets meer vandaag" : "Een vrije dag"}</div>
        <div class="sub">${due.length ? `${due.length} ${due.length === 1 ? "taak" : "taken"} voor vandaag${late ? `, waarvan ${late} te laat` : ""}` : "Geen taken voor vandaag"}</div>
      </div>
      <div class="grid">
        ${tile("Taken", due.length ? String(due.length) : "Alles af", late ? `${late} te laat` : "voor vandaag", "#/taken", late > 0)}
        ${tile("Agenda", String(todays.length), todays.length === 1 ? "afspraak vandaag" : "afspraken vandaag", "#/agenda")}
        ${tile("Energie", e ? num(e.kwh) + " kWh" : "—", e ? `${eur(e.kwh * PRICE_KWH + e.gas * PRICE_GAS, 2)} vandaag` : "nog geen meting", "#/meer/energie")}
        ${tile("Boodschappen", "Lijst", "bekijken en afvinken", "#/meer/boodschappen")}
      </div>
      ${todays.length ? `<div class="card"><h2>Vandaag</h2>${todays.map(eventRow).join("")}</div>` : ""}
      ${due.length ? `<div class="card"><h2>Te doen</h2><div id="due"></div></div>` : ""}
    `));
    if (due.length) taskList(document.getElementById("due"), due.slice(0, 6));
  });
}

const tile = (t, v, s, href, alert = false) =>
  `<a class="tile" href="${href}" style="text-decoration:none"><div class="t">${esc(t)}</div><div class="v">${esc(v)}</div><div class="s ${alert ? "alert" : ""}">${esc(s)}</div></a>`;

const eventRow = (e) => `<div class="row"><span class="dot" aria-hidden="true"></span><div class="grow"><div class="title">${esc(e.title)}</div>${e.location_text ? `<div class="sub">${esc(e.location_text)}</div>` : ""}</div><div class="when">${e.all_day ? "hele dag" : esc(time(e.starts_at) + "–" + time(e.ends_at))}</div></div>`;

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
    id, parent_task_id: t.parent_task_id, title: t.title, notes: t.notes, category: t.category, priority: t.priority, rrule: t.rrule,
    due_at: next.toISOString(), due_all_day: t.due_all_day, origin: "automation", recurrence_parent_id: t.id,
  });
  if (error?.code === "23505") return; // de telefoon was ons voor
  if (error) throw error;
  if (reminders[0] && t.due_at) await q(sb.from("reminders").insert({ task_id: id, title: t.title, remind_at: new Date(+next + (new Date(reminders[0].remind_at) - new Date(t.due_at))).toISOString() }));
}

function taskList(root, items) {
  root.replaceChildren(h(items.map((x) => `
    <div class="row" data-id="${x.id}">
      <button class="check" aria-label="${esc(x.title)} afvinken"></button>
      <div class="grow"><div class="title">${esc(x.title)}</div>${x.rrule ? `<div class="sub">komt terug</div>` : ""}</div>
      <div class="when ${x.due_at && dayKey(x.due_at) < today() ? "err" : ""}">${esc(dueLabel(x))}</div>
    </div>`).join("") || `<div class="empty-note">Niets te doen.</div>`));
  root.querySelectorAll(".check").forEach((b) => b.addEventListener("click", async () => {
    const row = b.closest(".row"); const id = row.dataset.id;
    if (b.disabled) return;
    b.disabled = true; b.classList.add("on"); row.classList.add("done");
    try {
      if (DEMO) demoData.tasks = demoData.tasks.filter((x) => x.id !== id); else await completeTask(items.find((x) => x.id === id));
      sessionStorage.clear();
      setTimeout(() => row.remove(), 600);
    } catch (e) { console.error(e); b.disabled = false; b.classList.remove("on"); row.classList.remove("done"); toast("Afvinken lukte niet"); }
  }));
}

async function viewTasks() {
  await withData("tasks", load.tasks, (tasks) => {
    const t = today();
    const groups = [
      ["Vandaag en eerder", tasks.filter((x) => x.due_at && dayKey(x.due_at) <= t)],
      ["Binnenkort", tasks.filter((x) => x.due_at && dayKey(x.due_at) > t)],
      ["Zonder datum", tasks.filter((x) => !x.due_at)],
    ].filter(([, l]) => l.length);
    app.replaceChildren(h(`
      <h1>Taken</h1>
      <form class="add card" style="flex-direction:row" id="add"><input name="t" placeholder="Nieuwe taak" autocomplete="off" aria-label="Nieuwe taak" maxlength="500"><button class="btn">Voeg toe</button></form>
      ${groups.map(([n], i) => `<div class="label">${n}</div><div class="card" id="g${i}"></div>`).join("") || `<div class="card"><div class="empty-note">Alles is af. Lekker.</div></div>`}
    `));
    groups.forEach(([, l], i) => taskList(document.getElementById("g" + i), l));
    document.getElementById("add").addEventListener("submit", async (ev) => {
      ev.preventDefault(); const inp = ev.target.t; const title = inp.value.trim(); if (!title) return;
      inp.value = "";
      try { if (DEMO) demoData.tasks.push({ id: crypto.randomUUID(), title, due_at: null, due_all_day: true }); else await q(sb.from("tasks").insert({ title, origin: "manual" })); sessionStorage.clear(); viewTasks(); }
      catch (e) { console.error(e); inp.value = title; toast("Opslaan lukte niet"); }
    });
  });
}

async function viewAgenda() {
  await withData("agenda", () => load.events(14), (events) => {
    const byDay = new Map();
    events.forEach((e) => { const k = dayKey(e.starts_at); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); });
    app.replaceChildren(h(`
      <h1>Agenda</h1>
      ${[...byDay.entries()].map(([d, l]) => `<div class="label">${d === today() ? "Vandaag" : esc(dayName(d + "T12:00:00"))}</div><div class="card">${l.map(eventRow).join("")}</div>`).join("")
        || `<div class="card"><div class="empty-note">De komende twee weken staat er niets. Ruimte genoeg.</div></div>`}
    `));
  });
}

async function viewMoney() {
  await withData("money", load.money, (money) => {
    const s = monthStory(money);
    const left = s.income - s.spent;
    app.replaceChildren(h(`
      <h1>Geld</h1>
      <div class="hero">
        <div class="sub">Op je rekeningen</div>
        <div class="big">${eur(s.balance)}</div>
        <div class="sub">Deze maand ${left >= 0 ? `hou je tot nu toe ${eur(left)} over` : `geef je ${eur(-left)} meer uit dan er binnenkwam`}</div>
      </div>
      <div class="grid">
        ${tile("Binnen", eur(s.income), "deze maand", "#/geld")}
        ${tile("Uitgegeven", eur(s.spent), s.fixed ? `waarvan ${eur(s.fixed)} vaste lasten` : "deze maand", "#/geld")}
      </div>
      ${s.top.length ? `<div class="card"><h2>Waar het heen ging</h2>${s.top.map(([k, v]) => `<div class="row"><div class="grow title">${esc(k)}</div><div class="amount">${eur(v)}</div></div>`).join("")}</div>` : ""}
      <div class="card"><h2>Laatste bij- en afschrijvingen</h2>
        ${s.recent.map((t) => `<div class="row"><div class="grow"><div class="title">${esc(whoOf(t))}</div><div class="sub">${esc(shortDay(t.booked_on + "T12:00:00"))}</div></div><div class="amount ${t.amount > 0 ? "in" : ""}">${t.amount > 0 ? "+" : ""}${eur(+t.amount, 2)}</div></div>`).join("") || `<div class="empty-note">Nog geen transacties.</div>`}
      </div>
      ${money.accounts.length ? `<div class="label">Rekeningen</div><div class="card">${money.accounts.map((a) => `<div class="row"><div class="grow title">${esc(a.name)}</div><div class="amount">${a.balance != null ? eur(+a.balance, 2) : "—"}</div></div>`).join("")}</div>` : ""}
    `));
  });
}

function viewMore() {
  app.replaceChildren(h(`
    <h1>Meer</h1>
    <div class="grid">
      ${tile("Energie", "Stroom en gas", "per dag, met kosten", "#/meer/energie")}
      ${tile("Boodschappen", "Lijst", "toevoegen en afvinken", "#/meer/boodschappen")}
      ${tile("Uiterlijk", "Stijl en kleur", "licht, donker, zwart", "#/meer/uiterlijk")}
      ${tile("Op je iPhone", "Installeren", "als app op je beginscherm", "#/meer/uiterlijk")}
    </div>
    <div class="card">
      <div class="sub">Je dagboek en ideeën blijven op je telefoon. Die zijn versleuteld en worden hier niet geopend.</div>
      ${DEMO ? "" : `<button class="link" id="out">Uitloggen</button>`}
    </div>
  `));
  document.getElementById("out")?.addEventListener("click", async () => { await sb.auth.signOut(); sessionStorage.clear(); location.hash = ""; location.reload(); });
}

async function viewEnergy() {
  await withData("energy", load.energy, (readings) => {
    const days = energyDays(readings).slice(-14);
    const t = days.find((d) => d.day === today());
    const full = days.filter((d) => d.day !== today() && d.hours >= 20);
    const avg = full.length ? full.reduce((s, d) => s + d.kwh, 0) / full.length : 0;
    const max = Math.max(...days.map((d) => d.kwh), avg, 0.1);
    app.replaceChildren(h(`
      <a class="link" href="#/meer">‹ Meer</a>
      <h1>Energie</h1>
      <div class="grid">
        ${tile("Vandaag", t ? num(t.kwh) + " kWh" : "—", t ? `zoveel als ${Math.round(t.kwh / 0.1)} keer water koken` : "nog geen meting", "#/meer/energie")}
        ${tile("Gas vandaag", t ? num(t.gas, 2) + " m³" : "—", t ? `zo'n ${Math.max(0, Math.round(t.gas / 0.4))} keer douchen` : "", "#/meer/energie")}
        ${tile("Gemiddeld", avg ? num(avg) + " kWh" : "—", avg ? `${eur(avg * PRICE_KWH * 30)} per maand aan stroom` : "per hele dag", "#/meer/energie")}
        ${tile("Kosten vandaag", t ? eur(t.kwh * PRICE_KWH + t.gas * PRICE_GAS, 2) : "—", "stroom en gas", "#/meer/energie")}
      </div>
      <div class="card"><h2>Stroom per dag</h2>
        ${days.length ? `<div class="bars" role="img" aria-label="Stroomverbruik per dag, laatste ${days.length} dagen">
          ${days.map((d) => `<div class="b" tabindex="0" style="height:${(d.kwh / max) * 100}%" data-tip="${esc(shortDay(d.day + "T12:00:00"))}: ${num(d.kwh)} kWh${d.gas ? ", " + num(d.gas, 2) + " m³ gas" : ""}${d.hours < 20 ? " (deels gemeten)" : ""}"></div>`).join("")}
          ${avg ? `<div class="avg" style="bottom:${(avg / max) * 132}px" title="gemiddeld"></div>` : ""}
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
  await withData("shopping", load.shopping, ({ list, items }) => {
    app.replaceChildren(h(`
      <a class="link" href="#/meer">‹ Meer</a>
      <h1>Boodschappen</h1>
      ${list ? `<form class="add card" style="flex-direction:row" id="add"><input name="t" placeholder="Wat moet er nog in huis?" autocomplete="off" aria-label="Product toevoegen" maxlength="200"><button class="btn">Voeg toe</button></form>
      <div class="card" id="items">${items.map((x) => `<div class="row ${x.checked ? "done" : ""}" data-id="${x.id}"><button class="check ${x.checked ? "on" : ""}" aria-label="${esc(x.name)} ${x.checked ? "terugzetten" : "afvinken"}" aria-pressed="${x.checked}"></button><div class="grow title">${esc(x.name)}</div>${x.quantity ? `<div class="when">${esc(num(x.quantity, 0))} ${esc(x.unit || "")}</div>` : ""}</div>`).join("") || `<div class="empty-note">De lijst is leeg.</div>`}</div>`
      : `<div class="card"><div class="empty-note">Je hebt nog geen boodschappenlijst. Maak er een in de app op je telefoon.</div></div>`}
    `));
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

function viewLook() {
  const l = look();
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, n]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${l[k] === v}">${n}</button>`).join("")}</div>`;
  const accents = [["blue", "Blauw", "#3B6CF6"], ["green", "Groen", "#0F7F58"], ["purple", "Paars", "#7A4CF0"], ["coral", "Koraal", "#D2482F"], ["pink", "Roze", "#D63F8C"], ["graphite", "Grafiet", "#3F4656"]];
  const styles = [["soft", "Zacht", "Ronde kaarten die zweven"], ["clean", "Strak", "Vlak, dunne lijnen, rustig"], ["compact", "Compact", "Meer op je scherm"], ["playful", "Speels", "Extra rond met een vleugje kleur"]];
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  app.replaceChildren(h(`
    <a class="link" href="#/meer">‹ Meer</a>
    <h1>Uiterlijk</h1>
    <div class="label">Licht of donker</div>
    <div class="card">${seg("mode", [["auto", "Auto"], ["light", "Licht"], ["dark", "Donker"], ["black", "Zwart"]])}</div>
    <div class="label">Stijl</div>
    <div class="card"><div class="styles">${styles.map(([v, n, d]) => `<button class="style-opt" data-k="style" data-v="${v}" aria-pressed="${l.style === v}"><b>${n}</b><span>${d}</span></button>`).join("")}</div></div>
    <div class="label">Kleur</div>
    <div class="card"><div class="swatches">${accents.map(([v, n, c]) => `<button class="swatch" data-k="accent" data-v="${v}" aria-pressed="${l.accent === v}" aria-label="${n}" style="background:${c}">${l.accent === v ? "✓" : ""}</button>`).join("")}</div></div>
    <div class="label">Tekst</div>
    <div class="card">${seg("text", [["small", "Klein"], ["normal", "Normaal"], ["large", "Groot"]])}</div>
    ${standalone ? "" : `<div class="label">Op je iPhone</div><div class="card"><div>Open deze pagina in Safari, tik op de deelknop <b>⬆︎</b> en kies <b>Zet op beginscherm</b>. Dan opent LifeOS als een gewone app, zonder adresbalk.</div></div>`}
  `));
  app.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => { setLook(b.dataset.k, b.dataset.v); viewLook(); }));
}

// ---------- kleine onderdelen ----------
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
  const top = r.split("/")[0];
  tabs.hidden = false;
  tabs.replaceChildren(h(Object.entries(ROUTES).map(([k, v]) => `<a href="#/${k}" ${k === top ? 'aria-current="page"' : ""}><span class="i" aria-hidden="true">${v.icon}</span>${v.label}</a>`).join("")));
}

function render() {
  const r = route(); currentRoute = r;
  const [top, sub] = r.split("/");
  drawTabs(r);
  window.scrollTo(0, 0);
  if (top === "meer" && SUB[sub]) return SUB[sub]();
  (ROUTES[top] || ROUTES.vandaag).render();
}

async function start() {
  if (!DEMO) {
    const { data } = await sb.auth.getSession();
    if (!data.session) return viewLogin();
  }
  window.onhashchange = render;
  render();
}

if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register("sw.js").catch(() => {});
start();
