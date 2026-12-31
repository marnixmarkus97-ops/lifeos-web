// Kledingkast via een kijklink. Wat achter # staat is de sleutel; die gaat niet mee in het adres naar de server.
import { SUPABASE_URL } from "../config.js";
const app = document.getElementById("app"), token = location.hash.slice(1);
const ROWS = [["boven", "Boven", ["knit", "top"]], ["onder", "Broek", ["bottom"]], ["schoenen", "Schoenen", ["shoes"]], ["erbij", "Jas of erbij", ["jacket", "other"]]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let data = null, row = "boven", waiting = null; // waiting: gekozen foto die nog een soort nodig heeft
const pick = {};

async function call(action, extra = {}) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/closet-link`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, action, ...extra }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || "failed");
  return out;
}
const fail = (e) => alert(e.message === "full" ? "Er staan al 60 foto's. Haal er eerst een weg." : "Dat lukte niet. Probeer het nog eens.");

/** Elke foto wordt op dit apparaat verkleind tot een jpg. */
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
async function choose(file) {
  if (!file?.type.startsWith("image/")) return;
  try { waiting = await shrink(file); draw(); scrollTo(0, 0); } catch { alert("Deze foto kan ik niet openen."); }
}

function draw() {
  if (waiting) {
    app.innerHTML = `<h1>Wat is dit?</h1><div class="look"><img src="${waiting}" alt="Gekozen foto"></div>
      <div class="row">${ROWS.map(([k, n]) => `<button data-kind="${k}">${n}</button>`).join("")}<button data-kind="">Annuleren</button></div>`;
    app.querySelectorAll("[data-kind]").forEach((b) => { b.onclick = async () => {
      const image = waiting, kind = b.dataset.kind; waiting = null;
      if (!kind) return draw();
      app.textContent = "Even bewaren…";
      try { const { id } = await call("add", { image, kind }); data = await call("read"); row = kind; pick[kind] = id; } catch (e) { fail(e); }
      draw();
    }; });
    return;
  }
  const all = [...data.finds.map((f) => ({ ...f, find: true, name: "Van internet" })), ...data.garments];
  const inRow = ([k, , kinds]) => all.filter((g) => (g.find ? g.kind === k : kinds.includes(g.kind)));
  const chosen = ROWS.map(([k]) => all.find((g) => g.id === pick[k])).filter(Boolean);
  const current = chosen.find((g) => g.find && g.kind === row);
  const list = inRow(ROWS.find(([k]) => k === row));
  app.innerHTML = `<h1>Kledingkast</h1>
    <label class="add">+ Foto toevoegen<input type="file" accept="image/*" hidden></label>
    <div class="look">${chosen.map((g) => `<img src="${esc(g.url)}" alt="${esc(g.name)}">`).join("") || "<p>Tik hieronder op kleding om te kijken hoe het samen staat.</p>"}</div>
    ${current ? `<div class="row"><button data-like="1" aria-pressed="${current.liked === true}">Leuk</button><button data-like="0" aria-pressed="${current.liked === false}">Niet zo</button><button data-drop>Foto weghalen</button></div>
      <input type="text" maxlength="200" placeholder="Zeg er iets bij" aria-label="Zeg er iets bij" value="${esc(current.body)}">` : ""}
    <div class="row">${ROWS.map(([k, n]) => `<button data-row="${k}" aria-pressed="${k === row}">${n}</button>`).join("")}</div>
    <div class="grid">${list.map((g) => `<button class="pick" data-id="${esc(g.id)}" aria-pressed="${pick[row] === g.id}" aria-label="${esc(g.name)}"><img src="${esc(g.url)}" alt="" loading="lazy"></button>`).join("") || "<p>Hier hangt nog niets.</p>"}</div>`;
  app.querySelector("input[type=file]").onchange = (e) => choose(e.target.files[0]);
  app.querySelectorAll("[data-row]").forEach((b) => { b.onclick = () => { row = b.dataset.row; draw(); }; });
  app.querySelectorAll("[data-id]").forEach((b) => { b.onclick = () => { pick[row] = pick[row] === b.dataset.id ? null : b.dataset.id; draw(); }; });
  if (!current) return;
  const note = app.querySelector("input[type=text]");
  const say = async (liked, body) => { try { await call("say", { id: current.id, liked, body }); Object.assign(data.finds.find((f) => f.id === current.id), { liked, body }); draw(); } catch (e) { fail(e); } };
  app.querySelectorAll("[data-like]").forEach((b) => { b.onclick = () => say(b.dataset.like === "1", note.value); });
  note.onchange = () => say(current.liked, note.value);
  app.querySelector("[data-drop]").onclick = async () => {
    if (!confirm("Deze foto weghalen?")) return;
    try { await call("drop", { id: current.id }); data = await call("read"); pick[row] = null; draw(); } catch (e) { fail(e); }
  };
}

addEventListener("paste", (e) => choose(e.clipboardData?.files[0])); // op de computer: plaatje kopiëren en plakken
addEventListener("hashchange", () => location.reload());
try { data = await call("read"); draw(); }
catch (e) { app.textContent = e.message === "ended" ? "Deze link werkt niet (meer). Vraag om een nieuwe." : "Laden lukte niet. Probeer het zo nog eens."; }
