// De bewegingen voor thuis: een rij houdingen per oefening. Zie sequence() in figure.js voor de betekenis van de getallen.
// Voeten en handen die steunen staan vast op hun plek; de test meet of er niets door de vloer zakt of verschuift.
import { MOVES, sequence, mirror, pair } from "./figure.js";

const rad = (d) => (d * Math.PI) / 180, sin = (d) => Math.sin(rad(d)), cos = (d) => Math.cos(rad(d)), mix = (a, b, t) => a + (b - a) * t;
const FRONT = [.45, .1], SIDE = [-1.25, .1], ANGLE = [-.75, .12], LOW = [-1.1, .3], HIGH = [-.8, .42];

// ---------- bouwstenen ----------
/** Voet plat op de vloer. */
const flat = (x, z = 0, yaw = 6, y = 0) => ({ foot: [x, .085 + y, z], yaw });
/** Op de bal van je voet, hak omhoog. z is de plek van de bal. */
const toe = (x, z, pitch, y = 0, yaw = 0) => ({ foot: [x, y + Math.max(.027 + .058 * cos(pitch) + .125 * sin(pitch), .014 + .059 * cos(pitch) + .158 * sin(pitch)), z + .058 * sin(pitch) - .125 * cos(pitch)], yaw, pitch });
/** Steil op je tenen, zoals bij opdrukken; z is de punt van je voet. */
const tip = (x, z, pitch, y = 0) => ({ foot: [x, y + .014 + .059 * cos(pitch) + .158 * sin(pitch), z + .059 * sin(pitch) - .158 * cos(pitch)], yaw: 0, pitch, pole: [0, -sin(pitch), cos(pitch)] });
/** Op je hak, tenen omhoog. */
const heel = (x, z, pitch = -25, y = 0) => ({ foot: [x, y + .037 + .046 * cos(pitch) + .035 * -sin(pitch), z + .046 * sin(pitch) + .035 * cos(pitch)], yaw: 0, pitch });
const palm = (x, z, y = 0, dir = [0, 0, 1], pole = [.7, .1, -.7]) => ({ palm: [x, y, z], dir, down: [0, -1, 0], pole });
const HANG = { flex: 4, abd: 9, turn: 0, bend: 12 }, HIPS = { on: [.2, 1.0, .055], pole: [1, 0, -.6] }, CROSS = [{ on: [-.1, 1.36, .15], pole: [.6, -1, .3] }, { on: [.1, 1.33, .16], pole: [-.6, -1, .3] }], FORWARD = { flex: 88, abd: 4, turn: 0, bend: 8 };
/** Staan: bekkenhoogte y, romp voorover, en je gewicht boven je voeten. */
const stand = (y, lean, legs, arms, more = {}) => ({ at: [0, y, .045 - .36 * sin(lean) - .02], lean, nod: -lean * .5, legs, arms, ...more });
/** Lijf als een plank vanaf de bal van je voet; h is de hoogte van je schouders. */
function board(h, { z = -.85, y = 0, x = .09, bend = 0 } = {}) {
  let a = 0, b = 130; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (y + .014 + 1.424 * cos(m) + .153 * sin(m) > h) a = m; else b = m; }
  return { lean: a, at: [0, y + .014 + .944 * cos(a) + .148 * sin(a) + bend, z + .944 * sin(a) - .148 * cos(a)], legs: tip(x, z, a, y), nod: -8, shoulder: z + 1.424 * sin(a) - .153 * cos(a) };
}
const PRESS = .572; // schouderhoogte met rechte armen
/** Op handen en knieën. */
const quad = (more = {}) => ({ at: [0, .487, -.22], lean: 79, nod: -20, arms: palm(.17, .26, 0, [0, 0, 1], [.3, 0, -1]), legs: { flex: 79, abd: 0, turn: 0, knee: 87, point: 80 }, ...more });
/** Op je rug, knieën gebogen, voeten plat. up: hoe ver je heup omhoog is (0 tot 1). */
const LIE = [0, 1.4, -.115];
const bridge = (up, legs, more = {}) => ({ pin: [LIE, [0, .005, -.42]], lean: -90 - 27 * up, curl: 5 * up, nod: 26 * up, arms: palm(.33, .0, 0, [.1, 0, 1], [1, .1, 0]), legs: pair(legs).map((l) => (l.foot ? { ...l, pole: [0, 1, .15] } : l)), ...more });
const supine = (more = {}) => ({ at: [0, .125, 0], lean: -90, nod: 4, arms: palm(.33, .02, 0, [.1, 0, 1], [1, .1, 0]), ...more });
const prone = (more = {}) => ({ at: [0, .108, -.05], lean: 90, nod: -4, legs: { flex: 0, abd: 5, turn: 0, knee: 2, point: 72 }, ...more });
/** Op je linkerzij. */
const lying = (more = {}) => ({ at: [0, .172, 0], lean: -83, spin: 90, ...more, tilt: 6 });
const between = (a, b) => a.map((v, i) => (v + b[i]) / 2), hands = (dy = 0, dz = 0) => (j) => { const m = between(j.hand[0], j.hand[1]); return [m[0], m[1] + dy, m[2] + dz]; };
const holdIt = (k, sec = 6, other = null) => [[k, .8, sec], ...(other ? [[other, 1, 1]] : [])];
const MAT = ["mat", [0, 0, 0]];
const M = {};

