// Kleding in 3D. Van een uitgesneden foto worden drie dingen gemaakt:
// 1. een stuk dat om het lijf valt (een schil met de foto erop), 2. een opgevouwen stuk voor op de plank, 3. een los stuk om vast te pakken of op te hangen.
import * as T from "./three.js";
import { shape, melt, BASE, MUSCLE as STRONG, GROUPS, SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE } from "./figure.js";
import { grow } from "./fit.js";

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
// Dit figuur is geen spiermannetje: de schouders zijn rustiger dan in figure.js, anders krijgt elke trui pofmouwen.
const MUSCLE = STRONG.map((p) => (GROUPS[p.g] === "shoulders" && p.c ? { ...p, c: [p.c[0] - .012, p.c[1] - .006, p.c[2]], r: p.r.map((v) => v * .88) } : p));
const partsOf = (...b) => [...BASE, ...MUSCLE].filter((p) => b.includes(p.bone));
const TORSO = partsOf(0, 1, 2), ARMS = partsOf(4, 6).filter((p) => !(p.a && p.a[1] < WRIST[1] + .001)), LEGS = partsOf(0, 8, 10), FEET = partsOf(12), HEAD = partsOf(3);
const near = (parts, x, y, z, k = .035) => { let d = 1; for (const p of parts) d = melt(d, shape(p, x, y, z), k); return d; };
const oval = (x, z, rx, rz, cz = 0) => { z -= cz; const k = Math.hypot(x / rx, z / rz), q = Math.hypot(x / (rx * rx), z / (rz * rz)); return q < 1e-6 ? -rz : (k * (k - 1)) / q; };
const egg = (x, y, z, c, r) => shape({ c, r }, x, y, z), cap = (x, y, z, a, b, ra, rb) => shape({ a, b, ra, rb }, x, y, z);
let part = 0; // bij welk deel dit punt hoort: 0 romp, 1 mouw, 2 kraag, 3 capuchon
let edge = false; // waar is wanneer dit punt op een open rand ligt (zoom, mouw, hals)
let rim = -1; // hoe ver dit punt van een open rand ligt; 0 is precies erop
const trim = (d, plane) => { if (plane > rim) rim = plane; if (plane > d - .001) { edge = true; return Math.max(d, plane); } return d; };

