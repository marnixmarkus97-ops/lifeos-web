// Hoe fit je bent, en hoe dat aan het mannetje te zien is. Alleen wat je doet telt; niets over gewicht of eten.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
export const START = .3; // zo staat het mannetje als er nog niets bekend is

/**
 * sessions: [{ date: "2026-12-29", minutes, effort: 1..10 }]. Geeft 0 tot 1.
 * Kijkt acht weken terug en recent telt het zwaarst; één drukke dag maakt je niet fit, regelmaat wel. Een week rust merk je nauwelijks.
 */
export function fitness(sessions, today) {
  const now = Date.parse(today + "T12:00:00Z"), weeks = Array(8).fill(0);
  for (const s of sessions) { const w = Math.floor((now - Date.parse(s.date + "T12:00:00Z")) / 6048e5); if (w >= 0 && w < 8) weeks[w] += Math.min(150, s.minutes || 0) * ((s.effort || 5) / 5); }
  // 300 minuten stevig sporten in een week is vol; meer hoeft niet.
  let sum = 0, all = 0; weeks.forEach((m, i) => { const k = .84 ** i; sum += k * Math.min(1, m / 300); all += k; });
  return clamp(START + (sum / all) * (1 - START));
}
/** Zet de fitheid om in een lijf: bredere schouders en rug, sterkere armen en benen, strakkere buik. Kleding groeit mee. */
export function grow(pos, fit, build = 0) {
  const k = (clamp(fit) - .3) / .7, out = new Float32Array(pos.length); // 0 = gewoon, 1 = topfit
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], s = Math.sign(x), a = Math.abs(x), arm = clamp((a - .15) / .05) * clamp((y - .84) / .08), shoulder = bell(y, 1.42, .15) * clamp(a / .15), chest = bell(y, 1.34, .13) * (1 - arm), belly = bell(y, 1.08, .09) * (1 - arm), leg = clamp((.92 - y) / .15) * clamp((y - .12) / .15);
    // De as van arm en been: van daaruit wordt het dikker.
    const t = clamp((1.45 - y) / .56), ax = .185 + .259 * t, legX = .1; let nx = x, nz = z;
    nx += s * k * (.013 * shoulder + .013 * arm * clamp((a - .15) / .05) * bell(y, 1.42, .4)) + k * arm * .13 * (x - s * ax);
    nz += k * (.2 * chest + .13 * arm) * z; nx *= 1 - .07 * k * belly; nz *= 1 - .1 * k * belly;
    nx += k * leg * .13 * (x - s * legX); nz += k * leg * .13 * z;
    // Je bouw: slank of juist breder, over het hele lijf.
    const trunk = (1 - arm) * clamp((y - .1) / .2) * clamp((1.56 - y) / .1), soft = bell(y, 1.08, .16) * (1 - arm); nx += (x - (y < .86 ? s * legX : 0)) * build * (.11 * trunk + .05 * soft) + arm * build * .16 * (x - s * ax) + s * arm * build * .014; nz += z * build * (.14 * trunk + .1 * soft + .16 * arm);
    out[i] = nx; out[i + 1] = y; out[i + 2] = nz;
  }
  return out;
}