// ---------- bovenbenen voor ----------
const sq = (k, { x = .165, yaw = 20, low = .49, lean = 40, arms } = {}) => ({ ...stand(mix(.95, low, k), mix(4, lean, k), flat(x, 0, yaw), arms || { flex: mix(15, 88 - lean * .0, k), abd: 4, turn: 0, bend: 8 }) });
M.airSquat = sequence({ view: ANGLE, steps: [[sq(0), 1.3, .5], [sq(1), 1.9, .3]] });
M.pauseSquat = sequence({ view: ANGLE, steps: [[sq(0), 1.3, .5], [sq(1), 2, 3]] });
M.narrowSquat = sequence({ view: ANGLE, steps: [[sq(0, { x: .075, yaw: 5 }), 1.3, .5], [sq(1, { x: .075, yaw: 5, low: .57, lean: 42 }), 1.9, .3]] });
M.wideSquat = sequence({ view: [-.35, .1], steps: [[sq(0, { x: .37, yaw: 42, arms: CROSS }), 1.3, .5], [sq(1, { x: .37, yaw: 42, low: .55, lean: 20, arms: CROSS }), 1.9, .4]] });
M.wideSquat.steps[0][0].at = [0, .885, .02];
{ const top = { at: [0, .962, 0], lean: 3, arms: HIPS, legs: [flat(.1, 0), flat(-.1, 0)] }, half = { at: [0, .8, -.16], lean: 6, arms: HIPS, legs: [flat(.1, 0), toe(-.1, -.5, 40, .06)] }, low = { at: [0, .53, -.33], lean: 10, arms: HIPS, legs: [flat(.1, 0), tip(-.1, -.76, 58)] };
  M.backLunge = sequence({ view: SIDE, still: 2, steps: [[top, .7, .4], [half, .6, 0], [low, .9, .3], [half, .7, 0], [top, .6, .3], [mirror(half), .6, 0], [mirror(low), .9, .3], [mirror(half), .7, 0]] }); }
{ const legs = [flat(.1, .3), { foot: [-.1, .5, -.55], yaw: 0, pitch: 172, pole: [0, -1, .35] }], k = (y, z, lean) => ({ at: [0, y, z], lean, nod: -lean * .5, arms: HIPS, legs });
  M.splitSquat = sequence({ view: SIDE, gear: [["couch", [0, 0, -.86]]], steps: [[k(.88, .08, 8), 1.4, .4], [k(.6, .0, 16), 1.9, .3]] }); }
{ const legs = flat(.1, .42, 4); M.wallSit = sequence({ view: SIDE, gear: [["wall", [0, 0, -.128]]], steps: [[{ at: [0, .8, 0], lean: 0, arms: HANG, legs }, 1.5, .5], [{ at: [0, .535, 0], lean: 0, arms: { flex: 24, abd: 4, bend: 62 }, legs }, 1.8, 7]] }); }

