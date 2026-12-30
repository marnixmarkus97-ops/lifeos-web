// Kleding in 3D. Van een uitgesneden foto worden drie dingen gemaakt:
// 1. een stuk dat om het lijf valt (een schil met de foto erop), 2. een opgevouwen stuk voor op de plank, 3. een los stuk om vast te pakken of op te hangen.
import * as T from "./three.js";
import { shape, melt, BASE, MUSCLE, SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE } from "./figure.js";
import { grow } from "./fit.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const curve = (y, pts) => { if (y <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y < pts[i][0]) return mix(pts[i - 1][1], pts[i][1], soft(pts[i - 1][0], pts[i][0], y)); return pts[pts.length - 1][1]; };
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

// ---------- wat voor stuk is het? ----------
export const SLOTS = { top: "top", knit: "knit", jacket: "jacket", bottom: "bottom", shoes: "shoes" };
/** Welke vorm bij een kledingstuk hoort. ratio is hoogte gedeeld door breedte van de foto. null: dit kan het figuur niet dragen. */
export function cutOf(g, ratio = 1.8) {
  const n = (g.name || "").toLowerCase();
  if (g.kind === "top") return /mouwloos|tanktop|hemdje|singlet/.test(n) ? "vest" : /overhemd|blouse/.test(n) && !/korte mou/.test(n) ? "shirt" : /lange mou|longsleeve|long sleeve/.test(n) ? "longtop" : "top";
  if (g.kind === "knit") return /bodywarmer|gilet|spencer/.test(n) ? "vest" : /hoodie|capuchon/.test(n) ? "hoodie" : /col(trui)?\b|coltrui/.test(n) ? "roll" : "knit";
  if (g.kind === "jacket") return /bodywarmer|gilet/.test(n) ? "gilet" : /parka|capuchon|hoodie|regenjas|winterjas/.test(n) ? "parka" : "jacket";
  if (g.kind === "bottom") return /\bkort|short|bermuda|zwembroek/.test(n) || ratio < 1.25 ? "shorts" : "trousers";
  if (g.kind === "shoes") return /laars|laarzen|boots?\b/.test(n) ? "boots" : "shoes";
  return /\bpet\b|\bcap\b/.test(n) ? "cap" : /muts|beanie/.test(n) ? "beanie" : /sjaal/.test(n) ? "scarf" : null;
}
/** Waar het zit: twee stukken op dezelfde plek kunnen niet samen. */
export const slotOf = (g) => (g.kind === "other" ? (["cap", "beanie"].includes(cutOf(g)) ? "head" : cutOf(g) === "scarf" ? "neck" : null) : SLOTS[g.kind]);

// ---------- schillen om het lijf ----------
const partsOf = (...b) => [...BASE, ...MUSCLE].filter((p) => b.includes(p.bone));
const TORSO = partsOf(0, 1, 2), ARMS = partsOf(4, 6).filter((p) => !(p.a && p.a[1] < WRIST[1] + .001)), LEGS = partsOf(0, 8, 10), FEET = partsOf(12), HEAD = partsOf(3);
const near = (parts, x, y, z, k = .035) => { let d = 1; for (const p of parts) d = melt(d, shape(p, x, y, z), k); return d; };
const oval = (x, z, rx, rz, cz = 0) => { z -= cz; const k = Math.hypot(x / rx, z / rz), q = Math.hypot(x / (rx * rx), z / (rz * rz)); return q < 1e-6 ? -rz : (k * (k - 1)) / q; };
const egg = (x, y, z, c, r) => shape({ c, r }, x, y, z), cap = (x, y, z, a, b, ra, rb) => shape({ a, b, ra, rb }, x, y, z);
let edge = false; // waar is wanneer dit punt op een open rand ligt (zoom, mouw, hals)
const trim = (d, plane) => { if (plane > d - .001) { edge = true; return Math.max(d, plane); } return d; };

