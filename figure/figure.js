// Het 3D-mannetje. Alles is zelf berekend: geen model, geen plaatjes, geen licentie van een ander nodig.
// 1. Het lichaam is een som van bollen en spieren (SDF) waar één keer een net van driehoeken omheen wordt gelegd.
// 2. Een oefening beschrijft alleen romp, handen, voeten en stang; ellebogen en knieën volgen uit de botlengtes, dus voeten glijden niet en armen rekken niet uit.
// Dezelfde code draait op de computer en, in een webvenster, op de telefoon.

import { grow, START } from "./fit.js";

// ---------- rekenen ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a)), norm = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, rad = (d) => (d * Math.PI) / 180;
// Een draaiing is drie kolommen [x, y, z].
const turn = (m, v) => add(add(mul(m[0], v[0]), mul(m[1], v[1])), mul(m[2], v[2]));
const times = (a, b) => b.map((c) => turn(a, c)), flip = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
const rotZ = (a) => [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]], rotX = (a) => [[1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]], rotY = (a) => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
const frame = (dir, pole) => { const y = norm(dir), z = norm(sub(pole, mul(y, dot(pole, y)))); return [cross(y, z), y, z]; };

// ---------- skelet in rust (meters, kijkt naar +z, links is +x) ----------
const PELVIS = [0, .97, 0], SHOULDER = [.185, 1.45, -.005], HIP = [.095, .92, 0], KNEE = [.1, .5, .005], ANKLE = [.1, .085, -.01];
const ARM = [.42, -.9075, 0], UPPER = .29, FORE = .325; // onderarm tot midden van de hand
const ELBOW = add(SHOULDER, mul(ARM, UPPER)), HAND = add(ELBOW, mul(ARM, FORE)), WRIST = add(ELBOW, mul(ARM, .255));
const THIGH = len(sub(KNEE, HIP)), SHIN = len(sub(ANKLE, KNEE));
const EXTRA = ["inner", "hip", "neck"];
export const GROUPS = ["quads", "hamstrings", "glutes", "calves", "chest", "back", "shoulders", "arms", "core"];

// ---------- lichaam ----------
const along = (a, b, t, off = [0, 0, 0]) => add(mix3(a, b, t), off);
const cap = (bone, a, b, ra, rb = ra) => ({ bone, a, b, ra, rb });
const egg = (bone, c, r, g = -1) => ({ bone, c, r, g });
/** Een spier van a naar b, dik r. */
const belly = (bone, g, a, b, r, flat = 1) => { const f = frame(sub(b, a), [0, 0, 1]); return { bone, g, c: mix3(a, b, .5), r: [r, len(sub(b, a)) / 2, r * flat], f }; };
// Botten: 0 bekken, 1 buik, 2 borst, 3 hoofd, 4 bovenarm, 6 onderarm, 8 dij, 10 scheen, 12 voet; +1 is de andere kant.
const BASE = [
  egg(0, [0, .955, -.005], [.148, .115, .1]), egg(1, [0, 1.1, 0], [.122, .17, .084]), egg(2, [0, 1.32, -.005], [.15, .19, .1]),
  cap(2, [0, 1.455, -.015], [.14, 1.455, -.01], .05), cap(3, [0, 1.47, -.018], [0, 1.6, .002], .063, .059),
  egg(3, [0, 1.7, -.004], [.083, .094, .098]), egg(3, [0, 1.638, .03], [.064, .06, .062]), cap(3, [.02, 1.603, .058], [0, 1.603, .064], .026), egg(3, [0, 1.662, .095], [.011, .02, .014]), egg(3, [.079, 1.672, -.002], [.011, .027, .018]),
  cap(4, SHOULDER, ELBOW, .043, .034), cap(6, ELBOW, WRIST, .036, .024), cap(6, along(WRIST, HAND, .35), along(WRIST, HAND, 1.35), .03, .029), cap(6, along(WRIST, HAND, .5, [-.01, 0, .02]), along(WRIST, HAND, 1.2, [-.012, 0, .038]), .013),
  cap(8, HIP, KNEE, .072, .049), cap(10, KNEE, ANKLE, .045, .03), egg(10, add(KNEE, [0, .003, .03]), [.032, .04, .024]),
  cap(12, [.1, .045, -.045], [.108, .034, .1], .037, .034), cap(12, [.107, .028, .1], [.111, .026, .148], .03, .024),
];
const G = Object.fromEntries(GROUPS.map((g, i) => [g, i])), armAt = (t, off) => along(SHOULDER, ELBOW, t, off), foreAt = (t, off) => along(ELBOW, WRIST, t, off);
const MUSCLE = [
  egg(2, [.08, 1.378, .044], [.09, .072, .047], G.chest),
  egg(4, [.212, 1.43, .012], [.051, .076, .053], G.shoulders), egg(4, [.204, 1.433, -.03], [.05, .066, .042], G.shoulders),
  belly(4, G.arms, armAt(.25, [0, 0, .02]), armAt(.95, [0, 0, .016]), .035), belly(4, G.arms, armAt(.2, [.008, 0, -.024]), armAt(.92, [.004, 0, -.018]), .036),
  belly(6, G.arms, foreAt(.0, [.01, 0, .01]), foreAt(.72, [0, 0, .006]), .034), belly(6, G.arms, foreAt(.02, [-.01, 0, -.01]), foreAt(.65, [0, 0, -.004]), .031),
  egg(2, [.112, 1.27, -.045], [.058, .13, .052], G.back), egg(2, [.062, 1.385, -.078], [.062, .085, .034], G.back), belly(2, G.back, [.012, 1.56, -.035], [.15, 1.462, -.035], .032), belly(1, G.back, [.034, .995, -.074], [.034, 1.3, -.084], .029),
  egg(1, [.036, 1.245, .076], [.033, .03, .022], G.core), egg(1, [.036, 1.183, .076], [.033, .03, .022], G.core), egg(1, [.035, 1.12, .073], [.032, .03, .022], G.core), egg(1, [.032, 1.045, .068], [.032, .046, .024], G.core), egg(1, [.104, 1.115, .022], [.032, .095, .058], G.core),
  egg(0, [.074, .925, -.068], [.076, .082, .056], G.glutes), egg(0, [.118, .965, -.03], [.045, .055, .05], G.glutes),
  belly(8, G.quads, [.098, .875, .038], [.1, .55, .036], .044), belly(8, G.quads, [.14, .85, .008], [.13, .54, .02], .041), belly(8, G.quads, [.066, .72, .026], [.074, .53, .026], .035),
  belly(8, G.hamstrings, [.122, .87, -.036], [.13, .53, -.026], .041), belly(8, G.hamstrings, [.074, .87, -.04], [.077, .53, -.026], .041),
  belly(10, G.calves, [.126, .505, -.022], [.114, .27, -.024], .036), belly(10, G.calves, [.078, .505, -.024], [.088, .25, -.026], .038),
];
/** Afstand tot één vorm; x is al gespiegeld naar de linkerkant. */
function shape(p, x, y, z) {
  if (p.a) {
    const ax = p.b[0] - p.a[0], ay = p.b[1] - p.a[1], az = p.b[2] - p.a[2], px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
    const t = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az)), dx = px - ax * t, dy = py - ay * t, dz = pz - az * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.ra + (p.rb - p.ra) * t);
  }
  let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
  if (p.f) { const [a, b, c] = p.f, u = dx * a[0] + dy * a[1] + dz * a[2], v = dx * b[0] + dy * b[1] + dz * b[2], w = dx * c[0] + dy * c[1] + dz * c[2]; dx = u; dy = v; dz = w; }
  const r = p.r, u = dx / r[0], v = dy / r[1], w = dz / r[2], k = Math.sqrt(u * u + v * v + w * w), q = Math.sqrt((u / r[0]) ** 2 + (v / r[1]) ** 2 + (w / r[2]) ** 2);
  return q < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / q;
}
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
function body(x, y, z) {
  x = Math.abs(x); let d = 1;
  for (const p of BASE) d = melt(d, shape(p, x, y, z), .035);
  for (const p of MUSCLE) d = melt(d, shape(p, x, y, z), .014);
  return d;
}

