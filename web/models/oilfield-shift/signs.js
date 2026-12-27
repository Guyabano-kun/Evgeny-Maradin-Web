// Знаки безопасности на площадках. Символы нарисованы кодом по образцу ISO 7010 и ГОСТ 12.4.026.
// Все знаки промысла лежат в одном атласе и рисуются одним вызовом; стойки уходят в общую запечённую статику.
import * as THREE from 'three';
import { LITE } from './lite.js';

const TAU = Math.PI * 2, CELL = 128, SIZE = 1024;
/* ---------- рисование в клетке 100 x 100 ---------- */
const poly = (g, p, c) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = c; g.fill(); };
const disc = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); };
const line = (g, p, w, c) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.lineWidth = w; g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
const text = (g, t, x, y, s, c, f = '800') => { g.fillStyle = c; g.font = f + ' ' + s + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
const Y = '#f5c400', K = '#111', B = '#0b5aa8', R = '#c8161d', G = '#0b8f4d', W = '#fff';
function warn(g, d) { g.lineJoin = 'round'; g.beginPath(); g.moveTo(50, 11); g.lineTo(93, 86); g.lineTo(7, 86); g.closePath(); g.lineWidth = 12; g.strokeStyle = K; g.stroke(); g.fillStyle = Y; g.fill(); g.lineWidth = 4; g.strokeStyle = K; g.stroke(); d(g, K); }
function ban(g, d) { disc(g, 50, 50, 44, R); disc(g, 50, 50, 35.5, W); d(g, K); g.save(); g.translate(50, 50); g.rotate(Math.PI / 4); g.fillStyle = R; g.fillRect(-38, -4.4, 76, 8.8); g.restore(); }
function must(g, d) { disc(g, 50, 50, 45, B); d(g, W); }
function plate(g, c, d) { g.fillStyle = c; g.fillRect(6, 6, 88, 88); d(g, W); }
const flame = (g, c, x = 50, y = 58, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(-2, -28); g.bezierCurveTo(10, -16, 20, -4, 16, 9); g.bezierCurveTo(13, 19, 5, 22, -1, 22); g.bezierCurveTo(-12, 22, -18, 12, -16, 2); g.bezierCurveTo(-15, -4, -11, -7, -10, -13); g.bezierCurveTo(-7, -9, -5, -7, -4, -4); g.bezierCurveTo(1, -12, 1, -20, -2, -28); g.fillStyle = c; g.fill(); g.restore(); };
const man = (g, c, x = 50, y = 30, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); disc(g, 0, 0, 7, c); g.fillStyle = c; g.fillRect(-8.5, 9, 17, 24); g.fillRect(-14, 10, 4.5, 21); g.fillRect(9.5, 10, 4.5, 21); g.fillRect(-8.5, 31, 7.6, 25); g.fillRect(.9, 31, 7.6, 25); g.restore(); };
const face = (g, c) => { disc(g, 50, 50, 21, c); g.fillStyle = c; g.fillRect(38, 64, 24, 14); };
const gear = (g, x, y, r, c) => { for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y); g.rotate(i * TAU / 8); g.fillStyle = c; g.fillRect(-r * .2, -r * 1.3, r * .4, r * .6); g.restore(); } disc(g, x, y, r, c); };
const ICON = {
  fire: g => warn(g, (g, c) => { flame(g, c, 50, 56, .92); g.fillStyle = c; g.fillRect(33, 77, 34, 4); }),
  ex: g => warn(g, (g, c) => text(g, 'EX', 50, 66, 30, c, 'italic 800')),
  volt: g => warn(g, (g, c) => { poly(g, [[56, 30], [40, 58], [50, 58], [43, 74], [38, 72], [43, 83], [53, 77], [48, 75], [61, 52], [50, 52], [61, 32]], c); }),
  press: g => warn(g, (g, c) => { g.save(); g.translate(50, 62); g.rotate(.5); g.beginPath(); g.moveTo(-8, 19); g.lineTo(-8, -10); g.quadraticCurveTo(-8, -18, 0, -18); g.quadraticCurveTo(8, -18, 8, -10); g.lineTo(8, 19); g.closePath(); g.fillStyle = c; g.fill(); g.fillRect(-3, -25, 6, 7); g.fillRect(-7, -27, 14, 4); g.restore(); }),
  toxic: g => warn(g, (g, c) => { line(g, [[33, 80], [67, 66]], 5, c); line(g, [[33, 66], [67, 80]], 5, c); disc(g, 50, 51, 12.5, c); g.fillStyle = c; g.fillRect(43, 60, 14, 8); disc(g, 45, 51, 3.4, Y); disc(g, 55, 51, 3.4, Y); }),
  hot: g => warn(g, (g, c) => { g.fillStyle = c; g.fillRect(27, 74, 46, 6); for (const x of [36, 50, 64]) { g.beginPath(); g.moveTo(x, 70); g.bezierCurveTo(x - 9, 62, x + 9, 56, x, 47); if (x === 50) { g.bezierCurveTo(x - 6, 43, x + 3, 39, x, 34); } g.lineWidth = 4.4; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); } }),
  auto: g => warn(g, (g, c) => { gear(g, 50, 63, 9, c); disc(g, 50, 63, 4, Y); g.beginPath(); g.arc(50, 63, 18, -2.5, .9); g.lineWidth = 4; g.strokeStyle = c; g.stroke(); poly(g, [[67, 73], [56, 79], [68, 84]], c); }),
  crush: g => warn(g, (g, c) => { g.fillStyle = c; g.fillRect(39, 36, 24, 11); poly(g, [[43, 49], [59, 49], [51, 57]], c); g.beginPath(); g.roundRect(24, 61, 24, 13, 4); g.fill(); for (const [y, l] of [[60, 24], [64, 28], [68, 26], [72, 20]]) { g.beginPath(); g.roundRect(42, y, l, 3.2, 1.6); g.fill(); } g.fillRect(28, 78, 44, 3.4); }),
  excl: g => warn(g, (g, c) => { poly(g, [[44.5, 34], [55.5, 34], [53, 64], [47, 64]], c); disc(g, 50, 73, 5, c); }),
  cold: g => warn(g, (g, c) => { for (let i = 0; i < 3; i++) { g.save(); g.translate(50, 62); g.rotate(i * Math.PI / 3); line(g, [[0, -18], [0, 18]], 3.2, c); for (const s of [-1, 1]) line(g, [[-5, s * 16], [0, s * 11], [5, s * 16]], 2.6, c); g.restore(); } }),
  load: g => warn(g, (g, c) => { poly(g, [[34, 66], [66, 66], [70, 80], [30, 80]], c); line(g, [[36, 66], [50, 50], [64, 66]], 3, c); line(g, [[50, 50], [50, 38]], 3, c); g.beginPath(); g.arc(50, 45, 5, -1.4, 2.4); g.lineWidth = 3; g.strokeStyle = c; g.stroke(); }),
  noflame: g => ban(g, (g, c) => { flame(g, c, 60, 38, .62); g.save(); g.translate(53, 53); g.rotate(-.5); g.fillStyle = c; g.fillRect(-2.6, 0, 5.2, 27); g.restore(); }),
  nosmoke: g => ban(g, (g, c) => { g.fillStyle = c; g.fillRect(24, 52, 40, 8); g.fillRect(67, 52, 4, 8); g.beginPath(); g.moveTo(68, 48); g.bezierCurveTo(74, 41, 60, 39, 66, 30); g.lineWidth = 3.4; g.strokeStyle = c; g.stroke(); }),
  noentry: g => ban(g, (g, c) => man(g, c, 50, 29, .84)),
  nophone: g => ban(g, (g, c) => { g.fillStyle = c; g.fillRect(39, 28, 22, 43); g.fillStyle = W; g.fillRect(42.5, 33, 15, 25); disc(g, 50, 65, 2.6, W); g.fillStyle = c; g.fillRect(55, 20, 4, 10); }),
  helmet: g => must(g, (g, c) => { face(g, c); g.fillStyle = B; g.fillRect(24, 40, 52, 4); g.beginPath(); g.arc(50, 42, 24, Math.PI, 0); g.fillStyle = c; g.fill(); g.fillRect(23, 38, 58, 6); g.fillStyle = B; g.fillRect(23, 44.5, 58, 2.6); g.fillRect(47, 19, 6, 12); }),
  glasses: g => must(g, (g, c) => { face(g, c); g.fillStyle = B; g.fillRect(28, 42, 44, 15); for (const x of [40, 60]) disc(g, x, 49.5, 7.8, c); g.fillStyle = c; g.fillRect(27, 48, 8, 3); g.fillRect(65, 48, 8, 3); }),
  ears: g => must(g, (g, c) => { face(g, c); g.beginPath(); g.arc(50, 48, 26, Math.PI, 0); g.lineWidth = 4; g.strokeStyle = c; g.stroke(); for (const x of [21, 68]) { g.fillStyle = B; g.fillRect(x - 2, 40, 15, 24); g.fillStyle = c; g.beginPath(); g.roundRect(x, 42, 11, 20, 4); g.fill(); } }),
  gloves: g => must(g, (g, c) => { for (const s of [-1, 1]) { g.save(); g.translate(50 + s * 15, 52); g.scale(s, 1); g.fillStyle = c; g.beginPath(); g.roundRect(-9, -4, 19, 24, 4); g.fill(); g.fillRect(-7, 21, 15, 6); for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(-9 + i * 4.9, -22 + Math.abs(i - 1.4) * 3, 4.1, 22, 2); g.fill(); } g.rotate(.55); g.beginPath(); g.roundRect(9, -13, 5, 17, 2.4); g.fill(); g.restore(); } }),
  boots: g => must(g, (g, c) => { for (const [x, y] of [[-4, -5], [9, 7]]) { g.fillStyle = B; g.fillRect(33 + x - 2, 28 + y - 2, 18, 30); g.fillStyle = c; g.beginPath(); g.moveTo(34 + x, 28 + y); g.lineTo(48 + x, 28 + y); g.lineTo(48 + x, 46 + y); g.quadraticCurveTo(66 + x, 48 + y, 66 + x, 59 + y); g.lineTo(34 + x, 59 + y); g.closePath(); g.fill(); g.fillRect(34 + x, 61 + y, 32, 4); } }),
  mask: g => must(g, (g, c) => { face(g, c); g.fillStyle = B; g.beginPath(); g.ellipse(50, 60, 17, 14, 0, 0, TAU); g.fill(); for (const x of [40, 60]) disc(g, x, 63, 6.6, c); g.fillStyle = c; g.fillRect(45, 52, 10, 12); g.fillStyle = B; g.fillRect(34, 42, 32, 7); }),
  belt: g => must(g, (g, c) => { man(g, c, 50, 25, .98); line(g, [[42, 35], [58, 57]], 3, B); line(g, [[58, 35], [42, 57]], 3, B); g.fillStyle = B; g.fillRect(40, 55, 20, 3.2); line(g, [[58, 40], [74, 22]], 3.4, c); }),
  lock: g => must(g, (g, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(30, 45, 40, 31, 4); g.fill(); g.beginPath(); g.arc(50, 45, 13, Math.PI, 0); g.lineWidth = 7; g.strokeStyle = c; g.stroke(); disc(g, 50, 57, 4.6, B); g.fillStyle = B; g.fillRect(47.8, 58, 4.4, 11); }),
  muster: g => plate(g, G, (g, c) => { for (const [x, y, s] of [[41, 42, .5], [59, 42, .5], [50, 38, .62]]) man(g, c, x, y, s); for (let i = 0; i < 4; i++) { g.save(); g.translate(50, 50); g.rotate(Math.PI / 4 + i * Math.PI / 2); poly(g, [[0, -31], [-9, -42], [-3.5, -42], [-3.5, -54], [3.5, -54], [3.5, -42], [9, -42]], c); g.restore(); } }),
  aid: g => plate(g, G, (g, c) => { g.fillStyle = c; g.fillRect(41, 21, 18, 58); g.fillRect(21, 41, 58, 18); }),
  ext: g => plate(g, R, (g, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(31, 38, 20, 46, 6); g.fill(); g.fillRect(37, 28, 8, 10); g.fillRect(33, 24, 20, 5); line(g, [[45, 32], [57, 37], [58, 56]], 3.4, c); flame(g, c, 72, 58, .72); }),
  smoke: g => plate(g, G, (g, c) => { g.fillStyle = c; g.fillRect(20, 58, 48, 9); g.fillRect(71, 58, 5, 9); g.beginPath(); g.moveTo(73, 52); g.bezierCurveTo(82, 42, 62, 38, 72, 24); g.lineWidth = 4.4; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); }),
  s10: g => { disc(g, 50, 50, 45, R); disc(g, 50, 50, 34, W); text(g, '10', 50, 53, 44, K); },
};
/* таблички с текстом: ключ и строка */
const TXT = {
  smoke: 'Место для курения',
  gate: 'Опасный производственный объект', ppe: 'Вход в каске, очках и спецодежде', gas: 'Газоопасно! Проверь воздух', auto: 'Пуск автоматический', loto: 'Отключи, повесь замок, проверь',
  hot: 'Горячая поверхность', noise: 'Шум: надень наушники', volt: 'Под напряжением 10 кВ', height: 'Работа на высоте: пристегнись', flare: 'Опасная зона факела 20 м',
  press: 'Под давлением. Сбрось до вскрытия', muster: 'Место сбора', weld: 'Огневые работы только по допуску', line: 'Трубопровод под давлением', ext: 'Огнетушители', aid: 'Медпункт',
};
const IK = Object.keys(ICON), TK = Object.keys(TXT);
const cell = i => { const c = i % 8, r = i / 8 | 0, e = .6 / SIZE; return [c * CELL / SIZE + e, 1 - (r + 1) * CELL / SIZE + e, CELL / SIZE - 2 * e, CELL / SIZE - 2 * e]; }, tcell = i => { const e = .6 / SIZE; return [(i % 2) * .5 + e, .5 - ((i / 2 | 0) + 1) / 16 + e, .5 - 2 * e, 1 / 16 - 2 * e]; };
function atlas() {
  const q = LITE ? 1 : 2, c = document.createElement('canvas'); c.width = c.height = SIZE * q; const g = c.getContext('2d'); g.scale(q, q); g.fillStyle = '#eceae2'; g.fillRect(0, 0, SIZE, SIZE);
  IK.forEach((k, i) => { g.save(); g.translate((i % 8) * CELL, (i / 8 | 0) * CELL); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); g.scale(CELL / 100, CELL / 100); ICON[k](g); g.restore(); });
  TK.forEach((k, i) => { const x = (i % 2) * 512, y = 512 + (i / 2 | 0) * 64, col = /muster|aid/.test(k) ? [G, W] : /ext/.test(k) ? [R, W] : /ppe|loto|noise|height/.test(k) ? [B, W] : [Y, K]; g.fillStyle = col[0]; g.fillRect(x, y, 512, 64); g.strokeStyle = col[1]; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 502, 54); let s = 40; const f = () => { g.font = `700 ${s}px "Sofia Sans Condensed","Arial Narrow",Arial,sans-serif`; }; f(); const w = g.measureText(TXT[k]).width; if (w > 476) { s *= 476 / w; f(); } g.fillStyle = col[1]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TXT[k], x + 256, y + 34); });
  g.globalAlpha = .10; g.fillStyle = '#5a3a1c'; let r = 7; const R_ = () => (r = r * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) g.fillRect(R_() * SIZE, R_() * SIZE, 1 + R_() * 2, 6 + R_() * 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LITE ? 4 : 8; return t;
}