const hips = (...p) => over(...p); let over = null;
function upper(o) {
  const off = o.off, arm = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1], ELBOW[2] - SHOULDER[2]], L = Math.hypot(...arm), W = Math.hypot(WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1]);
  return (x0, y, z) => {
    edge = false; const x = Math.abs(x0);
    // Plooien: klein, maar het verschil tussen verf en stof.
    const fold = o.fold * (Math.sin(y * 41 + x0 * 17 + Math.sin(z * 30) * 1.4) * soft(1.24, .98, y) + .7 * Math.sin((x0 * 26 - y * 30)) * soft(.13, .3, x));
    const tube = Math.max(oval(x, z, curve(y, [[.7, .178], [.95, .172], [1.1, .158], [1.3, .176], [1.42, .17], [1.5, .1]]) + off, curve(y, [[.7, .135], [.95, .13], [1.1, .115], [1.3, .13], [1.42, .1], [1.5, .06]]) + off, -.008), y - 1.5 - off * .5);
    let d = melt(tube, near(TORSO, x, y, z) - off - .006, .05);
    if (o.sleeve > 0) {
      const t = ((x - SHOULDER[0]) * arm[0] + (y - SHOULDER[1]) * arm[1]) / L, r = o.sleeve > 1 ? .005 : .012;
      let s = cap(x, y, z, SHOULDER, ELBOW, .062 + off + r * .5, .054 + off * .8 + r);
      if (o.sleeve > 1) s = melt(s, cap(x, y, z, ELBOW, WRIST, .052 + off * .8, .038 + off * .7), .03);
      s = melt(s, near(ARMS, x, y, z, .03) - off * .8 - .006, .03);
      s = trim(s, t - (o.sleeve > 1 ? L + W * .98 : L * .74)); const e = edge; d = melt(d, s, .028); if (e && d < s - .004) edge = false;
    } else d = trim(d, x - .19 - off * .3 + Math.max(0, 1.36 - y) * -1);
    d += fold; { const e = edge, h = hips(x0, y, z) - off * .5 - .012 + soft(.9, 1.02, y) * .045; edge = e; if (y < 1.03) d = melt(d, h, .03); } // valt over de broek, nooit erin
    if (o.rib) d += soft(o.hem + .085, o.hem + .035, y) * (x < .23 ? 1 : 0) * (.01 + .0015 * Math.sin(Math.atan2(z, x0) * 74));
    if (o.low) { d = melt(d, Math.max(cap(x, y, z, [0, 1.44, -.02], [0, 1.56, -.006], .084, .077), y - 1.55), .015); d = trim(d, y - o.low - Math.max(0, -z) * .15); d = trim(d, -Math.max(x - Math.max(0, (y - 1.43) * .36), .02 - z, 1.43 - y)); }
    else if (o.collar) d = melt(d, Math.max(cap(x, y, z, [0, 1.45, -.018], [0, 1.57, -.004], .08 + off * .3, .073 + off * .3), y - 1.565), .02);
    else d = trim(d, -egg(x, y, z, [0, 1.555, .012], [.088 + off * .5, .082, .1]));
    if (o.collar) d = trim(d, y - 1.56);
    if (o.hood) d = melt(d, egg(x, y, z, [0, 1.475, -.085], [.125, .07, .065]), .03);
    if (o.open) { const w = .028 + Math.max(0, y - 1.05) * .09; d = trim(d, -Math.max(x - w, .015 - z)); }
    return trim(d, o.hem - y);
  };
}
function lower(o) {
  return (x0, y, z) => {
    edge = false; const x = Math.abs(x0), off = o.off;
    let d = melt(cap(x, y, z, [HIP[0] + .004, HIP[1], -.004], [KNEE[0] + .003, KNEE[1], 0], .092 + off, .064 + off + (o.wide || 0)), cap(x, y, z, KNEE, [ANKLE[0], .03, -.008], .064 + off + (o.wide || 0), .054 + off), .02);
    d = melt(d, near(LEGS, x, y, z, .03) - off - .004, .02);
    d = melt(d, Math.max(oval(x, z, .158 + off, .118 + off, -.01), y - 1.03, .86 - y), .05);
    if (o.fold) d += o.fold * (Math.sin(y * 62 + z * 22 + x0 * 9) * (soft(.3, .1, y) + .35 * soft(.12, 0, Math.abs(y - .5))) + .5 * Math.sin(y * 34 - x * 40) * soft(.72, .86, y));
    return trim(trim(d, y - o.top), o.hem - y);
  };
}
over = lower({ off: .008, top: 1.01, hem: .55, fold: 0 });
function feet(o) {
  return (x0, y, z) => {
    edge = false; const x = Math.abs(x0);
    let d = near(FEET, x, y, z, .03) - .013; d = melt(d, cap(x, y, z, [.1, .06, -.02], [.1, o.top - .03, -.012], .049, o.boot ? .058 : .047), .025);
    d = melt(d, egg(x, y, z, [.108, .02, .055], [.05, .022, .142]), .012); // zool
    return trim(trim(d, .001 - y), y - o.top);
  };
}
/** Jouw lijf: rustiger dan het spiermannetje, en met meer tekening naarmate je fitter bent. */
const TRUNK = BASE.filter((p) => !(p.bone === 6 && p.a[1] < WRIST[1] + .001)), D3 = [.42, -.9075], OUT = [.9075, .42];
const THROAT = TRUNK.filter((p) => p.bone !== 3 || p.rb === .059);
const skinField = (head) => (x0, y, z) => {
  edge = false; const x = Math.abs(x0), k = clamp((figure - .3) / .7); let d = melt(near(head ? TRUNK : THROAT, x, y, z, .04), near(MUSCLE, x, y, z, mix(.05, .018, k)) + mix(.007, .001, k), mix(.04, .018, k));
  d = melt(d, Math.max(oval(x, z, .134, .09), Math.abs(y - 1.15) - .15), .05); return head ? d : Math.max(d, y - 1.635);
};
const FINGERS = [[.031, .082, .15, .0088], [.0105, .088, .163, .0092], [-.0105, .086, .154, .0088], [-.03, .08, .134, .0078]];
function hands(x0, y, z) {
  edge = false; const rx = Math.abs(x0) - WRIST[0], ry = y - WRIST[1], a = rx * D3[0] + ry * D3[1], o = rx * OUT[0] + ry * OUT[1];
  let d = shape({ c: [.05, 0, 0], r: [.053, .0175, .042] }, a, o, z); d = melt(d, cap(a, o, z, [-.03, 0, 0], [.02, 0, 0], .0245, .0225), .02);
  for (const [fz, s, e, r] of FINGERS) { const m = (s + e) / 2 + .004; d = melt(d, Math.min(cap(a, o, z, [s - .02, 0, fz * .85], [m, -.004, fz], r + .001, r), cap(a, o, z, [m, -.004, fz], [e, -.018, fz * .94], r, r * .82)), .007); }
  return melt(d, Math.min(cap(a, o, z, [.022, -.002, .026], [.062, -.012, .053], .0125, .0105), cap(a, o, z, [.062, -.012, .053], [.092, -.02, .055], .0105, .0085)), .01);
}
const hairLine = (x, y, z) => 1.705 + .72 * z + .35 * Math.abs(x) * (z < .02 ? -1 : .1) - y;
const ALL = [0, 1, 2, 3, 4, 6, 8, 10, 12];
const CUTS = {
  me: { f: skinField(true), y: [-.03, 1.84], x: .5, bones: ALL }, neck: { f: skinField(false), y: [-.03, 1.65], x: .5, bones: ALL }, hands: { f: hands, y: [.765, 1], x: .56, bones: [6], fine: .0055 },
  shirt: { f: upper({ off: .008, sleeve: 2, hem: .83, fold: .0045, low: 1.54 }), y: [.81, 1.57], x: .48, bones: [0, 1, 2, 3, 4, 6] },
  top: { f: upper({ off: .004, sleeve: 1, hem: .855, fold: .0035 }), y: [.84, 1.55], x: .42, bones: [0, 1, 2, 4, 6] },
  vest: { f: upper({ off: .004, sleeve: 0, hem: .855, fold: .0035 }), y: [.84, 1.55], x: .3, bones: [0, 1, 2, 4] },
  longtop: { f: upper({ off: .005, sleeve: 2, hem: .845, fold: .004 }), y: [.83, 1.55], x: .48, bones: [0, 1, 2, 4, 6] },
  knit: { f: upper({ rib: true, off: .014, sleeve: 2, hem: .885, fold: .0045 }), y: [.86, 1.56], x: .48, bones: [0, 1, 2, 4, 6] },
  roll: { f: upper({ rib: true, off: .013, sleeve: 2, hem: .885, fold: .0045, collar: true }), y: [.86, 1.59], x: .48, bones: [0, 1, 2, 3, 4, 6] },
  hoodie: { f: upper({ rib: true, off: .018, sleeve: 2, hem: .88, fold: .005, hood: true }), y: [.86, 1.58], x: .48, bones: [0, 1, 2, 4, 6] },
  jacket: { f: upper({ off: .028, sleeve: 2, hem: .84, fold: .005, open: true }), y: [.82, 1.57], x: .5, bones: [0, 1, 2, 4, 6] },
  parka: { f: upper({ off: .032, sleeve: 2, hem: .7, fold: .005, open: true, hood: true }), y: [.68, 1.6], x: .5, bones: [0, 1, 2, 4, 6] },
  gilet: { f: upper({ off: .03, sleeve: 0, hem: .84, fold: .004, open: true }), y: [.82, 1.57], x: .32, bones: [0, 1, 2, 4] },
  trousers: { f: lower({ off: .006, top: 1.025, hem: .052, fold: .005 }), y: [.03, 1.05], x: .24, bones: [0, 8, 10] },
  shorts: { f: lower({ off: .012, top: 1.025, hem: .53, fold: .004, wide: .012 }), y: [.51, 1.05], x: .25, bones: [0, 8, 10] },
  boxer: { f: lower({ off: .003, top: .985, hem: .735, fold: .0015 }), y: [.71, 1.01], x: .22, bones: [0, 8] },
  shoes: { f: feet({ top: .1 }), y: [-.015, .13], x: .2, bones: [12, 10] },
  boots: { f: feet({ top: .24, boot: true }), y: [-.015, .27], x: .2, bones: [12, 10] },
  hair: { f: (x, y, z) => { edge = false; return Math.max(egg(x, y, z, [0, 1.712, -.012], [.094, .104, .11]) + .0025 * Math.sin(x * 160 + z * 60), hairLine(x, y, z)); }, y: [1.6, 1.84], x: .13, bones: [3] },
  longhair: { f: (x, y, z) => { edge = false; return melt(Math.max(egg(x, y, z, [0, 1.712, -.012], [.097, .106, .113]), hairLine(x, y, z)), egg(x, y, z, [0, 1.6, -.075], [.098, .135, .048]), .04) + .0025 * Math.sin(x * 160); }, y: [1.44, 1.84], x: .14, bones: [3] },
  cap: { f: (x, y, z) => { edge = false; return melt(Math.max(egg(x, y, z, [0, 1.728, -.01], [.101, .1, .117]), 1.735 + .12 * z - y), egg(x, y, z, [0, 1.748, .125], [.078, .011, .075]), .012); }, y: [1.68, 1.86], x: .14, bones: [3], z: .23 },
  beanie: { f: (x, y, z) => { edge = false; return Math.max(egg(x, y, z, [0, 1.735, -.012], [.1, .118, .117]) + .002 * Math.sin(y * 180), 1.722 + .18 * z - y); }, y: [1.66, 1.88], x: .14, bones: [3] },
  scarf: { f: (x, y, z) => { edge = false; return melt(Math.max(Math.abs(Math.hypot(x, (z + .005) * .95) - .085) - .028, Math.abs(y - 1.505 - z * -.25) - .04), egg(x0(x, .045), y, z, [0, 1.34, .118], [.04, .15, .018]), .02) + .003 * Math.sin(y * 90 + x * 30); }, y: [1.16, 1.6], x: .17, bones: [2, 3] },
};
const x0 = (x, at) => x - at;

