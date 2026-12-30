// Рабочий: модель со скелетом и процедурная биомеханика движения.
// Походка строится по анатомическим кривым суставов, стопа в опоре закреплена в мире, остальное решает обратная кинематика.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Модели лежат в JSON (GLB в base64): .glb не отдаётся посетителям по публичной ссылке. Картинки идут через <img>, без fetch(blob:)
export async function loadModel(name) {
  const b = await new Response(new Blob([await get(name + '.gz.bin')]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img' }; }).parseAsync(b, '');
}
import { T, uni, PARTS, paint, partMesh, wrenchMesh } from './world.js';
import { LITE, squash } from './lite.js';
import { get, img } from './load.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const { clamp, lerp, damp, smoothstep } = THREE.MathUtils, rad = Math.PI / 180, TAU = Math.PI * 2;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), fr = a => a - Math.floor(a);

/* ---------- загрузка ---------- */
let gltf, spare, tex = {};
export async function loadWorker() {
  const t = async (k, f, srgb) => { const x = new THREE.Texture(await img(f)); x.needsUpdate = true; x.anisotropy = LITE ? 2 : 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; tex[k] = x; };
  const [g] = await Promise.all([loadModel(LITE ? 'worker_m' : 'worker'), t('skin', LITE ? 'w_skin_m.jpg' : 'w_skin.jpg', 1), t('skinN', 'w_skin_n.jpg'), t('boot', 'w_boot.jpg', 1), t('bootN', 'w_boot_n.jpg'), t('eye', 'w_eye.jpg', 1), t('brow', 'w_brow.png', 1)]);
  gltf = g; spare = clone(g.scene); // копия в исходной позе: из неё делаются наблюдающий и электрик
}

/* ---------- кривые суставов за цикл шага, градусы: наклон бедра от вертикали, сгиб колена, тыльное сгибание стопы ---------- */
const curve = pts => { // периодический сплайн Катмулла — Рома в таблицу
  const n = 128, o = new Float32Array(n), p = pts, m = p.length;
  for (let i = 0; i < n; i++) { const x = i / n * 100; let k = 0; while (k < m - 1 && p[k + 1][0] <= x) k++; const a = p[k], b = k + 1 < m ? p[k + 1] : [p[0][0] + 100, p[0][1]], z = k ? p[k - 1] : [p[m - 1][0] - 100, p[m - 1][1]], c = k + 2 < m ? p[k + 2] : [p[k + 2 - m][0] + 100, p[k + 2 - m][1]], h = b[0] - a[0], t = (x - a[0]) / h, ma = (b[1] - z[1]) / (b[0] - z[0]) * h, mb = (c[1] - a[1]) / (c[0] - a[0]) * h, t2 = t * t, t3 = t2 * t; o[i] = (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * mb; }
  return ph => { const x = fr(ph) * n, i = x | 0, f = x - i; return o[i % n] * (1 - f) + o[(i + 1) % n] * f; };
};
const WALK = { hip: curve([[0, 25], [10, 21], [20, 13], [30, 3], [40, -8], [50, -17], [56, -17], [62, -11], [70, 7], [80, 22], [90, 28]]), knee: curve([[0, 5], [8, 15], [15, 18], [25, 13], [35, 7], [42, 6], [50, 13], [60, 38], [70, 61], [75, 60], [85, 36], [95, 8]]), ank: curve([[0, 0], [7, -6], [15, 0], [30, 7], [45, 10], [52, 4], [60, -15], [65, -17], [75, -4], [85, 1]]) };
const RUN = { hip: curve([[0, 30], [10, 24], [20, 7], [30, -12], [36, -20], [43, -19], [55, 6], [68, 37], [80, 50], [90, 43]]), knee: curve([[0, 16], [8, 32], [15, 40], [22, 34], [30, 21], [36, 17], [45, 44], [55, 84], [65, 106], [72, 102], [82, 68], [92, 28]]), ank: curve([[0, 6], [8, 18], [15, 25], [22, 19], [30, -5], [36, -22], [45, -16], [60, 0], [80, 5]]) };
const lin = p => x => { for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p.at(-1)[1]; };
const PW = lin([[0, -20], [.09, -6], [.16, 0], [.5, 0], [.72, 14], [.88, 34], [1, 54]]), PR = lin([[0, -7], [.1, 0], [.48, 0], [.75, 24], [1, 52]]); // подъём пятки в опоре

/* ---------- люди разные ----------
   Лицо и сложение лепятся из одной сетки: ширина лица, челюсть, подбородок, нос, скулы, брови, шея, живот; борода и усы с объёмом.
   beard: щетина, борода, усы; org и nav — цвета костюма, если не общие */
// цвета касок по ГОСТ 12.4.087-84: белая — охрана труда и руководители, красная — мастера, жёлтая и оранжевая — рабочие
const HAT = { white: [1, 1, 1], red: [.72, .05, .035], orange: [.92, .15, .008], yellow: [.95, .60, .025] };
const WHO = {
  fitter: { hat: 'orange', w: .100, jaw: .011, chin: .004, nose: .003, cheek: .002, brow: .005, neck: .16, belly: 0, beard: [1.25, .40, .46], hair: [.060, .040, .027], iris: [.62, .70, .56], skin: 0xf2d6c6, browk: 1.45 },
  hse: { hat: 'white', w: .135, jaw: .017, chin: -.004, nose: .004, cheek: .011, brow: .006, neck: .36, belly: .72, fat: 1.35, beard: [.55, 0, 1], hair: [.20, .165, .130], iris: [.62, .74, .86], skin: 0xf0c2ac, org: [.52, .56, .025], size: .985 },
  spark: { hat: 'yellow', w: .070, jaw: .008, chin: .010, nose: .003, cheek: -.002, brow: .006, neck: .30, belly: -.35, muscle: 1, beard: [1, 1, .9], hair: [.090, .040, .016], iris: [.44, .62, .42], skin: 0xdcb296, org: [.035, .095, .30], glove: [.42, .15, .012], size: 1.035 },
};
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
function persona(mesh, w) {
  const each = (k, f, masks) => { const o = mesh[k]; if (!o?.geometry?.attributes.position) return; const g = o.geometry = o.geometry.clone(), a = g.attributes.position, n = g.attributes.normal, P = new Float32Array(a.count * 3), M = masks && new Float32Array(a.count * 3), p = V(), q = V(); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).multiplyScalar(2); q.fromBufferAttribute(n, i); f(p, q, M, i * 3); p.multiplyScalar(.5).toArray(P, i * 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (M) g.setAttribute('aM', new THREE.Float32BufferAttribute(M, 3)); };
  const face = p => { const h = sm(1.58, 1.64, p.y), ax = Math.abs(p.x), sg = Math.sign(p.x); const y = p.y, z = p.z;
    const jaw = sm(1.592, 1.620, y) * (1 - sm(1.650, 1.690, y)) * sm(.028, .055, ax) * (1 - sm(.078, .09, ax)), chin = sm(.105, .145, z) * (1 - sm(1.612, 1.645, y)) * sm(1.590, 1.603, y), nose = sm(.160, .173, z) * sm(1.671, 1.680, y) * (1 - sm(1.708, 1.728, y)), ck = bell(ax, .046, .020) * bell(y, 1.676, .024) * sm(.07, .12, z), br = bell(y, 1.744, .010) * sm(.12, .145, z) * (1 - sm(.050, .070, ax)), nk = (1 - sm(1.565, 1.615, y)) * sm(1.555, 1.585, y), low = 1 - sm(1.535, 1.570, y);
    p.x *= 1 + w.w * h + nk * w.neck + nose * w.nose * 26; p.x += sg * (jaw * w.jaw + ck * w.cheek * .6); p.y -= chin * w.chin; p.z += chin * w.chin * .7 + nose * w.nose + ck * w.cheek + br * w.brow; if (nk > 0) p.z = .03 + (p.z - .03) * (1 + nk * w.neck * .7); if (low > 0) { p.x *= 1 - .16 * low; p.z = .02 + (p.z - .02) * (1 - .16 * low); p.y -= .012 * low; } /* под воротником шея уже, чтобы не торчала сквозь куртку */ return p; };
  each('skin', (p, n, M, i) => { const { x, y, z } = p, ax = Math.abs(x), lips = 1 - sm(.8, 1.25, Math.hypot(ax / .025, (y - 1.6585) / .0085)) , top = 1.664 + .040 * sm(.030, .066, ax) , nz = .5 + .5 * Math.sin(x * 900 + y * 410) * Math.sin(y * 760 - x * 330);
    const b = (1 - sm(top - .006, top + .008, y)) * sm(1.586, 1.604, y) * sm(.040, .066, z) * (1 - lips * sm(.13, .145, z)), m = bell(y, 1.6725 - ax * .16, .0062) * (1 - sm(.026, .038, ax)) * sm(.135, .15, z), e = Math.hypot(ax / .060, (y - 1.690) / .066);
    M[i] = b; M[i + 1] = m; M[i + 2] = Math.max(sm(.94, 1.04, e), 1 - sm(.050, .075, z)); face(p); const d = b * w.beard[1] * (.0045 + .0050 * nz) + m * w.beard[2] * (.0045 + .0025 * nz); p.addScaledVector(n, d); if (w.beard[1]) p.y -= b * w.beard[1] * (1 - sm(1.60, 1.635, y)) * .010; }, true);
  for (const k of ['eyes', 'glass']) each(k, face); each('brow', p => { face(p); p.y = 1.7385 + (p.y - 1.7385) * (w.browk ?? 1); p.z += .0006; });
  each('hat', p => { p.x *= .955; p.z = .072 + (p.z - .072) * .90; p.y = 1.80 + (p.y - 1.80) * .97 + .002; });
  { const h = mesh.hat, q = h.geometry, a = q.attributes.color, tint = c => { const n = new THREE.Float32BufferAttribute(a.count * 4, 4); for (let i = 0; i < a.count; i++) n.setXYZW(i, a.getX(i) * c[0], a.getY(i) * c[1], a.getZ(i) * c[2], a.itemSize > 3 ? a.getW(i) : 1); return n; }, all = {}; h.userData.tint = k => { q.setAttribute('color', all[k] ??= tint(HAT[k])); }; h.userData.tint(w.hat); }
  each('gear', (p, n) => { if (p.y > .99 && p.y < 1.07 && Math.abs(p.x) < .2) p.addScaledVector(n, .0045); if (p.y > 1.60 && Math.abs(p.x) < .105) { const hi = p.y > 1.72; face(p); if (hi) p.addScaledVector(n, .0035); } }); // пояс поверх ткани
  /* сложение: живот и бока, или плечи, грудь и руки */
  const fat = w.fat ?? 0, mus = w.muscle ?? 0; if (w.belly || mus) { const SH = V(.204, 1.484, .019), EL = V(.377, 1.286, .023), WR = V(.511, 1.159, .211), D = EL.clone().sub(SH), D2 = WR.clone().sub(EL), t = V();
    const f = (p, n, cloth_) => { const ax = Math.abs(p.x), sg = Math.sign(p.x), arm = Math.max(sm(.38, .42, ax), sm(.195, .235, ax + Math.max(0, 1.2 - p.y) * .35) * sm(1.0, 1.05, p.y)), tor = 1 - arm;
      const k = w.belly * (fat ? sm(.82, 1.09, p.y) * (1 - sm(1.12, 1.42, p.y)) : bell(p.y, 1.11, .10)) * tor; if (p.y > .80) { p.z += k * (fat ? lerp(-.018, .072, sm(-.06, .08, p.z)) : p.z > .02 ? .052 : 0); p.x *= 1 + k * (fat ? .165 : .20); }
      if (mus) { const c = sm(1.14, 1.34, p.y) * (1 - sm(1.38, 1.50, p.y)) * tor * sm(-.01, .06, p.z) * (1 - .5 * sm(.10, .19, ax)); /* грудь ровной плитой */ p.z += mus * .024 * c; p.x += sg * mus * (.036 * bell(p.y, 1.37, .13) * tor * sm(.06, .16, ax)); }
      if (!cloth_) return;
      t.set(ax, p.y, p.z); const u = t.clone().sub(SH).dot(D) / D.lengthSq(), v = t.clone().sub(EL).dot(D2) / D2.lengthSq(); /* доля вдоль плеча и предплечья */
      p.addScaledVector(n, arm * (mus * (.036 * bell(u, .14, .24) + .033 * bell(u, .56, .26) + .018 * bell(v, .28, .28)) + fat * (.012 * bell(u, .45, .5) + .003 * bell(v, .2, .3))) + (1 - sm(.86, .94, p.y)) * sm(.16, .30, p.y) * (mus * .014 + fat * .0115) + tor * (mus * .020 * bell(p.y, 1.49, .04) * sm(.06, .11, ax) + fat * .006 * bell(p.y, 1.32, .12))); };
    each('suit', (p, n) => f(p, n, 1)); each('gear', (p, n) => f(p, n, 0)); }
}
export function makeWorker(second, who = 'fitter') {
  const g = new THREE.Group(), src = second ? clone(spare) : gltf.scene, B = {}, J = {}, par = {}, mesh = {};
  g.add(src); src.updateMatrixWorld(true);
  src.traverse(o => { if (o.isBone) { B[o.name] = o; J[o.name] = o.getWorldPosition(V()); par[o.name] = o.parent.isBone ? o.parent.name : null; } });
  src.traverse(o => { if (o.isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; mesh[o.material.name] = o; } });
  const w_ = WHO[who], own = { uRoll: { value: 0 }, uFp: { value: 0 }, uBend: { value: new THREE.Vector4() } }; persona(mesh, w_); if (w_.org) own.uOrg = { value: V(...w_.org) }; materials(mesh, own, w_); if (w_.size) g.scale.setScalar(w_.size); // у каждого человека свои сгибы ткани и свой вид от первого лица

  /* --- поворот кости в системе персонажа; локальный поворот считается от родителя --- */
  const Rg = {}, names = Object.keys(B); for (const n of names) Rg[n] = Q();
  const tq = Q(); const set = (n, q) => { Rg[n].copy(q); const p = par[n]; if (p) B[n].quaternion.copy(tq.copy(Rg[p]).invert()).multiply(q); else B[n].quaternion.copy(q); };
  const at = (n, pos, base) => base.clone().sub(J[n]).applyQuaternion(Rg[n]).add(pos); // точка, заданная в позе привязки
  const mt = new THREE.Matrix4(), frame = (d, n) => { const y = V().crossVectors(n, d); return Q().setFromRotationMatrix(mt.makeBasis(d, y, n)); };
  const chain = (u, l, e, pole) => { const a = J[u], b = J[l], c = J[e], L1 = a.distanceTo(b), L2 = b.distanceTo(c), d = c.clone().sub(a).normalize(), p = pole ?? b.clone().sub(a); p.addScaledVector(d, -p.dot(d)).normalize(); const n = V().crossVectors(d, p).normalize(); return { u, l, L1, L2, bu: frame(b.clone().sub(a).normalize(), n).invert(), bl: frame(c.clone().sub(b).normalize(), n).invert() }; };
  const leg = { L: chain('thighL', 'shinL', 'footL', V(0, 0, 1)), R: chain('thighR', 'shinR', 'footR', V(0, 0, 1)) }, arm = { L: chain('armL', 'foreL', 'handL'), R: chain('armR', 'foreR', 'handR') };
  function ik(c, A, tgt, pole) { // двухзвенная ОК; возвращает фактическое положение конца
    const d = tgt.clone().sub(A), len = clamp(d.length(), Math.abs(c.L1 - c.L2) + .02, (c.L1 + c.L2) * .998), dir = d.normalize(), p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), ca = clamp((c.L1 * c.L1 + len * len - c.L2 * c.L2) / (2 * c.L1 * len), -1, 1), sa = Math.sqrt(1 - ca * ca), u = dir.clone().multiplyScalar(ca).addScaledVector(p, sa), mid = c.mid = A.clone().addScaledVector(u, c.L1), end = A.clone().addScaledVector(dir, len), l = end.clone().sub(mid).normalize(), n = V().crossVectors(dir, p).normalize();
    set(c.u, frame(u, n).multiply(c.bu)); set(c.l, frame(l, n).multiply(c.bl)); return end;
  }
  const LEG = leg.L.L1 + leg.L.L2, L1 = leg.L.L1, L2 = leg.L.L2, side = { L: 1, R: -1 };

  /* --- кисть: направление пальцев D, нормаль ладони N, сторона большого пальца S --- */
  const hand = {}, fing = {};
  for (const s of 'LR') {
    const h = J['hand' + s], D = J['f31' + s].clone().sub(h).normalize(), S = J['f21' + s].clone().sub(J['f51' + s]); S.addScaledVector(D, -S.dot(D)).normalize(); const N = V().crossVectors(D, S).normalize(); if (N.y > 0) N.negate(); const chir = V().crossVectors(D, S).dot(N) > 0 ? 1 : -1;
    hand[s] = { D, S, N, chir, inv: Q().setFromRotationMatrix(mt.makeBasis(D, V().crossVectors(S, D), S)).invert() };
    fing[s] = []; for (let i = 1; i < 6; i++) for (let k = 1; k < 4; k++) { const n = `f${i}${k}${s}`, d = (k < 3 ? J[`f${i}${k + 1}${s}`].clone().sub(J[n]) : J[n].clone().sub(J[`f${i}${k - 1}${s}`])).normalize(), ax = V().crossVectors(d, i === 1 ? N.clone().addScaledVector(S, -1.2).normalize() : N).normalize(); fing[s].push({ n, i, k, ax }); }
  }
  const handQ = (s, S, N) => { const h = hand[s], n = N.clone().addScaledVector(S, -N.dot(S)).normalize(), D = V().crossVectors(S, n).multiplyScalar(h.chir); return Q().setFromRotationMatrix(mt.makeBasis(D, V().crossVectors(S, D), S)).multiply(h.inv); };
  /* запястье живого человека: сгиб не больше 30° (в жестах 15°, на работе 45°), разворот не больше 80° от предплечья, иначе кисть выглядит сломанной */
  const nA = V(), nB = V(), nQ = Q(), natural = (s, fq, h, mb = .5) => {
    const D = hand[s].D; nA.copy(D).applyQuaternion(fq); nB.copy(D).applyQuaternion(h); let a = nA.angleTo(nB); if (a > mb) { nQ.setFromUnitVectors(nB, nA); h.premultiply(nQ.slerpQuaternions(Q(), nQ.clone(), 1 - mb / a)); }
    nB.copy(D).applyQuaternion(h); nQ.setFromUnitVectors(nA, nB).multiply(fq); const S0_ = V().copy(hand[s].S).applyQuaternion(nQ), S1_ = V().copy(hand[s].S).applyQuaternion(h); let tw = Math.atan2(V().crossVectors(S0_, S1_).dot(nB), S0_.dot(S1_)); if (Math.abs(tw) > 1.4) h.premultiply(Q().setFromAxisAngle(nB, Math.sign(tw) * 1.4 - tw));
  };
  const grip = { L: .35, R: .35 }, point = { L: 0, R: 0 };
  function curl(s) { for (const f of fing[s]) { let a = grip[s]; if (f.i === 2) a = lerp(a, .05, point[s]); const m = f.i === 1 ? [.35, .5, .55][f.k - 1] : [1.25, 1.45, .9][f.k - 1]; B[f.n].quaternion.setFromAxisAngle(f.ax, a * m * (f.i === 1 ? .9 : 1 + (f.i - 3) * .05)); } }

  /* --- инструмент и детали в руках --- */
  const cig = new THREE.Group(); cig.visible = false; // сигарета наблюдающего на перекуре
  const tools = {}, hold = (s, o, tilt = 0) => { const h = hand[s], p = new THREE.Group(); p.position.copy(h.D).multiplyScalar(.092).addScaledVector(h.N, .032); p.quaternion.setFromUnitVectors(Z, h.S); p.add(o); o.rotation.x += tilt; B['hand' + s].add(p); return p; };
  tools.wrench = hold('R', wrenchMesh()); tools.wrench.visible = false;
  { const d = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(.058, .034, .125), paint(0xd9b21a, { rough: .5, rust: 0, dirt: .2, dyn: true })), e = new THREE.Mesh(new THREE.BoxGeometry(.040, .006, .040), new THREE.MeshStandardMaterial({ color: 0x0c1a14, emissive: 0x2fd08a, emissiveIntensity: .9, roughness: .3 })), n = new THREE.Mesh(new THREE.CylinderGeometry(.006, .009, .10, 8), paint(0x1a1c1e, { rough: .5, rust: 0, dyn: true })); e.position.set(0, .018, .025); n.rotation.x = Math.PI / 2; n.position.set(0, 0, .11); d.add(b, e, n); tools.det = hold('R', d); tools.det.visible = false; } // газоанализатор
  const OFF = { belt: [0, -.17, .02], seal: [.06, .03, .06], bear: [0, -.12, 0], filt: [0, 0, .02], fuse: [.03, .02, .02], meth: [0, -.2, 0], ext: [0, -.37, 0] };
  for (const k of Object.keys(PARTS)) { const o = squash(partMesh(k)), w = new THREE.Group(); o.scale.setScalar(k === 'ext' ? 1 : .85); o.position.set(...OFF[k]); w.add(o); w.userData.up = 1; g.add(w); w.visible = false; tools[k] = w; o.traverse(m => { m.frustumCulled = false; }); }
  g.userData.tools = tools; g.userData.mesh = mesh;

  /* ---------- состояние движения ---------- */
  const st = { init: false, face: 0, pos: V(), vel: V(), acc: V(), om: 0, ph: 0, loco: 0, moving: false, run: 0, back: false, legYaw: 0, crouch: 0, crV: 0, air: 0, airT: 0, vy: 0, work: 0, kneel: 0, bend: 0, tired: 0, shift: 0, shiftT: 3, shiftG: 1, hipB: 1, leanX: 0, leanZ: 0, hit: 0, hitV: 0, look: V(0, 0, 1), sw: { L: { a: 0, v: 0, e: .3, ev: 0 }, R: { a: 0, v: 0, e: .3, ev: 0 } }, tw: 0, twV: 0, wt: V(), carry: 0, aim: 0, blink: 2, head: [0, 0], hh: { L: V(), R: V() }, hq: { L: Q(), R: Q() }, hw: { L: 0, R: 0 }, dead: 0 };
  const foot = { L: { ball: V(), yaw: 0, lock: true, th: 0, off: V(), st: 0, from: V(), fy: 0, ank: V(), ty: 0 }, R: { ball: V(), yaw: 0, lock: true, th: 0, off: V(), st: 0, from: V(), fy: 0, ank: V(), ty: 0 } };
  const ballR = J.toeL.clone(), ankR = J.footL.clone(), a2b = ankR.clone().sub(ballR); a2b.x = 0; const heel = V(0, .012, ankR.z - .062), h2a = V(0, ankR.y - heel.y, .062), b2h = V(0, heel.y - ballR.y, heel.z - ballR.z), ankH = ankR.y;
  const toL = (w, o = V()) => { const c = Math.cos(st.face), s = Math.sin(st.face), x = w.x - st.pos.x, z = w.z - st.pos.z; return o.set(x * c - z * s, w.y - st.pos.y, x * s + z * c); }, toW = (l, o = V()) => { const c = Math.cos(st.face), s = Math.sin(st.face); return o.set(l.x * c + l.z * s + st.pos.x, l.y + st.pos.y, -l.x * s + l.z * c + st.pos.z); };
  // положение голеностопа по точке опоры, углу подъёма пятки и развороту стопы
  const rx = Q(), ry = Q(); const ankOf = (ball, th, yaw) => { ry.setFromAxisAngle(Y, yaw); rx.setFromAxisAngle(X, th); return th >= 0 ? a2b.clone().applyQuaternion(rx).applyQuaternion(ry).add(ball) : h2a.clone().applyQuaternion(rx).add(b2h).applyQuaternion(ry).add(ball); };
  const rest = s => { const k = side[s]; return { x: k * (.118 + st.kneelW * 0), z: s === st.lead ? .03 : -.025, yaw: k * .16 }; }; st.kneelW = 0; st.lead = 'L';
  const spring = (o, p, v, tgt, w, z, dt) => { const a = w * w * (tgt - o[p]) - 2 * z * w * o[v]; o[v] += a * dt; o[p] += o[v] * dt; };
  const steps = []; g.userData.steps = steps; // касания земли за кадр: звук, пыль, следы

  g.userData.reset = () => { st.init = false; st.dead = 0; st.crouch = st.crV = st.work = 0; };
  g.userData.hit = k => { st.hitV += k; };

  /* ---------- один кадр анимации ----------
     o: pos, face, yaw (взгляд), pitch, ground, vy, fp, exert 0..1, cold, work {type,p,k}, carry, aim, floor(x,z), dead */
  function update(dt, t, o) {
    dt = Math.max(dt, 1e-4); steps.length = 0;
    if (!st.init) { st.init = true; st.pos.copy(o.pos); st.face = o.face; st.vel.set(0, 0, 0); st.acc.set(0, 0, 0); for (const s of 'LR') { const r = rest(s); toW(V(r.x, ballR.y, r.z), foot[s].ball); foot[s].yaw = o.face + r.yaw; foot[s].lock = true; foot[s].st = 0; } st.moving = false; st.loco = 0; st.air = 0; }
    /* движение корня: скорость, ускорение, угловая скорость */
    const nv = V().copy(o.pos).sub(st.pos).divideScalar(dt); nv.y = 0; if (nv.length() > 14) { st.init = false; return update(dt, t, o); }
    const ac = nv.clone().sub(st.vel).divideScalar(dt).clampLength(0, 22); st.acc.lerp(ac, 1 - Math.exp(-dt * 9)); st.vel.copy(nv); const om = wrap(o.face - st.face) / dt; st.om = damp(st.om, clamp(om, -9, 9), 10, dt); st.pos.copy(o.pos); st.face = o.face;
    const c = Math.cos(st.face), sn = Math.sin(st.face), loc = v => V(v.x * c - v.z * sn, 0, v.x * sn + v.z * c), vl = loc(st.vel), al = loc(st.acc), sp = Math.hypot(vl.x, vl.z);
    const work = o.work, ground = o.ground;
    /* смена режимов */
    const was = st.moving, brake = !o.go && (al.x * vl.x + al.z * vl.z) / Math.max(sp, .1) < -2.6; st.moving = ground && sp > (was ? brake ? 1.15 : .22 : brake ? 9 : .4) && !(work && sp < 1.3 && work.near); st.loco = damp(st.loco, st.moving ? 1 : 0, st.moving ? 11 : 8, dt); st.run = damp(st.run, smoothstep(sp, 2.7, 3.9), 7, dt);
    if (!ground) { st.airT += dt; if (st.air < .5 && st.airT < dt * 1.5) st.crV -= 1.2; } else if (st.airT > 0) { st.crV += clamp(-st.vy, 0, 9) * .42; st.airT = 0; for (const s of 'LR') { const f = foot[s]; f.lock = true; f.th = 0; const l = toL(f.ankW ?? f.ball); toW(V(l.x, ballR.y, l.z + (ballR.z - ankR.z)), f.ball); f.yaw = st.face + side[s] * .12; f.st = 0; steps.push({ s, p: f.ball.clone(), land: 1 }); } } if (!ground) st.vy = o.vy; st.air = damp(st.air, ground ? 0 : 1, ground ? 16 : 13, dt);
    let ang = sp > .15 ? Math.atan2(vl.x, vl.z) : 0; if (st.back ? Math.abs(ang) < 1.6 : Math.abs(ang) > 1.95) st.back = !st.back; if (st.back) ang = wrap(ang + Math.PI); st.legYaw = damp(st.legYaw, st.moving ? clamp(ang, -1.35, 1.35) : 0, 9, dt);
    const r = st.run, w = st.loco, sg = st.back ? -1 : 1, LYs = Math.sin(st.legYaw), LYc = Math.cos(st.legYaw);
    /* длина двойного шага и доля опоры зависят от скорости */
    const v = Math.max(sp, .3), stride = lerp(1.44 * Math.pow(v / 1.4, .52), 2.5 * Math.pow(v / 3.5, .8), r) * (st.back ? .82 : 1) * (o.cold ? .93 : 1), duty = lerp(clamp(.655 - v * .03, .55, .64), clamp(.42 - v * .018, .29, .37), r);
    if (st.moving && !was) { // первый шаг делает нога, оставшаяся позади
      const z = {}; for (const s of 'LR') { const l = toL(foot[s].ball); z[s] = (l.x * LYs + l.z * LYc) * sg; } const f = z.L < z.R ? 'L' : 'R', p0 = st.back ? .99 : duty + .02; st.ph = f === 'L' ? p0 : p0 - .5; foot[f].lock = false; foot[f].new = 1; foot[f === 'L' ? 'R' : 'L'].lock = true;
    }
    if (st.moving) st.ph = fr(st.ph + sg * sp / stride * dt);
    /* вертикаль и покачивание таза */
    const p2 = st.ph * 2 * TAU, bob = lerp(-Math.cos(p2 - .1 * TAU * 2 + .35) * .021 * clamp(v / 1.6, .4, 1.25), -Math.cos(p2 - .15 * TAU * 2) * .042, r) * w, sway = Math.cos((st.ph - lerp(.27, .15, r)) * TAU) * lerp(.021, .008, r) * w;
    spring(st, 'crouch', 'crV', 0, 13, .62, dt); st.crouch = clamp(st.crouch, -.05, .42);
    /* ускорение наклоняет тело вперёд, торможение назад, вираж внутрь */
    st.leanX = damp(st.leanX, clamp(Math.atan(al.z / 9.8) * .62, -.3, .36) * (ground ? 1 : .3) + r * w * .1 * sg + (st.back ? -.03 * w : .03 * w), 8, dt); st.leanZ = damp(st.leanZ, clamp(Math.atan((sp * st.om * (st.back ? -1 : 1) + al.x * .55) / 9.8) * .72, -.36, .36) * w, 8, dt);
    st.tired = damp(st.tired, o.exert, .5, dt); const br = .9 + st.tired * 2.2, bs = Math.sin(st.bph = (st.bph ?? 0) + dt * br * 1.6), ba = .007 + st.tired * .024;
    st.shiftT -= dt; if (st.shiftT < 0) { st.shiftT = 3.5 + Math.random() * 6; st.shiftG = (st.shiftG > 0 ? -1 : 1) * (.5 + Math.random() * .5); } st.shift = damp(st.shift, st.shiftG, 1.3, dt);
    /* рабочая поза: по высоте узла */
    let kn = 0, bd = 0, tp = null; if (work) { tp = toL(work.p); const h = tp.y; kn = h < .82 ? 1 : 0; st.rch = clamp((Math.hypot(tp.x, tp.z) - .50) * 1.25, 0, .6); bd = (kn ? .3 : clamp((1.25 - h) * 1.05, -.12, .62)) + st.rch * .8; } else st.rch = 0; st.rc = damp(st.rc ?? 0, st.rch, 5, dt); /* далеко стоящий узел: тянется корпусом */ st.work = damp(st.work, work ? 1 : 0, work ? 7 : 6, dt); st.kneel = damp(st.kneel, kn, 5, dt); st.bend = damp(st.bend, bd, 6, dt); const idle = (1 - w) * (1 - st.air);
    spring(st, 'hit', 'hitV', 0, 11, .45, dt);

    /* ---------- стопы ---------- */
    const hipH = J.hips.y, zc = stride * duty; const tgt = {};
    for (const s of 'LR') {
      const f = foot[s], k = side[s], C = (p, a, b) => lerp(WALK[a](p), RUN[a](p), r) * (a === 'hip' ? lerp(clamp(v / 1.5, .5, 1.3), clamp(v / 4.2, .85, 1.22), r) : a === 'knee' ? lerp(clamp(.55 + v / 3.2, .6, 1.1), clamp(.7 + v / 14, .9, 1.18), r) : 1) * rad;
      if (st.moving) {
        f.st = 0; const p = fr(st.ph + (s === 'L' ? 0 : .5)), wd = k * lerp(.082, .045, r), yw = st.legYaw + k * lerp(.12, .06, r), line = z => V(LYc * wd + LYs * z, ballR.y, -LYs * wd + LYc * z), stz = q => zc * (.47 - q / duty) + (ballR.z - ankR.z) * .55;
        const fk = q => { const h = C(q, 'hip'), n = C(q, 'knee'), a = C(q, 'ank'), z = Math.sin(h) * L1 + Math.sin(h - n) * L2, y = hipH - .035 - r * .03 - (J.hips.y - J.thighL.y) - Math.cos(h) * L1 - Math.cos(h - n) * L2, th = -(h - n) - a; return { z, y: Math.max(y, ankH + Math.max(0, Math.sin(th)) * .13), th }; };
        if (p < duty) {
          if (!f.lock) { f.lock = true; toW(line(stz(p)), f.ball); f.ball.y = o.floor(f.ball.x, f.ball.z) + ballR.y; f.yaw = st.face + yw; steps.push({ s, p: f.ball.clone(), run: r }); }
          const q = p / duty; f.th = lerp(PW(q), PR(q), r) * rad * (st.back ? .6 : 1) * clamp(v / 1.6, .35, 1); const b = toL(f.ball); const a = ankOf(b, f.th, f.yaw - st.face); // пятка поднимается раньше, если нога не достаёт
          f.ank.copy(a); f.ty = f.yaw - st.face; f.rel = 0; f.last = b;
        } else {
          const u = (p - duty) / (1 - duty), pg = st.back ? 1 - u : u, F = fk(p); if (f.lock || f.new) { f.lock = false; f.new = 0; f.off.copy(f.ank).sub(line(F.z).setY(F.y)); f.oth = f.th - F.th; f.oy = f.ty - yw; f.u0 = pg; }
          const q = clamp((pg - f.u0) / Math.max(1 - f.u0, .05), 0, 1), e1 = Math.pow(1 - q, 2.2), e2 = q * q * (3 - 2 * q), lp = st.back ? duty : 0, Fl = fk(lp + (st.back ? .001 : 0)), th1 = lerp(st.back ? PW(1) : PW(0), st.back ? PR(1) : PR(0), r) * rad * (st.back ? .6 : 1) * clamp(v / 1.6, .35, 1), land = ankOf(line(stz(lp)), th1, yw), flp = line(Fl.z).setY(Fl.y);
          const a = line(F.z).setY(F.y).addScaledVector(f.off, e1).addScaledVector(land.sub(flp), e2); f.th = F.th + f.oth * e1 + (th1 - Fl.th) * e2; f.ty = yw + f.oy * e1; a.y = Math.max(a.y, ankH + Math.max(0, Math.sin(f.th)) * .12 - .002 + Math.sin(q * Math.PI) * .012); f.ank.copy(a);
        }
      } else if (ground) { // стоя: стопы стоят на месте и переступают при развороте
        if (!f.lock) { f.lock = true; f.st = 1e-3; f.from.copy(f.ank); f.fy = f.ty; f.fth = f.th; toW(f.ank, f.fromW ??= V()); }
        const q0 = rest(s); let rr = V(q0.x, ballR.y, q0.z), ry_ = q0.yaw; if (st.kneel > .3) { rr = s === 'L' ? V(.135, ballR.y, .36) : V(-.125, ballR.y, -.30); ry_ = s === 'L' ? .1 : -.05; } else if (st.work > .4) { rr = s === 'L' ? V(.15, ballR.y, .13) : V(-.15, ballR.y, -.13); }
        const ot = foot[s === 'L' ? 'R' : 'L']; if (!f.st) { const b = toL(f.ball), d = Math.hypot(b.x - rr.x, b.z - rr.z), dy = Math.abs(wrap(f.yaw - st.face - ry_)); if ((d > .13 || dy > .5) && !ot.st || d > .5) { f.st = 1e-3; f.fromW = toW(f.ank); f.fy = f.ty; f.fth = f.th; } }
        if (f.st) { f.st += dt / (.27 + st.kneel * .16); const q = Math.min(f.st, 1), e = q * q * (3 - 2 * q); toW(rr, f.ball); f.ball.y = o.floor(f.ball.x, f.ball.z) + ballR.y; const b = toL(f.ball), end = ankOf(b, 0, ry_), a = toL(f.fromW).lerp(end, e); a.y += Math.sin(q * Math.PI) * .065; f.ank.copy(a); f.th = lerp(f.fth, 0, e) + Math.sin(Math.min(q * 1.6, 1) * Math.PI) * .32; f.ty = f.fy + wrap(ry_ - f.fy) * e; if (q >= 1) { f.st = 0; f.yaw = st.face + ry_; steps.push({ s, p: f.ball.clone(), soft: 1 }); } }
        else { const b = toL(f.ball); f.ty = wrap(f.yaw - st.face); const relax = Math.max(0, -k * st.shift) * .16 * (1 - st.work); f.th = damp(f.th, st.kneel > .3 && s === 'R' ? 1.28 * st.kneel : relax, 9, dt); f.ank.copy(ankOf(b, f.th, f.ty)); }
      } else { // в воздухе
        const a = clamp(-o.vy / 5, -1, 1), fw = s === 'L', up = lerp(.34, .1, clamp(a, 0, 1)); f.lock = false; f.new = 1; const T1 = V(k * .1, ankH + (fw ? up : up * .62), (fw ? .2 : -.24) * lerp(1, .35, clamp(a, 0, 1)) + vl.z * .02); f.ank.lerp(T1, 1 - Math.exp(-dt * 11)); f.th = damp(f.th, fw ? .1 : .75 * (1 - clamp(a, 0, 1)) + .1, 10, dt); f.ty = damp(f.ty, k * .08, 8, dt); f.ankW = toW(f.ank);
      }
    }

    /* ---------- таз ---------- */
    const fl = foot.L.ank, frr = foot.R.ank, mx = (fl.x + frr.x) / 2, mz = (fl.z + frr.z) / 2, hp = V(); const kd = lerp(0, .47, st.kneel), wd2 = st.work * (.022 + Math.max(0, st.bend) * .05) * (1 - st.kneel);
    hp.x = lerp(mx * .8 + st.shift * .026 * (1 - st.work), 0, w) + sway + st.leanZ * .32; hp.x += Math.sin((st.ecP ?? 0)) * .022 * (st.eff ?? 0); hp.z = lerp(clamp(mz + .0, -.3, .3) * .75 - (st.bend - st.rc * .8) * .16 * st.work * (1 - st.kneel) + st.rc * .22, 0, w) + st.leanX * .3 + J.hips.z; const base = hipH - .012 - w * lerp(.022, .062, r) - st.crouch - kd - wd2 - st.tired * .008 + st.air * .02; st.hipB = damp(st.hipB, base, ground ? 22 : 12, dt); hp.y = st.hipB + bob + bs * .002; st.lift = damp(st.lift ?? 0, 0, 5, dt);
    const pyw = Math.cos(st.ph * TAU) * lerp(.085, .13, r) * w * -sg, obl = Math.sin((st.ph + .02) * TAU) * lerp(.055, .05, r) * w + st.shift * .045 * idle * (1 - st.work);
    const eu = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const midF = idle * clamp(wrap((foot.L.ty + foot.R.ty) / 2), -.7, .7) * .7; const hy = st.legYaw * .62 + pyw + midF + Math.sin(st.ecP ?? 0) * .07 * (st.eff ?? 0), hpitch = .05 * w + st.leanX * .6 + r * w * .06 + st.bend * st.work * .42 + st.kneel * .1;
    // длинный шаг опускает таз, чтобы ноги доставали до земли. Просадка известна заранее по фазе шага и сглажена по соседним фазам, поэтому таз идёт плавной волной
    const wx = J.thighL.x - J.hips.x, wy0 = J.thighL.y - J.hips.y, wz = J.thighL.z - J.hips.z, tk = (st.back ? .6 : 1) * clamp(v / 1.6, .35, 1), reachM = LEG * .994;
    const lack = (ph, s) => { const p = fr(ph + (s === 'L' ? 0 : .5)); if (p >= duty) return 0; const k = side[s], q = p / duty, z = zc * (.47 - q) + (ballR.z - ankR.z) * .55, wd = k * lerp(.082, .045, r), yw = st.legYaw + k * lerp(.12, .06, r), th = lerp(PW(q), PR(q), r) * rad * tk;
      const py = Math.cos(ph * TAU) * lerp(.085, .13, r) * -sg, ob = Math.sin((ph + .02) * TAU) * lerp(.055, .05, r), hyw = st.legYaw * .62 + py, P2 = ph * 2 * TAU, bb = lerp(-Math.cos(P2 - .1 * TAU * 2 + .35) * .021 * clamp(v / 1.6, .4, 1.25), -Math.cos(P2 - .15 * TAU * 2) * .042, r);
      const hx = hp.x - sway + k * wx * Math.cos(hyw), hz = hp.z - k * wx * Math.sin(hyw) + wz, hy_ = base + bb + wy0 - k * wx * Math.sin(ob), short = a => { const c = Math.cos(a), n = Math.sin(a), y = ballR.y + (a >= 0 ? a2b.y * c - a2b.z * n : b2h.y + h2a.y * c - h2a.z * n), w2 = a >= 0 ? a2b.y * n + a2b.z * c : b2h.z + h2a.y * n + h2a.z * c, dx = LYc * wd + LYs * z + w2 * Math.sin(yw) - hx, dz = -LYs * wd + LYc * z + w2 * Math.cos(yw) - hz; return hy_ - y - Math.sqrt(Math.max(reachM * reachM - dx * dx - dz * dz, .02)); };
      const n0 = short(th); return n0 <= 0 ? 0 : th < 0 ? n0 : Math.max(0, short(Math.min(th + n0 * 5, 1.25))); };
    let pre = 0; if (w > .01) { for (let i = -17; i <= 17; i++) pre += Math.max(lack(st.ph + i * .0085, 'L'), lack(st.ph + i * .0085, 'R')) * (1 + Math.cos(i / 18 * Math.PI)); pre *= w / 18; } let nowD = 0; if (!st.moving && ground) for (const s of 'LR') { const f = foot[s], hj = J['thigh' + s].clone().sub(J.hips).applyQuaternion(eu(hpitch, hy, -obl - st.leanZ * .5)).add(hp), dx = f.ank.x - hj.x, dz = f.ank.z - hj.z; nowD = Math.max(nowD, hj.y - f.ank.y - Math.sqrt(Math.max(reachM * reachM - dx * dx - dz * dz, .02))); }
    st.drop = damp(st.drop ?? 0, clamp(nowD, 0, .2) * (1 - w), 14, dt); hp.y -= pre * 1.12 + st.drop;
    if (st.moving && ground) for (const s of 'LR') { const f = foot[s]; if (!f.lock || f.th < 0) continue; const hj = J['thigh' + s].clone().sub(J.hips).applyQuaternion(eu(hpitch, hy, -obl - st.leanZ * .5)).add(hp); for (let i = 0; i < 4; i++) { const dx = f.ank.x - hj.x, dz = f.ank.z - hj.z, nd = hj.y - f.ank.y - Math.sqrt(Math.max(reachM * reachM - dx * dx - dz * dz, .02)); if (nd <= 1e-4 || f.th >= 1.25) break; f.th = Math.min(f.th + nd * 4, 1.25); f.ank.copy(ankOf(toL(f.ball), f.th, f.ty)); } } // остаток добирает подъём пятки
    hp.y += (o.y0 ?? 0); B.hips.position.copy(hp); set('hips', eu(hpitch, hy, -obl - st.leanZ * .5));

    /* ---------- корпус и голова ---------- */
    spring(st, 'tw', 'twV', -pyw * 1.5 - st.om * .035 * idle, 16, .7, dt); st.eff = damp(st.eff ?? 0, work && (work.type === 'wheel' || work.type === 'wrench' && work.on) ? 1 : 0, 6, dt); const ec = t * (work?.type === 'wrench' ? 1.25 : .85) * TAU, wy = (work && tp ? clamp(Math.atan2(tp.x, tp.z), -.6, .6) * st.work : 0) + Math.sin(ec) * .24 * st.eff + (work && /touch|probe|look/.test(work.type) ? .34 * st.work : 0), tw = st.tw + wy * .5, hunch = (o.cold ? .1 : 0) * (1 - st.work) + st.tired * .1 * (1 - r * w) + st.crouch * 1.1;
    const ecP_ = st.ecP = ec, cp = .02 + st.leanX * .95 + r * w * .1 + hunch + st.bend * st.work * 1.05 + st.kneel * .16 + Math.cos(ec) * .055 * st.eff + st.hit * .5 + bs * ba * .7 + Math.sin(p2 - .4) * .018 * w, cr = -st.leanZ * .8 + obl * .55 + Math.sin(st.hit * 5) * .06, chest = eu(cp, tw, cr);
    set('spine', Rg.hips.clone().slerp(chest, .5)); set('chest', chest); const lk = o.look ? toL(o.look) : null; let hyw, hpt; const nk = at('hips', hp, J.neck); if (lk && (work || o.near)) { const d = lk.sub(V(0, hp.y + .7, .12)); hyw = Math.atan2(d.x, Math.max(d.z, .05)); hpt = -Math.atan2(d.y, Math.hypot(d.x, d.z)); } else { hyw = wrap(o.yaw - st.face) * (o.fp ? 1 : idle > .5 ? .75 : .45); hpt = -o.pitch * .6 + Math.sin(t * .37) * .02; if (Math.abs(hyw) > 1.9) hyw = 0; } if (st.ges?.n === 'watch') { hyw = .12; hpt = .6; } else if (work?.type === 'bleed') { hyw += .55; hpt = Math.min(hpt, .1); } else if (work?.type === 'look') { hyw += Math.sin(t * 2.1) * .10; hpt += .08; }
    st.head[0] = damp(st.head[0], clamp(hyw, -1.05, 1.05), 5, dt); st.head[1] = damp(st.head[1], clamp(hpt, -.55, .85), 7, dt); const hq = eu(st.head[1] + st.leanX * .15 + st.hit * .35, st.head[0], cr * .25); set('neck', chest.clone().slerp(hq, .48)); set('head', hq);

    /* ---------- ноги ---------- */
    const spineP = at('hips', hp, J.spine), chestP = at('spine', spineP, J.chest);
    for (const s of 'LR') { const f = foot[s], k = side[s], hj = at('hips', hp, J['thigh' + s]), a = f.ank.clone(); if (o.y0) a.y += o.y0; const ky = f.ty * .55 + hy * .45, knd = st.kneel > .3 && s === 'R' ? st.kneel : 0, pole = V(Math.sin(ky) + k * (.05 + st.crouch * .4 + st.bend * st.work * .12), -knd * .9, Math.cos(ky)); ik(leg[s], hj, a, pole); const q = Q().setFromAxisAngle(Y, f.ty).multiply(rx.setFromAxisAngle(X, f.th).clone()); set('foot' + s, q); set('toe' + s, f.th > 0 ? Q().setFromAxisAngle(Y, f.ty).multiply(Q().setFromAxisAngle(X, f.lock ? 0 : f.th * .72)) : q); }

    /* ---------- руки: мах с инерцией, затем цель ОК ---------- */
    st.carry = damp(st.carry, o.carry && o.carry !== 'ext' ? 1 : 0, 6, dt); st.ext = damp(st.ext ?? 0, o.carry === 'ext' ? 1 : 0, 6, dt); st.aim = damp(st.aim, o.aim ? 1 : 0, 8, dt);
    /* жесты в покое: рация, растереть руки, поправить каску, взглянуть на часы, руки в боки, вытереть лоб */
    const calm = idle > .9 && !work && !o.carry && !o.aim && !o.fp && ground, G = st.ges; if (!calm && G?.n !== 'signal') st.ges = null; st.gesT = calm ? (st.gesT ?? 4) - dt : Math.max(st.gesT ?? 4, 2.2);
    if (o.smoke && calm) { const c_ = (st.smk = ((st.smk ?? 0) + dt) % 7.5); st.ges ??= null; if (c_ < 2.3 && st.ges?.n !== 'smoke') st.ges = { n: 'smoke', t: 0, T: 2.3 }; } cig.visible = !!o.smoke; if (o.talk > 0 && calm && st.ges?.n !== 'radio') st.ges = { n: 'radio', t: 0, T: o.talk }; else if (o.signal && st.ges?.n !== 'signal') st.ges = { n: 'signal', t: 0, T: 2.4 }; else if (!st.ges && st.gesT < 0 && !o.smoke) { const l = o.cold ? ['rub', 'rub', 'hat', 'watch', 'hips'] : ['wipe', 'hat', 'watch', 'hips', 'hips']; st.ges = { n: l[Math.random() * l.length | 0], t: 0 }; st.ges.T = { rub: 2.8, hat: 1.5, watch: 2.2, hips: 6, wipe: 1.8 }[st.ges.n]; st.gesT = 7 + Math.random() * 9; }
    let ges = null; if (st.ges) { const q = st.ges; q.t += dt; if (q.t > q.T) st.ges = null; else { const C_ = (x, y, z) => at('chest', chestP, V(x, y, z)), Hd = at('neck', at('chest', chestP, J.neck), J.head), H_ = (x, y, z) => V(x, y, z).sub(J.head).applyQuaternion(Rg.head).add(Hd), n = q.n, e = Math.sin(t * 13) * .028;
      if (n === 'radio') ges = { R: { p: C_(.005, 1.345, .205), S: V(-.62, .78, .05).normalize(), N: V(.15, .05, -1).normalize(), g: .42 } }; else if (n === 'rub') ges = { L: { p: C_(.045, 1.19, .30 + e), S: V(0, .7, -.7).normalize(), N: V(-1, 0, 0), g: .15 }, R: { p: C_(-.045, 1.19, .30 - e), S: V(0, .7, -.7).normalize(), N: V(1, 0, 0), g: .15 } };
      else if (n === 'hat') ges = { R: { p: H_(-.085, 1.785, .165), S: V(.75, -.25, -.6).normalize(), N: V(.3, .1, -.95).normalize(), g: .45 } }; else if (n === 'wipe') ges = { R: { p: H_(-.05 + Math.sin(q.t * 3.4) * .06, 1.735, .165), S: V(.2, .95, 0).normalize(), N: V(0, .1, 1).normalize(), g: .3 } }; else if (n === 'watch') ges = { L: { p: C_(-.02, 1.21, .30), S: V(0, .5, .85).normalize(), N: V(0, -.85, .5).normalize(), g: .5 } };
      else if (n === 'smoke') ges = { R: { p: H_(-.055, 1.60, .175), S: V(.35, .9, -.1).normalize(), N: V(.35, 0, -.95).normalize(), g: .3 } }; else if (n === 'signal') ges = { R: { p: H_(-.30, 1.80, .24), S: V(.95, .1, .2).normalize(), N: V(0, .05, 1).normalize(), g: 0 } }; else if (n === 'hips') ges = { L: { p: V(.215, st.hipB + .06, .04), S: V(-.25, .35, -.9).normalize(), N: V(-1, 0, 0), g: .55 }, R: { p: V(-.215, st.hipB + .06, .04), S: V(.25, .35, -.9).normalize(), N: V(1, 0, 0), g: .55 } }; } }
    for (const s of 'LR') {
      const k = side[s], z = st.sw[s], p = st.ph + (s === 'L' ? 0 : .5), hold_ = s === 'L' ? Math.max(st.carry, st.ext * .8) : 0, cs = -Math.cos((p - .03) * TAU) * sg, amp = lerp(.34 * clamp(v / 1.5, .5, 1.35), .72 * clamp(v / 5, .75, 1.15), r) * (1 - hold_ * .75) * (o.cold ? .88 : 1);
      const a0 = w * (cs * amp + lerp(-.05, -.16, r)) + idle * (.07 + k * .03 * st.shift + bs * .008) - st.leanX * .35 + st.air * lerp(-.25, .5, clamp(o.vy / 5, 0, 1)), e0 = w * lerp(.36 + cs * .16, 1.52 + cs * .3, r) + (1 - w) * (.36 + k * .06 * st.shift + st.tired * .12) + st.air * .55; const ab = lerp(.1, .15, r) + st.air * .5 + Math.abs(st.leanZ) * .5 + st.crouch * .7;
      spring(z, 'a', 'v', a0, 17, .6, dt); spring(z, 'e', 'ev', e0, 19, .62, dt); z.ab = damp(z.ab ?? .1, ab, 10, dt);
      const cl = at('chest', chestP, J['clav' + s]), shr = bs * ba * 1.2 + (o.cold ? .07 : 0); set('clav' + s, chest.clone().multiply(eu(0, k * -z.a * .1, k * shr))); const A = at('clav' + s, cl, J['arm' + s]);
      const ud = V(0, -1, 0).applyAxisAngle(X, -z.a).applyAxisAngle(Z, k * z.ab), hx = V(1, 0, 0).applyAxisAngle(Y, -k * lerp(.18, .5, r)), fd = ud.clone().applyAxisAngle(hx, -Math.max(z.e, .08)); for (const d of [ud, fd]) d.applyQuaternion(Q().setFromAxisAngle(Y, tw * .8 + st.legYaw * .1)); const tg = A.clone().addScaledVector(ud, arm[s].L1).addScaledVector(fd, arm[s].L2), el = A.clone().addScaledVector(ud, arm[s].L1), pole = el.sub(A.clone().add(tg).multiplyScalar(.5)); if (pole.length() < .012) pole.set(k * .25, 0, -1); pole.normalize();
      // цели кистей: работа, переноска, огнетушитель
      let W = 0, wp = null, wS = null, wN = null, gr = lerp(.32, .72, r * w), pt = 0; const shake = Math.sin(t * 31) * .0015;
      if (work && tp) {
        const dir = V(tp.x, 0, Math.max(tp.z, .12)).normalize(), rt = V(dir.z, 0, -dir.x), reach = q => { const d = q.clone().sub(A), m = (arm[s].L1 + arm[s].L2) * .97; if (d.length() > m) d.setLength(m); return d.add(A); }, ty = work.type;
        if (ty === 'wheel') { // перехваты по ободу; штурвал может стоять как угодно, круг строится по его оси
          const R = work.r ?? .17, ax = work.n ? V(work.n.x * c - work.n.z * sn, work.n.y, work.n.x * sn + work.n.z * c) : dir.clone(); if (ax.dot(dir) < -.3 || Math.abs(ax.y) > .7 && ax.y > 0) ax.negate(); const u = rt.clone().addScaledVector(ax, -rt.dot(ax)).normalize(), vv = V().crossVectors(ax, u); if (vv.y < 0 && Math.abs(ax.y) < .7) vv.negate(); if (Math.abs(ax.y) > .7 && vv.dot(dir) < 0) vv.negate();
          const cyc = fr(t * .85 + (s === 'L' ? 0 : .5)), pull = cyc < .62 ? cyc / .62 : 1 - (cyc - .62) / .38, off = cyc < .62 ? 0 : Math.sin((cyc - .62) / .38 * Math.PI) * .06, near_ = dir.clone().negate().addScaledVector(ax, dir.dot(ax)), sd = near_.length() > .6 && Math.abs(ax.y) < .7 ? 1 : 0;
          const a0_ = sd ? Math.atan2(near_.dot(vv), near_.dot(u)) + k * .62 : Math.abs(ax.y) > .7 ? -Math.PI / 2 + k * .8 : s === 'L' ? .3 : Math.PI - .3, a = a0_ + (pull - .5) * 1.1 * (work.dir ?? 1), out = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(vv, Math.sin(a)); // out — от центра к ободу
          const D_ = ax.clone().multiplyScalar(.93).addScaledVector(out, -.36).normalize(); wN = out.clone().negate().addScaledVector(D_, out.dot(D_)).normalize(); wS = V().crossVectors(wN, D_).multiplyScalar(hand[s].chir); wp = tp.clone().addScaledVector(out, R + .03 + off).addScaledVector(D_, -.088 - off * .5); gr = off > .01 ? .4 : .95; W = 1; }
        else if (ty === 'wrench') { const pr = work.on ? 1 : .25, cyc = fr(t * (work.on ? 1.25 : .5)), q = cyc < .6 ? cyc / .6 : 1 - (cyc - .6) / .4, e = q * q * (3 - 2 * q), a = -.5 - e * .85 * (.35 + pr * .65); if (s === 'R') { const h = rt.clone().multiplyScalar(-Math.cos(a)).addScaledVector(Y, Math.sin(a) * .9).addScaledVector(dir, -.42).normalize(); wp = tp.clone().addScaledVector(dir, -.03).addScaledVector(h, .235); wS = h.clone().negate(); wN = V().crossVectors(dir, h).normalize(); if (wN.y > 0) wN.negate(); wp.addScaledVector(wN, -.03); gr = 1; } else { wp = tp.clone().addScaledVector(rt, .15).addScaledVector(Y, -.05).addScaledVector(dir, -.07); wS = Y.clone().addScaledVector(rt, -.5).normalize(); wN = dir.clone().addScaledVector(rt, -.7).normalize(); gr = .55; } W = 1; }
        else if (s === 'R' && (ty === 'touch' || ty === 'look')) { const q = clamp(work.k ?? 0, 0, 1), pr = Math.sin(q * Math.PI) * .035, lk_ = ty === 'look'; wp = tp.clone().addScaledVector(dir, -.17 - (lk_ ? .07 : 0) + pr).addScaledVector(rt, lk_ ? Math.sin(t * 3.1) * .05 : 0).addScaledVector(Y, lk_ ? Math.cos(t * 2.3) * .035 : 0); wS = Y.clone().addScaledVector(rt, .55).normalize(); wN = rt.clone().addScaledVector(Y, -.35).normalize(); gr = .85; pt = 1; W = 1; }
        else if (s === 'R' && ty === 'probe') { wp = tp.clone().addScaledVector(dir, -.26).addScaledVector(rt, Math.sin(t * 2.6) * .09).addScaledVector(Y, .02 + Math.sin(t * 5.2) * .035); wS = Y.clone().addScaledVector(rt, .25).normalize(); wN = rt.clone().addScaledVector(dir, .3).normalize(); gr = .8; W = 1; }
        else if (s === 'R' && ty === 'bleed') { wp = tp.clone().addScaledVector(dir, -.10).addScaledVector(Y, .02); wS = Y.clone().addScaledVector(rt, .4).normalize(); wN = dir.clone().addScaledVector(rt, .5).normalize(); gr = .8; W = 1; }
        else if (s === 'L' && ty === 'bleed') { wp = at('chest', chestP, V(.10, 1.56, .34)); wS = V(-.35, .9, 0).normalize(); wN = V(-.2, 0, 1).normalize(); gr = .25; W = 1; } // ладонью прикрывает лицо от струи
        else if (s === 'L' && /touch|look|probe/.test(ty)) { // вторая рука не висит: опирается на колено или бедро
          const kn_ = leg.L.mid; if (kn_ && st.kneel > .4) { wp = kn_.clone().add(V(.01, .075, .015)); wS = V(-1, .1, .25).normalize(); wN = V(0, -1, .1).normalize(); gr = .45; W = .95; } else if (kn_ && st.bend > .17) { wp = at('hips', hp, J.thighL).lerp(kn_, .74).add(V(.015, .045, .085)); wS = V(-.95, .1, .3).normalize(); wN = V(0, -.6, -.8).normalize(); gr = .4; W = .95; } else { wp = V(.215, st.hipB + .055, .055); wS = V(-.25, .35, -.9).normalize(); wN = V(-1, 0, 0); gr = .55; W = .9; } }
        else if (ty === 'both') { const j = Math.sin(t * 5.2 + k) * .02; wp = tp.clone().addScaledVector(rt, k * (.09 + j)).addScaledVector(Y, Math.cos(t * 4.3 + k * 2) * .02).addScaledVector(dir, -.07); wS = Y.clone().addScaledVector(rt, -k * .4).normalize(); wN = rt.clone().multiplyScalar(-k).addScaledVector(dir, .4).normalize(); gr = .6 + Math.sin(t * 5 + k) * .15; W = 1; }
        if (wp) { wp = reach(wp); wp.y += shake; }
      }
      if (!W && ges && ges[s]) { const G_ = ges[s]; wp = G_.p; wS = G_.S; wN = G_.N; gr = G_.g ?? .4; pt = G_.pt ?? 0; W = 1; }
      if (!W && st.aim > .05) { const pi = o.pitch ?? 0; if (s === 'R') { wp = V(-.05, 1.2, .46); wS = V(.1, .35, .94).normalize(); wN = V(.95, -.2, .1); gr = 1; } else { wp = V(.2, .98, .24); wS = V(0, .1, 1).normalize(); wN = V(0, -1, .1).normalize(); gr = 1; } W = st.aim; }
      else if (!W && s === 'L' && st.carry > .02) { const b = Math.sin(p2 + .6) * .012 * w; wp = V(.21 - .02 * r, 1.04 + b + st.hipB - J.hips.y, .27 + cs * .03 * w); wS = V(-.35, .3, .9).normalize(); wN = V(-.55, .84, 0).normalize(); gr = .62; W = st.carry; }
      if (s === 'L' && st.ext > .3) gr = 1;
      const H = st.hh[s], hwt = z.hw = damp(z.hw ?? 0, W, W > (z.hw ?? 0) ? 8 : 7, dt); if (wp) { if (z.fresh) H.lerp(wp, 1 - Math.exp(-dt * 26)); else H.copy(wp); z.fresh = 1; z.S = wS; z.N = wN; } else if (hwt < .02) z.fresh = 0;
      const e3 = hwt * hwt * (3 - 2 * hwt); if (e3 > .001) { tg.lerp(H, e3); pole.lerp(V(k * (.75 - st.kneel * .2), -.75, -.45), e3).normalize(); }
      ik(arm[s], A, tg, pole); const fq = Rg['fore' + s].clone(); let hqn = fq.clone().multiply(Q().setFromAxisAngle(hand[s].S, 0)); if (e3 > .001 && z.S) hqn.slerp(handQ(s, z.S, z.N), e3); else hqn.multiply(Q().setFromAxisAngle(V().crossVectors(hand[s].D, hand[s].N).normalize(), -.05 + Math.sin(p * TAU + 1) * .12 * w)); natural(s, fq, hqn, ges && ges[s] ? .26 : work ? .78 : .5); set('twist' + s, fq.clone().slerp(hqn, .5)); st.lastQ = 0; B['hand' + s].quaternion.copy(tq.copy(fq).invert()).multiply(hqn); Rg['hand' + s].copy(hqn);
      grip[s] = damp(grip[s], gr, 12, dt); point[s] = damp(point[s], pt, 12, dt); curl(s);
      z.wrist = arm[s]; z.bend = 1 - ud.dot(fd);
    }
    // детали держатся вертикально под левой кистью
    g.updateMatrixWorld(true); const hl = hand.L, hw = hl.D.clone().multiplyScalar(.09).addScaledVector(hl.N, .035).applyMatrix4(B.handL.matrixWorld); g.worldToLocal(hw); for (const n in PARTS) { const q = tools[n]; if (!q.visible) continue; q.position.copy(hw); q.rotation.set(st.sw.L.a * (n === 'ext' ? -.35 : -.1) + (st.aim > .5 ? -.25 : 0), .3, -st.leanZ * .5); }

    /* складки и ветер в шейдере ткани */
    const U = cloth.u; for (const [i, s] of [[0, 'L'], [1, 'R']]) { const a = Rg['thigh' + s], b = Rg['shin' + s]; own.uBend.value.setComponent(i, 1 - Math.abs(a.dot(b))); own.uBend.value.setComponent(i + 2, 1 - Math.abs(Rg['arm' + s].dot(Rg['fore' + s]))); } U.uFlap.value = .0008 + Math.min(sp, 6) * .0003 + (o.wind ?? 0) * .0004; U.uT.value = t;
    g.userData.headP = at('neck', at('chest', chestP, J.neck), J.head).add(V(0, .08, .09).applyQuaternion(Rg.head)); g.userData.st = st;
  }
  g.userData.update = update; g.userData.foot = foot; g.userData.B = B;
  /* зимняя форма: подшлемник, меховой воротник и тёплые рукавицы поверх перчаток */
  const warmG = [], warmMat = []; { const fur = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), knit = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 1, side: THREE.DoubleSide }), mitt2 = (() => { const m = paint(0x23262b, { rough: .9, rust: 0, dirt: .4, dyn: true }).clone(); m.side = THREE.DoubleSide; return m; })(), put = (bone, o, x, y, z) => { const p = new THREE.Group(); p.position.copy(V(x, y, z)).sub(J[bone]); p.add(o); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); B[bone].add(p); warmG.push(p); return p; };
    const cloth_ = (() => { const m = paint(0x2a3146, { rough: .95, rust: 0, dirt: .25, dyn: true }).clone(); m.side = THREE.DoubleSide; warmMat.push(m); return m; })(), rg = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), n = LITE ? 26 : 44;
    // стойка с застёжкой: выше сзади, спереди сходится под подбородком; по краю узкая опушка
    { const g_ = new THREE.BufferGeometry(), P_ = [], I = [], prof = [[.112, .000], [.106, .022], [.098, .046], [.094, .064], [.086, .066], [.082, .050]], M_ = prof.length; for (let i = 0; i <= n; i++) { const a = i / n * TAU, f = Math.cos(a), k = 1 + (rg() - .5) * .02; for (const [r, y] of prof) { const u = y / .066; P_.push(Math.sin(a) * r * 1.02 * k, y * (1 - .16 * f) + (1 - u) * (-.030 * f) - .004, f * r * (f > 0 ? 1.02 : .94) * k + u * .010); } } for (let i = 0; i < n; i++) for (let j = 0; j < M_ - 1; j++) { const q = i * M_ + j; I.push(q, q + 1, q + M_, q + 1, q + M_ + 1, q + M_); } g_.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g_.setIndex(I); g_.computeVertexNormals(); put('chest', new THREE.Mesh(g_, cloth_), 0, 1.500, .012);
      const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, f = Math.cos(a); pts.push(V(Math.sin(a) * .086, .064 * (1 - .16 * f) + .016, f * .086 * (f > 0 ? 1.02 : .94) + .010)); } const t_ = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), LITE ? 40 : 72, .0105, 8, true), p_ = t_.attributes.position, n_ = t_.attributes.normal; for (let i = 0; i < p_.count; i++) { const k = (rg() - .5) * .007; p_.setXYZ(i, p_.getX(i) + n_.getX(i) * k, p_.getY(i) + n_.getY(i) * k, p_.getZ(i) + n_.getZ(i) * k); } t_.computeVertexNormals();
      const h_ = new THREE.TorusGeometry(.098, .034, LITE ? 7 : 12, LITE ? 14 : 26, Math.PI * .98); h_.rotateX(Math.PI / 2); h_.rotateY(Math.PI); h_.scale(1.12, 1.15, 1); const hm = new THREE.Mesh(h_, cloth_); hm.rotation.x = -.42; put('chest', hm, 0, 1.488, -.028); } // сложенный капюшон за спиной
  }
  /* закатанные рукава: ткань предплечья убрана, видна рука, у локтя валик; k — от 0 (рукава опущены) до 1 */
  if (!second) { const arms = [], tan = new THREE.MeshStandardMaterial({ color: 0xb47d5c, roughness: .6 }), roll = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.40, .075, .012), roughness: 1 }), UP_ = V(0, 1, 0);
    for (const s of 'LR') { const a = J['fore' + s], b = J['hand' + s], d = b.clone().sub(a), G_ = new THREE.Group(), q = Q().setFromUnitVectors(UP_, d.clone().normalize()), L_ = d.length(); G_.quaternion.copy(q); G_.visible = false; B['fore' + s].add(G_);
      const pf = [[.0, .043], [.18, .047], [.38, .046], [.62, .039], [.85, .031], [1.0, .029]].map(([y, r]) => new THREE.Vector2(r, y * L_)), arm_ = new THREE.Mesh(new THREE.LatheGeometry(pf, LITE ? 10 : 18), tan); arm_.scale.z = .88; arm_.castShadow = arm_.receiveShadow = true; const cuff = new THREE.Group(); for (const [y, r, h] of [[0, .062, .030], [.024, .0585, .026]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r - .012, .0155, LITE ? 6 : 10, LITE ? 14 : 26), roll); t.rotation.x = Math.PI / 2; t.position.y = y; t.scale.z = h / .022; t.castShadow = true; cuff.add(t); } G_.add(arm_, cuff); arms.push([G_, cuff, L_]); }
    g.userData.sleeves = k => { own.uRoll.value = k; for (const [o, c, L_] of arms) { o.visible = k > .02; c.position.y = lerp(1.02, .30, k) * L_; c.scale.set(lerp(.72, 1, k), 1, lerp(.72, 1, k)); } }; }
  const dress = () => { const on = cloth.u.uWinter.value > .5; for (const m of warmMat) m.color.setHex(cloth.u.uNy.value > .5 && !w_.org ? 0x7a1418 : w_.coat ?? 0x2a3146); for (const o of warmG) o.visible = on && !(own.uFp.value && o.parent === B.head); }; g.userData.dress = dress; dress();
  /* щиток сварщика и электрододержатель: видны только во время сварки */
  const shield = new THREE.Group(); shield.visible = false; shield.position.copy(V(0, 1.665, .075)).sub(J.head); B.head.add(shield); { const m = paint(0x17191b, { rough: .45, rust: 0, dirt: .3, dyn: true }), s = new THREE.Mesh(new THREE.CylinderGeometry(.138, .118, .27, LITE ? 14 : 26, 1, true, -1.45, 2.9), m); s.material = m.clone(); s.material.side = THREE.DoubleSide; s.material.onBeforeCompile = m.onBeforeCompile; s.castShadow = true; shield.add(s); const f = new THREE.Mesh(new THREE.BoxGeometry(.112, .06, .012), new THREE.MeshStandardMaterial({ color: 0x06281a, roughness: .08, metalness: .3 })); f.position.set(0, .045, .134); shield.add(f); }
  const torchG = new THREE.Group(); { const m = paint(0x1b1c1e, { rough: .6, rust: 0, dirt: .3, dyn: true }), h = new THREE.Mesh(new THREE.CylinderGeometry(.015, .017, .16, 8), m), e = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .24, 6), new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: .7 })); h.rotation.x = Math.PI / 2; e.position.set(0, -.115, -.105); e.rotation.x = .3; torchG.add(h, e); } const rod = hold('R', torchG); rod.visible = false;
  { const p = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .075, 7), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: .9 })), e = new THREE.Mesh(new THREE.SphereGeometry(.0046, 7, 6), new THREE.MeshStandardMaterial({ color: 0x301008, emissive: 0xff5a1c, emissiveIntensity: 5 })); p.rotation.x = Math.PI / 2; e.position.z = .04; cig.add(p, e); const hR = hand.R; cig.position.copy(hR.D).multiplyScalar(.125).addScaledVector(hR.N, .012).addScaledVector(hR.S, .03); cig.quaternion.setFromUnitVectors(Z, hR.D.clone().addScaledVector(hR.S, .5).normalize()); B.handR.add(cig); }
  g.userData.cig = cig; g.userData.weld = on => { shield.visible = on && !own.uFp.value; rod.visible = on; };
  g.userData.fp = on => { for (const n of ['skin', 'eyes', 'brow', 'hat', 'glass', 'gaiter', 'gear']) if (n !== 'gear') { const m = mesh[n].material; m.colorWrite = m.depthWrite = !on; } mesh.brow.material.depthWrite = mesh.glass.material.depthWrite = false; own.uFp.value = on ? 1 : 0; };
  return g;
}

