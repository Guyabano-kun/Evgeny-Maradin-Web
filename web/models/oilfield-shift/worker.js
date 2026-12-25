// Рабочий: модель со скелетом и процедурная биомеханика движения.
// Походка строится по анатомическим кривым суставов, стопа в опоре закреплена в мире, остальное решает обратная кинематика.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Модели лежат в JSON (GLB в base64): .glb не отдаётся посетителям по публичной ссылке. Картинки идут через <img>, без fetch(blob:)
export async function loadModel(name) {
  const r = await fetch(`assets/${name}.json`); if (!r.ok) throw new Error(name + ' ' + r.status); const s = atob((await r.json()).glb), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img' }; }).parseAsync(b.buffer, '');
}
import { T, uni, PARTS, paint, partMesh, wrenchMesh } from './world.js';
import { LITE, squash } from './lite.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const { clamp, lerp, damp, smoothstep } = THREE.MathUtils, rad = Math.PI / 180, TAU = Math.PI * 2;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), fr = a => a - Math.floor(a);

/* ---------- загрузка ---------- */
let gltf, spare, tex = {};
export async function loadWorker() {
  const tl = new THREE.TextureLoader(), t = async (k, f, srgb) => { const x = await tl.loadAsync('assets/' + f); x.flipY = true; x.anisotropy = LITE ? 2 : 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; tex[k] = x; };
  const [g] = await Promise.all([loadModel(LITE ? 'worker_m' : 'worker'), t('skin', LITE ? 'w_skin_m.jpg' : 'w_skin.jpg', 1), t('skinN', 'w_skin_n.jpg'), t('boot', 'w_boot.jpg', 1), t('bootN', 'w_boot_n.jpg'), t('eye', 'w_eye.jpg', 1), t('brow', 'w_brow.png', 1)]);
  gltf = g; spare = clone(g.scene); // копия в исходной позе: второй человек для заставки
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

export function makeWorker(second) {
  const g = new THREE.Group(), src = second ? spare : gltf.scene, B = {}, J = {}, par = {}, mesh = {};
  g.add(src); src.updateMatrixWorld(true);
  src.traverse(o => { if (o.isBone) { B[o.name] = o; J[o.name] = o.getWorldPosition(V()); par[o.name] = o.parent.isBone ? o.parent.name : null; } });
  src.traverse(o => { if (o.isSkinnedMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; mesh[o.material.name] = o; } });
  materials(mesh);

  /* --- поворот кости в системе персонажа; локальный поворот считается от родителя --- */
  const Rg = {}, names = Object.keys(B); for (const n of names) Rg[n] = Q();
  const tq = Q(); const set = (n, q) => { Rg[n].copy(q); const p = par[n]; if (p) B[n].quaternion.copy(tq.copy(Rg[p]).invert()).multiply(q); else B[n].quaternion.copy(q); };
  const at = (n, pos, base) => base.clone().sub(J[n]).applyQuaternion(Rg[n]).add(pos); // точка, заданная в позе привязки
  const mt = new THREE.Matrix4(), frame = (d, n) => { const y = V().crossVectors(n, d); return Q().setFromRotationMatrix(mt.makeBasis(d, y, n)); };
  const chain = (u, l, e, pole) => { const a = J[u], b = J[l], c = J[e], L1 = a.distanceTo(b), L2 = b.distanceTo(c), d = c.clone().sub(a).normalize(), p = pole ?? b.clone().sub(a); p.addScaledVector(d, -p.dot(d)).normalize(); const n = V().crossVectors(d, p).normalize(); return { u, l, L1, L2, bu: frame(b.clone().sub(a).normalize(), n).invert(), bl: frame(c.clone().sub(b).normalize(), n).invert() }; };
  const leg = { L: chain('thighL', 'shinL', 'footL', V(0, 0, 1)), R: chain('thighR', 'shinR', 'footR', V(0, 0, 1)) }, arm = { L: chain('armL', 'foreL', 'handL'), R: chain('armR', 'foreR', 'handR') };
  function ik(c, A, tgt, pole) { // двухзвенная ОК; возвращает фактическое положение конца
    const d = tgt.clone().sub(A), len = clamp(d.length(), Math.abs(c.L1 - c.L2) + .02, (c.L1 + c.L2) * .998), dir = d.normalize(), p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), ca = clamp((c.L1 * c.L1 + len * len - c.L2 * c.L2) / (2 * c.L1 * len), -1, 1), sa = Math.sqrt(1 - ca * ca), u = dir.clone().multiplyScalar(ca).addScaledVector(p, sa), mid = A.clone().addScaledVector(u, c.L1), end = A.clone().addScaledVector(dir, len), l = end.clone().sub(mid).normalize(), n = V().crossVectors(dir, p).normalize();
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
  const grip = { L: .35, R: .35 }, point = { L: 0, R: 0 };
  function curl(s) { for (const f of fing[s]) { let a = grip[s]; if (f.i === 2) a = lerp(a, .05, point[s]); const m = f.i === 1 ? [.35, .5, .55][f.k - 1] : [1.25, 1.45, .9][f.k - 1]; B[f.n].quaternion.setFromAxisAngle(f.ax, a * m * (f.i === 1 ? .9 : 1 + (f.i - 3) * .05)); } }

  /* --- инструмент и детали в руках --- */
  const tools = {}, hold = (s, o, tilt = 0) => { const h = hand[s], p = new THREE.Group(); p.position.copy(h.D).multiplyScalar(.092).addScaledVector(h.N, .032); p.quaternion.setFromUnitVectors(Z, h.S); p.add(o); o.rotation.x += tilt; B['hand' + s].add(p); return p; };
  tools.wrench = hold('R', wrenchMesh()); tools.wrench.visible = false;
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
    let kn = 0, bd = 0, tp = null; if (work) { tp = toL(work.p); const h = tp.y; kn = h < .82 ? 1 : 0; bd = kn ? .3 : clamp((1.25 - h) * 1.05, -.12, .62); } st.work = damp(st.work, work ? 1 : 0, work ? 7 : 6, dt); st.kneel = damp(st.kneel, kn, 5, dt); st.bend = damp(st.bend, bd, 6, dt); const idle = (1 - w) * (1 - st.air);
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
    hp.x = lerp(mx * .8 + st.shift * .026 * (1 - st.work), 0, w) + sway + st.leanZ * .32; hp.z = lerp(clamp(mz + .0, -.3, .3) * .75 - st.bend * .16 * st.work * (1 - st.kneel), 0, w) + st.leanX * .3 + J.hips.z; const base = hipH - .012 - w * lerp(.022, .062, r) - st.crouch - kd - wd2 - st.tired * .008 + st.air * .02; st.hipB = damp(st.hipB, base, ground ? 22 : 12, dt); hp.y = st.hipB + bob + bs * .002; st.lift = damp(st.lift ?? 0, 0, 5, dt);
    const pyw = Math.cos(st.ph * TAU) * lerp(.085, .13, r) * w * -sg, obl = Math.sin((st.ph + .02) * TAU) * lerp(.055, .05, r) * w + st.shift * .045 * idle * (1 - st.work);
    const eu = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    const midF = idle * clamp(wrap((foot.L.ty + foot.R.ty) / 2), -.7, .7) * .7; const hy = st.legYaw * .62 + pyw + midF, hpitch = .05 * w + st.leanX * .6 + r * w * .06 + st.bend * st.work * .42 + st.kneel * .1;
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
    spring(st, 'tw', 'twV', -pyw * 1.5 - st.om * .035 * idle, 16, .7, dt); const wy = work && tp ? clamp(Math.atan2(tp.x, tp.z), -.6, .6) * st.work : 0, tw = st.tw + wy * .5, hunch = (o.cold ? .1 : 0) * (1 - st.work) + st.tired * .1 * (1 - r * w) + st.crouch * 1.1;
    const cp = .02 + st.leanX * .95 + r * w * .1 + hunch + st.bend * st.work * 1.05 + st.kneel * .16 + st.hit * .5 + bs * ba * .7 + Math.sin(p2 - .4) * .018 * w, cr = -st.leanZ * .8 + obl * .55 + Math.sin(st.hit * 5) * .06, chest = eu(cp, tw, cr);
    set('spine', Rg.hips.clone().slerp(chest, .5)); set('chest', chest); const lk = o.look ? toL(o.look) : null; let hyw, hpt; const nk = at('hips', hp, J.neck); if (lk && (work || o.near)) { const d = lk.sub(V(0, hp.y + .7, .12)); hyw = Math.atan2(d.x, Math.max(d.z, .05)); hpt = -Math.atan2(d.y, Math.hypot(d.x, d.z)); } else { hyw = wrap(o.yaw - st.face) * (o.fp ? 1 : idle > .5 ? .75 : .45); hpt = -o.pitch * .6 + Math.sin(t * .37) * .02; if (Math.abs(hyw) > 1.9) hyw = 0; }
    st.head[0] = damp(st.head[0], clamp(hyw, -1.05, 1.05), 5, dt); st.head[1] = damp(st.head[1], clamp(hpt, -.55, .85), 7, dt); const hq = eu(st.head[1] + st.leanX * .15 + st.hit * .35, st.head[0], cr * .25); set('neck', chest.clone().slerp(hq, .48)); set('head', hq);

    /* ---------- ноги ---------- */
    const spineP = at('hips', hp, J.spine), chestP = at('spine', spineP, J.chest);
    for (const s of 'LR') { const f = foot[s], k = side[s], hj = at('hips', hp, J['thigh' + s]), a = f.ank.clone(); if (o.y0) a.y += o.y0; const ky = f.ty * .55 + hy * .45, knd = st.kneel > .3 && s === 'R' ? st.kneel : 0, pole = V(Math.sin(ky) + k * (.05 + st.crouch * .4 + st.bend * st.work * .12), -knd * .9, Math.cos(ky)); ik(leg[s], hj, a, pole); const q = Q().setFromAxisAngle(Y, f.ty).multiply(rx.setFromAxisAngle(X, f.th).clone()); set('foot' + s, q); set('toe' + s, f.th > 0 ? Q().setFromAxisAngle(Y, f.ty).multiply(Q().setFromAxisAngle(X, f.lock ? 0 : f.th * .72)) : q); }

    /* ---------- руки: мах с инерцией, затем цель ОК ---------- */
    st.carry = damp(st.carry, o.carry && o.carry !== 'ext' ? 1 : 0, 6, dt); st.ext = damp(st.ext ?? 0, o.carry === 'ext' ? 1 : 0, 6, dt); st.aim = damp(st.aim, o.aim ? 1 : 0, 8, dt);
    for (const s of 'LR') {
      const k = side[s], z = st.sw[s], p = st.ph + (s === 'L' ? 0 : .5), hold_ = s === 'L' ? Math.max(st.carry, st.ext * .8) : 0, cs = -Math.cos((p - .03) * TAU) * sg, amp = lerp(.34 * clamp(v / 1.5, .5, 1.35), .72 * clamp(v / 5, .75, 1.15), r) * (1 - hold_ * .75) * (o.cold ? .75 : 1);
      const a0 = w * (cs * amp + lerp(-.05, -.16, r)) + idle * (.04 + bs * .006) - st.leanX * .35 + st.air * lerp(-.25, .5, clamp(o.vy / 5, 0, 1)), e0 = w * lerp(.36 + cs * .16, 1.52 + cs * .3, r) + (1 - w) * (.22 + st.tired * .1) + st.air * .55; const ab = lerp(.1, .15, r) + st.air * .5 + Math.abs(st.leanZ) * .5 + st.crouch * .7;
      spring(z, 'a', 'v', a0, 17, .6, dt); spring(z, 'e', 'ev', e0, 19, .62, dt); z.ab = damp(z.ab ?? .1, ab, 10, dt);
      const cl = at('chest', chestP, J['clav' + s]), shr = bs * ba * 1.2 + (o.cold ? .07 : 0); set('clav' + s, chest.clone().multiply(eu(0, k * -z.a * .1, k * shr))); const A = at('clav' + s, cl, J['arm' + s]);
      const ud = V(0, -1, 0).applyAxisAngle(X, -z.a).applyAxisAngle(Z, k * z.ab), hx = V(1, 0, 0).applyAxisAngle(Y, -k * lerp(.18, .5, r)), fd = ud.clone().applyAxisAngle(hx, -Math.max(z.e, .08)); for (const d of [ud, fd]) d.applyQuaternion(Q().setFromAxisAngle(Y, tw * .8 + st.legYaw * .1)); const tg = A.clone().addScaledVector(ud, arm[s].L1).addScaledVector(fd, arm[s].L2), el = A.clone().addScaledVector(ud, arm[s].L1), pole = el.sub(A.clone().add(tg).multiplyScalar(.5)); if (pole.length() < .012) pole.set(k * .25, 0, -1); pole.normalize();
      // цели кистей: работа, переноска, огнетушитель
      let W = 0, wp = null, wS = null, wN = null, gr = lerp(.32, .72, r * w), pt = 0; const shake = Math.sin(t * 31) * .0015;
      if (work && tp) {
        const dir = V(tp.x, 0, Math.max(tp.z, .12)).normalize(), rt = V(dir.z, 0, -dir.x), reach = q => { const d = q.clone().sub(A), m = (arm[s].L1 + arm[s].L2) * .97; if (d.length() > m) d.setLength(m); return d.add(A); }, ty = work.type;
        if (ty === 'wheel') { const R = work.r ?? .17, cyc = fr(t * .85 + (s === 'L' ? 0 : .5)), pull = cyc < .62 ? cyc / .62 : 1 - (cyc - .62) / .38, a = (s === 'L' ? .35 : Math.PI - .35) + (pull - .5) * 1.25 * (work.dir ?? 1), off = cyc < .62 ? 0 : Math.sin((cyc - .62) / .38 * Math.PI) * .05; wp = tp.clone().addScaledVector(rt, Math.cos(a) * R).addScaledVector(Y, Math.sin(a) * R).addScaledVector(dir, -.05 - off); wS = rt.clone().multiplyScalar(-Math.sin(a)).addScaledVector(Y, Math.cos(a)).multiplyScalar(s === 'L' ? 1 : -1).addScaledVector(dir, -.2).normalize(); wN = rt.clone().multiplyScalar(-Math.cos(a)).addScaledVector(Y, -Math.sin(a)).addScaledVector(dir, .5).normalize(); gr = off ? .45 : .95; W = 1; }
        else if (ty === 'wrench') { const pr = work.on ? 1 : .25, cyc = fr(t * (work.on ? 1.25 : .5)), q = cyc < .6 ? cyc / .6 : 1 - (cyc - .6) / .4, e = q * q * (3 - 2 * q), a = -.5 - e * .85 * (.35 + pr * .65); if (s === 'R') { const h = rt.clone().multiplyScalar(-Math.cos(a)).addScaledVector(Y, Math.sin(a) * .9).addScaledVector(dir, -.42).normalize(); wp = tp.clone().addScaledVector(dir, -.03).addScaledVector(h, .235); wS = h.clone().negate(); wN = V().crossVectors(dir, h).normalize(); if (wN.y > 0) wN.negate(); wp.addScaledVector(wN, -.03); gr = 1; } else { wp = tp.clone().addScaledVector(rt, .15).addScaledVector(Y, -.05).addScaledVector(dir, -.07); wS = Y.clone().addScaledVector(rt, -.5).normalize(); wN = dir.clone().addScaledVector(rt, -.7).normalize(); gr = .55; } W = 1; }
        else if (ty === 'touch') { if (s === 'R') { const pr = Math.sin(clamp(work.k ?? 0, 0, 1) * Math.PI) * .03; wp = tp.clone().addScaledVector(dir, -.17 + pr); wS = Y.clone().addScaledVector(rt, .55).normalize(); wN = rt.clone().addScaledVector(Y, -.35).normalize(); gr = .85; pt = 1; W = 1; } }
        else if (ty === 'both') { const j = Math.sin(t * 5.2 + k) * .02; wp = tp.clone().addScaledVector(rt, k * (.09 + j)).addScaledVector(Y, Math.cos(t * 4.3 + k * 2) * .02).addScaledVector(dir, -.07); wS = Y.clone().addScaledVector(rt, -k * .4).normalize(); wN = rt.clone().multiplyScalar(-k).addScaledVector(dir, .4).normalize(); gr = .6 + Math.sin(t * 5 + k) * .15; W = 1; }
        if (wp) { wp = reach(wp); wp.y += shake; }
      }
      if (!W && st.aim > .05) { const pi = o.pitch ?? 0; if (s === 'R') { wp = V(-.05, 1.2, .46); wS = V(.1, .35, .94).normalize(); wN = V(.95, -.2, .1); gr = 1; } else { wp = V(.2, .98, .24); wS = V(0, .1, 1).normalize(); wN = V(0, -1, .1).normalize(); gr = 1; } W = st.aim; }
      else if (!W && s === 'L' && st.carry > .02) { const b = Math.sin(p2 + .6) * .012 * w; wp = V(.21 - .02 * r, 1.04 + b + st.hipB - J.hips.y, .27 + cs * .03 * w); wS = V(-.35, .3, .9).normalize(); wN = V(-.55, .84, 0).normalize(); gr = .62; W = st.carry; }
      if (s === 'L' && st.ext > .3) gr = 1;
      const H = st.hh[s], hwt = z.hw = damp(z.hw ?? 0, W, W > (z.hw ?? 0) ? 8 : 7, dt); if (wp) { if (z.fresh) H.lerp(wp, 1 - Math.exp(-dt * 26)); else H.copy(wp); z.fresh = 1; z.S = wS; z.N = wN; } else if (hwt < .02) z.fresh = 0;
      const e3 = hwt * hwt * (3 - 2 * hwt); if (e3 > .001) { tg.lerp(H, e3); pole.lerp(V(k * (.75 - st.kneel * .2), -.75, -.45), e3).normalize(); }
      ik(arm[s], A, tg, pole); const fq = Rg['fore' + s].clone(); let hqn = fq.clone().multiply(Q().setFromAxisAngle(hand[s].S, 0)); if (e3 > .001 && z.S) hqn.slerp(handQ(s, z.S, z.N), e3); else hqn.multiply(Q().setFromAxisAngle(V().crossVectors(hand[s].D, hand[s].N).normalize(), -.05 + Math.sin(p * TAU + 1) * .12 * w)); set('twist' + s, fq.clone().slerp(hqn, .5)); st.lastQ = 0; B['hand' + s].quaternion.copy(tq.copy(fq).invert()).multiply(hqn); Rg['hand' + s].copy(hqn);
      grip[s] = damp(grip[s], gr, 12, dt); point[s] = damp(point[s], pt, 12, dt); curl(s);
      z.wrist = arm[s]; z.bend = 1 - ud.dot(fd);
    }
    // детали держатся вертикально под левой кистью
    g.updateMatrixWorld(true); const hl = hand.L, hw = hl.D.clone().multiplyScalar(.09).addScaledVector(hl.N, .035).applyMatrix4(B.handL.matrixWorld); g.worldToLocal(hw); for (const n in PARTS) { const q = tools[n]; if (!q.visible) continue; q.position.copy(hw); q.rotation.set(st.sw.L.a * (n === 'ext' ? -.35 : -.1) + (st.aim > .5 ? -.25 : 0), .3, -st.leanZ * .5); }

    /* складки и ветер в шейдере ткани */
    const U = cloth.u; for (const [i, s] of [[0, 'L'], [1, 'R']]) { const a = Rg['thigh' + s], b = Rg['shin' + s]; U.uBend.value.setComponent(i, 1 - Math.abs(a.dot(b))); U.uBend.value.setComponent(i + 2, 1 - Math.abs(Rg['arm' + s].dot(Rg['fore' + s]))); } U.uFlap.value = .0008 + Math.min(sp, 6) * .0003 + (o.wind ?? 0) * .0004; U.uT.value = t;
    g.userData.headP = at('neck', at('chest', chestP, J.neck), J.head).add(V(0, .08, .09).applyQuaternion(Rg.head)); g.userData.st = st;
  }
  g.userData.update = update; g.userData.foot = foot; g.userData.B = B;
  /* олений ободок поверх каски: рога, уши, бубенцы */
  const deer = new THREE.Group(); deer.visible = false; deer.position.copy(V(0, 1.752, .045)).sub(J.head); B.head.add(deer); {
    const horn = paint(0x6e4a2a, { rough: .85, rust: 0, dirt: .3, dyn: true }), red = paint(0xb01018, { rough: .6, rust: 0, dirt: .1, dyn: true }), fur = paint(0x8a5c36, { rough: .95, rust: 0, dirt: .2, dyn: true }), gold = new THREE.MeshStandardMaterial({ color: 0xe0b040, metalness: .9, roughness: .25 }), add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; deer.add(o); return o; };
    const band = add(new THREE.TorusGeometry(.137, .0075, 6, 24, Math.PI), red); band.scale.z = 1.7; const limb = (p, r0, r1) => { for (let i = 1; i < p.length; i++) { const a = V(...p[i - 1]), b = V(...p[i]), d = b.clone().sub(a), t = i / (p.length - 1), o = add(new THREE.CylinderGeometry(lerp(r0, r1, t), lerp(r0, r1, (i - 1) / (p.length - 1)), d.length() * 1.06, 7), horn); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(Y, d.normalize()); } };
    for (const s of [-1, 1]) { limb([[.066, .118, 0], [.088, .17, -.01], [.122, .222, -.022], [.156, .282, -.02], [.158, .345, 0], [.132, .392, .018]].map(([x, y, z]) => [x * s, y, z]), .0135, .005); limb([[.1, .19, -.013], [.078, .235, .03], [.082, .27, .055]].map(([x, y, z]) => [x * s, y, z]), .009, .004); limb([[.14, .254, -.02], [.196, .29, -.012], [.216, .334, .008]].map(([x, y, z]) => [x * s, y, z]), .009, .004); limb([[.158, .318, -.008], [.196, .366, -.01]].map(([x, y, z]) => [x * s, y, z]), .007, .0035);
      const ear = add(new THREE.SphereGeometry(1, 10, 8), fur); ear.scale.set(.058, .024, .014); ear.position.set(s * .142, .108, .004); ear.rotation.z = s * -.35; const bell = add(new THREE.SphereGeometry(.0125, 10, 8), gold); bell.position.set(s * .098, .092, .024); }
  }
  squash(deer); /* зимняя форма: подшлемник, меховой воротник и тёплые рукавицы поверх перчаток */
  const warmG = []; { const fur = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), knit = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 1, side: THREE.DoubleSide }), mitt = paint(0x2b2d30, { rough: .95, rust: 0, dirt: .35, dyn: true }), put = (bone, o, x, y, z) => { const p = new THREE.Group(); p.position.copy(V(x, y, z)).sub(J[bone]); p.add(o); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); B[bone].add(p); warmG.push(p); return p; };
    const col = new THREE.Group(), rg = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); const ring = a => { const f = Math.cos(a); return V(Math.sin(a) * .122, .038 - f * .030, f * (f > 0 ? .118 : .104)); }; { // мягкий валик с неровным ворсом
      const pts = []; for (let i = 0; i <= 28; i++) pts.push(ring(.3 + i / 28 * (TAU - .6))); const g_ = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, .033, 12), p_ = g_.attributes.position, n_ = g_.attributes.normal; for (let i = 0; i < p_.count; i++) { const e = Math.min(1, Math.min(i / 13 | 0, 64 - (i / 13 | 0)) / 5), k = (rg() - .5) * .009 - (1 - Math.sqrt(e)) * .03; p_.setXYZ(i, p_.getX(i) + n_.getX(i) * k, p_.getY(i) + n_.getY(i) * k, p_.getZ(i) + n_.getZ(i) * k); } g_.computeVertexNormals(); col.add(new THREE.Mesh(g_, fur)); } put('chest', squash(col), 0, 1.505, .012);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(.104, LITE ? 16 : 24, 12, Math.PI * .5 + .78, TAU - 1.56, .5, 1.9), knit); hood.scale.set(.88, 1.22, 1.08); put('head', hood, 0, 1.70, .032); const neck = new THREE.Mesh(new THREE.CylinderGeometry(.066, .082, .12, 18, 1, true), knit); put('neck', neck, 0, 1.545, .014);
    for (const s of 'LR') { const h = hand[s], c = J['hand' + s], o = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mitt), q = h.D.clone().multiplyScalar(.075).addScaledVector(h.N, .012), cu = new THREE.Mesh(new THREE.CylinderGeometry(.048, .053, .085, 14), mitt); o.scale.set(.052, .034, .088); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(h.S.clone(), V().crossVectors(h.D, h.S), h.D.clone())); put('hand' + s, o, c.x + q.x, c.y + q.y, c.z + q.z); cu.quaternion.setFromUnitVectors(Y, h.D); put('hand' + s, cu, c.x - h.D.x * .015, c.y - h.D.y * .015, c.z - h.D.z * .015); }
  }
  const dress = () => { const on = cloth.u.uWinter.value > .5; for (const o of warmG) o.visible = on && !(cloth.u.uFp.value && o.parent === B.head); }; g.userData.dress = dress; dress();
  /* щиток сварщика и электрододержатель: видны только во время сварки */
  const shield = new THREE.Group(); shield.visible = false; shield.position.copy(V(0, 1.665, .075)).sub(J.head); B.head.add(shield); { const m = paint(0x17191b, { rough: .45, rust: 0, dirt: .3, dyn: true }), s = new THREE.Mesh(new THREE.CylinderGeometry(.138, .118, .27, LITE ? 14 : 26, 1, true, -1.45, 2.9), m); s.material = m.clone(); s.material.side = THREE.DoubleSide; s.material.onBeforeCompile = m.onBeforeCompile; s.castShadow = true; shield.add(s); const f = new THREE.Mesh(new THREE.BoxGeometry(.112, .06, .012), new THREE.MeshStandardMaterial({ color: 0x06281a, roughness: .08, metalness: .3 })); f.position.set(0, .045, .134); shield.add(f); }
  const torchG = new THREE.Group(); { const m = paint(0x1b1c1e, { rough: .6, rust: 0, dirt: .3, dyn: true }), h = new THREE.Mesh(new THREE.CylinderGeometry(.015, .017, .16, 8), m), e = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .24, 6), new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: .7 })); h.rotation.x = Math.PI / 2; e.position.set(0, -.115, -.105); e.rotation.x = .3; torchG.add(h, e); } const rod = hold('R', torchG); rod.visible = false;
  g.userData.weld = on => { shield.visible = on && !cloth.u.uFp.value; rod.visible = on; };
  g.userData.holiday = on => { deer.userData.on = on; deer.visible = on && !cloth.u.uFp.value; };
  g.userData.fp = on => { deer.visible = !on && !!deer.userData.on; for (const n of ['skin', 'eyes', 'brow', 'hat', 'glass', 'gaiter', 'gear']) if (n !== 'gear') { const m = mesh[n].material; m.colorWrite = m.depthWrite = !on; } mesh.brow.material.depthWrite = mesh.glass.material.depthWrite = false; cloth.u.uFp.value = on ? 1 : 0; };
  return g;
}

