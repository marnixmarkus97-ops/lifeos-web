// Spullen voor huis: plinten, kabelgoten, een stopcontact. Eén lijst die je met bijvoorbeeld mama deelt, los van de boodschappen.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Eerst wat nog moet, in de volgorde waarin het erop kwam; wat gekocht is onderaan. */
export const houseOrder = (items) => [...items].sort((a, b) => a.checked - b.checked || (a.created_at || "").localeCompare(b.created_at || ""));
/** Wie iets erop zette, als jij dat niet was. */
export const addedBy = (item, me, members) => (item.user_id && item.user_id !== me ? members.find((m) => m.member_user_id === item.user_id)?.member_name || "" : "");

/** save(work) voert het opslaan uit; redraw() tekent het scherm opnieuw met dezelfde gegevens. */
export function housePart({ sb, demo, toast, redraw, save }) {
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  let sharing = false, busy = false, trouble = "", form = { name: "", email: "" };

  async function read() {
    if (demo) return demo;
    const me = (await sb.auth.getSession()).data.session.user.id;
    const lists = ok(await sb.from("shopping_lists").select("id,user_id").eq("name", "Huis").eq("is_default", false).is("deleted_at", null).order("created_at").limit(5));
    const list = lists.find((l) => l.user_id === me) || lists[0];
    if (!list) return { me, id: null, mine: true, items: [], members: [] };
    const mine = list.user_id === me, recent = new Date(Date.now() - 7 * 864e5).toISOString();
    const [items, members] = await Promise.all([
      sb.from("shopping_items").select("id,name,checked,user_id,created_at").eq("list_id", list.id).is("deleted_at", null).or(`checked.eq.false,checked_at.gte.${recent}`).limit(300).then(ok),
      mine ? sb.from("shopping_list_members").select("member_user_id,member_name").eq("list_id", list.id).then(ok) : [],
    ]);
    return { me, id: list.id, mine, items, members };
  }

  async function ensureList(s) {
    if (s.id) return s.id;
    const made = await sb.from("shopping_lists").insert({ name: "Huis" }).select("id").single();
    // Je telefoon was net eerder: dan staat de lijst er al.
    s.id = made.error?.code === "23505" ? ok(await sb.from("shopping_lists").select("id").eq("user_id", s.me).eq("name", "Huis").eq("is_default", false).is("deleted_at", null).single()).id : ok(made).id;
    return s.id;
  }

  const html = (s, title = true) => `<section class="card" id="house">
    ${title ? `<h2>Spullen voor huis</h2>` : ""}
    <form class="add" data-house-add><input name="t" placeholder="Bijvoorbeeld plinten" autocomplete="off" aria-label="Iets voor huis toevoegen" maxlength="200"><button class="btn">Voeg toe</button></form>
    <div>${houseOrder(s.items).map((x) => { const by = addedBy(x, s.me, s.members); return `<div class="row ${x.checked ? "done" : ""}" data-house="${esc(x.id)}"><button class="check ${x.checked ? "on" : ""}" aria-label="${esc(x.name)} ${x.checked ? "terugzetten" : "afvinken"}" aria-pressed="${x.checked}"></button><div class="grow title">${esc(x.name)}</div>${by ? `<div class="when">${esc(by)}</div>` : ""}<button class="more" data-drop aria-label="${esc(x.name)} weghalen">×</button></div>`; }).join("") || `<div class="empty-note">Nog niets nodig.</div>`}</div>
    ${s.mine ? `${s.members.map((m) => `<div class="row"><div class="grow">${esc(m.member_name || "Iemand")} kan dit zien en aanvullen</div><button class="link" data-unshare="${esc(m.member_user_id)}">Stoppen</button></div>`).join("")}
      ${sharing ? `<form data-share style="display:grid;gap:12px;justify-items:start"><label class="field" style="width:100%"><span>Naam</span><input name="name" maxlength="40" autocomplete="off" placeholder="Mama" value="${esc(form.name)}" required></label><label class="field" style="width:100%"><span>Adres van het Google-account</span><input name="email" type="email" maxlength="200" autocomplete="off" value="${esc(form.email)}" required></label><button class="btn" ${busy ? "disabled" : ""}>${busy ? "Bezig" : "Deel deze lijst"}</button></form>${trouble ? `<p class="err">${esc(trouble)}</p>` : ""}`
        : `<div class="row"><button class="link" data-share-open>${s.members.length ? "Deel met nog iemand" : "Deel met mama of iemand anders"}</button>${s.members.length ? `<button class="link" data-link>Kopieer de link</button>` : ""}</div>`}` : ""}</section>`;

  async function copyLink() {
    try { await navigator.clipboard.writeText(location.origin + location.pathname + "#/meer/boodschappen"); toast("Link gekopieerd. Inloggen gaat met Google."); }
    catch { toast("Kopiëren lukte niet"); }
  }

  function wire(root, s) {
    const box = root.querySelector("#house"); if (!box) return;
    const keep = async (change, undo, work, sorry) => {
      change(); redraw();
      try { await save(async () => { if (!demo) await work(); }); } catch (e) { console.error(e); undo(); redraw(); toast(sorry); }
    };
    box.querySelector("[data-house-add]").onsubmit = async (ev) => {
      ev.preventDefault(); const name = ev.target.t.value.trim(); if (!name) return;
      const item = { id: crypto.randomUUID(), name, checked: false, user_id: s.me, created_at: new Date().toISOString() };
      const done = keep(() => { s.items.push(item); }, () => { s.items = s.items.filter((x) => x !== item); },
        async () => ok(await sb.from("shopping_items").insert({ id: item.id, list_id: await ensureList(s), name })), `${name} opslaan lukte niet`);
      root.querySelector("#house [name=t]")?.focus(); await done;
    };
    box.querySelectorAll("[data-house]").forEach((row) => {
      const item = s.items.find((x) => x.id === row.dataset.house), was = item.checked;
      row.querySelector(".check").onclick = () => keep(() => { item.checked = !was; }, () => { item.checked = was; },
        async () => ok(await sb.from("shopping_items").update({ checked: !was, checked_at: was ? null : new Date().toISOString() }).eq("id", item.id)), "Lukte niet");
      row.querySelector("[data-drop]").onclick = () => keep(() => { s.items = s.items.filter((x) => x !== item); }, () => { s.items.push(item); },
        async () => ok(await sb.from("shopping_items").update({ deleted_at: new Date().toISOString() }).eq("id", item.id)), "Weghalen lukte niet");
    });
    box.querySelector("[data-share-open]")?.addEventListener("click", () => { sharing = true; trouble = ""; redraw(); root.querySelector("[data-share] input")?.focus(); });
    box.querySelector("[data-link]")?.addEventListener("click", copyLink);
    box.querySelectorAll("[data-unshare]").forEach((b) => { b.onclick = () => {
      const old = s.members; keep(() => { s.members = old.filter((m) => m.member_user_id !== b.dataset.unshare); }, () => { s.members = old; },
        async () => ok(await sb.from("shopping_list_members").delete().match({ list_id: s.id, member_user_id: b.dataset.unshare })), "Stoppen lukte niet");
    }; });
    box.querySelector("[data-share]")?.addEventListener("submit", async (ev) => {
      ev.preventDefault(); if (busy) return;
      form = { name: ev.target.name.value.trim(), email: ev.target.email.value.trim() }; busy = true; trouble = ""; redraw();
      try {
        if (demo) s.members.push({ member_user_id: crypto.randomUUID(), member_name: form.name });
        else {
          const { error } = await sb.functions.invoke("house-invite", { body: form });
          if (error) throw Object.assign(error, { said: (await error.context?.json?.().catch(() => null))?.message });
          Object.assign(s, await read());
        }
        sharing = false; form = { name: "", email: "" }; busy = false; redraw(); await copyLink();
      } catch (e) { console.error(e); busy = false; trouble = e.said || "Delen lukte niet. Probeer het zo opnieuw."; redraw(); }
    });
  }
  return { read, html, wire };
}
