// Наблюдающий: выходит на опасные работы, стоит с наветренной стороны, смотрит за воздухом и один раз останавливает грубую ошибку
import * as THREE from 'three';
import { makeWorker } from './worker.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let man; // один второй человек на игру: мастер в заставке и наблюдающий на смене
export function secondMan() {
  if (man) return man; man = makeWorker(true); const h = man.userData.mesh.hat, q = h.geometry = h.geometry.clone(), a = q.attributes.color, n = q.attributes.color = new THREE.Float32BufferAttribute(a.count * 4, 4); for (let i = 0; i < a.count; i++) n.setXYZW(i, a.getX(i) * .72, a.getY(i) * .05, a.getZ(i) * .035, a.itemSize > 3 ? a.getW(i) : 1); // красная каска; четвёртая составляющая — шероховатость
  return man;
}
const DANGER = f => !!(f && (f.air || f.gas || f.leak || f.elec || f.haz?.includes('press')));
export function makeCrew(c) {
  let m = null, f = null, on = false, leave = false, warned = false, sig = 0, talk = 0, stand = V(), from = V(), goal = V(), pos = V(), face = 0, vel = 0, idleT = 0; const seen = V();
  const free = (x, z) => { const p = V(x, 0, z); c.collide(p, 0); return Math.hypot(p.x - x, p.z - z) < .03 && c.floor(x, z, 0) < .05; };
  const clear = (a, b) => { const d = a.distanceTo(b), n = Math.ceil(d / .35); for (let i = 1; i < n; i++) if (!free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  // место: 2,6–4,6 м от узла, не на пути к точкам, лучше с наветренной стороны и чтобы туда можно было дойти по прямой
  function place(p) {
    let best = null; for (let r = 2.6; r < 5.2; r += .5) for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.283, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!free(x, z)) continue; const near = Math.min(...Object.values(m.points).map(q => Math.hypot(q.p.x - x, q.p.z - z))); if (near < 1.15) continue;
      const w = c.wind(), up = -(Math.cos(a) * w.x + Math.sin(a) * w.y) / (Math.hypot(w.x, w.y) || 1), pl = Math.hypot(c.P.pos.x - x, c.P.pos.z - z), s = up * 1.2 - Math.abs(r - 3.4) * .5 - (pl < 1.4 ? 3 : 0); if (best && s <= best.s) continue;
      let src = null; for (let j = 0; j < 16 && !src; j++) { const b = j / 16 * 6.283 + a, q = V(x + Math.cos(b) * 9, 0, z + Math.sin(b) * 9); if (free(q.x, q.z) && clear(q, V(x, 0, z))) src = q; } best = { s: s + (src ? 1 : 0), x, z, src };
    } return best;
  }
  const api = {
    get active() { return on && !leave; }, get pos() { return pos; }, get warned() { return warned; },
    assign(mm) { // наряд принят
      if (!DANGER(mm.fault)) return false; m = mm; f = mm.fault; const p = m.points[c.fixPoint(f)].p, b = place(p); if (!b) { m = null; return false; } const g = secondMan(); stand.set(b.x, 0, b.z); from.copy(b.src ?? stand); warned = false; leave = false;
      if (!on) { pos.copy(from); g.userData.reset(); g.userData.dress(); face = Math.atan2(stand.x - from.x, stand.z - from.z); c.scene.add(g); on = true; } goal.copy(stand); talk = 0; return true;
    },
    /* грубая ошибка: наблюдающий останавливает один раз за наряд, дальше отвечает сам слесарь */
    stop(why, fix) { if (!api.active || warned || !c.D().guide) return false; warned = true; sig = 2.4; talk = 3; c.say('Стой! ' + fix, true, 6, 'Наблюдающий'); c.note('stop', 'Наблюдающий остановил: ' + why[0].toLowerCase() + why.slice(1), fix); c.whistle(); return true; },
    reset() { if (on) c.scene.remove(man); on = false; m = f = null; leave = false; },
    step(dt, t) {
      if (!on) return; const g = secondMan(); if (!leave && (!m.fault || m.fault !== f)) { leave = true; goal.copy(from); idleT = 1.6; } idleT -= dt; if (leave && idleT < 0 && (pos.distanceTo(from) < .4 || pos.distanceTo(c.P.pos) > 26)) return api.reset();
      const d = V().copy(goal).sub(pos), L = d.length(), go = L > .12 && !(leave && idleT > 0), run = m.fire > 0; vel += ((go ? Math.min(run ? 3.2 : 1.45, .35 + L * 1.6) : 0) - vel) * Math.min(1, dt * 6); if (go) pos.addScaledVector(d.normalize(), Math.min(L, vel * dt)); const look = c.P.pos, want = go ? Math.atan2(d.x, d.z) : Math.atan2(look.x - pos.x, look.z - pos.z), df = wrap(want - face); face += Math.max(-dt * 5, Math.min(dt * 5, (go || Math.abs(df) > .5 ? df : 0) * Math.min(1, dt * 6)));
      const dp = Math.hypot(look.x - pos.x, look.z - pos.z); if (dp < .62 && dp > .01) { const k = (.62 - dp) / dp; pos.x += (pos.x - look.x) * k; pos.z += (pos.z - look.z) * k; } sig -= dt; talk -= dt; const far = pos.distanceTo(c.cam.position) > 55; g.visible = !far; if (far) return;
      g.position.copy(pos); g.rotation.y = face; g.userData.dress(); g.userData.update(dt, t + 3.7, { pos, face, yaw: Math.atan2(look.x - pos.x, look.z - pos.z), pitch: -.05, ground: true, go, vy: 0, fp: false, exert: 0, cold: c.cold(), work: null, near: !go, look: go ? null : seen.set(look.x, (c.P.vis ?? 0) + 1.6, look.z), carry: null, aim: false, talk, signal: sig > 0, floor: () => 0, wind: 1 }); for (const s of g.userData.steps) if (dp < 14) c.stepSound(1 / (1 + dp * .4));
    },
  }; return api;
}
