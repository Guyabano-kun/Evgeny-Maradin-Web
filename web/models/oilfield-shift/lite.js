// Облегчённая отрисовка для телефонов и планшетов: та же картинка, но в разы меньше работы на пиксель и на кадр.
import * as THREE from 'three';
import { LAMPS } from './light.js';
export { LAMPS };

export const LITE = matchMedia('(pointer:coarse)').matches || /[?&]lite=1/.test(location.search) || (() => { try { return localStorage.getItem('oilsafe') === '1'; } catch { return false; } })(); // телефон или видеокарта, которая один раз уже не справилась
const TAU = Math.PI * 2;

if (LITE) {
  const C = THREE.ShaderChunk, sub = (k, a, b) => { if (!C[k].includes(a)) console.error('lite: ' + k); C[k] = C[k].replace(a, b); };
  // мягкая тень: 4 выборки вместо 16
  const s = C.shadowmap_pars_fragment, i = s.indexOf('shadow = (', s.indexOf('SHADOWMAP_TYPE_PCF_SOFT )')), j = s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', i);
  C.shadowmap_pars_fragment = s.slice(0, i) + `shadow = mix( mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ), f.x ), mix( texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ), f.y );\n` + s.slice(j);
}
// рассеянный свет неба: сферические гармоники вместо выборок из карты окружения
if (!THREE.ShaderChunk.lights_fragment_maps.includes('iblIrradiance += getIBLIrradiance( geometryNormal );')) console.error('lite: ibl');
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

// коэффициенты гармоник из карты окружения (полушария неба и земли с учётом цвета)
export function skyProbe(tex) {
  const { data, width: w, height: h } = tex.image, F = THREE.DataUtils.fromHalfFloat, sh = new THREE.SphericalHarmonics3(), b = new Array(9), d = new THREE.Vector3(), A = TAU / w * Math.PI / h, st = 4;
  for (let y = 0; y < h; y += st) { const e = (.5 - (y + .5) / h) * Math.PI, ce = Math.cos(e), dw = A * ce * st * st; for (let x = 0; x < w; x += st) { const a = ((x + .5) / w - .5) * TAU, i = (y * w + x) * 4; d.set(Math.cos(a) * ce, Math.sin(e), Math.sin(a) * ce); THREE.SphericalHarmonics3.getBasisAt(d, b); for (let k = 0; k < 9; k++) { const c = sh.coefficients[k], q = b[k] * dw; c.x += F(data[i]) * q; c.y += F(data[i + 1]) * q; c.z += F(data[i + 2]) * q; } } }
  return sh;
}

