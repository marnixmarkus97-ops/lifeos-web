// Je kledingkast op de laptop, en voor wie je laat meekijken. Alleen uitgesneden kleding; foto's waar je zelf op staat komen hier nooit.
import { mixer } from "./guest.js";
const KINDS = [["knit", "Truien"], ["top", "Shirts"], ["bottom", "Broeken"], ["jacket", "Jassen"], ["shoes", "Schoenen"], ["other", "Overig"]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Wie boven en onder groot staat, en wat ernaast ligt; hetzelfde als op de telefoon. */
export function layOut(pieces) {
  const first = (...k) => k.map((x) => pieces.find((p) => p.kind === x)).find(Boolean);
  const main = [first("knit", "top", "jacket"), first("bottom")].filter(Boolean);
  return { main, side: pieces.filter((p) => !main.includes(p)).slice(0, 3) };
}
/** Reacties per dag of combinatie, die van jezelf apart zodat je hem kunt wijzigen. */
export function sortReactions(list, me) {
  const m = new Map();
  for (const r of list) { const k = r.kind + ":" + r.target, v = m.get(k) || { mine: null, others: [] }; if (r.author_id === me) v.mine = r; else v.others.push(r); m.set(k, v); }
  return m;
}
export function whenText(day, today) {
  const n = Math.round((Date.parse(day + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 864e5);
  if (n === 0) return "Vandaag"; if (n === 1) return "Morgen"; if (n === -1) return "Gisteren";
  const t = new Date(day + "T12:00:00Z").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return t[0].toUpperCase() + t.slice(1);
}
const says = (r) => { const who = r.author_name || "Iemand"; const t = r.liked === true ? `${who} vindt dit leuk` : r.liked === false ? `${who} vindt dit niet zo` : who; return r.body ? `${t}: ${r.body}` : t; };

let room = null; // de 3D-kamer blijft bestaan zolang je op dit tabblad bent
let tab = null, kind = "", owner = null;
/** Je eigen kast bekijken zoals degene die je uitnodigde hem ziet. */
let peek = false;
/** Combinaties waarvan je de losse stukken wilt zien in plaats van de foto. */
const loose = new Set();
let watching = 0;
export const lookKey = (ids) => [...new Set(ids)].sort().join();
const signed = new Map(); // adressen van plaatjes gelden een uur; zo laden we ze niet bij elke klik opnieuw

async function pictures(sb, id, names) {
  const now = Date.now(), need = names.filter((n) => !(signed.get(id + "/" + n)?.until > now)).map((n) => id + "/" + n);
  for (let i = 0; i < need.length; i += 100) {
    const { data, error } = await sb.storage.from("closet").createSignedUrls(need.slice(i, i + 100), 3600);
    if (error) throw error;
    data.forEach((d) => { if (d.signedUrl) signed.set(d.path, { url: d.signedUrl, until: now + 50 * 60e3 }); });
  }
}

/** sb is leeg in de voorbeeldversie. demo levert dan de gegevens. */
export function closetPage({ sb, demo, app, h, header, today, toast, onGuest, onOut }) {
  async function read() {
    if (demo) return demo;
    const { data: list, error } = await sb.rpc("my_closets");
    if (error) throw error;
    const at = list.find((c) => c.owner_id === owner) || list[0];
    const me = (await sb.auth.getSession()).data.session.user.id;
    onGuest(list.length > 0 && !list.some((c) => c.mine));
    if (!at) return { list, me, at: null };
    owner = at.owner_id;
    const day = today();
    const [state, reactions, plans, photos] = await Promise.all([
      sb.from("closet_state").select("data").eq("user_id", owner).single(),
      sb.from("closet_reactions").select("author_id,author_name,kind,target,liked,body").eq("owner_id", owner).order("updated_at", { ascending: false }).limit(500),
      sb.from("closet_suggestions").select("author_id,author_name,day,items,body,answer").eq("owner_id", owner).gte("day", day).order("day"),
      sb.from("closet_photos").select("look,items,status,file").eq("owner_id", owner).limit(500),
    ]);
    if (state.error) throw state.error; if (reactions.error) throw reactions.error;
    await pictures(sb, owner, state.data.data.garments.filter((g) => g.img).flatMap((g) => [g.img, g.back].filter(Boolean)).concat((photos.data || []).filter((p) => p.status === "ready").map((p) => p.file)));
    return { list, me, at, data: state.data.data, reactions: reactions.data, photos: photos.data || [], maker: null, plans: (plans.data || []).filter((p) => at.mine || p.author_id === me) };
  }

  function draw(s) {
    const out = s.at?.mine || demo ? "" : `<button class="link" data-out>Uitloggen</button>`;
    const wire = () => app.querySelector("[data-out]")?.addEventListener("click", onOut); // alleen als er nog niets te zien is; anders zit uitloggen achter de drie puntjes
    owner = s.at?.owner_id ?? null;
    if (!s.at) {
      app.replaceChildren(h(`${header("Kleding", "#/meer")}<div class="card"><h2>Hier is nog niets te zien</h2><p>Open Kleding in de app op je telefoon. Daarna staat je kast hier vanzelf. Ben je uitgenodigd om mee te kijken? Log dan in met het Google-account waarop je de uitnodiging kreeg.</p></div>`));
      return;
    }
    const seenByGuest = !s.at.mine || peek;
    let at = tab ?? (seenByGuest ? "maak" : "aan"); if (at === "maak" && !seenByGuest) at = "aan";
    const { garments, outfits, days } = s.data, byId = new Map(garments.map((g) => [g.id, g])), votes = sortReactions(s.reactions, s.me);
    const pic = (g) => { const u = g.img && (demo ? g.img : signed.get(owner + "/" + g.img)?.url); return u ? `<img src="${esc(u)}" alt="${esc(g.name)}" loading="lazy">` : `<span class="closet-name">${esc(g.name)}</span>`; };
    const src = (p) => p?.status === "ready" ? (demo ? p.file : signed.get(owner + "/" + p.file)?.url) : null, photoOf = (ids) => (s.photos || []).find((p) => lookKey(p.items) === lookKey(ids));
    const look = (ids) => { const u = src(photoOf(ids)), k = lookKey(ids), flat = loose.has(k);
      const seg = u ? `<div class="seg closet-view"><button type="button" data-view="${esc(k)}" aria-pressed="${!flat}">Foto</button><button type="button" data-view="${esc(k)}" data-loose aria-pressed="${flat}">Los</button></div>` : "";
      return u && !flat ? `${seg}<div class="closet-shot"><img src="${esc(u)}" alt="Foto van deze combinatie" loading="lazy"></div>` : seg + parts(ids); };
    const parts = (ids) => { const { main, side } = layOut(ids.map((i) => byId.get(i)).filter(Boolean)); return `<div class="closet-look"><div>${main.map(pic).join("")}</div>${side.length ? `<div class="side">${side.map(pic).join("")}</div>` : ""}</div>`; };
    const react = (k, target) => {
      const v = votes.get(k + ":" + target) || { mine: null, others: [] }, m = v.mine;
      return `${v.others.map((r) => `<div class="closet-said">${esc(says(r))}</div>`).join("")}
        ${!seenByGuest ? "" : `<form class="closet-react"${s.at.mine ? " inert" : ""} data-kind="${k}" data-target="${esc(target)}">
          <button type="button" class="chip" data-vote="1" aria-pressed="${m?.liked === true}">Leuk</button><button type="button" class="chip" data-vote="0" aria-pressed="${m?.liked === false}">Niet zo</button>
          <input name="t" maxlength="200" autocomplete="off" placeholder="Zeg er iets bij" aria-label="Zeg er iets bij" value="${esc(m?.body)}"><button class="chip">${m?.body ? "Wijzig" : "Stuur"}</button></form>`}`;
    };
    const own = seenByGuest ? s.at.name || "jou" : null;
    /** Een foto laten maken, en kijken tot hij er is. */
    const shoot = async (ids, again = false) => {
      if (peek || demo) return toast("Dit is alleen een voorbeeld");
      const mine = ++watching, set = (p) => { s.photos = (s.photos || []).filter((x) => lookKey(x.items) !== lookKey(ids)).concat(p); };
      const old = photoOf(ids); set({ look: old?.look || "", items: ids, status: "wanted" }); shotChanged();
      try {
        const ask = async (l, a) => { const { data, error } = await sb.rpc("ask_photos", { p_owner: owner, p_looks: l, p_again: a }); if (error) throw error; s.maker = data; };
        await ask([ids], again);
        for (let i = 0; i < 60 && mine === watching && app.isConnected; i++) {
          const { data, error } = await sb.from("closet_photos").select("look,items,status,file").eq("owner_id", owner).limit(500); if (error) throw error;
          const p = data.find((x) => lookKey(x.items) === lookKey(ids)); if (p?.status === "ready") await pictures(sb, owner, [p.file]);
          if (mine !== watching || document.hidden && p?.status !== "ready") { if (mine !== watching) return; }
          s.photos = data; shotChanged(); if (p?.status !== "wanted") return; await new Promise((r) => setTimeout(r, 6000)); if (i % 5 === 4) await ask([], false);
        }
      } catch (e) { console.error(e); set(old ? [old] : []); shotChanged(); toast("De foto aanvragen lukte niet"); }
    };
    const roomPhotos = () => ({ photos: (s.photos || []).map((p) => ({ items: p.items, status: p.status, url: src(p) })), maker: s.maker ?? null });
    const shotChanged = () => { if (room) room.update(roomPhotos()); else if (at === "maak") shotBox(); };
    const mixing = at === "maak" && mixer({ s: peek ? { ...s, plans: [] } : s, pic, look, today: today(), name: (s.at.name || "Hij").split(" ")[0] });
    const views = {
      maak: () => mixing.html,
      kamer: () => `<div id="closet-room" class="closet-room"><div class="card empty">Je kamer wordt klaargezet</div></div>`,
      aan: () => days.length ? `<div class="closet-grid big">${[...days].sort((a, b) => b.day.localeCompare(a.day)).map((d) => `<div class="card">${look(d.items)}<div><b>${esc(whenText(d.day, today()))}</b><div class="sub">${esc(d.name)}${d.liked === true ? " · stond leuk" : d.liked === false ? " · stond niet zo" : ""}</div></div>${react("day", d.day)}</div>`).join("")}</div>` : `<div class="card"><div class="empty-note">Nog niets gedragen.</div></div>`,
      combi: () => outfits.length ? `<div class="closet-grid big">${outfits.map((o) => `<div class="card">${look(o.items)}<div><b>${esc(o.name)}</b><div class="sub">${o.times === 0 ? "Nog niet gedragen" : o.times === 1 ? "1 keer aan" : o.times + " keer aan"}</div></div>${react("outfit", o.id)}</div>`).join("")}</div>` : `<div class="card"><div class="empty-note">Nog geen combinaties.</div></div>`,
      kast: () => {
        const hang = garments.filter((g) => !g.gone), kinds = KINDS.filter(([k]) => hang.some((g) => g.kind === k)); if (!kinds.some(([k]) => k === kind)) kind = "";
        return `<div class="chips">${[["", "Alles"], ...kinds].map(([k, n]) => `<button class="chip" data-kind-pick="${k}" aria-pressed="${kind === k}">${n}</button>`).join("")}</div>
          <div class="closet-grid">${hang.filter((g) => !kind || g.kind === kind).map((g) => `<div class="card closet-piece"><div class="closet-pic">${pic(g)}</div><b>${esc(g.name)}</b><div class="sub">${g.dirty ? "In de was" : g.wears === 0 ? "Nog niet aan" : g.wears === 1 ? "1 keer aan" : g.wears + " keer aan"}</div></div>`).join("")}</div>`;
      },
    };
    const swap = !s.at.mine ? "" : peek
      ? `<div class="card closet-peek"><span>Zo ziet mama je kleding.</span><button class="chip" data-peek>Terug</button></div>`
      : `<button class="link" data-peek>Zo ziet mama het</button>`;
    app.replaceChildren(h(`${peek ? swap : ""}${header(own ? `Kleding van ${own.split(" ")[0]}` : "Kleding", own ? null : "#/meer")}
      ${s.list.length > 1 ? `<div class="chips">${s.list.map((c) => `<button class="chip" data-owner="${c.owner_id}" aria-pressed="${c.owner_id === s.at.owner_id}">${c.mine ? "Van mij" : esc(c.name)}</button>`).join("")}</div>` : ""}
      <div class="seg page-seg">${(seenByGuest ? [["maak", "Maken"], ["aan", "Gedragen"], ["combi", "Setjes"], ["kast", "Kast"], ["kamer", "3D"]] : [["kamer", "Kamer"], ["aan", "Aangehad"], ["combi", "Combinaties"], ["kast", "Kast"]]).map(([k, n]) => `<button data-t="${k}" aria-pressed="${at === k}">${n}</button>`).join("")}</div>
      ${views[at]()}${peek ? "" : swap}`));
    if (s.at.mine) document.getElementById("tabs").hidden = peek;
    app.querySelector("[data-peek]")?.addEventListener("click", () => { peek = !peek; draw(s); window.scrollTo(0, 0); });
    wire();
    if (at !== "kamer") { room?.destroy?.(); room = null; } else {
      const link = (n) => n && (demo ? n : signed.get(owner + "/" + n)?.url), t = days.find((d) => d.day === today());
      const list = garments.filter((g) => !g.gone && g.img && link(g.img)).map((g) => ({ ...g, img: link(g.img), back: link(g.back) })), spot = document.getElementById("closet-room");
      // Hier kun je passen en combineren; wat je echt aandoet kies je op je telefoon.
      import("./figure/wardrobe.js").then(({ wardrobe }) => { if (!spot.isConnected) return; room?.destroy?.(); spot.replaceChildren(); room = wardrobe(spot, { garments: list, wear: t?.items || [], me: {}, ...roomPhotos() }, { onPhoto: shoot, ...(s.at.mine && !peek ? { onPhotoNo: async (ids) => { const p = photoOf(ids); if (!p) return; const { error } = demo ? {} : await sb.rpc("reject_photo", { p_look: p.look }); if (error) return toast("Dat lukte niet"); p.status = "no"; shotChanged(); } } : {}) }); })
        .catch((e) => { console.error(e); spot.innerHTML = `<div class="card empty">De kamer kan op dit apparaat niet getoond worden.</div>`; });
    }
    /** Onder het maken: de foto van wat er nu gekozen is. */
    function shotBox() {
      const box = app.querySelector("[data-shot]"); if (!box) return; const ids = mixing.ids(), kinds = ids.map((i) => byId.get(i)?.kind);
      if (!kinds.includes("bottom") || !kinds.some((k) => ["top", "knit", "jacket"].includes(k))) return box.replaceChildren();
      const p = photoOf(ids), u = src(p);
      box.innerHTML = u ? `<div class="closet-shot"><img src="${esc(u)}" alt="Foto van deze combinatie"></div>` : p?.status === "wanted" ? `<div class="card empty">${s.maker === false ? "De foto komt zodra de computer aanstaat." : "De foto wordt gemaakt. Dat duurt ongeveer een minuut."}</div>` : p ? `<div class="card empty">Van deze combinatie lukte de foto niet.</div>` : `<button class="btn quiet" data-shoot>Bekijk als foto</button>`;
      box.querySelector("[data-shoot]")?.addEventListener("click", () => shoot(ids));
    }
    if (mixing) {
      const keep = async (work, plans, done, failed) => {
        const old = s.plans; s.plans = plans; draw(s);
        try { if (!demo) { const { error } = await work(sb.from("closet_suggestions")); if (error) throw error; } toast(done); } catch (e) { console.error(e); s.plans = old; draw(s); toast(failed); }
      };
      mixing.wire(app, {
        redraw: () => draw(s), changed: shotBox,
        send: (p) => { if (peek) return toast("Dit is alleen een voorbeeld"); keep((t) => t.upsert({ owner_id: owner, ...p }, { onConflict: "owner_id,author_id,day" }), (s.plans || []).filter((x) => x.day !== p.day).concat({ ...p, author_id: s.me, answer: null }), "Klaargelegd", "Klaarleggen lukte niet"); },
        drop: (day) => keep((t) => t.delete().match({ owner_id: owner, author_id: s.me, day }), s.plans.filter((x) => x.day !== day), "Weggehaald", "Weghalen lukte niet"),
      });
    }
    if (mixing) shotBox();
    app.querySelectorAll("[data-view]").forEach((b) => { b.onclick = () => { loose["loose" in b.dataset ? "add" : "delete"](b.dataset.view); draw(s); }; });
    app.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { tab = b.dataset.t; draw(s); }; });
    app.querySelectorAll("[data-kind-pick]").forEach((b) => { b.onclick = () => { kind = b.dataset.kindPick; draw(s); }; });
    app.querySelectorAll("[data-owner]").forEach((b) => { b.onclick = async () => { owner = b.dataset.owner; try { draw(await read()); } catch (e) { console.error(e); toast("Laden lukte niet"); } }; });
    app.querySelectorAll(".closet-react").forEach((f) => {
      const { kind: k, target } = f.dataset, mine = () => sortReactions(s.reactions, s.me).get(k + ":" + target)?.mine;
      const save = async (liked, body) => {
        const old = s.reactions, row = { owner_id: owner, kind: k, target, liked, body };
        const empty = liked === null && !body;
        s.reactions = old.filter((r) => r !== mine()).concat(empty ? [] : [{ ...row, author_id: s.me, author_name: "" }]); draw(s);
        try {
          if (demo) return;
          const t = sb.from("closet_reactions");
          const { error } = empty ? await t.delete().match({ owner_id: owner, author_id: s.me, kind: k, target }) : await t.upsert(row, { onConflict: "owner_id,author_id,kind,target" });
          if (error) throw error;
        } catch (e) { console.error(e); s.reactions = old; draw(s); toast("Bewaren lukte niet"); }
      };
      // Tik nog een keer op dezelfde keuze en hij gaat weer weg.
      f.querySelectorAll("[data-vote]").forEach((b) => { b.onclick = () => { const v = b.dataset.vote === "1"; save(mine()?.liked === v ? null : v, f.t.value.trim()); }; });
      f.onsubmit = (e) => { e.preventDefault(); save(mine()?.liked ?? null, f.t.value.trim()); };
    });
  }
  return { read, draw };
}