// ---------- billen ----------
const PLANTED = flat(.12, .33, 4);
M.gluteBridge = sequence({ view: LOW, gear: [MAT], steps: [[bridge(0, PLANTED), 1.3, .4], [bridge(1, PLANTED), 1.2, 1]] });
{ const up = { flex: 4, abd: 0, turn: 0, knee: 4, point: 5 }, a = [flat(.1, .33, 2), { ...up, flex: 40 }], b = [flat(.1, .33, 2), { ...up, flex: 10 }]; M.singleBridge = sequence({ view: LOW, gear: [MAT], steps: [[bridge(.05, a), 1.3, .4], [bridge(1, b), 1.2, 1]] }); }
{ const k = (lean, nod, y = .425) => ({ pin: [[0, 1.33, -.11], [0, y, .02]], lean, nod, arms: { on: [.15, 1.0, .11], pole: [1, -.4, -.3] }, legs: flat(.13, .8, 6) }); M.hipThrust = sequence({ view: SIDE, gear: [["couch", [0, 0, -.33]]], steps: [[k(-56, 18), 1.4, .3], [k(-90, 22), 1.2, 1]] }); }
const PILLOW = { flex: 172, abd: 13, turn: 0, bend: 25 }, FRONTHAND = { palm: [.3, 0, -.4], dir: [0, 0, -1], down: [0, -1, 0], pole: [0, 1, .3] };
{ const k = (open) => lying({ nod: 5, tilt: 2, arms: [PILLOW, FRONTHAND], legs: [{ flex: 48, abd: -8, turn: 0, knee: 88, point: 5 }, { flex: 48, abd: 1 + 28 * open, turn: 38 * open, knee: 88, point: 5 }] }); M.clam = sequence({ view: [-.3, .35], gear: [["mat", [0, 0, 0]]], steps: [[k(0), 1.4, .4], [k(1), 1.1, .5]] }); }
{ const k = (abd) => lying({ nod: 0, tilt: 2, arms: [PILLOW, FRONTHAND], legs: [{ flex: 28, abd: -8, turn: 0, knee: 50, point: 10 }, { flex: -3, abd: abd + 6, turn: -6, knee: 3, point: 0 }] }); M.sideLegRaise = sequence({ view: [-.6, .3], gear: [MAT], steps: [[k(-3), 1.5, .3], [k(34), 1.2, .6]] }); }
{ const leg = { flex: 79, abd: 0, turn: 0, knee: 87, point: 80 }, k = (abd) => quad({ arms: [palm(.17, .26, 0, [0, 0, 1], [.3, 0, -1]), palm(-.17, .26, 0, [0, 0, 1], [-.3, 0, -1])], legs: [leg, { ...leg, abd, knee: 87 + abd * .3, point: 80 }] }); M.kneeRaise = sequence({ view: [-2.45, .25], gear: [MAT], steps: [[k(0), 1.4, .3], [k(46), 1.1, .6]] }); }
{ const legs = (x) => [flat(x, 0, 14), flat(-.12, 0, 6)], a = { at: [0, .962, 0], lean: 3, arms: HIPS, legs: legs(.12) }, b = { at: [.4, .665, -.2], lean: 36, nod: -16, arms: { on: [.05, 1.32, .27], pole: [1, -.6, 0] }, legs: legs(.63) }, over = { ...a, at: [.17, .9, -.03], legs: [{ foot: [.38, .15, 0], yaw: 14 }, flat(-.12, 0, 6)] };
  a.arms = b.arms; over.arms = b.arms; M.sideLunge = sequence({ view: [.1, .12], still: 2, steps: [[a, .5, .5], [over, .5, 0], [b, .9, .3], [over, .8, 0]] }); }

// ---------- bovenbenen achter ----------
{ const legs = heel(.11, .62, -22); M.heelBridge = sequence({ view: LOW, gear: [MAT], steps: [[bridge(0, legs), 1.3, .4], [bridge(.72, legs), 1.2, 1]] }); }
{ const at = (l, r, up = 0) => (k) => bridge(k, [heel(.11, l, -15), heel(-.11, r, -15)].map((f, i) => (up === i + 1 ? { ...f, foot: [f.foot[0], f.foot[1] + .04, f.foot[2]] } : f))), s = [[at(.34, .34)(1), .6, .5]], z = [.34, .46, .58, .7], h = [1, .9, .78, .64];
  for (let i = 1; i < 4; i++) { s.push([at((z[i] + z[i - 1]) / 2, z[i - 1], 1)(mix(h[i - 1], h[i], .3)), .25, 0], [at(z[i], z[i - 1])(mix(h[i - 1], h[i], .5)), .25, .1], [at(z[i], (z[i] + z[i - 1]) / 2, 2)(mix(h[i - 1], h[i], .8)), .25, 0], [at(z[i], z[i])(h[i]), .25, i === 3 ? .5 : .1]); }
  for (let i = 2; i >= 0; i--) { s.push([at((z[i] + z[i + 1]) / 2, z[i + 1], 1)(mix(h[i + 1], h[i], .3)), .25, 0], [at(z[i], z[i + 1])(mix(h[i + 1], h[i], .5)), .25, .1], [at(z[i], (z[i] + z[i + 1]) / 2, 2)(mix(h[i + 1], h[i], .8)), .25, 0]); if (i) s.push([at(z[i], z[i])(h[i]), .25, .1]); }
  M.bridgeWalk = sequence({ view: LOW, gear: [MAT], still: 12, steps: s }); }
{ const k = (z, up) => bridge(up, heel(.1, z, -15, .01)); M.heelSlide = sequence({ view: LOW, gear: [["towel", (j) => [0, 0, (j.ankle[0][2] + j.ankle[1][2]) / 2 + .02]]], steps: [[k(.36, 1), 1.6, .4], [k(.72, .58), 2.2, .3]] }); }
{ const k = (lean, z, y) => ({ at: [0, y, z], lean, nod: -lean * .3, arms: CROSS, legs: flat(.11, 0, 4) }); M.goodMorning = sequence({ view: SIDE, steps: [[k(3, 0, .962), 1.4, .4], [k(72, -.2, .87), 2, .3]] }); }
{ const k = (lean, z, y) => ({ at: [.05, y, z], lean, nod: -lean * .3, arms: { flex: lean, abd: 5, bend: 6 }, legs: [flat(.08, 0, 2), { flex: 0, abd: 0, turn: 0, knee: mix(52, 8, lean / 78), point: 15 }] }); M.singleHinge = sequence({ view: SIDE, steps: [[k(4, .0, .94), 1.5, .5], [k(78, -.09, .87), 2.1, .4]] }); }

