// Je kamer met twee kasten: links de smalle met de kurkdeur, rechts de inbouwkast met de paneeldeur. Alles is hier getekend; er staat geen foto van je huis in.
import * as T from "./three.js";
import { cloth } from "./clothes3d.js";

const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
/** Steeds dezelfde willekeur, zodat de kurk er elke keer hetzelfde uitziet. */
const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; };

function cork() {
  const [c, x] = canvasOf(512, 1536), r = dice(7); x.fillStyle = "#b98a55"; x.fillRect(0, 0, 512, 1536);
  const chip = (s, col) => { const a = r() * 512, b = r() * 1536, k = 3 + r() * 3 | 0, q = r() * 6.3; x.fillStyle = col; x.beginPath(); for (let i = 0; i < k + 2; i++) { const u = q + (i / (k + 2)) * 6.283, l = s * (.55 + r() * .8); x.lineTo(a + Math.cos(u) * l, b + Math.sin(u) * l * .8); } x.fill(); };
  const tan = ["#cda471", "#c1955f", "#ad7f4b", "#d6b183", "#a0733f", "#c69c69"]; for (let i = 0; i < 9000; i++) chip(4 + r() * 7, tan[r() * 6 | 0]);
  for (let i = 0; i < 2600; i++) chip(1.5 + r() * 2.5, r() < .5 ? "#8a5a2b" : "#e4bd85");
  for (let i = 0; i < 900; i++) chip(1.2 + r() * 3.2, r() < .7 ? "#2a2320" : "#4a3a2c"); return tex(c);
}
function laminate() {
  const [c, x] = canvasOf(1024, 1024), r = dice(21), W = 1024 / 6;
  for (let i = 0; i < 6; i++) { let y = -r() * 700; while (y < 1024) { const h = 760, v = r() * 18 - 9, col = [176 + v, 163 + v, 148 + v]; x.fillStyle = `rgb(${col})`; x.fillRect(i * W, y, W, h);
    for (let k = 0; k < 34; k++) { const a = i * W + r() * W, l = 120 + r() * 500, b = y + r() * h, d = r() < .5 ? -1 : 1; x.strokeStyle = `rgba(${d < 0 ? "110,96,82" : "205,194,180"},${.05 + r() * .13})`; x.lineWidth = .6 + r() * 2.6; x.save(); x.beginPath(); x.rect(i * W, y, W, h); x.clip(); x.beginPath(); x.moveTo(a, b); x.bezierCurveTo(a + r() * 10 - 5, b + l * .3, a + r() * 14 - 7, b + l * .6, a + r() * 6 - 3, b + l); x.stroke(); x.restore(); }
    x.fillStyle = "rgba(70,58,48,.5)"; x.fillRect(i * W, y, 1.6, h); x.fillRect(i * W, y, W, 1.6); y += h; } }
  return tex(c, [3.2, 3.2]);
}
function rug() {
  const [c, x] = canvasOf(512, 512), r = dice(3); x.fillStyle = "#e9e3d8"; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 16000; i++) { x.fillStyle = r() < .5 ? "rgba(255,255,255,.35)" : "rgba(150,138,120,.18)"; x.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1); }
  x.strokeStyle = "#39443f"; x.lineWidth = 5; x.beginPath(); x.arc(256, 256, 226, 0, 7); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(256, 256, 212, 0, 7); x.stroke(); return tex(c);
}

export const LAYOUT = {
  1: { x0: -1.2, x1: -.6, back: 0, front: .58, h: 2.32, floor: .1, side: "right", stand: [.02, .72], frame: [-1.26, .36], lights: [-.9, 2.15, .5] },
  2: { x0: .56, x1: 1.36, back: -.6, front: 0, h: 2.06, floor: .02, side: "left", stand: [.02, .66], frame: [-.34, 1.42], lights: [.96, 1.98, -.1] },
};

