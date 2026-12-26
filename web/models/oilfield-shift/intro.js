// Заставка первого запуска, 28 секунд: вахтовка въезжает на промысел, мастер встречает рабочего и проводит инструктаж
import * as THREE from 'three';
import { M, V, bar, box, cyl, paint, sign } from './world.js';
import { secondMan } from './crew.js';
import { BOSS, REPLY } from './radio.js';
const { clamp, lerp, smoothstep } = THREE.MathUtils, ease = (t, a, b) => smoothstep(t, a, b), T0 = 8.3;
/* реплики идут одна за другой, время каждой берётся из записи: [файл, текст, кто] */
const script = ny => [[ny ? 'm0n' : 'm0', BOSS[ny ? 'm0n' : 'm0'], 0], ['m1', BOSS.m1, 0], ['m2', BOSS.m2, 0], ['m3', BOSS.m3, 0], ['me0-half', REPLY[0].half, 1]];
const BZ = 28.6, STOP = 5.6, DZ = BZ - .1, FL = 1.02, OUT = 6.5; // стоянка, когда встал, дверь, высота пола, когда рабочий пошёл
const WP = [[.45, DZ], [2.25, DZ], [2.9, DZ - .9], [4.5, 23.2]], FM = V(4.45, 0, 21.4);
const stepY = x => x < 1.28 ? FL : x < 1.52 ? .76 : x < 1.76 ? .5 : x < 2 ? .25 : 0; // подножка

