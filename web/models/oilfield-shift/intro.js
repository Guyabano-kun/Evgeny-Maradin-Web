// Заставка первого запуска, 27 секунд: вахтовка въезжает на промысел, мастер встречает рабочего и проводит инструктаж
import * as THREE from 'three';
import { M, V, bar, box, cyl, paint, sign } from './world.js';
import { makeWorker } from './worker.js';
const { clamp, lerp, smoothstep } = THREE.MathUtils, ease = (t, a, b) => smoothstep(t, a, b), LEN = 27;
/* [с, до, текст] */
const LINES = [
  [9.6, 12.7, 'С приездом! Сегодня ты дежурный слесарь.'],
  [12.8, 16.4, 'Порядок такой: нашёл причину, принял наряд-заказ, остановил, повесил замок, стравил давление.'],
  [16.5, 19.2, 'И только потом ключ в руки. К утечке газа подходи с наветренной стороны.'],
  [19.3, 22.8, 'С-2, П-2 и Н-2 стоят в резерве. Сначала переведи поток на них, потом ремонтируй.'],
  [22.9, 26.6, 'Схема промысла под картой. Распишись за инструктаж, и по местам!'],
];
const BZ = 30.5, WP = [[1.75, BZ - .7], [3.4, 28.6], [4.5, 23.2]], FM = V(4.45, 0, 21.4); // стоянка, путь рабочего от двери, место мастера

function makeBus() { // вахтовка: кабина над передней осью и пассажирский модуль на раме; едет к −z, дверь справа по ходу
  const g = new THREE.Group(), D = { ...M.dy }, glass = new THREE.MeshStandardMaterial({ color: 0x10181d, roughness: .08, metalness: .4 }), lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 5 }), red = new THREE.MeshStandardMaterial({ color: 0x7a0d08, emissive: 0xff2010, emissiveIntensity: 1.2 }); for (const [k, col] of [['yellow2', 0xd98a14], ['white', 0xd9d8d2], ['blue', 0x27548a]]) D[k] = paint(col, { rough: .4, rust: 0, dirt: .6, dyn: true }); const tyre = paint(0x1b1c1e, { rough: .9, rust: 0, dirt: .3, dyn: true });
  box(g, D.dark, 1, .28, 8.6, 0, .95, 0); // рама
  box(g, D.yellow2, 2.45, 1.05, 1.9, 0, 1.55, -3.35, .12); box(g, D.yellow2, 2.35, .95, 1.6, 0, 2.5, -3.2, .16); box(g, glass, 2.1, .72, .05, 0, 2.5, -4.01, .02); for (const s of [-1, 1]) { box(g, glass, .05, .62, .95, s * 1.18, 2.48, -3.25, .02); box(g, D.dark, .1, .42, .2, s * 1.42, 2.4, -4.05, .02); box(g, lamp, .34, .2, .06, s * .86, 1.3, -4.3, .02); box(g, red, .16, .24, .05, s * 1.02, 1.35, 4.42, .01); }
  box(g, D.dark, 2.5, .34, .28, 0, .98, -4.3, .05); box(g, D.dark, 1.5, .4, .04, 0, 1.62, -4.31, .01);
  box(g, D.white, 2.5, 2.15, 6.3, 0, 2.32, 1.25, .1); box(g, D.blue, 2.53, .4, 6.32, 0, 1.62, 1.25, .02); box(g, D.white, 2.3, .16, 6, 0, 3.46, 1.25, .05); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) if (s < 0 || i !== 1) box(g, glass, .05, .72, .92, s * 1.245, 2.62, -1.3 + i * 1.22, .04);
  sign(g, 'ВАХТА', -1.29, 1.62, 1.3, 1.6, .3, '#27548a', '#f3f1ea', -Math.PI / 2); sign(g, 'ВАХТА', 1.29, 1.62, 2.7, 1.6, .3, '#27548a', '#f3f1ea', Math.PI / 2);
  const door = new THREE.Group(); door.position.set(1.27, 0, -.56); g.add(door); box(door, D.blue, .06, 1.95, .86, 0, 2.22, .46, .02); box(door, glass, .07, .7, .6, 0, 2.7, .46, .02); box(g, glass, .04, 1.9, .84, 1.24, 2.22, -.1);
  for (let i = 0; i < 3; i++) box(g, D.steel, .5, .05, .8, 1.35 + i * .16, 1.05 - i * .32, -.1); // подножка
  const wh = []; for (const z of [-3.2, 1.9, 3.3]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 1.05, .56, z); g.add(w); cyl(w, tyre, .56, .36, 0, 0, 0, 'x'); cyl(w, D.steel, .27, .38, 0, 0, 0, 'x'); for (let i = 0; i < 6; i++) cyl(w, D.dark, .035, .4, 0, Math.cos(i * 1.047) * .18, Math.sin(i * 1.047) * .18, 'x', undefined, 6); wh.push(w); }
  bar(g, D.dark, V(-1.1, 1, -2.2), V(-1.1, 3.5, -2.2), .07, 10); g.userData = { door, wh }; return g;
}