// ---------- kuiten ----------
const WALL = (z) => [["wall", [0, 0, z], 180]], TOUCH = (z, y = 1.24, x = .2) => ({ palm: [x, y, z], dir: [0, 1, 0], down: [0, 0, 1], pole: [.5, -1, -.2] });
{ const k = (p) => ({ at: [0, toe(.1, .12, p).foot[1] + .882, .0], lean: 2, arms: TOUCH(.46), legs: toe(.1, .12, p) }); M.calfRaise = sequence({ view: SIDE, gear: WALL(.46), steps: [[k(0), 1.6, .3], [k(42), 1, .8]] }); }
{ const k = (p) => ({ at: [.06, toe(.08, .12, p).foot[1] + .882, .0], lean: 2, arms: TOUCH(.46), legs: [toe(.08, .12, p), { flex: 12, abd: 0, turn: 0, knee: 75, point: 30 }] }); M.singleCalf = sequence({ view: SIDE, gear: WALL(.46), steps: [[k(0), 1.6, .3], [k(42), 1, .8]] }); }
{ const k = (p) => ({ at: [0, toe(.1, .12, p).foot[1] + .725, -.13], lean: 12, nod: -8, arms: TOUCH(.42, 1.15), legs: toe(.1, .12, p) }); M.bentCalf = sequence({ view: SIDE, gear: WALL(.42), steps: [[k(0), 1.6, .3], [k(36), 1, .8]] }); }
{ const arms = { flex: 10, abd: 14, bend: 75 }, k = (y, l) => ({ at: [0, y, .02], lean: 4, arms, legs: l }); M.ankleHop = sequence({ view: ANGLE, still: 2, steps: [[k(.93, toe(.09, .1, 14)), .16, .06], [k(.985, toe(.09, .1, 48)), .13, 0], [k(1.04, toe(.09, .1, 42, .055)), .16, .02], [k(.985, toe(.09, .1, 48)), .15, 0]] }); }