const hips = (...p) => over(...p); let over = null;
function upper(o) {
  const off = o.off, arm = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1], ELBOW[2] - SHOULDER[2]], L = Math.hypot(...arm), W = Math.hypot(WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1]);
  return (x0, y, z) => {
    edge = false; part = 0; rim = -1; const x = Math.abs(x0);
    // Plooien: klein, maar het verschil tussen verf en stof.
    const fold = o.fold * (Math.sin(y * 41 + x0 * 17 + Math.sin(z * 30) * 1.4) * soft(1.24, .98, y) + .7 * Math.sin((x0 * 26 - y * 30)) * soft(.13, .3, x));
    const tube = Math.max(oval(x, z, curve(y, [[.7, .178], [.95, .172], [1.1, .158], [1.3, .176], [1.42, .17], [1.5, .1]]) + off, curve(y, [[.7, .135], [.95, .13], [1.1, .115], [1.3, .13], [1.42, .1], [1.5, .06]]) + off, -.008), y - 1.5 - off * .5);
    let d = melt(tube, near(TORSO, x, y, z) - off - .006, .05);
    // De stof loopt strak van je hals naar je schouder, zonder kuiltje ertussen.
    d = melt(d, cap(x, y, z, [.05, 1.478, -.02], [SHOULDER[0] - .014, 1.446, -.012], .034 + off * .7, .043 + off * .6), .05);
    if (o.sleeve > 0) {
      const t = ((x - SHOULDER[0]) * arm[0] + (y - SHOULDER[1]) * arm[1]) / L, r = o.sleeve > 1 ? .005 : .012;
      let s = cap(x, y, z, [SHOULDER[0] - .004, SHOULDER[1] - .006, SHOULDER[2]], ELBOW, .047 + off * .6 + r * .5, .046 + off * .75 + r);
      if (o.sleeve > 1) s = melt(s, cap(x, y, z, ELBOW, WRIST, .045 + off * .75, .034 + off * .7), .03);
      s = melt(s, near(ARMS, x, y, z, .03) - off * .8 - .006, .03);
      s = trim(s, t - (o.sleeve > 1 ? L + W * .98 : L * .74)); const e = edge, plane = rim; if (s < d) part = x > .168 ? 1 : 0; d = melt(d, s, .028); if (e && d < s - .004) edge = false; rim = part === 1 ? plane : -1;
    } else d = trim(d, x - .19 - off * .3 + Math.max(0, 1.36 - y) * -1);
    d += fold; { const e = edge, r = rim, h = hips(x0, y, z) - off * .5 - .012 + soft(.9, 1.02, y) * .045; edge = e; rim = r; if (y < 1.03) d = melt(d, h, .03); } // valt over de broek, nooit erin
    if (o.rib) d += soft(o.hem + .085, o.hem + .035, y) * (x < .23 ? 1 : 0) * (.01 + .0015 * Math.sin(Math.atan2(z, x0) * 74));
    const add = (q, p, k) => { if (q < d) { part = p; edge = false; } d = melt(d, q, k); };
    const rr = Math.hypot(x, (z + .012) * .95), ribs = .0012 * Math.sin(Math.atan2(z, x0) * 60);
    if (o.neck === "collar") {
      // Een staand boordje met de kraag eroverheen gevouwen, en een open bovenste knoop.
      add(Math.max(cap(x, y, z, [0, 1.44, -.02], [0, 1.56, -.006], .084, .077), y - 1.55), 2, .015); d = trim(d, y - 1.545 - Math.max(0, -z) * .15);
      const open = o.neck === "collar" && z > 0 ? .01 + Math.max(0, 1.555 - y) * .42 - x : -1, t = clamp((1.553 - y) / .066);
      add(Math.max((rr - mix(.084, .122 + off * .5, t)) * .8, y - 1.553, 1.492 - soft(.02, .09, z) * .022 - y, open), 2, .004);
      d = trim(d, -Math.max(x - Math.max(0, (y - 1.44) * .3), .02 - z, 1.44 - y));
    } else if (o.neck === "roll") {
      // De col is omgeslagen: een hoge koker met een dikkere rand eromheen.
      add(Math.max(cap(x, y, z, [0, 1.45, -.018], [0, 1.57, -.004], .08 + off * .3, .072), y - 1.572), 2, .012);
      add(Math.max(cap(x, y, z, [0, 1.48, -.016], [0, 1.58, -.003], .094, .083) + ribs, y - 1.575, 1.507 - y + z * .12), 2, .004); d = trim(d, y - 1.572);
    } else if (o.neck === "stand" || o.neck === "halfzip") {
      add(Math.max(cap(x, y, z, [0, 1.44, -.02], [0, 1.57, -.006], .09 + off * .3, .082 + off * .3), y - 1.553), 2, .015); d = trim(d, y - 1.55 + Math.max(0, z) * .12);
      if (o.neck === "halfzip") d = trim(d, -Math.max(x - Math.max(0, (y - 1.42) * .24), .02 - z, 1.42 - y));
    } else if (o.neck === "v") d = trim(d, -Math.min(egg(x, y, z, [0, 1.555, .004], [.088 + off * .5, .078, .1]), Math.max(x - Math.max(0, (y - 1.375) * .52), .015 - z, 1.375 - y)));
    else d = trim(d, -egg(x, y, z, [0, 1.555, .012], [.088 + off * .5, .082, .1]));
    if (o.pocket && z > 0) d -= .008 * soft(.142, .13, x + Math.max(0, y - .985) * .55) * soft(.925, .937, y) * soft(1.1, 1.088, y);
    if (o.hood) {
      // De capuchon hangt open op de rug: een rol stof om de hals die naar achteren dikker wordt, met de zak eronder.
      const b = soft(.07, -.075, z), roll = Math.hypot((Math.hypot(x, z + .02) - mix(.082, .1, b) - off * .4) * .85, y - mix(1.468, 1.522, b)) - mix(.0165, .034, b);
      const bag = egg(x, y, z, [0, 1.425 + x * x * 2.2, -.132 - off], [.128, .098, .05]);
      let h = melt(roll, bag, .035); h = Math.max(h, -egg(x, y, z, [0, 1.555, -.1 - off * .5], [.062, .058, .034]));
      if (h < d) edge = false; add(h + .0018 * Math.sin(y * 70 + x * 40), 3, .006);
    }
    if (o.open) { const w = .028 + Math.max(0, y - 1.05) * .09; d = trim(d, -Math.max(x - w, .015 - z)); }
    return trim(d, o.hem - y);
  };
}
function lower(o) {
  return (x0, y, z) => {
    edge = false; rim = -1; const x = Math.abs(x0), off = o.off;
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
const ALL = [0, 1, 2, 3, 4, 6, 8, 10, 12];
const CUTS = {
  me: { f: skinField(true), y: [-.03, 1.84], x: .5, bones: ALL }, neck: { f: skinField(false), y: [-.03, 1.65], x: .5, bones: ALL }, hands: { f: hands, y: [.765, 1], x: .56, bones: [6], fine: .0055 },
  boxer: { f: lower({ off: .003, top: .985, hem: .735, fold: .0015 }), y: [.71, 1.01], x: .22, bones: [0, 8] },
  shoes: { f: feet({ top: .1 }), y: [-.015, .13], x: .2, bones: [12, 10] },
  boots: { f: feet({ top: .24, boot: true }), y: [-.015, .27], x: .2, bones: [12, 10] },
  hair: { f: (x, y, z) => { edge = false; return Math.max(egg(x, y, z, [0, 1.712, -.012], [.094, .104, .11]) + .0025 * Math.sin(x * 160 + z * 60), hairLine(x, y, z)); }, y: [1.6, 1.84], x: .13, bones: [3] },
  longhair: { f: (x, y, z) => { edge = false; return melt(Math.max(egg(x, y, z, [0, 1.712, -.012], [.097, .106, .113]), hairLine(x, y, z)), egg(x, y, z, [0, 1.6, -.075], [.098, .135, .048]), .04) + .0025 * Math.sin(x * 160); }, y: [1.44, 1.84], x: .14, bones: [3] },
  cap: { f: pet, y: [1.67, 1.85], x: .125, bones: [3], z: .215, fine: .0052, uv: petUv },
  beanie: { f: (x, y, z) => { edge = false; return Math.max(egg(x, y, z, [0, 1.735, -.012], [.1, .118, .117]) + .002 * Math.sin(y * 180), 1.722 + .18 * z - y); }, y: [1.66, 1.88], x: .14, bones: [3] },
  scarf: { f: (x, y, z) => { edge = false; return melt(Math.max(Math.abs(Math.hypot(x, (z + .005) * .95) - .085) - .028, Math.abs(y - 1.505 - z * -.25) - .04), egg(x0(x, .045), y, z, [0, 1.34, .118], [.04, .15, .018]), .02) + .003 * Math.sin(y * 90 + x * 30); }, y: [1.16, 1.6], x: .17, bones: [2, 3] },
};
const x0 = (x, at) => x - at;
const HEM = { top: [.93, .855, .74, .54], shirt: [.92, .83, .74, .54], knit: [.95, .885, .75, .54], jacket: [.95, .84, .7, .52] }, OFF = { top: .004, shirt: .008, knit: .014, jacket: .028 };
/** De vorm achter een sleutel; samengestelde vormen worden bij het eerste gebruik gemaakt. */
function cutAt(key) {
  if (CUTS[key]) return CUTS[key];
  const [base, ...p] = key.split("|");
  if (base === "trousers" || base === "shorts") { const w = { slim: -.003, wide: .014 }[p[0]] || 0; return (CUTS[key] = base === "shorts" ? { f: lower({ off: .012, top: 1.025, hem: .53, fold: .004, wide: .012 + w }), y: [.51, 1.05], x: .26, bones: [0, 8, 10] } : { f: lower({ off: .006 + w * .4, top: 1.025, hem: .052, fold: .005, wide: Math.max(0, w) }), y: [.03, 1.05], x: .25, bones: [0, 8, 10] }); }
  const [neck, sleeve, length, fit, front, hood, pocket] = p, off = Math.max(.003, OFF[base] + ({ slim: -.004, wide: .011 }[fit] || 0)), hem = HEM[base][FORM.length.indexOf(length)], arm = FORM.sleeve.indexOf(sleeve);
  return (CUTS[key] = { upper: true, open: front === "open", off, hem, arm, neck, hood: !!hood, f: upper({ off, hem, sleeve: arm, neck, hood: !!hood, pocket: !!pocket, open: front === "open", rib: base === "knit", fold: base === "top" ? .0035 : .0045 }), y: [hem - .025, 1.6], x: [.33, .43, .5][arm], z: hood ? .21 : .19, bones: neck === "roll" ? [0, 1, 2, 3, 4, 6] : [0, 1, 2, 4, 6] });
}

// Het verfvel van bovenkleding, in delen: romp, twee mouwen, kraag en capuchon. Overal ongeveer even groot, zodat de draad van de stof klopt.
const SLEEVE_TOP = -.07, ARM_DIR = (() => { const a = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1]], l = Math.hypot(...a); return [a[0] / l, a[1] / l, l, Math.hypot(WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1])]; })();
const sleeveEnd = (c) => (c.arm > 1 ? ARM_DIR[2] + ARM_DIR[3] * .98 : ARM_DIR[2] * .74), sleeveHalf = (c) => .1 + c.off;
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
  const c = cutAt(name), fine = c.fine || (c.y[1] - c.y[0] < .3 ? .0085 : .0105), zr = c.z || .19, zb = c.hood ? .23 : .19, o = [-c.x, c.y[0], -zb], n = [Math.ceil((2 * c.x) / fine) + 1, Math.ceil((c.y[1] - c.y[0]) / fine) + 1, Math.ceil((zb + zr) / fine) + 1];
  const N = n[0] * n[1] * n[2], at = (i, j, k) => i + n[0] * (j + n[1] * k), f = new Float32Array(N), B = 4, P = (i, a) => o[a] + i * fine;
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const far = c.f(P(i + 1.5, 0), P(j + 1.5, 1), P(k + 1.5, 2)), skip = Math.abs(far) > fine * (c.upper ? 9 : 5.6);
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
  // Zomen, mouwen en halzen netjes recht: punten vlak bij een open rand gaan er precies op liggen.
  if (c.upper || c.y[0] < .8) for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], at = (a, b, q) => { rim = -1; c.f(a, b, q); return rim; }, r = at(x, y, z); if (Math.abs(r) > fine * .95) continue;
    const e = .002, g = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)].map((v) => v / (2 * e)), q = g[0] ** 2 + g[1] ** 2 + g[2] ** 2; if (q < .1 || q > 4) continue;
    for (let k = 0; k < 3; k++) pos[i + k] -= clamp((g[k] * r) / q, -fine, fine);
  }
  // Op de naad tussen twee delen krijgt elk deel zijn eigen punten; anders loopt de verf van het ene deel uit in het andere.
  const own = []; if (c.upper) {
    for (let i = 0; i < pos.length; i += 3) { c.f(pos[i], pos[i + 1], pos[i + 2]); own.push(part === 1 && pos[i] < 0 ? 4 : part); }
    const twin = new Map(); for (let i = 0; i < tri.length; i += 3) { const p = [own[tri[i]], own[tri[i + 1]], own[tri[i + 2]]], q = p[0] === p[1] || p[0] === p[2] ? p[0] : p[1]; for (let k = 0; k < 3; k++) { const v = tri[i + k]; if (own[v] === q) continue; const key = v * 8 + q; if (!twin.has(key)) { twin.set(key, pos.length / 3); pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); own.push(q); } tri[i + k] = twin.get(key); } }
  }
  const V = pos.length / 3, nor = new Float32Array(V * 3), si = new Uint16Array(V * 4), sw = new Float32Array(V * 4), uv = new Float32Array(V * 2), back = new Float32Array(V), col = new Float32Array(V * 3), e = .005, parts = [...BASE, ...MUSCLE].filter((p) => c.bones.includes(p.bone));
  for (let i = 0; i < V; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; c.f(x, y, z); const open = edge;
    let nx = c.f(x + e, y, z) - c.f(x - e, y, z), ny = c.f(x, y + e, z) - c.f(x, y - e, z), nz = c.f(x, y, z + e) - c.f(x, y, z - e); const l = Math.hypot(nx, ny, nz) || 1; nor.set([nx / l, ny / l, nz / l], i * 3);
    const d = new Map(); for (const p of parts) { const b = p.bone > 3 && x < 0 ? p.bone + 1 : p.bone, q = shape(p, Math.abs(x), y, z); if (q < (d.get(b) ?? 9)) d.set(b, q); }
    const low = Math.min(...d.values()), top = [...d].map(([b, q]) => [b, Math.exp((low - q) / (c.bones.includes(2) ? .011 : .02))]).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((t, w) => t + w[1], 0);
    top.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w / sum; });
    if (c.upper) uv.set(sheetUv(own[i], x, y, c), i * 2); else if (c.uv) uv.set(c.uv(x, y, z), i * 2); else { uv[i * 2] = (x + c.x) / (2 * c.x); uv[i * 2 + 1] = (y - c.y[0]) / (c.y[1] - c.y[0]); } back[i] = soft(.12, -.12, nz / l);
    // Aan de binnenkant van een zoom, mouw of hals is het donker.
    const inside = open && Math.abs(ny / l) > .86 ? .7 : 1; col.set([inside, inside, inside], i * 3);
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
  const tucked = ["top", "shirt"].includes(baseOf(key)) && baseOf(over) === "knit"; // een shirt onder een trui zit in de broek
  const c = cutAt(over), f = c.f, h = new Uint8Array(count);
  const waist = c.upper && !over.split("|").includes("open") && ["trousers", "shorts", "boxer"].includes(baseOf(key)); // onder een dicht shirt zie je nooit je broeksband
  for (let i = 0; i < count; i++) { const y = pos[i * 3 + 1]; if (tucked && y < c.y[0] + .09 || waist && y > c.hem + .035) { h[i] = 1; continue; } h[i] = y > c.y[0] && y < c.y[1] && f(pos[i * 3], y, pos[i * 3 + 2]) < -.003 ? 1 : 0; }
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

