// Kleding in 3D. Van een uitgesneden foto worden drie dingen gemaakt:
// 1. een stuk dat om het lijf valt (een schil met de foto erop), 2. een opgevouwen stuk voor op de plank, 3. een los stuk om vast te pakken of op te hangen.
import * as T from "./three.js";
import { shape, melt } from "./figure.js";
import { bodyOf, topology, hang, along, armPart, SKIN } from "./body.js";
import { hairOf } from "./head.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const curve = (y, pts) => { if (y <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y < pts[i][0]) return mix(pts[i - 1][1], pts[i][1], soft(pts[i - 1][0], pts[i][0], y)); return pts[pts.length - 1][1]; };
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

// ---------- wat voor stuk is het? ----------
export const SLOTS = { top: "top", knit: "knit", jacket: "jacket", bottom: "bottom", shoes: "shoes" };
/** De kenmerken waaruit een vorm wordt gemaakt. Dezelfde lijst staat in supabase/functions/_shared/clothes.ts en in Form.kt. */
export const FORM = { neck: ["round", "v", "roll", "halfzip", "stand", "collar"], sleeve: ["none", "short", "long"], length: ["waist", "hip", "thigh", "knee"], fit: ["slim", "normal", "wide"], front: ["closed", "open"] };
/** Kenmerken van een stuk: wat de AI zag of wat jij koos, en anders een gok uit de naam. */
export function formOf(g) {
  const n = (g.name || "").toLowerCase(), has = (r) => r.test(n), jacket = g.kind === "jacket", hood = has(/hoodie|capuchon/) || jacket && has(/parka|regenjas/);
  const f = {
    neck: has(/\bcol(trui)?\b|coltrui|turtle/) ? "roll" : has(/halve rits|half.?zip|kwart|fleecetrui/) ? "halfzip" : has(/overhemd|blouse|polo|rugby|kraag/) || jacket && has(/spijker|denim|colbert/) ? "collar" : has(/v-hals/) ? "v" : jacket && !hood ? "stand" : "round",
    sleeve: has(/mouwloos|tanktop|hemdje|singlet|bodywarmer|gilet|spencer/) ? "none" : g.kind !== "top" || has(/lange mou|longsleeve|long sleeve/) || has(/overhemd|blouse/) && !has(/korte mou/) ? "long" : "short",
    length: jacket && has(/parka|regenjas|winterjas|lange|mantel|trenchcoat/) ? "thigh" : "hip", fit: has(/oversized|wijde|baggy/) ? "wide" : has(/slim|skinny/) ? "slim" : "normal",
    front: jacket ? "open" : "closed", hood, pocket: hood && !jacket,
  };
  for (const [k, v] of Object.entries(g.form || {})) if (FORM[k] ? FORM[k].includes(v) : typeof v === "boolean" && (k === "hood" || k === "pocket")) f[k] = v;
  return f;
}
export const baseOf = (key) => key.split("|")[0];
/** Welke vorm bij een kledingstuk hoort. ratio is hoogte gedeeld door breedte van de foto. null: dit kan het figuur niet dragen. Stukken met dezelfde kenmerken delen hun vorm. */
export function cutOf(g, ratio = 1.8) {
  const n = (g.name || "").toLowerCase(), f = formOf(g);
  if (["top", "knit", "jacket"].includes(g.kind)) return [g.kind === "top" && f.neck === "collar" && f.sleeve === "long" ? "shirt" : g.kind, f.neck, f.sleeve, f.length, f.fit, f.front, f.hood ? "hood" : "", f.pocket ? "pocket" : ""].join("|");
  if (g.kind === "bottom") return (/\bkort|short|bermuda|zwembroek/.test(n) || ratio < 1.25 ? "shorts" : "trousers") + "|" + f.fit;
  if (g.kind === "shoes") return /laars|laarzen|boots?\b/.test(n) ? "boots" : "shoes";
  return /\bpet\b|\bcap\b/.test(n) ? "cap" : /muts|beanie/.test(n) ? "beanie" : /sjaal/.test(n) ? "scarf" : null;
}
/** Waar het zit: twee stukken op dezelfde plek kunnen niet samen. */
export const slotOf = (g) => (g.kind === "other" ? (["cap", "beanie"].includes(cutOf(g)) ? "head" : cutOf(g) === "scarf" ? "neck" : null) : SLOTS[g.kind]);

// ---------- schillen om het lijf ----------
// B is het lijf waar alles omheen valt. Verandert je bouw, dan worden alle stukken opnieuw om het nieuwe lijf gelegd.
let B = null, SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE, ARM_DIR;
const oval = (x, z, rx, rz, cz = 0) => { z -= cz; const k = Math.hypot(x / rx, z / rz), q = Math.hypot(x / (rx * rx), z / (rz * rz)); return q < 1e-6 ? -rz : (k * (k - 1)) / q; };
const egg = (x, y, z, c, r) => shape({ c, r }, x, y, z), cap = (x, y, z, a, b, ra, rb) => shape({ a, b, ra, rb }, x, y, z), meltMax = (a, b, k) => -melt(-a, -b, k);
let part = 0; // bij welk deel dit punt hoort: 0 romp, 1 mouw, 2 kraag, 3 capuchon
let edge = false; // waar is wanneer dit punt op een open rand ligt (zoom, mouw, hals)
let rim = -1; // hoe ver dit punt van een open rand ligt; 0 is precies erop
const trim = (d, plane) => { if (plane > rim) rim = plane; if (plane > d - .001) { edge = true; return Math.max(d, plane); } return d; };
/** Een koker met op elke hoogte de omvang uit een tabel van body.js. */
const tubeOf = (t, x, y, z, off, two) => { const a = along(t, y, 0), f = along(t, y, 1), b = along(t, y, 2), l = two ? along(t, y, 3) : -a; return oval(x - (a + l) / 2, z, (a - l) / 2 + off, (f - b) / 2 + off, (f + b) / 2); };
const SLOPE = { slim: .8, normal: .1, wide: .02 }, LEG = { slim: .6, normal: .085, wide: .012 };