/** Zet de kamer op en geeft de deuren, de planken en de plekken terug. */
export function buildRoom() {
  const root = new T.Group(), M = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .8, ...o });
  const wall = M("#eff1f3", { roughness: .95 }), trim = M("#ece6da", { roughness: .45 }), dark = M("#39433f", { roughness: .6 }), white = M("#f1eee8", { roughness: .6 }), black = M("#17181a", { roughness: .35, metalness: .3 }), door = M("#d3c9ba", { roughness: .5 }), ceiling = M("#f4f1ec", { roughness: 1, emissive: "#efe9e0", emissiveIntensity: .42 });
  const add = (geo, mat, x, y, z, to = root) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, to) => add(new T.BoxGeometry(w, h, d), mat, x, y, z, to);

  const floor = add(new T.PlaneGeometry(9, 9), new T.MeshStandardMaterial({ map: laminate(), roughness: .55 }), 0, 0, 3.6); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  // Achterwand met het gat van de inbouwkast.
  const B = LAYOUT[2], s = new T.Shape([new T.Vector2(-1.62, 0), new T.Vector2(2.4, 0), new T.Vector2(2.4, 2.6), new T.Vector2(-1.62, 2.6)]); s.holes.push(new T.Path([new T.Vector2(B.x0, .0), new T.Vector2(B.x0, B.h), new T.Vector2(B.x1, B.h), new T.Vector2(B.x1, 0)]));
  const back = add(new T.ShapeGeometry(s), wall, 0, 0, 0); back.castShadow = false;
  const left = add(new T.PlaneGeometry(9, 2.6), wall, -1.62, 1.3, 4.5); left.rotation.y = Math.PI / 2; left.castShadow = false;
  const right = add(new T.PlaneGeometry(9, 2.6), wall, 2.4, 1.3, 4.5); right.rotation.y = -Math.PI / 2; right.castShadow = false;
  const top = add(new T.PlaneGeometry(9, 9), ceiling, 0, 2.6, 3.6); top.rotation.x = Math.PI / 2; top.castShadow = false;
  // Plinten en de witte buizen langs het plafond.
  box(1.16, .09, .014, trim, -.02 + -.02, .045, .007); box(1, .09, .014, trim, 1.92, .045, .007); box(.014, .09, 6, trim, -1.613, .045, 3.6);
  for (const [y, r] of [[2.5, .02], [2.42, .024]]) { const p = add(new T.CylinderGeometry(r, r, 4, 14), white, .4, y, .07); p.rotation.z = Math.PI / 2; for (const x of [-.45, 1.75]) { const k = add(new T.CylinderGeometry(r + .018, r + .018, .012, 18), white, x, y, .07); k.rotation.z = Math.PI / 2; } }

  // ---------- kast 1: donkergroene romp, deur van kurk ----------
  const A = LAYOUT[1], aw = A.x1 - A.x0, ax = (A.x0 + A.x1) / 2, ad = A.front - A.back, az = (A.front + A.back) / 2, inner = M("#5d6963", { roughness: .7 }), t = .02;
  const case1 = new T.Group(); root.add(case1); box(t, A.h, ad, dark, A.x0 + t / 2, A.h / 2, az, case1); box(t, A.h, ad, dark, A.x1 - t / 2, A.h / 2, az, case1); box(aw, t, ad, dark, ax, A.h - t / 2, az, case1); box(aw - 2 * t, A.h, .01, inner, ax, A.h / 2, A.back + .008, case1); box(aw, .07, .02, white, ax, .035, A.front - .05, case1); box(aw - 2 * t, t, ad, dark, ax, A.floor - t / 2, az, case1);
  const planks1 = []; const N1 = 6, step = (A.h - A.floor - t) / N1;
  for (let i = 0; i < N1; i++) { const y = A.floor + i * step; if (i) box(aw - 2 * t, .018, ad - .05, dark, ax, y - .009, az - .02, case1); planks1.push({ y, h: step - .02 }); }
  const hinge1 = new T.Group(); hinge1.position.set(A.x1, 0, A.front + .002); root.add(hinge1);
  const corkMap = cork(), corkMat = new T.MeshStandardMaterial({ map: corkMap, bumpMap: corkMap, bumpScale: .6, roughness: .92 }); box(aw, A.h - .085, .022, [M("#b98548"), M("#b98548"), M("#b98548"), M("#b98548"), corkMat, dark], -aw / 2, .08 + (A.h - .085) / 2, .012, hinge1);
  const grip = new T.Group(); grip.position.set(-aw + .055, 1.02, .024); hinge1.add(grip); box(.02, .3, .012, black, 0, 0, .03, grip); box(.016, .016, .03, black, 0, .13, .012, grip); box(.016, .016, .03, black, 0, -.13, .012, grip);

  // ---------- kast 2: inbouw, paneeldeur met lijst ----------
  const bw = B.x1 - B.x0, bx = (B.x0 + B.x1) / 2, case2 = new T.Group(), sidewall = M("#e4ddd1", { roughness: .9 }); root.add(case2);
  box(.02, B.h, .62, sidewall, B.x0 - .01, B.h / 2, -.31, case2); box(.02, B.h, .62, sidewall, B.x1 + .01, B.h / 2, -.31, case2); box(bw, B.h, .02, sidewall, bx, B.h / 2, B.back - .01, case2); box(bw, .02, .62, sidewall, bx, B.h + .01, -.31, case2);
  for (const x of [B.x0 - .045, B.x1 + .045]) { box(.09, B.h + .09, .022, trim, x, (B.h + .09) / 2, .011); box(.03, B.h + .09, .012, trim, x + Math.sign(x - bx) * .03, (B.h + .09) / 2, .028); } box(bw + .18, .09, .022, trim, bx, B.h + .045, .011); box(bw + .18, .03, .012, trim, bx, B.h + .075, .028);
  const wood = M("#cdb591", { roughness: .7 }), planks2 = [], P2 = [.02, .32, .62, .92]; P2.forEach((y, i) => { if (i) box(bw, .022, .52, wood, bx, y - .011, -.32, case2); planks2.push({ y, h: i ? .28 : .27 }); });
  const rail = add(new T.CylinderGeometry(.012, .012, bw, 14), M("#b9bcc0", { metalness: .9, roughness: .25 }), bx, 1.88, -.3, case2); rail.rotation.z = Math.PI / 2;
  const hinge2 = new T.Group(); hinge2.position.set(B.x0, 0, .0); root.add(hinge2);
  const dw = bw - .008, dh = B.h - .012, sw = .105, bar = (w, h, x, y, d = .034) => box(w, h, d, door, x, y, 0, hinge2), y1 = .3, y2 = 1.42, y3 = 1.52, y4 = 1.87;
  bar(sw, dh, sw / 2 + .004, dh / 2 + .008); bar(sw, dh, dw - sw / 2 + .004, dh / 2 + .008); bar(dw - 2 * sw, y1 - .008, dw / 2 + .004, (y1 + .008) / 2); bar(dw - 2 * sw, y3 - y2, dw / 2 + .004, (y2 + y3) / 2); bar(dw - 2 * sw, dh + .008 - y4, dw / 2 + .004, (y4 + dh + .008) / 2);
  bar(dw - 2 * sw, y2 - y1, dw / 2 + .004, (y1 + y2) / 2, .014); bar(dw - 2 * sw, y4 - y3, dw / 2 + .004, (y3 + y4) / 2, .014);
  // Schuine kanten langs de panelen geven de schaduwrand van een oude deur.
  for (const [a, b] of [[y1, y2], [y3, y4]]) for (const [w, h, x, y] of [[.012, b - a, sw + .01, (a + b) / 2], [.012, b - a, dw - sw - .002, (a + b) / 2], [dw - 2 * sw, .012, dw / 2 + .004, a + .006], [dw - 2 * sw, .012, dw / 2 + .004, b - .006]]) box(w, h, .024, door, x, y, .002, hinge2);
  const steel = M("#8d8578", { metalness: .8, roughness: .35 }); const key = new T.Group(); key.position.set(dw - .05, .98, .018); hinge2.add(key); const shaft = add(new T.CylinderGeometry(.004, .004, .035, 10), steel, 0, 0, .016, key); shaft.rotation.x = Math.PI / 2; const ring = add(new T.TorusGeometry(.014, .0035, 8, 20), steel, 0, 0, .042, key); ring.scale.y = 1.3;
  for (const y of [.25, 1.02, 1.8]) add(new T.CylinderGeometry(.008, .008, .085, 10), trim, B.x0 - .002, y, .022);
  hinge2.position.z = -.012;

  const mat = add(new T.CircleGeometry(.52, 64), new T.MeshStandardMaterial({ map: rug(), roughness: 1 }), .02, .006, 1.72); mat.rotation.x = -Math.PI / 2; mat.castShadow = false;
  // Lampjes in de kast; ze gaan aan als de deur opengaat.
  const lamp = (L) => { const l = new T.PointLight("#ffe2ba", 0, 2.1, 1.5); l.position.set(...L.lights); root.add(l); const g = new T.MeshStandardMaterial({ color: "#fff3dc", emissive: "#ffd49a", emissiveIntensity: 0 }); const strip = box(.012, L.h - .2, .008, g, L === A ? A.x0 + .03 : B.x0 + .012, L.h / 2, L === A ? A.front - .03 : -.04); strip.castShadow = false; return { l, g }; };
  return {
    root, door: { 1: { pivot: hinge1, open: 1.78, lamp: lamp(A) }, 2: { pivot: hinge2, open: -1.75, lamp: lamp(B) } },
    planks: { 1: planks1, 2: planks2 }, inside: { 1: { x: ax, w: aw - 2 * t - .02, z: A.back + .2, front: A.front - .14 }, 2: { x: bx, w: bw - .03, z: -.34, front: -.16 } }, rail: { y: 1.88, z: -.3 },
  };
}