/** Legt een net van driehoeken om een vorm. Zelfde manier als het lichaam in figure.js, met normalen, botten en randen erbij. */
function meshOf(name) {
  const c = CUTS[name], fine = c.fine || (c.y[1] - c.y[0] < .3 ? .0085 : .0105), zr = c.z || .19, o = [-c.x, c.y[0], -.19], n = [Math.ceil((2 * c.x) / fine) + 1, Math.ceil((c.y[1] - c.y[0]) / fine) + 1, Math.ceil((.19 + zr) / fine) + 1];
  const N = n[0] * n[1] * n[2], at = (i, j, k) => i + n[0] * (j + n[1] * k), f = new Float32Array(N), B = 4, P = (i, a) => o[a] + i * fine;
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const far = c.f(P(i + 1.5, 0), P(j + 1.5, 1), P(k + 1.5, 2)), skip = Math.abs(far) > fine * 5.6;
    for (let q = k; q < Math.min(k + B, n[2]); q++) for (let b = j; b < Math.min(j + B, n[1]); b++) for (let a = i; a < Math.min(i + B, n[0]); a++) f[at(a, b, q)] = skip ? far : c.f(P(a, 0), P(b, 1), P(q, 2));
  }
  const id = new Int32Array(N).fill(-1), pos = [], tri = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let inside = 0; for (let q = 0; q < 8; q++) { v[q] = f[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (v[q] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let m = 0, qx = 0, qy = 0, qz = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); m++; qx += mix(a & 1, b & 1, t); qy += mix((a >> 1) & 1, (b >> 1) & 1, t); qz += mix(a >> 2, b >> 2, t); }
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + qx / m) * fine, o[1] + (j + qy / m) * fine, o[2] + (k + qz / m) * fine);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = f[at(i, j, k)] < 0, quad = (p, q, r, s) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; a ? tri.push(p, q, r, p, r, s) : tri.push(p, r, q, p, s, r); };
    if (a !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    if (a !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    if (a !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const V = pos.length / 3, nor = new Float32Array(V * 3), si = new Uint16Array(V * 4), sw = new Float32Array(V * 4), uv = new Float32Array(V * 2), back = new Float32Array(V), col = new Float32Array(V * 3), e = .005, parts = [...BASE, ...MUSCLE].filter((p) => c.bones.includes(p.bone));
  for (let i = 0; i < V; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; c.f(x, y, z); const open = edge;
    let nx = c.f(x + e, y, z) - c.f(x - e, y, z), ny = c.f(x, y + e, z) - c.f(x, y - e, z), nz = c.f(x, y, z + e) - c.f(x, y, z - e); const l = Math.hypot(nx, ny, nz) || 1; nor.set([nx / l, ny / l, nz / l], i * 3);
    const d = new Map(); for (const p of parts) { const b = p.bone > 3 && x < 0 ? p.bone + 1 : p.bone, q = shape(p, Math.abs(x), y, z); if (q < (d.get(b) ?? 9)) d.set(b, q); }
    const low = Math.min(...d.values()), top = [...d].map(([b, q]) => [b, Math.exp((low - q) / (c.bones.includes(2) ? .011 : .02))]).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((t, w) => t + w[1], 0);
    top.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w / sum; });
    uv[i * 2] = (x + c.x) / (2 * c.x); uv[i * 2 + 1] = (y - c.y[0]) / (c.y[1] - c.y[0]); back[i] = soft(.12, -.12, nz / l);
    // Aan de binnenkant van een zoom, mouw of hals is het donker.
    const inside = open && Math.abs(ny / l) > .86 ? .4 : 1; col.set([inside, inside, inside], i * 3);
  }
  return { pos: new Float32Array(pos), nor, si, sw, uv, back, col, tri: new Uint32Array(tri), count: V, cut: c };
}
const made = new Map();
let figure = .3, build = 0;
/** Hoe fit het figuur is, van 0 tot 1. Alles wat al gemaakt was, wordt opnieuw om het lijf gelegd. */
export function setFitness(f, b = 0) { if (f !== figure) { made.clear(); hiddenBy.clear(); } figure = f; build = b; }
const templateOf = (name) => { if (!made.has(name)) made.set(name, meshOf(name)); return made.get(name); };