function makeBus() { // вахтовка: кабина над передней осью и пассажирский модуль на раме; едет к −z, дверь справа по ходу
  const g = new THREE.Group(), D = { ...M.dy }, glass = new THREE.MeshStandardMaterial({ color: 0x10181d, roughness: .08, metalness: .4 }), lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 5 }), red = new THREE.MeshStandardMaterial({ color: 0x7a0d08, emissive: 0xff2010, emissiveIntensity: 1.2 }); for (const [k, col] of [['yellow2', 0xd98a14], ['white', 0xd9d8d2], ['blue', 0x27548a]]) D[k] = paint(col, { rough: .4, rust: 0, dirt: .6, dyn: true }); const tyre = paint(0x1b1c1e, { rough: .9, rust: 0, dirt: .3, dyn: true });
  box(g, D.dark, .9, .26, 8.5, 0, .82, .05); // рама
  // кабина: единый объём, лобовое стекло, решётка, бампер, козырёк
  box(g, D.yellow2, 2.44, 2.2, 1.95, 0, 2.06, -3.3, .16); box(g, glass, 2.16, .86, .05, 0, 2.52, -4.27, .03); for (const s of [-1, 1]) { box(g, glass, .05, .72, .98, s * 1.21, 2.52, -3.42, .03); box(g, D.dark, .03, 1.7, .025, s * 1.222, 2.05, -2.82); box(g, D.dark, .04, .05, .18, s * 1.235, 1.95, -2.98); box(g, D.dark, .1, .46, .22, s * 1.42, 2.5, -4.18, .03); bar(g, D.dark, V(s * 1.2, 2.72, -4.1), V(s * 1.4, 2.7, -4.18), .014, 6); box(g, lamp, .32, .19, .06, s * .88, 1.32, -4.3, .03); box(g, red, .16, .24, .05, s * 1.0, 1.22, 4.42, .01); }
  box(g, D.dark, 1.42, .5, .05, 0, 1.52, -4.28, .02); for (let i = 0; i < 4; i++) box(g, D.steel, 1.34, .025, .03, 0, 1.36 + i * .11, -4.31); box(g, D.dark, 2.46, .34, .34, 0, .98, -4.28, .06); box(g, D.yellow2, 2.2, .08, .36, 0, 3.12, -4.28, .03);
  // пассажирский модуль с настоящим дверным проёмом справа
  const y0 = 2.16, dark = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: .9 }); box(g, D.white, 2.5, 2.28, 4.02, 0, y0, 2.39, .06); box(g, D.white, 2.5, 2.28, 1.42, 0, y0, -1.25, .06); box(g, D.white, .5, 2.28, .9, -1, y0, -.1); box(g, D.white, 2.5, .22, .9, 0, 3.19, -.1); box(g, dark, 1.98, .06, .92, .24, FL - .03, -.1); box(g, dark, .04, 2.1, .9, -.72, y0, -.1); box(g, D.white, 2.36, .14, 6.1, 0, 3.36, 1.25, .05); box(g, dark, 1.2, .16, .9, -.2, 3.46, 2.2, .04);
  for (const s of [-1, 1]) { box(g, D.blue, .03, .34, 4.0, s * 1.252, 1.5, 2.39); box(g, D.blue, .03, .34, 1.4, s * 1.252, 1.5, -1.25); for (const z of [-1.25, 1.15, 2.35, 3.55]) box(g, glass, .04, .74, .96, s * 1.245, 2.52, z, .05); box(g, D.blue, .06, .42, .74, s * 1.2, .82, -1.75, .02); } box(g, glass, .04, .74, .8, -1.26, 2.52, -.1, .05); box(g, D.dark, .5, .46, 1.0, -.95, .74, -.1, .06);
  // крылья над колёсами: дуга закрывает верх шины, колесо утоплено под кузов
  for (const [z, w] of [[-3.2, .32], [1.95, .34], [3.25, .34]]) for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.66, .66, w, 20, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .85, side: THREE.DoubleSide })); f.rotation.set(0, 0, Math.PI / 2); f.rotation.order = 'ZXY'; f.position.set(s * 1.03, .6, z); f.castShadow = true; g.add(f); }
  sign(g, 'ВАХТА', -1.275, 2.0, 2.39, 1.5, .3, '#27548a', '#f3f1ea', -Math.PI / 2); sign(g, 'ВАХТА', 1.275, 2.0, 2.39, 1.5, .3, '#27548a', '#f3f1ea', Math.PI / 2);
  const door = new THREE.Group(); door.position.set(1.285, 0, 0); g.add(door); box(door, D.blue, .05, 2.02, .9, 0, 2.05, -.1, .02); box(door, glass, .06, .8, .62, 0, 2.5, -.1, .03); box(door, D.steel, .05, .3, .03, .03, 1.95, -.44);
  for (let i = 0; i < 3; i++) box(g, D.steel, .26, .04, .78, 1.4 + i * .24, .76 - i * .255, -.1); for (const e of [-.46, .26]) { bar(g, D.steel, V(1.28, .8, e), V(1.98, .22, e), .025, 6); bar(g, D.yellow2, V(1.3, 1.95, e), V(1.95, 1.2, e), .016, 6); bar(g, D.yellow2, V(1.95, 1.2, e), V(1.95, .25, e), .016, 6); }
  const wh = []; for (const z of [-3.2, 1.95, 3.25]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 1.03, .56, z); g.add(w); cyl(w, tyre, .56, .36, 0, 0, 0, 'x'); cyl(w, D.steel, .27, .38, 0, 0, 0, 'x'); for (let i = 0; i < 6; i++) cyl(w, D.dark, .035, .4, 0, Math.cos(i * 1.047) * .18, Math.sin(i * 1.047) * .18, 'x', undefined, 6); wh.push(w); }
  bar(g, D.dark, V(-1.1, 1, -2.2), V(-1.1, 3.5, -2.2), .07, 10); g.userData = { door, wh }; return g;
}

