// Het lijf van het mannetje: een echt mensenlichaam (MakeHuman, CC0) met gewrichten, als man of vrouw, met vormen voor bouw en fitheid.
// Geeft ook een afstandsveld van dat lijf, zodat kleding er precies omheen gelegd kan worden, welke vorm je ook hebt.
import { META, DATA } from "./body-data.js";
import { skeleton } from "./figure.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
let raw = null;
function bytes() { if (!raw) { const s = atob(DATA.replace(/\s/g, "")); raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i); } return raw.buffer; }
export const SKIN = META.skin, COUNT = META.count;
const view = (T, at, n) => new T(bytes(), at, n);
/** Driehoeken van huid en wimpers, en welk bot welk punt trekt. */
let fixed = null;
export const topology = () => (fixed ||= { tri: view(Uint16Array, META.index, META.tris), lash: view(Uint16Array, META.lashIndex, META.lashTris), lashUv: view(Float32Array, META.lashUv, (COUNT - SKIN) * 2), si: view(Uint8Array, META.si, COUNT * 4), sw: view(Uint8Array, META.sw, COUNT * 4) });

/** Afstandsveld op een rooster van 1 cm, alleen de linkerhelft (het lijf is gelijk links en rechts). wide: hoe ver het veld gladstrijkt. */
const STEP = .01, ORG = [-.02, -.05, -.24], DIM = [66, 194, 50], AT = (i, j, k) => i + DIM[0] * (j + DIM[1] * k);
function fieldOf(pos, nor, use, wide) {
  const N = DIM[0] * DIM[1] * DIM[2], num = new Float32Array(N), den = new Float32Array(N), R = 5, h2 = 1 / (wide * wide);
  for (const v of use) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2], ci = Math.round((x - ORG[0]) / STEP), cj = Math.round((y - ORG[1]) / STEP), ck = Math.round((z - ORG[2]) / STEP);
    for (let k = Math.max(0, ck - R); k <= Math.min(DIM[2] - 1, ck + R); k++) for (let j = Math.max(0, cj - R); j <= Math.min(DIM[1] - 1, cj + R); j++) { const dz = ORG[2] + k * STEP - z, dy = ORG[1] + j * STEP - y, q = dy * dy + dz * dz, a = AT(0, j, k); if (q > .0026) continue;
      for (let i = Math.max(0, ci - R); i <= Math.min(DIM[0] - 1, ci + R); i++) { const dx = ORG[0] + i * STEP - x, d = dx * dx + q; if (d > .0026) continue; const w = Math.exp(-d * h2) + 1e-9; num[a + i] += w * (dx * nx + dy * ny + dz * nz); den[a + i] += w; } }
  }
  const f = new Float32Array(N); for (let i = 0; i < N; i++) f[i] = den[i] ? num[i] / den[i] : NaN;
  // Ver van de huid: tel gewoon door vanaf de buren, binnen blijft binnen.
  for (let pass = 0; pass < 2; pass++) for (const [s, axis] of [[1, 0], [-1, 0], [1, 1], [-1, 1], [1, 2], [-1, 2]]) { const o = [1, DIM[0], DIM[0] * DIM[1]][axis];
    for (let q = 0; q < N; q++) { const i = s > 0 ? q : N - 1 - q; if (!Number.isNaN(f[i])) { continue; } const c = [i % DIM[0], ((i / DIM[0]) | 0) % DIM[1], (i / (DIM[0] * DIM[1])) | 0][axis] - s; if (c < 0 || c >= DIM[axis]) continue; const n = f[i - s * o]; if (!Number.isNaN(n)) f[i] = n < 0 ? Math.min(-.045, n - STEP * .5) : Math.max(.045, n + STEP * .8); } }
  return (x, y, z) => {
    const u = clamp((Math.abs(x) - ORG[0]) / STEP, 0, DIM[0] - 1.001), v = clamp((y - ORG[1]) / STEP, 0, DIM[1] - 1.001), w = clamp((z - ORG[2]) / STEP, 0, DIM[2] - 1.001), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, o = AT(i, j, k), J = DIM[0], K = DIM[0] * DIM[1];
    const p = f[o] + (f[o + 1] - f[o]) * a, q = f[o + J] + (f[o + J + 1] - f[o + J]) * a, r = f[o + K] + (f[o + K + 1] - f[o + K]) * a, s = f[o + J + K] + (f[o + J + K + 1] - f[o + J + K]) * a, t = p + (q - p) * b; return t + (r + (s - r) * b - t) * c;
  };
}
function normals(pos, tri) {
  const n = new Float32Array(pos.length); for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n;
}
/** Per centimeter hoogte hoe breed en diep een deel van het lijf is: [helft van de breedte, voorkant, achterkant, midden]. */
function profile(pos, use) {
  const N = 190, a = Array.from({ length: N }, () => [-9, -9, 9, 9]); for (const v of use) { const y = pos[v * 3 + 1], x = Math.abs(pos[v * 3]), z = pos[v * 3 + 2], j = Math.round(y * 100); for (let q = j - 1; q <= j + 1; q++) if (a[q]) { const p = a[q]; p[0] = Math.max(p[0], x); p[1] = Math.max(p[1], z); p[2] = Math.min(p[2], z); p[3] = Math.min(p[3], x); } }
  for (let i = 1; i < N; i++) if (a[i][0] < 0) a[i] = a[i - 1].slice(); for (let i = N - 2; i >= 0; i--) if (a[i][0] < 0) a[i] = a[i + 1].slice();
  return a;
}
export const along = (table, y, k) => { const q = clamp(y * 100, 0, table.length - 1.001), i = q | 0; return mix(table[i][k], table[i + 1][k], q - i); };
/** Stof valt recht naar beneden: van boven naar onder wordt een omvang nooit sneller smaller dan slope (meter per meter). */
export function hang(table, from, slope) {
  const out = table.map((r) => r.slice()); for (let j = Math.round(from * 100) - 1; j >= 0; j--) { const a = out[j], b = out[j + 1], s = slope / 100; a[0] = Math.max(a[0], b[0] - s); a[1] = Math.max(a[1], b[1] - s); a[2] = Math.min(a[2], b[2] + s); a[3] = Math.min(a[3], b[3] + s); }
  return out;
}