/** Zet de foto van een broek op de plek waar de schil hem verwacht: tailleband op de taille, zoom op zoom. */
function lay(img, m, name, flip = false) {
  const c = cutAt(name), S = 768, out = canvasOf(S, S), x = out.getContext("2d"), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, X = (v) => ((v + c.x) / (2 * c.x)) * S, Y = (v) => (1 - (v - c.y[0]) / (c.y[1] - c.y[0])) * S;
  if (flip) { x.translate(S, 0); x.scale(-1, 1); }
  // Een broek rij voor rij: de buitenkant van de foto valt op de buitenkant van het been.
  const top = 1.03, low = baseOf(name) === "shorts" ? .525 : .045, H = m.H, a = Math.floor(m.t * H), b = Math.ceil(m.b * H);
  for (let j = a; j < b; j++) { const v = (j + .5 - m.t * H) / ((m.b - m.t) * H), y = mix(top, low, v), [l, r] = m.rows[j] || [m.l, m.r]; if (l < 0) continue; const half = curve(y, [[0, .172], [.5, .182], [.8, .2], [.92, .182], [1.03, .172]]) + (baseOf(name) === "shorts" ? .02 : .008), h = ((top - low) / ((m.b - m.t) * H)) / (c.y[1] - c.y[0]) * S; x.drawImage(img, l * iw, (j / H) * ih, Math.max(1, (r - l) * iw), ih / H, X(-half), Y(y) - h / 2, X(half) - X(-half), h + 1); }
  x.setTransform(1, 0, 0, 1, 0, 0); return fill(out);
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
  const top = m.t * H, low = m.b * H, high = low - top, runs = [.62, .7, .78, .86].map((v) => m.run(mix(m.t, m.b, v))).map(([a, b]) => [(b - a) * W, ((a + b) / 2) * W]).sort((p, q) => p[0] - q[0])[1], torso = clamp(runs[0], high * .36, high * .95), mid = runs[1];
  const wide = (y) => { let a = mid | 0, b = a; while (a > 0 && on(a - 1, y)) a--; while (b < W - 1 && on(b + 1, y)) b++; return on(mid, y) ? [a, b + 1] : null; };
  let neck = top; if (c.hood || c.neck === "roll") { for (let y = top; y < top + high * .45; y++) { const r = m.rows[Math.min(m.H - 1, Math.round((y / H) * m.H))]; if (r && (r[1] - r[0]) * W > torso * .8) { neck = y; break; } } }
  const piece = (w, h, at) => { const t = canvasOf(w, h), x = t.getContext("2d", { willReadFrequently: true }), p = x.createImageData(w, h); for (let j = 0; j < h; j++) { const row = at((j + .5) / h); if (!row) continue; for (let i = 0; i < w; i++) { const [px, py] = row((i + .5) / w), X = px | 0, Y = py | 0; if (!on(X, Y)) continue; const q = (Y * W + X) * 4, o = (j * w + i) * 4; p.data[o] = d[q]; p.data[o + 1] = d[q + 1]; p.data[o + 2] = d[q + 2]; p.data[o + 3] = 255; } } x.putImageData(p, 0, 0); return t; };
  const sheet = canvasOf(S, S), X = sheet.getContext("2d"), box = (i) => { const [u, v, w, h] = PART[i]; return [u * S, (1 - v - h) * S, w * S, h * S]; }, put = (i, t) => X.drawImage(t, ...box(i)), size = (i) => box(i).slice(2).map(Math.round);
  // Romp: rij voor rij, zodat de zijkant van de foto op de zijkant van het lijf valt.
  const y1 = 1.503, half = (y) => curve(y, [[.7, .178], [.95, .172], [1.1, .16], [1.3, .176], [1.42, .176], [1.5, .17]]) + c.off + .004, rows = []; let was = null;
  for (let j = 0; j <= 100; j++) { const y = mix(neck, low - 1, j / 100), r = wide(y); let a = mid - torso / 2, b = mid + torso / 2; if (r && r[1] - r[0] < torso * 1.16 && r[1] - r[0] > torso * .7 && j > 30) [a, b] = r; if (was) { a = mix(was[0], a, .35); b = mix(was[1], b, .35); } rows.push((was = [a, b])); }
  // Waar de schouder begint, per kolom. Daarboven is op de foto niets: dan spiegelen we de stof van eronder, en niet de kraag ernaast.
  const edgeAt = Array.from({ length: W }, (_, x) => { for (let y = top | 0; y < neck + high * .4; y++) if (on(x, y) && on(x, y + 3)) return y + 2; return null; });
  const lowAt = Array.from({ length: W }, (_, x) => { for (let y = low | 0; y > low - high * .2; y--) if (on(x, y) && on(x, y - 3)) return y - 2; return null; });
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
    const end = sleeveEnd(c), wideAt = (T) => (c.arm > 1 ? curve(T, [[0, .07], [ARM_DIR[2], .058], [end, .043]]) : .068) + c.off;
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
  const mat = twoSided(c, b); mat.roughness = .68; mat.sheen = .1; return { geometry: geo, material: mat, skin, width: W };
}