let cached = null;
function bodyMesh() {
  if (cached) return cached;
  const s = .0125, o = [-.5, -.025, -.1725], n = [81, 149, 30], N = n[0] * n[1] * n[2], at = (i, j, k) => i + n[0] * (j + n[1] * k), f = new Float32Array(N), B = 4;
  // Alleen rond de huid precies rekenen; de rest is zeker binnen of buiten.
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const far = body(o[0] + (i + 1.5) * s, o[1] + (j + 1.5) * s, o[2] + (k + 1.5) * s), skip = Math.abs(far) > .07;
    for (let c = k; c < Math.min(k + B, n[2]); c++) for (let b = j; b < Math.min(j + B, n[1]); b++) for (let a = i; a < Math.min(i + B, n[0]); a++) f[at(a, b, c)] = skip ? far : body(o[0] + a * s, o[1] + b * s, o[2] + c * s);
  }
  const id = new Int32Array(N).fill(-1), pos = [], tri = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = []; let inside = 0;
    for (let c = 0; c < 8; c++) { v.push(f[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]); if (v[c] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let m = 0, q = [0, 0, 0];
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); m++; q[0] += mix(a & 1, b & 1, t); q[1] += mix((a >> 1) & 1, (b >> 1) & 1, t); q[2] += mix(a >> 2, b >> 2, t); }
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + q[0] / m) * s, o[1] + (j + q[1] / m) * s, o[2] + (k + q[2] / m) * s);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = f[at(i, j, k)] < 0, quad = (w, x, y, z) => (a ? tri.push(w, x, y, w, y, z) : tri.push(w, y, x, w, z, y));
    if (a !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)]);
    if (a !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)]);
    if (a !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)]);
  }
  const V = pos.length / 3, nor = new Float32Array(V * 3), bone = new Float32Array(V * 4), wt = new Float32Array(V * 4), group = new Int8Array(V), part = new Float32Array(V), e = .004;
  // De hand is hier een eigen bot (14 en 15), zodat hij plat op de vloer kan.
  const all = [...BASE, ...MUSCLE].map((p) => (p.bone === 6 && p.a && p.a[1] < WRIST[1] ? { ...p, bone: 14 } : p));
  // Plekken die geen eigen spier in het net hebben: binnenkant dij, voorkant heup en nek. Alleen zichtbaar als een oefening ze noemt.
  const extra = EXTRA.map(() => new Float32Array(V)), zone = { inner: (x, y, z) => ease((.86 - y) / .05) * ease((y - .56) / .12) * ease((.1 - Math.abs(x)) / .03) * ease((.06 - Math.abs(z)) / .03), hip: (x, y, z) => ease((z - .02) / .03) * ease((.985 - y) / .04) * ease((y - .78) / .06) * ease((Math.abs(x) - .02) / .03) * ease((.17 - Math.abs(x)) / .02), neck: (x, y, z) => ease((y - 1.47) / .03) * ease((1.61 - y) / .03) * ease((.14 - Math.abs(x)) / .05) };
  for (let v = 0; v < V; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], g = norm([body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)]);
    nor.set(g, v * 3);
    const near = new Map(); let best = 1, mine = -1;
    for (const p of all) { const d = shape(p, Math.abs(x), y, z), b = p.bone > 3 && x < 0 ? p.bone + 1 : p.bone; if (d < (near.get(b) ?? 1)) near.set(b, d); if (p.g >= 0 && d < best) { best = d; mine = p.g; } }
    const low = Math.min(...near.values()), top = [...near].map(([b, d]) => [b, Math.exp((low - d) / .016)]).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((t, w) => t + w[1], 0);
    top.forEach(([b, w], i) => { bone[v * 4 + i] = b; wt[v * 4 + i] = w / sum; });
    EXTRA.forEach((k, i) => { extra[i][v] = zone[k](x, y, z); });
    group[v] = mine; part[v] = 1 - ease((best - .001) / .009);
  }
  return (cached = { pos: new Float32Array(pos), nor, bone, wt, group, part, extra, tri: new Uint16Array(tri), count: V });
}

