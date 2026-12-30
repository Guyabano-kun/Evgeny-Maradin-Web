// Заставка первого запуска, 28 секунд: вахтовка въезжает на промысел, мастер встречает рабочего и проводит инструктаж
import * as THREE from 'three';
import { V } from './world.js';
import { busReady, makeBus } from './bus.js';
import { secondMan } from './crew.js';
import { BOSS, REPLY } from './radio.js';
const { clamp, lerp, smoothstep } = THREE.MathUtils, ease = (t, a, b) => smoothstep(t, a, b), T0 = 8.3;
/* реплики идут одна за другой, время каждой берётся из записи: [файл, текст, кто] */
const script = (ny, warm) => [[ny ? 'm0n' : 'm0', BOSS[ny ? 'm0n' : 'm0'], 0], ['m1', BOSS.m1, 0], ['m2', BOSS.m2, 0], ['m3', BOSS.m3, 0], ['me0-half', REPLY[0].half, 1], ...warm ? [['m4', BOSS.m4, 0], ['me0-slv', REPLY[0].slv, 1]] : []]; // летом слесарь выходит с закатанными рукавами
const BZ = 28.6, STOP = 5.6, DZ = BZ - .1, FL = 1.02, OUT = 6.5; // стоянка, когда встал, дверь, высота пола, когда рабочий пошёл
const WP = [[.45, DZ], [2.5, DZ], [3.1, DZ - .9], [4.5, 23.2]], FM = V(4.45, 0, 21.4);
const stepY = x => x < 1.34 ? FL : x < 1.57 ? .78 : x < 1.81 ? .52 : x < 2.05 ? .27 : 0; // подножка

