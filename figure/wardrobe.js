// Het kledingspel: je kamer, je twee kasten en jij ertussen. Tik op een kast, pak iets en trek het aan.
import * as T from "./three.js";
import { solve, MOVES } from "./figure.js";
import { buildRoom, parcel, basket, hanger, LAYOUT } from "./room.js";
import { cloth, boxerCloth, geometryOf, visible, wornMesh, looseMesh, foldedMesh, loadImage, slotOf, measure, setFitness } from "./clothes3d.js";
import { checkPiece } from "./check.js";
import { readFace, shapeOf as faceShape, projectFace } from "./face.js";
import { skinMaterial, paintFace, eyesOf, lashesOf, hairMaterial, lashMaterial, BOX } from "./head.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, back = (t) => { t = clamp(t) - 1; return 1 + 2.2 * t * t * t + 1.2 * t * t; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const SKINS = ["#f3d3bd", "#e6b999", "#cf9a76", "#a8734f", "#7a4e34", "#523425"], HAIRS = ["#1d1816", "#4a2f20", "#7b5230", "#b98a4e", "#e2c88d", "#9b4a25", "#a9a6a2"];
/** Standaard: bovenkleding links, de rest rechts. Zelf verhuizen gaat voor. */
export const rackOf = (g) => g.rack || (["top", "knit", "other"].includes(g.kind) ? 1 : 2);

/** Verdeelt kleding over de planken: per soort bij elkaar, met meer planken voor wat je veel hebt. */
export function arrange(list, planks, rail) {
  const hang = rail ? list.filter((g) => g.kind === "jacket") : [], rest = list.filter((g) => !hang.includes(g)), order = ["top", "knit", "jacket", "other", "bottom", "shoes"], groups = order.map((k) => rest.filter((g) => g.kind === k)).filter((g) => g.length), rows = planks.map(() => []);
  if (groups.length > planks.length) { const tail = groups.splice(planks.length - 1).flat(); groups.push(tail); }
  const share = groups.map(() => 1); for (let left = planks.length - groups.length; left > 0; left--) { let b = -1; groups.forEach((g, i) => { if (g.length / share[i] > 3 && (b < 0 || g.length / share[i] > groups[b].length / share[b])) b = i; }); if (b < 0) break; share[b]++; }
  // Van boven naar beneden, op ooghoogte beginnen; schoenen altijd onderop.
  const used = share.reduce((a, b) => a + b, 0), shoes = groups.length && groups[groups.length - 1][0]?.kind === "shoes"; let at = planks.length - 1; if (!rail && planks.length - used > 1) at = Math.min(planks.length - 1, Math.max(used - 1, planks.length - 2));
  if (hang.length && used < planks.length) at--; // ruimte onder de jassen
  groups.forEach((g, i) => { const n = share[i], per = Math.ceil(g.length / n); for (let k = 0; k < n; k++) { const row = shoes && i === groups.length - 1 ? n - 1 - k : at--; rows[row].push(...g.slice(k * per, (k + 1) * per)); } });
  return { hang, rows };
}

const POSE = {
  idle: (t) => { const b = Math.sin(t * 1.5), s = Math.sin(t * .55) * .012; return { pelvis: [s, .965 + b * .0015, 0], torso: rot(.02, Math.sin(t * .4) * .03, -s * 1.5), chest: rot(-.02 - b * .008, 0, s), head: rot(0, 0, 0), hands: [[.285 + s, .84 + b * .003, .05], [-.285 + s, .84 + b * .003, .05]], elbow: [.35, 0, -1], feet: [{ at: [.105, .085, .01], yaw: .22, pitch: 0 }, { at: [-.105, .085, -.01], yaw: .22, pitch: 0 }] }; },
  hips: (t) => { const p = POSE.idle(t); p.pelvis = [.018, .963, 0]; p.hands = [[.205, 1.0, .055], [-.29, .84, .05]]; p.elbow = [1, -.1, -.35]; return p; },
  wow: (t) => { const p = POSE.idle(t), w = Math.sin(t * 6) * .02; p.hands = [[.36, 1.5 + w, .2], [-.36, 1.5 - w, .2]]; p.elbow = [1, -.7, -.2]; return p; },
  spread: (t) => { const p = POSE.idle(t); p.hands = [[.5, 1.12, .06], [-.5, 1.12, .06]]; p.elbow = [.3, -.8, -.6]; return p; },
};
function rot(x, y, z) { const m = new T.Matrix4().makeRotationY(y).multiply(new T.Matrix4().makeRotationX(x)).multiply(new T.Matrix4().makeRotationZ(z)).elements; return [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]]; }
const EYE = rot(0, 0, 0), lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : typeof a === "number" ? mix(a, b, t) : Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], t)])));
const plain = (p) => ({ pelvis: p.pelvis, torso: p.torso, chest: p.chest || EYE, head: p.head || EYE, hands: p.hands, elbow: p.elbow, feet: p.feet });

/**
 * data: { garments: [{ id, name, kind, img, back, dirty, rack, fresh }], wear: [id], me: { skin, hair, cut }, fit: 0..1, backdrop: url }
 * Ook: redo: [{ id, name, kind }], stukken die een nieuwe foto nodig hebben.
 * photos: [{ items: [id], status: "ready" | "wanted" | "no", url }], maker: of de computer die ze maakt aanstaat (null is onbekend).
 * host: wat de app erachter kan. onPhoto(ids, opnieuw) vraagt een foto van een combinatie aan, onPhotoNo(ids) zegt dat hij niet klopt. onWear(ids), onRack(id, kast), onAdd(), onWash(), onMe(me), onBackdrop(), onOpen(id), onToday() voor de foto van vandaag, onLists(), onSettings(), tick(). Wat er niet is, krijgt geen knop.
 */
