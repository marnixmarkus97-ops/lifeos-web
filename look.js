// Thema meteen zetten, zodat er geen witte flits is bij donker.
try {
  const l = JSON.parse(localStorage.getItem("look") || "{}"), d = document.documentElement;
  d.dataset.mode = l.mode || "auto"; d.dataset.accent = l.accent || "blue"; d.dataset.style = l.style || "soft"; d.dataset.text = l.text || "normal";
} catch (e) {}