// ---------- losse spullen: stang en bank ----------
function solid(list) {
  const pos = [], nor = [], tone = [], tri = [], push = (p, m, c) => { pos.push(...p); nor.push(...m); tone.push(c); return pos.length / 3 - 1; };
  for (const q of list) {
    if (q.box) {
      const [c, h] = q.box;
      for (let a = 0; a < 3; a++) for (const sgn of [-1, 1]) { const m = [0, 0, 0]; m[a] = sgn; const u = (a + 1) % 3, w = (a + 2) % 3, ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [...c]; p[a] += sgn * h[a]; p[u] += i * h[u]; p[w] += j * h[w]; return push(p, m, q.tone); }); sgn > 0 ? tri.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]) : tri.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]); }
    } else {
      const [x0, x1, r] = q.rod, S = 28;
      for (const [x, m] of [[x0, -1], [x1, 1]]) { const c = push([x, 0, 0], [m, 0, 0], q.tone), ring = []; for (let i = 0; i <= S; i++) { const a = (i / S) * 2 * Math.PI; ring.push(push([x, Math.cos(a) * r, Math.sin(a) * r], [m, 0, 0], q.tone)); } for (let i = 0; i < S; i++) m > 0 ? tri.push(c, ring[i], ring[i + 1]) : tri.push(c, ring[i + 1], ring[i]); }
      let prev = null; for (let i = 0; i <= S; i++) { const a = (i / S) * 2 * Math.PI, m = [0, Math.cos(a), Math.sin(a)], p = [push([x0, m[1] * r, m[2] * r], m, q.tone), push([x1, m[1] * r, m[2] * r], m, q.tone)]; if (prev) tri.push(prev[0], p[0], p[1], prev[0], p[1], prev[1]); prev = p; }
    }
  }
  const V = tone.length, bone = new Float32Array(V * 4), wt = new Float32Array(V * 4); for (let i = 0; i < V; i++) wt[i * 4] = 1;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), bone, wt, part: new Float32Array(tone), tri: new Uint16Array(tri), count: V };
}
const PLATE = .225;
const BAR = [{ rod: [-.82, .82, .014], tone: .85 }, ...[-1, 1].flatMap((d) => [{ rod: [Math.min(d * .56, d * .6), Math.max(d * .56, d * .6), PLATE], tone: .1 }, { rod: [Math.min(d * .605, d * .635), Math.max(d * .605, d * .635), .17], tone: .22 }, { rod: [Math.min(d * .64, d * .665), Math.max(d * .64, d * .665), .035], tone: .7 }])];
const BENCH = [{ box: [[0, .4, -.3], [.14, .035, .56]], tone: .16 }, { box: [[0, .18, .12], [.03, .18, .03]], tone: .4 }, { box: [[0, .18, -.72], [.03, .18, .03]], tone: .4 }, { box: [[0, .015, .12], [.2, .015, .03]], tone: .4 }, { box: [[0, .015, -.72], [.2, .015, .03]], tone: .4 }];

