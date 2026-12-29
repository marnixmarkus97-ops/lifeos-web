// Het menu van een taak (rechtermuisknop, ⋮, menutoets of lang indrukken) en het venster met alles wat erbij hoort.
import { EFFORTS, PRIORITIES, addDays, dayKey, mondayOf } from "./home.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const frag = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content; };
const today = () => dayKey(new Date());
export const effortLabel = (n) => EFFORTS.find(([v]) => v === n)?.[1] || "";

const dayChoices = (t) => [[t, "Vandaag"], [addDays(t, 1), "Morgen"], [addDays(mondayOf(t), 7), "Volgende week"]];
let closeMenu = null, closeTask = null;

/**
 * act: { open, done, prepare, set(patch) }. set krijgt { priority }, { effort_minutes } of { day } (null = geen datum).
 * at: plek van de muis, of niets: dan onder [anchor].
 */
export function openMenu(task, anchor, at, act) {
  closeMenu?.();
  const t = today(), day = task.due_at ? dayKey(task.due_at) : null, prio = task.priority || "normal";
  const radio = (key, value, label, on) => `<button type="button" role="menuitemradio" aria-checked="${on}" tabindex="-1" data-set="${key}" data-value="${esc(value ?? "")}">${esc(label)}</button>`;
  const other = day && !dayChoices(t).some(([d]) => d === day);
  const menu = frag(`<div class="menu" role="menu" aria-label="${esc(task.title)}">
    <button type="button" role="menuitem" tabindex="-1" data-act="open">Openen</button>
    <button type="button" role="menuitem" tabindex="-1" data-act="done">Afvinken</button>
    <button type="button" role="menuitem" tabindex="-1" data-act="prepare">${task.prepared ? "Bekijk je antwoord" : "Bereid een antwoord voor"}</button>
    <div role="group" aria-label="Belang"><span>Belang</span><div>${PRIORITIES.map(([v, n]) => radio("priority", v, n, v === prio)).join("")}</div></div>
    <div role="group" aria-label="Snelheid"><span>Snelheid</span><div>${EFFORTS.map(([v, n]) => radio("effort_minutes", v, n, v === task.effort_minutes)).join("")}</div></div>
    <div role="group" aria-label="Klaar op"><span>Klaar op</span><div>${dayChoices(t).map(([d, n]) => radio("day", d, n, d === day)).join("")}<button type="button" role="menuitemradio" aria-checked="${!!other}" tabindex="-1" data-act="date">${other ? esc(new Date(day + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short" })) : "Andere dag"}</button>${radio("day", "", "Geen", !day)}</div></div>
  </div>`).firstElementChild;
  document.body.append(menu);
  const box = anchor.getBoundingClientRect(), x = at?.x ?? box.right - menu.offsetWidth, y = at?.y ?? box.bottom + 4;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + "px";

  const items = [...menu.querySelectorAll("button")], back = document.activeElement !== document.body ? document.activeElement : anchor;
  const close = (focus = true) => {
    if (closeMenu !== close) return;
    closeMenu = null; menu.remove();
    removeEventListener("pointerdown", outside, true); removeEventListener("scroll", away, true); removeEventListener("resize", away); removeEventListener("hashchange", away);
    if (focus && back?.isConnected) back.focus({ preventScroll: true });
  };
  const outside = (e) => { if (!menu.contains(e.target)) close(false); };
  const away = (e) => { if (!menu.contains(e.target)) close(false); };
  closeMenu = close;
  addEventListener("pointerdown", outside, true); addEventListener("scroll", away, true); addEventListener("resize", away); addEventListener("hashchange", away);
  menu.addEventListener("contextmenu", (e) => e.preventDefault());
  menu.addEventListener("keydown", (e) => {
    const i = items.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); items[(to + items.length) % items.length].focus(); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const { act: name, set: key, value } = b.dataset;
    close();
    if (key) act.set({ [key]: key === "effort_minutes" ? (task.effort_minutes === +value ? null : +value) : value || null });
    else if (name === "date") act.open("date");
    else act[name]();
  });
  items[0].focus({ preventScroll: true });
}

