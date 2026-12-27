// Наблюдающий: выходит на опасные работы, стоит с наветренной стороны, при ошибке подаёт голос, в спокойное время уходит на перекур к шлагбауму
import * as THREE from 'three';
import { makeWorker } from './worker.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let man, third; // один второй человек на игру: мастер в заставке и наблюдающий на смене
export function secondMan() {
  return man ??= helmet(.72, .05, .035); // красная каска
}
function helmet(r, g_, b_) {
  const man = makeWorker(true), h = man.userData.mesh.hat, q = h.geometry = h.geometry.clone(), a = q.attributes.color, n = q.attributes.color = new THREE.Float32BufferAttribute(a.count * 4, 4); for (let i = 0; i < a.count; i++) n.setXYZW(i, a.getX(i) * r, a.getY(i) * g_, a.getZ(i) * b_, a.itemSize > 3 ? a.getW(i) : 1); // четвёртая составляющая — шероховатость
  return man;
}
const DANGER = f => !!(f && (f.air || f.gas || f.leak || f.elec || f.haz?.includes('press')));
export function makeCrew(c) {
  let m = null, f = null, on = false, mode = '', warned = 0, sig = 0, talk = 0, stand = V(), from = V(), goal = V(), pos = V(), face = 0, vel = 0, idleT = 0, cool = 0, breaks = 0, way = [], grid = null, smokeT = 0; const seen = V();
  const free = (x, z) => { const p = V(x, 0, z); c.collide(p, 0); return Math.hypot(p.x - x, p.z - z) < .03 && c.floor(x, z, 0) < .05; };
  const clear = (a, b) => { const d = Math.hypot(a.x - b.x, a.z - b.z), n = Math.ceil(d / .35); for (let i = 1; i < n; i++) if (!free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  // место: 2,6–4,6 м от узла, не на пути к точкам, лучше с наветренной стороны и чтобы туда можно было дойти по прямой
  function place(p) {
    let best = null; for (let r = 2.6; r < 5.2; r += .5) for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.283, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!free(x, z)) continue; const near = Math.min(...Object.values(m.points).map(q => Math.hypot(q.p.x - x, q.p.z - z))); if (near < 1.15) continue;
      const w = c.wind(), up = -(Math.cos(a) * w.x + Math.sin(a) * w.y) / (Math.hypot(w.x, w.y) || 1), pl = Math.hypot(c.P.pos.x - x, c.P.pos.z - z), s = up * 1.2 - Math.abs(r - 3.4) * .5 - (pl < 1.4 ? 3 : 0); if (best && s <= best.s) continue;
      let src = null; for (let j = 0; j < 16 && !src; j++) { const b = j / 16 * 6.283 + a, q = V(x + Math.cos(b) * 9, 0, z + Math.sin(b) * 9); if (free(q.x, q.z) && clear(q, V(x, 0, z))) src = q; } best = { s: s + (src ? 1 : 0), x, z, src };
    } return best;
  }
  /* дорога в обход оборудования: сетка в метр, затем спрямление */
  const GX = -55, GZ = -45, GW = 113, GH = 87;
  function route(a, b) { // стартует из любой точки, конец может стоять на площадке
    if (clear(a, b)) return [b]; if (!grid) { grid = new Uint8Array(GW * GH); for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) grid[z * GW + x] = free(GX + x, GZ + z) ? 1 : 0; }
    const id = p => clampI(Math.round(p.z - GZ), GH) * GW + clampI(Math.round(p.x - GX), GW), near = p => { const q = id(p); if (grid[q]) return q; for (let r = 1; r < 5; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (grid[q + dz * GW + dx]) return q + dz * GW + dx; return q; };
    const A = near(a), Z = near(b), prev = new Int32Array(GW * GH).fill(-1), Q = [Z]; prev[Z] = Z; for (let i = 0; i < Q.length && prev[A] < 0; i++) { const q = Q[i], x = q % GW; for (const [dx, d] of [[1, 1], [-1, -1], [0, GW], [0, -GW]]) { const n = q + d; if (x + dx < 0 || x + dx >= GW || n < 0 || n >= GW * GH || !grid[n] || prev[n] >= 0) continue; prev[n] = q; Q.push(n); } }
    if (prev[A] < 0) return [b]; const P = []; for (let q = A; ; q = prev[q]) { P.push(V(GX + q % GW, 0, GZ + (q / GW | 0))); if (q === Z) break; } P.push(b.clone());
    const o = []; let k = a, i = 0; while (i < P.length) { let j = Math.min(P.length - 1, i + 24); while (j > i && !clear(k, P[j])) j--; o.push(P[j]); k = P[j]; i = j + 1; } return o;
  }
  const clampI = (v, n) => Math.max(0, Math.min(n - 1, v)), send = p => { way = route(pos, p); goal.copy(way.shift()); }, phrase = () => { talk = 2.2; c.voice('w', true); };
  const api = {
    route, get active() { return on && mode === 'watch'; }, get pos() { return pos; }, get warned() { return warned > 0; }, get mode() { return mode; },
    assign(mm) { // наряд принят
      if (!DANGER(mm.fault)) return false; m = mm; f = mm.fault; const p = m.points[c.fixPoint(f)].p, b = place(p); if (!b) { m = null; return false; } const g = secondMan(); stand.set(b.x, 0, b.z); from.copy(b.src ?? stand); warned = 0;
      if (!on || pos.distanceTo(c.P.pos) > 16) { pos.copy(from); g.userData.reset(); g.userData.dress(); face = Math.atan2(stand.x - from.x, stand.z - from.z); c.scene.add(g); on = true; way = []; goal.copy(stand); } else send(stand); mode = 'watch'; talk = 0; return true;
    },
    /* грубая ошибка: стажёра останавливает дважды за наряд и подсказывает, слесаря один раз и без подсказки, мастеру только фраза под руку */
    stop(why, fix) {
      if (!api.active) return false; const l = c.level(); if (warned >= [2, 1, 0][l]) { api.oops(); return false; } warned++; sig = 2.4; cool = 12; c.say(l ? 'Стой! Проверь порядок работ в наряде' : 'Стой! ' + fix, true, 6); c.note('stop', 'Наблюдающий остановил: ' + why[0].toLowerCase() + why.slice(1), fix); c.whistle(); phrase(); return true;
    },
    /* любая ошибка на глазах у наблюдающего */
    oops() { if (!api.active || cool > 0 || pos.distanceTo(c.P.pos) > 14) return; cool = 12; phrase(); },
    /* обед: наблюдающий идёт в бытовку от своего места или от курилки */
    lunch() { const g = secondMan(); if (!on) { pos.copy(c.spot.p); g.userData.reset(); g.userData.dress(); face = c.spot.a; c.scene.add(g); on = true; } mode = 'lunch'; send(c.door); },
    back() { if (on && mode !== 'watch') { mode = 'gone'; } },
    reset() { if (on) { c.scene.remove(man); man.userData.cig.visible = false; } on = false; mode = ''; m = f = null; way = []; breaks = 0; cool = 0; },
    step(dt, t) {
      if (!on) return; const g = secondMan(); cool -= dt;
      if (mode === 'watch' && (!m.fault || m.fault !== f)) { // работа сдана: на перекур или по своим делам
        mode = 'wait'; idleT = 14; const go = !breaks || Math.random() < .5; if (go && c.calm()) { mode = 'ask'; c.tell('smoke', () => on && mode === 'ask' && c.calm()); } }
      idleT -= dt;
      if (mode === 'ask') { if (c.said('smoke')) { breaks++; talk = 2; mode = 'walk'; send(c.spot.p); } else if (idleT < 0) mode = 'wait'; }
      if (mode === 'wait' && idleT < 10) { mode = 'gone'; send(from); }
      if (mode === 'walk' && pos.distanceTo(c.spot.p) < .3) { mode = 'smoke'; smokeT = 45 + Math.random() * 25; }
      if (mode === 'lunch' && Math.hypot(pos.x - c.door.x, pos.z - c.door.z) < .3) return api.reset_();
      if (mode === 'smoke' && (smokeT -= dt) < 0) { mode = 'gone'; send(V(0, 0, 47)); }
      if (mode === 'gone' && (pos.distanceTo(from) < .4 || pos.z > 45 || pos.distanceTo(c.P.pos) > 30)) return api.reset_();
      const d = V().copy(goal).sub(pos); let L = Math.hypot(d.x, d.z); if (L < .25 && way.length) { goal.copy(way.shift()); d.copy(goal).sub(pos); L = Math.hypot(d.x, d.z); } const last = !way.length, go = L > .12 && mode !== 'ask' && mode !== 'wait' && mode !== 'smoke', run = m?.fire > 0; vel += ((go ? Math.min(run ? 3.2 : mode === 'watch' && L > 6 ? 2.6 : 1.45, last ? .35 + L * 1.6 : 9) : 0) - vel) * Math.min(1, dt * 6); if (go) pos.addScaledVector(d.setY(0).normalize(), Math.min(L, vel * dt));
      const smoking = mode === 'smoke', look = c.P.pos, dp = Math.hypot(look.x - pos.x, look.z - pos.z), watch = !smoking || dp < 5, want = go ? Math.atan2(d.x, d.z) : watch ? Math.atan2(look.x - pos.x, look.z - pos.z) : c.spot.a, df = wrap(want - face); face += Math.max(-dt * 5, Math.min(dt * 5, (go || Math.abs(df) > .5 ? df : 0) * Math.min(1, dt * 6)));
      if (dp < .62 && dp > .01) { const k = (.62 - dp) / dp; pos.x += (pos.x - look.x) * k; pos.z += (pos.z - look.z) * k; } sig -= dt; talk -= dt; const far = pos.distanceTo(c.cam.position) > 55; g.visible = !far; if (far) return;
      g.position.copy(pos); g.rotation.y = face; g.userData.dress(); g.userData.update(dt, t + 3.7, { pos, face, yaw: watch ? Math.atan2(look.x - pos.x, look.z - pos.z) : c.spot.a, pitch: -.05, ground: true, go, vy: 0, fp: false, exert: 0, cold: c.cold(), work: null, near: !go, look: go || !watch ? null : seen.set(look.x, (c.P.vis ?? 0) + 1.6, look.z), carry: null, aim: false, talk: 0, signal: sig > 0, smoke: smoking, floor: () => 0, wind: 1 }); for (const s of g.userData.steps) if (dp < 14) c.stepSound(1 / (1 + dp * .4));
      if (smoking) { const q = g.userData.st.smk; if (q > 2.6 && q < 4 && Math.random() < dt * 16) c.puff(V(pos.x + Math.sin(face) * .22, 1.62, pos.z + Math.cos(face) * .22), V(Math.sin(face) * .5, .25, Math.cos(face) * .5), 1.8, .05, .5, [.8, .82, .86], .16); else if (Math.random() < dt * 3) { const h = g.userData.cig.getWorldPosition(V()); c.puff(h, V(0, .35, 0), 1.4, .012, .12, [.75, .78, .82], .16); } }
    },
    reset_() { const b = breaks; api.reset(); breaks = b; },
  }; return api;
}
/* Электрик, позывной восемнадцатый: приходит от ворот на КТП или к двигателю станка-качалки и сам выполняет весь порядок работ. Синяя каска */
export function makeSpark(c) {
  const off = ['panel', 4, s => { s.lock = 1; s.run = 0; }], start = ['panel', 3, s => { s.lock = s.verified = 0; s.run = 1; }], JOB = {
    fuse: [off, ['bus', 4, s => { s.verified = 1; }], ['gnd', 4, s => { s.gnd = 1; }], ['fuse', 7, s => { s.fixed = 1; }], ['gnd', 3, s => { s.gnd = 0; }], start],
    phase: [off, ['motor', 4, s => { s.verified = 1; }], ['motor', 8, s => { s.fixed = 1; }], start] }, GATE = V(1.6, 0, 47); let SEQ = JOB.fuse;
  let m = null, g = null, mode = '', wait = 0, i = 0, busy = 0, way = [], face = Math.PI, vel = 0, y = 0; const pos = V(), goal = V();
  const send = p => { way = c.route(pos, p); goal.copy(way.shift()); }, at = k => { const p = m.points[k].p; if (m.kind === 'ktp') return V(p.x, 0, p.z + .74); let b = null; for (const r of [.78, .95, 1.15]) for (let q = 0; q < 16; q++) { const x = p.x + Math.sin(q * .3927) * r, z = p.z + Math.cos(q * .3927) * r, n = V(x, 0, z); c.collide(n, 0); if (Math.hypot(n.x - x, n.z - z) > .03) continue; const s = Math.hypot(x - m.x, z - m.z) - r * 2; if (!b || s > b.s) b = { s, x, z }; } return b ? V(b.x, 0, b.z) : V(p.x, 0, p.z + .8); };
  const api = {
    get active() { return !!mode && mode !== 'way'; }, get mode() { return mode; }, get pos() { return pos; },
    call(mm) { m = mm; SEQ = JOB[mm.fault.k]; i = 0; if (mode === 'leave' || mode === 'lunch') { mode = 'walk'; send(at(SEQ[0][0])); } else { mode = 'way'; wait = 9; } }, reset() { if (g) c.scene.remove(g); mode = ''; m = null; way = []; },
    /* на обед электрик приходит от ворот вместе со всеми */
    lunch() { if (mode) return; third ??= helmet(.05, .19, .62); g = third; pos.copy(GATE); y = 0; g.userData.reset(); g.userData.dress(); c.scene.add(g); mode = 'lunch'; send(c.door); },
    step(dt, t) {
      if (!mode) return; if (mode === 'lunch') { if (Math.hypot(pos.x - c.door.x, pos.z - c.door.z) < .3) return api.reset(); } else if (mode !== 'leave' && !m.fault?.crew) return api.reset();
      if (mode === 'way') { if ((wait -= dt) > 0) return; third ??= helmet(.05, .19, .62); g = third; pos.copy(GATE); g.userData.reset(); g.userData.dress(); c.scene.add(g); face = Math.PI; mode = 'walk'; send(at(SEQ[0][0])); }
      const d = V(goal.x - pos.x, 0, goal.z - pos.z); let L = d.length(); if (L < .25 && way.length) { goal.copy(way.shift()); d.set(goal.x - pos.x, 0, goal.z - pos.z); L = d.length(); }
      if (mode === 'walk' && !way.length && L < .07) { mode = 'work'; busy = SEQ[i][1]; }
      if (mode === 'work' && (busy -= dt) <= 0) { SEQ[i][2](m.s); c.clank(); if (++i < SEQ.length) { mode = 'walk'; send(at(SEQ[i][0])); } else { mode = 'leave'; send(GATE); } }
      if (mode === 'leave' && pos.z > 45.5) return api.reset();
      const go = mode !== 'work' && L > .06, last = !way.length; vel += ((go ? Math.min(way.length > 1 || L > 8 ? 2.5 : 1.75, last ? .3 + L * 2 : 9) : 0) - vel) * Math.min(1, dt * 6); if (go) pos.addScaledVector(d.normalize(), Math.min(L, vel * dt)); y += (c.floor(pos.x, pos.z) - y) * Math.min(1, dt * 10);
      const wp_ = mode === 'work' ? m.points[SEQ[i][0]].p : null, want = go ? Math.atan2(d.x, d.z) : wp_ ? Math.atan2(wp_.x - pos.x, wp_.z - pos.z) : Math.PI, df = wrap(want - face); face += Math.max(-dt * 5, Math.min(dt * 5, df * Math.min(1, dt * 7))); const far = pos.distanceTo(c.cam.position) > 55; g.visible = !far; if (far) return;
      const p = mode === 'work' ? m.points[SEQ[i][0]].p : null; g.position.set(pos.x, y, pos.z); g.rotation.y = face; g.userData.dress(); g.userData.update(dt, t + 8.1, { pos: g.position, face, yaw: face, pitch: 0, ground: true, go, vy: 0, fp: false, exert: 0, cold: c.cold(), work: p ? { type: SEQ[i][1] > 6 ? 'both' : /bus|motor/.test(SEQ[i][0]) ? 'probe' : 'touch', p, k: .5 + Math.sin(t * 2) * .3, near: 1 } : null, near: !!p, look: p, carry: null, aim: false, talk: 0, floor: (x, z) => c.floor(x, z), wind: 1 });
    },
  }; return api;
}