/* [x, z, поворот, знаки по рядам, табличка, {y — высота низа, h — размер знака, wall — без стойки}] */
const S0 = Math.PI, E = Math.PI / 2, WL = -Math.PI / 2;
const PLACE = [
  [6.6, 44.4, 0, [['ex', 'noflame', 'nosmoke', 'noentry'], ['helmet', 'glasses', 'boots', 'gloves']], 'gate', { h: .56 }], [-6.4, 46, 0, [['s10']], null, { h: .62 }],
  [8.9, 11.4, 0, [['helmet', 'glasses', 'boots', 'gloves'], ['ex', 'nosmoke', 'nophone', 'excl']], 'ppe', {}],
  [-33.6, -22.8, E, [['auto', 'crush', 'lock']], 'auto', {}], [-33.6, 3.2, E, [['auto', 'crush', 'lock']], 'auto', {}], [-33.6, 29.2, E, [['auto', 'crush', 'lock']], 'auto', {}],
  [-9.6, -13.2, 0, [['ex', 'press', 'noflame', 'nophone']], 'press', {}], [-1.6, -34.4, 0, [['ex', 'press', 'noflame']], 'press', {}],
  [15.2, -20.7, 0, [['fire', 'hot', 'noentry']], 'hot', {}], [17.2, -36.2, 0, [['fire', 'hot', 'noentry']], 'hot', {}],
  [15.7, 3.2, 0, [['auto', 'crush', 'ears']], 'loto', {}], [24.4, 2.9, 0, [['auto', 'volt', 'ears']], 'loto', {}],
  [-19.9, -25.6, 0, [['ex', 'ears', 'nophone', 'noflame']], 'noise', {}],
  [-3.4, 35.2, 0, [['volt', 'noentry', 'lock']], 'volt', {}],
  [30.7, -7.4, WL, [['fire', 'toxic', 'noflame', 'belt']], 'height', {}], [30.7, 11.4, WL, [['fire', 'toxic', 'noflame', 'belt']], 'height', {}],
  [38.6, -33.4, -.6, [['fire', 'hot', 'noentry', 'toxic']], 'flare', {}],
  [-12.4, 2.2, S0, [['glasses', 'gloves', 'ext', 'press']], 'weld', {}],
  [-13.2, -13.9, 0, [['press', 'toxic', 'mask']], 'gas', {}],
  [9.1, 38.5, WL, [['smoke', 'ext']], 'smoke', { h: .5, y: 1.05 }],
  [12.6, 27.4, WL, [['muster']], 'muster', { h: .7 }],
];
export function makeSigns(S, c) { // c: box, cyl, M, colliders
  const P = [], N = [], U = [], I = [], quad = (m, x, y, w, h, z, uv) => { const b = P.length / 3; for (const [a, d] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = new THREE.Vector3(x + a * w, y + d * h, z).applyMatrix4(m); P.push(v.x, v.y, v.z); const n = new THREE.Vector3(0, 0, 1).transformDirection(m); N.push(n.x, n.y, n.z); U.push(uv[0] + a * uv[2], uv[1] + d * uv[3]); } I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); };
  for (const [x, z, ry, rows, t, o] of PLACE) {
    const h = o.h ?? .44, gap = .03, w = Math.max(...rows.map(r => r.length)) * (h + gap) - gap, tw = Math.max(w, t ? 1.24 : 0), th = t ? tw / 8 : 0, H = rows.length * (h + gap) + (t ? th + gap : 0), y0 = o.y ?? (rows.length > 1 ? .95 : 1.25), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g); g.updateMatrixWorld(true); const m = g.matrixWorld;
    c.box(g, c.M.grey, tw + .06, H + .03, .02, 0, y0 + H / 2, 0); for (const q of tw > .8 ? [-1, 1] : [0]) { c.cyl(g, c.M.steel, .026, y0 + H - .04, q * (tw / 2 - .12), (y0 + H - .04) / 2, -.034, 'y', undefined, 8); const v = new THREE.Vector3(q * (tw / 2 - .12), 0, 0).applyMatrix4(m); c.colliders.push({ x: v.x, z: v.z, r: .07, h: y0 + H }); }
    let y = y0 + gap / 2; if (t) { quad(m, -tw / 2, y, tw, th, .013, tcell(TK.indexOf(t))); y += th + gap; }
    for (const r of [...rows].reverse()) { const rw = r.length * (h + gap) - gap; r.forEach((k, i) => quad(m, -rw / 2 + i * (h + gap), y, h, h, .013, cell(IK.indexOf(k)))); y += h + gap; }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const map = atlas(), o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: .45, metalness: 0, emissiveMap: map, emissive: 0x0b0b0b })); o.receiveShadow = true; o.userData.dyn = true; S.add(o); return o;
}
