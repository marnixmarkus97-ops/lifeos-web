// Thema meteen zetten, zodat er geen witte flits is bij donker.
try {
  const l = JSON.parse(localStorage.getItem("look") || "{}"), d = document.documentElement;
  // Gloed gaat de eerste keer vanzelf aan, net als op je telefoon; daarna geldt wat je zelf kiest.
  if (!localStorage.getItem("glow_shown")) { l.mode = "glow"; localStorage.setItem("look", JSON.stringify(l)); localStorage.setItem("glow_shown", "1"); }
  d.dataset.mode = l.mode || "glow"; d.dataset.accent = l.accent || "blue"; d.dataset.style = l.style || "soft"; d.dataset.text = l.text || "normal";
} catch (e) {}
