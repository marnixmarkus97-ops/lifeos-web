// Jouw eigen gezicht op het hoofd. De foto blijft op dit apparaat: hier wordt alleen gemeten en getekend, er wordt niets verstuurd.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, med = (a) => a.sort((p, q) => p - q)[a.length >> 1];

/** Binnenlicht maakt huid op een foto rood en donker; in de kamer komt daar nog warm licht bij. Daarom iets lichter en minder verzadigd. */
function evenSkin(c) { const l = .3 * c[0] + .59 * c[1] + .11 * c[2], k = clamp(Math.max(l * 1.16, l + 14), 0, 214) / Math.max(1, l); return [c[0] * .8 + l * .2 - 3, c[1] * .8 + l * .2 + 5, c[2] * .8 + l * .2].map((v) => clamp(v * k, 0, 245)); }

/** Zoekt op een uitgesneden hoofd (van kruin tot kin) de ogen, de mond en de breedte per hoogte, en de kleur van je huid, haar en ogen. */
export function readFace(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = 420 / ih, W = Math.round(iw * k), H = 420, c = canvasOf(W, H), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && d[(j * W + i) * 4 + 3] > 128, L = new Float32Array(W * H); for (let i = 0; i < W * H; i++) L[i] = d[i * 4 + 3] > 128 ? .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2] : 255;
  const S = new Float64Array((W + 1) * (H + 1)); for (let j = 0; j < H; j++) { let s = 0; for (let i = 0; i < W; i++) { s += L[j * W + i]; S[(j + 1) * (W + 1) + i + 1] = S[j * (W + 1) + i + 1] + s; } }
  const avg = (a, b, r, q = r) => { const l = clamp(Math.round(a - r), 0, W - 1), t = clamp(Math.round(b - q), 0, H - 1), R = clamp(Math.round(a + r) + 1, l + 1, W), B = clamp(Math.round(b + q) + 1, t + 1, H), w = W + 1; return (S[B * w + R] - S[t * w + R] - S[B * w + l] + S[t * w + l]) / ((R - l) * (B - t)); };
  let top = H, chin = 0; const rows = []; for (let j = 0; j < H; j++) { let a = -1, b = -1; for (let i = 0; i < W; i++) if (on(i, j)) { if (a < 0) a = i; b = i; } rows.push(a < 0 ? null : [a, b + 1]); if (a >= 0) { top = Math.min(top, j); chin = j; } }
  const mid = (v) => rows[Math.round(mix(top, chin, v))] || [0, W], [l, r] = mid(.62), cx = (l + r) / 2, fw = r - l, h = chin - top;
  // Een oog is een donker rondje met licht ernaast aan alle kanten; een wenkbrauw is naast zich ook donker.
  const rad = fw * .026, seen = []; for (let j = top + h * .4; j < top + h * .68; j += 1) for (let i = cx - fw * .36; i < cx + fw * .36; i += 1) { if (Math.abs(i - cx) < fw * .11 || !on(i | 0, j | 0)) continue; const m = avg(i, j, rad), q = rad * 2.5, s = Math.min(avg(i - q, j, rad * .7), avg(i + q, j, rad * .7), avg(i, j + q * .95, rad * .8) + 6, avg(i, j - q * 1.1, rad * .6) + 14) - m; if (s > 4) seen.push([i, j, s]); }
  let best = null; const left = seen.filter((p) => p[0] < cx).sort((p, q) => q[2] - p[2]).slice(0, 160), right = seen.filter((p) => p[0] > cx).sort((p, q) => q[2] - p[2]).slice(0, 160);
  for (const a of left) for (const b of right) { const w = b[0] - a[0], tilt = Math.abs(a[1] - b[1]), off = Math.abs((a[0] + b[0]) / 2 - cx); if (w < fw * .32 || w > fw * .62 || tilt > fw * .07) continue; const s = a[2] + b[2] - tilt * 1.5 - off * .8 - Math.abs(w / fw - .45) * 60 - Math.abs((a[1] - top) / h - .54) * 60; if (!best || s > best.s) best = { s, a, b }; }
  const eyes = best ? [[best.a[0], best.a[1]], [best.b[0], best.b[1]]] : [[cx - fw * .225, top + h * .535], [cx + fw * .225, top + h * .535]], ey = (eyes[0][1] + eyes[1][1]) / 2, ex = (eyes[0][0] + eyes[1][0]) / 2, gap = eyes[1][0] - eyes[0][0];
  // De mond: de donkerste smalle streep onder de neus.
  let mouth = ey + (chin - ey) * .62, low = -9; for (let j = ey + (chin - ey) * .5; j < ey + (chin - ey) * .76; j += 1) { const s = (avg(ex, j - 5, gap * .22, 1) + avg(ex, j + 5, gap * .22, 1)) / 2 - avg(ex, j, gap * .22, 1) - Math.abs((j - ey) / (chin - ey) - .62) * 30; if (s > low) { low = s; mouth = j; } }
  const pick = (a, b, w, q) => { const o = [[], [], []]; for (let j = b - q; j <= b + q; j += 1) for (let i = a - w; i <= a + w; i += 1) { const I = i | 0, J = j | 0; if (on(I, J)) for (let n = 0; n < 3; n++) o[n].push(d[(J * W + I) * 4 + n]); } return o[0].length ? o.map(med) : [190, 150, 130]; };
  const cheek = [pick(ex - gap * .55, ey + gap * .55, gap * .16, gap * .14), pick(ex + gap * .55, ey + gap * .55, gap * .16, gap * .14), pick(ex, ey - gap * .55, gap * .3, gap * .1)], raw = [0, 1, 2].map((n) => med(cheek.map((q) => q[n]))), skin = evenSkin(raw), hair = pick(ex, top + h * .1, fw * .25, h * .05);
  const ring = []; for (const [a, b] of eyes) for (let q = 0; q < 24; q++) { const t = (q / 24) * 6.283, i = (a + Math.cos(t) * rad * .8) | 0, j = (b + Math.sin(t) * rad * .5) | 0; if (on(i, j)) ring.push([0, 1, 2].map((n) => d[(j * W + i) * 4 + n])); } ring.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]); const iris = ring[(ring.length * .55) | 0] || [90, 70, 50];
  return { k, W, H, top, chin, eyes, ex, ey, gap, mouth, rows, skin, hair, iris, found: !!best };
}