const HOME = {
  mat: [{ box: [[0, -.006, 0], [.36, .005, .98]], tone: .3 }], couch: [{ box: [[0, .21, 0], [.75, .21, .36]], tone: .34 }, { box: [[0, .58, -.3], [.75, .2, .07]], tone: .28 }],
  chair: [{ box: [[0, .43, 0], [.22, .02, .21]], tone: .5 }, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ box: [[x * .19, .205, z * .18], [.018, .205, .018]], tone: .38 })), { box: [[0, .68, -.19], [.21, .13, .015]], tone: .46 }, ...[-1, 1].map((x) => ({ box: [[x * .19, .5, -.19], [.018, .3, .018]], tone: .38 }))],
  stool: [{ box: [[0, .43, 0], [.24, .025, .21]], tone: .5 }, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ box: [[x * .2, .2, z * .17], [.018, .2, .018]], tone: .38 }))],
  counter: [{ box: [[0, .88, .28], [.8, .02, .3]], tone: .62 }, { box: [[0, .43, .3], [.78, .43, .27]], tone: .3 }], step: [{ box: [[0, .1, 0], [.45, .1, .15]], tone: .36 }, { box: [[0, .2, .3], [.45, .2, .15]], tone: .3 }],
  pack: [{ box: [[0, -.2, 0], [.14, .19, .085]], tone: .3 }, { box: [[0, -.24, .095], [.1, .1, .03]], tone: .4 }, { box: [[0, -.005, 0], [.045, .012, .012]], tone: .55 }], towel: [{ box: [[0, .006, 0], [.26, .006, .12]], tone: .8 }], bottle: [{ rod: [-.1, .1, .033], tone: .6 }, { rod: [.1, .125, .014], tone: .3 }],
  strap: [{ box: [[0, 0, 0], [1, .022, .008]], tone: .8 }], line: [{ box: [[0, 0, 0], [.012, 1, .012]], tone: .8 }],
  post: [{ box: [[0, 1, 0], [.03, 1, .05]], tone: .45 }],
  bell: [{ rod: [-.07, .07, .014], tone: .8 }, ...[-1, 1].map((d) => ({ rod: [Math.min(d * .06, d * .12), Math.max(d * .06, d * .12), .046], tone: .3 }))], book: [{ box: [[0, 0, 0], [.016, .12, .085]], tone: .55 }], band: [{ box: [[0, 0, 0], [.011, 1, .011]], tone: .95 }], pullbar: [{ rod: [-.5, .5, .017], tone: .7 }],
  wall: [{ box: [[0, 1, -.01], [.9, 1, .01]], tone: .3 }],
};
// ---------- houding ----------
/** Twee botten van a naar b; het gewricht wijst naar pole. */
function bend(a, b, l1, l2, pole) {
  const d = sub(b, a), D = clamp(len(d), Math.abs(l1 - l2) + .001, l1 + l2 - .0005), u = norm(d), x = (D * D + l1 * l1 - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const n = norm(sub(pole, mul(u, dot(pole, u))));
  return { joint: add(add(a, mul(u, x)), mul(n, h)), end: add(a, mul(u, D)), pole: n };
}
const REST = { arm: flip(frame(ARM, [0, 0, -1])), arm2: flip(frame([-ARM[0], ARM[1], 0], [0, 0, -1])), thigh: flip(frame(sub(KNEE, HIP), [0, 0, 1])), shin: flip(frame(sub(ANKLE, KNEE), [0, 0, 1])) };
const side = (v, s) => [v[0] * s, v[1], v[2]];
/** De maten van een lijf waar solve mee rekent. Zo kan elk lijf dezelfde houdingen aannemen, met zijn eigen botlengtes. */
export function skeleton(j) {
  const arm = sub(j.elbow, j.shoulder), fore = sub(j.wrist, j.elbow), palm = len(fore), hand = add(j.wrist, mul(norm(fore), .07));
  const r = (v, p) => [flip(frame(v, p)), flip(frame(side(v, -1), p))], B = [0, 0, -1], F = [0, 0, 1];
  return { SHOULDER: j.shoulder, ELBOW: j.elbow, WRIST: j.wrist, HAND: hand, HIP: j.hip, KNEE: j.knee, ANKLE: j.ankle, UPPER: len(arm), FORE: palm + .07, PALM: palm, THIGH: len(sub(j.knee, j.hip)), SHIN: len(sub(j.ankle, j.knee)), ARM: norm(fore), up: r(arm, B), low: r(fore, B), thigh: r(sub(j.knee, j.hip), F), shin: r(sub(j.ankle, j.knee), F) };
}
const OWN = { SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE, UPPER, FORE, PALM: .255, THIGH, SHIN, ARM, up: [REST.arm, REST.arm2], low: [REST.arm, REST.arm2], thigh: [REST.thigh, flip(frame(sub(side(KNEE, -1), side(HIP, -1)), [0, 0, 1]))], shin: [REST.shin, flip(frame(sub(side(ANKLE, -1), side(KNEE, -1)), [0, 0, 1]))] };

/**
 * p: pelvis, torso (draaiing), chest/head (extra draaiing), hands[2], elbow (richting, linkerkant), feet[2] {at, yaw, pitch}, knee (richting, linkerkant).
 * Mag ook: elbows[2], knees[2], palms[2] {f: waar de vingers heen wijzen, n: waar de handpalm tegenaan ligt} (hands is dan de pols), en feet[i].point: de voet draait mee met het scheenbeen.
 * Geeft per bot een draaiing en verschuiving. joints is er voor de controles in de test.
 */
export function solve(p, S = OWN) {
  const at = (rest, R = p.torso) => add(p.pelvis, turn(R, sub(rest, PELVIS))), I = rotX(0), chest = p.chest || I, WAIST = [0, 1.1, 0], up = times(p.torso, chest), waist = at(WAIST);
  const high = (rest) => add(waist, turn(up, sub(rest, WAIST))), M = [];
  const put = (i, R, rest, pose) => { M[i] = [R, sub(pose, turn(R, rest))]; };
  put(0, p.torso, PELVIS, p.pelvis); put(1, p.torso, WAIST, waist); put(2, up, WAIST, waist);
  const NECK = [0, 1.5, -.015]; put(3, times(up, p.head || I), NECK, high(NECK));
  const joints = { shoulder: [], elbow: [], hand: [], hip: [], knee: [], ankle: [], pelvis: p.pelvis, neck: high(NECK) }, H = [];
  [1, -1].forEach((s, i) => {
    const palm = p.palms?.[i], sh = high(side(S.SHOULDER, s)), a = bend(sh, p.hands[i], S.UPPER, palm ? S.PALM : S.FORE, p.elbows ? p.elbows[i] : side(p.elbow, s));
    put(4 + i, times(frame(sub(a.joint, sh), a.pole), S.up[i]), side(S.SHOULDER, s), sh);
    put(6 + i, times(frame(sub(a.end, a.joint), a.pole), S.low[i]), side(S.ELBOW, s), a.joint);
    H[i] = palm ? ((R) => [R, sub(a.end, turn(R, side(S.WRIST, s)))])(times(frame(palm.f, palm.n), flip(frame(side(S.ARM, s), [-s, 0, 0])))) : M[6 + i];
    const hip = at(side(S.HIP, s)), foot = p.feet[i], l = bend(hip, foot.at, S.THIGH, S.SHIN, p.knees ? p.knees[i] : p.knee ? side(p.knee, s) : turn(rotY(s * foot.yaw), [0, 0, 1]));
    put(8 + i, times(frame(sub(l.joint, hip), l.pole), S.thigh[i]), side(S.HIP, s), hip);
    put(10 + i, times(frame(sub(l.end, l.joint), l.pole), S.shin[i]), side(S.KNEE, s), l.joint);
    put(12 + i, foot.point != null ? times(M[10 + i][0], rotX(foot.point)) : times(rotY(s * foot.yaw), rotX(foot.pitch || 0)), side(S.ANKLE, s), l.end);
    joints.shoulder.push(sh); joints.elbow.push(a.joint); joints.hand.push(a.end); joints.hip.push(hip); joints.knee.push(l.joint); joints.ankle.push(l.end);
  });
  return { M, joints, H };
}

// ---------- oefeningen als rij houdingen ----------
// Een houding is een rijtje gewone getallen (graden en meters), dus van de ene naar de andere kun je vloeiend overgaan.
// lean: 0 staan, 90 op je buik, -90 op je rug. spin: draai om je lengteas (90 = op je linkerzij). yaw: draai op de vloer.
// at: plek van het bekken, of pin: [punt op het lijf, plek]. curl, twist, tilt: borstkas buigen, draaien, opzij. nod en look: hoofd.
// arms/legs: één voor allebei, of [links, rechts]. Los in de lucht: hoeken { flex, abd, turn, bend | knee, point }. Vast: { palm, dir, down, pole }, { hand, pole }, { on, pole } (plek op je eigen lijf), { foot, yaw, pitch, pole }.
const PALM = .255, lerp = (a, b, t) => (typeof a === "number" ? a + ((b ?? 0) - a) * t : Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : a && typeof a === "object" ? Object.fromEntries(Object.keys({ ...a, ...b }).map((k) => [k, a[k] === undefined ? (typeof b[k] === "number" ? b[k] * t : b[k]) : b[k] === undefined ? (typeof a[k] === "number" ? a[k] * (1 - t) : a[k]) : lerp(a[k], b[k], t)])) : a);
const other = (l) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, Array.isArray(v) ? side(v, -1) : v]));
const pair = (v) => (Array.isArray(v) ? v : [v, other(v)]);
/** Dezelfde houding, andere kant. */
const mirror = (k) => ({ ...k, ...(k.at && { at: side(k.at, -1) }), ...(k.pin && { pin: k.pin.map((v) => side(v, -1)) }), ...Object.fromEntries(["spin", "yaw", "twist", "tilt", "look", "roll"].filter((n) => k[n]).map((n) => [n, -k[n]])), arms: pair(k.arms).map(other).reverse(), legs: pair(k.legs).map(other).reverse() });
function pose(k) {
  const R = (a) => rad(a || 0), torso = times(times(rotY(R(k.yaw)), rotX(R(k.lean))), rotY(R(k.spin))), chest = times(times(rotX(R(k.curl)), rotY(R(k.twist))), rotZ(R(k.tilt))), WAIST = [0, 1.1, 0], up = times(torso, chest);
  const from = (rest) => (rest[1] < 1.1 ? turn(torso, sub(rest, PELVIS)) : add(turn(torso, sub(WAIST, PELVIS)), turn(up, sub(rest, WAIST)))), pelvis = k.at || sub(k.pin[1], from(k.pin[0]));
  const p = { pelvis, torso, chest, head: times(times(rotZ(R(k.roll)), rotY(R(k.look))), rotX(R(k.nod))), hands: [], elbows: [], palms: [], feet: [], knees: [] }, limb = (B, l, s) => times(times(times(times(B, rotY(-s * R(l.back))), rotX(-R(l.flex))), rotZ(s * R(l.abd))), rotY(s * R(l.turn)));
  pair(k.arms).forEach((l, i) => {
    const s = i ? -1 : 1, pole = l.pole;
    if (l.palm) { const f = norm(l.dir || [0, 0, 1]), n = norm(l.down || [0, -1, 0]); p.palms[i] = { f, n }; p.hands[i] = sub(sub(l.palm, mul(f, .06)), mul(n, .034)); p.elbows[i] = pole; }
    else if (l.on) { p.hands[i] = add(pelvis, from(l.on)); p.elbows[i] = turn(up, pole); }
    else if (l.hand) { p.hands[i] = l.hand; p.elbows[i] = pole; }
    else { const A = limb(up, l, s), sh = add(pelvis, from(side(SHOULDER, s))), el = add(sh, mul(A[1], -UPPER)); p.hands[i] = add(el, mul(times(A, rotX(-R(Math.max(2, l.bend || 0))))[1], -FORE)); p.elbows[i] = mul(A[2], -1); }
  });
  pair(k.legs).forEach((l, i) => {
    const s = i ? -1 : 1;
    if (l.foot) { p.feet[i] = { at: l.foot, yaw: R(l.yaw), pitch: R(l.pitch), ...(l.point != null && { point: R(l.point) }) }; p.knees[i] = l.pole || turn(rotY(s * R(l.yaw)), [0, 0, 1]); }
    else { const T = limb(torso, l, s), knee = add(add(pelvis, from(side(HIP, s))), mul(T[1], -THIGH)); p.feet[i] = { at: add(knee, mul(times(T, rotX(R(Math.max(2, l.knee || 0))))[1], -SHIN)), yaw: 0, point: R(l.point) }; p.knees[i] = T[2]; }
  });
  return p;
}
/**
 * steps: [[houding, seconden erheen, seconden blijven], ...], daarna weer van voren af aan. still: welke houding je ziet als het beeld stilstaat.
 * gear: [[ding, plek of functie van de gewrichten, draai]]. Het beeld past zichzelf om de hele beweging.
 */