let over = null;
function upper(o) {
  const off = o.off, arm = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1]], L = Math.hypot(...arm), W = Math.hypot(WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1]), T = (o.tube = hang(B.torso, 1.33, o.jacket ? Math.min(.1, SLOPE[o.fit]) : SLOPE[o.fit])), N = B.collar, zb = along(B.torso, 1.42, 2) + .1;
  return (x0, y, z) => {
    edge = false; part = 0; rim = -1; const x = Math.abs(x0), sep = B.split(y), t = ((x - SHOULDER[0]) * arm[0] + (y - SHOULDER[1]) * arm[1]) / L;
    // Plooien: klein, maar het verschil tussen verf en stof.
    const inArm = soft(sep - .02, sep + .03, x), elbow = Math.exp(-(((t - L) / .05) ** 2));
    const fold = o.fold * ((Math.sin(y * 41 + x0 * 17 + Math.sin(z * 30) * 1.4) * soft(1.24, .98, y)) * (1 - inArm) + inArm * (.55 * Math.sin(t * 52 + z * 24) * soft(.05, .2, t) + .8 * elbow * Math.sin(t * 120 + z * 30)) + .5 * Math.sin(x0 * 60 + y * 30) * Math.exp(-(((x - sep) / .05) ** 2) - ((y - 1.36) / .06) ** 2));
    const loose = o.sleeve > 1 ? .004 + off * .25 * soft(0, .2, t) - (o.rib || o.jacket ? .006 * soft(L + W * .78, L + W * .9, t) : 0) : .006 + .012 * soft(.02, L * .7, t), pad = (off + inArm * loose) * (1 - .45 * soft(1.4, 1.48, y));
    let d = B.soft(x, y, z) - pad - .002;
    d = melt(d, Math.max(tubeOf(T, x, y, z, off), y - 1.37), .045); d = Math.min(d, B.near(x, y, z) - .003 - pad * .7);
    d = Math.max(d, y - 1.55 - N.y + (z - N.z) * .35);
    if (x > sep && y < 1.5) { part = x > sep + .012 || y > 1.3 ? 1 : 0; if (o.sleeve > 0) d = trim(d, t - (o.sleeve > 1 ? L + W * .98 : L * .72)); }
    if (!o.sleeve) { part = 0; d = trim(d, x - Math.min(sep, SHOULDER[0] - .028) - off * .3); }
    if (part !== 1) rim = -1;
    d += fold; { const e = edge, r = rim, q = part, h = y < 1.05 ? over(x0, y, z) - off * .5 - .01 + soft(.9, 1.02, y) * .045 : 9; edge = e; rim = r; part = q; if (y < 1.03 && x < sep) d = melt(d, h, .02); } // valt over de broek, nooit erin
    if (o.rib && x < sep) d += soft(o.hem + .085, o.hem + .035, y) * (.008 + .0015 * Math.sin(Math.atan2(z, x0) * 74));
    const add = (q, p, k) => { if (q < d) { part = p; edge = false; } d = melt(d, q, k); };
    // De hals rekent in maten van een gewone nek; N zet die om naar de nek van dit lijf.
    const nx = x / N.w, ny = y - N.y, nz = (z - N.z) / N.d - .01, rr = Math.hypot(nx, (nz + .012) * .95), ribs = .0012 * Math.sin(Math.atan2(nz, x0) * 60);
    if (y > 1.3) {
      if (o.neck === "collar") {
        // Een staand boordje met de kraag eroverheen gevouwen, en een open bovenste knoop.
        add(Math.max(cap(nx, ny, nz, [0, 1.44, -.02], [0, 1.56, -.006], .084, .077), ny - 1.55), 2, .015); d = trim(d, ny - 1.545 - Math.max(0, -nz) * .15);
        const open = nz > 0 ? .01 + Math.max(0, 1.555 - ny) * .42 - nx : -1, t = clamp((1.553 - ny) / .066);
        add(Math.max((rr - mix(.084, .122 + off * .5, t)) * .8, ny - 1.553, 1.492 - soft(.02, .09, nz) * .022 - ny, open), 2, .004);
        d = trim(d, -Math.max(nx - Math.max(0, (ny - 1.44) * .3), .02 - nz, 1.44 - ny));
      } else if (o.neck === "roll") {
        // De col is omgeslagen: een hoge koker met een dikkere rand eromheen.
        add(Math.max(cap(nx, ny, nz, [0, 1.45, -.018], [0, 1.57, -.004], .08 + off * .3, .072), ny - 1.572), 2, .012);
        add(Math.max(cap(nx, ny, nz, [0, 1.48, -.016], [0, 1.58, -.003], .094, .083) + ribs, ny - 1.575, 1.507 - ny + nz * .12), 2, .004); d = trim(d, ny - 1.572);
      } else if (o.neck === "stand" || o.neck === "halfzip") {
        add(Math.max(cap(nx, ny, nz, [0, 1.44, -.02], [0, 1.57, -.006], .09 + off * .3, .082 + off * .3), ny - 1.553), 2, .015); d = trim(d, ny - 1.55 + Math.max(0, nz) * .12);
        if (o.neck === "halfzip") d = trim(d, -Math.max(nx - Math.max(0, (ny - 1.42) * .24), .02 - nz, 1.42 - ny));
      } else if (o.neck === "v") d = trim(d, -Math.min(egg(nx, ny, nz, [0, 1.555, .004], [.088 + off * .5, .078, .1]), Math.max(nx - Math.max(0, (ny - 1.375) * .52), .015 - nz, 1.375 - ny)));
      else { d = trim(d, ny - (o.hood ? 1.494 : 1.508) - nx * nx * 3.2); d = trim(d, -egg(nx, ny, nz, [0, 1.555, .012], [.086 + off * .5, .08, .1])); if (!o.hood) { const e = egg(nx, ny, nz, [0, 1.555, .012], [.086 + off * .5, .08, .1]); d -= .0022 * soft(.02, .014, e); } } // een boordje langs de hals
      d = Math.max(d, ny - 1.58);
    }
    if (o.pocket && z > 0) d -= .008 * soft(.142, .13, x + Math.max(0, y - .985) * .55) * soft(.925, .937, y) * soft(1.1, 1.088, y);
    if (o.hood && y > 1.28) {
      // De capuchon hangt open op de rug: een rol stof om de hals die naar achteren dikker wordt, met de zak eronder.
      const hz = z - zb, b = soft(.07, -.075, nz), roll = Math.hypot((Math.hypot(nx, nz + .02) - mix(.074, .098, b) - off * .25) * .85, ny - mix(1.478, 1.522, b)) - mix(.0165, .034, b);
      const bag = egg(x, ny, hz, [0, 1.425 + x * x * 2.2, -.098 - off], [.125, .095, .046]);
      let h = melt(roll, bag, .035); h = Math.max(h, -egg(x, ny, hz, [0, 1.555, -.1 - off * .5], [.062, .058, .034]));
      if (h < d) edge = false; add(h + .0018 * Math.sin(y * 70 + x * 40), 3, .006);
    }
    if (o.open) { const w = .028 + Math.max(0, y - 1.05) * .09; d = trim(d, -Math.max(x - w, .015 - z)); }
    return trim(d, o.hem - y);
  };
}
function lower(o) {
  const L = hang(B.leg, .8, LEG[o.fit || "normal"]), T = B.torso;
  return (x0, y, z) => {
    edge = false; rim = -1; const x = Math.abs(x0), off = o.off; if (x > B.split(y) + .01) return .05;
    let d = B.soft(x, y, z) - off - .002; if (!o.tight) d = melt(d, Math.max(tubeOf(L, x, y, z, off, true), y - .83), .02);
    d = melt(d, Math.max(tubeOf(T, x, y, z, off), y - 1.03, .87 - y), .04); d = Math.min(d, B.near(x, y, z) - .0025 - off * .6);
    if (o.fold) d += o.fold * (Math.sin(y * 62 + z * 22 + x0 * 9) * (soft(.3, .1, y) + .35 * soft(.12, 0, Math.abs(y - .5))) + .5 * Math.sin(y * 34 - x * 40) * soft(.72, .86, y));
    return trim(trim(d, y - o.top), o.hem - y);
  };
}
/** Een sporttopje: het ondergoed van het vrouwenlijf. */
function bra() {
  return (x0, y, z) => {
    edge = false; rim = -1; const x = Math.abs(x0); let d = Math.min(B.near(x, y, z) - .003, melt(B.soft(x, y, z) - .005, Math.max(tubeOf(B.torso, x, y, z, -.004), Math.abs(y - 1.27) - .07), .03));
    d = trim(d, x - .118 - Math.max(0, 1.4 - y) * .55); d = trim(d, x - B.split(y) + .004); return trim(trim(d, 1.165 - y), -egg(x, y, z, [0, 1.53, 0], [.084, .13, .2]));
  };
}
function feet(o) {
  const [hx, hz] = B.heel, [tx, tz] = B.toe, dx = tx - hx, dz = tz - hz, D = Math.hypot(dx, dz), a = [hx + (dx / D) * .034, hz + (dz / D) * .034], l = D - .034 - .04;
  return (x0, y, z) => {
    edge = false; rim = -1; const x = Math.abs(x0), px = x - a[0], pz = z - a[1], t = clamp((px * dx + pz * dz) / D / l, 0, 1), flat = Math.hypot(px - (dx / D) * l * t, pz - (dz / D) * l * t) - curve(t, [[0, .039], [.35, .04], [.75, .05], [1, .046]]);
    const h = curve(t, [[0, .094], [.22, .096], [.55, .078], [1, .05]]); let d = meltMax(flat - .002, y - h, .045);
    d = melt(d, B.soft(x, y, z) - .009, .02); d = melt(d, cap(x, y, z, [ANKLE[0], .07, ANKLE[2] - .012], [ANKLE[0], o.top, ANKLE[2] - .012], .046, o.boot ? .06 : .045), .02);
    d = Math.min(d, Math.max(flat - .006, y - .024 - .005 * soft(.6, 1, t))); // zool
    return trim(trim(d, .001 - y), y - o.top - Math.max(0, .03 - Math.abs(z - ANKLE[2])) * .0);
  };
}
const hairLine = (x, y, z) => { const a = Math.abs(x), L = z > 0 ? 1.7 + .78 * z - .1 * a : 1.7 + .78 * z + (z > -.04 ? .006 : 0); return mix(L, Math.max(L, 1.706), soft(-.05, -.03, z)) + .0016 * Math.sin(x * 420 + y * 300) + .0012 * Math.sin(x * 910 - z * 700) - y; };
/** Hoofddeksels rekenen in maten van een gewoon hoofd; dit zet een punt op jouw hoofd daarnaar om. */
const inHead = (f) => (x, y, z) => { const H = B.skull; return f(x / H.w, 1.794 + (y - H.top) / H.h, (z - H.z) / H.d - .004) * H.s; };
// ---------- pet: een bol van zes banen die over je hoofd zit, een knoopje erop en een klep die aan de zijkanten naar beneden buigt ----------
const PET = { c: [0, 1.722, -.012], r: [.1, .104, .119], top: 1.826 }, petRim = (z) => 1.714 + .13 * z, petFront = (x) => -.012 + .119 * Math.sqrt(Math.max(0, 1 - (x / .1) ** 2));
const petBall = (x, y, z) => egg(x, y, z, PET.c, [PET.r[0], PET.r[1] - .012 * soft(.0, .1, z) + .004, PET.r[2]]);
function pet(x0, y, z) {
  edge = false; const x = Math.abs(x0), a = Math.atan2(x0, z + .012); let d = petBall(x, y, z);
  for (const s of [0, 1.047, 2.094, 3.1416, -1.047, -2.094]) { const q = Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) * Math.hypot(x, z + .012); if (q < .008) d += .0011 * (1 - q / .008); }
  d = melt(d, egg(x, y, z, [0, PET.top - .001, -.012], [.0105, .006, .0105]), .002); d = trim(d, petRim(z) - y);
  // De klep: voor rond, aan de zijkanten lager, en iets naar beneden.
  const fz = z - .058, out = (Math.hypot(x / .083, fz / .118) - 1) * .083, mid = petRim(.1) + .006 - 2.5 * x * x - Math.max(0, z - .09) * .3, brim = Math.max(out, (Math.abs(y - mid) - .0042) * .92, .05 - z);
  if (brim < d) edge = false; return Math.min(d, brim);
}
/** Waar op de foto van de pet dit punt ligt: de bol is het bovenste deel, de klep het onderste. */
function petUv(x, y, z) {
  const brim = z > .05 && petBall(Math.abs(x), y, z) > .0035 && y < petRim(.1) + .016;
  return brim ? [.5 + (.46 * x) / .083, .375 - .35 * clamp((z - petFront(Math.min(Math.abs(x), .09))) / (.176 - petFront(Math.min(Math.abs(x), .09))))] : [.5 + (.472 * x) / .1, .4 + .6 * clamp((y - petRim(z)) / (PET.top - petRim(z)))];
}
const HEADWEAR = {
  cap: { f: pet, y: [1.67, 1.85], x: .125, z: .215, fine: .0052, uv: petUv },
  beanie: { f: (x, y, z) => { edge = false; return Math.max(egg(x, y, z, [0, 1.735, -.012], [.1, .118, .117]) + .002 * Math.sin(y * 180), 1.722 + .18 * z - y); }, y: [1.66, 1.88], x: .14, z: .19 },
};
/** De vaste vormen; ze worden gemaakt zodra ze nodig zijn, om het lijf van nu. */
const FIXED = {
  boxer: () => ({ f: lower({ off: .002, top: .985, hem: .735, fold: .0008, tight: true }), y: [.71, 1.01], x: .28 }),
  bra: () => ({ f: bra(), y: [1.14, 1.5], x: .26 }),
  shoes: () => ({ f: feet({ top: .1 }), y: [-.015, .13], x: .28, z: .25, shoe: true, fine: .0058 }),
  boots: () => ({ f: feet({ top: .24, boot: true }), y: [-.015, .27], x: .28, z: .25, shoe: true, fine: .0065 }),
  cap: () => headwear("cap"), beanie: () => headwear("beanie"),
  scarf: () => { const N = B.collar, front = along(B.torso, 1.34, 1) + .012; return { f: (x, y0, z0) => { edge = false; const y = y0 - N.y, z = (z0 - N.z) / N.d - .01; return melt(Math.max(Math.abs(Math.hypot(x / N.w, (z + .005) * .95) - .088) - .028, Math.abs(y - 1.512 - z * -.25) - .04), Math.max(egg(x - .045, y, z0, [0, 1.34, front], [.042, .16, .02]), B.near(x, y0, z0) * -1 + .002), .02) + .003 * Math.sin(y * 90 + x * 30); }, y: [1.16, 1.66], x: .17, bones: [2, 3] }; },
};
function headwear(k) { const c = HEADWEAR[k], H = B.skull, Y = (y) => H.top + (y - 1.794) * H.h, Z = (z) => (z + .004) * H.d + H.z, f = inHead(c.f); return { ...c, f, y: c.y.map(Y), x: c.x * H.w, z: Z(c.z), zb: -Z(-.17), head: true, ...(c.uv && { uv: (x, y, z) => c.uv(x / H.w, 1.794 + (y - H.top) / H.h, (z - H.z) / H.d - .004) }) }; }
let CUTS = {};
const HEM = { top: [.93, .855, .74, .54], shirt: [.92, .83, .74, .54], knit: [.95, .885, .75, .54], jacket: [.95, .84, .7, .52] }, OFF = { top: .004, shirt: .008, knit: .01, jacket: .022 };
/** De vorm achter een sleutel; samengestelde vormen worden bij het eerste gebruik gemaakt. */
function cutAt(key) {
  if (CUTS[key]) return CUTS[key];
  if (FIXED[key]) return (CUTS[key] = FIXED[key]());
  const [base, ...p] = key.split("|");
  if (base === "trousers" || base === "shorts") { const fit = p[0] || "normal"; return (CUTS[key] = base === "shorts" ? { f: lower({ off: .01, top: 1.025, hem: .53, fold: .0035, fit: fit === "slim" ? "normal" : "wide" }), y: [.51, 1.05], x: .29 } : { f: lower({ off: fit === "slim" ? .004 : .006, top: 1.025, hem: .05, fold: .0045, fit }), y: [.03, 1.05], x: .29 }); }
  const [neck, sleeve, length, fit, front, hood, pocket] = p, off = Math.max(.003, OFF[base] + ({ slim: -.004, wide: .011 }[fit] || 0)), hem = HEM[base][FORM.length.indexOf(length)], arm = FORM.sleeve.indexOf(sleeve);
  const o = { off, hem, sleeve: arm, neck, hood: !!hood, pocket: !!pocket, open: front === "open", rib: base === "knit", jacket: base === "jacket", fit, fold: base === "top" ? .0028 : .004 }, f = upper(o);
  return (CUTS[key] = { upper: true, tube: o.tube, open: front === "open", off, hem, arm, neck, hood: !!hood, f, y: [hem - .025, 1.66], x: [.33, .44, .53][arm], z: .24, zb: hood ? .25 : .21 });
}