/** Rechtermuisknop, menutoets, ⋮ en lang indrukken op een rij. show(rij, plek) opent het menu. */
export function wireMenu(root, show) {
  let timer = 0, start = null, held = false;
  const stop = () => { clearTimeout(timer); timer = 0; };
  root.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".row[data-id]"); if (!row) return;
    e.preventDefault(); stop();
    if (held) return; // het menu staat al open door lang indrukken
    show(row, e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
    const row = e.target.closest(".row[data-id]"); if (row) { e.preventDefault(); show(row, null); }
  });
  // iPhones geven bij lang indrukken geen seintje, dus zelf tellen.
  root.addEventListener("pointerdown", (e) => {
    held = false; stop();
    const row = e.target.closest(".row[data-id]"); if (!row || e.pointerType === "mouse") return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => { held = true; show(row, start); }, 500);
  });
  root.addEventListener("pointermove", (e) => { if (timer && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) stop(); });
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) => root.addEventListener(n, stop));
  root.addEventListener("click", (e) => {
    if (held) { held = false; e.preventDefault(); e.stopPropagation(); return; } // loslaten na lang indrukken is geen tik
    const more = e.target.closest("[data-more]"); if (more) show(more.closest(".row"), null);
  }, true);
}

/**
 * Alles van één taak. Sluiten bewaart wat je veranderde.
 * act: { save(patch) → Promise<bool>, prepare(opnieuw) → Promise<prepared>, toast(tekst) }
 */