function sequence({ steps, gear = [], still = 1, view, room = 0 }) {
  steps = steps.map(([k, ...t]) => [{ ...k, arms: pair(k.arms), legs: pair(k.legs) }, ...t]);
  const T = steps.reduce((t, x) => t + x[1] + x[2], 0); let box = null;
  const at = (t) => { t = ((t % T) + T) % T; for (let i = 0; i < steps.length; i++) { const [k, go, stay] = steps[i]; if (t < go) return lerp(steps[(i + steps.length - 1) % steps.length][0], k, ease(t / go)); if ((t -= go) < stay) return k; t -= stay; } return steps.at(-1)[0]; };
  // Begin bij de eerste houding, niet midden in de weg erheen.
  const zero = steps[0][1];
  const fitBox = () => { const lo = [9, 9, 9], hi = [-9, -9, -9]; steps.forEach(([k]) => { const j = solve(pose(k)).joints, n = j.neck, c = j.shoulder[0].map((v, i) => (v + j.shoulder[1][i]) / 2), head = add(n, mul(norm(sub(n, j.pelvis)), .26)); [n, head, j.pelvis, ...j.hand, ...j.knee, ...j.ankle, ...j.elbow, c].forEach((q) => q.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); })); }); lo[1] = Math.min(lo[1], 0); return (box = { mid: mix3(lo, hi, .5), r: len(sub(hi, lo)) / 2 + .02 + room }); };
  return { steps, gear, view, period: T, home: true, still, get mid() { return (box || fitBox()).mid; }, get radius() { return (box || fitBox()).r; }, pose: (t, hold) => pose(hold == null ? at(t + zero) : steps[still][0]) };
}
export { sequence, mirror, pair, bodyMesh };