// Het verfvel van bovenkleding, in delen: romp, twee mouwen, kraag en capuchon. Overal ongeveer even groot, zodat de draad van de stof klopt.
const SLEEVE_TOP = -.07;
const sleeveEnd = (c) => (c.arm > 1 ? ARM_DIR[2] + ARM_DIR[3] * .98 : ARM_DIR[2] * .72), sleeveHalf = (c) => .1 + c.off;
const PART = [[0, 0, .62, .72], [.82, 0, .17, .72], [0, .75, .48, .24], [.5, .75, .48, .24], [.64, 0, .17, .72]];
function sheetUv(p, x, y, c) {
  const [u0, v0, w, h] = PART[p]; let a, b;
  if (p === 0) { a = (x + .27) / .54; b = (y - c.y[0]) / (1.56 - c.y[0]); }
  else if (p === 2) { a = (x + .13) / .26; b = (y - 1.46) / .13; }
  else if (p === 3) { a = (x + .16) / .32; b = (y - 1.31) / .26; }
  else { const s = p === 4 ? -1 : 1, X = Math.abs(x) - SHOULDER[0], Y = y - SHOULDER[1], t = X * ARM_DIR[0] + Y * ARM_DIR[1], q = -X * ARM_DIR[1] + Y * ARM_DIR[0]; a = .5 + (s * q) / (2 * sleeveHalf(c)); b = 1 - (t - SLEEVE_TOP) / (sleeveEnd(c) - SLEEVE_TOP); }
  return [u0 + w * clamp(a, .015, .985), v0 + h * clamp(b, .005, .995)];
}

