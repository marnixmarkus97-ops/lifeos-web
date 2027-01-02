// Gezicht, ogen, wimpers en haar van het mannetje. Alles wordt hier getekend of berekend; er zit geen foto van iemand in.
import * as T from "./three.js";
import { topology, SKIN, COUNT } from "./body.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
/** Toeval dat elke keer hetzelfde is, zodat je haar niet verspringt. */
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- gezicht ----------
const BOX = { w: .2, lo: .15, hi: .13 }; // meters rond de ogen die op het plaatje passen
/** Kleur boven op de huid: lippen, wenkbrauwen, blos en een zweem baard. Recht van voren op het gezicht gelegd. */
function facePaint(B, hair) {
  const S = 1024, H = Math.round((S * (BOX.lo + BOX.hi)) / BOX.w), c = canvasOf(S, H), x = c.getContext("2d"), k = S / BOX.w, ey = B.eye[1], X = (v) => S / 2 + v * k, Y = (y) => (ey + BOX.hi - y) * k, j = B.joint, man = B.sex !== "vrouw", rnd = dice(7);
  const glow = (px, py, rx, ry, rgb, a) => { x.save(); x.translate(X(px), Y(py)); x.scale(rx * k, ry * k); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.5, `rgba(${rgb},${a * .55})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
  const ex = B.eye[0], lip = B.lips;
  for (const s of [-1, 1]) { glow(s * ex * 1.35, ey - .035, .026, .02, "214,92,78", man ? .16 : .24); glow(s * ex, ey - .012, .019, .008, "120,62,66", .13); glow(s * ex, ey + .006, .02, .011, "130,70,64", man ? .14 : .22); }
  glow(0, ey - .036, .014, .014, "206,84,70", .17);
  if (man) { glow(0, lip.y - .03, .05, .03, "70,62,66", .17); for (const s of [-1, 1]) glow(s * .045, lip.y - .012, .024, .045, "70,62,66", .13); glow(0, lip.y + .014, .03, .009, "70,62,66", .14);
    for (let i = 0; i < 5200; i++) { const a = (rnd() - .5) * .13, b = lip.y + .02 - rnd() * .065, d = Math.hypot(a / .03, (b - lip.y + .002) / .011); if (d < 1 || b > lip.y + .018 - Math.abs(a) * .1 + Math.max(0, Math.abs(a) - .035) * 1.4) continue; x.fillStyle = `rgba(48,38,36,${.1 + rnd() * .16})`; x.fillRect(X(a), Y(b), 1.3, 2.2); } }
  // Lippen: een boog met een kuiltje erboven, zacht aan de rand.
  const w = lip.w * k, mx = S / 2, my = Y(lip.y), up = lip.up * k, lo = lip.lo * k, mouth = () => { x.beginPath(); x.moveTo(mx - w, my); x.bezierCurveTo(mx - w * .6, my - up * .75, mx - w * .32, my - up * 1.12, mx - w * .13, my - up); x.quadraticCurveTo(mx, my - up * .78, mx + w * .13, my - up); x.bezierCurveTo(mx + w * .32, my - up * 1.12, mx + w * .6, my - up * .75, mx + w, my); x.bezierCurveTo(mx + w * .6, my + lo * .95, mx + w * .3, my + lo * 1.08, mx, my + lo * 1.06); x.bezierCurveTo(mx - w * .3, my + lo * 1.08, mx - w * .6, my + lo * .95, mx - w, my); x.closePath(); };
  x.save(); x.filter = "blur(5px)"; x.fillStyle = man ? "rgba(170,84,76,.5)" : "rgba(186,66,74,.66)"; mouth(); x.fill(); x.filter = "blur(2px)"; x.fillStyle = man ? "rgba(168,86,78,.28)" : "rgba(190,60,72,.35)"; mouth(); x.fill(); x.restore();
  x.save(); x.filter = "blur(1.6px)"; x.strokeStyle = "rgba(84,30,30,.55)"; x.lineWidth = 3.2; x.beginPath(); x.moveTo(mx - w * .96, my - 1); x.quadraticCurveTo(mx - w * .4, my + 2, mx, my); x.quadraticCurveTo(mx + w * .4, my + 2, mx + w * .96, my - 1); x.stroke(); x.restore();
  // Wenkbrauwen: losse haartjes die naar buiten wijzen.
  const col = new T.Color(hair).multiplyScalar(.62), rgb = [col.r, col.g, col.b].map((v) => Math.round(255 * clamp(v) ** (1 / 2.2))).join(), BROW = man ? { in: .4, out: 1.74, y: .0165, h: .0046, arch: .0052, n: 520 } : { in: .44, out: 1.72, y: .02, h: .0032, arch: .007, n: 420 };
  for (const s of [-1, 1]) { x.save(); x.filter = "blur(7px)"; x.strokeStyle = `rgba(${rgb},.34)`; x.lineWidth = BROW.h * k * 1.1; x.lineCap = "round"; x.beginPath(); for (let q = 0; q <= 10; q++) { const t = q / 10, px = s * ex * mix(BROW.in, BROW.out, t), py = ey + BROW.y + BROW.arch * Math.sin(clamp(t * 1.25) * Math.PI * .78) - .005 * soft(.6, 1, t); x[q ? "lineTo" : "moveTo"](X(px), Y(py)); } x.stroke(); x.restore();
    for (let i = 0; i < BROW.n; i++) { const t = rnd() ** .92, px = ex * mix(BROW.in, BROW.out, t), py = ey + BROW.y + BROW.arch * Math.sin(clamp(t * 1.25) * Math.PI * .78) - .005 * soft(.6, 1, t), thick = BROW.h * (1 - .72 * soft(.5, 1, t)) * (.65 + .35 * soft(0, .16, t)), off = (rnd() - .5) * 2 * thick * .62, a = mix(1.25, -.28, soft(0, .55, t)) - off * 60 + (rnd() - .5) * .35, l = (.0062 - .002 * t) * (.7 + rnd() * .5); x.strokeStyle = `rgba(${rgb},${.42 + rnd() * .4})`; x.lineWidth = .9 + rnd() * 1.1; x.beginPath(); x.moveTo(X(s * px), Y(py + off)); x.quadraticCurveTo(X(s * (px + Math.cos(a) * l * .55)), Y(py + off + Math.sin(a) * l * .6), X(s * (px + Math.cos(a - .35) * l)), Y(py + off + Math.sin(a - .35) * l)); x.stroke(); } }
  // Lijntje boven het oog, waar de wimpers zitten.
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Huid met je eigen tint: zachte overgang van licht naar schaduw, poriën, en het getekende gezicht erop. */
export function skinMaterial(color) {
  const m = new T.MeshPhysicalMaterial({ color, roughness: .56, vertexColors: true, sheen: .18, sheenRoughness: .5, sheenColor: new T.Color("#ffb09a"), specularIntensity: .75 }), blank = new T.CanvasTexture(canvasOf(1, 1));
  m.userData.face = { value: blank }; m.userData.at = { value: { x: 0, y: 1.7, z: .2, w: .28 } }; m.userData.on = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.faceMap = m.userData.face; s.uniforms.faceAt = m.userData.at; s.uniforms.faceOn = m.userData.on;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;varying float vFront;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest=position;vFront=normal.z;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vRest;varying float vFront;uniform sampler2D faceMap;uniform vec4 faceAt;uniform float faceOn;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float mot=n3(vRest*38.)*.6+n3(vRest*130.)*.4;diffuseColor.rgb*=mix(vec3(1.),vec3(1.035,.965,.95),mot*.9);
vec2 fu=vec2(vRest.x/faceAt.z+.5,(vRest.y-faceAt.y)/faceAt.w);if(faceOn>.5&&fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.&&vRest.z>faceAt.x){vec4 fp=texture2D(faceMap,fu);diffuseColor.rgb=mix(diffuseColor.rgb,fp.rgb,fp.a*smoothstep(-.02,.28,vFront));}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor*=.92+.2*n3(vRest*420.);")
      .replace("#include <opaque_fragment>", `{float nl=saturate(dot(normalize(vNormal),normalize(vec3(-.22,.75,.62))));outgoingLight+=diffuseColor.rgb*vec3(.085,.026,.016)*(1.-smoothstep(0.,.55,nl))*smoothstep(-.5,.1,nl+.1);}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "huid"; return m;
}
export { BOX };
/** own: het eigen gezicht als canvas; zonder foto wordt er een gezicht getekend. */
export function paintFace(m, B, hair, own) { m.userData.face.value.dispose(); if (own) { const t = new T.CanvasTexture(own); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; m.userData.face.value = t; } else m.userData.face.value = facePaint(B, hair); m.userData.at.value = { x: B.joint.head[2] + .02, y: B.eye[1] - BOX.lo, z: BOX.w, w: BOX.lo + BOX.hi }; m.userData.on.value = 1; }

/** Twee ogen met een natte glans. Ze draaien los mee met waar hij naar kijkt: group.userData.look(x, y). */
export function eyesOf(B, iris = "#6b4a2c", skin = null) {
  const g = new T.Group(), S = 256, c = canvasOf(S * 2, S), x = c.getContext("2d"), cx = S, cy = S / 2, rnd = dice(3), R = 34; x.fillStyle = "#dcd3cc"; x.fillRect(0, 0, S * 2, S);
  const red = x.createRadialGradient(cx, cy, R, cx, cy, 110); red.addColorStop(0, "rgba(214,150,140,0)"); red.addColorStop(1, "rgba(200,120,110,.5)"); x.fillStyle = red; x.fillRect(0, 0, S * 2, S);
  const ic = new T.Color(iris), css = (q, a = 1) => { const d = ic.clone().multiplyScalar(q); return `rgba(${[d.r, d.g, d.b].map((v) => Math.round(255 * clamp(v) ** (1 / 2.2))).join()},${a})`; };
  const gr = x.createRadialGradient(cx, cy, 6, cx, cy, R); gr.addColorStop(0, css(1.5)); gr.addColorStop(.6, css(1)); gr.addColorStop(.86, css(.5)); gr.addColorStop(1, "rgba(28,20,16,0)"); x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
  for (let i = 0; i < 130; i++) { const a = rnd() * 6.283, r0 = 12 + rnd() * 3, r1 = 17 + rnd() * 9; x.strokeStyle = css(rnd() < .5 ? 2.6 : .35, .35); x.lineWidth = .8; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke(); }
  { const q = x.createLinearGradient(0, cy - 44, 0, cy + 10); q.addColorStop(0, "rgba(50,26,20,.75)"); q.addColorStop(1, "rgba(50,26,20,0)"); x.fillStyle = q; x.fillRect(0, 0, S * 2, cy + 10); } // schaduw van het ooglid
  x.fillStyle = "#0c0908"; x.beginPath(); x.arc(cx, cy, 11.5, 0, 7); x.fill();
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; const mat = new T.MeshPhysicalMaterial({ map, roughness: .22, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .7 }), balls = [];
  // Met je eigen foto erop kijken je eigen ogen je aan: dezelfde projectie als op de huid eromheen.
  if (skin) { mat.onBeforeCompile = (s) => { s.uniforms.faceMap = skin.userData.face; s.uniforms.faceAt = skin.userData.at; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;uniform vec4 faceAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvec3 w0=(modelMatrix*vec4(position,1.)).xyz;vAt=vec2(position.x+eyeAt.x,position.y+eyeAt.y);vAt=vec2(vAt.x/faceAt.z+.5,(vAt.y-faceAt.y)/faceAt.w);").replace("uniform vec4 faceAt;", "uniform vec4 faceAt;attribute vec2 eyeAt;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;uniform sampler2D faceMap;").replace("#include <map_fragment>", "#include <map_fragment>\n{vec4 e=texture2D(faceMap,vAt);diffuseColor.rgb=mix(diffuseColor.rgb,e.rgb,e.a);}"); }; mat.customProgramCacheKey = () => "oog"; }
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.SphereGeometry(B.eye[3] * .985, 40, 28), mat); m.geometry.rotateY(-Math.PI / 2); m.position.set(s * B.eye[0], B.eye[1], B.eye[2]); if (skin) { const n = m.geometry.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = s * B.eye[0]; a[i * 2 + 1] = B.eye[1]; } m.geometry.setAttribute("eyeAt", new T.BufferAttribute(a, 2)); } m.receiveShadow = true; g.add(m); balls.push(m); }
  g.userData.look = (a, b) => balls.forEach((m) => m.rotation.set(b, a, 0)); g.userData.look(0, 0); return g;
}
/** Wimpers: smalle strookjes op de rand van het ooglid, met getekende haartjes. */
export function lashesOf(B) {
  const t = topology(), n = COUNT - SKIN, geo = new T.BufferGeometry(), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = 3; sw[i * 4] = 1; } const uv = new Float32Array(n * 2), P = B.pos, [ex, ey, ez] = B.eye, far = []; let lo = 9, hi = 0;
  for (let i = 0; i < n; i++) { const v = SKIN + i, d = Math.hypot(Math.abs(P[v * 3]) - ex, P[v * 3 + 1] - ey, P[v * 3 + 2] - ez); far.push(d); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  for (let i = 0; i < n; i++) { const v = SKIN + i, up = P[v * 3 + 1] > ey - .002; uv[i * 2] = .5 + (Math.abs(P[v * 3]) - ex) / .045; uv[i * 2 + 1] = (up ? 0 : .5) + .49 * clamp((far[i] - lo) / (hi - lo)); } // wortel bij het oog, punt ervan af
  const A = (k, a, s) => geo.setAttribute(k, new T.BufferAttribute(a, s)); A("position", B.pos.slice(SKIN * 3), 3); A("normal", B.nor.slice(SKIN * 3), 3); A("uv", uv, 2); A("skinIndex", si, 4); A("skinWeight", sw, 4); geo.setIndex(new T.BufferAttribute(Uint16Array.from(t.lash, (i) => i - SKIN), 1)); return geo;
}