export function makeIntro(c) { // c: scene, cam, P, sock, puff, thud, tone, paper, gate, animate, warm
  let t = 0, on = false, L = [], LEN = 30, bus, boss, prev = 0, said = -1, signed = false, seen0 = 0; const I = { get on() { return on; }, engine: 0, focus: V(0, 0, 30) }, el = document.getElementById('intro'), cap = document.getElementById('introt'), v = V(), hp = V();
  const load = () => { // мастер: та же модель, красная каска
    if (!bus) { bus = makeBus(); boss = secondMan();
      } c.scene.add(bus, boss);
  };
  I.start = async done => { I.done = done; load(); t = 0; said = -1; signed = false; seen0 = 0; prev = 74; bus.position.set(0, 0, 74); boss.position.copy(FM); boss.userData.reset(); boss.userData.dress(); cap.textContent = ''; el.style.setProperty('--f', '1'); el.hidden = false;
    const S = script(c.ny()), D = Promise.all(S.map(l => c.clip(l[0]))), B = (await Promise.all([Promise.race([D, new Promise(r => setTimeout(r, 6000, []))]), c.warm(), c.ready()]))[0]; let q = T0; L = S.map(([k, x, who], n) => { const d = B?.[n]?.duration ?? x.length * .062 + .6, a = q; q += d + (n === 3 ? .15 : .4); return { k, x, who, a, b: a + d }; }); LEN = q + 1.3; on = true; c.sfx('arrive', 1); };
  I.stop = () => { if (!on) return; on = false; c.hush(); el.hidden = true; c.scene.remove(bus, boss); c.gate.rotation.z = 0; I.engine = 0; c.paper(); I.done(); };
  document.getElementById('introx').addEventListener('click', I.stop); addEventListener('keydown', e => { if (on && !e.repeat && /^(Escape|Space|Enter|KeyE)$/.test(e.code)) { e.preventDefault(); I.stop(); } });

  I.floor = (x, z) => Math.abs(z - DZ) < .55 && x < 2 ? stepY(x) : 0;
  // место на ломаной через d метров
  const walk = d => { for (let i = 1; i < WP.length; i++) { const [a, b] = WP[i - 1], [x, z] = WP[i], L = Math.hypot(x - a, z - b); if (d <= L || i === WP.length - 1) { const k = clamp(d / L, 0, 1); return [a + (x - a) * k, b + (z - b) * k, Math.atan2(x - a, z - b), d < L]; } d -= L; } };
  I.step = (dt, now) => {
    dt = clamp(now - (seen0 || now - dt), 0, 1); seen0 = now; /* настоящие часы, а не кадры: иначе на медленной машине картинка отстаёт от звука */ t += dt; if (t >= LEN) return I.stop(); const P = c.P, U = bus.userData;
    /* автобус: въезд, торможение, дверь */
    const k = clamp(t / STOP, 0, 1), z = lerp(74, BZ, 1 - Math.pow(1 - k, 1.7)), sp = (prev - z) / Math.max(dt, 1e-3), hit = Math.max(0, t - STOP); prev = z; bus.position.set(0, k < 1 ? Math.sin(now * 17) * .006 : 0, z); bus.rotation.x = k < 1 ? .012 * ease(k, .55, .95) : .012 * Math.exp(-hit * 4) * Math.cos(hit * 9); for (const w of U.wh) w.rotation.x -= sp * dt / .56; // нос чуть клюёт и отыгрывает назад
    c.gate.rotation.z = (ease(t, .1, 1.3) - ease(t, 5.2, 7)) * 1.5; { const q = ease(t, 5.75, 6.4); U.door.position.set(1.285 + .06 * Math.min(1, q * 5), 0, .92 * q); } I.engine = t < 7.6 ? 0 : .30 * ease(t, 7.6, 8.6) * (1 - ease(t, LEN - 4, LEN));
    if (sp > 1) for (const s of [-1, 1]) if (Math.random() < dt * 26) c.puff(v.set(s * 1.05, .15, z + 3.9).clone(), V((Math.random() - .5) * 1.5, .5, 1.2), 1.8, .4, 2.6, c.dust(), .28);
    /* рабочий появляется в проёме только после открытия двери, спускается по подножке и подходит к мастеру */
    const seen = t > 5.8, w = Math.max(0, t - OUT), d = w < 2 ? w * w * .25 + w * .55 : 2.1 + (w - 2) * 1.55, [x, y, face, go] = walk(d), on_ = go && w > 0, h = I.floor(x, y), vv = on_ ? 1.4 : 0; c.show(seen); P.y = h; P.vis = seen ? lerp(P.vis, h, 1 - Math.exp(-dt * 11)) : FL; P.vel.set(Math.sin(face) * vv, 0, Math.cos(face) * vv); P.pos.set(x, 0, y); P.go = on_; P.ground = true; P.sp = vv; const want = go ? face : Math.PI; P.face += Math.atan2(Math.sin(want - P.face), Math.cos(want - P.face)) * Math.min(1, dt * 7); if (w <= 0) P.face = Math.PI / 2; P.yaw = P.face + Math.PI; P.pitch = 0;
    /* мастер: смотрит на рабочего, показывает рукой на промысел */
    const show = t > L[2].a + .3 && t < L[2].b, sign_ = t > L[3].a + (L[3].b - L[3].a) * .55, tp = show ? V(FM.x + .95, 1.7, FM.z - 1.15) : null, fy = show ? 2.25 : 0;
    boss.position.copy(FM); boss.userData.f = (boss.userData.f ?? 0) + (fy - (boss.userData.f ?? 0)) * Math.min(1, dt * 3.5); boss.rotation.y = boss.userData.f; hp.set(P.pos.x, 1.62 + P.vis, P.pos.z);
    boss.userData.update(dt, now + 3, { pos: FM, face: boss.userData.f, yaw: boss.userData.f, pitch: 0, ground: true, go: false, vy: 0, fp: false, exert: 0, cold: c.cold(), work: tp ? { type: 'touch', p: tp, k: .4, near: 1 } : null, near: true, look: show && t < L[2].b - .8 ? V(FM.x + 7, 1.6, FM.z - 9) : hp, carry: null, aim: false, floor: () => 0, wind: 1 });
    /* камера */
    const cam = c.cam; let fov = 46, a, b; const tall = innerHeight > innerWidth;
    const CUT = [3.7, 7.9, L[1].a - .1, L[1].b - 1.6, L[2].b, L[4].b + .1], n = CUT.findIndex(q => t < q);
    const u = n < 0 ? 0 : (t - (n ? CUT[n - 1] : 0)) / (CUT[n] - (n ? CUT[n - 1] : 0));
    if (n === 0) { const q = ease(t, 0, 3.7); a = V(8.2, 1.5, lerp(28.6, 26.6, q)); b = V(lerp(.4, 1.2, q), lerp(3.1, 2.3, q), clamp(z - 1, 33.5, 46)); fov = 44; } // ворота
    else if (n === 1) { a = V(lerp(7.6, 6.9, u), 1.6, lerp(25.6, 26.0, u)); b = V(1.1, lerp(1.75, 1.45, u), lerp(28.6, 28.2, u)); fov = 47; } // автобус встаёт, дверь, выход
    else if (n === 2) { a = V(lerp(6.2, 5.7, u), 1.66, lerp(24.6, 24.0, u)); b = V(4.3, 1.55, 21.6); fov = 36; } // мастер встречает
    else if (n === 3) { a = V(3.45, 1.72, 19.75 + u * .25); b = V(4.7, 1.52, 23.3); fov = 34; } // рабочий слушает, через плечо мастера
    else if (n === 4) { const q = ease(u, .15, .8); a = V(3.0, 1.72 + q * .2, 24.5 + q * .2); b = V(lerp(4.6, 6.4, q), lerp(1.5, 1.8, q), lerp(21.3, 12.5, q)); fov = lerp(38, 44, q); } // показывает на промысел
    else if (n === 5) { a = V(6.0 - u * .3, 1.7, 22.9 + u * .15); b = V(4.45, 1.5, 22.2); fov = 38; } // распишись
    else { const q = ease(t, CUT[5], LEN); a = V(lerp(8, 13, q), lerp(3, 14, q), lerp(28, 35, q)); b = V(lerp(4, 2, q), lerp(1.4, 0, q), lerp(22, -14, q)); fov = 50; }
    cam.position.copy(a); cam.position.x += Math.sin(now * 1.1) * .012; cam.position.y += Math.sin(now * 1.7) * .01; cam.lookAt(b); fov = tall ? Math.min(78, fov * 1.42) : fov; if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } I.focus.copy(t < 3.7 ? V(0, 0, clamp(z, 30, 48)) : V(3, 0, 25));
    /* титры и звуки */
    const i = L.findIndex(l => t >= l.a && t < l.b + .3); if (i !== said) { said = i; cap.textContent = i < 0 ? '' : (L[i].who ? '17-й: ' : 'Мастер: ') + L[i].x; if (i >= 0) c.speak(L[i].k); }
    if (sign_ && !signed) { signed = true; c.paper(); }
    el.style.setProperty('--f', String(Math.max(1 - t / .6, ease(t, LEN - .6, LEN), 0)));
  };
  return I;
}
