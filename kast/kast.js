// Kledingkast via een kijklink. Wat achter # staat is de sleutel; die gaat niet mee in het adres naar de server.
import { SUPABASE_URL } from "../config.js";
const app = document.getElementById("app"), token = location.hash.slice(1);
const KINDS = [["boven", "Trui of shirt", "top"], ["onder", "Broek", "bottom"], ["schoenen", "Schoenen", "shoes"], ["erbij", "Jas", "jacket"]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let data = null, room = null, waiting = null, shown = null; // waiting: gekozen foto; shown: toegevoegde foto die het mannetje nu aanheeft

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
/** Een link van Marktplaats, Zalando of een andere winkel; uit een gedeeld bericht halen we zelf het adres. */
async function fromLink(text) {
  const url = /https:\/\/\S+/.exec(String(text ?? ""))?.[0];
  if (!url) return alert("Ik zie geen link. Kopieer de link van het kledingstuk en plak hem in het vak.");
  app.innerHTML = "<p>Even wachten, de foto wordt opgehaald…</p>";
  try {
    const { image } = await call("link", { url });
    waiting = await shrink(await (await fetch(image)).blob());
  } catch { alert("Bij deze link kan ik geen foto ophalen. Maak een schermafbeelding van het kledingstuk en tik op 'Foto toevoegen'."); }
  draw(); scrollTo(0, 0);
}
async function choose(file) {
  if (!file?.type.startsWith("image/")) return;
  try { waiting = await shrink(file); draw(); scrollTo(0, 0); } catch { alert("Deze foto kan ik niet openen. Probeer een andere."); }
}

function ask() {
  app.innerHTML = `<h1>Wat staat er op de foto?</h1><div class="look"><img src="${waiting}" alt="Jouw foto"></div>
    <p>Tik op het goede woord.</p>
    ${KINDS.map(([k, n]) => `<button class="big" data-kind="${k}">${n}</button>`).join("")}
    <button class="big plain" data-kind="">Stoppen, niet bewaren</button>`;
  app.querySelectorAll("[data-kind]").forEach((b) => { b.onclick = async () => {
    const image = waiting, kind = b.dataset.kind; waiting = null;
    if (!kind) return draw();
    app.innerHTML = "<p>Even wachten, de foto wordt bewaard…</p>";
    try { shown = (await call("add", { image, kind })).id; data = await call("read"); } catch (e) { fail(e); }
    draw();
  }; });
}

function draw() {
  room?.destroy?.(); room = null;
  if (waiting) return ask();
  const now = data.finds.find((f) => f.id === shown);
  app.innerHTML = `<h1>Kledingkast</h1>
    <p><b>Kleren passen:</b> tik onder in het plaatje op een soort kleding, en dan op een kledingstuk. Het mannetje trekt het aan. Veeg over het mannetje om hem te draaien.</p>
    <div id="room"><p>De kamer wordt klaargezet…</p></div>
    ${now ? `<div class="card"><p><b>Je foto:</b> vind je dit leuk staan?</p>
      <div class="row"><button data-like="1" aria-pressed="${now.liked === true}">👍 Leuk</button><button data-like="0" aria-pressed="${now.liked === false}">👎 Niet leuk</button></div>
      <button class="big plain" data-drop>Deze foto weggooien</button></div>` : ""}
    <h2>Zelf iets gezien?</h2>
    <p>Zie je iets leuks op Marktplaats, Zalando of een andere website? Kopieer de link, plak hem hieronder en tik op <b>Laat zien</b>.</p>
    <form data-link><input type="text" inputmode="url" autocomplete="off" placeholder="Plak hier de link" aria-label="Plak hier de link"><button class="big">Laat zien</button></form>
    <p>Heb je al een foto of schermafbeelding? Tik dan hier.</p>
    <label class="add">📷 Foto toevoegen<input type="file" accept="image/*" hidden></label>
    ${data.finds.length ? `<p>Eerder toegevoegd. Tik op een foto om hem te passen.</p><div class="grid">${data.finds.map((f) => `<button class="pick" data-id="${esc(f.id)}" aria-pressed="${f.id === shown}" aria-label="Toegevoegde foto"><img src="${esc(f.url)}" alt="">${f.liked === true ? "👍" : f.liked === false ? "👎" : ""}</button>`).join("")}</div>` : ""}`;
  app.querySelector("[data-link]").onsubmit = (e) => { e.preventDefault(); fromLink(e.target.querySelector("input").value); };
  app.querySelector("input[type=file]").onchange = (e) => choose(e.target.files[0]);
  app.querySelectorAll("[data-id]").forEach((b) => { b.onclick = () => { shown = b.dataset.id; draw(); scrollTo(0, 0); }; });
  app.querySelectorAll("[data-like]").forEach((b) => { b.onclick = async () => {
    const liked = b.dataset.like === "1";
    try { await call("say", { id: now.id, liked, body: now.body }); now.liked = liked; app.querySelectorAll("[data-like]").forEach((x) => x.setAttribute("aria-pressed", x === b)); } catch (e) { fail(e); }
  }; });
  const drop = app.querySelector("[data-drop]");
  if (drop) drop.onclick = async () => {
    if (!confirm("Deze foto weggooien?")) return;
    try { await call("drop", { id: now.id }); shown = null; data = await call("read"); draw(); } catch (e) { fail(e); }
  };

  // Dezelfde 3D-kamer als in de app, alleen om te passen; er wordt niets bewaard.
  const spot = document.getElementById("room"), type = (k) => KINDS.find(([x]) => x === k)?.[2];
  const garments = [...data.garments.map((g) => ({ ...g, img: g.url })), ...data.finds.map((f) => ({ id: f.id, name: "Van internet", kind: type(f.kind), img: f.url }))];
  import("../figure/wardrobe.js").then(({ wardrobe }) => {
    if (!spot.isConnected) return;
    spot.replaceChildren(); room = wardrobe(spot, { garments, wear: now ? [now.id] : [], me: {} }, {});
  }).catch((e) => { console.error(e); spot.textContent = "Het mannetje kan op dit apparaat niet getoond worden."; });
}

addEventListener("paste", (e) => { const file = e.clipboardData?.files[0]; if (file) choose(file); }); // op de computer: plaatje kopiëren en plakken
addEventListener("hashchange", () => location.reload());
try { data = await call("read"); draw(); }
catch (e) { app.textContent = e.message === "ended" ? "Deze link werkt niet (meer). Vraag om een nieuwe." : "Laden lukte niet. Sluit deze pagina en tik nog eens op de link."; }