/** Legt een net van driehoeken om een vorm. Zelfde manier als het lichaam in figure.js, met normalen, botten en randen erbij. */
function meshOf(name) {
  if (name === "me" || name === "neck") return skinMesh(name === "neck"); if (name === "hair" || name === "longhair") return hairOf(B, name === "longhair", hairLine);
  const c = cutAt(name), fine = c.fine || (c.y[1] - c.y[0] < .3 ? .0085 : .0105), zr = c.z || .21, zb = c.zb || .2, o = [-c.x, c.y[0], -zb], n = [Math.ceil((2 * c.x) / fine) + 1, Math.ceil((c.y[1] - c.y[0]) / fine) + 1, Math.ceil((zb + zr) / fine) + 1];
  const N = n[0] * n[1] * n[2], at = (i, j, k) => i + n[0] * (j + n[1] * k), f = new Float32Array(N), Q = 4, P = (i, a) => o[a] + i * fine;
  for (let k = 0; k < n[2]; k += Q) for (let j = 0; j < n[1]; j += Q) for (let i = 0; i < n[0]; i += Q) {
    const far = c.f(P(i + 1.5, 0), P(j + 1.5, 1), P(k + 1.5, 2)), skip = Math.abs(far) > fine * (c.upper ? 9 : 5.6);
    for (let q = k; q < Math.min(k + Q, n[2]); q++) for (let b = j; b < Math.min(j + Q, n[1]); b++) for (let a = i; a < Math.min(i + Q, n[0]); a++) f[at(a, b, q)] = skip ? far : c.f(P(a, 0), P(b, 1), P(q, 2));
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
  // Zomen, mouwen en halzen netjes recht: punten vlak bij een open rand gaan er precies op liggen.
  if (!c.head && !c.bones) for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], at = (a, b, q) => { rim = -1; c.f(a, b, q); return rim; }, r = at(x, y, z); if (Math.abs(r) > fine * .95) continue;
    const e = .002, g = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)].map((v) => v / (2 * e)), q = g[0] ** 2 + g[1] ** 2 + g[2] ** 2; if (q < .1 || q > 4) continue;
    for (let k = 0; k < 3; k++) pos[i + k] -= clamp((g[k] * r) / q, -fine, fine);
  }
  // Het net gladstrijken, zonder dat het krimpt; randen blijven liggen. Zo zie je stof en geen rekenrooster.
  const base = pos.length / 3, link = [new Uint32Array(tri.length * 2), new Uint32Array(tri.length * 2)]; { let q = 0; for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { link[0][q] = tri[i + k]; link[1][q++] = tri[i + ((k + 1) % 3)]; } link[0] = link[0].subarray(0, q); link[1] = link[1].subarray(0, q); }
  const spread = (a, by, hold) => { const t = new Float32Array(base * 3), n = new Float32Array(base); for (let i = 0; i < link[0].length; i++) { const p = link[0][i], q = link[1][i]; for (let k = 0; k < 3; k++) { t[p * 3 + k] += a[q * 3 + k]; t[q * 3 + k] += a[p * 3 + k]; } n[p]++; n[q]++; } for (let i = 0; i < base; i++) if (n[i] && !hold?.[i]) for (let k = 0; k < 3; k++) a[i * 3 + k] += by * (t[i * 3 + k] / n[i] - a[i * 3 + k]); };
  if (!c.head) { const hold = new Uint8Array(base); for (let i = 0; i < base; i++) { rim = -1; edge = false; c.f(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); hold[i] = edge ? 1 : 0; } for (let i = 0; i < 2; i++) { spread(pos, .5, hold); spread(pos, -.52, hold); } }
  const weld = Array.from({ length: base }, (_, i) => i);
  // Op de naad tussen twee delen krijgt elk deel zijn eigen punten; anders loopt de verf van het ene deel uit in het andere.
  const own = []; if (c.upper) {
    for (let i = 0; i < pos.length; i += 3) { c.f(pos[i], pos[i + 1], pos[i + 2]); own.push(part === 1 && pos[i] < 0 ? 4 : part); }
    const twin = new Map(); for (let i = 0; i < tri.length; i += 3) { const p = [own[tri[i]], own[tri[i + 1]], own[tri[i + 2]]], q = p[0] === p[1] || p[0] === p[2] ? p[0] : p[1]; for (let k = 0; k < 3; k++) { const v = tri[i + k]; if (own[v] === q) continue; const key = v * 8 + q; if (!twin.has(key)) { twin.set(key, pos.length / 3); pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); own.push(q); weld.push(v); } tri[i + k] = twin.get(key); } }
  }
  const V = pos.length / 3, nor = new Float32Array(V * 3), si = new Uint16Array(V * 4), sw = new Float32Array(V * 4), uv = new Float32Array(V * 2), back = new Float32Array(V), col = new Float32Array(V * 3), loose = new Float32Array(V), e = c.head || c.fine ? .005 : .011, ok = c.upper ? null : () => true;
  for (let i = 0; i < V; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; c.f(x, y, z); const open = edge;
    let nx = c.f(x + e, y, z) - c.f(x - e, y, z), ny = c.f(x, y + e, z) - c.f(x, y - e, z), nz = c.f(x, y, z + e) - c.f(x, y, z - e); const l = Math.hypot(nx, ny, nz) || 1; nor.set([nx / l, ny / l, nz / l], i * 3);
    let w = [[3, 1]]; if (c.shoe) w = [[x < 0 ? 13 : 12, 1]];
    if (c.shoe && y > .07) { const t = soft(.085, .15, y); w = [[x < 0 ? 13 : 12, 1 - t], [x < 0 ? 11 : 10, t]]; }
    else if (!c.head && !c.shoe) {
      const sleeve = c.upper && own[i] !== 0 && own[i] < 5 && (own[i] === 1 || own[i] === 4), torso = c.upper && !sleeve && y < 1.33; w = B.pull(x, y, z, (v) => (B.pos[v * 3] > -.004) === (x > 0) || Math.abs(x) < .02 ? (torso && Math.abs(x) < B.split(y) - .025 ? armOf(v) < .3 : c.upper ? true : armOf(v) < .5) : false, c.upper ? .026 : .018);
      if (Math.abs(x) < .02 && !c.bones) { const m = new Map(); for (const [b, q] of w) { const o = b > 3 ? b ^ 1 : b, h = .5 - .5 * clamp(Math.abs(x) / .02); m.set(b, (m.get(b) || 0) + q * (1 - h)); m.set(o, (m.get(o) || 0) + q * h); } w = [...m]; }
      // De zoom van een trui volgt je heupen en maar half je dijen; een broek volgt je benen helemaal.
      if (c.upper) { let move = 0; w = w.map(([b, q]) => (b === 3 && own[i] !== 2 ? [2, q] : b > 7 && b < 12 ? ((move += q * .55), [b > 9 ? b - 2 : b, q * .45]) : b > 13 ? [b - 8, q] : [b, q])); if (move) w.push([0, move]); if (own[i] === 2 || own[i] === 3) w = [[2, own[i] === 2 && c.neck === "roll" ? 1 - .5 * soft(1.53, 1.6, y) : 1], [3, own[i] === 2 && c.neck === "roll" ? .5 * soft(1.53, 1.6, y) : 0]]; }
    }
    const d = new Map(); for (const [b, q] of w) d.set(b, (d.get(b) || 0) + q); const top = [...d].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((t, q) => t + q[1], 0) || 1;
    top.forEach(([b, q], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = q / sum; }); loose[i] = c.upper ? soft(1.25, c.hem, y) * (1 - soft(0, .04, x * Math.sign(x) - B.split(y))) * Math.min(1, c.off / .02 + .25) : 0;
    if (c.upper) uv.set(sheetUv(own[i], x, y, c), i * 2); else if (c.uv) uv.set(c.uv(x, y, z), i * 2); else { uv[i * 2] = (x + c.x) / (2 * c.x); uv[i * 2 + 1] = (y - c.y[0]) / (c.y[1] - c.y[0]); } back[i] = soft(.12, -.12, nz / l);
    // Aan de binnenkant van een zoom, mouw of hals is het donker.
    const inside = open && Math.abs(ny / l) > .86 ? .7 : 1; col.set([inside, inside, inside], i * 3);
  }
  // Twee delen die op een naad aan elkaar zitten, bewegen daar precies gelijk; anders trekt de naad open.
  for (let i = base; i < V; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = si[weld[i] * 4 + k]; sw[i * 4 + k] = sw[weld[i] * 4 + k]; }
  if (!c.head) { const a = nor.slice(0, base * 3); for (let i = 0; i < 3; i++) spread(a, .7); for (let i = 0; i < V; i++) { const q = weld[i] * 3, l = Math.hypot(a[q], a[q + 1], a[q + 2]) || 1; for (let k = 0; k < 3; k++) nor[i * 3 + k] = a[q + k] / l; back[i] = soft(.12, -.12, nor[i * 3 + 2]); } }
  return { pos: new Float32Array(pos), nor, si, sw, uv, back, col, loose, tri: new Uint32Array(tri), count: V };
}
let armW = null; const armOf = (v) => { if (!armW) { armW = new Float32Array(SKIN); for (let i = 0; i < SKIN; i++) armW[i] = armPart(i); } return armW[v]; };
/** De huid zelf. headless: zonder hoofd, want daar komt je eigen foto op. */
function skinMesh(headless) {
  const { tri, si, sw } = topology(), col = new Float32Array(SKIN * 3), y0 = B.joint.head[1] - .03, pos = B.pos.subarray(0, SKIN * 3), nor = B.nor.subarray(0, SKIN * 3), H = B.skull, j = B.joint;
  const ball = (x, y, z, p, r) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (r * r));
  for (let v = 0; v < SKIN; v++) { const x = Math.abs(pos[v * 3]), y = pos[v * 3 + 1], z = pos[v * 3 + 2]; // een beetje warmer waar bloed dicht onder de huid zit
    const red = .5 * ball(x, y, z, [H.w * .083, j["eye.L"][1] - .02, H.z], .028) + .4 * ball(x, y, z, j["lowerarm01.L"], .045) + .35 * ball(x, y, z, [j["lowerleg01.L"][0], .5, j["lowerleg01.L"][2] + .05], .06) + .5 * ball(x, y, z, [j["finger3-1.L"][0], j["finger3-1.L"][1] - .05, j["finger3-1.L"][2]], .06); col.set([1, 1 - .16 * red, 1 - .2 * red], v * 3); }
  const keep = headless ? tri.filter((_, i) => { const t = i - (i % 3); return [0, 1, 2].every((k) => pos[tri[t + k] * 3 + 1] < y0); }) : tri;
  return { pos, nor, si: new Uint16Array(si.subarray(0, SKIN * 4)).map((b) => (b > 13 ? b - 8 : b)), sw: Float32Array.from(sw.subarray(0, SKIN * 4), (w) => w / 255), uv: new Float32Array(SKIN * 2), back: new Float32Array(SKIN), col, loose: new Float32Array(SKIN), tri: new Uint32Array(keep), count: SKIN };
}
const made = new Map();
let bodyKey = "";
/** Welk lijf het figuur heeft: fit 0 tot 1, build van slank tot stevig, sex "man" of "vrouw". Alles wat al gemaakt was, wordt opnieuw om het lijf gelegd. */
export function setFitness(f = .3, b = 0, sex = "man", face = null) {
  const key = [f.toFixed(2), b, sex, JSON.stringify(face)].join(); if (key === bodyKey) return B; bodyKey = key; made.clear(); hiddenBy.clear(); CUTS = {}; B = bodyOf(sex, f, b, face); ({ SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE } = B.S);
  const a = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1]], l = Math.hypot(...a); ARM_DIR = [a[0] / l, a[1] / l, l, Math.hypot(WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1])];
  const H = B.head, eye = B.eye[1]; B.skull = { w: H.w / .083, top: H.top, h: (H.top - eye) / .102, d: (H.front - H.back) / 2 / .098, z: (H.front + H.back) / 2, s: 0 }; B.skull.s = (B.skull.w + B.skull.h + B.skull.d) / 3;
  const N = B.neckAt, at = 1.575, w = along(N, at, 0), front = along(N, at, 1), back = along(N, at, 2); B.collar = { w: clamp(w / .061, .8, 1.25), d: clamp((front - back) / 2 / .061, .8, 1.3), z: (front + back) / 2 + .012, y: .022 };
  over = lower({ off: .008, top: 1.01, hem: .55, fold: 0 }); return B;
}
const templateOf = (name) => { if (!made.has(name)) made.set(name, meshOf(name)); return made.get(name); };