const flat = (x, z, yaw) => [1, -1].map((s) => ({ at: [s * x, ANKLE[1], z], yaw, pitch: 0 }));
const both = (v) => [v, side(v, -1)];
/** Omlaag, even wachten, omhoog, even wachten. 0 = boven. */
const rep = (t, down, hold, up, rest) => { const T = down + hold + up + rest; t %= T; return t < down ? ease(t / down) : t < down + hold ? 1 : t < down + hold + up ? 1 - ease((t - down - hold) / up) : 0; };
const spot = (pelvis, torso, rest) => add(pelvis, turn(torso, sub(rest, PELVIS)));
const MID = .05; // midden van de voet: daar blijft de stang boven

export const MOVES = {
  walk: {
    view: [-.6, .1], frame: [.9, .96], still: .2, period: 1.12,
    pose(t) {
      const q = t / 1.12, step = (u) => {
        u = ((u % 1) + 1) % 1; const ball = [0, -.06, .125], heel = [0, -.085, -.03], L = .27;
        const stance = (v) => { const z = mix(L, -L, v / .6), pitch = v < .1 ? mix(-.3, 0, v / .1) : v > .36 ? mix(0, .85, ((v - .36) / .24) ** 1.6) : 0, pivot = v < .1 ? heel : ball, R = rotX(pitch); return { at: sub(add([0, ANKLE[1], z], pivot), turn(R, pivot)), pitch }; };
        if (u < .6) return stance(u);
        const w = (u - .6) / .4, a = stance(.5999), b = stance(0), e = ease(w), at = mix3(a.at, b.at, mix(w, e, .6)); at[1] += .05 * Math.sin(Math.PI * w) ** 1.5; return { at, pitch: mix(.85, -.3, ease(w * 1.15)) };
      };
      const a = 2 * Math.PI * q, sway = Math.sin(a), pelvis = [0, .953 - .014 * Math.cos(2 * a - .4), 0];
      const feet = [step(q), step(q + .5)].map((f, i) => ({ at: [(i ? -1 : 1) * .075, f.at[1], f.at[2]], yaw: .08, pitch: f.pitch }));
      const c = Math.cos(a), torso = times(rotY(-c * .07), rotX(.045)), chest = rotY(c * .15), hands = [1, -1].map((s) => { const g = -s * c, ang = g * .5 + .04, sh = [s * .2, pelvis[1] + .47, .02]; return add(sh, [s * .06, -.585 * Math.cos(ang) + Math.max(0, g) * .035, .585 * Math.sin(ang) + Math.max(0, g) * .03]); });
      return { pelvis, torso, chest, head: rotY(-c * .08), hands, elbow: [.15, 0, -1], feet, sway };
    },
  },
  squat: {
    view: [-.75, .08], frame: [.88, 1.16], still: 1, props: ["bar"],
    pose(t, hold) {
      const k = hold ?? rep(t, 1.9, .35, 1.5, .6), pitch = mix(.11, .72, k), torso = rotX(pitch), y = mix(.955, .475, k), rest = [0, 1.475, -.098];
      const off = turn(torso, sub(rest, PELVIS)), pelvis = [0, y, MID - off[2]], bar = add(pelvis, off);
      return { pelvis, torso, head: rotX(-pitch * .55), hands: both([.33, bar[1], bar[2]]), elbow: [.15, -1, -.35], feet: flat(.165, 0, .38), bar };
    },
  },
  deadlift: {
    view: [-1.05, .06], frame: [.8, 1.12], still: 1, props: ["bar"],
    pose(t, hold) {
      const k = 1 - (hold ?? rep(t, 1.9, .5, 1.6, .7)), y = mix(PLATE, .838, k); // k: 0 = op de grond, 1 = rechtop
      // Tot de stang voorbij de knie is, strekken vooral de knieën en houdt de rug zijn hoek. Daarna komt de heup naar voren.
      const pitch = k < .42 ? mix(1.06, .92, k / .42) : mix(.92, 0, ease((k - .42) / .58)), torso = rotX(pitch), barZ = mix(MID + .045, .108, ease((k - .3) / .7));
      const lead = mix(.035, -.112, ease((k - .35) / .65)), x = .235, reach = UPPER + FORE - .002, s = [SHOULDER[0], y + Math.sqrt(reach ** 2 - (x - SHOULDER[0]) ** 2 - lead ** 2), barZ + lead];
      const off = turn(torso, sub(SHOULDER, PELVIS)), pelvis = [0, s[1] - off[1], s[2] - off[2]], bar = [0, y, barZ];
      return { pelvis, torso, head: rotX(-pitch * .35), hands: both([x, y, barZ]), elbow: [.3, 0, -1], feet: flat(.115, 0, .14), bar };
    },
  },
  bench: {
    view: [-2.25, .32], frame: [.55, 1.12], center: -.25, still: 1, props: ["bar", "bench"],
    pose(t, hold) {
      const k = hold ?? rep(t, 1.9, .3, 1.4, .6), torso = rotX(-Math.PI / 2), pelvis = [0, .54, 0], sh = spot(pelvis, torso, SHOULDER);
      const bar = [0, mix(sh[1] + .585, .672, k), mix(sh[2] + .02, sh[2] + .135, k)];
      return { pelvis, torso, head: rotX(.12), hands: both([mix(.36, .37, k), bar[1], bar[2]]), elbow: [.62, -.7, .42], feet: flat(.24, .36, .3), knee: [.25, 1, .6], bar };
    },
  },
  row: {
    view: [-1.05, .08], frame: [.72, 1.06], still: 1, props: ["bar"],
    pose(t, hold) {
      const k = hold ?? rep(t, 1.1, .35, 1.6, .5), pitch = .86, torso = rotX(pitch), off = turn(torso, sub(SHOULDER, PELVIS)), pelvis = [0, .835, MID + .05 - off[2]], sh = add(pelvis, off);
      const low = [0, sh[1] - .6, sh[2] - .015], high = spot(pelvis, torso, [0, 1.215, .125]), bar = mix3(low, high, k);
      return { pelvis, torso, head: rotX(-.35), hands: both([.28, bar[1], bar[2]]), elbow: [.22, .75, -.6], feet: flat(.12, 0, .14), bar };
    },
  },
};

