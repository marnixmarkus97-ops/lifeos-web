// De rekhoudingen en losmakers. Zelfde opzet als home-moves.js. Een rekhouding heeft een beginstand en de houding die je vasthoudt; de andere kant is het spiegelbeeld.
import { MOVES, sequence, mirror, pair } from "./figure.js";
import { flat, toe, tip, palm, stand, supine, lying, quad, HANG, HIPS, SIDE, ANGLE, LOW, MAT, TOUCH, WALL, board, PRESS } from "./home-moves.js";

const S = {}, between = (a, b) => a.map((v, i) => (v + b[i]) / 2), CHAIR = (z, turn = 0) => ["chair", [0, 0, z], turn];
/** Erheen en vasthouden. Zonder one doe je hem links en rechts; het scherm spiegelt dan het beeld. */
const hold = (from, to, o = {}) => Object.assign(sequence({ steps: [[from, 1.6, .5], [to, 2.2, 7]], ...o }), { sides: !o.one });
/** Een band of handdoek van hand naar voet. */
const strap = (f) => ["line", (j) => { const [a, b] = f(j), d = b.map((v, i) => v - a[i]), L = Math.hypot(...d) || 1, y = d.map((v) => v / L), x = Math.abs(y[1]) > .9 ? [1, 0, 0] : [y[2], 0, -y[0]], l = Math.hypot(...x), X = x.map((v) => v / l), Z = [X[1] * y[2] - X[2] * y[1], X[2] * y[0] - X[0] * y[2], X[0] * y[1] - X[1] * y[0]]; return [[X, y.map((v) => v * L / 2), Z], between(a, b)]; }];

// ---------- kuiten ----------
const lean = (y, z, l, legs, hands = 1.2) => ({ at: [0, y, z], lean: l, nod: -l * .4, arms: TOUCH(.62, hands, .19), legs });
S.calfWall = hold(lean(.93, .06, 6, [flat(.09, .2, 0), flat(-.09, -.12, 0)]), lean(.8, .08, 14, [flat(.09, .3, 0), flat(-.09, -.46, 0)]), { view: SIDE, gear: WALL(.62) });
S.soleusWall = hold(lean(.93, .06, 6, [flat(.09, .2, 0), flat(-.09, -.02, 0)]), lean(.76, -.05, 10, [flat(.09, .26, 0), flat(-.09, -.12, 0)]), { view: SIDE, gear: WALL(.62) });
const SEAT = (l, more = {}) => ({ at: [0, .13, 0], lean: l, nod: -l * .3, ...more });
{ const legs = [{ foot: [.09, .085, .82], yaw: 0, pitch: -80, pole: [0, 1, 0] }, { ...flat(-.13, .34, 4), pole: [-.1, 1, .2] }], k = (l, z, y, pitch) => SEAT(l, { arms: [{ hand: [.1, y, z], pole: [.4, -1, -.3] }, { hand: [.04, y, z], pole: [-.4, -1, -.3] }], legs: [{ ...legs[0], pitch }, legs[1]] }); S.calfTowel = hold(k(6, .44, .36, -72), k(14, .42, .34, -104), { view: SIDE, gear: [MAT, strap((j) => { return [between(...j.hand), [j.ankle[0][0], .19, j.ankle[0][2] + .03]]; })] }); }
{ const k = (a) => ({ at: [.05, .955, -.02], lean: 2, arms: TOUCH(.44), legs: [flat(.08, 0, 0), { flex: 26, abd: 3 + 2 * Math.cos(a), turn: 12 * Math.cos(a), knee: 46, point: 12 + 26 * Math.sin(a) }] }); S.ankleCircle = sequence({ view: ANGLE, gear: WALL(.44), steps: [0, 1, 2, 3, 4, 5].map((i) => [k((i / 6) * 2 * Math.PI), .3, 0]) }); }