const hiddenBy = new Map();
/** Welke punten van een net schuil gaan onder een kledingstuk; die hoeven niet getekend te worden en steken er dan ook nooit doorheen. */
function under(key, pos, count, over) {
  const k = key + ">" + over; if (hiddenBy.has(k)) return hiddenBy.get(k);
  const booted = (key === "boots" || key === "shoes") && /^trousers/.test(over); // laarzen gaan onder de pijp
  const tucked = ["top", "shirt"].includes(baseOf(key)) && baseOf(over) === "knit"; // een shirt onder een trui zit in de broek
  const c = cutAt(over), f = c.f, skin = key === "me" || key === "neck", h = new Uint8Array(count);
  const waist = c.upper && !over.split("|").includes("open") && ["trousers", "shorts", "boxer"].includes(baseOf(key)); // onder een dicht shirt zie je nooit je broeksband
  for (let i = 0; i < count; i++) { const y = pos[i * 3 + 1]; if (booted && y > .078 || over === "boots" && /^trousers/.test(key) && y < .232 || tucked && y < c.y[0] + .09 || waist && y > c.hem + .035) { h[i] = 1; continue; } h[i] = y > c.y[0] && y < c.y[1] && f(pos[i * 3], y, pos[i * 3 + 2]) < (skin ? -.0015 : -.003) ? 1 : 0; }
  hiddenBy.set(k, h); return h;
}
/** De driehoeken die overblijven als deze stukken eroverheen zitten. */
export function visible(name, overs) {
  if (!B) setFitness(); const m = templateOf(name); if (!overs.length) return m.tri;
  const hs = overs.map((o) => under(name, m.pos, m.count, o)), t = m.tri, out = [];
  for (let i = 0; i < t.length; i += 3) if (!hs.some((h) => h[t[i]] && h[t[i + 1]] && h[t[i + 2]])) out.push(t[i], t[i + 1], t[i + 2]);
  return new Uint32Array(out);
}
export function geometryOf(name) {
  if (!B) setFitness();
  const m = templateOf(name), g = new T.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new T.BufferAttribute(a, s));
  A("position", m.pos.slice(), 3); A("normal", m.nor.slice(), 3); A("aLoose", m.loose, 1);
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
/** Waar de stof echt ophoudt: koordjes die onder de zoom hangen tellen niet mee. */
function hemOf(m) { const w = m.rows.map(([a, b]) => b - a), max = Math.max(...w); let j = Math.min(m.H - 1, Math.round(m.b * m.H)); const from = j; while (j > m.H * m.t && !(w[j] > max * .4)) j--; return from - j < (m.b - m.t) * m.H * .3 ? (j + 1) / m.H : m.b; }
/** Een stuk zonder goede naam, zoals een foto van internet: capuchon en lengte aflezen van de foto zelf. */
export function guessForm(img, kind) {
  if (kind !== "jacket") return null; const m = measure(img), low = hemOf(m), high = low - m.t, r = [.5, .6, .7, .8].map((v) => m.run(mix(m.t, low, v))).map(([a, b]) => b - a).sort((a, b) => a - b)[1]; let neck = m.t;
  for (let j = Math.floor(m.t * m.H); j < m.H; j++) if (m.rows[j][1] - m.rows[j][0] > r * 1.05) { neck = j / m.H; break; }
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; return { hood: (neck - m.t) / high > .115, length: ((low - neck) * ih) / (r * iw) > 1.68 ? "thigh" : "hip" };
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

/** Halve breedte van een broek per hoogte, gemeten aan de vorm zelf. */
function widthOf(c) { const t = []; for (let j = 0; j <= 105; j++) { const y = clamp(j / 100, c.y[0] + .03, c.y[1] - .03); let x = .29; while (x > .05 && Math.min(...[-.06, -.03, 0, .03, .06].map((z) => c.f(x, y, z))) > 0) x -= .004; t.push([x, 0, 0, 0]); } return (y) => along(t, y, 0); }
/** Zet de foto van een broek op de plek waar de schil hem verwacht: tailleband op de taille, zoom op zoom. */
function lay(img, m, name, flip = false) {
  const c = cutAt(name); c.wide ||= widthOf(c); const S = 768, out = canvasOf(S, S), x = out.getContext("2d"), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, X = (v) => ((v + c.x) / (2 * c.x)) * S, Y = (v) => (1 - (v - c.y[0]) / (c.y[1] - c.y[0])) * S;
  if (flip) { x.translate(S, 0); x.scale(-1, 1); }
  // Een broek rij voor rij: de buitenkant van de foto valt op de buitenkant van het been.
  const top = 1.03, low = baseOf(name) === "shorts" ? .525 : .045, H = m.H, a = Math.floor(m.t * H), b = Math.ceil(m.b * H);
  for (let j = a; j < b; j++) { const v = (j + .5 - m.t * H) / ((m.b - m.t) * H), y = mix(top, low, v), [l, r] = m.rows[j] || [m.l, m.r]; if (l < 0) continue; const half = c.wide(y) + .004, h = ((top - low) / ((m.b - m.t) * H)) / (c.y[1] - c.y[0]) * S; x.drawImage(img, l * iw, (j / H) * ih, Math.max(1, (r - l) * iw), ih / H, X(-half), Y(y) - h / 2, X(half) - X(-half), h + 1); }
  x.setTransform(1, 0, 0, 1, 0, 0); return fill(out);
}
/**
 * Een jas die open gefotografeerd is: de voering in het midden is geen stof voor de buitenkant. Die halen we weg, en dan vult de stof ernaast het op.
 * Alleen bij één breed, dicht vlak van boven naar beneden in een heel andere kleur; naden, knopen en een rits blijven dus staan. Geeft terug of er iets weg is.
 */
export function openFront(d, W, H, { neck, low, top, mid, torso }) {
  const high = low - neck, side = [[], [], []], on = (p) => d[p * 4 + 3] > 200, med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  for (let y = neck + high * .2 | 0; y < low - high * .08; y += 4) for (const s of [-1, 1]) for (let e = .28; e < .46; e += .02) { const x = Math.round(mid + s * e * torso), p = y * W + x; if (x >= 0 && x < W && on(p)) for (let k = 0; k < 3; k++) side[k].push(d[p * 4 + k]); }
  if (side[0].length < 20) return false; const A = side.map(med), far = (p) => Math.abs(d[p * 4] - A[0]) + Math.abs(d[p * 4 + 1] - A[1]) + Math.abs(d[p * 4 + 2] - A[2]) > 150;
  const seen = new Uint8Array(W * H), l = Math.max(0, mid - torso * .46 | 0), r = Math.min(W - 1, mid + torso * .46 | 0), t = Math.max(0, top | 0), b = Math.min(H - 1, low | 0); let best = [];
  for (let y = neck + high * .2 | 0; y < low; y += 4) for (let x = mid - torso * .15 | 0; x < mid + torso * .15; x += 4) {
    const start = y * W + x; if (x < l || x > r || seen[start] || !on(start) || !far(start)) continue; const todo = [start], all = []; seen[start] = 1;
    while (todo.length) { const p = todo.pop(), X = p % W, Y = (p / W) | 0; all.push(p); for (const [q, ok] of [[p - 1, X > l], [p + 1, X < r], [p - W, Y > t], [p + W, Y < b]]) if (ok && !seen[q] && on(q) && far(q)) { seen[q] = 1; todo.push(q); } } if (all.length > best.length) best = all;
  }
  const lo = new Int32Array(H).fill(W), hi = new Int32Array(H).fill(-1), n = new Int32Array(H); for (const p of best) { const x = p % W, y = (p / W) | 0; n[y]++; lo[y] = Math.min(lo[y], x); hi[y] = Math.max(hi[y], x); }
  let tall = 0; for (let y = neck | 0; y < low; y++) if (n[y] > torso * .1 && n[y] > (hi[y] - lo[y]) * .7) tall++; if (tall < high * .5) return false;
  const C = [0, 1, 2].map((k) => med(best.filter((_, i) => i % 5 === 0).map((p) => d[p * 4 + k]))), pad = torso * .035, gone = [];
  for (let y = t; y < low; y++) { let a = W, z = -1; for (let q = -3; q <= 3; q++) { const Y = clamp(y + q, 0, H - 1); a = Math.min(a, lo[Y]); z = Math.max(z, hi[Y]); } for (let x = Math.max(0, a - pad | 0); z >= 0 && x <= Math.min(W - 1, z + pad); x++) gone.push(y * W + x); }
  // Wat er verder nog van de voering te zien is, zoals in de capuchon, met een randje eromheen.
  const R = Math.max(2, Math.round(torso * .012)); for (let p = 0; p < W * H; p++) if (d[p * 4 + 3]) { let u = 0, v = 0; for (let k = 0; k < 3; k++) { const e = C[k] - A[k]; u += (d[p * 4 + k] - A[k]) * e; v += e * e; } if (u / v > .4) { const x = p % W, y = (p / W) | 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H) gone.push(Y * W + X); } } }
  for (const p of gone) d[p * 4 + 3] = 0; return true;
}
/**
 * Verft bovenkleding deel voor deel: elk deel van de schil krijgt zijn eigen stuk van de foto, rechtgetrokken.
 * img: de uitsnede. flip: dit is de achterkant, die staat gespiegeld op de foto. Geeft het hele verfvel terug.
 */