/** Kartonnen doos voor wat nieuw is. */
export function parcel() {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: "#c49a68", roughness: .9, side: T.DoubleSide }), tape = new T.MeshStandardMaterial({ color: "#e2cfa9", roughness: .5 }); const b = (w, h, d, x, y, z, rx = 0, rz = 0, q = m) => { const k = new T.Mesh(new T.BoxGeometry(w, h, d), q); k.position.set(x, y, z); k.rotation.set(rx, 0, rz); k.castShadow = k.receiveShadow = true; g.add(k); };
  b(.4, .26, .008, 0, .13, .15); b(.4, .26, .008, 0, .13, -.15); b(.008, .26, .3, .2, .13, 0); b(.008, .26, .3, -.2, .13, 0); b(.4, .008, .3, 0, .006, 0); b(.4, .008, .13, 0, .225, .195, .75); b(.4, .008, .13, 0, .3, -.19, 1.1); b(.13, .008, .3, .245, .225, 0, 0, -.75); b(.13, .008, .3, -.245, .225, 0, 0, .75); b(.05, .1, .009, 0, .2, .1505, 0, 0, tape); return g;
}
/** Wasmand; de proppen erin hebben de kleur van wat er in de was ligt. */
export function basket(colors) {
  const g = new T.Group(), [c, x] = canvasOf(256, 128); x.fillStyle = "#cbb591"; x.fillRect(0, 0, 256, 128); for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { x.fillStyle = (i + j) % 2 ? "#b79f79" : "#dcc9a8"; x.fillRect(i * 16 + 1, j * 16 + 2, 14, 12); }
  const k = new T.Mesh(new T.CylinderGeometry(.17, .14, .3, 28, 1, true), new T.MeshStandardMaterial({ map: tex(c, [3, 1.4]), roughness: .9, side: T.DoubleSide })); k.position.y = .15; const rim = new T.Mesh(new T.TorusGeometry(.17, .011, 8, 36), new T.MeshStandardMaterial({ color: "#a98f68", roughness: .8 })); rim.rotation.x = Math.PI / 2; rim.position.y = .3; g.add(k, rim);
  colors.slice(0, 7).forEach((col, i) => { const s = new T.SphereGeometry(.075, 14, 10), p = s.attributes.position; for (let q = 0; q < p.count; q++) { const a = p.getX(q), b = p.getY(q), d = p.getZ(q), f = 1 + .22 * Math.sin(a * 70 + i) * Math.cos(d * 60 + b * 50); p.setXYZ(q, a * f * 1.15, b * f * .72, d * f * 1.1); } s.computeVertexNormals(); const m = new T.Mesh(s, cloth({ color: col, vertexColors: false })), a = i * 2.4, r = i ? .075 : 0; m.position.set(Math.cos(a) * r, .25 + (i % 3) * .022, Math.sin(a) * r); m.rotation.y = i; g.add(m); });
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g;
}
/** Kledinghanger. */
export function hanger(w) {
  const g = new T.Group(), wood = new T.MeshStandardMaterial({ color: "#9b7047", roughness: .5 }), steel = new T.MeshStandardMaterial({ color: "#b9bcc0", metalness: .9, roughness: .3 });
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.CylinderGeometry(.008, .011, w * .46, 8), wood); m.position.set(s * w * .2, -.035, 0); m.rotation.z = s * 1.28; g.add(m); }
  const hook = new T.Mesh(new T.TorusGeometry(.018, .0028, 8, 20, 4.2), steel); hook.position.y = .03; hook.rotation.z = -.9; g.add(hook); const stem = new T.Mesh(new T.CylinderGeometry(.0028, .0028, .04, 8), steel); stem.position.y = -.006; g.add(stem); g.children.forEach((m) => { m.castShadow = true; }); return g;
}