// ---------- bovenbenen achter ----------
{ const legs = (f, k) => [{ flex: f, abd: 0, turn: 0, knee: k, point: -4 }, { foot: [-.12, .085, .42], yaw: 0, pole: [0, 1, .2] }], k = (f, kn, y, z, b) => supine({ arms: { hand: [.09, y, z], pole: [1, -.4, -.3] }, legs: legs(f, kn) }); S.hamLying = hold(k(66, 40, .5, .04), k(80, 6, .56, -.02), { view: SIDE, gear: [MAT, strap((j) => { const s = j.ankle[0][1] > j.ankle[1][1] ? 0 : 1; return [between(...j.hand), [j.ankle[s][0], j.ankle[s][1] + .06, j.ankle[s][2]]]; })] }); }
{ const k = (l, knee) => ({ at: [0, .565, -.02], lean: l, nod: -l * .4, arms: { on: [.12, .93, .22], pole: [.8, -.2, -.8] }, legs: [{ foot: [.1, .088, .66], yaw: 0, pitch: -30, pole: [0, 1, .1] }, flat(-.12, .36, 4)] }); S.hamChair = hold(k(4), k(38), { view: SIDE, gear: [CHAIR(-.08)] }); }
{ const legs = [{ foot: [.09, .085, .82], yaw: 0, pitch: -82, pole: [0, 1, 0] }, { foot: [-.0, .06, .36], point: 25, pole: [-1, .06, .2] }], k = (l, z, y, c) => SEAT(l, { curl: c, arms: { hand: [.1, y, z], pole: [.5, -.6, -.4] }, legs }); S.hamFloor = hold(k(4, .42, .2, 2), k(24, .66, .15, 12), { view: [-.9, .25], gear: [MAT] }); }
S.toeTouch = hold(stand(.962, 4, flat(.09, 0, 2), { hand: [.24, .84, .08], pole: [.6, 0, -1] }), { at: [0, .925, -.09], lean: 98, curl: 26, nod: 16, arms: { hand: [.13, .1, .16], pole: [.6, .2, -.6] }, legs: flat(.09, 0, 2) }, { view: SIDE, one: true });
{ const F = flat(.09, -.62, 2), up = { at: [0, .955, -.62], lean: 4, nod: -2, arms: { palm: [.15, .8, -.36], dir: [0, -1, .2], down: [0, -.2, -1], pole: [.5, 0, -1] }, legs: F }, down = { at: [0, .86, -.72], lean: 118, curl: 20, nod: 14, arms: palm(.17, -.12), legs: F }, b = board(PRESS, { z: -.72 }), mid = { at: [0, .72, -.38], lean: 112, curl: 8, nod: 0, arms: palm(.18, .25), legs: toe(.09, -.52, 22) }, end = { ...b, arms: palm(.19, b.shoulder), legs: tip(.09, -.72, b.lean) }; S.inchworm = sequence({ view: SIDE, still: 2, steps: [[up, 1.4, .4], [down, 1.5, .3], [mid, 1.1, .1], [end, 1.1, .6], [mid, 1.1, .1], [down, 1.1, .3]] }); }