const hiddenBy = new Map();
/** Welke punten van een net schuil gaan onder een kledingstuk; die hoeven niet getekend te worden en steken er dan ook nooit doorheen. */
function under(key, pos, count, over) {
  const k = key + ">" + over; if (hiddenBy.has(k)) return hiddenBy.get(k);
  const tucked = ["top", "longtop", "vest", "shirt"].includes(key) && ["knit", "roll", "hoodie"].includes(over); // een shirt onder een trui zit in de broek
  const f = CUTS[over].f, h = new Uint8Array(count), c = CUTS[over]; for (let i = 0; i < count; i++) { const y = pos[i * 3 + 1]; if (tucked && y < c.y[0] + .09) { h[i] = 1; continue; } h[i] = y > c.y[0] && y < c.y[1] && f(pos[i * 3], y, pos[i * 3 + 2]) < -.003 ? 1 : 0; }
  hiddenBy.set(k, h); return h;
}
/** De driehoeken die overblijven als deze stukken eroverheen zitten. */
export function visible(name, overs) {
  const m = templateOf(name); if (!overs.length) return m.tri;
  const hs = overs.map((o) => under(name, m.pos, m.count, o)), t = m.tri, out = [];
  for (let i = 0; i < t.length; i += 3) if (!hs.some((h) => h[t[i]] && h[t[i + 1]] && h[t[i + 2]])) out.push(t[i], t[i + 1], t[i + 2]);
  return new Uint32Array(out);
}
export function geometryOf(name) {
  const m = templateOf(name), g = new T.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new T.BufferAttribute(a, s));
  A("position", grow(m.pos, figure, build), 3); A("normal", m.nor, 3);
  A("skinIndex", m.si, 4); A("skinWeight", m.sw, 4); A("uv", m.uv, 2); A("aBack", m.back, 1); A("color", m.col, 3);
  g.setIndex(new T.BufferAttribute(m.tri, 1)); return g;
}