// ---------- borst ----------
const pushUp = (x, { h = .2, y = 0, dir = [0, 0, 1], pole = [.75, .3, -.75], times = [1.2, .4, 1.8, .2], dz = 0 } = {}) => { const top = board(.034 + Math.sqrt(.538 ** 2 - (x - .185) ** 2), { y }), low = board(h, { y }), z = top.shoulder + dz; return [[{ ...top, arms: palm(x, z, 0, dir, pole) }, times[0], times[1]], [{ ...low, nod: -12, arms: palm(x, z, 0, dir, pole) }, times[2], times[3]]]; };
M.pushUp = sequence({ view: ANGLE, steps: pushUp(.26) });
M.widePushUp = sequence({ view: [-.5, .2], steps: pushUp(.38, { h: .235, dir: [.25, 0, 1], pole: [1, .6, -.45] }) });
M.slowPushUp = sequence({ view: ANGLE, steps: pushUp(.26, { times: [1.4, .4, 4, .4] }) });
M.feetUpPushUp = sequence({ view: SIDE, gear: [["couch", [0, 0, -1.03], 0]], steps: pushUp(.26, { y: .42, h: .22 }) });
/** Als een plank vanaf je knieën, met je schouders op hoogte h. */
const kneel = (h) => { const k = (lean) => { const R = (y, z) => [y * cos(lean) - z * sin(lean), y * sin(lean) + z * cos(lean)], [py, pz] = R(.47, -.005), [sy, sz] = R(.95, -.01); return { sy: .06 + sy, sz: -.55 + sz, key: { at: [0, .06 + py, -.55 + pz], lean, nod: -8, legs: { flex: 0, abd: 0, turn: 0, knee: 92 - lean + 4, point: 62 } } }; }; let a = 20, b = 100; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (k(m).sy > h) a = m; else b = m; } return k(a); };
{ const t = kneel(PRESS - .003), l = kneel(.2), arms = palm(.26, t.sz, 0, [0, 0, 1], [.75, .3, -.75]);
  M.kneePushUp = sequence({ view: ANGLE, gear: [["mat", [0, 0, -.6]]], steps: [[{ ...t.key, arms }, 1.2, .4], [{ ...l.key, nod: -12, arms }, 1.8, .2]] }); }
{ const t = board(1.235, { z: -.62 }), l = board(1.02, { z: -.62 }), arms = { palm: [.24, .9, .63], dir: [0, 0, 1], down: [0, -1, 0], pole: [.75, -.4, -.6] }; M.counterPushUp = sequence({ view: SIDE, gear: [["counter", [0, 0, .56]]], steps: [[{ ...t, arms }, 1.2, .4], [{ ...l, arms }, 1.8, .2]] }); }

// ---------- rug ----------
M.superman = sequence({ view: SIDE, gear: [MAT], steps: [[prone({ arms: { flex: 174, abd: 8, bend: 4 } }), 1.3, .5], [prone({ lean: 89, curl: -10, nod: 2, arms: { flex: 176, abd: 8, bend: 4 }, legs: { flex: -9, abd: 5, turn: 0, knee: 3, point: 72 } }), 1.2, 1.6]] });
{ const k = (abd) => prone({ curl: -8, nod: -2, arms: { flex: 0, abd, turn: 0, bend: 4, back: 4 } }); M.snowAngel = sequence({ view: [-.6, .62], gear: [MAT], steps: [[k(166), 1.8, .3], [k(12), 1.8, .3]] }); }
{ const rest = (a) => prone({ curl: -2, nod: -4, arms: { ...a, back: 0 } }), up = (a) => prone({ curl: -9, nod: 0, arms: { ...a, back: 12 } }), Y = { flex: 0, abd: 148, turn: 88, bend: 3 }, T = { flex: 0, abd: 92, turn: 88, bend: 3 }, W = { flex: 0, abd: 62, turn: 88, bend: 98 }; M.ytw = sequence({ view: [-.6, .62], gear: [MAT], steps: [[rest(Y), 1, .2], [up(Y), .8, .8], [rest(T), 1, .2], [up(T), .8, .8], [rest(W), 1, .2], [up(W), .8, .8]] }); }
const lean = 58, rowBase = { at: [0, .84, -.2], lean, nod: -20 };
{ const k = (bend, back) => ({ ...rowBase, arms: { flex: back, abd: 0, turn: -8, bend }, legs: flat(.13, 0, 6) }); M.packRow = sequence({ view: SIDE, gear: [["pack", hands(-.02)]], steps: [[k(4, lean), 1.6, .4], [k(88, lean - 72), 1, .6]] }); }
{ const L = 72, k = (bend, flex) => ({ at: [0, .8, -.22], lean: L, nod: -24, arms: [palm(.17, .34, .45, [0, 0, 1], [.4, .2, -1]), { flex, abd: 3, turn: 0, bend }], legs: [flat(.12, .1, 4), flat(-.15, -.28, 6)] }); M.oneArmRow = sequence({ view: [-1.9, .12], gear: [["chair", [.12, 0, .45], 180], ["pack", (j) => [j.hand[1][0], j.hand[1][1] - .02, j.hand[1][2]]]], steps: [[k(4, L), 1.6, .4], [k(92, L - 76), 1, .6]] }); }
{ const k = (z, pole) => prone({ at: [0, .115, z], curl: -6, nod: -6, arms: palm(.2, .72, .01, [0, 0, 1], pole) }); M.towelPull = sequence({ view: LOW, gear: [["towel", (j) => [0, 0, j.pelvis[2] + .1]]], steps: [[k(-.36, [1, .35, .1]), 1.6, .4], [k(.04, [1, .7, -.5]), 1.7, .5]] }); }