const made = new Map();
/** sex: "man" of "vrouw". fit 0..1 en build (slank tot stevig) mengen de vormen. */
export function bodyOf(sex = "man", fit = .3, build = 0, face = null) {
  const key = [sex, fit.toFixed(2), build, face ? face.map((p) => p.map((v) => v.toFixed(3))).join(":") : ""].join(); if (made.has(key)) return made.get(key); if (made.size > 3) made.clear();
  const B = META.bodies[sex] || META.bodies.man, base = view(Int16Array, B.pos, COUNT * 3), pos = new Float32Array(COUNT * 3), { tri, si, sw } = topology();
  const k = { sterk: clamp((fit - .3) / .7) * .95 + (build > 0 && build < 1 ? .25 : 0), slank: Math.max(0, -build) * .9 + .1, zwaar: build > 1 ? .9 : build > 0 ? .35 : 0 };
  for (let i = 0; i < pos.length; i++) pos[i] = base[i] / 16000;
  for (const [n, w] of Object.entries(k)) if (w) { const [at, s] = B.morph[n], d = view(Int8Array, at, COUNT * 3); for (let i = 0; i < pos.length; i++) pos[i] += d[i] * s * w; }
  const j = B.joint, ey = B.eye[1];
  // Jouw gezicht: per hoogte iets breder of smaller, alleen het hoofd en nooit de oren.
  if (face) for (let v = 0; v < COUNT; v++) { const y = pos[v * 3 + 1], x = pos[v * 3], z = pos[v * 3 + 2]; if (si[v * 4] !== 3 && v < SKIN || y > ey + .06 || y < face[0][0] - .04 || z < j.head[2] - .02) continue; let k = face[face.length - 1][1]; if (y <= face[0][0]) k = face[0][1]; else for (let q = 1; q < face.length; q++) if (y < face[q][0]) { k = mix(face[q - 1][1], face[q][1], (y - face[q - 1][0]) / (face[q][0] - face[q - 1][0])); break; }
    const edge = clamp((Math.abs(x) - .034) / .03), t = edge * edge * (3 - 2 * edge) * clamp((ey + .06 - y) / .04) * clamp((y - face[0][0] + .04) / .03) * clamp((z - j.head[2] + .02) / .025); pos[v * 3] = x * (1 + (k - 1) * t); }
  const nor = normals(pos, tri), S = skeleton({ shoulder: j["upperarm01.L"], elbow: j["lowerarm01.L"], wrist: j["wrist.L"], hip: j["upperleg01.L"], knee: j["lowerleg01.L"], ankle: j["foot.L"] });
  // Voor het veld zijn minder punten genoeg; in gezicht, handen en tenen zitten ze heel dicht op elkaar.
  const cell = new Set(), use = [], torso = [], leg = [], foot = [], skull = [];
  const slope = (S.ELBOW[0] - S.SHOULDER[0]) / (S.SHOULDER[1] - S.ELBOW[1]), line = (y) => S.SHOULDER[0] - .047 + (S.SHOULDER[1] - y) * slope, gap = Array.from({ length: 190 }, () => [0, 9]); let split = line;
  // De grens tussen arm en romp: precies midden tussen de twee, per centimeter gemeten.
  for (let v = 0; v < SKIN; v++) { const x = pos[v * 3], y = pos[v * 3 + 1]; if (x < 0 || y < .75 || y > 1.36) continue; const j = Math.round(y * 100), arm = armPart(v) > .5; for (let q = j - 2; q <= j + 2; q++) if (arm) gap[q][1] = Math.min(gap[q][1], x); else gap[q][0] = Math.max(gap[q][0], x); }
  { const mid = gap.map(([a, b], i) => (i < 78 || b > 8 || !a ? null : (a + b) / 2)), t = []; for (let i = 0; i < 190; i++) { const l = line(i / 100); t.push(mid[i] == null || i > 131 ? null : mid[i]); } const top = t[131] ?? line(1.31), low = t.find((v) => v != null) ?? line(.8), at = t.findIndex((v) => v != null);
    for (let i = 0; i < 190; i++) t[i] ??= i > 131 ? mix(top, S.SHOULDER[0] - .035, clamp((i - 131) / 12)) : low + (at - i) * .01 * slope; const g = t.map((_, i) => { let s = 0, n = 0; for (let q = -3; q <= 3; q++) if (t[i + q] != null) { s += t[i + q]; n++; } return s / n; }); split = (y) => { const q = clamp(y * 100, 0, 188.9), i = q | 0; return mix(g[i], g[i + 1], q - i); }; }
  for (let v = 0; v < SKIN; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (x < -.03) continue; const b = si[v * 4];
    if (!(b === 3 && Math.hypot(x, z - j.head[2] - .03) < .05 && y > 1.59 && y < 1.69)) { const q = ((x + 1) / .0075 | 0) + 400 * ((y + 1) / .0075 | 0) + 160000 * ((z + 1) / .0075 | 0); if (!cell.has(q)) { cell.add(q); use.push(v); } }
    if (b < 3 || b > 7 && b < 10 && y > .8) { if (x < split(y) + .012) torso.push(v); } if (b > 7 && b < 12 && x > 0) leg.push(v); if (b === 12) foot.push(v); if (b === 3 && y > j["eye.L"][1] + .012) skull.push(v);
  }
  const neck = []; for (let v = 0; v < SKIN; v++) { const y = pos[v * 3 + 1]; if (y > 1.47 && y < 1.66 && Math.abs(pos[v * 3]) < .085 && pos[v * 3 + 2] < j.neck01[2] + .075) neck.push(v); }
  const T = profile(pos, torso), L = profile(pos, leg), out = { sex, pos, nor, S, joint: j, eye: B.eye, lips: { y: mix(j.oris01[1], j.oris05[1], .5), w: .026, up: .0078, lo: .0098 }, split, torso: T, leg: L, near: fieldOf(pos, nor, use, .009), soft: fieldOf(pos, nor, use, .022), use };
  const box = (l) => { const m = [9, 9, 9, -9, -9, -9]; for (const v of l) for (let a = 0; a < 3; a++) { m[a] = Math.min(m[a], pos[v * 3 + a]); m[a + 3] = Math.max(m[a + 3], pos[v * 3 + a]); } return m; };
  const h = box(skull), f = box(foot); out.head = { w: h[3], top: h[4], front: h[5], back: h[2] }; out.foot = f;
  // Kin en gezichtsbreedte, recht van voren gezien.
  { const H = Array(40).fill(0); let low = 9; for (let v = 0; v < SKIN; v++) { const y = pos[v * 3 + 1], z = pos[v * 3 + 2], x = Math.abs(pos[v * 3]); if (si[v * 4] !== 3) continue; if (x < .012 && z > j.oris01[2] - .022 && y < j.oris01[1] && y > j.oris01[1] - .07) low = Math.min(low, y); const q = Math.round((y - ey + .16) / .01); if (z > j.head[2] + .018) for (const i of [q - 1, q, q + 1]) if (i >= 0 && i < 40) H[i] = Math.max(H[i], x); } out.chin = low; out.faceHalf = (y) => { const q = clamp((y - ey + .16) / .01, 0, 38.9), i = q | 0; return mix(H[i], H[i + 1], q - i) || .05; }; } out.neckAt = profile(pos, neck);
  // Voetlijn: van hiel naar tenen.
  const heel = foot.filter((v) => pos[v * 3 + 2] < f[2] + .035), toe = foot.filter((v) => pos[v * 3 + 2] > f[5] - .05), mid = (l, a) => { let lo = 9, hi = -9; for (const v of l) { lo = Math.min(lo, pos[v * 3 + a]); hi = Math.max(hi, pos[v * 3 + a]); } return (lo + hi) / 2; }; out.heel = [mid(heel, 0), f[2]]; out.toe = [mid(toe, 0), f[5]];
  // Snel de dichtstbijzijnde huidpunten vinden, voor de gewichten van de kleding.
  const grid = new Map(), C = .04, key3 = (x, y, z) => ((x + 2) / C | 0) * 1e6 + ((y + 2) / C | 0) * 1e3 + ((z + 2) / C | 0); for (let v = 0; v < SKIN; v += 1) { const q = key3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(v); }
  /** Welke botten dit punt trekken: een zacht gemiddelde van de huid eronder. ok(v) sluit huid uit. Geeft [[bot, gewicht]]. */
  out.pull = (x, y, z, ok, h = .02) => {
    for (let r = 1; r < 7; r++) { const sum = new Float32Array(16); let all = 0, near = 9; const hits = [];
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const l = grid.get(key3(x + a * C, y + b * C, z + c * C)); if (l) for (const v of l) { if (!ok(v)) continue; const d = Math.hypot(pos[v * 3] - x, pos[v * 3 + 1] - y, pos[v * 3 + 2] - z); hits.push(v, d); if (d < near) near = d; } }
      if (near > r * C) continue; for (let i = 0; i < hits.length; i += 2) { const d = hits[i + 1] - near; if (d > h * 3) continue; const w = Math.exp(-((d / h) ** 2)), v = hits[i]; all += w; for (let q = 0; q < 4; q++) sum[si[v * 4 + q]] += (w * sw[v * 4 + q]) / 255; }
      return [...sum].map((w, b) => [b, w / all]).filter((p) => p[1] > .004); }
    return [[0, 1]];
  };
  made.set(key, out); return out;
}
/** Gewicht dat een huidpunt aan de arm heeft, voor het scheiden van mouw en romp. */
export const armPart = (v) => { const { si, sw } = topology(); let s = 0; for (let q = 0; q < 4; q++) { const b = si[v * 4 + q]; if (b > 3 && b < 8 || b > 13) s += sw[v * 4 + q]; } return s / 255; };