// ---------- van foto naar stof ----------
export const loadImage = (url) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("plaatje niet geladen")); i.src = url; });
/** Meet wat er op de foto staat: de grenzen, per rij het middelste stuk en de kleur die het meest voorkomt. */
export function measure(img) {
  const W = 150, H = Math.max(1, Math.round((W * (img.naturalHeight || img.height || 180)) / (img.naturalWidth || img.width || 150))), c = canvasOf(W, H), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, on = (i, j) => d[(j * W + i) * 4 + 3] > 140; let l = W, t = H, r = -1, b = -1; const rows = [], bins = new Map();
  for (let j = 0; j < H; j++) { let a = -1, z = -1; for (let i = 0; i < W; i++) if (on(i, j)) { if (a < 0) a = i; z = i; const q = (j * W + i) * 4, k = (d[q] >> 4 << 8) | (d[q + 1] >> 4 << 4) | (d[q + 2] >> 4), s = bins.get(k) || [0, 0, 0, 0]; s[0]++; s[1] += d[q]; s[2] += d[q + 1]; s[3] += d[q + 2]; bins.set(k, s); } rows.push([a, z]); if (a >= 0) { l = Math.min(l, a); r = Math.max(r, z); t = Math.min(t, j); b = j; } }
  if (r < 0) { l = 0; t = 0; r = W - 1; b = H - 1; }
  const mid = (l + r) / 2, run = (j) => { let i = Math.round(mid); if (!on(i, j)) { let k = 1; while (k < W / 3 && !on(i - k, j) && !on(i + k, j)) k++; i = on(i + k, j) ? i + k : i - k; } let a = i, z = i; while (a > 0 && on(a - 1, j)) a--; while (z < W - 1 && on(z + 1, j)) z++; return [a, z]; };
  const best = [...bins.values()].sort((p, q) => q[0] - p[0])[0] || [1, 128, 128, 128];
  return { l: l / W, t: t / H, r: (r + 1) / W, b: (b + 1) / H, rows: rows.map(([a, z]) => [a / W, (z + 1) / W]), run: (v) => run(clamp(Math.round(v * H), 0, H - 1)).map((q, i) => (q + i) / W), color: best.slice(1).map((q) => q / best[0]), ratio: (b - t + 1) / (r - l + 1), H };
}
/** Vult alles wat leeg is met de kleur van de stof ernaast, zodat er nooit een gat of rand te zien is. */
function fill(c) {
  const x = c.getContext("2d"), W = c.width, H = c.height; x.globalCompositeOperation = "destination-over"; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  for (const s of [128, 64, 32, 16, 8, 4, 2, 1]) {
    const t = canvasOf(s, s), y = t.getContext("2d", { willReadFrequently: true }); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, s, s); const p = y.getImageData(0, 0, s, s); let some = false;
    for (let i = 3; i < p.data.length; i += 4) { p.data[i] = p.data[i] > (s > 1 ? 90 : 0) ? 255 : 0; some ||= p.data[i] > 0; } if (!some) continue; y.putImageData(p, 0, 0); x.drawImage(t, 0, 0, W, H);
  }
  x.globalCompositeOperation = "source-over"; return c;
}
const texture = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const LOWER = ["trousers", "shorts", "boxer"];

/** Zet de foto op de plek waar de schil hem verwacht: schouders op schouders, zoom op zoom. */
function lay(img, m, name, flip = false) {
  const c = CUTS[name], S = 768, out = canvasOf(S, S), x = out.getContext("2d"), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, X = (v) => ((v + c.x) / (2 * c.x)) * S, Y = (v) => (1 - (v - c.y[0]) / (c.y[1] - c.y[0])) * S;
  if (flip) { x.translate(S, 0); x.scale(-1, 1); }
  if (LOWER.includes(name)) {
    // Een broek rij voor rij: de buitenkant van de foto valt op de buitenkant van het been.
    const top = 1.03, low = name === "shorts" ? .525 : .045, H = m.H, a = Math.floor(m.t * H), b = Math.ceil(m.b * H);
    for (let j = a; j < b; j++) { const v = (j + .5 - m.t * H) / ((m.b - m.t) * H), y = mix(top, low, v), [l, r] = m.rows[j] || [m.l, m.r]; if (l < 0) continue; const half = curve(y, [[0, .172], [.5, .182], [.8, .2], [.92, .182], [1.03, .172]]) + (name === "shorts" ? .02 : .008), h = ((top - low) / ((m.b - m.t) * H)) / (c.y[1] - c.y[0]) * S; x.drawImage(img, l * iw, (j / H) * ih, Math.max(1, (r - l) * iw), ih / H, X(-half), Y(y) - h / 2, X(half) - X(-half), h + 1); }
  } else {
    // Bovenkleding: de romp van de foto op de romp van het figuur; de mouwen lopen vanzelf mee.
    const top = 1.505, low = name === "parka" ? .7 : .85, run = [.62, .7, .78, .86].map((v) => m.run(mix(m.t, m.b, v))).map(([a, b]) => [b - a, (a + b) / 2]).sort((p, q) => p[0] - q[0])[1], high = (m.b - m.t) * ih;
    const torso = clamp(run[0] * iw, high * .42, high * .82), mid = run[1] * iw, sx = .375 / torso, sy = (top - low) / high, w = iw * sx, x1 = -mid * sx;
    x.drawImage(img, 0, m.t * ih, iw, high, X(x1), Y(top), X(x1 + w) - X(x1), Y(low) - Y(top));
    // Waar de foto niets liet zien, zoals een mouw achter het lijf: per rij de gewone kleur van de romp. Zo lopen strepen door.
    const copy = canvasOf(out.width, out.height); copy.getContext("2d").drawImage(out, 0, 0); const rest = plainBack(fill(copy));
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "destination-over"; x.drawImage(rest, 0, 0, out.width, out.height); x.globalCompositeOperation = "source-over"; return out;
  }
  x.setTransform(1, 0, 0, 1, 0, 0); return fill(out);
}
/** Geen foto van de achterkant? Dan per rij de gewone kleur: strepen blijven, een print op de borst niet. */
function plainBack(front) {
  const S = 64, t = canvasOf(S, S), y = t.getContext("2d", { willReadFrequently: true }); y.drawImage(front, 0, 0, S, S); const p = y.getImageData(0, 0, S, S), d = p.data;
  const med = (a) => a.sort((q, r) => q - r)[a.length >> 1];
  for (let j = 0; j < S; j++) { const at = []; for (let i = S * .3 | 0; i < S * .7; i++) at.push((j * S + i) * 4); const c = [0, 1, 2].map((k) => med(at.map((q) => d[q + k]))); for (let i = 0; i < S; i++) { const q = (j * S + i) * 4; for (let k = 0; k < 3; k++) d[q + k] = mix(c[k], d[q + k], .12); } }
  y.putImageData(p, 0, 0); const out = canvasOf(256, 256); out.getContext("2d").drawImage(t, 0, 0, 256, 256); return out;
}