/* ---------- материалы ---------- */
const cloth = { u: { uBend: { value: new THREE.Vector4() }, uFlap: { value: 0 }, uT: { value: 0 }, uDirt: { value: .6 }, uWinter: { value: 0 }, uNight: { value: 0 }, uFp: { value: 0 }, uOrg: { value: V(.56, .125, .022) }, uNav: { value: V(.018, .028, .055) }, uNy: { value: 0 } } }; export const clothU = cloth.u;
const Phys = o => { if (!LITE) return new THREE.MeshPhysicalMaterial(o); const { sheen, sheenColor, sheenRoughness, clearcoat, clearcoatRoughness, ...q } = o; if (clearcoat > .5 && q.roughness === undefined) q.roughness = .38; return new THREE.MeshStandardMaterial(q); }; // на телефоне без бархата и лака: разница не видна, а считается вдвое быстрее
function materials(m, own, w) {
  m.gaiter ??= new THREE.Mesh(); if (!m.hat.geometry.userData.low) { m.hat.geometry.userData.low = 1; m.hat.geometry.translate(0, -.0055, 0); } // каска посажена глубже
  const shadowT = m => { m.shadowSide = THREE.DoubleSide; return m; };
  const suit = shadowT(Phys({ color: 0xffffff, roughness: .92, side: THREE.DoubleSide, sheen: .5, sheenRoughness: .6, sheenColor: 0x7a4020, vertexColors: true }));
  // покрой, швы, световозвращающие ленты, складки и грязь рисуются в координатах выкройки (поза привязки)
  suit.onBeforeCompile = s => {
    Object.assign(s.uniforms, cloth.u, own, { tN: { value: T.cloth_n }, tG: { value: T.rust }, uSnow: uni.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;uniform float uT,uFlap,uWinter;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vP=position*2.;vNl=normal;{float k=(1.-smoothstep(.9,1.35,vP.y))+smoothstep(.22,.42,abs(vP.x));transformed+=normal*.5*uFlap*k*(sin(uT*5.+vP.y*19.+vP.x*13.)+.6*sin(uT*8.3+vP.z*23.-vP.y*11.));}
      // покатые плечи и более узкая дельта: силуэт человека, а не наплечников
      {float ax=abs(vP.x),y=vP.y,d=smoothstep(.13,.19,ax)*(1.-smoothstep(.24,.33,ax))*smoothstep(1.34,1.44,y);transformed.y-=.5*.020*d;transformed-=normal*.5*.013*smoothstep(.16,.21,ax)*(1.-smoothstep(.30,.40,ax))*smoothstep(1.22,1.30,y);}
      // зимний костюм: стёганый утеплитель, перехваченный на поясе, у запястий и щиколоток
      if(uWinter>.5){float ax=abs(vP.x),y=vP.y,arm=smoothstep(.19,.24,ax),tor=smoothstep(1.075,1.17,y)*(1.-smoothstep(1.44,1.50,y))*(1.-arm),leg=smoothstep(.17,.26,y)*(1.-smoothstep(.80,.90,y)),sl=arm*(1.-smoothstep(.46,.50,ax))*smoothstep(.24,.33,ax);float quilt=.80+.20*abs(sin(mix(y,ax*1.15+y*.4,arm)*30.));float front=smoothstep(.02,.07,vP.z)*tor;transformed+=normal*.5*quilt*(tor*(.024-.012*front)+sl*.015+leg*.019);}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP,vNl;uniform sampler2D tN,tG;uniform vec4 uBend;uniform float uDirt,uWinter,uNight,uSnow,uFp,uNy,uRoll;uniform vec3 uOrg,uNav;float gR,gA,gL;
      const vec3 SH=vec3(.204,1.484,.019),EL=vec3(.377,1.286,.023),WR=vec3(.511,1.159,.211);
      float band(float x,float a,float b){float w=fwidth(x)+1e-5;return smoothstep(a-w,a+w,x)*smoothstep(b+w,b-w,x);}
      vec3 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`)
      .replace('#include <color_fragment>', `vec3 q=vec3(abs(vP.x),vP.yz);vec3 tw=pow(abs(normalize(vNl)),vec3(4.));tw/=tw.x+tw.y+tw.z;if(uFp>.5&&vP.y>1.47&&q.x<.13)discard;
      vec3 ud=normalize(EL-SH),fd=normalize(WR-EL);float ua=dot(q-SH,ud)/distance(EL,SH),fa=dot(q-EL,fd)/distance(WR,EL);
      gA=smoothstep(.185,.215,q.x+max(0.,1.2-q.y)*.35-max(0.,q.y-1.42)*.2)*step(1.02,q.y);float legK=step(q.y,.93);
      if(uWinter>.5&&gA>.5&&fa>.87||uRoll>0.&&gA>.5&&fa>mix(1.12,.34,uRoll))discard;float trim=vColor.g,cav=vColor.r;
      vec3 org=uOrg,nav=uNav;
      float yoke=smoothstep(1.418,1.421,q.y+q.x*.10*(1.-gA));float cuff=gA*step(.86,fa);float hem=step(q.y,.15);float knee=legK*band(q.y,.44,.66)*step(.02,vP.z)*step(q.x,.235)*step(.065,q.x);float sideP=legK*step(.0,1.)*band(q.y,.15,.93)*smoothstep(.0,.004,q.x-(.200+(.93-q.y)*.075));
      float nk=max(max(yoke,cuff),max(hem,max(knee,sideP*.0)));nk=max(nk,step(.5,trim));vec3 col=mix(org,nav,nk);
      gL=0.;gL=max(gL,(1.-gA)*band(q.y,1.150,1.198)*step(.95,q.y));gL=max(gL,gA*band(ua,.42,.60));gL=max(gL,gA*band(fa,.46,.65));gL=max(gL,legK*band(q.y,.335,.383));gL=max(gL,legK*band(q.y,.235,.283));gL=max(gL,(1.-gA)*band(q.x,.112,.150)*band(q.y,1.198,1.50));gL*=1.-step(.5,trim);
      float ed=(1.-gA)*(band(q.y,1.138,1.150)+band(q.y,1.198,1.210))+gA*(band(ua,.375,.42)+band(ua,.60,.645)+band(fa,.41,.46)+band(fa,.65,.70))+legK*(band(q.y,.323,.335)+band(q.y,.383,.395)+band(q.y,.223,.235)+band(q.y,.283,.295));ed=clamp(ed,0.,1.)*(1.-gL);
      col=mix(col,vec3(.62,.70,.03),ed);col=mix(col,vec3(.52,.54,.55),gL);
      // строчки
      float st=0.;st=max(st,(1.-gA)*band(abs(q.y-1.047),.026,.0275));st=max(st,band(abs(q.x-.0165),-.001,.0008)*step(.95,q.y)*step(0.,vP.z)*(1.-gA));st=max(st,gA*band(abs(fa-.875),-.004,.003));st=max(st,band(abs(q.y-.158),-.001,.0008)*legK);col*=1.-st*.45;
      vec3 g1=tri(tG,vP*1.7,tw),g2=${LITE ? 'texture2D(tG,vP.xy*.63+.2).rgb' : 'tri(tG,vP*.63+.2,tw)'};float l1=dot(g1,vec3(.333)),l2=dot(g2,vec3(.333));
      float use=(1.-smoothstep(.05,.55,q.y))*.75+legK*exp(-pow((q.y-.55)/.12,2.))*step(0.,vP.z)*.7+gA*smoothstep(.4,1.,fa)*.8+.22;float dt=clamp(uDirt*use*smoothstep(.12,.55,l1*.6+l2*.7)*1.7,0.,.8);
      col*=.80+l2*.34;col=mix(col,vec3(.135,.098,.062)*(.6+l1),dt*(1.-gL*.5));col=mix(col,vec3(.012,.010,.009),smoothstep(.44,.6,l1*l2*2.1+use*.22*uDirt)*.6*uDirt);
      col*=mix(.42,1.1,smoothstep(.05,.75,cav));col=mix(col,col*1.18+.012,smoothstep(.7,1.,cav)*.5);
      {float ar=smoothstep(.19,.24,q.x),s=abs(sin(mix(q.y,q.x*1.15+q.y*.4,ar)*30.));col*=1.-uWinter*(1.-gL)*(1.-knee)*(1.-smoothstep(.0,.12,s))*.20;}col=mix(col,vec3(.8,.84,.9),uWinter*smoothstep(.72,1.05,vNl.y+(l1-.3)*.8)*.55);
      diffuseColor.rgb=col;gR=dt;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.93,.42,gL*(1.-gR));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gL*.25;')
      .replace('#include <normal_fragment_maps>', `{vec3 p=vP*7.;vec2 a=texture2D(tN,p.zy).xy-.5,b=texture2D(tN,p.xz).xy-.5,c=texture2D(tN,p.xy).xy-.5;vec3 d=(vec3(0.,a.y,a.x)*tw.x+vec3(b.x,0.,b.y)*tw.y+vec3(c.x,c.y,0.)*tw.z)*.42*(1.-gL*.7);
      // заломы на согнутых коленях и локтях
      float sx=step(0.,vP.x),kb=mix(uBend.y,uBend.x,sx),eb=mix(uBend.w,uBend.z,sx),yk=q.y-.555,an=atan(q.x-.156,vP.z-.03);
      float wk=legK*exp(-yk*yk/.011)*smoothstep(.02,.3,kb);d.y+=cos(yk*150.+sin(an*2.+vP.x*9.)*2.2)*wk*.62*(.55-.45*sign(vP.z-.02));float hk=step(.8,q.y)*step(q.y,1.03)*smoothstep(.03,.3,kb)*.5;d.y+=cos(q.y*120.+q.x*26.)*hk*.5;
      float ye=dot(q-EL,normalize(WR-SH)),we=gA*exp(-ye*ye/.0045)*smoothstep(.02,.25,eb);d+=normalize(WR-SH)*cos(ye*210.+sin(vP.z*60.)*1.6)*we*.55;
      mat3 J=mat3(dFdx(-vViewPosition),dFdy(-vViewPosition),normal);mat3 K=mat3(dFdx(vP),dFdy(vP),normalize(vNl));float dt2=determinant(K);if(abs(dt2)>1e-12){vec3 e=d-normalize(vNl)*dot(d,normalize(vNl));vec3 vd=J*(inverse(K)*e);normal=normalize(normal+vd*faceDirection*.9);}}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.75,.8,.82)*gL*uNight*.10;');
  };
  m.suit.material = suit;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 180; const g = c.getContext('2d'); g.fillStyle = '#c9cdcf'; g.fillRect(0, 0, 1024, 180); g.fillStyle = '#141c2a'; g.font = '800 128px "Sofia Sans Condensed",Arial Narrow,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('НЕФТЕПРОМЫСЕЛ', 512, 96, 960); const pt = new THREE.CanvasTexture(c); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
  m.print.material = new THREE.MeshStandardMaterial({ map: pt, roughness: .5, side: 2 }); m.print.material.onBeforeCompile = s => { s.uniforms.uWinter = cloth.u.uWinter; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWinter;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(uWinter>.5)transformed.z-=.0155;'); };
  m.skin.material = Phys({ map: tex.skin, normalMap: tex.skinN, normalScale: new THREE.Vector2(.7, .7), roughness: .52, sheen: .35, sheenColor: 0xc05a40, sheenRoughness: .45, color: w.skin });
  m.skin.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;uniform float uWinter;attribute vec3 aM;varying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*2.;vM=aM;if(uWinter>.5){transformed+=normal*.5*.0055*smoothstep(.25,.8,aM.z);transformed.x-=.5*sign(vP.x)*max(0.,abs(vP.x)-.084)*.7*aM.z;}');Object.assign(s.uniforms, { uHair: { value: V(...w.hair) }, uBrd: { value: V(...w.beard) } }); s.uniforms.uWinter = cloth.u.uWinter; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vM;uniform float uWinter;uniform vec3 uHair,uBrd;float gK;').replace('#include <map_fragment>', `#include <map_fragment>
    {float hair=smoothstep(1.725,1.745,vP.y)*(1.-smoothstep(.06,.095,vP.z));hair=max(hair,smoothstep(1.675,1.70,vP.y)*(1.-smoothstep(.015,.035,vP.z)));float cold=exp(-pow((vP.y-1.690)/.020,2.))*smoothstep(.02,.055,abs(vP.x))*smoothstep(.06,.10,vP.z)+smoothstep(.150,.166,vP.z)*step(1.66,vP.y)*step(vP.y,1.73);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.06,.72,.68),clamp(cold,0.,1.)*(.22+.38*uWinter));float hn=fract(sin(dot(floor(vP.xy*vec2(1500.,330.)+vP.z*700.),vec2(12.9898,78.233)))*43758.5),fw=clamp(fwidth(vP.y)*700.,0.,1.);hn=mix(hn,.5,fw);
    vec3 hc=uHair*(.55+.9*hn);float full=clamp(vM.x*uBrd.y+vM.y*uBrd.z,0.,1.);full=smoothstep(.25,.75,full+(hn-.5)*.35);diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(.42,.43,.47),hc,.35),clamp(max(vM.x,vM.y)*uBrd.x,0.,1.)*(.50+.50*hn));diffuseColor.rgb=mix(diffuseColor.rgb,hc,full);diffuseColor.rgb=mix(diffuseColor.rgb,hc,hair*.9);
    diffuseColor.rgb*=1.-.30*exp(-pow((vP.y-1.738)/.0075,2.))*smoothstep(.12,.14,vP.z)*(1.-smoothstep(.045,.06,abs(vP.x)));
    gK=smoothstep(.45,.6,vM.z)*step(.5,uWinter);float rib=.80+.20*sin(atan(vP.x,vP.z+.01)*64.)*(1.-fw);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.058,.074)*rib,gK);}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.96,max(gK,clamp(vM.x*uBrd.y+vM.y*uBrd.z,0.,1.)));'); };
  m.eyes.material = Phys({ map: tex.eye, roughness: .12, clearcoat: 1, color: 0xa39a92 }); /* радужка своего цвета, белок темнее под веком */ m.eyes.material.onBeforeCompile = s => { s.uniforms.uIris = { value: V(...w.iris) }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uIris;').replace('#include <map_fragment>', '#include <map_fragment>\n{float k=smoothstep(-.004,.022,diffuseColor.g-diffuseColor.r);diffuseColor.rgb*=mix(vec3(1.),uIris*.85,k);}'); }; m.eyes.material.customProgramCacheKey = () => 'eye2'; m.brow.material = new THREE.MeshStandardMaterial({ map: tex.brow, transparent: true, depthWrite: false, roughness: .9, color: new THREE.Color(...w.hair).multiplyScalar(w.browk ? .9 : 1.6) });
  const vcol = (o) => { const q = Phys({ vertexColors: true, ...o }); q.onBeforeCompile = s => { Object.assign(s.uniforms, { tN: { value: T.cloth_n }, tG: { value: T.rust }, uDirt: cloth.u.uDirt, uFp: own.uFp, uGlv: { value: V(...w.glove ?? [.030, .033, .038]) } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*2.;vNl=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;uniform sampler2D tN,tG;uniform float uDirt,uFp;uniform vec3 uGlv;float gQ;').replace('#include <color_fragment>', 'if(uFp>.5&&vP.y>1.46&&abs(vP.x)<.14)discard;vec3 tw=pow(abs(normalize(vNl)),vec3(4.));tw/=tw.x+tw.y+tw.z;float n1=texture2D(tG,vP.zy*2.1).r*tw.x+texture2D(tG,vP.xz*2.1).r*tw.y+texture2D(tG,vP.xy*2.1).r*tw.z;vec3 vc=vColor.rgb;{const vec3 E_=vec3(.377,1.286,.023),W_=vec3(.511,1.159,.211);vec3 q_=vec3(abs(vP.x),vP.yz);if(q_.x>.34&&dot(q_-E_,normalize(W_-E_))/distance(W_,E_)<1.04)vc=uGlv*(.8+.5*n1);if(q_.x>.44&&vc.r>.16)vc=uGlv;}diffuseColor.rgb=vc*(.75+n1*.6);gQ=clamp(uDirt*smoothstep(.25,.6,n1)*.8,0.,.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.09,.06),gQ);diffuseColor.a=1.;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vColor.a,.9,gQ);').replace('#include <normal_fragment_maps>', '{vec3 p=vP*9.;vec3 d=vec3(0.,texture2D(tN,p.zy).yx-.5)*tw.x+vec3(texture2D(tN,p.xz).x-.5,0.,texture2D(tN,p.xz).y-.5)*tw.y+vec3(texture2D(tN,p.xy).xy-.5,0.)*tw.z;normal=normalize(normal+(viewMatrix*vec4(d,0.)).xyz*.35*smoothstep(.45,.8,vColor.a));}'); }; return q; };
  m.gear.material = vcol({ side: 2 }); m.gaiter.material = vcol({ side: 2, sheen: .6, sheenRoughness: .5 }); m.hat.material = vcol({ clearcoat: .55, clearcoatRoughness: .22, side: 2 }); for (const k of ['gear', 'gaiter', 'hat']) shadowT(m[k].material);
  m.boots.material = Phys({ map: tex.boot, normalMap: tex.bootN, color: 0x5a5048, roughness: .55, clearcoat: .15, clearcoatRoughness: .5 });
  m.glass.material = Phys({ color: 0x9fb4b8, transparent: true, opacity: .26, roughness: .04, metalness: 0, clearcoat: 1, side: 2, depthWrite: false, envMapIntensity: 1.6 }); m.glass.castShadow = m.brow.castShadow = false; m.gaiter.visible = false;
}