// ---------- tekenen ----------
const VS = `attribute vec3 p,n;attribute vec4 b,w;attribute float h,m;uniform vec4 B[48];uniform mat4 V;uniform float shadow;varying vec3 N,P;varying float H,Mu;
vec3 pt(float i,vec4 q){int k=int(i+.5)*3;return vec3(dot(B[k],q),dot(B[k+1],q),dot(B[k+2],q));}
void main(){vec4 q=vec4(p,1.),r=vec4(n,0.);vec3 s=pt(b.x,q)*w.x+pt(b.y,q)*w.y+pt(b.z,q)*w.z+pt(b.w,q)*w.w;N=pt(b.x,r)*w.x+pt(b.y,r)*w.y+pt(b.z,r)*w.z+pt(b.w,r)*w.w;
if(shadow>.5){s=vec3(s.x-s.y*.22,.002,s.z-s.y*.16);}P=s;H=h;Mu=m;gl_Position=V*vec4(s,1.);}`;
const FS = `precision mediump float;varying vec3 N,P;varying float H,Mu;uniform vec3 eye,base,key,fill;uniform highp float shadow;uniform float prop;
void main(){if(shadow>.5){float f=1.-smoothstep(.5,1.15,length(P.xz));gl_FragColor=vec4(0.,0.,0.,.34*f);return;}
vec3 n=normalize(N),e=normalize(eye-P);vec3 c=prop>.5?vec3(Mu)*vec3(.95,.98,1.05):mix(base*.8,base,Mu);
if(prop<.5){float a=abs(H);c=mix(c,H<0.?vec3(1.,.66,.1):mix(vec3(.93,.45,.36),vec3(.9,.1,.09),smoothstep(.15,.85,H)),smoothstep(0.,.3,a)*(.55+.45*a));} // onder nul is spierpijn: geel
float k=max(dot(n,key),0.),f=max(dot(n,fill),0.),u=.5+.5*n.y,r=pow(1.-max(dot(n,e),0.),3.);
vec3 l=c*(.3+.26*u+.62*k+.2*f)+vec3(.5,.62,.6)*r*.28+vec3(1.)*pow(max(dot(n,normalize(e+key)),0.),36.)*(prop>.5?.25:.1);
gl_FragColor=vec4(l,1.);}`;

/**
 * Zet het mannetje op een canvas. set({ move, heat: { quads: 0..1 }, view: [draai, hoogte], playing }). Tekent alleen als het in beeld is.
 * Geeft null als het apparaat geen 3D kan.
 */