// Van dichtbij zie je de draad: breisel, spijkerstof of gewoon katoen.
const weaves = new Map();
function weave(kind, c) {
  const K = { knit: [.011, 1.1], denim: [.0045, .55], cotton: [.0036, .3], wool: [.007, .7] }[kind];
  if (!weaves.has(kind)) { const S = 64, t = canvasOf(S, S), x = t.getContext("2d"), p = x.createImageData(S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S; let h; if (kind === "knit") { const m = u < .5 ? u * 2 : 2 - u * 2, q = (v * 2 + m * .8) % 1; h = Math.sin(q * Math.PI) * (.35 + .65 * Math.sin(m * Math.PI * .9 + .15)); } else if (kind === "denim") h = .5 + .5 * Math.sin((u + v) * 4 * Math.PI) * (.7 + .3 * Math.sin(u * 8 * Math.PI)); else h = .5 + .25 * Math.sin(u * 4 * Math.PI) + .25 * Math.sin(v * 4 * Math.PI + (kind === "wool" ? Math.sin(u * 6.28) * 2 : 0)); const q = (j * S + i) * 4; p.data[q] = p.data[q + 1] = p.data[q + 2] = h * 255; p.data[q + 3] = 255; } x.putImageData(p, 0, 0); weaves.set(kind, t); }
  const b = new T.CanvasTexture(weaves.get(kind)); b.wrapS = b.wrapT = T.RepeatWrapping; b.repeat.set((2 * c.x) / K[0], (c.y[1] - c.y[0]) / K[0]); b.anisotropy = 4; return { bumpMap: b, bumpScale: K[1] };
}
const stuff = (g, name) => (["knit", "roll", "hoodie", "beanie", "scarf"].includes(name) ? (name === "hoodie" ? "wool" : "knit") : /jeans|spijker|denim/i.test(g.name || "") ? "denim" : g.kind === "jacket" ? "wool" : "cotton");

export function cloth(opts) {
  const m = new T.MeshPhysicalMaterial({ roughness: .88, metalness: 0, sheen: .35, sheenRoughness: .6, sheenColor: new T.Color("#ffffff"), side: T.DoubleSide, vertexColors: true, ...opts });
  return m;
}
/** Voorkant en achterkant op één stuk stof. */
function twoSided(front, back) {
  const m = cloth({ map: texture(front) }), b = texture(back); m.userData.back = b;
  m.onBeforeCompile = (s) => {
    s.uniforms.backMap = { value: b };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aBack;varying float vBack;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvBack=aBack;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vBack;uniform sampler2D backMap;").replace("#include <map_fragment>", "diffuseColor*=mix(texture2D(map,vMapUv),texture2D(backMap,vMapUv),clamp(vBack,0.,1.));");
  };
  m.customProgramCacheKey = () => "twee"; return m;
}
/** Boxer met hartjes: voor als er geen broek aan is. */
export function boxerCloth() {
  const c = canvasOf(512, 256), x = c.getContext("2d"); x.fillStyle = "#f6f3ee"; x.fillRect(0, 0, 512, 256); x.fillStyle = "#d8202c";
  for (let j = 0; j < 7; j++) for (let i = 0; i < 13; i++) { const a = i * 42 + (j % 2) * 21, b = j * 40 + 14; x.beginPath(); x.moveTo(a, b + 9); x.bezierCurveTo(a - 14, b - 2, a - 7, b - 12, a, b - 4); x.bezierCurveTo(a + 7, b - 12, a + 14, b - 2, a, b + 9); x.fill(); }
  x.fillStyle = "#1c1c1f"; x.fillRect(0, 0, 512, 26); return cloth({ map: texture(c) });
}

/** De schil van een kledingstuk, klaar om aan het skelet te hangen. */
export function wornMesh(g, img, backImg) {
  const m = measure(img), name = cutOf(g, m.ratio); if (!name) return null;
  let mat;
  if (["shoes", "boots", "cap", "beanie", "scarf"].includes(name)) { mat = cloth({ color: new T.Color().setRGB(...m.color.map((v) => v / 255), T.SRGBColorSpace) }); if (name === "shoes" || name === "boots") { mat.roughness = .5; mat.sheen = 0; } }
  else { const front = lay(img, m, name); mat = twoSided(front, backImg ? lay(backImg, measure(backImg), name, true) : plainBack(front)); }
  if (name !== "shoes" && name !== "boots") Object.assign(mat, weave(stuff(g, name), CUTS[name]));
  const geo = geometryOf(name);
  if (name === "shoes" || name === "boots") { const p = geo.attributes.position, c = geo.attributes.color.array.slice(), lum = Math.max(.08, (m.color[0] + m.color[1] + m.color[2]) / 765); for (let i = 0; i < p.count; i++) if (p.getY(i) < .026) for (let k = 0; k < 3; k++) c[i * 3 + k] = lum > .75 ? .72 : Math.min(9, .85 / lum); geo.setAttribute("color", new T.BufferAttribute(c, 3)); }
  const mesh = new T.SkinnedMesh(geo, mat); mesh.userData.cut = name; return mesh;
}