function paint(img, name, flip = false) {
  const c = cutAt(name), S = 1024, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, 900 / Math.max(iw, ih)), W = Math.round(iw * k), H = Math.round(ih * k), src = canvasOf(W, H), sx = src.getContext("2d", { willReadFrequently: true });
  if (flip) { sx.translate(W, 0); sx.scale(-1, 1); } sx.drawImage(img, 0, 0, W, H);
  const d = sx.getImageData(0, 0, W, H).data, m = measure(src), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[((y | 0) * W + (x | 0)) * 4 + 3] > 200, fold = (v, lo, hi) => { const n = hi - lo; if (n < 1) return lo; const t = (((v - lo) % (2 * n)) + 2 * n) % (2 * n); return lo + (t > n ? 2 * n - t : t); }; // fold: wat ernaast valt spiegelt terug
  // Hoe breed is de romp, waar beginnen de schouders en waar is de hals?
  const top = m.t * H, low = hemOf(m) * H, high = low - top, runs = [.62, .7, .78, .86].map((v) => m.run(mix(m.t, m.b, v))).map(([a, b]) => [(b - a) * W, ((a + b) / 2) * W]).sort((p, q) => p[0] - q[0])[1], torso = clamp(runs[0], high * .36, high * .95), mid = runs[1];
  const wide = (y) => { let a = mid | 0, b = a; while (a > 0 && on(a - 1, y)) a--; while (b < W - 1 && on(b + 1, y)) b++; return on(mid, y) ? [a, b + 1] : null; };
  let neck = top; if (c.hood || c.neck === "roll") { for (let y = top; y < top + high * .45; y++) { const r = m.rows[Math.min(m.H - 1, Math.round((y / H) * m.H))]; if (r && (r[1] - r[0]) * W > torso * .8) { neck = y; break; } } }
  const piece = (w, h, at) => { const t = canvasOf(w, h), x = t.getContext("2d", { willReadFrequently: true }), p = x.createImageData(w, h); for (let j = 0; j < h; j++) { const row = at((j + .5) / h); if (!row) continue; for (let i = 0; i < w; i++) { const [px, py] = row((i + .5) / w), X = px | 0, Y = py | 0; if (!on(X, Y)) continue; const q = (Y * W + X) * 4, o = (j * w + i) * 4; p.data[o] = d[q]; p.data[o + 1] = d[q + 1]; p.data[o + 2] = d[q + 2]; p.data[o + 3] = 255; } } x.putImageData(p, 0, 0); return t; };
  const sheet = canvasOf(S, S), X = sheet.getContext("2d"), box = (i) => { const [u, v, w, h] = PART[i]; return [u * S, (1 - v - h) * S, w * S, h * S]; }, put = (i, t) => X.drawImage(t, ...box(i)), size = (i) => box(i).slice(2).map(Math.round);
  // Romp: rij voor rij, zodat de zijkant van de foto op de zijkant van het lijf valt.
  const y1 = 1.503, half = (y) => Math.min(along(c.tube, Math.min(y, 1.36), 0), B.split(y)) + c.off + .004, rows = []; let was = null;
  for (let j = 0; j <= 100; j++) { const y = mix(neck, low - 1, j / 100), r = wide(y); let a = mid - torso / 2, b = mid + torso / 2; if (r && r[1] - r[0] < torso * 1.16 && r[1] - r[0] > torso * .7 && j > 30) [a, b] = r; if (was) { a = mix(was[0], a, .35); b = mix(was[1], b, .35); } rows.push((was = [a, b])); }
  // Waar de schouder begint, per kolom. Daarboven is op de foto niets: dan spiegelen we de stof van eronder, en niet de kraag ernaast.
  const edgeAt = Array.from({ length: W }, (_, x) => { for (let y = top | 0; y < neck + high * .4; y++) if (on(x, y) && on(x, y + 3)) return y + 2; return null; });
  const lowAt = Array.from({ length: W }, (_, x) => { for (let y = low | 0; y > low - high * .2; y--) if (on(x, y) && on(x, y - 3)) return y - 2; return null; });
  if (baseOf(name) === "jacket") openFront(d, W, H, { neck, low, top, mid, torso });
  const strip = high * .045; // een smal strookje, zodat een opdruk er nooit in meespiegelt
  const body = piece(...size(0), (v) => { const y = mix(1.56, c.y[0], v), q = (y1 - y) / (y1 - c.hem); if (q > 1.08) return null; const [a, b] = rows[clamp(Math.round(q * 100), 0, 100)], py = mix(neck, low - 1, q), h = half(y); // Boven in de hals zie je op de foto de binnenkant van de nek met het merkje; daar pakken we de stof er net onder.
    const dip = flip || c.hood || c.open ? 0 : c.neck === "round" ? high * .075 * soft(.16, 0, q) : c.neck === "collar" ? high * .15 * soft(.2, 0, q) : 0; return (u) => { let X = (mix(-.27, .27, u) / h) * (b - a) * .475; const lim = (b - a) * .47; if (Math.abs(X) > lim) X = Math.sign(X) * (2 * lim - Math.abs(X)); const px = (a + b) / 2 + X, yE = edgeAt[clamp(px | 0, 0, W - 1)], yL = lowAt[clamp(px | 0, 0, W - 1)], y0 = Math.max(py, top - high * .2) + dip * soft(torso * .3, torso * .12, Math.abs(X)); return [px, yE != null && y0 < yE ? yE + Math.abs(((yE - y0 + strip) % (2 * strip)) - strip) : yL != null && y0 > yL ? 2 * yL - y0 : y0]; }; });
  const copy = canvasOf(body.width, body.height); copy.getContext("2d").drawImage(body, 0, 0); const calm = plainBack(fill(copy)), under = (t, from) => { const x = t.getContext("2d"); x.globalCompositeOperation = "destination-over"; x.imageSmoothingEnabled = true; x.drawImage(from, 0, 0, t.width, t.height); x.globalCompositeOperation = "source-over"; return t; };
  put(0, under(body, calm));
  // Gewone kleur van een gebied op de foto, zonder uitschieters.
  const tone = (l, t, r, b) => { const a = [[], [], []]; for (let y = t; y < b; y += 3) for (let x = l; x < r; x += 3) if (on(x, y)) { const q = ((y | 0) * W + (x | 0)) * 4; for (let k = 0; k < 3; k++) a[k].push(d[q + k]); } return a[0].length > 12 ? `rgb(${a.map((v) => v.sort((p, q) => p - q)[v.length >> 1])})` : null; };
  const cloth1 = tone(mid - torso * .4, neck + high * .5, mid + torso * .4, low) || `rgb(${m.color.map(Math.round)})`, flat = (w, h, col) => { const t = canvasOf(w, h), x = t.getContext("2d"); x.fillStyle = col; x.fillRect(0, 0, w, h); return t; };
  if (c.arm) for (const side of [-1, 1]) {
    const i = side < 0 ? 4 : 1, [w, h] = size(i), sh = [mid + side * torso * .57, neck + torso * .2]; let far = 0, cuff = null;
    // Het verste punt buiten de romp is de manchet.
    for (let y = neck | 0; y < low; y += 2) for (let x = 0; x < W; x += 2) if (side * (x - mid) > torso * .54 && on(x, y)) far = Math.max(far, Math.hypot(x - sh[0], y - sh[1]));
    if (far > torso * .25) { let n = 0, a = 0, b = 0; for (let y = neck | 0; y < low; y += 2) for (let x = 0; x < W; x += 2) if (side * (x - mid) > torso * .54 && on(x, y) && Math.hypot(x - sh[0], y - sh[1]) > far * .93) { n++; a += x; b += y; } cuff = [a / n, b / n]; }
    if (!cuff) { put(i, flat(w, h, cloth1)); continue; }
    const D = [cuff[0] - sh[0], cuff[1] - sh[1]], L = Math.hypot(...D), t = [D[0] / L, D[1] / L], o = [t[1] * -side * -1, t[0] * side * -1], N = 60, line = [], reach = torso * .34;
    for (let j = 0; j <= N; j++) { const q = [sh[0] + t[0] * far * (j / N) * .995, sh[1] + t[1] * far * (j / N) * .995]; let a = 0, b = 0; const hit = (e) => on(q[0] + o[0] * e, q[1] + o[1] * e); let z = 0; if (!hit(0)) for (let e = 1; e < reach; e++) { if (hit(e)) { z = e; break; } if (hit(-e)) { z = -e; break; } } a = b = z; while (b - z < reach && hit(b + 1)) b++; while (z - a < reach && hit(a - 1)) a--; line.push([a, b]); }
    // Bij de schouder zit de mouw aan de romp vast: daar geldt de breedte van iets verderop.
    const from = Math.round(N * (c.arm > 1 ? .3 : .55)), base = line[from]; for (let j = 0; j < from; j++) line[j] = [Math.max(line[j][0], base[0] * 1.12), Math.min(line[j][1], base[1] * 1.12)];
    for (let j = 1; j <= N; j++) line[j] = line[j].map((v, k) => mix(line[j - 1][k], v, .4));
    const end = sleeveEnd(c), wideAt = (T) => (c.arm > 1 ? curve(T, [[0, .078], [ARM_DIR[2], .062], [end, .045]]) : .076) + c.off;
    // Per rij het stuk dat echt mouw is: op de foto en niet in de romp, anders staat je opdruk ook op je mouw.
    const spot = (q) => [sh[0] + t[0] * far * q * .985, sh[1] + t[1] * far * q * .985], span = line.map(([a, b], j) => {
      const p = spot(j / N), ok = (e) => { const X = p[0] + o[0] * e; return side * (X - mid) >= torso * .52 && on(X, p[1] + o[1] * e); }, m = (a + b) / 2; let lo = m, hi; for (let k = 1; !ok(lo) && k < reach; k++) lo = m + (k % 2 ? k : -k) / 2; hi = lo;
      while (hi - lo < 2 * reach && ok(hi + 1)) hi++; while (hi - lo < 2 * reach && ok(lo - 1)) lo--; return [lo + 2, Math.max(lo + 2, hi - 2)];
    });
    // Boven op de schouder is een rij maar een snipper; daar herhalen we een smal strookje van de eerste rij die breed genoeg is.
    const first = Math.max(0, span.findIndex(([lo, hi], j) => hi - lo > (line[j][1] - line[j][0]) * .33)) / N, step = 1 / N;
    const arm = piece(w, h, (v) => {
      const T = mix(SLEEVE_TOP, end, v), q0 = T / end, q = clamp(q0 < first ? fold(q0, first, first + .045) : q0, 0, 1), j = Math.min(N - 1, Math.floor(q / step)), f = q / step - j, at = (l, k) => mix(l[j][k], l[j + 1][k], f), a = at(line, 0), b = at(line, 1), lo = at(span, 0), hi = at(span, 1), p = spot(q), hw = wideAt(Math.max(0, T));
      return (u) => { const e = fold((a + b) / 2 + ((side * (u - .5) * 2 * sleeveHalf(c)) / hw) * ((b - a) / 2) * .96, lo, hi); return [p[0] + o[0] * e, p[1] + o[1] * e]; };
    });
    put(i, fill(arm));
  }
  if (c.neck === "roll" && neck > top + high * .03) put(2, flat(8, 8, tone(mid - torso * .22, top + (neck - top) * .5, mid + torso * .22, neck) || cloth1));
  else put(2, flat(8, 8, tone(mid - torso * .34, top, mid - torso * .16, top + high * .08) || cloth1));
  // De capuchon hangt ondersteboven op de rug. Alleen de foto van de achterkant laat de buitenkant zien.
  const hood = tone(mid - torso * .25, top, mid + torso * .25, Math.max(neck, top + 6)) || cloth1;
  if (c.hood && flip && neck > top + high * .08) put(3, under(piece(...size(3), (v) => { const y = mix(neck, top + 2, v), r = wide(y); return r && ((u) => [mix(r[0], r[1], clamp(u, .05, .95)), y]); }), flat(8, 8, hood))); else put(3, flat(8, 8, c.hood && flip ? hood : cloth1));
  return sheet;
}
/** De achterkant als daar geen foto van is: dezelfde delen, maar zonder opdruk. */
function plainSheet(front) {
  const S = front.width, out = canvasOf(S, S), x = out.getContext("2d"); x.drawImage(front, 0, 0);
  const [u, v, w, h] = PART[0], r = [u * S, (1 - v - h) * S, w * S, h * S], t = canvasOf(r[2] | 0, r[3] | 0); t.getContext("2d").drawImage(front, ...r, 0, 0, t.width, t.height); x.drawImage(plainBack(t), ...r); return out;
}
/** Geen foto van de achterkant? Dan per rij de gewone kleur: strepen blijven, een print op de borst niet. */
function plainBack(front) {
  const S = 64, t = canvasOf(S, S), y = t.getContext("2d", { willReadFrequently: true }); y.drawImage(front, 0, 0, S, S); const p = y.getImageData(0, 0, S, S), d = p.data;
  const med = (a) => a.sort((q, r) => q - r)[a.length >> 1];
  for (let j = 0; j < S; j++) { const at = []; for (let i = S * .08 | 0; i < S * .92; i++) if (Math.abs(i / S - .5) > .27) at.push((j * S + i) * 4); /* naast de borst, waar geen opdruk zit */ const c = [0, 1, 2].map((k) => med(at.map((q) => d[q + k]))); for (let i = 0; i < S; i++) { const q = (j * S + i) * 4; for (let k = 0; k < 3; k++) d[q + k] = c[k]; } }
  y.putImageData(p, 0, 0); const out = canvasOf(256, 256); out.getContext("2d").drawImage(t, 0, 0, 256, 256); return out;
}