/** Hoeveel breder of smaller jouw gezicht is dan het gewone hoofd, van kin tot wenkbrauw. Geeft [[hoogte, keer]] voor het lijf. */
export function shapeOf(f, B) {
  const s = (2 * B.eye[0]) / f.gap, t = [], lo = B.lips.y, chin = B.chin; // meter per beeldpunt
  for (let q = 0; q <= 8; q++) { const v = q / 8, y = mix(chin + .012, B.eye[1] + .02, v), j = toPhoto(f, B, y), r = f.rows[Math.round(clamp(j, 0, f.H - 1))]; if (!r) continue; const half = ((r[1] - r[0]) / 2) * s, own = B.faceHalf(y); t.push([y, clamp(half / own, .9, 1.16)]); }
  return t.length > 4 ? t.map(([y], i) => { let a = 0, n = 0; for (let q = -2; q <= 2; q++) if (t[i + q]) { a += t[i + q][1]; n++; } return [y, a / n]; }) : null;
}
/** Hoogte op het hoofd naar rij op de foto: ogen op ogen, mond op mond, kin op kin. */
function toPhoto(f, B, y) { const [, ey] = B.eye, m = B.lips.y, c = B.chin; if (y > ey) return f.ey - ((y - ey) * f.gap) / (2 * B.eye[0]); if (y > m) return mix(f.ey, f.mouth, (ey - y) / (ey - m)); return mix(f.mouth, f.chin, (m - y) / (m - c)); }