// ---------- schouders ----------
{ const a = [0, 0, .5], k = (y, z, L, nod) => ({ pin: [[0, 1.45, -.005], [0, y, z]], lean: L, nod, legs: toe(.12, -.58, 38), arms: palm(.22, .5, 0, [0, 0, 1], [.8, .2, -.4]) }); M.pikePushUp = sequence({ view: SIDE, steps: [[k(.49, .2, 133, 10), 1.3, .4], [k(.345, .27, 137, 24), 1.8, .2]] }); }
{ const b = board(PRESS, { x: .2 }), base = palm(.2, b.shoulder), tapL = { palm: [-.15, .47, b.shoulder + .03], dir: [-1, .15, .1], down: [-.3, 1, .1], pole: [.6, -.8, .2] }, air = { palm: [.1, .22, b.shoulder + .06], dir: [-.6, .2, .8], down: [-.2, -.5, .3], pole: [.8, -.2, -.3] }, R = pair(base)[1], hold = { ...b, arms: [base, R] }, t1 = { ...b, at: [-.03, b.at[1], b.at[2]], arms: [tapL, R] }, m1 = { ...t1, arms: [air, R] };
  M.shoulderTap = sequence({ view: [-.35, .2], still: 2, steps: [[hold, .3, .3], [m1, .3, 0], [t1, .35, .3], [m1, .3, 0], [hold, .3, .3], [mirror(m1), .3, 0], [mirror(t1), .35, .3], [mirror(m1), .3, 0]] }); }
{ const k = (y, z, L) => ({ at: [0, .962, 0], lean: L, legs: flat(.13, 0, 8), arms: { hand: [.13, y, z], pole: [.7, -.8, .35] } }); M.packPress = sequence({ view: ANGLE, room: .1, gear: [["pack", (j) => { const m = between(...j.hand); return [m[0], m[1] + .2, m[2]]; }]], steps: [[k(1.33, .24, -2), 1.7, .4], [k(1.62, .2, -2), .6, 0], [k(1.99, .05, 0), .8, .4], [k(1.62, .2, -2), .8, 0]] }); }
{ const k = (turn) => lying({ tilt: 2, arms: [PILLOW, { flex: 0, abd: 6, turn, bend: 90 }], legs: [{ flex: 32, abd: -10, turn: 0, knee: 60, point: 10 }, { flex: 32, abd: -4, turn: 0, knee: 60, point: 10 }] }); M.sideRotation = sequence({ view: [.85, .3], gear: [MAT, ["bottle", (j, m) => { const R = m[7][0]; return [[R[2], R[1], R[0].map((v) => -v)], j.hand[1]]; }]], steps: [[k(-42), 2, .3], [k(48), 1.4, .6]] }); }
{ const k = (abd, turn, bend) => ({ at: [0, .925, 0], lean: 0, legs: flat(.12, .13, 6), arms: { flex: 0, abd, turn, bend } }); M.wallAngel = sequence({ view: [.35, .1], gear: [["wall", [0, 0, -.13]]], steps: [[k(76, 90, 92), 1.8, .5], [k(152, 90, 28), 1.8, .5]] }); }

// ---------- armen ----------
M.closePushUp = sequence({ view: ANGLE, steps: pushUp(.13, { h: .22, dir: [-.12, 0, 1], pole: [.22, .5, -1], dz: -.02 }) });
{ const t = board(1.15, { z: -.7 }), l = board(.9, { z: -.7 }), arms = { palm: [.13, .9, .7], dir: [0, 0, 1], down: [0, -1, 0], pole: [.1, -1, .15] }; M.counterTriceps = sequence({ view: SIDE, gear: [["counter", [0, 0, .63]]], steps: [[{ ...t, arms }, 1.2, .4], [{ ...l, nod: 8, arms }, 1.8, .2]] }); }
{ const k = (bend, flex) => ({ at: [0, .962, 0], lean: 0, legs: flat(.12, 0, 8), arms: { flex, abd: -3, turn: -8, bend } }); M.packCurl = sequence({ view: ANGLE, gear: [["pack", hands(-.02)]], steps: [[k(12, 6), 1.8, .3], [k(125, 14), 1.2, .5]] }); }
{ const k = (x) => ({ at: [0, .94, 0], lean: 2, legs: flat(.13, 0, 8), arms: { hand: [x, 1.24, .34], pole: [1, -.35, -.3] } }); M.towelHold = sequence({ view: [-.4, .1], gear: [["strap", (j) => [[[Math.abs(j.hand[0][0] - j.hand[1][0]) / 2 + .05, 0, 0], [0, 1, 0], [0, 0, 1]], between(...j.hand)]]], steps: [[k(.12), .8, .5], [k(.17), .8, 5]] }); }