export function makeIntro(c) { // c: scene, cam, P, sock, puff, thud, tone, paper, gate, animate, warm
  let t = 0, on = false, L = [], LEN = 30, bus, boss, prev = 0, said = -1, signed = false, seen0 = 0, quiet = false; const I = { get on() { return on; }, get moving() { return t < STOP + 1; }, engine: 0, focus: V(0, 0, 30) }, el = document.getElementById('intro'), cap = document.getElementById('introt'), v = V(), hp = V();
  const load = async () => { boss = secondMan('red'); bus ??= await makeBus(c.cold()); c.scene.add(bus, boss); c.thin(boss); c.thin(bus); }; // мастер: та же модель, красная каска
  I.start = async done => { I.done = done; try { await load(); } catch (e) { console.warn('bus.bin', e); return done(); } t = 0; said = -1; signed = false; seen0 = 0; prev = 74; bus.position.set(0, 0, 74); boss.position.copy(FM); boss.userData.reset(); boss.userData.dress(); cap.textContent = ''; el.style.setProperty('--f', '1'); el.hidden = false;
    const warm = !c.cold(); c.sleeves(warm ? 1 : 0); const S = script(c.ny(), warm), D = Promise.all(S.map(l => c.clip(l[0]))), B = (await Promise.all([Promise.race([D, new Promise(r => setTimeout(r, 6000, []))]), c.warm(), c.ready()]))[0]; let q = T0; L = S.map(([k, x, who], n) => { const d = B?.[n]?.duration ?? x.length * .062 + .6, a = q; q += d + (n === 3 ? .15 : LANG === 'en' ? .25 : .4); return { k, x, who, a, b: a + d }; }); LEN = q + 1.3;
    /* каждый план один раз рисуется под чёрной шторкой: иначе телефон готовит материалы уже на ходу, и картинка отстаёт от звука */
    quiet = true; for (const q of [.4, 3, 6.1, 7.6, L[1].a - .5, L[1].a + .5, L[2].a + 1, L[3].a + .5, ...L[6] ? [L[5].a + .5, L[6].b] : [], LEN - .4]) { t = q; seen0 = performance.now() / 1000; I.step(0, seen0); c.draw(I.focus); el.style.setProperty('--f', '1'); await new Promise(r => setTimeout(r, 0)); } quiet = false;
    t = 0; said = -1; signed = false; prev = 74; bus.position.set(0, 0, 74); boss.userData.f = 0; c.gate.rotation.z = 0; c.P.pos.set(.45, 0, DZ); c.P.vis = FL; c.P.face = Math.PI / 2; cap.textContent = ''; c.sleeves(warm ? 1 : 0); on = true; c.sfx('arrive', 1); seen0 = performance.now() / 1000; /* отсчёт идёт с первого звука, а не с первого кадра */ };
  I.stop = () => { if (!on) return; on = false; c.hush(); el.hidden = true; c.scene.remove(bus, boss); c.gate.rotation.z = 0; I.engine = 0; c.sleeves(0); c.paper(); I.done(); };
  document.getElementById('introx').addEventListener('click', I.stop); addEventListener('keydown', e => { if (on && !e.repeat && /^(Escape|Space|Enter|KeyE)$/.test(e.code)) { e.preventDefault(); I.stop(); } });

  I.floor = (x, z) => Math.abs(z - DZ) < .55 && x < 2.05 ? stepY(x) : 0;
  // место на ломаной через d метров
  const walk = d => { for (let i = 1; i < WP.length; i++) { const [a, b] = WP[i - 1], [x, z] = WP[i], L = Math.hypot(x - a, z - b); if (d <= L || i === WP.length - 1) { const k = clamp(d / L, 0, 1); return [a + (x - a) * k, b + (z - b) * k, Math.atan2(x - a, z - b), d < L]; } d -= L; } };
  I.step = (dt, now) => {
    dt = clamp(now - (seen0 || now - dt), 0, 1); seen0 = now; /* настоящие часы, а не кадры: иначе на медленной машине картинка отстаёт от звука */ t += dt; if (t >= LEN && !quiet) return I.stop(); const P = c.P, U = bus.userData;
    /* автобус: въезд, торможение, дверь */
    const k = clamp(t / STOP, 0, 1), z = lerp(74, BZ, 1 - Math.pow(1 - k, 1.7)), sp = (prev - z) / Math.max(dt, 1e-3), hit = Math.max(0, t - STOP); prev = z; bus.position.set(0, k < 1 ? Math.sin(now * 17) * .006 : 0, z); bus.rotation.x = k < 1 ? .012 * ease(k, .55, .95) : .012 * Math.exp(-hit * 4) * Math.cos(hit * 9); for (const w of U.wh) w.rotation.x -= sp * dt / U.R; // нос чуть клюёт и отыгрывает назад
    c.gate.rotation.z = (ease(t, .1, 1.3) - ease(t, 5.2, 7)) * 1.5; { const q = ease(t, 5.75, 6.4); U.door(q); } I.engine = t < 7.6 ? 0 : .30 * ease(t, 7.6, 8.6) * (1 - ease(t, LEN - 4, LEN));
    if (sp > 1) for (const s of [-1, 1]) if (Math.random() < dt * 26) c.puff(v.set(s * 1.05, .15, z + 3.9).clone(), V((Math.random() - .5) * 1.5, .5, 1.2), 1.8, .4, 2.6, c.dust(), .28);
    /* рабочий появляется в проёме только после открытия двери, спускается по подножке и подходит к мастеру */
    const seen = t > 5.8, w = Math.max(0, t - OUT), d = w < 2 ? w * w * .25 + w * .55 : 2.1 + (w - 2) * 1.55, [x, y, face, go] = walk(d), on_ = go && w > 0, h = I.floor(x, y), vv = on_ ? 1.4 : 0; c.show(seen); P.y = h; P.vis = seen ? lerp(P.vis, h, 1 - Math.exp(-dt * 11)) : FL; P.vel.set(Math.sin(face) * vv, 0, Math.cos(face) * vv); P.pos.set(x, 0, y); P.go = on_; P.ground = true; P.sp = vv; const want = go ? face : Math.PI; P.face += Math.atan2(Math.sin(want - P.face), Math.cos(want - P.face)) * Math.min(1, dt * 7); if (w <= 0) P.face = Math.PI / 2; P.yaw = P.face + Math.PI; P.pitch = 0;
    /* мастер: смотрит на рабочего, показывает рукой на промысел */
    const show = t > L[2].a + .3 && t < L[2].b, sign_ = t > L[3].a + (L[3].b - L[3].a) * .55, tp = show ? V(FM.x + .95, 1.7, FM.z - 1.15) : null, fy = show ? 2.25 : 0;
    boss.position.copy(FM); boss.userData.f = (boss.userData.f ?? 0) + (fy - (boss.userData.f ?? 0)) * Math.min(1, dt * 3.5); boss.rotation.y = boss.userData.f; hp.set(P.pos.x, 1.62 + P.vis, P.pos.z);
    boss.userData.update(dt, now + 3, { pos: FM, face: boss.userData.f, yaw: boss.userData.f, pitch: 0, ground: true, go: false, vy: 0, fp: false, exert: 0, cold: c.cold(), work: tp ? { type: 'touch', p: tp, k: .4, near: 1 } : null, near: true, look: show && t < L[2].b - .8 ? V(FM.x + 7, 1.6, FM.z - 9) : hp, carry: null, aim: false, floor: () => 0, wind: 1 });
    /* камера */
    const cam = c.cam; let fov = 46, a, b; const tall = innerHeight > innerWidth;
    const CUT = [3.7, 7.9, L[1].a - .1, L[1].b - 1.6, L[2].b, L[4].b + .1, ...L[6] ? [L[5].b + .1, L[6].b + .9] : []], fin = CUT.at(-1); if (L[6]) c.sleeves(1 - ease(t, L[6].a + .2, L[6].b + .3)); const n = CUT.findIndex(q => t < q);
    const u = n < 0 ? 0 : (t - (n ? CUT[n - 1] : 0)) / (CUT[n] - (n ? CUT[n - 1] : 0));
    if (n === 0) { const q = ease(t, 0, 3.7); a = V(8.2, 1.5, lerp(28.6, 26.6, q)); b = V(lerp(.4, 1.2, q), lerp(3.1, 2.3, q), clamp(z - 1, 33.5, 46)); fov = 44; } // ворота
    else if (n === 1) { a = V(lerp(7.6, 6.9, u), 1.6, lerp(25.6, 26.0, u)); b = V(1.1, lerp(1.75, 1.45, u), lerp(28.6, 28.2, u)); fov = 47; } // автобус встаёт, дверь, выход
    else if (n === 2) { a = V(lerp(6.2, 5.7, u), 1.66, lerp(24.6, 24.0, u)); b = V(4.3, 1.55, 21.6); fov = 36; } // мастер встречает
    else if (n === 3) { a = V(3.45, 1.72, 19.75 + u * .25); b = V(4.7, 1.52, 23.3); fov = 34; } // рабочий слушает, через плечо мастера
    else if (n === 4) { const q = ease(u, .15, .8); a = V(3.0, 1.72 + q * .2, 24.5 + q * .2); b = V(lerp(4.6, 6.4, q), lerp(1.5, 1.8, q), lerp(21.3, 12.5, q)); fov = lerp(38, 44, q); } // показывает на промысел
    else if (n === 5) { a = V(6.0 - u * .3, 1.7, 22.9 + u * .15); b = V(4.45, 1.5, 22.2); fov = 38; } // распишись
    else if (n === 6) { a = V(3.55 - u * .08, 1.70, 20.15 + u * .15); b = V(4.72, 1.42, 23.2); fov = 36; } // «и да, рукава»: через плечо мастера, видно голые предплечья
    else if (n === 7) { a = V(5.95 - u * .12, 1.50, 21.75); b = V(4.50, 1.36, 23.2); fov = 38; } // рукава опускаются
    else { const q = ease(t, fin, LEN); a = V(lerp(8, 13, q), lerp(3, 14, q), lerp(28, 35, q)); b = V(lerp(4, 2, q), lerp(1.4, 0, q), lerp(22, -14, q)); fov = 50; }
    cam.position.copy(a); cam.position.x += Math.sin(now * 1.1) * .012; cam.position.y += Math.sin(now * 1.7) * .01; cam.lookAt(b); fov = tall ? Math.min(78, fov * 1.42) : fov; if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } I.focus.copy(t < 3.7 ? V(0, 0, clamp(z, 30, 48)) : V(3, 0, 25));
    /* титры и звуки */
    const i = L.findIndex(l => t >= l.a && t < l.b + .3); if (i !== said && !quiet) { said = i; cap.textContent = i < 0 ? '' : (L[i].who ? '17-й: ' : 'Мастер: ') + L[i].x; if (i >= 0) c.speak(L[i].k); }
    if (sign_ && !signed && !quiet) { signed = true; c.paper(); }
    el.style.setProperty('--f', String(Math.max(1 - t / .6, ease(t, LEN - .6, LEN), 0)));
  };
  return I;
}