// ---------- bovenbenen voor en heup ----------
{ const k = (f, kn, hx, tilt) => ({ at: [-.05, .96, 0], lean: 2, tilt, arms: [hx, { palm: [-.2, 1.24, .42], dir: [0, 1, 0], down: [0, 0, 1], pole: [-.5, -1, -.2] }], legs: [{ flex: f, abd: 0, turn: 0, knee: kn, point: 40 }, flat(-.08, 0, 2)] }); S.quadStand = hold(k(14, 60, { hand: [.2, .84, -.08], pole: [.4, 0, -1] }, 0), k(0, 146, { hand: [.09, .86, -.22], pole: [.5, .1, -1] }, -5), { view: [1.9, .12], gear: WALL(.42) }); }
{ const k = (f, kn, h) => lying({ arms: [{ flex: 172, abd: 13, turn: 0, bend: 25 }, { hand: h, pole: [-1, .6, 0] }], legs: [{ flex: 62, abd: -8, turn: 0, knee: 88, point: 10 }, { flex: f, abd: 4, turn: 0, knee: kn, point: 45 }] }); S.quadSide = hold(k(28, 84, [-.1, .34, .1]), k(-10, 126, [-.17, .27, .2]), { view: [.9, .3], gear: [MAT] }); }
{ const k = (y, z, l) => ({ at: [0, y, z], lean: l, nod: 0, arms: { on: [.1, .84, .2], pole: [1, -.2, -.6] }, legs: [flat(.1, .36, 4), { foot: [-.1, .08, -.57], point: 78, pole: [0, -1, .35] }] }); const a = k(.505, -.16, 2), b = k(.475, -.02, -4); a.arms = b.arms = [{ hand: [.12, .57, .28], pole: [1, .2, -.4] }, HIPS_R()]; S.hipFlexor = hold(a, b, { view: SIDE, gear: [MAT] }); }
function HIPS_R() { return { on: [-.2, 1.0, .055], pole: [-1, 0, -.6] }; }
{ const back = tip(-.1, -.92, 66), F = flat(.12, .3, 4), a = { at: [0, .43, -.24], lean: 48, nod: -20, arms: [palm(.3, .36), palm(-.16, .34)], legs: [F, back] }, b = { at: [0, .43, -.24], lean: 60, twist: 46, nod: -10, look: 20, arms: [{ palm: [.34, 1.18, .2], dir: [.12, 1, 0], down: [0, 0, 1], pole: [.2, 0, -1] }, palm(-.14, .36)], legs: [F, back] }, m = { ...b, twist: 20, lean: 56, arms: [{ palm: [.56, .7, .3], dir: [.7, .6, .3], down: [0, -.4, 1], pole: [.6, 0, -1] }, palm(-.15, .35)] };
  S.lungeTwist = sequence({ view: [-.9, .22], still: 2, steps: [[a, 1.2, 1], [m, .8, 0], [b, .9, 2], [m, .8, 0]] }); }

// ---------- liezen ----------
{ const k = (l, abd, y) => SEAT(l, { arms: { hand: [.16, y, .2 + l * .006], pole: [.8, .2, -.6] }, legs: { flex: 91.5 + l, abd, turn: 0, knee: 4, point: -5 } }); S.groinStraddle = hold(k(2, 34, .1), k(20, 38, .08), { view: [-.45, .35], one: true, gear: [MAT] }); }
{ const k = (up, l) => SEAT(l, { arms: { hand: [.05, .15, .36], pole: [.8, .3, -.6] }, legs: { foot: [.055, .06, .34], point: 20, pole: [1, up, .25] } }); S.butterfly = hold(k(1.1, 2), k(.2, 8), { view: [-.4, .3], one: true, gear: [MAT] }); }
{ const b = board(PRESS, { x: .1 }), arms = palm(.17, b.shoulder), out = { ...b, arms }, lift = { ...b, at: [0, b.at[1] + .05, b.at[2]], arms, legs: [toe(.24, -.2, 40, .12), b.legs && pair(b.legs)[1]] }, deep = { at: [0, .42, b.at[2]], lean: 70, nod: -22, arms, legs: [flat(.33, b.shoulder - .12, 12), pair(b.legs)[1]] }; S.groiner = sequence({ view: [-.75, .25], still: 2, steps: [[out, .8, .3], [lift, .6, 0], [deep, .7, 1.2], [lift, .6, 0], [out, .7, .3], [mirror(lift), .6, 0], [mirror(deep), .7, 1.2], [mirror(lift), .6, 0]] }); }