// ---------- buik en romp ----------
const forearm = (z, x = .17) => ({ hand: [x, .045, z + .32], pole: [.15, -1, -.1] });
{ const b = board(.335, { x: .08 }); M.plank = sequence({ view: SIDE, steps: [[{ ...b, nod: -4, arms: forearm(b.shoulder) }, 1.5, 2], [{ ...b, curl: 1.5, nod: -4, arms: forearm(b.shoulder) }, 1.5, 2]] }); }
{ const phi = 15.8, k = (at, lean, tilt) => ({ at, lean, spin: 90, tilt, nod: 0, arms: [{ hand: [.33, .045, -.66], pole: [-.1, -1, 0] }, { on: [-.2, 1.02, .02], pole: [-1, .2, -.4] }], legs: [{ flex: 0, abd: -5, turn: 0, knee: 2, point: 0 }, { flex: 0, abd: -4, turn: 0, knee: 2, point: 0 }] }); M.sidePlank = sequence({ view: [.9, .14], still: 0, steps: [[k([0, .385, -.1], -90 + phi, 0), 1.2, 5], [k([0, .37, -.1], -90 + phi - .8, 0), 1, .5]] }); }
{ const arm = { flex: 90, abd: 0, bend: 4 }, leg = { flex: 90, abd: 0, turn: 0, knee: 90, point: 0 }, k0 = supine({ arms: [arm, arm], legs: [leg, leg] }), k1 = supine({ arms: [{ ...arm, flex: 168 }, arm], legs: [leg, { ...leg, flex: 12, knee: 6 }] }); M.deadBug = sequence({ view: LOW, gear: [MAT], steps: [[k0, 1.1, .3], [k1, 1.4, .4], [k0, 1.1, .3], [mirror(k1), 1.4, .4]] }); }
{ const leg = { flex: 79, abd: 0, turn: 0, knee: 87, point: 80 }, P = palm(.17, .26, 0, [0, 0, 1], [.3, 0, -1]), R = pair(P)[1], k0 = quad({ arms: [P, R], legs: [leg, leg] }), k1 = quad({ arms: [{ palm: [.2, .6, .86], dir: [0, .05, 1], down: [-.6, -.8, 0], pole: [.6, -1, 0] }, R], legs: [leg, { flex: 0, abd: 0, turn: 0, knee: 3, point: 0 }] }), m = quad({ arms: [{ palm: [.19, .2, .56], dir: [0, .1, 1], down: [-.2, -1, 0], pole: [.6, -.6, -.6] }, R], legs: [leg, { flex: 62, abd: 0, turn: 0, knee: 100, point: 80 }] });
  M.birdDog = sequence({ view: SIDE, gear: [MAT], still: 2, steps: [[k0, .6, .3], [m, .6, 0], [k1, .8, 1], [m, .6, 0], [k0, .6, .3], [mirror(m), .6, 0], [mirror(k1), .8, 1], [mirror(m), .6, 0]] }); }
M.hollow = sequence({ view: SIDE, gear: [MAT], steps: [[supine({ arms: { flex: 160, abd: 4, bend: 4 }, legs: { flex: 6, abd: 0, turn: 0, knee: 3, point: 40 } }), 1.2, .6], [supine({ lean: -88, curl: 16, nod: 12, at: [0, .127, 0], arms: { flex: 162, abd: 4, bend: 4 }, legs: { flex: 19, abd: 0, turn: 0, knee: 3, point: 40 } }), 1.2, 5]] });
{ const b = board(PRESS, { x: .1 }), arms = palm(.2, b.shoulder), F = tip(-.1, -.85, b.lean), k0 = { ...b, arms }, k1 = { ...k0, legs: [toe(.1, -.12, 46, .06), F] }, m = { ...k0, legs: [tip(.1, -.6, 78, .19), F] };
  M.climber = sequence({ view: SIDE, still: 0, steps: [[k1, .26, .2], [m, .2, 0], [k0, .22, .06], [mirror(m), .2, 0], [mirror(k1), .26, .2], [mirror(m), .2, 0], [k0, .22, .06], [m, .2, 0]] }); }
{ const arms = { on: [.1, 1.62, -.1], pole: [1, .15, -.25] }, k = supine({ lean: -88, curl: 24, twist: -26, nod: 14, arms, legs: [{ flex: 32, abd: 0, turn: 0, knee: 8, point: 20 }, { flex: 100, abd: 0, turn: 0, knee: 108, point: 10 }] }); M.bicycle = sequence({ view: [-1, .3], gear: [MAT], still: 0, steps: [[k, 1, .3], [mirror(k), 1, .3]] }); }
{ const k = (a, curl, flex, knee) => ({ pin: [[0, 1.36, -.115], [0, .003, -.4]], lean: -90 - a, curl, nod: 4 + a * .4, arms: palm(.33, .02, 0, [.1, 0, 1], [1, .1, 0]), legs: { flex, abd: 0, turn: 0, knee, point: 10 } }); M.reverseCrunch = sequence({ view: SIDE, gear: [MAT], steps: [[k(0, 0, 88, 92), 1.7, .3], [k(26, 24, 118, 112), 1.1, .5]] }); }
{ const k = (y, l) => ({ at: [0, y, -.1], lean: l, spin: 90, arms: [{ hand: [.33, .06, -.6], pole: [-.1, -1, 0] }, { on: [-.2, 1.02, .02], pole: [-1, .2, -.4] }], legs: [{ flex: 34, abd: 12, turn: 0, knee: 88, point: 10 }, { flex: 6, abd: -17, turn: 0, knee: 84, point: 5 }] }); M.shortCopenhagen = sequence({ view: [.9, .16], gear: [["stool", [-.12, 0, .47], 90]], still: 0, steps: [[k(.525, -90), 1.2, 5], [k(.505, -89), 1, .5]] }); }

