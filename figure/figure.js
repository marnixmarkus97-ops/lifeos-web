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
const rotX = (a) => [[1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]], rotY = (a) => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
const frame = (dir, pole) => { const y = norm(dir), z = norm(sub(pole, mul(y, dot(pole, y)))); return [cross(y, z), y, z]; };

// ---------- skelet in rust (meters, kijkt naar +z, links is +x) ----------
const PELVIS = [0, .97, 0], SHOULDER = [.185, 1.45, -.005], HIP = [.095, .92, 0], KNEE = [.1, .5, .005], ANKLE = [.1, .085, -.01];
const ARM = [.42, -.9075, 0], UPPER = .29, FORE = .325; // onderarm tot midden van de hand
const ELBOW = add(SHOULDER, mul(ARM, UPPER)), HAND = add(ELBOW, mul(ARM, FORE)), WRIST = add(ELBOW, mul(ARM, .255));
const THIGH = len(sub(KNEE, HIP)), SHIN = len(sub(ANKLE, KNEE));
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
  const all = [...BASE, ...MUSCLE];
  for (let v = 0; v < V; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], g = norm([body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)]);
    nor.set(g, v * 3);
    const near = new Map(); let best = 1, mine = -1;
    for (const p of all) { const d = shape(p, Math.abs(x), y, z), b = p.bone > 3 && x < 0 ? p.bone + 1 : p.bone; if (d < (near.get(b) ?? 1)) near.set(b, d); if (p.g >= 0 && d < best) { best = d; mine = p.g; } }
    const low = Math.min(...near.values()), top = [...near].map(([b, d]) => [b, Math.exp((low - d) / .016)]).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((t, w) => t + w[1], 0);
    top.forEach(([b, w], i) => { bone[v * 4 + i] = b; wt[v * 4 + i] = w / sum; });
    group[v] = mine; part[v] = 1 - ease((best - .001) / .009);
  }
  return (cached = { pos: new Float32Array(pos), nor, bone, wt, group, part, tri: new Uint16Array(tri), count: V });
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

