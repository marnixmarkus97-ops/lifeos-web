// De coach: hetzelfde gesprek als op je telefoon. De server kent je gegevens en bewaart vraag en antwoord; hier staat er niets van op het apparaat.
const IDEAS = ["Wat moet ik vandaag nog doen?", "Hoe sta ik er deze week voor?", "Kan ik deze maand iets opzij zetten?", "Hoe sliep ik deze week?"];
const DEMO_TALK = [{ role: "user", content: "Kan ik deze maand iets opzij zetten?" }, { role: "assistant", content: "Ja. Je houdt ongeveer € 240 over. Met € 86 per maand haal je je spaardoel van € 1.000 op tijd." }];
/** Mail en berichten lees je eerst helemaal; dat blijft op de telefoon. De rest keur je hier met één tik goed. */
export const onPhone = (p) => p.action === "send_email" || p.action === "send_message";
export const words = (e) => ({ no_consent: "Geef eerst toestemming voor de coach in de app op je telefoon.", ai_limit: "De AI is even op. Probeer het later nog eens.", rate_limited: "Even te veel vragen tegelijk. Probeer het zo opnieuw." })[e] || "Dat lukte even niet. Je vraag staat er nog.";

export async function coachPage({ sb, demo, app, h, esc, header, here }) {
  let talk = demo ? [...DEMO_TALK] : [], asks = [], busy = false, problem = "", draft = "";
  const call = async (body) => {
    const { data, error } = await sb.functions.invoke("assistant", { body });
    if (!error) return data;
    let code = ""; try { code = (await error.context.json()).error; } catch {}
    throw new Error(code);
  };
  const more = async () => {
    const { data } = await sb.from("action_requests").select("id,action,title,explanation,proposed").eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
    asks = data || [];
  };
  const draw = () => {
    if (!here()) return;
    app.replaceChildren(h(`${header("Coach")}<div class="coach">
      <div class="talk" aria-live="polite">
        ${talk.length ? "" : `<h2>Waar kan ik mee helpen?</h2><div class="ideas">${IDEAS.map((x) => `<button class="chip" data-idea="${esc(x)}">${esc(x)}</button>`).join("")}</div>`}
        ${talk.map((t) => `<div class="say ${t.role === "user" ? "me" : ""}">${esc(t.content)}</div>`).join("")}
        ${busy ? `<div class="say wait">Even nadenken…</div>` : ""}
        ${asks.map((p) => `<div class="card ask"><h2>${esc(p.title)}</h2>${p.proposed?.display_due ? `<div class="sub">${esc(p.proposed.display_due)}</div>` : ""}${p.explanation ? `<div>${esc(p.explanation)}</div>` : ""}
          ${onPhone(p) ? `<div class="sub">Lees en verstuur dit op je telefoon.</div>` : `<div class="two"><button class="btn" data-yes="${esc(p.id)}">Goedkeuren</button><button class="btn quiet" data-no="${esc(p.id)}">Afwijzen</button></div>`}</div>`).join("")}
        ${problem ? `<p class="err">${esc(problem)}</p>` : ""}
      </div>
      <form class="ask-bar"><textarea rows="1" maxlength="4000" aria-label="Je vraag" placeholder="Vraag iets…">${esc(draft)}</textarea><button class="btn" ${busy ? "disabled" : ""}>Verstuur</button></form>
    </div>`));
    const box = app.querySelector("textarea"), form = app.querySelector("form");
    box.addEventListener("input", () => { draft = box.value; });
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener("submit", (e) => { e.preventDefault(); send(box.value); });
    app.querySelectorAll("[data-idea]").forEach((b) => b.addEventListener("click", () => send(b.dataset.idea)));
    app.querySelectorAll("[data-yes],[data-no]").forEach((b) => b.addEventListener("click", () => decide(b.dataset.yes || b.dataset.no, !!b.dataset.yes)));
    const list = app.querySelector(".talk"); list.scrollTop = list.scrollHeight;
    if (matchMedia("(min-width: 900px)").matches) box.focus();
  };
  async function send(text) {
    const said = text.trim(); if (!said || busy) return;
    talk.push({ role: "user", content: said }); draft = ""; busy = true; problem = ""; draw();
    try {
      const res = demo ? { reply: "Dit is een voorbeeld. Log in om echt te overleggen." } : await call({ action: "chat", message: said, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      talk.push({ role: "assistant", content: res.reply || "Geen antwoord." });
      if (res.proposals?.length) await more();
    } catch (e) { console.error(e); talk.pop(); draft = said; problem = words(e.message); }
    busy = false; draw();
  }
  async function decide(id, approve) {
    if (busy) return; busy = true; problem = "";
    try { await call({ action: "decide", id, approve }); await more(); } catch (e) { console.error(e); problem = "Dat lukte niet. Probeer het nog eens."; }
    busy = false; draw();
  }
  draw();
  if (demo) return;
  try {
    const { data, error } = await sb.from("assistant_messages").select("role,content").order("created_at", { ascending: false }).limit(40);
    if (error) throw error;
    if (!busy) talk = data.reverse();
    await more();
  } catch (e) { console.error(e); problem = "Je eerdere gesprek laden lukte niet."; }
  draw();
}