/** Tekent de foto om naar het plaatje dat recht van voren op het hoofd ligt (zelfde vak als het getekende gezicht), met zachte randen. */
export function projectFace(img, f, B, box) {
  const S = 1024, H = Math.round((S * (box.lo + box.hi)) / box.w), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, c = canvasOf(S, H), x = c.getContext("2d", { willReadFrequently: true }), ey = B.eye[1], tilt = Math.atan2(f.eyes[1][1] - f.eyes[0][1], f.gap);
  // Recht zetten en rij voor rij op zijn plek schuiven.
  const flat = canvasOf(iw, ih), y = flat.getContext("2d"); y.translate(f.ex / f.k, f.ey / f.k); y.rotate(-tilt); y.translate(-f.ex / f.k, -f.ey / f.k); y.drawImage(img, 0, 0); const mpp = (2 * B.eye[0] * f.k) / f.gap, half = ((box.w / 2) / mpp);
  for (let j = 0; j < H; j += 2) { const Y = ey + box.hi - ((j + 1) / H) * (box.lo + box.hi), a = toPhoto(f, B, Y + .0003) / f.k, b = toPhoto(f, B, Y - .0003) / f.k, h = Math.max(.6, (Math.abs(b - a) / .0006) * ((box.lo + box.hi) / H) * 2); x.drawImage(flat, f.ex / f.k - half, a, half * 2, h, 0, j, S, 2.6); }
  const p = x.getImageData(0, 0, S, H), d = p.data, N = 48, s = canvasOf(N, N), z = s.getContext("2d", { willReadFrequently: true }); z.drawImage(c, 0, 0, N, N); const q = z.getImageData(0, 0, N, N).data, tone = f.skin, lum = (r, g, b) => .3 * r + .59 * g + .11 * b, tl = lum(...tone), hl = lum(...f.hair);
  const soften = (u, v) => { const a = clamp(u * N - .5, 0, N - 1.01), b = clamp(v * N - .5, 0, N - 1.01), i = a | 0, j = b | 0, g = (m, n) => { const o = (n * N + m) * 4; return q[o + 3] > 200 ? [q[o], q[o + 1], q[o + 2]] : tone; }, A = g(i, j), C = g(i + 1, j), D = g(i, j + 1), E = g(i + 1, j + 1); const o = [0, 1, 2].map((n) => mix(mix(A[n], C[n], a - i), mix(D[n], E[n], a - i), b - j)), al = (m, n) => q[(n * N + m) * 4 + 3]; o.push(mix(mix(al(i, j), al(i + 1, j), a - i), mix(al(i, j + 1), al(i + 1, j + 1), a - i), b - j) / 255); return o; };
  for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4, X = (i / S - .5) * box.w, Y = ey + box.hi - (j / H) * (box.lo + box.hi), m = soften(i / S, j / H); let a = (d[o + 3] / 255) * soft(.72, .98, m[3]); // de rand van de uitsnede telt niet mee
    // Het licht van je kamer halen we er voor een deel uit; naar de rand toe wordt het precies je huidskleur, dan zie je geen naad.
    const w = B.faceHalf(Y), edge = Math.max(soft(w * .4, w * .85, Math.abs(X)), soft(ey + .03, ey + .07, Y) * .8, soft(B.chin + .012, B.chin - .004, Y) * .7), str = mix(.6, 1, edge); for (let n = 0; n < 3; n++) d[o + n] = clamp(d[o + n] * clamp(tone[n] / Math.max(12, m[n]), .6, 2.1) ** str, 0, 255);
    // Haar op je voorhoofd komt van het 3D-haar; en langs de rand loopt je gezicht over in de huid.
    if (Y > ey + .034) { const l = lum(d[o], d[o + 1], d[o + 2]); a *= mix(1, soft(mix(hl, tl, .45), mix(hl, tl, .8), l), soft(ey + .034, ey + .044, Y)); a *= soft(ey + .088, ey + .06, Y); }
    a *= soft(w * .97, w * .7, Math.abs(X)) * soft(B.chin - .012, B.chin + .006, Y); d[o + 3] = a * 255;
  }
  x.putImageData(p, 0, 0); return c;
}