// ---------- losse en opgevouwen stukken ----------
/** Blaast een vorm zachtjes op: dun aan de rand, dik in het midden. Voorkant en achterkant hebben hun eigen plaatje. */
function puff(front, back, w, h, thick) {
  const NX = 44, NY = Math.round((NX * h) / w), t = canvasOf(NX + 1, NY + 1), x = t.getContext("2d", { willReadFrequently: true }); x.drawImage(front, 0, 0, NX + 1, NY + 1); const a = x.getImageData(0, 0, NX + 1, NY + 1).data, W = NX + 1, H = NY + 1, d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = a[i * 4 + 3] > 120 ? 99 : 0;
  const D = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[j * W + i]) d[j * W + i] = Math.min(d[j * W + i], D(i - 1, j) + 1, D(i, j - 1) + 1, D(i - 1, j - 1) + 1.4, D(i + 1, j - 1) + 1.4);
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) if (d[j * W + i]) d[j * W + i] = Math.min(d[j * W + i], D(i + 1, j) + 1, D(i, j + 1) + 1, D(i + 1, j + 1) + 1.4, D(i - 1, j + 1) + 1.4);
  const R = 6, z = (i, j) => { const q = clamp((D(i, j) - .5) / R); return thick * Math.sqrt(1 - (1 - q) ** 2) * (1 + .03 * Math.sin(i * .31 + Math.sin(j * .22) * 2) + .02 * Math.sin(j * .5 + i * .12)); };
  const group = new T.Group(), side = (s, tex) => { const g = new T.PlaneGeometry(w, h, NX, NY), p = g.attributes.position; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) p.setZ(j * W + i, s * z(i, j) / 2); g.computeVertexNormals(); if (s < 0) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ map: tex, alphaTest: .5, roughness: .88, sheen: .3, sheenRoughness: .6, side: s > 0 ? T.FrontSide : T.BackSide, shadowSide: T.DoubleSide })); m.castShadow = true; m.receiveShadow = true; group.add(m); };
  side(1, texture(front)); side(-1, texture(back)); return group;
}
const REAL = { top: .66, knit: .66, jacket: .78, bottom: 1.02, shoes: .17, other: .22 };
const cropped = (img, m, S = 440) => { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, w = (m.r - m.l) * iw, h = (m.b - m.t) * ih, k = S / Math.max(w, h), c = canvasOf(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))); c.getContext("2d").drawImage(img, m.l * iw, m.t * ih, w, h, 0, 0, c.width, c.height); return c; };
/** Dezelfde omtrek, maar met de achterkant erop. */
function backOf(front, backImg) {
  const c = canvasOf(front.width, front.height), x = c.getContext("2d"), full = canvasOf(front.width, front.height), y = full.getContext("2d");
  if (backImg) { const b = cropped(backImg, measure(backImg)); y.translate(full.width, 0); y.scale(-1, 1); y.drawImage(b, 0, 0, full.width, full.height); y.setTransform(1, 0, 0, 1, 0, 0); fill(full); }
  else { const f = canvasOf(front.width, front.height); f.getContext("2d").drawImage(front, 0, 0); y.drawImage(plainBack(fill(f)), 0, 0, full.width, full.height); }
  x.drawImage(full, 0, 0); x.globalCompositeOperation = "destination-in"; x.drawImage(front, 0, 0); return c;
}
/** Het hele stuk los, op ware grootte: om vast te pakken en op te hangen. */
export function looseMesh(g, img, backImg) {
  const m = measure(img), f = cropped(img, m), h = g.kind === "bottom" && m.ratio < 1.25 ? .5 : REAL[g.kind] || .3, w = (h * f.width) / f.height, k = Math.min(1, .95 / w), o = puff(f, backOf(f, backImg), w * k, h * k, g.kind === "shoes" ? .09 : g.kind === "jacket" || g.kind === "knit" ? .075 : .05);
  o.userData.size = [w * k, h * k]; return o;
}
/** Opgevouwen: een net pakketje waarop je hals, print of zakken nog ziet. */
export function foldedMesh(g, img) {
  const m = measure(img), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, c = canvasOf(256, 288), x = c.getContext("2d"), h = (m.b - m.t) * ih; let sx, sw, sy = m.t * ih, sh;
  if (g.kind === "bottom") { const [a, b] = m.run(mix(m.t, m.b, .12)); sx = a * iw; sw = (b - a) * iw; sh = Math.min(h * .4, sw * 1.12); }
  else { const r = [.62, .72, .82].map((v) => m.run(mix(m.t, m.b, v))).sort((p, q) => p[1] - p[0] - q[1] + q[0])[1]; sw = clamp((r[1] - r[0]) * iw, h * .4, h * .78); sx = ((r[0] + r[1]) / 2) * iw - sw / 2; sh = Math.min(h, sw * 1.12); }
  x.drawImage(img, sx, sy, sw, sh, 0, 0, 256, 288); fill(c);
  const s = canvasOf(256, 288), y = s.getContext("2d"); y.beginPath(); y.roundRect(3, 3, 250, 282, 26); y.clip(); y.drawImage(c, 0, 0);
  // De vouw: een zachte schaduw langs de zijkanten en onderaan.
  const sh1 = y.createLinearGradient(0, 0, 256, 0); sh1.addColorStop(0, "rgba(0,0,0,.28)"); sh1.addColorStop(.09, "rgba(0,0,0,0)"); sh1.addColorStop(.91, "rgba(0,0,0,0)"); sh1.addColorStop(1, "rgba(0,0,0,.28)"); y.fillStyle = sh1; y.fillRect(0, 0, 256, 288);
  const o = puff(s, s, .232, .261, g.kind === "knit" || g.kind === "jacket" ? .075 : .055); o.userData.size = [.232, .261]; return o;
}