// ---------- houding ----------
/** Twee botten van a naar b; het gewricht wijst naar pole. */
function bend(a, b, l1, l2, pole) {
  const d = sub(b, a), D = clamp(len(d), Math.abs(l1 - l2) + .001, l1 + l2 - .0005), u = norm(d), x = (D * D + l1 * l1 - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const n = norm(sub(pole, mul(u, dot(pole, u))));
  return { joint: add(add(a, mul(u, x)), mul(n, h)), end: add(a, mul(u, D)), pole: n };
}
const REST = { arm: flip(frame(ARM, [0, 0, -1])), arm2: flip(frame([-ARM[0], ARM[1], 0], [0, 0, -1])), thigh: flip(frame(sub(KNEE, HIP), [0, 0, 1])), shin: flip(frame(sub(ANKLE, KNEE), [0, 0, 1])) };
const side = (v, s) => [v[0] * s, v[1], v[2]];

/**
 * p: pelvis, torso (draaiing), chest/head (extra draaiing), hands[2], elbow (richting, linkerkant), feet[2] {at, yaw, pitch}, knee (richting, linkerkant).
 * Geeft per bot een draaiing en verschuiving. joints is er voor de controles in de test.
 */
export function solve(p) {
  const at = (rest, R = p.torso) => add(p.pelvis, turn(R, sub(rest, PELVIS))), I = rotX(0), chest = p.chest || I, WAIST = [0, 1.1, 0], up = times(p.torso, chest), waist = at(WAIST);
  const high = (rest) => add(waist, turn(up, sub(rest, WAIST))), M = [];
  const put = (i, R, rest, pose) => { M[i] = [R, sub(pose, turn(R, rest))]; };
  put(0, p.torso, PELVIS, p.pelvis); put(1, p.torso, WAIST, waist); put(2, up, WAIST, waist);
  const NECK = [0, 1.5, -.015]; put(3, times(up, p.head || I), NECK, high(NECK));
  const joints = { shoulder: [], elbow: [], hand: [], hip: [], knee: [], ankle: [], pelvis: p.pelvis, neck: high(NECK) };
  [1, -1].forEach((s, i) => {
    const sh = high(side(SHOULDER, s)), a = bend(sh, p.hands[i], UPPER, FORE, p.elbows ? p.elbows[i] : side(p.elbow, s)), rest = s > 0 ? REST.arm : REST.arm2;
    put(4 + i, times(frame(sub(a.joint, sh), a.pole), rest), side(SHOULDER, s), sh);
    put(6 + i, times(frame(sub(a.end, a.joint), a.pole), rest), side(ELBOW, s), a.joint);
    const hip = at(side(HIP, s)), foot = p.feet[i], l = bend(hip, foot.at, THIGH, SHIN, p.knee ? side(p.knee, s) : turn(rotY(s * foot.yaw), [0, 0, 1])), mir = (R) => (s > 0 ? R : R), legRest = (a, b) => (s > 0 ? null : flip(frame(sub(side(b, -1), side(a, -1)), [0, 0, 1])));
    put(8 + i, times(frame(sub(l.joint, hip), l.pole), legRest(HIP, KNEE) || REST.thigh), side(HIP, s), hip);
    put(10 + i, times(frame(sub(l.end, l.joint), l.pole), legRest(KNEE, ANKLE) || REST.shin), side(KNEE, s), l.joint);
    put(12 + i, mir(times(rotY(s * foot.yaw), rotX(foot.pitch || 0))), side(ANKLE, s), l.end);
    joints.shoulder.push(sh); joints.elbow.push(a.joint); joints.hand.push(a.end); joints.hip.push(hip); joints.knee.push(l.joint); joints.ankle.push(l.end);
  });
  return { M, joints };
}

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
const VS = `attribute vec3 p,n;attribute vec4 b,w;attribute float h,m;uniform vec4 B[42];uniform mat4 V;uniform float shadow;varying vec3 N,P;varying float H,Mu;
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
    meshes = { body: load({ ...bodyMesh(), pos: grow(bodyMesh().pos, state.fit ?? START) }), bar: load(solid(BAR)), bench: load(solid(BENCH)) }; dirtyHeat = true;
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  const draw = (mesh, M) => {
    for (const [k, [buf, size]] of Object.entries(mesh.at)) { const l = gl.getAttribLocation(prog, k); if (l < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }
    const B = new Float32Array(168); M.forEach(([R, o], i) => { for (let r = 0; r < 3; r++) B.set([R[0][r], R[1][r], R[2][r], o[r]], i * 12 + r * 4); });
    gl.uniform4fv(U.B, B); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.tri); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0);
  };
  function paint() {
    if (gl.isContextLost()) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * dpr), Hh = Math.round(canvas.clientHeight * dpr); if (!W || !Hh) return;
    if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; }
    if (dirtyHeat) { const { m, at } = meshes.body, h = new Float32Array(m.count); for (let i = 0; i < m.count; i++) h[i] = m.group[i] < 0 ? 0 : (state.heat[GROUPS[m.group[i]]] || 0) * m.part[i]; gl.bindBuffer(gl.ARRAY_BUFFER, at.h[0]); gl.bufferData(gl.ARRAY_BUFFER, h, gl.DYNAMIC_DRAW); dirtyHeat = false; }
    const move = MOVES[state.move], p = move.pose(clock, state.frozen ? move.still : undefined), { M } = solve(p), items = [[meshes.body, M, 0]];
    if (move.props?.includes("bar")) items.push([meshes.bar, [[rotX(0), p.bar]], 1]);
    if (move.props?.includes("bench")) items.push([meshes.bench, [[rotX(0), [0, 0, 0]]], 1]);
    // Camera rond het mannetje; past altijd in beeld, ook smal.
    const R = move.frame[1] * 1.07, cy = move.frame[0] - R * .12, a = W / Hh, fov = .42, D = R / Math.sin(fov / 2) / Math.min(1, a * 1.12), c = [0, cy, move.center || 0], eye = add(c, mul([Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)], D));
    const z = norm(sub(eye, c)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2), near = D - 2.2, far = D + 2.2, A = (far + near) / (near - far), Bz = (2 * far * near) / (near - far), t = [-dot(x, eye), -dot(y, eye), -dot(z, eye)];
    const V = []; for (let i = 0; i < 3; i++) V.push((f / a) * x[i], f * y[i], A * z[i], -z[i]); V.push((f / a) * t[0], f * t[1], A * t[2] + Bz, -t[2]);
    gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.useProgram(prog); gl.uniformMatrix4fv(U.V, false, V); gl.uniform3fv(U.eye, eye); gl.uniform3fv(U.base, [.74, .72, .7]);
    // Het licht draait met je mee, zodat ook de rug goed te zien is.
    const light = (r, u, b) => norm(add(add(mul(x, r), [0, u, 0]), mul([z[0], 0, z[2]], b))); gl.uniform3fv(U.key, light(.45, .8, .6)); gl.uniform3fv(U.fill, light(-.7, .15, .5));
    gl.uniform1f(U.shadow, 1); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false);
    items.forEach(([m, B]) => draw(m, B));
    gl.uniform1f(U.shadow, 0); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.depthMask(true);
    items.forEach(([m, B, prop]) => { gl.uniform1f(U.prop, prop); draw(m, B); });
  }
  function loop(now) {
    raf = 0; if (gone) return; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (state.playing) clock += dt; if (state.spin && state.playing) yaw += dt * .35;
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