/* ---------- материалы ---------- */
const cloth = { u: { uBend: { value: new THREE.Vector4() }, uFlap: { value: 0 }, uT: { value: 0 }, uDirt: { value: .6 }, uWinter: { value: 0 }, uNight: { value: 0 }, uFp: { value: 0 }, uOrg: { value: V(.56, .125, .022) }, uNav: { value: V(.018, .028, .055) }, uNy: { value: 0 } } }; export const clothU = cloth.u;
const Phys = o => { if (!LITE) return new THREE.MeshPhysicalMaterial(o); const { sheen, sheenColor, sheenRoughness, clearcoat, clearcoatRoughness, ...q } = o; if (clearcoat > .5 && q.roughness === undefined) q.roughness = .38; return new THREE.MeshStandardMaterial(q); }; // на телефоне без бархата и лака: разница не видна, а считается вдвое быстрее
function materials(m) {
  m.gaiter ??= new THREE.Mesh();
  const shadowT = m => { m.shadowSide = THREE.DoubleSide; return m; };
  const suit = shadowT(Phys({ color: 0xffffff, roughness: .92, side: THREE.DoubleSide, sheen: .5, sheenRoughness: .6, sheenColor: 0x7a4020, vertexColors: true }));
  // покрой, швы, световозвращающие ленты, складки и грязь рисуются в координатах выкройки (поза привязки)
  suit.onBeforeCompile = s => {
    Object.assign(s.uniforms, cloth.u, { tN: { value: T.cloth_n }, tG: { value: T.rust }, uSnow: uni.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;uniform float uT,uFlap,uWinter;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vP=position*2.;vNl=normal;{float k=smoothstep(1.35,.9,vP.y)+smoothstep(.22,.42,abs(vP.x));transformed+=normal*.5*uFlap*k*(sin(uT*5.+vP.y*19.+vP.x*13.)+.6*sin(uT*8.3+vP.z*23.-vP.y*11.));}
      // зимний костюм: стёганый утеплитель, перехваченный на поясе, у запястий и щиколоток
      if(uWinter>.5){float ax=abs(vP.x),y=vP.y,arm=smoothstep(.19,.24,ax),tor=smoothstep(1.075,1.17,y)*smoothstep(1.50,1.44,y)*(1.-arm),leg=smoothstep(.17,.26,y)*smoothstep(.90,.80,y),sl=arm*smoothstep(.50,.46,ax);float quilt=.72+.28*abs(sin(mix(y,ax*1.15+y*.4,arm)*36.));float front=smoothstep(.02,.07,vP.z)*tor;transformed+=normal*.5*quilt*(tor*(.026-.014*front)+sl*.021+leg*.022);}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP,vNl;uniform sampler2D tN,tG;uniform vec4 uBend;uniform float uDirt,uWinter,uNight,uSnow,uFp,uNy;uniform vec3 uOrg,uNav;float gR,gA,gL;
      const vec3 SH=vec3(.204,1.484,.019),EL=vec3(.377,1.286,.023),WR=vec3(.511,1.159,.211);
      float band(float x,float a,float b){float w=fwidth(x)+1e-5;return smoothstep(a-w,a+w,x)*smoothstep(b+w,b-w,x);}
      vec3 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`)
      .replace('#include <color_fragment>', `vec3 q=vec3(abs(vP.x),vP.yz);vec3 tw=pow(abs(normalize(vNl)),vec3(4.));tw/=tw.x+tw.y+tw.z;if(uFp>.5&&vP.y>1.47&&q.x<.13)discard;
      vec3 ud=normalize(EL-SH),fd=normalize(WR-EL);float ua=dot(q-SH,ud)/distance(EL,SH),fa=dot(q-EL,fd)/distance(WR,EL);
      gA=smoothstep(.185,.215,q.x+max(0.,1.2-q.y)*.35-max(0.,q.y-1.42)*.2)*step(1.02,q.y);float legK=step(q.y,.93);
      float trim=vColor.g,cav=vColor.r;
      vec3 org=uOrg,nav=uNav;
      float yoke=smoothstep(1.418,1.421,q.y+q.x*.10*(1.-gA));float cuff=gA*step(.86,fa);float hem=step(q.y,.15);float knee=legK*band(q.y,.44,.66)*step(.02,vP.z)*step(q.x,.235)*step(.065,q.x);float sideP=legK*step(.0,1.)*band(q.y,.15,.93)*smoothstep(.0,.004,q.x-(.200+(.93-q.y)*.075));
      float nk=max(max(yoke,cuff),max(hem,max(knee,sideP*.0)));nk=max(nk,step(.5,trim));vec3 col=mix(org,nav,nk);col=mix(col,vec3(.66,.67,.69),uNy*max(cuff,hem));
      gL=0.;gL=max(gL,(1.-gA)*band(q.y,1.150,1.198)*step(.95,q.y));gL=max(gL,gA*band(ua,.42,.60));gL=max(gL,gA*band(fa,.46,.65));gL=max(gL,legK*band(q.y,.335,.383));gL=max(gL,legK*band(q.y,.235,.283));gL=max(gL,(1.-gA)*band(q.x,.112,.150)*band(q.y,1.198,1.50));gL*=1.-step(.5,trim);
      float ed=(1.-gA)*(band(q.y,1.138,1.150)+band(q.y,1.198,1.210))+gA*(band(ua,.375,.42)+band(ua,.60,.645)+band(fa,.41,.46)+band(fa,.65,.70))+legK*(band(q.y,.323,.335)+band(q.y,.383,.395)+band(q.y,.223,.235)+band(q.y,.283,.295));ed=clamp(ed,0.,1.)*(1.-gL);
      col=mix(col,vec3(.62,.70,.03),ed);col=mix(col,vec3(.52,.54,.55),gL);
      // строчки
      float st=0.;st=max(st,(1.-gA)*band(abs(q.y-1.047),.026,.0275));st=max(st,band(abs(q.x-.0165),-.001,.0008)*step(.95,q.y)*step(0.,vP.z)*(1.-gA));st=max(st,gA*band(abs(fa-.875),-.004,.003));st=max(st,band(abs(q.y-.158),-.001,.0008)*legK);col*=1.-st*.45;
      vec3 g1=tri(tG,vP*1.7,tw),g2=${LITE ? 'texture2D(tG,vP.xy*.63+.2).rgb' : 'tri(tG,vP*.63+.2,tw)'};float l1=dot(g1,vec3(.333)),l2=dot(g2,vec3(.333));
      float use=smoothstep(.55,.05,q.y)*.75+legK*exp(-pow((q.y-.55)/.12,2.))*step(0.,vP.z)*.7+gA*smoothstep(.4,1.,fa)*.8+.22;float dt=clamp(uDirt*use*smoothstep(.12,.55,l1*.6+l2*.7)*1.7,0.,.8);
      col*=.80+l2*.34;col=mix(col,vec3(.135,.098,.062)*(.6+l1),dt*(1.-gL*.5));col=mix(col,vec3(.012,.010,.009),smoothstep(.44,.6,l1*l2*2.1+use*.22*uDirt)*.6*uDirt);
      col*=mix(.42,1.1,smoothstep(.05,.75,cav));col=mix(col,col*1.18+.012,smoothstep(.7,1.,cav)*.5);
      {float ar=smoothstep(.19,.24,q.x),s=abs(sin(mix(q.y,q.x*1.15+q.y*.4,ar)*36.));col*=1.-uWinter*(1.-gL)*smoothstep(.22,.0,s)*.42;}col=mix(col,vec3(.8,.84,.9),uWinter*smoothstep(.55,.95,vNl.y+(l1-.3)*.8)*.75);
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
  m.skin.material = Phys({ map: tex.skin, normalMap: tex.skinN, normalScale: new THREE.Vector2(.7, .7), roughness: .52, sheen: .35, sheenColor: 0xc05a40, sheenRoughness: .45, color: 0xf2ded2 });
  m.skin.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*2.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <map_fragment>', `#include <map_fragment>
    {float beard=smoothstep(1.692,1.672,vP.y)*smoothstep(1.60,1.625,vP.y)*smoothstep(.055,.10,vP.z)*(1.-smoothstep(.012,.0,abs(vP.y-1.668))*step(abs(vP.x),.024)*step(.15,vP.z));float hair=smoothstep(1.725,1.745,vP.y)*smoothstep(.095,.06,vP.z);hair=max(hair,smoothstep(1.675,1.70,vP.y)*smoothstep(.035,.015,vP.z));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.60,.58,.60),beard*.7);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.30,.26,.24),hair*.85);}`); };
  m.eyes.material = Phys({ map: tex.eye, roughness: .08, clearcoat: 1 }); m.brow.material = new THREE.MeshStandardMaterial({ map: tex.brow, transparent: true, depthWrite: false, roughness: .9, color: 0x6a5444 });
  const vcol = (o) => { const q = Phys({ vertexColors: true, ...o }); q.onBeforeCompile = s => { Object.assign(s.uniforms, { tN: { value: T.cloth_n }, tG: { value: T.rust }, uDirt: cloth.u.uDirt, uFp: cloth.u.uFp }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position*2.;vNl=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;uniform sampler2D tN,tG;uniform float uDirt,uFp;float gQ;').replace('#include <color_fragment>', 'if(uFp>.5&&vP.y>1.46&&abs(vP.x)<.14)discard;vec3 tw=pow(abs(normalize(vNl)),vec3(4.));tw/=tw.x+tw.y+tw.z;float n1=texture2D(tG,vP.zy*2.1).r*tw.x+texture2D(tG,vP.xz*2.1).r*tw.y+texture2D(tG,vP.xy*2.1).r*tw.z;diffuseColor.rgb=vColor.rgb*(.75+n1*.6);gQ=clamp(uDirt*smoothstep(.25,.6,n1)*.8,0.,.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.09,.06),gQ);diffuseColor.a=1.;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vColor.a,.9,gQ);').replace('#include <normal_fragment_maps>', '{vec3 p=vP*9.;vec3 d=vec3(0.,texture2D(tN,p.zy).yx-.5)*tw.x+vec3(texture2D(tN,p.xz).x-.5,0.,texture2D(tN,p.xz).y-.5)*tw.y+vec3(texture2D(tN,p.xy).xy-.5,0.)*tw.z;normal=normalize(normal+(viewMatrix*vec4(d,0.)).xyz*.35*smoothstep(.45,.8,vColor.a));}'); }; return q; };
  m.gear.material = vcol({ side: 2 }); m.gaiter.material = vcol({ side: 2, sheen: .6, sheenRoughness: .5 }); m.hat.material = vcol({ clearcoat: .55, clearcoatRoughness: .22, side: 2 }); for (const k of ['gear', 'gaiter', 'hat']) shadowT(m[k].material);
  m.boots.material = Phys({ map: tex.boot, normalMap: tex.bootN, color: 0x5a5048, roughness: .55, clearcoat: .15, clearcoatRoughness: .5 });
  m.glass.material = Phys({ color: 0x9fb4b8, transparent: true, opacity: .26, roughness: .04, metalness: 0, clearcoat: 1, side: 2, depthWrite: false, envMapIntensity: 1.6 }); m.glass.castShadow = m.brow.castShadow = false; m.gaiter.visible = false;
}