// ---------- jouw hoofd ----------
/**
 * Een hoofd van je eigen foto: van voren ben jij het precies, naar achteren loopt het over in je haarkleur.
 * img: alleen haar en gezicht, van kruin tot kin, zonder achtergrond. Geeft { geometry, material, skin }.
 */
export function headOf(img) {
  const S = 512, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, m = measure(img), c = canvasOf(S, S), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, m.l * iw, m.t * ih, (m.r - m.l) * iw, (m.b - m.t) * ih, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S).data, on = (i, j) => d[(j * S + i) * 4 + 3] > 130, mean = (x0, x1, y0, y1) => { const a = [[], [], []]; for (let j = y0 * S | 0; j < y1 * S; j += 3) for (let i = x0 * S | 0; i < x1 * S; i += 3) if (on(i, j)) for (let k = 0; k < 3; k++) a[k].push(d[(j * S + i) * 4 + k]); return a.map((v) => (v.length ? v.sort((p, q) => p - q)[v.length >> 1] : 128)); };
  const skin = mean(.3, .7, .55, .8), hair = mean(.3, .7, .01, .12), H = .232, W = clamp(H * ((m.r - m.l) * iw) / ((m.b - m.t) * ih), .14, .24), Y0 = 1.592, NY = 56, NX = 72, rows = [];
  for (let j = 0; j <= NY; j++) { const v = Math.min(S - 1, Math.round((j / NY) * (S - 1))); let a = -1, z = -1; for (let i = 0; i < S; i++) if (on(i, v)) { if (a < 0) a = i; z = i; } rows.push(a < 0 ? null : [a / S, (z + 1) / S]); }
  for (let j = 0; j <= NY; j++) rows[j] ||= rows[j - 1] || rows.find(Boolean) || [0, 1];
  const calm = rows.map((_, j) => [0, 1].map((k) => { let s = 0, n = 0; for (let q = -2; q <= 2; q++) if (rows[j + q]) { s += rows[j + q][k]; n++; } return s / n; }));
  fill(c); const b = canvasOf(64, 64), y = b.getContext("2d"), g = y.createLinearGradient(0, 0, 0, 64), css = (q) => `rgb(${q.map(Math.round)})`; g.addColorStop(0, css(hair)); g.addColorStop(.62, css(hair)); g.addColorStop(.74, css(skin)); g.addColorStop(1, css(skin)); y.fillStyle = g; y.fillRect(0, 0, 64, 64);
  const pos = [], uv = [], back = [], tri = [];
  for (let j = 0; j <= NY; j++) {
    const v = j / NY, [l, r] = calm[j], cx = ((l + r) / 2 - .5) * W, hw = ((r - l) / 2) * W, Y = Y0 + H * (1 - v), cap = Math.sqrt(clamp(1 - ((.42 - Math.min(v, .42)) / .425) ** 2)), low = Math.sqrt(clamp(1 - (Math.max(0, v - .74) / .262) ** 2));
    const front = .098 * cap * mix(1, .93, soft(.6, 1, v)) * (v > .9 ? mix(1, .55, soft(.93, 1, v)) : 1), rear = .102 * cap * mix(1, .52, soft(.5, .95, v)) * (.35 + .65 * low);
    for (let i = 0; i <= NX; i++) {
      const a = (i / NX) * 2 * Math.PI - Math.PI, s = Math.sin(a), q = Math.cos(a), sx = Math.sign(s) * Math.abs(s) ** .82; let X = cx + hw * sx, Z = q > 0 ? front * q ** .8 : -rear * (-q) ** .8;
      if (q > 0) { const p = X - cx; Z += .021 * Math.exp(-((p / .012) ** 2) - ((v - .655) / .07) ** 2) + .009 * Math.exp(-((p / .009) ** 2) - ((v - .57) / .09) ** 2) - .007 * (Math.exp(-(((p - .031) / .017) ** 2) - ((v - .515) / .035) ** 2) + Math.exp(-(((p + .031) / .017) ** 2) - ((v - .515) / .035) ** 2)) + .005 * Math.exp(-((p / .022) ** 2) - ((v - .79) / .03) ** 2) + .006 * Math.exp(-((p / .02) ** 2) - ((v - .93) / .05) ** 2); }
      pos.push(X, Y, Z - .004); uv.push(X / W + .5, 1 - v); back.push(soft(.46, .1, q));
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, q = a + NX + 1; tri.push(a, q, a + 1, q, q + 1, a + 1); }
  const geo = new T.BufferGeometry(), F = (n, a, s) => geo.setAttribute(n, new T.BufferAttribute(new Float32Array(a), s)); F("position", pos, 3); F("uv", uv, 2); F("aBack", back, 1); F("color", pos.map(() => 1), 3); geo.setIndex(tri); geo.computeVertexNormals();
  // De naad aan de achterkant dicht: de eerste en laatste kolom delen hun richting.
  const n = geo.attributes.normal; for (let j = 0; j <= NY; j++) { const p = j * (NX + 1), q = p + NX, v = [n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)], L = Math.hypot(...v) || 1; n.setXYZ(p, ...v.map((k) => k / L)); n.setXYZ(q, ...v.map((k) => k / L)); }
  const mat = twoSided(c, b); mat.roughness = .68; mat.sheen = .1; return { geometry: geo, material: mat, skin };
}