export function openTask(task, act, { focus = null, prepare = false, draft = null } = {}) {
  closeTask?.();
  const v = { title: task.title, notes: task.notes || "", next_step: task.next_step || "", day: task.due_at ? dayKey(task.due_at) : "", priority: task.priority || "normal", effort_minutes: task.effort_minutes ?? null, ...draft };
  const seg = (key, list) => `<div class="seg" role="group" aria-label="${key === "priority" ? "Belang" : "Snelheid"}">${list.map(([x, n]) => `<button type="button" data-pick="${key}" data-value="${x}" aria-pressed="${v[key] === x}">${n}</button>`).join("")}</div>`;
  const box = frag(`<dialog class="task" aria-label="Taak"><form method="dialog">
    <div class="bar-top"><input name="title" class="big" maxlength="500" aria-label="Taak" value="${esc(v.title)}"><button class="icon-btn" aria-label="Sluiten">✕</button></div>
    <label>Eerste stap<input name="next_step" maxlength="300" placeholder="Waar begin je mee?" value="${esc(v.next_step)}"></label>
    <section class="answer" aria-live="polite"></section>
    <label>Wat je moet weten<textarea name="notes" rows="3" maxlength="4000">${esc(v.notes)}</textarea></label>
    <div class="field"><span>Belang</span>${seg("priority", PRIORITIES)}</div>
    <div class="field"><span>Snelheid</span>${seg("effort_minutes", EFFORTS)}</div>
    <label>Klaar op<input type="date" name="day" value="${esc(v.day)}"></label>
    <button class="btn">Klaar</button>
  </form></dialog>`).firstElementChild;
  document.body.append(box);
  const form = box.querySelector("form"), answer = box.querySelector(".answer"), field = (n) => form.elements[n];
  let ready = draft?.ready || task.prepared || null, touched = !!draft?.ready;

  const drawAnswer = (busy = false, error = "") => {
    answer.replaceChildren(frag(busy ? `<div class="skeleton" aria-label="Je antwoord wordt geschreven"></div>`
      : ready ? `<div class="head"><h2>${ready.kind === "plan" ? "Zo pak je het aan" : "Je antwoord"}</h2>${ready.to ? `<span class="sub">aan ${esc(ready.to)}</span>` : ""}</div>
        ${ready.missing?.length ? `<div class="sub">Vul nog in: ${esc(ready.missing.join(", "))}</div>` : ""}
        ${ready.kind === "mail" ? `<input data-a="subject" maxlength="200" aria-label="Onderwerp" value="${esc(ready.subject)}">` : ""}
        <textarea data-a="text" rows="9" maxlength="6000" aria-label="Tekst">${esc(ready.text)}</textarea>
        <div class="acts"><button type="button" class="btn ghost" data-do="copy">Kopieer</button>${ready.kind === "mail" ? `<button type="button" class="btn ghost" data-do="mail">Open in je mail</button>` : ""}<button type="button" class="link" data-do="again">Schrijf opnieuw</button></div>`
      : `${error ? `<p class="err">${esc(error)}</p>` : ""}<button type="button" class="btn ghost" data-do="first">Bereid een antwoord voor</button>`));
    if (ready && error) answer.prepend(frag(`<p class="err">${esc(error)}</p>`));
  };
  const write = async (again) => {
    drawAnswer(true);
    try { ready = await act.prepare(again, { title: field("title").value.trim() || task.title, notes: field("notes").value.trim() }); touched = false; if (ready.next_step && !field("next_step").value) field("next_step").value = ready.next_step; drawAnswer(); }
    catch (e) { drawAnswer(false, e.message); }
  };
  answer.addEventListener("input", (e) => { const k = e.target.dataset.a; if (k) { ready = { ...ready, [k]: e.target.value }; touched = true; } });
  answer.addEventListener("click", async (e) => {
    const what = e.target.closest("[data-do]")?.dataset.do; if (!what) return;
    if (what === "first" || what === "again") return write(what === "again");
    const copy = () => navigator.clipboard.writeText(ready.text);
    if (what === "copy") return copy().then(() => act.toast("Gekopieerd"), () => { answer.querySelector("textarea").select(); act.toast("Kopieer met Ctrl+C"); });
    // Dit opent alleen een concept. Versturen doe je zelf.
    const head = `mailto:${encodeURIComponent(ready.to || "").replace("%40", "@")}?subject=${encodeURIComponent(ready.subject || "")}`, full = `${head}&body=${encodeURIComponent(ready.text.replace(/\r?\n/g, "\r\n"))}`;
    if (full.length < 1900) location.href = full;
    else await copy().then(() => { act.toast("Tekst gekopieerd. Plak hem in je mail"); location.href = head; }, () => act.toast("Deze tekst is te lang. Kopieer hem zelf"));
  });
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]"); if (!b) return;
    const k = b.dataset.pick, x = k === "effort_minutes" ? +b.dataset.value : b.dataset.value;
    v[k] = k === "effort_minutes" && v[k] === x ? null : x;
    b.parentElement.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(v[k]) === o.dataset.value));
  });
  // Elke manier van sluiten bewaart, precies één keer.
  const finish = async () => {
    if (closeTask !== finish) return;
    closeTask = null; removeEventListener("hashchange", finish);
    const now = { ...v, title: field("title").value.trim() || task.title, notes: field("notes").value.trim(), next_step: field("next_step").value.trim(), day: field("day").validity.badInput ? v.day : field("day").value };
    box.close(); box.remove();
    const patch = {};
    if (now.title !== task.title) patch.title = now.title;
    ["notes", "next_step"].forEach((k) => { if (now[k] !== (task[k] || "")) patch[k] = now[k] || null; });
    if (now.priority !== (task.priority || "normal")) patch.priority = now.priority;
    if (now.effort_minutes !== (task.effort_minutes ?? null)) patch.effort_minutes = now.effort_minutes;
    if (now.day !== (task.due_at ? dayKey(task.due_at) : "")) patch.day = now.day || null;
    if (touched) patch.prepared = ready;
    // Mislukt het, dan komt je tekst terug.
    if (Object.keys(patch).length && !(await act.save(patch))) openTask(task, act, { draft: { ...now, ready: touched ? ready : null } });
  };
  closeTask = finish;
  form.addEventListener("submit", (e) => { e.preventDefault(); finish(); });
  box.addEventListener("click", (e) => { if (e.target === box) finish(); });
  box.addEventListener("cancel", (e) => { e.preventDefault(); finish(); });
  box.addEventListener("close", finish);
  addEventListener("hashchange", finish);
  drawAnswer();
  box.showModal();
  if (focus === "date") field("day").focus();
  if (prepare && !ready) write(false);
}