export function createFigure(canvas, start = {}) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let state = { move: "walk", heat: {}, playing: !calm.matches, spin: false }, prog, U, meshes, yaw = 0, tilt = .1, clock = 0, last = 0, raf = 0, seen = true, gone = false, dirtyHeat = true;
  function build() {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
    U = Object.fromEntries(["B", "V", "shadow", "eye", "base", "prop", "key", "fill"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    const load = (m) => { const make = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }; return { m, n: m.tri.length, tri: make(m.tri, gl.ELEMENT_ARRAY_BUFFER), at: { p: [make(m.pos), 3], n: [make(m.nor), 3], b: [make(m.bone), 4], w: [make(m.wt), 4], m: [make(m.part), 1], h: [make(new Float32Array(m.count)), 1] } }; };
    meshes = { body: load({ ...bodyMesh(), pos: grow(bodyMesh().pos, state.fit ?? START) }), get(k) { return (this[k] ||= load(solid({ bar: BAR, bench: BENCH }[k] || HOME[k]))); } }; dirtyHeat = true;
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  const draw = (mesh, M) => {
    for (const [k, [buf, size]] of Object.entries(mesh.at)) { const l = gl.getAttribLocation(prog, k); if (l < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }
    const B = new Float32Array(192); M.forEach(([R, o], i) => { for (let r = 0; r < 3; r++) B.set([R[0][r], R[1][r], R[2][r], o[r]], i * 12 + r * 4); });
    gl.uniform4fv(U.B, B); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.tri); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0);
  };
  function paint() {
    if (gl.isContextLost()) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * dpr), Hh = Math.round(canvas.clientHeight * dpr); if (!W || !Hh) return;
    if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; }
    if (dirtyHeat) { const { m, at } = meshes.body, h = new Float32Array(m.count); for (let i = 0; i < m.count; i++) { h[i] = m.group[i] < 0 ? 0 : (state.heat[GROUPS[m.group[i]]] || 0) * m.part[i]; EXTRA.forEach((k, j) => { if (state.heat[k]) h[i] = Math.max(h[i], state.heat[k] * m.extra[j][i]); }); } gl.bindBuffer(gl.ARRAY_BUFFER, at.h[0]); gl.bufferData(gl.ARRAY_BUFFER, h, gl.DYNAMIC_DRAW); dirtyHeat = false; }
    const move = MOVES[state.move], p = move.pose(clock, state.frozen ? move.still : undefined), { M, joints, H } = solve(p), items = [[meshes.body, [...M, ...H], 0]];
    if (move.props?.includes("bar")) items.push([meshes.get("bar"), [[rotX(0), p.bar]], 1]);
    if (move.props?.includes("bench")) items.push([meshes.get("bench"), [[rotX(0), [0, 0, 0]]], 1]);
    // Spullen in huis. Een muur zie je alleen van de kant waar het mannetje staat, anders staat hij in de weg.
    for (const [k, where, y = 0] of move.gear || []) { const w = typeof where === "function" ? where(joints, M) : where, spot = Array.isArray(w[0]) ? w : [rotY(rad(y)), w]; if (k === "wall" && dot(spot[0][2], sub([Math.sin(yaw) * (state.mirror ? -1 : 1), 0, Math.cos(yaw)].map((v) => v * 9), spot[1])) < 0) continue; items.push([meshes.get(k), [spot], 1, k === "wall" || k === "mat"]); }
    // Camera rond het mannetje; past altijd in beeld, ook smal.
    const R = (move.frame ? move.frame[1] : move.radius) * 1.07, cy = move.frame ? move.frame[0] - R * .12 : move.mid[1] - R * .04, a = W / Hh, fov = .42, D = R / Math.sin(fov / 2) / Math.min(1, a * 1.12), c = move.frame ? [0, cy, move.center || 0] : [move.mid[0], cy, move.mid[2]], eye = add(c, mul([Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)], D));
    // Andere kant: het hele beeld in de spiegel, met spullen en al.
    if (state.mirror) eye[0] = 2 * c[0] - eye[0];
    const z = norm(sub(eye, c)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2), near = D - 2.2, far = D + 2.2, A = (far + near) / (near - far), Bz = (2 * far * near) / (near - far), t = [-dot(x, eye), -dot(y, eye), -dot(z, eye)];
    const V = []; for (let i = 0; i < 3; i++) V.push((f / a) * x[i], f * y[i], A * z[i], -z[i]); V.push((f / a) * t[0], f * t[1], A * t[2] + Bz, -t[2]); if (state.mirror) for (let i = 0; i < 16; i += 4) V[i] = -V[i]; gl.frontFace(state.mirror ? gl.CW : gl.CCW);
    gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.useProgram(prog); gl.uniformMatrix4fv(U.V, false, V); gl.uniform3fv(U.eye, eye); gl.uniform3fv(U.base, [.74, .72, .7]);
    // Het licht draait met je mee, zodat ook de rug goed te zien is.
    const light = (r, u, b) => norm(add(add(mul(x, r), [0, u, 0]), mul([z[0], 0, z[2]], b))); gl.uniform3fv(U.key, light(.45, .8, .6)); gl.uniform3fv(U.fill, light(-.7, .15, .5));
    gl.uniform1f(U.shadow, 1); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);
    items.forEach(([m, B, , flat]) => { if (!flat) draw(m, B); });
    gl.uniform1f(U.shadow, 0); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.depthMask(true);
    items.forEach(([m, B, prop]) => { gl.uniform1f(U.prop, prop); draw(m, B); });
  }
  function loop(now) {
    raf = 0; if (gone) return; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (state.playing) clock += dt * (state.speed || 1); if (state.spin && state.playing) yaw += dt * .35;
    paint(); if (state.playing && seen && !document.hidden) raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && !gone && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  function set(next) {
    const other = next.move && next.move !== state.move;
    if (next.heat) dirtyHeat = true;
    if (next.fit != null && next.fit !== state.fit && meshes) { gl.bindBuffer(gl.ARRAY_BUFFER, meshes.body.at.p[0]); gl.bufferData(gl.ARRAY_BUFFER, grow(bodyMesh().pos, next.fit), gl.STATIC_DRAW); }
    if (next.playing) state.frozen = false;
    state = { ...state, ...next }; if (other || next.move) { [yaw, tilt] = MOVES[state.move].view; clock = 0; if (!state.playing) state.frozen = true; }
    if (next.view) { [yaw, tilt] = next.view; state.spin = false; }
    wake();
  }
  /** Opzij draait, omhoog en omlaag kantelt. */
  const turn = (x, y) => { yaw -= x * .011; tilt = clamp(tilt + y * .006, -.15, 1.1); state.spin = false; wake(); };
  // Begin je op het mannetje zelf, dan blijft de pagina staan; ernaast kun je er gewoon langs scrollen.
  const hold = (e) => { const r = canvas.getBoundingClientRect(), t = e.touches[0]; if (e.touches.length === 1 && e.cancelable && Math.abs(t.clientX - r.left - r.width / 2) < Math.min(110, r.width * .25)) e.preventDefault(); };
  canvas.addEventListener("touchstart", hold, { passive: false });
  let from = null;
  const down = (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }, drag = (e) => { if (!from) return; turn(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; }, up = () => { from = null; };
  canvas.style.touchAction = "pan-y"; canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", drag); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  const eyeOn = new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }), size = new ResizeObserver(wake), quiet = () => { if (calm.matches) set({ playing: false }); };
  const lost = (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; }, back = () => { build(); wake(); };
  canvas.addEventListener("webglcontextlost", lost); canvas.addEventListener("webglcontextrestored", back); document.addEventListener("visibilitychange", wake); calm.addEventListener("change", quiet);
  build(); eyeOn.observe(canvas); size.observe(canvas); set({ move: state.move, ...start });
  return {
    set, turn, get playing() { return state.playing; }, get yaw() { return yaw; },
    /** Voor schermbeelden en tests: zet de beweging stil op een moment. */
    freeze(t, y, h) { state.playing = false; state.frozen = false; clock = t; if (y != null) yaw = y; if (h != null) tilt = h; paint(); },
    destroy() { gone = true; cancelAnimationFrame(raf); eyeOn.disconnect(); size.disconnect(); document.removeEventListener("visibilitychange", wake); calm.removeEventListener("change", quiet); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

// Voor de kledingkast (clothes3d.js): hetzelfde lichaam, zodat kleding precies past.
export { shape, melt, BASE, MUSCLE, SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE, UPPER, FORE };