export function makeIntro(c) { // c: scene, cam, P, sock, puff, thud, tone, paper, gate, animate, warm
  let t = 0, on = false, bus, boss, prev = 0, said = -1, ready = null; const I = { get on() { return on; }, engine: 0, focus: V(0, 0, 30) }, el = document.getElementById('intro'), cap = document.getElementById('introt'), v = V(), hp = V();
  const load = () => { // мастер: та же модель, красная каска
    if (!bus) { bus = makeBus(); boss = makeWorker(true); const h = boss.userData.mesh.hat, q = h.geometry = h.geometry.clone(), a = q.attributes.color, n = q.attributes.color = new THREE.Float32BufferAttribute(a.count * 4, 4); for (let i = 0; i < a.count; i++) n.setXYZW(i, a.getX(i) * .72, a.getY(i) * .05, a.getZ(i) * .035, a.itemSize > 3 ? a.getW(i) : 1); // четвёртая составляющая — шероховатость
      } c.scene.add(bus, boss);
  };
  I.start = async done => { I.done = done; load(); t = 0; said = -1; prev = 74; bus.position.set(0, 0, 74); boss.position.copy(FM); boss.userData.reset(); cap.textContent = ''; el.style.setProperty('--f', '1'); el.hidden = false; await c.warm(); on = true; };
  I.stop = () => { if (!on) return; on = false; el.hidden = true; c.scene.remove(bus, boss); c.gate.rotation.z = 0; I.engine = 0; c.paper(); I.done(); };
  document.getElementById('introx').addEventListener('click', I.stop); addEventListener('keydown', e => { if (on && !e.repeat && /^(Escape|Space|Enter|KeyE)$/.test(e.code)) { e.preventDefault(); I.stop(); } });

  // место на ломаной через d метров
  const walk = d => { for (let i = 1; i < WP.length; i++) { const [a, b] = WP[i - 1], [x, z] = WP[i], L = Math.hypot(x - a, z - b); if (d <= L || i === WP.length - 1) { const k = clamp(d / L, 0, 1); return [a + (x - a) * k, b + (z - b) * k, Math.atan2(x - a, z - b), d < L]; } d -= L; } };
  I.step = (dt, now) => {
    t += dt; if (t >= LEN) return I.stop(); const P = c.P, U = bus.userData;
    /* автобус: въезд, торможение, дверь */
    const k = clamp(t / 7, 0, 1), z = lerp(74, BZ, 1 - Math.pow(1 - k, 1.9)), sp = (prev - z) / Math.max(dt, 1e-3); prev = z; bus.position.set(0, k < 1 ? Math.sin(now * 17) * .006 : 0, z); bus.rotation.x = k > .7 && k < 1 ? .012 * Math.sin((k - .7) / .3 * Math.PI) : 0; for (const w of U.wh) w.rotation.x -= sp * dt / .56;
    c.gate.rotation.z = (ease(t, .1, 1.5) - ease(t, 5.2, 7)) * 1.35; U.door.position.z = -.56 + .9 * ease(t, 7.2, 7.9); I.engine = t < 7 ? .5 + sp * .03 : .22 * (1 - ease(t, 24, 27)) + .1;
    if (sp > 1) for (const s of [-1, 1]) if (Math.random() < dt * 26) c.puff(v.set(s * 1.05, .15, z + 3.9).clone(), V((Math.random() - .5) * 1.5, .5, 1.2), 1.8, .4, 2.6, c.dust(), .28);
    /* рабочий сходит по подножке и идёт к мастеру */
    const d = Math.max(0, t - 7.9) * 1.42, [x, y, face, go] = walk(d), h = .95 * (1 - ease(t, 7.9, 9)); P.vis = P.y = h; P.vel.set(go && t > 7.9 ? Math.sin(face) * 1.42 : 0, 0, go && t > 7.9 ? Math.cos(face) * 1.42 : 0); P.pos.set(x, 0, y); P.go = go && t > 7.9; P.ground = true; P.sp = P.go ? 1.42 : 0; const want = go ? face : Math.PI; P.face += Math.atan2(Math.sin(want - P.face), Math.cos(want - P.face)) * Math.min(1, dt * 6); if (t < 7.9) P.face = Math.PI / 2; P.yaw = P.face + Math.PI; P.pitch = 0;
    /* мастер: смотрит на рабочего, показывает рукой на промысел */
    const show = t > 18.9 && t < 22.6, sign_ = t > 24.4, tp = show ? V(FM.x + .95, 1.7, FM.z - 1.15) : null, fy = show ? 2.25 : 0;
    boss.position.copy(FM); boss.userData.f = (boss.userData.f ?? 0) + (fy - (boss.userData.f ?? 0)) * Math.min(1, dt * 3.5); boss.rotation.y = boss.userData.f; hp.set(P.pos.x, 1.62 + h, P.pos.z);
    boss.userData.update(dt, now + 3, { pos: FM, face: boss.userData.f, yaw: boss.userData.f, pitch: 0, ground: true, go: false, vy: 0, fp: false, exert: 0, cold: c.cold(), work: tp ? { type: 'touch', p: tp, k: .4, near: 1 } : null, near: true, look: show && t < 21.4 ? V(FM.x + 7, 1.6, FM.z - 9) : hp, carry: null, aim: false, floor: () => 0, wind: 1 });
    /* камера */
    const cam = c.cam; let fov = 46, a, b; const tall = innerHeight > innerWidth;
    if (t < 5.4) { a = V(6.2, 1.5, 32.5 - t * .3); b = V(lerp(.4, 0, t / 5), 2, clamp(z - 1, 30, 50)); fov = 50; }
    else if (t < 9.7) { const q = (t - 5.4) / 4.3; a = V(lerp(8.6, 7.6, q), 1.65, lerp(24.8, 24.4, q)); b = V(1.6, 1.45, lerp(30, 28, ease(q, .5, 1))); }
    else if (t < 16.4) { a = V(5.75 - (t - 9.7) * .03, 1.76, 25); b = V(4.25, 1.5, 21.3); fov = 34; }
    else if (t < 19.2) { a = V(3.55, 1.72, 19.7 + (t - 16.4) * .05); b = V(4.75, 1.5, 23.4); fov = 34; }
    else if (t < 22.8) { const q = ease(t, 19.8, 22.4); a = V(3.1, 1.75 + q * .5, 24.4 + q * .5); b = V(lerp(4.6, 7, q), lerp(1.5, 1.9, q), lerp(21.3, 8, q)); fov = lerp(38, 50, q); }
    else { const q = ease(t, 22.8, 27); a = V(lerp(8, 13, q), lerp(3, 14, q), lerp(28, 35, q)); b = V(lerp(4, 2, q), lerp(1.4, 0, q), lerp(22, -14, q)); fov = 52; }
    cam.position.copy(a); cam.position.x += Math.sin(now * 1.1) * .012; cam.position.y += Math.sin(now * 1.7) * .01; cam.lookAt(b); fov = tall ? Math.min(78, fov * 1.42) : fov; if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } I.focus.copy(t < 5.4 ? V(0, 0, clamp(z, 30, 48)) : V(3, 0, 25));
    /* титры и звуки */
    const i = LINES.findIndex(l => t >= l[0] && t < l[1]); if (i !== said) { said = i; cap.textContent = i < 0 ? '' : i === 0 && c.ny() ? 'С наступающим! Сегодня ты дежурный слесарь.' : LINES[i][2]; if (i >= 0) c.tone(420, .05, 'square', .018, 380); }
    if (t - dt < 7.2 && t >= 7.2) c.thud(5200, .5, .3); if (t - dt < 6.2 && t >= 6.2) c.thud(2600, .5, .12); if (sign_ && t - dt < 24.4) c.paper();
    el.style.setProperty('--f', String(Math.max(1 - t / .6, ease(t, LEN - .5, LEN), 0)));
  };
  return I;
}