export function wardrobe(el, data, host = {}) {
  el.classList.add("wr"); el.innerHTML = `<canvas aria-label="Je kamer met twee kledingkasten"></canvas><div class="wr-photo" hidden></div><div class="wr-tip" aria-live="polite"></div><div class="wr-top"></div><div class="wr-card" hidden></div><div class="wr-bar"></div><div class="wr-sheet" hidden></div>`;
  const canvas = el.querySelector("canvas"), tip = el.querySelector(".wr-tip"), card = el.querySelector(".wr-card"), bar = el.querySelector(".wr-bar"), topbar = el.querySelector(".wr-top"), sheet = el.querySelector(".wr-sheet"), frame = el.querySelector(".wr-photo"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" }); } catch (e) { console.error(e); el.innerHTML = `<p class="wr-none">Dit apparaat kan je kamer niet in 3D tonen.</p>`; return null; }
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.08; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .1, 30), wallColor = new T.Color("#d9d3c9"); scene.background = wallColor;
  // Zacht licht van rondom, uit een getekende studio.
  { const s = new T.Scene(), lit = (c, i, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; const shell = new T.Mesh(new T.SphereGeometry(9, 16, 12), new T.MeshBasicMaterial({ color: "#8f897f", side: T.BackSide })); s.add(shell); lit("#fff6e8", 5, 5, 3, 0, 6, 2); lit("#eaf2ff", 3, 3, 5, -6, 2, 4); lit("#ffe9cc", 2.4, 3, 5, 6, 2, 3); const p = new T.PMREMGenerator(gl); scene.environment = p.fromScene(s, .05).texture; scene.environmentIntensity = .95; p.dispose(); }
  const sun = new T.DirectionalLight("#fff6ea", 1.55); sun.position.set(-1.1, 5.2, 4.4); sun.target.position.set(.05, .8, .4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -1.8, near: .5, far: 11 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 5; scene.add(sun, sun.target);
  const room = buildRoom(); scene.add(room.root); const things = new T.Group(); room.root.add(things);
  const catcher = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShadowMaterial({ opacity: .32 })); catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; catcher.visible = false; scene.add(catcher);

  // ---------- jij ----------
  const sex = () => (data.me?.body === "vrouw" ? "vrouw" : "man"); let lijf = setFitness(data.fit ?? .3, data.me?.build || 0, sex());
  const me = new T.Group(); me.position.set(0, 0, 1.72); scene.add(me);
  const bones = Array.from({ length: 14 }, () => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), skel = new T.Skeleton(bones, bones.map(() => new T.Matrix4())), I = new T.Matrix4();
  const hang = (mesh) => { mesh.bindMode = "detached"; mesh.bind(skel, I); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; me.add(mesh); return mesh; };
  const skin = skinMaterial(data.me?.skin || SKINS[1]), body = hang(new T.SkinnedMesh(geometryOf("me"), skin)), hairMat = hairMaterial(data.me?.hair || HAIRS[1]), lashMat = lashMaterial(); let hair = null, head = null, eyes3 = null, lashes = null;
  let hearts; const boxer = hang(new T.SkinnedMesh(geometryOf("boxer"), (hearts = boxerCloth()))), top0 = cloth({ color: "#2b2b30" }); boxer.userData.cut = "boxer"; let bra = null;
  const face = new T.Group(); face.matrixAutoUpdate = false; me.add(face);
  /** Ogen, wimpers en getekend gezicht horen bij dit lijf en deze haarkleur. */
  function makeFace() { if (eyes3) { face.remove(eyes3); drop(eyes3); } if (lashes) { me.remove(lashes); lashes.geometry.dispose(); } const own = head && projectFace(head.img, head.read, lijf, BOX); eyes3 = eyesOf(lijf, undefined, own && skin); face.add(eyes3); lashes = hang(new T.SkinnedMesh(lashesOf(lijf), lashMat)); lashes.castShadow = false; lashes.visible = !head; paintFace(skin, lijf, data.me?.hair || HAIRS[1], own); if (bra) { me.remove(bra); bra.geometry.dispose(); bra = null; } if (lijf.sex === "vrouw") { bra = hang(new T.SkinnedMesh(geometryOf("bra"), top0)); bra.userData.cut = "bra"; boxer.material = top0; } else boxer.material = hearts; me.scale.setScalar(lijf.sex === "vrouw" ? .935 : 1); }
  const worn = new Map(); // plek -> { g, mesh }
  let myYaw = 0, spinFrom = null, mood = "idle", moodUntil = 0, walkTo = null, walkK = 0, clock = 0, nowPose = plain(POSE.idle(0));

  function dressHair() { if (hair) { me.remove(hair); hair.geometry.dispose(); hair = null; } const cut = data.me?.cut || "hair"; if (cut === "bald") return; hair = hang(new T.SkinnedMesh(geometryOf(cut), hairMat)); const hat = worn.get("head")?.mesh.userData.cut; if (hat) hair.geometry.setIndex(new T.BufferAttribute(visible(cut, [hat]), 1)); }
  /** Een pet past zich aan het hoofd van je foto aan. */
  function fitHat() { const w = worn.get("head"); if (!w) return; const g = geometryOf(w.mesh.userData.cut); w.mesh.geometry.dispose(); w.mesh.geometry = g; }
  /** Jouw hoofd van je foto, met je eigen huidskleur op de rest. */
  async function putHead(url) {
    let h = null; if (url) try { const img = await loadImage(url); h = { img, read: readFace(img) }; h.shape = faceShape(h.read, setFitness(data.fit ?? .3, data.me?.build || 0, sex())); } catch (e) { console.error(e); h = null; say("Je foto openen lukte niet"); }
    head = h; const css = (q) => skin.color.clone().setRGB(...q.map((v) => v / 255), T.SRGBColorSpace); if (head) { skin.color.copy(css(head.read.skin)); hairMat.color.copy(css(head.read.hair)).multiplyScalar(1.25); } else { skin.color.set(data.me?.skin || SKINS[1]); hairMat.color.set(data.me?.hair || HAIRS[1]); }
    reshape(true);
  }
  /** Lijf en kleding opnieuw om je bouw leggen. */
  function reshape(anew = false) { const was = anew ? null : lijf; lijf = setFitness(data.fit ?? .3, data.me?.build || 0, sex(), head?.shape); if (was !== lijf) makeFace(); const swap = (m, n) => { m.geometry.dispose(); const old = m.geometry.attributes.color, g = geometryOf(n); if (n === "shoes" || n === "boots") g.setAttribute("color", old.clone()); m.geometry = g; }; swap(body, "me"); swap(boxer, "boxer"); for (const w of worn.values()) swap(w.mesh, w.mesh.userData.cut); fitHat(); if (was !== lijf) dressHair(); layers(); }
  /** Wat onder andere kleding zit niet tekenen. */
  const rain = () => /regenl|rijl/i.test(worn.get("shoes")?.g.name || ""); // die draag je over je broek
  function layers() {
    const c = (s) => worn.get(s)?.mesh?.userData.cut, jacket = c("jacket"), knit = c("knit"), top = c("top"), low = c("bottom"), shoes = c("shoes"), all = [jacket, knit, top, low, shoes].filter(Boolean); boxer.visible = !low;
    const show = (mesh, name, over) => { if (mesh) mesh.geometry.setIndex(new T.BufferAttribute(visible(name, over.filter(Boolean)), 1)); };
    show(body, "me", [...all, ...(low ? [] : ["boxer"]), ...(bra ? ["bra"] : [])]); show(worn.get("top")?.mesh, top, [knit, jacket]); show(worn.get("knit")?.mesh, knit, [jacket]); show(worn.get("bottom")?.mesh, low, [top, knit, jacket, shoes === "boots" && rain() ? shoes : null]); show(boxer, "boxer", [top, knit, jacket]); if (bra) bra.visible = !top && !knit; if (shoes && !rain()) show(worn.get("shoes").mesh, shoes, [low]);
  }

  // ---------- plaatjes en stukken ----------
  const pics = new Map(), pic = (u) => { if (!u) return Promise.resolve(null); if (!pics.has(u)) pics.set(u, loadImage(u).catch((e) => { pics.delete(u); throw e; })); return pics.get(u); };
  const pieces = new Map(); // id -> { g, home, node, shape }
  const byId = (id) => data.garments.find((g) => g.id === id);
  const isWorn = (id) => [...worn.values()].some((w) => w.g.id === id);
  const drop = (o) => { o?.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); for (const k of [].concat(m.material)) { k.map?.dispose(); k.userData.back?.dispose(); k.dispose(); } } }); };
  function spots() {
    const at = new Map(), here = data.garments.filter((g) => g.img && !isWorn(g.id)), box = here.filter((g) => g.fresh);
    for (const n of [1, 2]) {
      const list = here.filter((g) => !g.fresh && rackOf(g) === n), { hang: up, rows } = arrange(list, room.planks[n], n === 2), I = room.inside[n];
      rows.forEach((row, r) => { const p = room.planks[n][r], shoe = (g) => g.kind === "shoes", W = I.w - .24, k = row.length; row.forEach((g, i) => { const x = I.x + (k < 2 ? 0 : k === 2 ? (i - .5) * Math.min(W, .27) : (i / (k - 1) - .5) * W), over = k > 1 && W / (k - 1) < .24 ? (k - 1 - i) * Math.min(.052, .24 / (k - 1)) : 0; at.set(g.id, { n, how: shoe(g) || g.kind === "other" ? "stand" : "fold", pos: [x, p.y + (shoe(g) ? .075 : g.kind === "other" ? .115 : .118), I.front - .07 - over], rot: shoe(g) ? [-.1, 0, 0] : [-.3, 0, 0], order: i + r * 3 }); }); });
      up.forEach((g, i) => { const k = up.length, W = I.w - .3, x = I.x + (k < 2 ? 0 : (i / (k - 1) - .5) * W); at.set(g.id, { n, how: "hang", pos: [x, room.rail.y - .045, room.rail.z], rot: [0, k < 2 ? .35 : k < 4 ? .8 : 1.05, 0], order: i }); });
    }
    box.forEach((g, i) => at.set(g.id, { n: 0, how: "box", pos: [PARCEL[0] + (i % 3 - 1) * .09, .24 + (i % 2) * .03, PARCEL[2] - .02 * i], rot: [-.25, .2 * (i % 3 - 1), .08 * (i % 2 ? 1 : -1)], order: i }));
    return at;
  }
  const PARCEL = [-.66, 0, 1.45], BASKET = [-.37, 0, .24]; let parcelNode = null, basketNode = null, washKey = null;
  async function shapeOf(p, how) {
    const img = await pic(p.g.img); if (!img) return null; if (how === "fold" || how === "box") return foldedMesh(p.g, img);
    const o = looseMesh(p.g, img, how === "stand" ? null : await pic(p.g.back).catch(() => null)), wrap = new T.Group(); wrap.add(o);
    if (how === "hang") { o.position.y = -o.userData.size[1] / 2 + .012; const h = hanger(o.userData.size[0] * .8); wrap.add(h); } else if (p.g.kind === "other") o.scale.setScalar(Math.min(1, .22 / Math.max(...o.userData.size))); return wrap;
  }
  let job = 0;
  /** Zet alles op zijn plek. Wat al ergens lag schuift; wat nieuw is verschijnt. */
  async function settle(now = false) {
    const my = ++job, at = spots();
    const fresh = data.garments.some((g) => g.fresh && g.img && !isWorn(g.id)); if (fresh && !parcelNode) { parcelNode = parcel(); parcelNode.position.set(...PARCEL); parcelNode.rotation.y = .25; things.add(parcelNode); } if (!fresh && parcelNode) { things.remove(parcelNode); drop(parcelNode); parcelNode = null; }
    for (const [id, p] of pieces) if (!at.has(id)) { if (p.node) { p.node.removeFromParent(); drop(p.node); } pieces.delete(id); }
    for (const [id, home] of at) {
      const g = byId(id), p = pieces.get(id) || { g, node: null, fly: null }; pieces.set(id, p); const same = p.node && p.home?.how === home.how && p.src === g.img; p.g = g; p.home = home;
      if (same) { if (!p.held) glide(p, now ? 0 : .45); continue; }
    }
    for (const [id, p] of pieces) {
      if (p.node && p.made === p.home.how && p.src === p.g.img) continue; if (my !== job) return;
      const how = p.home.how, src = p.g.img; try { const o = await shapeOf(p, how); if (!o || !pieces.has(id) || p.home.how !== how) { drop(o); continue; } if (p.node) { p.node.removeFromParent(); drop(p.node); } o.userData.id = id; p.node = o; p.made = how; p.src = src; things.add(o); o.position.set(...p.home.pos); o.rotation.set(...p.home.rot); o.scale.setScalar(openK[p.home.n] > .3 || !p.home.n ? .001 : 1); p.pop = clock; } catch (e) { console.warn("kledingstuk overgeslagen", e); }
      await new Promise((r) => setTimeout(r, 0));
    }
    wash();
  }
  async function wash() {
    const d = data.garments.filter((g) => g.dirty && g.img), key = d.map((g) => g.id).join(); if (key === washKey) return; washKey = key; if (basketNode) { things.remove(basketNode); drop(basketNode); basketNode = null; } if (!d.length) return;
    const cols = []; for (const g of d.slice(0, 7)) { const i = await pic(g.img).catch(() => null); if (i) cols.push(`rgb(${measure(i).color.map(Math.round)})`); } if (key !== washKey) return; basketNode = basket(cols); basketNode.position.set(...BASKET); things.add(basketNode);
  }
  function glide(p, dur) { if (!p.node) return; if (!dur) { p.fly = null; p.node.position.set(...p.home.pos); p.node.rotation.set(...p.home.rot); return; } p.fly = { from: p.node.position.clone(), r: [p.node.rotation.x, p.node.rotation.y, p.node.rotation.z], t0: clock, dur, lift: p.lift || 0 }; p.lift = 0; }

  // ---------- aan- en uittrekken ----------
  const flying = []; // losse stukken onderweg: { node, from, to(), t0, dur, end }
  const chestAt = (g) => new T.Vector3(me.position.x, g.kind === "bottom" ? .6 : g.kind === "shoes" ? .1 : slotOf(g) === "head" ? 1.75 : 1.2, me.position.z + .12);
  let busyWear = Promise.resolve();
  const wear = (id, o = {}) => (busyWear = busyWear.then(() => putOn(id, o)).then(() => o.quiet === false || !o.quiet ? remark(id) : null).catch((e) => { console.error(e); say("Dit stuk laden lukte niet"); }));
  async function putOn(id, { from = null, quiet = false, node = null } = {}) {
    const g = byId(id); if (!g || isWorn(id)) { drop(node); return; } const slot = slotOf(g);
    if (!slot) { drop(node); node?.removeFromParent(); say(`${g.name} kan hij nog niet dragen`); settle(); return; }
    const [img, bk] = await Promise.all([pic(g.img), pic(g.back).catch(() => null)]), mesh = wornMesh(g, img, bk); if (!mesh) { say(`${g.name} kan hij nog niet dragen`); settle(); return; }
    const old = worn.get(slot), start = from || pieces.get(id)?.node?.getWorldPosition(new T.Vector3());
    if (!quiet && start && !calm) { const n = node || looseMesh(g, img, bk); if (!node) { n.position.copy(start); n.scale.setScalar(.45); scene.add(n); } const pn = pieces.get(id)?.node; if (pn) pn.visible = false; await fly(n, () => chestAt(g), node ? .22 : .62, 1); n.removeFromParent(); drop(n); } else if (node) { node.removeFromParent(); drop(node); }
    if (old) off(slot, true); worn.set(slot, { g, mesh: hang(mesh) }); if (slot === "head") { fitHat(); dressHair(); } layers(); settle(); host.tick?.();
    if (!quiet) { if (!calm) { spinFrom = { t0: clock, dur: .95 }; } if (["top", "knit"].some((s) => worn.has(s)) && worn.has("bottom") && worn.has("shoes")) { mood = "wow"; moodUntil = clock + 2.1; sparkle(); } else { mood = "hips"; moodUntil = clock + 2.4; } }
    draw();
  }
  function off(slot, swap = false) {
    const w = worn.get(slot); if (!w) return; worn.delete(slot); me.remove(w.mesh); drop(w.mesh); if (slot === "head") dressHair();
    if (!swap) { layers(); settle(); draw(); host.tick?.(); }
  }
  const fly = (node, to, dur, scale) => new Promise((end) => flying.push({ node, from: node.position.clone(), s0: node.scale.x, s1: scale, to, t0: clock, dur, end }));

  // Glinstering als je helemaal aangekleed bent.
  const sparks = []; const starShape = new T.Shape(); for (let i = 0; i < 8; i++) { const r = i % 2 ? .0045 : .02, a = (i / 8) * Math.PI * 2; starShape[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); } const starGeo = new T.ShapeGeometry(starShape), starMat = ["#ffe2a0", "#ffffff", "#a8f0c4"].map((c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, toneMapped: false }));
  function sparkle() { if (calm) return; for (let i = 0; i < 34; i++) { const m = new T.Mesh(starGeo, starMat[i % 3]), a = Math.random() * 6.28; m.position.set(me.position.x + Math.cos(a) * .3, .5 + Math.random() * 1.2, me.position.z + Math.sin(a) * .3); m.userData = { v: [Math.cos(a) * (.25 + Math.random() * .4), .5 + Math.random() * .7, Math.sin(a) * .4], t0: clock + Math.random() * .25, life: .8 + Math.random() * .6 }; scene.add(m); sparks.push(m); } }

  // ---------- kasten, camera en lopen ----------
  let kind = null, more = false, open = 0, scenic = !!data.scenic, catwalk = null; const openK = { 1: 0, 2: 0 }, look = { p: new T.Vector3(0, 1.3, 7), t: new T.Vector3(0, 1.1, .4) };
  function go(n) { open = n; if (n) kind = null; more = false; tip.classList.remove("on"); catwalk = null; const L = LAYOUT[n]; walkTo = L ? new T.Vector3(L.stand[0], 0, L.stand[1]) : new T.Vector3(0, 0, 1.72); if (n) for (const p of pieces.values()) if (p.home?.n === n && p.node && !calm) { p.pop = clock + .28 + (p.home.order || 0) * .035; p.node.scale.setScalar(.001); } card.hidden = true; host.tick?.(); draw(); }
  /** Wat er in beeld hoort, past altijd in de vrije ruimte tussen de knoppen boven en onder. */
  function view() {
    const a = cam.aspect, f = Math.tan((cam.fov * Math.PI) / 360); let x0, x1, y0, y1, z, up = .06;
    if (scenic) { x0 = -.62; x1 = .62; y0 = 0; y1 = 1.9; z = 0; } else if (open) { [x0, x1] = LAYOUT[open].frame; y0 = -.02; y1 = open === 1 ? 2.42 : 2.24; z = open === 1 ? .58 : .15; up = .12; } else if (kind) { x0 = -.5; x1 = .5; y0 = -.02; y1 = 1.9; z = 1.72; } else { x0 = -1.32; x1 = 1.46; y0 = -.02; y1 = 2.3; z = .35; }
    const H = canvas.clientHeight || 1, high = 64, low = bar.offsetHeight + 24, free = clamp((H - high - low) / H, .3, 1), d = Math.max((x1 - x0) / 2 / (f * a), (y1 - y0) / 2 / (f * free)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - ((low - high) / H) * d * f;
    return { p: [cx, cy + d * up, z + d], t: [cx, cy, z] };
  }

  // ---------- tekst en knoppen ----------
  let hintTimer = 0; function say(text, ms = 2200) { tip.textContent = text; tip.classList.add("on"); clearTimeout(hintTimer); if (ms) hintTimer = setTimeout(() => tip.classList.remove("on"), ms); }
  /** Is er iets mis met de foto, dan hoor je dat één keer als je het stuk aantrekt. */
  const told = new Set(); async function remark(id) { const g = byId(id); if (!g?.img || told.has(id)) return; told.add(id); const [first] = await checkPiece(g).catch(() => []); if (first && isWorn(id) && !gone) say(first.text, 5200); }
  /** De hele kast nakijken: alleen wat beter kan komt in beeld. */
  async function checkAll() {
    const all = data.garments.filter((g) => g.img), bad = []; sheet.hidden = false; sheet.innerHTML = `<div class="wr-in"><b>Kast nakijken</b><p>Even kijken…</p></div>`; const box = sheet.firstChild;
    for (const g of all) { const r = await checkPiece(g).catch(() => [{ text: "De foto laden lukte niet." }]); if (r.length) bad.push([g, r[0].text]); await new Promise((ok) => setTimeout(ok)); if (gone || sheet.hidden || sheet.firstChild !== box) return; }
    box.innerHTML = `<b>Kast nakijken</b><p>${!all.length ? "Er hangt nog niets in je kast." : bad.length ? `${bad.length} van de ${all.length} ${bad.length === 1 ? "stukken kan" : "stukken kunnen"} beter.` : `Alle ${all.length} stukken staan er goed op.`}</p>${bad.length ? `<div class="wr-check">${bad.map(([g, t]) => `<button data-id="${esc(g.id)}"><img src="${esc(g.img)}" alt=""><span><b>${esc(g.name || "Kledingstuk")}</b>${esc(t)}</span></button>`).join("")}</div>` : ""}<button class="wr-go" data-ok>Klaar</button>`;
    box.querySelector("[data-ok]").onclick = () => { sheet.hidden = true; }; box.querySelectorAll("[data-id]").forEach((q) => { q.onclick = () => { sheet.hidden = true; if (host.onOpen) host.onOpen(q.dataset.id); else wear(q.dataset.id, { quiet: true }); }; });
  }
  const ICON = { check: `<path d="M5 12.500l4.500 4.500L19 7.500"/>`, walk: `<path d="M13 4.5a1.6 1.6 0 1 0 0-.01M7 21l3-6 .5-5L7 12v3M10.500 10l3-1.500 2.500 3 2.500.8M10.500 14.500l3.500 2 1 4.500"/>`, again: `<path d="M19 8a8 8 0 1 0 1 6M19 4v4h-4"/>`, wrong: `<path d="M6 6l12 12M18 6L6 18"/>`, dice: `<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01"/>`, photo: `<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M8 6l1.500-2h5L16 6"/><circle cx="12" cy="13" r="3.500"/>`, plus: `<path d="M12 5v14M5 12h14"/>`, me: `<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.8-4 3.500-6 7-6s6.200 2 7 6"/>`, more: `<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>`, lists: `<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>`, settings: `<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>`, back: `<path d="M15 5l-7 7 7 7"/>` }, icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const TABS = [["top", "Bovenstuk", ["top", "knit"]], ["bottom", "Broek", ["bottom"]], ["jacket", "Jas", ["jacket"]], ["shoes", "Schoenen", ["shoes"]]];
  function draw() {
    const ids = [...worn.values()].map((w) => w.g.id), same = (a, b) => a.length === b.length && a.every((i) => b.includes(i)), planned = (data.wear || []).filter((i) => byId(i)?.img), b = (act, ic, label, on) => `<button data-act="${act}" aria-label="${label}" ${on == null ? "" : `aria-pressed="${on}"`}>${icon(ic)}</button>`;
    const extra = [["dice", "Verras me"], ["walk", catwalk ? "Stop catwalk" : "Catwalk"], ...(host.onBackdrop ? [["photo", scenic ? "Terug naar mijn kamer" : "Achtergrond"]] : []), ...(host.onMe ? [["me", "Zo zie ik eruit"]] : []), ["check", "Kast nakijken"], ...(host.onLists ? [["lists", "Mijn lijsten"]] : []), ...(host.onSettings ? [["settings", "Instellen"]] : [])]; if (host.onAdd) extra.unshift(["add", "Nieuw kledingstuk"]);
    drawPhoto(); if (photo && photoOf(posing())?.status === "ready") extra.unshift(...(host.onPhotoNo ? [["again", "Nieuwe foto"], ["wrong", "Deze foto klopt niet"]] : []));
    topbar.innerHTML = `${open || kind ? b("close", "back", "Terug") : ""}<i></i>${host.onPhoto && posing() ? `<div class="wr-view" role="group" aria-label="Hoe je het ziet"><button data-act="solid" aria-pressed="${!photo}">3D</button><button data-act="flat" aria-pressed="${photo}">Foto</button></div><i></i>` : ""}${host.onToday ? b("today", "photo", "Foto van wat ik vandaag draag") : ""}${b("more", "more", "Meer", more)}${more ? `<div class="wr-more">${extra.map(([k, t]) => `<button data-act="${k}">${icon(ICON[k] ? k : "plus")}${t}</button>`).join("")}</div>` : ""}`;
    const tab = TABS.find((t) => t[0] === kind), at = bar.querySelector(".wr-tray")?.scrollLeft || 0; let tray = "";
    if (tab) {
      const list = data.garments.filter((g) => g.img && tab[2].includes(g.kind)).sort((p, q) => !!p.dirty - !!q.dirty), redo = host.onOpen ? (data.redo || []).filter((g) => tab[2].includes(g.kind)) : [];
      tray = `<div class="wr-tray">${list.map((g) => `<button data-wear="${esc(g.id)}" aria-pressed="${ids.includes(g.id)}"><img src="${esc(g.img)}" alt="" draggable="false"><span>${esc(g.name)}</span>${g.dirty ? "<small>In de was</small>" : ""}</button>`).join("")}${redo.map((g) => `<button data-redo="${esc(g.id)}">${icon("photo")}<span>${esc(g.name)}</span><small>Nieuwe foto nodig</small></button>`).join("")}${list.length || redo.length ? "" : `<p>Hier hangt nog niets.</p>${host.onAdd ? `<button class="wr-go" data-act="add">Toevoegen</button>` : ""}`}</div>`;
    }
    bar.innerHTML = tray + (host.onWear && ids.length && !same(ids, planned) ? `<button class="wr-go" data-act="wear">Dit trek ik aan</button>` : "") + `<div class="wr-kinds">${TABS.map(([k, t]) => `<button data-kind="${k}" aria-pressed="${kind === k}">${t}</button>`).join("")}</div>`;
    const row = bar.querySelector(".wr-tray"); if (row && row.dataset.k !== kind) row.scrollLeft = drawn === kind ? at : 0; drawn = kind;
  }
  let drawn = null;
  // ---------- foto: dezelfde combinatie op een paspop, gemaakt op je eigen computer ----------
  let photo = false, shown = "";
  /** Wat er op de foto komt: een riem of handschoenen laten we weg. Null zolang er geen boven- en onderstuk is. */
  const posing = () => { const g = [...worn.values()].map((w) => w.g); return g.some((x) => ["top", "knit", "jacket"].includes(x.kind)) && g.some((x) => x.kind === "bottom") ? g.map((x) => x.id).sort() : null; };
  const photoOf = (ids) => ids && (data.photos || []).find((p) => p.items.length === ids.length && p.items.every((i) => ids.includes(i)));
  function setPhoto(on) { const ids = posing(); photo = on; if (on) { if (open || catwalk) go(0); if (scenic) setScenic(false); if (!photoOf(ids)) host.onPhoto(ids, false); } draw(); }
  function drawPhoto() {
    const ids = photo && posing(); if (!ids) { photo = false; frame.hidden = true; shown = ""; return; }
    const p = photoOf(ids), key = JSON.stringify([ids, p?.status, p?.url, data.maker]); frame.hidden = false; if (key === shown) return; shown = key;
    if (p?.status === "ready" && p.url) { frame.innerHTML = `<img alt="Foto van je combinatie" src="${esc(p.url)}">`; frame.firstChild.onerror = () => { frame.innerHTML = `<div><b>De foto laden lukte niet</b></div>`; shown = ""; }; return; }
    frame.innerHTML = p?.status === "wanted" || p?.status === "ready" ? data.maker === false ? `<div><b>Je foto komt zodra de computer aanstaat</b><span>Je hoeft niets te doen.</span></div>` : `<div><i></i><b>Je foto wordt gemaakt</b><span>Dat duurt ongeveer een minuut.</span></div>`
      : p ? `<div><b>Deze foto klopte niet</b><span>In 3D zie je hem wel goed.</span><button class="wr-go" data-again>Probeer opnieuw</button></div>` : `<div><b>Hier is nog geen foto van</b><button class="wr-go" data-ask>Maak een foto</button></div>`;
    frame.querySelector("button")?.addEventListener("click", (e) => host.onPhoto(ids, "again" in e.target.dataset));
  }
  /** Tik in de rij: aan, of weer uit. Een los shirt kiezen doet de trui erover uit, anders zie je er niets van. */
  function pickOne(id) { const g = byId(id); if (!g) return; const w = [...worn].find(([, x]) => x.g.id === id); if (w) return off(w[0]); if (g.kind === "top" && worn.has("knit")) off("knit"); wear(id); }
  function showCard(g, actions) { card.hidden = false; card.innerHTML = `<div><b>${esc(g.name || "Nieuw stuk")}</b><span>${g.dirty ? "Ligt in de was" : g.note ? esc(g.note) : ""}</span></div>${actions.map(([k, t]) => `<button data-do="${k}">${t}</button>`).join("")}`; card.querySelectorAll("button").forEach((q) => { q.onclick = () => { card.hidden = true; const k = q.dataset.do; if (k === "off") off(slotOf(g)); else if (k === "open") host.onOpen?.(g.id); }; }); }
  function surprise() {
    const ok = (k) => data.garments.filter((g) => g.img && !g.dirty && !g.fresh && k.includes(g.kind)), one = (l) => l[Math.random() * l.length | 0], pick = [one([...ok(["top"]), ...ok(["knit"])]), one(ok(["bottom"])), one(ok(["shoes"]))].filter(Boolean); if (Math.random() < .35) { const j = one(ok(["jacket"])); if (j) pick.push(j); }
    if (!pick.length) return say("Er hangt nog niets schoons in je kast"); for (const s of [...worn.keys()]) if (!pick.some((g) => g.id === worn.get(s).g.id)) off(s, true); layers(); pick.forEach((g) => wear(g.id, { quiet: false }));
  }
  function meSheet() {
    const m = { skin: SKINS[1], hair: HAIRS[1], cut: "hair", ...data.me }, dots = (k, l) => `<div class="wr-dots">${l.map((c) => `<button data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="${k === "skin" ? "Huid" : "Haar"} ${l.indexOf(c) + 1}" aria-pressed="${m[k] === c}"></button>`).join("")}</div>`;
    sheet.hidden = false; sheet.innerHTML = `<div class="wr-in"><b>Zo zie ik eruit</b>${host.onFace ? `<button class="wr-go" data-face>${data.head ? "Andere foto van mijn gezicht" : "Mijn gezicht erop"}</button><small>Je foto blijft op je telefoon.</small>` : ""}${head ? "" : `<span>Huid</span>${dots("skin", SKINS)}<span>Haar</span>${dots("hair", HAIRS)}`}<div class="wr-seg">${[["man", "Man"], ["vrouw", "Vrouw"]].map(([v, t]) => `<button data-k="body" data-v="${v}" aria-pressed="${(m.body || "man") === v}">${t}</button>`).join("")}</div><span>Bouw</span><div class="wr-seg">${[[-.8, "Slank"], [0, "Gewoon"], [.8, "Breed"], [1.6, "Stevig"]].map(([v, t]) => `<button data-k="build" data-v="${v}" aria-pressed="${(m.build || 0) === v}">${t}</button>`).join("")}</div><div class="wr-seg">${[["hair", "Kort"], ["longhair", "Lang"], ["bald", "Kaal"]].map(([v, t]) => `<button data-k="cut" data-v="${v}" aria-pressed="${m.cut === v}">${t}</button>`).join("")}</div>${data.fitText ? `<p>${esc(data.fitText)}</p>` : ""}<button class="wr-go" data-ok>Klaar</button></div>`;
    sheet.querySelectorAll("[data-k]").forEach((b) => { b.onclick = () => { const k = b.dataset.k; data.me = { ...m, [k]: k === "build" ? +b.dataset.v : b.dataset.v }; if (k === "body" && k !== m.body) data.me.cut = b.dataset.v === "vrouw" ? "longhair" : "hair"; if (k === "build" || k === "body") reshape(); if (!head) { skin.color.set(data.me.skin); hairMat.color.set(data.me.hair); if (k === "hair") paintFace(skin, lijf, data.me.hair); } dressHair(); host.onMe(data.me); meSheet(); }; }); sheet.querySelector("[data-face]")?.addEventListener("click", () => { sheet.hidden = true; host.onFace(); }); sheet.querySelector("[data-ok]").onclick = () => { sheet.hidden = true; };
  }
  sheet.onclick = (e) => { if (e.target === sheet) sheet.hidden = true; };
  bar.onclick = topbar.onclick = (e) => {
    const q = e.target.closest("button"); if (!q) return; const { act: a, wear: id, redo, kind: k } = q.dataset; card.hidden = true;
    if (id) return pickOne(id); if (redo) return host.onOpen(redo);
    if (k) { const same = kind === k; if (open || catwalk || scenic) { if (scenic) setScenic(false); go(0); } kind = same ? null : k; more = false; tip.classList.remove("on"); return draw(); }
    if (photo && ["walk", "photo", "me"].includes(a)) photo = false; if (a === "more") { more = !more; return draw(); } if (more) { more = false; draw(); }
    if (a === "flat" || a === "solid") setPhoto(a === "flat"); else if (a === "again") host.onPhoto(posing(), true); else if (a === "wrong") host.onPhotoNo(posing()); else if (a === "close") { kind = null; go(0); } else if (a === "today") host.onToday(); else if (a === "lists") host.onLists(); else if (a === "settings") host.onSettings(); else if (a === "walk") { kind = null; if (catwalk) { catwalk = null; go(0); } else { go(0); catwalk = { t: 0 }; draw(); } } else if (a === "dice") surprise(); else if (a === "add") host.onAdd(); else if (a === "me") meSheet(); else if (a === "check") checkAll(); else if (a === "wear") host.onWear([...worn.values()].map((w) => w.g.id));
    else if (a === "photo") { if (scenic) setScenic(false); else if (data.backdrop) { backdrop(data.backdrop); card.hidden = false; card.innerHTML = `<div><b>Jouw achtergrond</b></div><button>Andere foto</button>`; card.querySelector("button").onclick = () => { card.hidden = true; host.onBackdrop((u) => backdrop(u)); }; } else host.onBackdrop((u) => { data.backdrop = u; backdrop(u); }); }
  };
  function setScenic(on) { scenic = on; kind = null; room.root.visible = !on; catcher.visible = on; if (on) { go(0); walkTo = new T.Vector3(0, 0, 0); } else { scene.background = wallColor; go(0); } draw(); }
  let bgTex = null; async function backdrop(url) { if (!url) return; try { const i = await loadImage(url), t = new T.Texture(i); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; bgTex?.dispose(); bgTex = t; scene.background = t; cover(); setScenic(true); scene.background = t; } catch (e) { console.error(e); say("Die foto openen lukte niet"); } }
  function cover() { if (!bgTex) return; const a = cam.aspect, b = bgTex.image.width / bgTex.image.height; if (b > a) { bgTex.repeat.set(a / b, 1); bgTex.offset.set((1 - a / b) / 2, 0); } else { bgTex.repeat.set(1, b / a); bgTex.offset.set(0, (1 - b / a) / 2); } }

  // ---------- aanraken ----------
  const ray = new T.Raycaster(), point = new T.Vector2(); let hold = null;
  const aim = (e) => { const r = canvas.getBoundingClientRect(); point.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(point, cam); };
  const inBox = (min, max) => ray.ray.intersectBox(new T.Box3(new T.Vector3(...min), new T.Vector3(...max)), new T.Vector3());
  const meHit = () => inBox([me.position.x - .36, 0, me.position.z - .2], [me.position.x + .36, 1.86, me.position.z + .2]);
  const kastHit = () => { for (const n of [1, 2]) { const L = LAYOUT[n]; if (inBox([L.x0, 0, L.back], [L.x1, L.h, L.front + .05])) return n; } return 0; };
  function what() {
    const list = [...pieces.values()].filter((p) => p.node?.visible && (p.home.n === 0 || openK[p.home.n] > .5)).map((p) => p.node), h = scenic ? null : ray.intersectObjects(list, true)[0], m = meHit(), eye = ray.ray.origin;
    if (h && (!m || h.distance < m.distanceTo(eye) || Math.abs(ray.ray.at(m.distanceTo(eye), new T.Vector3()).x - me.position.x) > .24)) { let o = h.object; while (o && !o.userData.id) o = o.parent; return { kind: "piece", id: o.userData.id, at: h.point }; }
    if (m) return { kind: "me", at: m }; if (scenic) return { kind: "none" };
    if (basketNode && inBox([BASKET[0] - .19, 0, BASKET[2] - .19], [BASKET[0] + .19, .4, BASKET[2] + .19])) return { kind: "wash" }; const n = kastHit(); return n ? { kind: "kast", n } : { kind: "none" };
  }
  /** Welk stuk je op het figuur aanwijst, op hoogte. */
  const wornAt = (y) => { const pick = (...s) => s.map((k) => worn.get(k)).find(Boolean); return y > 1.62 ? pick("head") : y > 1.48 ? pick("neck", "jacket", "knit", "top") : y > .95 ? pick("jacket", "knit", "top") : y > .13 ? pick("bottom") : pick("shoes"); };
  const plane = (z) => { const o = ray.ray.origin, d = ray.ray.direction, t = (z - o.z) / d.z; return new T.Vector3(o.x + d.x * t, o.y + d.y * t, z); };
  async function lift(id, w) {
    const g = byId(id); hold.id = id; hold.drag = true; clearTimeout(hold.long); host.tick?.(); const at = plane(1.05), p = pieces.get(id); if (p?.node) p.node.visible = false; if (w) off(slotOf(g)); say(g.name, 0);
    const mine = hold, n = looseMesh(g, await pic(g.img), await pic(g.back).catch(() => null)); if (hold !== mine) { drop(n); const q = pieces.get(id); if (q?.node) q.node.visible = true; return; } const q = pieces.get(id); if (q?.node) q.node.visible = false; if (q) q.held = true; n.position.copy(at); n.scale.setScalar(.6); scene.add(n); hold.node = n; hold.target = hold.target || at;
  }
  function down(e) {
    if (more) { more = false; draw(); return; }
    if (hold || !e.isPrimary) return; canvas.setPointerCapture(e.pointerId); aim(e); const h = what(); hold = { ...h, x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now(), yaw: myYaw }; tip.classList.remove("on");
    if (h.kind === "piece") say(byId(h.id)?.name || "", 0); if (h.kind === "me" && !catwalk) { const w = wornAt(h.at.y), my = hold; if (w) hold.long = setTimeout(() => { if (hold === my && !my.moved) { my.kind = "piece"; lift(w.g.id, true); } }, 380); }
  }
  function moveTo(e) {
    if (!hold) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y; if (!hold.moved && Math.hypot(dx, dy) > 9) { hold.moved = true; clearTimeout(hold.long); if (hold.kind === "piece" && !hold.drag) { aim(e); lift(hold.id); } }
    if (hold.drag) { aim(e); hold.target = plane(1.05); const over = meHit() ? "me" : kastHit(); if (over !== hold.over) { hold.over = over; if (over) host.tick?.(); const g = byId(hold.id); say(over === "me" ? "Loslaten om aan te trekken" : over ? "Loslaten om op te bergen" : g.name, 0); if (over === 1 || over === 2) peekDoor = over; else peekDoor = 0; } }
    else if (hold.moved && (hold.kind === "me" || hold.kind === "none")) { myYaw += (e.clientX - hold.lx) * .012; spinFrom = null; } hold.lx = e.clientX;
  }
  let peekDoor = 0;
  function up(e) {
    if (!hold) return; const h = hold; hold = null; clearTimeout(h.long); tip.classList.remove("on"); peekDoor = 0; const p = h.id && pieces.get(h.id); if (p) p.held = false;
    if (h.drag) {
      const g = byId(h.id); aim(e); const over = e.type === "pointercancel" ? null : meHit() ? "me" : kastHit();
      if (over === "me" && slotOf(g)) return void wear(h.id, { node: h.node, from: h.node?.position }); if (over === 1 || over === 2) stow(g, over);
      if (h.node) { const q = pieces.get(h.id), to = q?.home ? new T.Vector3(...q.home.pos) : new T.Vector3(0, 1, .4); fly(h.node, () => (pieces.get(h.id)?.home ? to.set(...pieces.get(h.id).home.pos) : to), .38, .35).then(() => { h.node.removeFromParent(); drop(h.node); const r = pieces.get(h.id); if (r?.node) { r.node.visible = true; r.pop = clock; } }); } else if (p?.node) p.node.visible = true;
      return;
    }
    if (h.moved || e.type === "pointercancel") return; card.hidden = true;
    if (h.kind === "kast") go(open === h.n ? 0 : h.n); else if (h.kind === "piece") { const g = byId(h.id); if (g.fresh) unpack(g); else wear(h.id); } else if (h.kind === "wash") { if (host.onWash) host.onWash(); else say("Dit ligt in de was"); }
    else if (h.kind === "me") { const w = wornAt(h.at.y); if (w) showCard(w.g, [["off", "Uittrekken"], ...(host.onOpen ? [["open", "Bekijken"]] : [])]); else { mood = "hips"; moodUntil = clock + 2; if (!calm) spinFrom = { t0: clock, dur: .95 }; } } else if (open) go(0);
  }
  function stow(g, n) { const was = rackOf(g), fresh = g.fresh; g.fresh = false; g.rack = n; if (was !== n || fresh) { host.onRack?.(g.id, n); say(n === 1 ? "Ligt in je kurkkast" : "Ligt in je grote kast"); } settle(); }
  /** Tik op iets nieuws: de kast gaat open en het vliegt naar zijn plank. */
  async function unpack(g) { const n = rackOf(g), p = pieces.get(g.id); go(n); if (p) p.lift = .5; await new Promise((r) => setTimeout(r, 450)); stow(g, n); }
  const EV = [["pointerdown", down], ["pointermove", moveTo], ["pointerup", up], ["pointercancel", up]]; EV.forEach(([k, f]) => canvas.addEventListener(k, f)); canvas.style.touchAction = "none"; canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ---------- elke tel ----------
  let lens = null, raf = 0, last = 0, gone = false, seen = true; const tmp = new T.Vector3(), nod = { y: 0, x: 0 };
  function step(dt) {
    clock += dt; const k = (r) => 1 - Math.exp(-dt * r);
    // Lopen naar waar het figuur hoort te staan.
    let walking = 0, face0 = 0;
    if (catwalk) { catwalk.t += dt; const T0 = 9.2, q = catwalk.t % T0; let z, dir = 0; if (q < 3.6) { z = mix(.5, 2.7, q / 3.6); walking = 1; } else if (q < 5) { z = 2.7; if (mood === "idle") { mood = "hips"; moodUntil = clock + 1.2; } } else if (q < 5.5) { z = 2.7; dir = Math.PI * ease((q - 5) / .5); } else { z = mix(2.7, .5, clamp((q - 5.5) / 3.2)); dir = q < 8.7 ? Math.PI : Math.PI * (1 + ease((q - 8.7) / .5)); walking = q < 8.7 ? 1 : 0; } me.position.set(mix(me.position.x, 0, k(4)), 0, mix(me.position.z, z, k(9))); myYaw = dir; }
    else if (walkTo) { tmp.copy(walkTo).sub(me.position); const d = tmp.length(); if (d < .03) walkTo = null; else { const s = Math.min(d, dt * (calm ? 9 : 1.25)); me.position.addScaledVector(tmp.normalize(), s); walking = d > .12 ? 1 : 0; face0 = Math.atan2(tmp.x, tmp.z); if (Math.abs(face0) > 2.2) face0 = Math.sign(face0) * 2.2; } }
    walkK += ((walking ? 1 : 0) - walkK) * k(9); let yaw = myYaw; if (!catwalk && !hold?.moved && open) myYaw += ((open === 1 ? -.35 : .35) * 0 - myYaw) * k(1.5); if (spinFrom) { const q = (clock - spinFrom.t0) / spinFrom.dur; if (q >= 1) spinFrom = null; else yaw += ease(q) * Math.PI * 2; } yaw += face0 * walkK * (catwalk ? 0 : .8);
    if (mood !== "idle" && clock > moodUntil) mood = "idle"; const still = plain(spinFrom ? POSE.spread(clock) : POSE[mood](clock)); nowPose = lerp(nowPose, still, k(9)); const pose = walkK > .01 ? lerp(nowPose, plain(MOVES.walk.pose(clock * 1.12)), walkK) : nowPose;
    // Hij kijkt naar de kast of naar wat je vasthoudt.
    const eye = hold?.target || (open ? tmp.set(LAYOUT[open].x0 + .3, 1.2, .3) : null); let ny = 0, nx = 0; if (eye && !catwalk) { ny = clamp(Math.atan2(eye.x - me.position.x, 1.1) , -.75, .75); nx = clamp((1.65 - eye.y) * .35, -.3, .4); } nod.y += (ny - yaw * 0 - nod.y) * k(6); nod.x += (nx - nod.x) * k(6);
    const { M } = solve({ ...pose, head: rot(nod.x, nod.y, 0) }, lijf.S); me.rotation.y = yaw; me.updateMatrixWorld(true);
    M.forEach(([R, o], i) => bones[i].matrixWorld.set(R[0][0], R[1][0], R[2][0], o[0], R[0][1], R[1][1], R[2][1], o[1], R[0][2], R[1][2], R[2][2], o[2], 0, 0, 0, 1)); face.matrix.copy(bones[3].matrixWorld); face.matrixWorldNeedsUpdate = true;
    for (const n of [1, 2]) { const want = open === n ? 1 : peekDoor === n ? .35 : 0; openK[n] += (want - openK[n]) * k(calm ? 30 : 5.5); const d = room.door[n]; d.pivot.rotation.y = d.open * openK[n]; const lit = ease(openK[n] * 1.4 - .2); d.lamp.l.intensity = lit * 2.3; d.lamp.g.emissiveIntensity = lit * 3; }
    for (const p of pieces.values()) { const o = p.node; if (!o) continue; if (p.home.n && !p.fly) o.visible = !p.held && openK[p.home.n] > .02 && !(hold?.drag && hold.id === p.g.id) && !flying.some((f) => f.id === p.g.id); const s = p.pop == null ? 1 : back((clock - p.pop) / .42); o.scale.setScalar(Math.max(.001, s)); if (p.pop != null && clock - p.pop > .5) p.pop = null;
      if (p.fly) { o.visible = true; const f = p.fly, q = ease((clock - f.t0) / f.dur); o.position.set(...f.from.toArray().map((v, i) => mix(v, p.home.pos[i], q))); o.position.z += Math.sin(q * Math.PI) * (.1 + f.lift); o.position.y += Math.sin(q * Math.PI) * f.lift * .5; o.rotation.set(...f.r.map((v, i) => mix(v, p.home.rot[i], q))); if (q >= 1) p.fly = null; } else if (p.home.how === "hang" && !calm) o.rotation.z = Math.sin(clock * 1.7 + p.home.order) * .015 * openK[2]; }
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i], q = ease((clock - f.t0) / f.dur), to = f.to(); f.node.position.lerpVectors(f.from, to, q); f.node.position.z += Math.sin(q * Math.PI) * .22; f.node.scale.setScalar(mix(f.s0, f.s1, q)); f.node.rotation.set(0, Math.sin(q * Math.PI) * .5, 0); if (q >= 1) { flying.splice(i, 1); f.end(); } }
    if (hold?.node) { const n = hold.node, was = n.position.x; n.position.lerp(hold.target, k(16)); const vx = (n.position.x - was) / Math.max(dt, .001); n.rotation.z += (clamp(-vx * .22, -.6, .6) - n.rotation.z) * k(8); n.rotation.y += (clamp(vx * .3, -.8, .8) - n.rotation.y) * k(8); n.scale.setScalar(mix(n.scale.x, hold.over === "me" ? .95 : .72, k(10))); }
    for (let i = sparks.length - 1; i >= 0; i--) { const m = sparks[i], u = m.userData, q = (clock - u.t0) / u.life; if (q >= 1) { m.removeFromParent(); sparks.splice(i, 1); continue; } m.visible = q > 0; if (q > 0) { m.position.x += u.v[0] * dt; m.position.y += (u.v[1] - q * 1.1) * dt; m.position.z += u.v[2] * dt; m.scale.setScalar(Math.sin(q * Math.PI) * 1.5); m.rotation.z += dt * 3; } }
    const v = lens || view(), c = lens ? 1 : k(calm ? 40 : 3.6); look.p.lerp(tmp.set(...v.p), c); look.t.lerp(tmp.set(...v.t), c); cam.position.copy(look.p); cam.lookAt(look.t);
  }
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const r = Math.min(2, devicePixelRatio || 1); if (gl.getPixelRatio() !== r) gl.setPixelRatio(r); if (cam.userData.w !== w || cam.userData.h !== h) { gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.userData = { w, h }; cover(); } }
  function loop(now) { raf = 0; if (gone) return; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; size(); step(dt); gl.render(scene, cam); if (seen && !document.hidden) raf = requestAnimationFrame(loop); }
  const wake = () => { if (!raf && !gone && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const eyes = new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake(); }); eyes.observe(canvas); document.addEventListener("visibilitychange", wake);

  (async () => { makeFace(); dressHair(); layers(); if (data.head) putHead(data.head); draw(); size(); { const v = view(); look.p.set(...v.p); look.t.set(...v.t); } if (!data.garments.some((g) => g.img)) say(data.waiting ? "Je kleding wordt nog uitgesneden" : "Je kast is nog leeg", 0); wake(); for (const id of data.wear || []) await wear(id, { quiet: true }); await settle(true); if (data.scenic && data.backdrop) backdrop(data.backdrop); })();
  /** De app weet wat je vandaag draagt, bijvoorbeeld van je spiegelfoto: dan trekt je mannetje dat aan. */
  function dressAs(ids) { const want = ids.map(byId).filter((g) => g?.img && slotOf(g)); if (!want.length) return; for (const [s, w] of [...worn]) if (!want.some((g) => g.id === w.g.id)) off(s, true); layers(); want.forEach((g) => wear(g.id)); }
  return {
    /** Nieuwe gegevens uit de app: de kast past zich aan. Wat je aan het passen bent blijft aan, tenzij de app iets nieuws over vandaag weet. */
    update(next) { const was = data, news = next.wear && String(next.wear) !== String(was.wear || []); data = { ...data, ...next }; if (next.fit !== undefined && Math.abs(next.fit - (was.fit ?? .3)) > .01) reshape(); for (const [s, w] of [...worn]) { const g = byId(w.g.id); if (!g) off(s, true); else w.g = g; } if (next.head !== undefined && next.head !== was.head) putHead(next.head); if (next.me) { if (!head) skin.color.set(data.me.skin || SKINS[1]); hairMat.color.set(data.me.hair || HAIRS[1]); } layers(); settle(); if (news) dressAs(next.wear); draw(); if (next.backdrop && next.backdrop !== was.backdrop) backdrop(next.backdrop); },
    photo: setPhoto, open: go, wear, off, pick(k) { kind = k; draw(); }, get worn() { return [...worn.values()].map((w) => w.g.id); }, get state() { return { photo, open, openK: { ...openK }, scenic, pieces: [...pieces.values()].map((p) => ({ id: p.g.id, n: p.home.n, how: p.home.how, ready: !!p.node })), at: me.position.toArray() }; },
    /** Voor tests: een aantal tellen vooruit, zonder op het scherm te wachten. */
    lens(p, t) { lens = p ? { p, t } : null; }, turn(a) { myYaw = a; }, advance(s) { size(); for (let i = 0; i < s * 30; i++) step(1 / 30); gl.render(scene, cam); }, screen(id) { const n = pieces.get(id)?.node; if (!n) return null; const v = n.getWorldPosition(new T.Vector3()).project(cam), r = canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; },
    figureAt(y = 1.2) { const v = new T.Vector3(me.position.x, y, me.position.z).project(cam), r = canvas.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, surprise,
    destroy() { gone = true; cancelAnimationFrame(raf); eyes.disconnect(); document.removeEventListener("visibilitychange", wake); gl.dispose(); gl.forceContextLoss(); },
  };
}
