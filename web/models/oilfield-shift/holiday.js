// Новогоднее убранство: ёлки, гирлянды, подарки. Живёт в сцене всегда, показывается только на новогодних уровнях.
import { img } from './load.js';
import * as THREE from 'three';
import { LITE, squash } from './lite.js';
import { V, box, colliders, paint } from './world.js';
const TAU = Math.PI * 2, rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647, WARM = [1, .62, .22], MIX = [[1, .10, .06], [.12, .95, .22], [.16, .38, 1], [1, .50, .05], [1, .62, .22]];

// ель высотой 1: ярусы лап со снегом (снимок настоящей хвои, assets/bough.webp), нормали смотрят наружу, поэтому крона освещается как объём
const SG = LITE ? 3 : 4; function fir(levels, per) {
  const P = [], N = [], U = [], C = [], I = [], R = rnd(7), rad = y => .285 * Math.pow(1 - y, .80) + .022;
  const card = (y, a, L, w, lift, droop, tw, dark) => { // лапа: полоса из четырёх звеньев, провисает и загибается вверх на конце
    const ca = Math.cos(a), sa = Math.sin(a), i0 = P.length / 3, v0 = R() < .5 ? 0 : .5; for (let s = 0; s <= SG; s++) { const q = s / SG, r = L * q, h = y + L * (lift * q - droop * q * q + droop * .55 * q * q * q * q); for (const e of [-1, 1]) { const o = e * w * .5, up = o * Math.sin(tw) - Math.abs(o) * .22, sd = o * Math.cos(tw); P.push(ca * r - sa * sd, h + up, sa * r + ca * sd); const nx = ca * (.15 + q * .9), nz = sa * (.15 + q * .9), m = Math.hypot(nx, .8, nz); N.push(nx / m, .8 / m, nz / m); U.push(q, v0 + (e > 0 ? .5 : 0)); const k = dark * (.42 + .58 * Math.pow(q, .8)); C.push(k, k, k); } } for (let s = 0; s < SG; s++) { const b = i0 + s * 2; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  };
  for (let l = 0; l < levels; l++) { const y = .055 + .885 * Math.pow(l / (levels - 1), .94), n = Math.max(4, Math.round(per * (1 - y * .66))), L0 = rad(y); for (let k = 0; k < n; k++) { const a = (k + R() * .5 + l * .47) / n * TAU, L = L0 * (.84 + R() * .30); card(y + (R() - .5) * .018, a, L, L * .62 + .010, y > .86 ? .30 : -.16, .42 + R() * .16, (R() - .5) * .8, 1); if (y < .93) card(y + .006, a + .35, L * .80, L * .56 + .008, -.30, .30, k % 2 ? 1.15 : -1.15, .66); } }
  for (let k = 0; k < 5; k++) card(.90 + k * .012, k * 1.26, .075, .05, 1.1, .2, 0, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/* [x, z, высота]: главная ёлка у въезда, остальные вдоль маршрутов слесаря; вокруг аппаратов с газом гирлянд нет */
const TREES = [[-6.6, 21.6, 8.2], [-5.4, 40.6, 3.4], [5.4, 40.6, 3.4], [-8.8, 12.9, 2.9], [8.9, 13, 2.9], [16.9, 28.4, 3.2], [-46.8, 6.6, 3.6], [-46.8, -19.5, 3.6], [-46.8, 32.5, 3.6], [33.6, 21.6, 3.8], [-20.4, 9.6, 3], [11.6, -14.9, 2.6], [32.4, -31.6, 3]];

let bough = null; export const loadBough = () => bough ??= img('bough.webp').catch(e => { bough = null; throw e; }); // хвоя нужна только новогодней смене
export function makeHoliday(scene, u) { // u: time, h — общие униформы
  const G = new THREE.Group(), R = rnd(3), bulbs = [], wire = [], solid = []; G.visible = false; scene.add(G);
  const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = LITE ? 2 : 6; const leaf = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .38, side: THREE.DoubleSide, roughness: .85, vertexColors: true, color: 0xf2f6ff, emissiveMap: tex, emissive: 0x000000 }); leaf.shadowSide = THREE.DoubleSide;
  const core = new THREE.MeshStandardMaterial({ color: 0x18261a, roughness: 1 }), bark = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 1 }), O = new THREE.Object3D(), inst = (g, m, l, sh = true) => { const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((f, i) => { O.position.set(f[0], f[3] ?? 0, f[1]); O.scale.setScalar(f[2]); O.rotation.set(0, i * 1.9, 0); O.updateMatrix(); o.setMatrixAt(i, O.matrix); }); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; G.add(o); return o; };
  const cone = new THREE.ConeGeometry(.055, .9, 8); cone.translate(0, .47, 0); const stem = new THREE.CylinderGeometry(.012, .026, .22, 7); stem.translate(0, .1, 0);
  inst(fir(LITE ? 17 : 21, LITE ? 10 : 13), leaf, TREES); inst(cone, core, TREES); inst(stem, bark, TREES);
  /* игрушки, огни и звёзды на ёлках */
  const balls = [], star = []; for (const [x, z, H] of TREES) {
    const n = Math.round(9 + H * 5), rad = y => H * (.30 * Math.pow(1 - y, .85) + .015); for (let i = 0; i < n; i++) { const y = .12 + .78 * Math.pow(i / n, 1.15), a = i * 2.4, r = rad(y) * .9; balls.push([x + Math.cos(a) * r, z + Math.sin(a) * r, (.030 + R() * .016) * Math.pow(H, .55), y * H - rad(y) * .34]); }
    const m = Math.round(26 + H * 15), turns = 5 + H * .5; for (let i = 0; i < m; i++) { const y = .10 + .84 * i / m, a = i / m * turns * TAU, r = rad(y) * .97; bulbs.push([x + Math.cos(a) * r, y * H - rad(y) * .3, z + Math.sin(a) * r, H > 6 ? .085 : .055, MIX[i % 5]]); }
    star.push([x, z, .055 * H + .05, H * .985]); const c = { x, z, r: Math.min(1.9, H * .24), h: -1, H }; colliders.push(c); solid.push(c);
  }
  { const o = inst(new THREE.SphereGeometry(1, LITE ? 9 : 16, LITE ? 7 : 12), new THREE.MeshStandardMaterial({ roughness: .16, metalness: .75 }), balls); const C = [0xd01018, 0xe0a020, 0xd8dce0, 0x1c50c8, 0xc01828].map(c => new THREE.Color(c)); balls.forEach((_, i) => o.setColorAt(i, C[i % 5])); }
  { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .42 : 1, a = i * Math.PI / 5 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: false }); g.translate(0, .6, -.11); G.userData.star = inst(g, new THREE.MeshStandardMaterial({ color: 0xffc02a, metalness: .5, roughness: .25, emissive: 0xffa010, emissiveIntensity: .6 }), star).material; }

  /* гирлянды: провис по параболе, лампы под проводом */
  const string = (a, b, sag, step = .42, pal = MIX, s = .055) => { const L = a.distanceTo(b), n = Math.max(2, Math.round(L / step)); let p = null; for (let i = 0; i <= n; i++) { const t = i / n, q = a.clone().lerp(b, t); q.y -= sag * 4 * t * (1 - t); if (p) wire.push(p.x, p.y, p.z, q.x, q.y, q.z); p = q; if (i && i < n) bulbs.push([q.x, q.y - .06, q.z, s, pal[i % pal.length]]); } }, swag = (a, b, n, sag, ...r) => { for (let i = 0; i < n; i++) string(a.clone().lerp(b, i / n), a.clone().lerp(b, (i + 1) / n), sag, ...r); };
  swag(V(-7.3, 4.42, 9.75), V(7.3, 4.42, 9.75), 6, .34, .3); for (const x of [-7.15, 7.15]) swag(V(x, 4.5, 9.6), V(x, 4.75, 2.7), 3, .3, .34); // склад
  swag(V(8.2, 5.0, 2), V(25.8, 5.0, 2), 7, .34, .32); // насосная, со стороны дороги
  swag(V(-3.9, 5.0, 41.7), V(3.9, 5.0, 41.7), 3, .3, .24); swag(V(18.2, 3.36, 26.35), V(27.8, 3.36, 26.35), 5, .24, .28); // ворота и операторная
  const big = [.62, [WARM, WARM, MIX[0], WARM, MIX[3]], .085]; string(V(-24, 8.7, 18), V(2, 8.7, 24), 2.1, ...big); string(V(2, 8.7, 24), V(32, 8.7, 18), 2.3, ...big); string(V(-24, 8.7, 18), V(-24, 8.7, -10), 2.2, ...big); string(V(32, 8.7, 18), V(32, 8.7, -14), 2.4, ...big); string(V(-6.6, 7.9, 21.6), V(2, 8.3, 24), .5, .4); // мачты
  for (const x of [-56, 0]) swag(V(x + 3, 2.2, 42), V(x + (x ? 49 : 53), 2.2, 42), 9, .4, .5, [WARM], .05); // забор у въезда
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); G.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x10140f }))); }
  const glow = { value: .5 }; { // все лампы одним вызовом: плотная сердцевина и мягкий ореол
    const n = bulbs.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), k = new Float32Array(n * 2); bulbs.forEach((b, i) => { p.set(b.slice(0, 3), i * 3); c.set(b[4], i * 3); k[i * 2] = b[3]; k[i * 2 + 1] = R(); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 2));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: u.time, h: u.h, glow }, vertexShader: 'attribute vec3 col;attribute vec2 k;uniform float t,h;varying vec3 vC;varying float vF;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float w=.5+.5*sin(t*(1.1+k.y*.9)+k.y*40.);vC=col*(.45+.75*smoothstep(.15,.6,w));vF=exp(-.006*length(m.xyz));gl_PointSize=clamp(k.x*8.*h/-m.z,4.5,.17*h);gl_Position=projectionMatrix*m;gl_Position.z-=.0004*gl_Position.w;}', fragmentShader: 'varying vec3 vC;varying float vF;uniform float glow;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float c=(1.-smoothstep(.10,.17,d)),a=pow(max(1.-d,0.),3.)*glow;gl_FragColor=vec4((mix(vC,vec3(1.),.35*c)*c*2.4+vC*a*1.3)*vF,c*vF);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); o.frustumCulled = false; o.userData.noAO = true; o.renderOrder = 4; G.add(o);
  }
  // подарки под главной ёлкой
  const [tx, tz] = TREES[0], gifts = new THREE.Group(), paper = [[0xb01018, 0xe8c050], [0x14602c, 0xe6e6e2], [0x1c3f8c, 0xe8c050], [0xe2ddd0, 0xb01018]].map(l => l.map(c => paint(c, { rough: .4, rust: 0, dirt: .05, dyn: true }))); for (let i = 0; i < 9; i++) { const a = -.7 + i * .42, r = 2.35 + (i % 3) * .28, s = .3 + R() * .26, q = new THREE.Group(), [m, b] = paper[i % 4]; q.position.set(tx + Math.cos(a) * r, 0, tz + Math.sin(a) * r); q.rotation.y = R() * 3; box(q, m, s, s * .8, s, 0, s * .4, 0, .01); box(q, b, s * 1.02, s * .82, s * .14, 0, s * .4, 0); box(q, b, s * .14, s * .82, s * 1.02, 0, s * .4, 0); for (const e of [-1, 1]) box(q, b, s * .26, s * .12, s * .1, e * s * .13, s * .86, 0).rotation.z = e * .5; gifts.add(q); } G.add(squash(gifts));
  const lamp = LITE ? null : new THREE.PointLight(0xffb060, 0, 26, 1.6); if (lamp) { lamp.position.set(tx + 2.4, 3.4, tz + 1.5); lamp.visible = false; scene.add(lamp); }
  return { load: () => loadBough().then(im => { if (tex.image !== im) { tex.image = im; tex.needsUpdate = true; } }), set(on, night) { G.visible = on; for (const c of solid) c.h = on ? c.H * .8 : -1; glow.value = night ? .55 : .2; leaf.emissive.setRGB(...(night ? [.16, .13, .09] : [0, 0, 0])); G.userData.star.emissiveIntensity = night ? 3 : .5; if (lamp) { lamp.visible = on && night; lamp.intensity = on && night ? 90 : 0; } }, count: bulbs.length };
}