// ---------- hele lijf ----------
{ const S = .2, arms = { flex: 8, abd: 10, bend: 40 }, k = (at, lean, l, r, a = arms) => ({ at, lean, nod: -lean * .4, arms: a, legs: [l, r] }), F = flat(.1, .36, 4, S);
  M.stepUp = sequence({ view: SIDE, gear: [["step", [0, 0, .32]]], still: 1, steps: [[k([0, .93, -.02], 4, flat(.1, 0, 4), flat(-.1, 0, 4)), .7, .4], [k([.02, .9, .1], 14, F, toe(-.1, .1, 18)), .8, .1], [k([.05, 1.1, .32], 8, F, { foot: [-.1, .33, .1], yaw: 0, pitch: 30 }), .9, 0], [k([0, 1.14, .36], 3, F, flat(-.1, .36, 4, S)), .5, .5], [k([.05, 1.1, .32], 8, F, { foot: [-.1, .33, .1], yaw: 0, pitch: 30 }), .6, 0], [k([.02, .9, .1], 14, F, toe(-.1, .1, 18)), .9, .1]] }); }
{ const land = { at: [.36, .76, -.13], lean: 34, nod: -16, twist: 14, arms: [{ flex: -22, abd: 14, bend: 60 }, { flex: 48, abd: 6, bend: 70 }], legs: [flat(.42, 0, 6), { foot: [.12, .27, -.42], yaw: 0, pitch: 50, pole: [-.2, -.3, 1] }] }, air = { at: [0, .95, -.05], lean: 20, nod: -10, arms: { flex: 16, abd: 22, bend: 60 }, legs: [toe(.3, .02, 34, .07), toe(-.3, .02, 34, .07)] };
  M.skater = sequence({ view: [.15, .12], still: 0, steps: [[land, .38, .45], [air, .34, 0], [mirror(land), .38, .45], [air, .34, 0]] }); }
{ const k = (at, lean, legs, arms) => ({ at, lean, nod: -lean * .5, legs, arms }); M.jumpSquat = sequence({ view: ANGLE, still: 1, steps: [[k([0, .962, 0], 3, flat(.15, 0, 14), HANG), .5, .4], [k([0, .62, -.2], 38, flat(.15, 0, 14), { flex: -10, abd: 10, bend: 30 }), .8, .1], [k([0, 1.0, .02], 6, toe(.15, .12, 48, 0, 14), { flex: 60, abd: 10, bend: 40 }), .24, 0], [k([0, 1.17, .02], 3, toe(.15, .1, 46, .17, 14), { flex: 80, abd: 10, bend: 40 }), .22, .04], [k([0, .97, 0], 8, toe(.15, .12, 34, 0, 14), { flex: 40, abd: 10, bend: 40 }), .22, 0], [k([0, .7, -.15], 30, flat(.15, 0, 14), { flex: 10, abd: 10, bend: 30 }), .3, .25]] }); }

export const HOME_MOVES = M;
Object.assign(MOVES, M);
export { flat, toe, tip, heel, palm, stand, supine, prone, lying, quad, bridge, kneel, forearm, between, hands, HANG, HIPS, CROSS, PILLOW, FRONTHAND, SIDE, ANGLE, LOW, MAT, TOUCH, WALL, board, PRESS };