// ---------- billen en heup ----------
{ const four = (f) => ({ flex: f, abd: 22, turn: 62, knee: 96, point: 0 }), k = (f, h) => supine({ arms: [{ hand: h[0], pole: [1, 0, -.4] }, { hand: h[1], pole: [-1, 0, -.4] }], legs: [four(f), { flex: f - 6, abd: 0, turn: 0, knee: 96, point: 0 }] }); S.figureFour = hold(k(82, [[.02, .42, .04], [-.2, .42, .04]]), k(104, [[.02, .42, -.08], [-.2, .42, -.08]]), { view: LOW, gear: [MAT] }); }
{ const k = (tw, f, abd) => supine({ twist: 0, look: tw * .8, arms: [{ flex: 0, abd: 88, turn: 0, bend: 4 }, { flex: 0, abd: 88, turn: 0, bend: 4 }], spin: -tw, curl: 0, legs: [{ flex: f, abd, turn: 0, knee: 84, point: 20 }, { flex: tw * .1, abd: 0, turn: 0, knee: 6, point: 20 }] }); const a = k(0, 78, 0), b = k(48, 86, -20); b.twist = 48; b.at = [0, .15, 0]; S.kneeAcross = hold(a, b, { view: [-1, .5], gear: [MAT] }); }
{ const k = (abd, x) => supine({ arms: [{ flex: 0, abd: 80, turn: 0, bend: 4 }, { hand: [x, .5, .1], pole: [-1, -.2, -.4] }], legs: [{ flex: 72, abd, turn: 0, knee: 5, point: -5 }, { flex: 2, abd: 0, turn: 0, knee: 3, point: 20 }] }); S.itBand = hold(k(4, 0), k(-24, -.16), { view: [-.6, .35], gear: [MAT, strap((j) => { const s = j.ankle[0][1] > j.ankle[1][1] ? 0 : 1; return [j.hand[1 - s], [j.ankle[s][0], j.ankle[s][1] + .05, j.ankle[s][2]]]; })] }); }
{ const k = (abd, f) => ({ at: [-.05, .955, 0], lean: 2, arms: TOUCH(.46), legs: [{ flex: f, abd, turn: abd * .3, knee: 80, point: 20 }, flat(-.08, 0, 2)] }); S.hipCircle = sequence({ view: [.5, .15], gear: WALL(.46), still: 2, steps: [[k(0, 40), .7, 0], [k(4, 84), .7, 0], [k(40, 72), .7, 0], [k(36, 24), .7, 0]] }); }

// ---------- rug ----------
const arch = (l, more) => quad({ lean: l, legs: { flex: l, abd: 0, turn: 0, knee: 87, point: 80 }, ...more });
S.catCow = sequence({ view: SIDE, gear: [MAT], steps: [[arch(84, { curl: -9, nod: -22 }), 1.8, 1], [arch(66, { curl: 30, nod: 34 }), 1.8, 1.2]] });
{ const legs = { foot: [.1, .07, -.66], point: 78, pole: [.2, -.3, 1] }; S.childPose = hold({ ...quad(), legs }, { at: [0, .285, -.55], lean: 96, curl: 8, nod: 0, arms: palm(.18, .42, 0, [0, 0, 1], [1, .3, 0]), legs }, { view: SIDE, one: true, gear: [MAT] }); }
{ const k = (f, kn, y, z) => supine({ arms: { hand: [.1, y, z], pole: [1, -.2, 0] }, legs: { flex: f, abd: 4, turn: 0, knee: kn, point: 15 } }); S.hugKnees = hold(k(92, 98, .5, .04), k(124, 130, .36, -.12), { view: SIDE, one: true, gear: [MAT] }); }
{ const k = (tw, h) => SEAT(-4, { twist: tw, look: tw * .5, arms: h, legs: [{ foot: [-.16, .085, .36], yaw: -10, pole: [.1, 1, .3] }, { foot: [-.09, .06, .84], yaw: 0, pitch: -82, pole: [0, 1, 0] }] }); S.seatTwist = hold(k(6, [{ hand: [.22, .06, -.16], pole: [.4, 0, -1] }, { hand: [.02, .46, .26], pole: [-1, -.4, 0] }]), k(44, [{ hand: [.12, .06, -.26], pole: [.6, 0, -1] }, { hand: [.12, .44, .24], pole: [-.6, -.6, .6] }]), { view: [-.6, .25], gear: [MAT] }); }
S.upperBack = hold(stand(.955, 2, flat(.12, 0, 6), { hand: [.03, 1.3, .36], pole: [1, -.4, 0] }), stand(.955, 2, flat(.12, 0, 6), { hand: [.03, 1.31, .56], pole: [1, 0, 0] }, { curl: 20, nod: 16 }), { view: SIDE, one: true });