// ---------- haar ----------
/**
 * Haar uit honderden smalle plukjes die vanuit de kruin over het hoofd lopen, met een laagje eronder zodat er nooit huid doorheen schijnt.
 * line(x, y, z) is onder nul waar haar groeit, in maten van een gewoon hoofd. Geeft hetzelfde soort net als een kledingstuk.
 */
export function hairOf(B, long, line) {
  const { tri, si } = topology(), H = B.skull, K = (x, y, z) => line(x / H.w, 1.794 + (y - H.top) / H.h, (z - H.z) / H.d - .004), P = B.pos, N = B.nor, rnd = dice(11), pos = [], nor = [], uv = [], col = [], idx = [], SI = [], SW = [], ear = B.joint["eye.L"][1] - .03, man = B.sex !== "vrouw";
  const put = (p, n, u, v, c, low = 0) => { pos.push(...p); nor.push(...n); uv.push(u, v); col.push(c, c, c); SI.push(3, 2, 0, 0); SW.push(1 - low, low, 0, 0); return pos.length / 3 - 1; };
  const id = new Map(), roots = [], lift = long ? .0045 : .0035;
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]]; if (v.some((q) => si[q * 4] !== 3 || P[q * 3 + 1] < ear - .09)) continue; const d = v.map((q) => K(P[q * 3], P[q * 3 + 1], P[q * 3 + 2])); if (!d.every((q) => q < .006)) continue;
    if (v.some((q) => Math.abs(P[q * 3]) > H.w * .072 && P[q * 3 + 1] < ear + .038 && P[q * 3 + 1] > ear - .05 && P[q * 3 + 2] > H.z - .045 * H.d && P[q * 3 + 2] < H.z + .035 * H.d)) continue; // niet op de oren
    if (d.every((q) => q < -.003)) idx.push(...v.map((q, i) => { if (!id.has(q)) { const g = lift * soft(.004, -.016, d[i]), n = [N[q * 3], N[q * 3 + 1], N[q * 3 + 2]]; id.set(q, put([0, 1, 2].map((a) => P[q * 3 + a] + n[a] * g), n, .5, .5, .5)); } return id.get(q); }));
    const a = v.map((q) => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]), e = [0, 1].map((i) => a[i + 1].map((w, k) => w - a[0][k])), area = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2; roots.push([a, v, area]);
  }
  const all = roots.reduce((s, r) => s + r[2], 0), COUNTS = long ? 2300 : 3000, crown = [.012, H.top, H.z - .028 * H.d];
  const field = long ? (x, y, z) => mix(B.near(x, y, z), B.soft(x, y, z), .8) : B.near, surf = (p) => { const e = .005, n = [field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)]; if (p[0] < 0) n[0] = field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]); const l = Math.hypot(...n) || 1; return n.map((v) => v / l); };
  for (const [a, , area] of roots) { let n = (area / all) * COUNTS; n = (n | 0) + (rnd() < n % 1 ? 1 : 0);
    for (let q = 0; q < n; q++) {
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } let p = a[0].map((w, k) => w + (a[1][k] - w) * u + (a[2][k] - w) * v), m = surf(p); const d0 = -K(...p), top = soft(H.top - .075, H.top - .02, p[1]), front = soft(H.z + .01, H.z + .07, p[2]), part = .024;
      // Richting: weg van de kruin. Boven op het hoofd naar voren en iets opzij; lang haar valt vanuit de scheiding naar beide kanten.
      let dir = p.map((w, k) => w - crown[k]); const r = Math.hypot(dir[0], dir[2]) || 1; dir = [dir[0] / r, -.35, dir[2] / r]; if (!long) { const k = top * (.35 + .65 * front); dir = [mix(dir[0], .75 + .15 * rnd(), k), mix(dir[1], .25, k), mix(dir[2], .55 - 1.0 * soft(.5, 1, front), k)]; } else { const sd = p[0] > part ? 1 : -1; dir = [mix(dir[0], sd * 1.1, top * .9), mix(dir[1], -.3, top), mix(dir[2], -.28, top * .9)]; }
      dir = dir.map((w) => w + (rnd() - .5) * (long ? .12 : .3)); { const q = dir[0] * m[0] + dir[1] * m[1] + dir[2] * m[2]; dir = dir.map((w, k) => w - m[k] * q); const l = Math.hypot(...dir); if (l < .12) continue; dir = dir.map((w) => w / l); } const len = (long ? .3 + .07 * rnd() : mix(.017, .055, top) * (.75 + .5 * rnd())) * (long ? 1 : soft(-.002, .02, d0) * .7 + .3), M = long ? 13 : 5, step = len / M, wide = (long ? .0062 : .0042) * (.7 + .6 * rnd()), tone = .66 + .5 * rnd() ** 1.4, puff = long ? .0045 + .006 * rnd() : mix(.0035, .0165, top * (.6 + .4 * front)) * (.5 + .6 * rnd()), wave = rnd() * 6.28; let prev = null, gone = false;
      for (let s = 0; s <= M; s++) {
        const t = s / M; if (s) {
          const g = long ? soft(H.top - .05, ear, p[1]) * soft(H.z + .07, H.z + .035, p[2]) : 0; dir = dir.map((w, k) => mix(w, [0, -1, 0][k], g * .5)); const dn = dir[0] * m[0] + dir[1] * m[1] + dir[2] * m[2]; let w = dir.map((c, k) => c - m[k] * dn * (B.near(...p) < .03 ? 1 : .15)); const l = Math.hypot(...w) || 1; w = w.map((c) => c / l); dir = w.map((c, k) => mix(dir[k], c, .8)); p = p.map((c, k) => c + w[k] * step); if (long && p[1] < ear) p[0] += Math.sin(wave + s * .8) * .0011;
          if (long && p[1] < ear - .03) { // onder de oren valt het haar recht, voor of achter de schouder langs
            const fall = p[2] > H.z - .01 ? 1 : -1; dir = [dir[0] * .6, -1, fall * .05]; for (let q = 0; q < 14 && field(...p) < puff + .008; q++) p[2] += fall * .006; if (Math.abs(p[0]) > H.w * .098) p[0] += (Math.sign(p[0]) * H.w * .098 - p[0]) * .35; const k = surf(p); m = m.map((c, i) => mix(c, i === 2 ? fall : i ? 0 : Math.sign(p[0]) * .5, .3) * .8 + k[i] * .2);
          } else { m = surf(p); const want = (long ? puff + .004 : puff * Math.sin(Math.PI * clamp(.18 + t * .7))), have = field(...p); p = p.map((c, k) => c + m[k] * (want - have)); }
          if (long) { const top = H.w * .083 + puff, x = Math.abs(p[0]); if (x > top && p[1] < ear + .07) p[0] = Math.sign(p[0]) * mix(x, top, .8); }
          if (long && p[2] > H.z + .045 && p[1] < H.top - .035 && Math.abs(p[0]) < H.w * .07) gone = true;
        } else p = p.map((c, k) => c + m[k] * .0015);
        if (gone) break; const sideV = [dir[1] * m[2] - dir[2] * m[1], dir[2] * m[0] - dir[0] * m[2], dir[0] * m[1] - dir[1] * m[0]], sl = Math.hypot(...sideV) || 1, half = wide * (s === M ? .12 : Math.min(1, .55 + t * 1.6) * (1 - .5 * t * t)) / 2, c = tone * (.62 + .5 * soft(0, .5, t)), low = clamp((1.56 - p[1]) / .12);
        const q0 = put(p.map((w, k) => w - (sideV[k] / sl) * half), m.map((w, k) => w - (sideV[k] / sl) * .45), 0, t, c, low), q1 = put(p.map((w, k) => w + (sideV[k] / sl) * half), m.map((w, k) => w + (sideV[k] / sl) * .45), 1, t, c, low); if (prev) idx.push(prev[0], prev[1], q1, prev[0], q1, q0); prev = [q0, q1];
      }
    } }
  const V = pos.length / 3; return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Float32Array(col), si: new Uint16Array(SI), sw: new Float32Array(SW), back: new Float32Array(V), loose: new Float32Array(V), tri: new Uint32Array(idx), count: V };
}
export const hairMaterial = (color) => new T.MeshPhysicalMaterial({ color, roughness: .5, vertexColors: true, side: T.DoubleSide, sheen: .35, sheenRoughness: .35, sheenColor: new T.Color("#ffe6c8"), specularIntensity: .7 });
/** Losse haartjes, dicht bij het ooglid en dun naar de punt. Het strookje loopt in het plaatje van links naar rechts. */
export function lashMaterial() {
  const c = canvasOf(512, 128), x = c.getContext("2d"), rnd = dice(5); x.strokeStyle = "#1a110d"; x.lineCap = "round"; for (const [y0, n, l, a] of [[127, 170, 40, .8], [63, 60, 24, .3]]) for (let i = 0; i < n; i++) { const p = rnd() * 512, h = l * (.7 + rnd() * .5); x.lineWidth = 1.5; x.globalAlpha = a; x.beginPath(); x.moveTo(p, y0); x.quadraticCurveTo(p + 2, y0 - h * .5, p + 4 + (p - 200) * .03, y0 - h); x.stroke(); }
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; return new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: true, depthWrite: false });
}
