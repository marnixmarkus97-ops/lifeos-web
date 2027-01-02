// Kijkt elk kledingstuk even na: is het goed te vinden op de foto en kan het netjes om het mannetje? Alles op je eigen toestel, zonder AI.
import { loadImage, cutOf, formOf } from "./clothes3d.js";

const WIDE = 160;
/** Meet de uitsnede: d zijn de pixels (rgba). Losse stukken, gaten, hoogte tegen breedte en hoe ver de mouwen uitsteken. */
export function look(d, W, H) {
  const N = W * H, on = new Uint8Array(N); let area = 0, l = W, r = -1, t = H, b = -1; for (let p = 0; p < N; p++) if (d[p * 4 + 3] > 140) { on[p] = 1; area++; const x = p % W, y = (p / W) | 0; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (!area) return { filled: 0 };
  // Losse stukken, van groot naar klein.
  const seen = new Uint8Array(N), flood = (start, want) => { const todo = [start]; seen[start] = 1; let n = 0, edge = false, sum = 0; while (todo.length) { const p = todo.pop(), x = p % W; n++; sum += x; if (!x || x === W - 1 || p < W || p >= N - W) edge = true; for (const [q, ok] of [[p - 1, x > 0], [p + 1, x < W - 1], [p - W, p >= W], [p + W, p < N - W]]) if (ok && !seen[q] && on[q] === want) { seen[q] = 1; todo.push(q); } } return { n, edge, x: sum / n }; };
  const parts = [], holes = []; for (let p = 0; p < N; p++) if (!seen[p]) { if (on[p]) parts.push(flood(p, 1).n); else { const h = flood(p, 0); if (!h.edge) holes.push(h); } } parts.sort((p, q) => q - p);
  const w = r - l + 1, h = b - t + 1, mid = (l + r) / 2, runs = []; for (const v of [.55, .62, .7, .78]) { const y = Math.round(t + h * v); let a = Math.round(mid), z = a; if (!on[y * W + a]) continue; while (a > 0 && on[y * W + a - 1]) a--; while (z < W - 1 && on[y * W + z + 1]) z++; runs.push(z - a + 1); } runs.sort((p, q) => p - q);
  let open = 0; for (const v of [.8, .85, .9]) if (!on[Math.round(t + h * v) * W + Math.round(mid)]) open++; // tussen de pijpen zit ruimte, onder een trui niet
  return { filled: area / N, legs: open > 0, ratio: h / w, loose: (parts[1] || 0) / parts[0], hole: holes.filter((q) => Math.abs(q.x - mid) < w * .17).reduce((s, q) => s + q.n, 0) / area, arms: runs.length ? w / runs[runs.length >> 1] : 1 };
}
/** Wat er mis is, het belangrijkste eerst. Leeg betekent: goed. */
export function judge(m, g, size = 1000) {
  const out = [], upper = ["top", "knit", "jacket"].includes(g.kind), f = upper ? formOf(g) : null, add = (key, text) => out.push({ key, text });
  if (!m.filled) return [{ key: "leeg", text: "Er staat geen kledingstuk op de foto." }];
  if (m.filled > .97) return [{ key: "achtergrond", text: "De achtergrond staat er nog op. Leg het stuk op een effen ondergrond en maak een nieuwe foto." }];
  if (g.kind === "bottom" && (m.ratio < .6 || m.ratio < 1.2 && m.arms > 1.35 && !m.legs) || g.kind === "shoes" && m.ratio > 2.6 || upper && m.ratio > 2) add("soort", `Dit lijkt geen ${{ bottom: "broek", shoes: "paar schoenen", jacket: "jas" }[g.kind] || "bovenstuk"}. Klopt de soort?`);
  if (upper && m.hole > .03) add("gat", "Er zit een gat in de uitsnede. Maak een nieuwe foto op een andere kleur ondergrond.");
  if (m.loose > .08 && g.kind !== "shoes" && g.kind !== "other") add("los", "Er ligt nog iets naast. Maak een foto met alleen dit stuk.");
  if (upper && f.sleeve !== "none" && m.arms < (f.sleeve === "long" ? 1.2 : 1.1)) add("mouwen", "De mouwen zijn niet goed te zien. Leg ze los van het stuk en maak een nieuwe foto.");
  if (size < 300) add("klein", "De foto is klein en wordt daardoor onscherp. Kies een grotere foto.");
  return out;
}
const done = new Map();
/** Kijkt één stuk na. Onthoudt het antwoord per foto. */
export function checkPiece(g) {
  const key = [g.img, g.kind, g.name, JSON.stringify(g.form || 0)].join("|");
  if (!done.has(key)) done.set(key, loadImage(g.img).then((img) => {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, c = document.createElement("canvas"); c.width = WIDE; c.height = Math.max(1, Math.round(WIDE * ih / iw)); const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    const m = look(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height), list = judge(m, g, Math.max(iw, ih)); if (g.kind === "other" && !cutOf(g, m.ratio)) list.wearable = false; list.seen = m; return list;
  }).catch((e) => { done.delete(key); throw e; }));
  return done.get(key);
}