/* ---------- геометрия: развёртка в метрах и слияние по материалам ---------- */
// u вокруг трубы, v вдоль: рисунок краски ложится без швов
export function tubeUV(g, r, len, n, swap) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const a = u.getX(i), b = u.getY(i); if (i < n) swap ? u.setXY(i, b * TAU * r, a * len) : u.setXY(i, a * TAU * r, b * len); else u.setXY(i, (a - .5) * 2 * r, (b - .5) * 2 * r); } g.userData.mu = 1; return g; }
function metric(g) { // развёртка по преобладающей оси для всего остального
  if (g.userData.mu) return g; const q = g.type === 'BoxGeometry' || !g.index ? g : g.toNonIndexed(), p = q.attributes.position, n = q.attributes.normal, N = p.count, u = new Float32Array(N * 2), box = g.type === 'BoxGeometry';
  for (let i = 0; i < N; i += box ? 1 : 3) { let x, y, z; if (box) { x = Math.abs(n.getX(i)); y = Math.abs(n.getY(i)); z = Math.abs(n.getZ(i)); } else { x = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)); y = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)); z = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)); } for (let k = i; k < i + (box ? 1 : 3); k++) { const a = p.getX(k), b = p.getY(k), c = p.getZ(k); if (x >= y && x >= z) { u[k * 2] = c; u[k * 2 + 1] = b; } else if (y >= z) { u[k * 2] = a; u[k * 2 + 1] = c; } else { u[k * 2] = a; u[k * 2 + 1] = b; } } }
  const o = q === g ? g.clone() : q; o.setAttribute('uv', new THREE.BufferAttribute(u, 2)); o.userData = { mu: 1 }; return o;
}
const painted = m => m.userData.paint, V3 = new THREE.Vector3(), N3 = new THREE.Matrix3(), M4 = new THREE.Matrix4();
export function merge(list, inv) { // [меши одного материала] -> одна индексированная геометрия
  let nv = 0, ni = 0; const gs = list.map(o => { const g = painted(o.material) ? metric(o.geometry) : o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; return g; });
  const fam = list[0].material.userData.fam, D_ = fam && new Uint8Array(nv); const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
  gs.forEach((g, q) => {
    const o = list[q], a = g.attributes, c = a.position.count, m = inv ? M4.multiplyMatrices(inv, o.matrixWorld) : M4.copy(o.matrixWorld), pn = painted(o.material), fl = m.determinant() < 0; N3.getNormalMatrix(m); if (fam) D_.fill(o.material.userData.pid, v, v + c); const ou = pn ? (Math.abs(m.elements[12] * 7.31 + m.elements[14] * 3.17 + m.elements[13]) % 5) : 0;
    for (let i = 0; i < c; i++) { V3.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(P, (v + i) * 3); V3.fromBufferAttribute(a.normal, i).applyMatrix3(N3).normalize().toArray(N, (v + i) * 3); if (a.uv) { U[(v + i) * 2] = a.uv.getX(i) + ou; U[(v + i) * 2 + 1] = a.uv.getY(i) + ou * .7; } }
    const n = g.index ? g.index.count : c; for (let i = 0; i < n; i += 3) { const A = g.index ? g.index.getX(i) : i, B = g.index ? g.index.getX(i + 1) : i + 1, D = g.index ? g.index.getX(i + 2) : i + 2; I[k++] = v + A; I[k++] = v + (fl ? D : B); I[k++] = v + (fl ? B : D); } v += c;
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); if (fam) g.setAttribute('aId', new THREE.BufferAttribute(D_, 1)); g.userData.mu = 1; g.computeBoundingSphere(); return g;
}
export function squash(root) { // внутри узла остаётся по одному мешу на материал; узлы с пометками part и dyn двигаются сами и сливаются отдельно
  root.updateWorldMatrix(true, true); const parts = [];
  if (root.isMesh && !root.children.length) { if (painted(root.material)) { root.geometry = metric(root.geometry); const f = root.material.userData.fam; if (f) { root.geometry = root.geometry.clone(); root.geometry.userData = { mu: 1 }; root.geometry.setAttribute('aId', new THREE.BufferAttribute(new Uint8Array(root.geometry.attributes.position.count).fill(root.material.userData.pid), 1)); root.material = f; } } root.geometry.computeBoundingSphere(); if (root.geometry.boundingSphere.radius < .2) root.castShadow = false; return root; }
  const by = new Map(); (function walk(o) { for (const c of [...o.children]) { if (c.userData.part || c.userData.dyn && !c.userData.still) { parts.push([c, o]); continue; } walk(c); } if (o.isMesh && o !== root) { const k = o.material.userData.fam ?? o.material, l = by.get(k); l ? l.push(o) : by.set(k, [o]); } })(root);
  const inv = root.matrixWorld.clone().invert(), out = []; for (const [m, l] of by) { const o = new THREE.Mesh(merge(l, inv), m); o.castShadow = l.some(q => q.castShadow) && o.geometry.boundingSphere.radius > .2; o.receiveShadow = l[0].receiveShadow; o.renderOrder = l[0].renderOrder; out.push(o); }
  for (const [c] of parts) { M4.multiplyMatrices(inv, c.matrixWorld).decompose(c.position, c.quaternion, c.scale); } root.clear(); root.add(...out, ...parts.map(p => p[0])); parts.forEach(p => squash(p[0])); return root;
}