// Van dichtbij zie je de draad: breisel, spijkerstof of gewoon katoen.
const weaves = new Map();
function weave(kind, c) {
  const K = { knit: [.011, .8], denim: [.0045, .55], cotton: [.0036, .3], wool: [.007, .3] }[kind];
  if (!weaves.has(kind)) { const S = 64, t = canvasOf(S, S), x = t.getContext("2d"), p = x.createImageData(S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S; let h; if (kind === "knit") { const m = u < .5 ? u * 2 : 2 - u * 2, q = (v * 2 + m * .8) % 1; h = Math.sin(q * Math.PI) * (.35 + .65 * Math.sin(m * Math.PI * .9 + .15)); } else if (kind === "denim") h = .5 + .5 * Math.sin((u + v) * 4 * Math.PI) * (.7 + .3 * Math.sin(u * 8 * Math.PI)); else h = .5 + .25 * Math.sin(u * 4 * Math.PI) + .25 * Math.sin(v * 4 * Math.PI + (kind === "wool" ? Math.sin(u * 6.28) * 2 : 0)); const q = (j * S + i) * 4; p.data[q] = p.data[q + 1] = p.data[q + 2] = h * 255; p.data[q + 3] = 255; } x.putImageData(p, 0, 0); weaves.set(kind, t); }
  const b = new T.CanvasTexture(weaves.get(kind)); b.wrapS = b.wrapT = T.RepeatWrapping; if (c.upper) b.repeat.set(.54 / PART[0][2] / K[0], (1.56 - c.y[0]) / PART[0][3] / K[0]); else b.repeat.set((2 * c.x) / K[0], (c.y[1] - c.y[0]) / K[0]); b.anisotropy = 4; return { bumpMap: b, bumpScale: K[1] };
}
const stuff = (g, name) => (["knit", "beanie", "scarf"].includes(baseOf(name)) ? (/hoodie|sweat|capuchon|fleece/i.test(g.name || "") || cutAt(name).hood ? "wool" : /rugby|jersey|shirt/i.test(g.name || "") ? "cotton" : "knit") : /jeans|spijker|denim/i.test(g.name || "") ? "denim" : g.kind === "jacket" ? "wool" : "cotton");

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
  if (name === "cap") { const front = canvasOf(512, 512), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; front.getContext("2d").drawImage(img, m.l * iw, m.t * ih, (m.r - m.l) * iw, (m.b - m.t) * ih, 0, 0, 512, 512); fill(front); mat = twoSided(front, plainBack(front)); mat.sheen = .15; }
  else if (["shoes", "boots", "beanie", "scarf"].includes(name)) { mat = cloth({ color: new T.Color().setRGB(...m.color.map((v) => v / 255), T.SRGBColorSpace) }); if (name === "shoes" || name === "boots") { mat.roughness = .5; mat.sheen = 0; } }
  else if (cutAt(name).upper) { const front = paint(img, name); mat = twoSided(front, backImg ? paint(backImg, name, true) : plainSheet(front)); }
  else { const front = lay(img, m, name); mat = twoSided(front, backImg ? lay(backImg, measure(backImg), name, true) : plainBack(front)); }
  if (name !== "shoes" && name !== "boots") Object.assign(mat, weave(stuff(g, name), cutAt(name)));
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
  const o = puff(s, s, .232, .261, g.kind === "knit" || g.kind === "jacket" ? .05 : .04); o.userData.size = [.232, .261]; return o;
}