// ---------- borst en schouders ----------
{ const k = (tw, z) => ({ at: [-.02, .95, z], lean: 2, yaw: tw, arms: [{ hand: [.5, 1.6, -.02], pole: [.9, -.6, .1] }, HANG], legs: [flat(.1, z + .12, 4), flat(-.12, z - .14, 4)] }); S.chestDoor = hold(k(0, -.04), k(-22, .1), { view: [.5, .1], gear: [["post", (j) => [j.hand[0][0] > .3 ? .56 : -.56, 0, -.03]]] }); }
{ const k = (h, e) => ({ at: [0, .955, 0], lean: 0, legs: flat(.12, 0, 6), arms: [{ hand: h, pole: [.3, -1, .3] }, { hand: e, pole: [-1, -.8, .3] }] }); S.shoulderCross = hold(k([.1, 1.36, .54], [.06, 1.2, .3]), k([-.36, 1.36, .24], [-.0, 1.38, .34]), { view: [-.3, .1] }); }
{ const k = (y, z, l, h) => ({ at: [0, y, z], lean: l, nod: 4, curl: 0, arms: { palm: [.16, .9, .52], dir: [0, 0, 1], down: [0, -1, 0], pole: [.6, -.6, 0] }, legs: flat(.12, h, 4) }); S.latCounter = hold(k(.94, .0, 8, .0), k(.92, -.54, 89, -.47), { view: SIDE, one: true, gear: [["counter", [0, 0, .42]]] }); }
{ const k = (a) => ({ at: [0, .955, 0], lean: 0, legs: flat(.12, 0, 6), arms: { flex: 0, abd: 90 + 12 * Math.sin(a), turn: 0, bend: 4, back: 12 * Math.cos(a) } }); S.armCircle = sequence({ view: ANGLE, steps: [0, 1, 2, 3, 4, 5].map((i) => [k((i / 6) * 2 * Math.PI), .22, 0]) }); }

// ---------- armen, nek en zij ----------
{ const k = (a, h) => ({ at: [0, .955, 0], lean: 0, nod: 4, legs: flat(.12, 0, 6), arms: [a, { hand: h, pole: [-1, .3, 0] }] }); S.triceps = hold(k({ flex: 150, abd: 6, turn: 0, bend: 30 }, [.02, 1.62, .06]), k({ flex: 176, abd: -8, turn: 0, bend: 138 }, [.1, 1.76, -.06]), { view: [2.5, .1] }); }
{ const k = (t, h) => ({ at: [0, .955, 0], lean: 0, legs: flat(.12, 0, 6), roll: t, arms: [HANG, h] }); S.neckSide = hold(k(0, { hand: [-.12, 1.76, .06], pole: [-1, .2, .1] }), k(26, { hand: [-.03, 1.8, .02], pole: [-1, .3, .1] }), { view: [.1, .08] }); }
{ const k = (t, x, a) => ({ at: [x, .945, 0], lean: 0, spin: 0, tilt: t, legs: flat(.2, 0, 6), arms: [a, { on: [-.2, 1.0, .055], pole: [-1, 0, -.6] }] }); S.sideBend = hold(k(0, 0, { flex: 6, abd: 150, turn: 0, bend: 20 }), k(26, .05, { flex: 6, abd: 176, turn: 0, bend: 34 }), { view: [.1, .1] }); }

export const STRETCH_MOVES = S;
["ankleCircle", "lungeTwist", "hipCircle"].forEach((k) => { S[k].sides = true; });
Object.assign(MOVES, S);
