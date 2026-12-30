// Мир: материалы, местность, оборудование. Всё оборудование строится кодом из примитивов.
import { get, img } from './load.js';
import * as THREE from 'three';
import { loadModel } from './worker.js';
import { loadVolume, LOCAL } from './light.js';
import { makeSigns } from './signs.js';
import { LITE, LAMPS, skyProbe, tubeUV, merge, squash } from './lite.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, lerp = THREE.MathUtils.lerp;
// Положение солнца снято с HDRI, поэтому тени совпадают с фотографией неба
export const equirect = (u, v) => { const a = (u - .5) * Math.PI * 2, e = (.5 - v) * Math.PI; return V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); };
export const SUN = equirect(.5693, .25), SUN_W = equirect(.6003, .4004);
export const T = {};
export const uni = { snow: { value: 0 }, time: { value: 0 }, wind: { value: new THREE.Vector2(1, 0) } };
export const colliders = [];   // {x0,x1,z0,z1,h} или {x,z,r,h}
export const machines = [];

// HDRI хранится в сером PNG: каналы R, G, B и экспонента (RGBE) лежат рядом четырьмя полосами по 512 px
async function loadEnv(url) {
  const im = await img(url), w = 512, h = im.height, c = document.createElement('canvas'); c.width = w * 4; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, w * 4, h).data, o = new Uint16Array(w * h * 4), H = THREE.DataUtils.toHalfFloat, at = (x, y, k) => d[(y * w * 4 + k * w + x) * 4];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.pow(2, at(x, y, 3) - 136); for (let k = 0; k < 3; k++) o[i++] = H(Math.min(at(x, y, k) * e, 65000)); o[i++] = H(1); }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true; return t;
}
const P3 = {};
export async function loadAssets(L) { // небо и земля только выбранной смены, остальное при выборе
  const color = ['steppe', 'soil', 'road', 'mud', 'conc', 'wood', 'rust', 'snow'];
  const list = [...color, ...color.map(k => k + '_n'), 'cloth_n', 'pack', 'pack_n'].filter(k => !LITE || !/^(steppe|mud|rust)_n$/.test(k)); // этих трёх карт в телефонной земле и краске нет
  for (const k of list) { const t = T[k] = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = !LITE ? 8 : /steppe|soil|road|mud|snow|^pack$/.test(k) ? 4 : 1; if (color.includes(k)) t.colorSpace = THREE.SRGBColorSpace; }
  const now = list.filter(k => !season(k)); 
  await Promise.all([...now.map(fill), loadLevel(L),
    ...['props', 'veg'].map(async f => { const g = await loadModel(LITE && f === 'props' ? 'props_m' : f); for (const o of [...g.scene.children]) P3[o.name] = unpack(o, f === 'props'); }), loadVolume('light.png').catch(e => console.error('light.png', e))]);
}
// картинка кладётся в уже розданную материалам текстуру; старая с видеокарты снимается, потому что размер другой
const got = {}, put = (t, im) => { t.dispose(); t.image = im; t.needsUpdate = true; };
const fill = k => got[k] ??= img(k + '.webp').then(im => put(T[k], im)).catch(e => { delete got[k]; throw e; });
const season = k => !LITE ? 0 : /^(steppe|soil|soil_n|mud)$/.test(k) ? 'summer' : /^snow/.test(k) ? 'winter' : 0; // на телефоне летом не видно снега, зимой травы и грунта
export const loadLevel = L => Promise.all([loadSky(L.night ? 'night' : L.id), ...Object.keys(T).filter(k => season(k) === (L.id === 'winter' ? 'winter' : 'summer')).map(fill)]);
// карты неровностей и блеска мелких предметов приходят после меню
export async function loadDetails() {
  const M = new Map(); for (const l of Object.values(P3)) for (const { m } of l) for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (/^(props_m|veg):/.test(m[k]?.name)) { const n = m[k].name; if (!M.has(n)) M.set(n, new Set()); M.get(n).add(m[k]); }
  for (const f of LITE ? ['props_m', 'veg'] : ['veg']) { const b = (await get(f + '_d.bin')).buffer, n = new DataView(b).getUint32(0, true); let o = 4 + n;
    for (const [i, len] of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))) { const u = URL.createObjectURL(new Blob([new Uint8Array(b, o, len)], { type: 'image/webp' })); o += len; const im = await new THREE.ImageLoader().loadAsync(u).finally(() => URL.revokeObjectURL(u)); for (const t of M.get(f + ':' + i) ?? []) put(t, im); await new Promise(r => setTimeout(r, 25)); /* по одной, чтобы не было рывка */ } }
}
// модель из файла: сжатые атрибуты разворачиваются во float, начало координат ставится под центр подошвы
function unpack(root, center) {
  root.updateMatrixWorld(true); const l = []; root.traverse(o => { if (!o.isMesh) return; const g = new THREE.BufferGeometry(), a = o.geometry.attributes, f = (b, n) => { const r = new Float32Array(b.count * n); for (let i = 0; i < b.count; i++) for (let k = 0; k < n; k++) r[i * n + k] = b.getComponent(i, k); return new THREE.BufferAttribute(r, n); }; g.setAttribute('position', f(a.position, 3)); g.setAttribute('normal', f(a.normal, 3)); if (a.uv) g.setAttribute('uv', f(a.uv, 2)); g.setIndex(o.geometry.index); g.applyMatrix4(o.matrixWorld); l.push({ g, m: o.material }); });
  const b = new THREE.Box3(); for (const p of l) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); } const c = b.getCenter(V(0, 0, 0)); for (const p of l) { if (center) p.g.translate(-c.x, -b.min.y, -c.z); p.g.computeBoundingSphere(); snowy(p.m); } l.size = b.getSize(V(0, 0, 0)); return l;
}
function snowy(m) { if (m.userData.sn) return; m.userData.sn = 1; m.envMapIntensity = 1; m.onBeforeCompile = s => { s.uniforms.uSnow = uni.snow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{float q=uSnow*smoothstep(.5,.85,inverseTransformDirection(normal,viewMatrix).y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.88),q);roughnessFactor=mix(roughnessFactor,.85,q);metalnessFactor*=1.-q;}'); }; m.customProgramCacheKey = () => 'snowy'; }
export function model(k, s = 1) { const g = new THREE.Group(); for (const p of P3[k]) { const o = new THREE.Mesh(p.g, p.m); o.castShadow = o.receiveShadow = true; g.add(o); } g.scale.setScalar(s); return g; }

export async function loadSky(id) { // небо и свет уровня грузятся только при его выборе
  if (T['sky_' + id]) return; const q = id === 'summer' ? '' : '_' + id, [a, b] = await Promise.all([img(`dome${q}${LITE ? '_m' : ''}.jpg`).then(i => new THREE.Texture(i)), loadEnv(`ibl${q}.png`)]); a.needsUpdate = true;
  a.colorSpace = THREE.SRGBColorSpace; a.wrapS = THREE.RepeatWrapping; b.mapping = THREE.EquirectangularReflectionMapping; a.generateMipmaps = false; a.minFilter = THREE.LinearFilter; T['sky_' + id] = a; T['env_' + id] = b; T['sh_' + id] = skyProbe(b);
}

/* ---------- материалы: сканы краски, сколов, ржавчины, бетона и дерева накладываются трипланарно, без UV ---------- */
const cache = {};
// На телефоне дорого обходится каждая команда отрисовки, поэтому краски одного вида рисуются одним общим материалом:
// вершина хранит номер краски, а цвет, блеск, ржавчина и грязь берутся по нему из палитры
const PAL = new Float32Array(3 * 128 * 4), palTex = new THREE.DataTexture(PAL, 3, 128, THREE.RGBAFormat, THREE.FloatType), fams = {}; let palN = 0; palTex.needsUpdate = true;
function paintLite(color, o, fam = false) { const { rough = .5, metal = 0, rust = .35, dirt = .5, bump = .25, scale = .35, dyn = false, tex = null, side, seam = 0 } = o;
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: side ?? THREE.FrontSide }); m.userData.paint = 1; const wd = tex === 'wood';
  const u = { tG: { value: T.rust }, tP: { value: T.pack }, tN: { value: tex ? T[tex + '_n'] : T.pack_n }, tT: { value: T[tex ?? 'conc'] }, uSnow: uni.snow, kA: { value: new THREE.Vector4(rust, dirt, bump * (tex ? 1.6 : 2.2), scale * 1.6) }, kB: { value: new THREE.Vector4(dyn ? 0 : 1, wd ? .55 : .42, wd ? .8 : .45, wd ? 6.5 : 9) }, tPal: { value: palTex } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNl;varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vNl=normal;vU=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP,vNl;varying vec2 vU;uniform sampler2D tG,tN,tP,tT;uniform float uSnow;uniform vec4 kA,kB;float gRust,gDirt,gSnow,gR;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float vert=1.-smoothstep(.3,.75,abs(vNl.y)),up=max(vNl.y,0.);vec3 p1=texture2D(tP,vU*kA.w,-.9).rgb,p2=texture2D(tP,vU.yx*kA.w*.29+.37,-.9).rgb;float sk=texture2D(tP,vec2(vP.x*.83+vP.z*.71,vP.y*.05+.3)).b;gRust=0.;
      ${tex ? 'vec3 b1=texture2D(tT,vU*kB.y).rgb;b1=mix(vec3(dot(b1,vec3(.33))),b1,kB.z)*kB.w;' + (wd ? '' : 'b1=mix(vec3(1.),b1,.52);') + 'diffuseColor.rgb*=b1;' : 'diffuseColor.rgb*=.70+.60*p1.r;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*1.2+.015,.10+.16*p2.r+.10*up);'}
      diffuseColor.rgb*=1.-vert*.42*smoothstep(.5,.78,sk)*min(1.,kA.y*1.3);
      ${seam ? `{vec2 sz=${seam === 1 ? 'vec2(5.6,1.45)' : 'vec2(3.93,2.45)'},sg=${seam === 1 ? 'vec2(vU.x,vP.y-.3)' : 'vU'}/sz;sg.x+=fract(floor(sg.y)*.37);vec2 cf=fract(sg),ce=floor(sg),fw=fwidth(vU)*1.2+.012,dd=min(cf,1.-cf)*sz;float hs=fract(sin(dot(ce,vec2(12.9,78.2)))*43758.5),wl=max(1.-smoothstep(fw.x*.5,fw.x*1.5,dd.x),1.-smoothstep(fw.y*.5,fw.y*1.5,dd.y))*min(1.,.03/max(fw.x,fw.y)+.15);
      diffuseColor.rgb*=(.90+.17*hs)*(1.-wl*.45);${seam === 1 ? 'diffuseColor.rgb*=1.-.30*(1.-smoothstep(.0,.70,(1.-cf.y)*sz.y))*smoothstep(.35,.75,sk);' : ''}}` : '' /* листы обшивки: сварные швы, чуть разный тон, потёки из-под шва */}
      ${rust > 0 ? `float rx=.50*p1.g+.38*p2.g+.17*smoothstep(.50,.80,sk)*(.4+.6*vert)+.09*(1.-smoothstep(.0,.5,vP.y))*kB.x-.05*up,rt=.900-kA.x*.17;gRust=smoothstep(rt-.035,rt+.02,rx);vec3 rc=texture2D(tG,vU*1.35).rgb*vec3(.72,.40,.24);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.55,.42),smoothstep(rt-.13,rt-.02,rx)*.75);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.055,.022),vert*kA.x*smoothstep(.56,.82,sk)*.6);diffuseColor.rgb=mix(diffuseColor.rgb,rc,gRust);` : ''}
      gDirt=clamp(kA.y*(mix(.25,(1.-smoothstep(.0,.95,vP.y))*.95+.12,kB.x)+up*.42)*(.35+p2.b*.9+p1.b*.5),0.,.86);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.215,.155,.095)*(.65+p1.r*.7),gDirt);
      gR=p1.b*.5+p2.r*.5;gSnow=uSnow*kB.x*smoothstep(.5,.82,vNl.y+(p1.r-.5)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.88),gSnow);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(${tex ? '1.' : '.55+gR*.95'}),.06,1.);roughnessFactor=mix(mix(roughnessFactor,.93,max(gRust,gDirt)),.85,gSnow);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=(1.-max(gRust,gDirt))*(1.-gSnow);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${side === 2 ? '{float fw=length(vViewPosition);vec3 a=abs(vNl),dn=a.x>a.y&&a.x>a.z?vec3(sign(vNl.x),0.,0.):a.y>a.z?vec3(0.,sign(vNl.y),0.):vec3(0.,0.,sign(vNl.z)),dv=(viewMatrix*vec4(dn,0.)).xyz;dv*=sign(dot(dv,vViewPosition));normal=normalize(mix(normal*(dot(normal,dv)<0.?-1.:1.),dv,smoothstep(4.,12.,fw)));}' : '' /* профлист вдали: волна мельче пикселя, берём среднюю нормаль */}
      {vec2 a=texture2D(tN,vU*${tex ? 'kB.y' : 'kA.w'}).xy-.5;vec3 q=abs(vNl),d=q.x>q.y&&q.x>q.z?vec3(0.,a.y,a.x):q.y>q.z?vec3(a.x,0.,a.y):vec3(a.x,a.y,0.);normal=normalize(normal+(viewMatrix*vec4(d,0.)).xyz*kA.z*(${tex ? '1.' : '.45+gRust*1.3'})*(1.-gSnow*.7)*faceDirection);}`);
  };
  const key = 'pl' + (tex ? 1 : 0) + (rust > 0 ? 1 : 0) + (side === 2 ? 2 : 0) + 's' + seam + (wd ? 'w' : ''); m.customProgramCacheKey = () => key + (fam ? 'f' : '');
  if (fam) { const own = m.onBeforeCompile; m.onBeforeCompile = s => { own(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aId;uniform sampler2D tPal;varying vec4 wA,wB;varying vec2 wC;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{int i=int(aId+.5);wB=texelFetch(tPal,ivec2(0,i),0);wA=texelFetch(tPal,ivec2(1,i),0);wC=texelFetch(tPal,ivec2(2,i),0).xy;}');
    s.fragmentShader = s.fragmentShader.replace('uniform vec4 kA,kB;', 'varying vec4 wA,wB;varying vec2 wC;uniform vec4 kB;').replace('#include <color_fragment>', '#include <color_fragment>\nvec4 kA=wA;diffuseColor.rgb=wB.rgb;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=wB.a;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=wC.x;').replace(/kB\.x/g, 'wC.y'); }; return m; }
  if (LITE && palN < 128) { const i = palN++, f = key + (tex ?? ''); PAL.set([m.color.r, m.color.g, m.color.b, rough, ...u.kA.value.toArray(), metal, dyn ? 0 : 1, 0, 0], i * 12); m.userData.pid = i; m.userData.fam = fams[f] ??= paintLite(color, o, true); }
  return m;
}
export function paint(color, o = {}) {
  const { rough = .5, metal = 0, rust = .35, dirt = .5, bump = .25, scale = .35, dyn = false, tex = null } = o, f = x => (+x).toFixed(3);
  const key = [color, rough, metal, rust, dirt, bump, scale, dyn, tex, o.side, o.seam].join(); if (cache[key]) return cache[key]; return cache[key] = paintLite(color, o);
}
export const win = new THREE.MeshStandardMaterial({ color: 0x1b262b, roughness: .08, metalness: .2, emissive: 0xffc070, emissiveIntensity: 0 }); // окна операторной: ночью горит свет
export let M;
function initMats() {
  M = {
    yellow: paint(0xd99a12, { rough: .45, rust: .42 }), green: paint(0x2f5a48, { rough: .5, rust: .4 }),
    blue: paint(0x27548a, { rough: .45, rust: .35 }), red: paint(0xa81e17, { rough: .45, rust: .35 }),
    white: paint(0xcfd0c9, { rough: .5, rust: .3 }), grey: paint(0x7c8285, { rough: .5, rust: .35 }),
    dark: paint(0x2b2e30, { rough: .6, rust: .3 }), silver: paint(0xb4b8ba, { rough: .38, metal: .75, rust: .3 }),
    steel: paint(0x8d9194, { rough: .42, metal: .8, rust: .42 }), chrome: paint(0xe2e4e6, { rough: .12, metal: 1, rust: 0, dirt: .05, bump: .02 }),
    concrete: paint(0xb9b4aa, { rough: .92, rust: 0, dirt: .55, bump: .7, tex: 'conc' }), rubber: paint(0x141414, { rough: .85, rust: 0, dirt: .4 }),
    tank: paint(0xb9beBF, { rough: .42, metal: .35, rust: .37, scale: .16, seam: 1 }), shell: paint(0xcfd0c9, { rough: .42, rust: .3, seam: 2 }), roof: paint(0x5b6a72, { rough: .55, metal: .3, rust: .38, side: 2 }),
    clad: paint(0x9aa8ad, { rough: .5, metal: .25, rust: .38, side: 2 }), insul: paint(0xc3c7c9, { rough: .34, metal: .9, rust: 0, dirt: .45, bump: .5, scale: .5 }), hazard: paint(0xe0a810, { rough: .5, rust: .45 }), siding: paint(0xc9cbc4, { rough: .5, rust: .33, side: 2 }), wood: paint(0xb9a68e, { rough: .9, rust: 0, dirt: .35, bump: .6, tex: 'wood' }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1b262b, roughness: .06, metalness: .1, clearcoat: 1 }),
  };
  M.dy = {}; for (const [k, c, r, mt, ru] of [['yellow', 0xd99a12, .45, 0, .4], ['red', 0xb31d14, .4, 0, .3], ['steel', 0x8d9194, .4, .8, .36], ['dark', 0x26292b, .6, 0, .25], ['silver', 0xb4b8ba, .35, .8, .25], ['yellow2', 0xd99a12, .45, 0, .4], ['blue', 0x27548a, .45, 0, .3], ['white', 0xd9d8d2, .45, 0, .2]])
    M.dy[k] = paint(c, { rough: r, metal: mt, rust: ru, dirt: .3, dyn: true, side: k === 'yellow2' ? 2 : 0 });
}

/* ---------- примитивы ---------- */
const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
export const box = (p, m, w, h, d, x, y, z, r = 0) => add(p, r ? new RoundedBoxGeometry(w, h, d, LITE ? 1 : 3, r) : new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const cyl = (p, m, r, h, x, y, z, ax = 'y', r2 = r, seg = 28) => { if (LITE) seg = Math.min(seg, r < .06 ? 6 : r < .2 ? 12 : r < .7 ? 18 : 32); const g = tubeUV(new THREE.CylinderGeometry(r2, r, h, seg), Math.max(r, r2), h, (seg + 1) * 2); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return add(p, g, m, x, y, z); };
export const ball = (p, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, LITE ? 16 : 28, LITE ? 10 : 18); g.scale(sx, sy, sz); return add(p, g, m, x, y, z); };
export function bar(p, m, a, b, r, seg = 8) {
  if (LITE) seg = Math.min(seg, r < .06 ? 5 : 12); const d = b.clone().sub(a), g = tubeUV(new THREE.CylinderGeometry(r, r, d.length(), seg), r, d.length(), (seg + 1) * 2), o = add(p, g, m);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.position.copy(a).add(b).multiplyScalar(.5); return o;
}
export function beam(p, m, a, b, w, h) { // двутавр
  const L = a.distanceTo(b), G = new THREE.Group(); p.add(G);
  box(G, m, L, .035, w, 0, h / 2, 0); box(G, m, L, .035, w, 0, -h / 2, 0); box(G, m, L, h, .03, 0, 0, 0);
  G.position.copy(a).add(b).multiplyScalar(.5); G.quaternion.setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize()); return G;
}
/* ---------- трубопроводная обвязка ----------
   Каждая линия начинается и кончается в аппарате, в другой трубе или под землёй. PIPES, SUPS и VALVES хранят это для проверки. */
export const PIPES = [], SUPS = [], VALVES = [];
const wp = (p, a) => [a[0] + p.position.x, a[1] + p.position.y, a[2] + p.position.z];
export function pipe(p, m, pts, r, fl = 0, o = {}) { // труба с плавными отводами
  PIPES.push({ pts: pts.map(a => wp(p, a)), r, ...o });
  pts = pts.map(a => V(...a)); let prev = pts[0]; const sg = r < .06 ? 8 : 18;
  for (let i = 1; i < pts.length; i++) {
    if (i < pts.length - 1) {
      const c = pts[i], k = Math.min(r * 3, c.distanceTo(pts[i - 1]) * .45, c.distanceTo(pts[i + 1]) * .45);
      const a = c.clone().lerp(pts[i - 1], k / c.distanceTo(pts[i - 1])), b = c.clone().lerp(pts[i + 1], k / c.distanceTo(pts[i + 1]));
      bar(p, m, prev, a, r, sg); add(p, tubeUV(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, c, b), LITE || r < .06 ? 5 : 8, r, LITE ? Math.min(12, sg) : sg), r, a.distanceTo(b) * 1.1, 1e9, 1), m); prev = b;
    } else bar(p, m, prev, pts[i], r, sg);
  }
  if (fl) for (const [a, b] of [[pts[0], pts[1]], [pts.at(-1), pts.at(-2)]]) flange(p, a, b.clone().sub(a).normalize(), r);
}
export function flange(p, at, dir, r) {
  const G = new THREE.Group(); p.add(G); G.position.copy(at); G.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
  for (const y of [-.035, .035]) cyl(G, M.steel, r * 1.75, .055, 0, y, 0);
  if (LITE) { const q = r * .28 + .014; for (let i = 0; i < 6; i++) box(G, M.dark, q, .2, q, Math.cos(i * 1.047) * r * 1.42, 0, Math.sin(i * 1.047) * r * 1.42); return; }
  for (let i = 0; i < 8; i++) cyl(G, M.dark, r * .16 + .008, .2, Math.cos(i * .785) * r * 1.42, 0, Math.sin(i * .785) * r * 1.42, 'y', undefined, 6);
}
const dyn = o => { o.userData.dyn = true; return o; }, still = o => { o.userData.still = 1; return dyn(o); }; // still: стоит на месте, но не запекается вместе с окрашенным металлом
function handwheel(p, m, r, fix) { const g = new THREE.Group(); if (!fix) dyn(g); g.userData.r = r; add(g, new THREE.TorusGeometry(r, r * .1, LITE ? 5 : 10, LITE ? 18 : 32), m); for (let i = 0; i < 3; i++) { const s = cyl(g, m, r * .07, r * 2, 0, 0, 0, 'y', undefined, 8); s.rotation.z = i * Math.PI / 3; } cyl(g, m, r * .2, r * .3, 0, 0, 0, 'z'); p.add(g); return g; }
const AX = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) }, WD = { up: V(0, 1, 0), z: V(0, 0, 1), x: V(1, 0, 0) };
// клиновая задвижка; along — ось трубы, wheel — куда смотрит штурвал, fix — игрок её не трогает
export function valve(p, x, y, z, { r = .13, along = 'x', wheel = 'z', s = 1, mat = M.red, fix = 0, name = '' } = {}) {
  const G = new THREE.Group(); G.position.set(x, y, z); p.add(G); const d = AX[along]; VALVES.push({ p: wp(p, [x, y, z]), along, r, name, fix });
  cyl(G, mat, r * 1.25, r * 3, 0, 0, 0, along); flange(G, d.clone().multiplyScalar(r * 1.7), d, r); flange(G, d.clone().multiplyScalar(-r * 1.7), d, r);
  const w = WD[wheel].clone().multiplyScalar(s), B = new THREE.Group(); G.add(B); B.quaternion.setFromUnitVectors(V(0, 0, 1), w);
  box(B, mat, r * 2, r * 2.4, r * 1.6, 0, 0, r * 1.4, .02); cyl(B, M.steel, r * .95, .05, 0, 0, r * 2.3, 'z'); cyl(B, M.chrome, r * .14, r * 2.8, 0, 0, r * 3.4, 'z', undefined, 10);
  const hw = handwheel(B, fix ? M.red : M.dy.red, Math.max(.1, r * 1.55), fix); hw.position.z = r * 4.4;
  return { wheel: hw, p: V(x, y, z).addScaledVector(w, r * 4.4) };
}
// кран малого диаметра: дренаж, сброс, перемычка
function cock(p, x, y, z, { along = 'y', wheel = 'z', s = 1, r = .035, name = '', fix = 0 } = {}) {
  VALVES.push({ p: wp(p, [x, y, z]), along, r, name, fix }); cyl(p, M.steel, r * 1.9, r * 3.4, x, y, z, along, undefined, 12); for (const q of [-1, 1]) { const o = AX[along].clone().multiplyScalar(q * r * 2); cyl(p, M.dark, r * 2.2, r * .7, x + o.x, y + o.y, z + o.z, along, undefined, 6); }
  const w = WD[wheel].clone().multiplyScalar(s), a = V(x, y, z), b = a.clone().addScaledVector(w, .13); bar(p, M.chrome, a, b, .014, 6); const h = handwheel(p, fix ? M.yellow : M.dy.yellow, .1, fix); h.position.copy(b); h.quaternion.setFromUnitVectors(V(0, 0, 1), w); return { wheel: h, p: b };
}
function check(p, x, y, z, r, along = 'x') { // обратный клапан: ход потока показан стрелкой
  const d = AX[along]; cyl(p, M.grey, r * 1.45, r * 1.7, x, y, z, along); for (const q of [-1, 1]) flange(p, V(x, y, z).addScaledVector(d, q * r * 1.15), d, r); if (along !== 'y') cyl(p, M.grey, r * .8, r * 1.1, x, y + r * 1.5, z); else cyl(p, M.grey, r * .8, r * 1.1, x, y, z - r * 1.5, 'z');
}
// регулирующий клапан с мембранным приводом
function control(p, x, y, z, r) {
  cyl(p, M.blue, r * 1.45, r * 2.6, x, y, z, 'x'); for (const q of [-1, 1]) flange(p, V(x + q * r * 1.6, y, z), AX.x, r); cyl(p, M.steel, r * .9, .1, x, y + r * 1.5, z); cyl(p, M.steel, .03, .6, x, y + .42, z); for (const q of [-.11, .11]) cyl(p, M.steel, .02, .5, x + q, y + .45, z);
  cyl(p, M.blue, .3, .14, x, y + .76, z, 'y', .27); ball(p, M.blue, .27, x, y + .83, z, 1, .4, 1); box(p, M.dark, .18, .22, .13, x + .24, y + .44, z, .02); bar(p, M.steel, V(x + .24, y + .54, z), V(x + .2, y + .8, z), .009, 6);
}
/* Узел регулирования: задвижка — клапан — задвижка, байпас вокруг них и дренаж с обеих сторон клапана.
   g: тройник t1, задвижка a, клапан c, задвижка b, тройник t2, байпас bx; dz — вынос байпаса; fix — без участия игрока */
function station(p, m, y, z, r, g, { dz = -.9, s = 1, fix = 0, act = control, br = r * .75, names = ['', '', ''] } = {}) {
  const a = valve(p, g.a, y, z, { r: r * .92, s, fix, name: names[0] }), b = valve(p, g.b, y, z, { r: r * .92, s, fix, name: names[1] }); act(p, g.c, y, z, r * .9);
  pipe(p, m, [[g.t1, y, z], [g.t1, y, z + dz], [g.t2, y, z + dz], [g.t2, y, z]], br); const by = valve(p, g.bx, y, z + dz, { r: br, wheel: 'up', fix, name: names[2] });
  const q = z + .27 * s, l = (g.a + g.c) / 2, k = (g.b + g.c) / 2; pipe(p, M.steel, [[l, y, z], [l, .5, z], [k, .5, z], [k, y, z]], .032); pipe(p, M.steel, [[g.c, .5, z], [g.c, .5, q], [g.c, .05, q]], .032); const dr = cock(p, g.c, .5, z + .15 * s, { along: 'z', wheel: 'up', fix, name: 'дренаж узла' });
  return { a, b, by, dr };
}
// предохранительный клапан под отсекающей задвижкой, опломбированной открытой; выход уходит на факел
function psv(p, x, y, z, dir) {
  pipe(p, M.yellow, [[x, y, z], [x, y + .95, z]], .055, 1); valve(p, x, y + .4, z, { r: .055, along: 'y', wheel: 'z', s: 1, fix: 1, name: 'под СППК' }); cyl(p, M.red, .09, .24, x, y + .98, z); cyl(p, M.red, .07, .42, x, y + 1.28, z, 'y', .055); cyl(p, M.steel, .035, .12, x, y + 1.54, z);
  flange(p, V(x, y + 1.0, z).addScaledVector(dir, .16), dir, .06); return [x + dir.x * .1, y + 1.0, z + dir.z * .1];
}
// опора: бетонный блок, а под высокой трубой ещё и стойка с ложементом
function stand(p, x, y, z, r) {
  SUPS.push(wp(p, [x, y, z])); const b = y - r; if (b < .32) { box(p, M.concrete, .5, Math.max(.08, b), .5, x, b / 2, z); return; }
  box(p, M.concrete, .42, .24, .42, x, .12, z); box(p, M.steel, .1, b - .2, .1, x, b / 2 + .08, z); box(p, M.steel, .3, .03, .3, x, b - .015, z); for (const s of [-1, 1]) box(p, M.steel, .3, .07, .03, x, b + .03, z + s * r * .8);
}
// эстакада: стойки сами обходят дороги, поэтому пролёт над проездом остаётся чистым
const onRoad = (x, z) => ROADS.some(r => segDist(x, z, r) < r[4] / 2 + .45);
function rack(p, m, pts, r, o = {}) {
  pipe(p, m, pts, r, 0, o); for (let i = 0; i < pts.length - 1; i++) {
    const a = V(...pts[i]), b = V(...pts[i + 1]), L = a.distanceTo(b); if (Math.abs(a.y - b.y) > .6 || a.y < 2 || L < 1.6) continue; const n = Math.max(1, Math.ceil(L / 6.5));
    for (let k = o.from ?? 0; k <= n; k++) { let q = a.clone().lerp(b, k / n); for (let d = .5; onRoad(p.position.x + q.x, p.position.z + q.z) && d < 4; d += .5) { const u = a.clone().lerp(b, Math.max(0, k / n - d / L)); q = onRoad(p.position.x + u.x, p.position.z + u.z) ? a.clone().lerp(b, Math.min(1, k / n + d / L)) : u; }
      if (o.skip?.some(([x, z, w]) => Math.hypot(q.x - x, q.z - z) < w)) continue; const w = wp(p, [q.x, q.y, q.z]); if (SUPS.some(s => Math.hypot(s[0] - w[0], s[2] - w[2]) < 1.1 && Math.abs(s[1] - w[1]) < .4)) continue; SUPS.push(w); const y = q.y - r;
      const al = Math.abs(a.x - b.x) > Math.abs(a.z - b.z); box(p, M.steel, .17, y - .2, .17, q.x, y / 2 + .06, q.z); box(p, M.steel, al ? .16 : .9, .12, al ? .9 : .16, q.x, y - .06, q.z); box(p, M.concrete, .6, .3, .6, q.x, .1, q.z); colliders.push({ x: w[0], z: w[2], r: .28, h: 4 }); }
  }
}
// опознавательный столбик подземной линии
function mark(p, x, z, text, ry = 0) { cyl(p, M.yellow, .04, 1.15, x, .575, z, 'y', undefined, 8); sign(p, text, x + Math.sin(ry) * .05, 1.1, z + Math.cos(ry) * .05, .62, .26, '#e0b514', '#111', ry); colliders.push({ x: p.position.x + x, z: p.position.z + z, r: .08, h: 1.2 }); }
const DN = V(0, 0, -1);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LITE ? 2 : 8; return t; }
export function sign(p, text, x, y, z, w = 1.1, h = .42, bg = '#e9e7df', fg = '#1a1a1a', ry = 0) {
  const q = LITE ? .55 : 1, t = canvasTex(Math.round(Math.min(2048, Math.max(256, Math.round(180 * w / h))) * q), Math.round(180 * q), (g, W, H) => { g.scale(q, q); W /= q; H /= q;
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(9, 9, W - 18, H - 18);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = text.split('\n'); let fs = Math.min(H * .72 / L.length, 140);
    g.font = `700 ${fs}px "Sofia Sans Condensed",Arial Narrow,Arial`; const mw = Math.max(...L.map(l => g.measureText(l).width)); if (mw > W - 60) { fs *= (W - 60) / mw; g.font = `700 ${fs}px "Sofia Sans Condensed",Arial Narrow,Arial`; }
    L.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (L.length - 1) / 2) * fs * 1.08));
    g.globalAlpha = .13; g.fillStyle = '#5a3a1c'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 4, 20 + Math.random() * 90);
  });
  const o = dyn(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .5 }))); o.userData.sg = 1; o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = !LITE; p.add(o); const k = add(p, new THREE.PlaneGeometry(w, h), M.grey, x - Math.sin(ry) * .004, y, z - Math.cos(ry) * .004); k.rotation.y = ry + Math.PI; k.castShadow = false; /* обратная сторона щита: чистый металл, а не зеркальная надпись */ return o;
}
export function gauge(p, x, y, z, ry = 0, r = .14) { // манометр со стрелкой
  const G = dyn(new THREE.Group()); G.position.set(x, y, z); G.rotation.y = ry; p.add(G);
  cyl(G, M.dy.steel, r * 1.12, .07, 0, 0, -.036, 'z');
  T.dial ??= canvasTex(256, 256, g => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.lineWidth = 12; for (const [a, b, c] of [[.75, 1.65, '#8a8a8a'], [1.65, 2.05, '#2e8b4a'], [2.05, 2.25, '#c4281b']]) { g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 104, a * Math.PI, b * Math.PI); g.stroke(); } g.strokeStyle = '#111'; g.lineWidth = 4; for (let i = 0; i <= 10; i++) { const a = (.75 + i * .15) * Math.PI; g.beginPath(); g.moveTo(Math.cos(a) * 78, Math.sin(a) * 78); g.lineTo(Math.cos(a) * 96, Math.sin(a) * 96); g.stroke(); } g.fillStyle = '#111'; g.font = '700 30px Arial'; g.textAlign = 'center'; g.fillText('МПа', 0, 62); });
  const f = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshStandardMaterial({ map: T.dial, roughness: .25 })); f.position.z = .003; G.add(f);
  const n = new THREE.Group(); n.userData.part = 1; n.position.z = .012; G.add(n); const nb = new THREE.Mesh(new THREE.BoxGeometry(r * .07, r * .85, .004), new THREE.MeshBasicMaterial({ color: 0x15110f })); nb.position.y = r * .34; n.add(nb);
  n.userData.set = v => { n.rotation.z = Math.PI * .75 - v * 1.5 * Math.PI; }; n.userData.set(.7); return n;
}
export function panel(p, x, y, z, text, ry = 0) { // шкаф управления с лампами и местом под замок
  const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; p.add(G);
  for (const s of [-.36, .36]) box(G, M.steel, .07, y, .07, s, y / 2, -.1);
  box(G, M.grey, .95, 1.25, .38, 0, y + .15, 0, .03); box(G, M.white, .82, 1.1, .03, 0, y + .15, .2, .012); box(G, M.dark, 1.1, .05, .56, 0, y + .82, .04);
  const D = dyn(new THREE.Group()); G.add(D);
  const lamp = c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(.12), emissive: c, emissiveIntensity: 0, roughness: .3 });
  const g = lamp(0x1fd05a), r = lamp(0xff2a18); ball(D, g, .045, -.2, y + .5, .23); ball(D, r, .045, 0, y + .5, .23);
  const sw = new THREE.Group(); sw.userData.part = 1; sw.position.set(.12, y + .12, .24); D.add(sw); box(sw, M.dy.red, .06, .26, .05, 0, .06, 0, .015); cyl(D, M.dy.dark, .1, .03, .12, y + .12, .22, 'z');
  const lock = new THREE.Group(); lock.userData.part = 1; lock.position.set(.12, y - .1, .27); D.add(lock); box(lock, M.dy.red, .12, .1, .05, 0, 0, 0, .012); const sh = add(lock, new THREE.TorusGeometry(.04, .011, 8, 16, Math.PI), M.dy.steel, 0, .05, 0); sh.rotation.z = 0; box(lock, M.dy.yellow, .13, .18, .008, .02, -.16, .01); lock.visible = false;
  sign(G, text, 0, y + .32, .218, .62, .16);
  const c = Math.cos(ry), s = Math.sin(ry);
  colliders.push({ x: p.position.x + x, z: p.position.z + z, r: .5, h: 2.2 });
  return { p: V(x + s * .24, y + .12, z + c * .24), g, r, sw, lock };
}
function rail(p, pts, y = 0, h = 1.1) { for (let i = 0; i < pts.length - 1; i++) { const a = V(pts[i][0], y, pts[i][1]), b = V(pts[i + 1][0], y, pts[i + 1][1]), n = Math.max(1, Math.round(a.distanceTo(b) / 1.6)); for (let k = 0; k <= n; k++) { const q = a.clone().lerp(b, k / n); bar(p, M.yellow, q, q.clone().setY(y + h), .024); } for (const k of [h, h * .55]) bar(p, M.yellow, a.clone().setY(y + k), b.clone().setY(y + k), .022); } }
export function lattice(p, m, x, z, w0, w1, h, step, r = .06) {
  const c = (y, i) => { const w = THREE.MathUtils.lerp(w0, w1, y / h) / 2; return V(x + [-w, w, w, -w][i], y, z + [-w, -w, w, w][i]); };
  for (let y = 0; y < h - .01; y += step) for (let i = 0; i < 4; i++) { const t = Math.min(h, y + step), j = (i + 1) % 4; bar(p, m, c(y, i), c(t, i), r, 6); bar(p, m, c(y, i), c(t, j), r * .6, 5); bar(p, m, c(t, i), c(t, j), r * .6, 5); }
}
/* Лестницы резервуаров: высота ступени по углу и границы прохода между стенкой и перилами */
export const climbs = [], roofH = d => 8.87 + .8 * (1 - Math.min(1, d / 7.05)); const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
export function stairAt(x, z) { for (const c of climbs) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d > 8.4) continue; const a = Math.atan2(dz, dx), k = wrapA(a - c.a0) / c.da; return { c, d, dx, dz, k, h: k > -.6 && k < c.n + 6 ? c.h0 + Math.min(c.n, Math.max(0, Math.ceil(k))) * .2 : null, gate: Math.abs(wrapA(a - c.end)) < .15 }; } return null; }
export const floors = [];       // бетонные площадки, на которые можно встать
const pad = (p, w, d, x = 0, z = 0, h = .14) => { floors.push({ x0: p.position.x + x - w / 2, x1: p.position.x + x + w / 2, z0: p.position.z + z - d / 2, z1: p.position.z + z + d / 2, h }); return box(p, M.concrete, w, h, d, x, h / 2, z, .04); };
const solid = (g, x0, x1, z0, z1, h) => colliders.push({ x0: g.position.x + x0, x1: g.position.x + x1, z0: g.position.z + z0, z1: g.position.z + z1, h });
const round = (g, x, z, r, h) => colliders.push({ x: g.position.x + x, z: g.position.z + z, r, h });
function corrugated(p, m, w, h, x, y, z, ry = 0, rx = 0) { // профнастил
  const n = Math.round(w / .1), g = new THREE.PlaneGeometry(w, h, n * 2, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, [0, 0, .045, .045][(i % (n * 2 + 1)) % 4]);
  const G = g.toNonIndexed(); G.computeVertexNormals(); const o = add(p, G, m, x, y, z); o.rotation.set(rx, ry, 0); return o;
}

function machine(kind, id, name, x, z, r) { const g = new THREE.Group(); g.position.set(x, 0, z); const m = { kind, id, name, g, x, z, r, points: {}, anim: () => { }, vis: {} }; machines.push(m); m.pt = (k, type, label, p, extra = {}) => { m.points[k] = { k, type, label, p: p.clone().add(V(x, 0, z)), m, ...extra }; }; return m; }

/* ---------- станок-качалка ---------- */
function pumpjack(id, x, z) {
  const m = machine('well', id, 'Станок-качалка ' + id, x, z, 7), g = m.g, Y = M.yellow;
  pad(g, 10.6, 3.6, 1, 0, .22); pad(g, 2.6, 6.9, -4.7, 1.9, .16);
  for (const s of [-.75, .75]) beam(g, M.dark, V(-1.9, .42, s), V(6.1, .42, s), .22, .36);
  for (const a of [-1.6, .6, 2.4, 4.2, 5.9]) box(g, M.dark, .16, .2, 1.7, a, .4, 0);
  const top = V(0, 5.35, 0); for (const s of [-1, 1]) { beam(g, Y, V(-1.35, .6, s * .95), V(-.12, 5.3, s * .22), .17, .2); beam(g, Y, V(1.25, .6, s * .95), V(.12, 5.3, s * .22), .17, .2); for (const y of [1.6, 2.9, 4.1]) { const k = (y - .6) / 4.7, a = THREE.MathUtils.lerp(-1.35, -.12, k), b = THREE.MathUtils.lerp(1.25, .12, k), q = s * THREE.MathUtils.lerp(.95, .22, k); bar(g, Y, V(a, y, q), V(b, y, q), .045); bar(g, Y, V(a, y, -q), V(a, y, q), .04); } }
  box(g, Y, .75, .1, .75, 0, 5.33, 0); for (let i = 0; i < 12; i++) bar(g, M.steel, V(-1.42 + i * .098, .95 + i * .37, -.18), V(-1.42 + i * .098, .95 + i * .37, .18), .014, 6);
  for (const s of [-.4, .4]) box(g, M.dark, .34, .3, .14, 0, 5.52, s, .04);
  // редуктор и двигатель
  box(g, M.green, 1.35, 1.25, .95, 3.2, 1.75, 0, .1); cyl(g, M.green, .66, .95, 3.2, 2.15, 0, 'z'); box(g, M.dark, 1.7, .55, 1.15, 3.2, .88, 0, .04); for (let i = 0; i < 8; i++) cyl(g, M.dark, .03, 1.02, 3.2 + Math.cos(i * .785) * .58, 2.15 + Math.sin(i * .785) * .58, 0, 'z', undefined, 6);
  box(g, M.dark, 1.2, .3, 1, 5.25, .75, .1, .03); cyl(g, M.blue, .33, .85, 5.25, 1.25, .15, 'z'); for (let i = 0; i < 16; i++) { const a = i * .3927, f = box(g, M.blue, .05, .015, .74, 5.25 + Math.cos(a) * .35, 1.25 + Math.sin(a) * .35, .15); f.rotation.z = a; } box(g, M.blue, .3, .22, .3, 5.25, 1.62, .15, .03); cyl(g, M.dark, .34, .1, 5.25, 1.25, .62, 'z');
  // тормоз: рычаг у рамы, тяга к барабану редуктора
  box(g, M.dark, .3, .5, .3, 6.3, .55, .5, .02); bar(g, M.steel, V(6.3, .72, .62), V(3.9, 1.3, .62), .018, 6); const brk = dyn(new THREE.Group()); brk.position.set(6.3, .75, .5); g.add(brk); bar(brk, M.dy.red, V(0, 0, 0), V(0, .62, 0), .022, 8); ball(brk, M.dy.dark, .045, 0, .64, 0); m.vis.brake = brk;
  // устье снизу вверх: трубная головка, превентор, тройник выкида, сальник. Плашки превентора отсекают скважину и от сальника, и от выкида
  const Y0 = 1.3; cyl(g, M.steel, .3, .5, -4.6, .4, 0); flange(g, V(-4.6, .68, 0), V(0, 1, 0), .2); cyl(g, M.red, .19, .26, -4.6, .86, 0); flange(g, V(-4.6, 1.03, 0), V(0, 1, 0), .15); cyl(g, M.red, .17, .4, -4.6, Y0, 0); cyl(g, M.steel, .13, .16, -4.6, 1.56, 0); cyl(g, M.dark, .17, .1, -4.6, 1.68, 0);
  for (const s of [-1, 1]) { cyl(g, M.red, .085, .34, -4.6 + s * .28, .86, 0, 'x'); cyl(g, M.chrome, .02, .3, -4.6 + s * .52, .86, 0, 'x', undefined, 8); } const bw = handwheel(g, M.dy.red, .13); bw.position.set(-3.95, .86, 0); bw.rotation.y = Math.PI / 2; const bw2 = handwheel(g, M.red, .13, 1); bw2.position.set(-5.25, .86, 0); bw2.rotation.y = Math.PI / 2;
  pipe(g, M.steel, [[-4.6, Y0, 0], [-4.6, Y0, 4.65], [-4.6, -.2, 4.65]], .075); const v1 = valve(g, -4.6, Y0, .85, { r: .09, along: 'z', wheel: 'x', name: 'у устья' }), v2 = valve(g, -4.6, Y0, 3.45, { r: .09, along: 'z', wheel: 'x', name: 'линейная' }); check(g, -4.6, Y0, 4.02, .08, 'z');
  // перемычка соединяет линию по обе стороны возможной пробки, слив общий
  pipe(g, M.steel, [[-4.6, Y0, 1.4], [-4.6, Y0 + .36, 1.4], [-4.6, Y0 + .36, 2.95], [-4.6, Y0, 2.95]], .028); const eq = cock(g, -4.6, Y0 + .36, 1.85, { along: 'z', wheel: 'x', r: .03, name: 'перемычка' }); pipe(g, M.steel, [[-4.6, Y0 + .36, 2.5], [-5.0, Y0 + .36, 2.5], [-5.0, .3, 2.5]], .028); const dr = cock(g, -4.82, Y0 + .36, 2.5, { along: 'x', wheel: 'up', r: .03, name: 'слив перемычки' }); cyl(g, M.dark, .2, .42, -5.0, .36, 2.5); cyl(g, M.steel, .21, .03, -5.0, .58, 2.5);
  pipe(g, M.steel, [[-4.6, Y0, 0], [-4.6, Y0, -.95], [-4.6, .3, -.95]], .035); const bl = cock(g, -4.6, Y0, -.55, { along: 'z', wheel: 'up', name: 'спускной кран устья' }); cyl(g, M.dark, .2, .42, -4.6, .36, -.95); cyl(g, M.steel, .21, .03, -4.6, .58, -.95);
  pipe(g, M.steel, [[-4.6, .42, 0], [-5.55, .42, 0], [-5.55, .42, 4.65], [-4.6, .42, 4.65]], .045); valve(g, -5.55, .42, .75, { r: .045, along: 'z', wheel: 'up', fix: 1, name: 'затрубная' }); check(g, -5.55, .42, 2, .05, 'z'); // газ из затрубья через обратный клапан уходит в ту же линию
  stand(g, -4.6, Y0, 2.2, .075); stand(g, -5.55, .42, 3.2, .045); sign(g, 'к БГ-1', -4.6, Y0 + .3, 4.66, .5, .2, '#e9e7df', '#111', 0); bar(g, M.steel, V(-4.6, Y0, 4.6), V(-4.6, Y0 + .22, 4.64), .012, 5);
  m.vis.gauge = gauge(g, -4.4, 1.72, .42, Math.PI / 2, .11); bar(g, M.steel, V(-4.6, Y0, .42), V(-4.44, 1.68, .42), .012);
  // подвижные части
  const B = dyn(new THREE.Group()); B.position.copy(top).setY(5.6); g.add(B);
  beam(B, M.dy.yellow, V(-3.7, .1, 0), V(3.4, .1, 0), .26, .5); cyl(B, M.dy.dark, .12, 1.05, 0, -.08, 0, 'z');
  const R = 4.42, hs = new THREE.Shape(); hs.absarc(0, 0, R, Math.PI * .905, Math.PI * 1.135); hs.lineTo(-3.55, -.6); hs.lineTo(-3.55, .55); const hg = new THREE.ExtrudeGeometry(hs, { depth: .34, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 20 }); hg.translate(0, 0, -.17); add(B, hg, M.dy.yellow);
  sign(B, id, 1.6, .12, .16, 1.5, .36, '#d99a12', '#1b1b1b'); sign(B, id, 1.6, .12, -.16, 1.5, .36, '#d99a12', '#1b1b1b', Math.PI); box(B, M.dy.yellow, .3, .25, 2.3, 3.2, -.08, 0, .03);
  const C = dyn(new THREE.Group()); C.position.set(3.2, 2.15, 0); g.add(C); cyl(C, M.dy.steel, .11, 2.2, 0, 0, 0, 'z');
  for (const s of [-.92, .92]) { box(C, M.dy.yellow, 1.95, .34, .13, -.42, 0, s, .03); const w = new THREE.Shape(); w.absarc(-.95, 0, .72, Math.PI * .32, Math.PI * 1.68); w.lineTo(-.35, -.3); w.lineTo(-.35, .3); const wg = new THREE.ExtrudeGeometry(w, { depth: .2, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }); wg.translate(0, 0, s > 0 ? s + .06 : s - .26); add(C, wg, M.dy.dark); }
  // кривошип: палец на +x, противовес на −x
  const pit = [-1.12, 1.12].map(s => { const o = dyn(box(g, M.dy.yellow, .13, 1, .1, 0, 0, s)); return o; });
  for (const s of [-1, 1]) cyl(C, M.dy.steel, .075, .3, .52, 0, s * 1.02, 'z');
  const br = [-.1, .1].map(s => { const o = dyn(cyl(g, M.dy.steel, .014, 1, 0, 0, s, 'y', undefined, 6)); return o; }), car = dyn(box(g, M.dy.dark, .18, .12, .42, -4.6, 3, 0, .02)), rod = dyn(cyl(g, M.chrome, .028, 1, -4.6, 2, 0, 'y', undefined, 12));
  const P1 = dyn(new THREE.Group()), P2 = dyn(new THREE.Group()); P1.position.set(3.2, 2.15, -.72); P2.position.set(5.25, 1.25, -.72); g.add(P1, P2);
  for (const [P, r] of [[P1, .52], [P2, .17]]) { cyl(P, M.dy.steel, r, .16, 0, 0, 0, 'z'); for (let i = 0; i < 5; i++) { const s = box(P, M.dy.dark, r * 1.6, r * .16, .17, 0, 0, 0); s.rotation.z = i * Math.PI / 5; } }
  cyl(g, M.steel, .05, .8, 5.25, 1.25, -.4, 'z');
  const bs = new THREE.CatmullRomCurve3([[3.2 - .52, 2.15], [3.32, 1.62], [5.2, 1.07], [5.42, 1.25], [5.3, 1.42], [3.45, 2.62], [3.05, 2.65]].map(a => V(a[0], a[1], -.72)), true, 'catmullrom', .35), belt = dyn(add(g, new THREE.TubeGeometry(bs, 60, .045, 6, true), M.rubber)), broken = dyn(add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[3.5, 2.6], [4.1, 1.5], [4.3, .8], [4.8, .52], [5.2, .5], [5, .5]].map((a, i) => V(a[0], a[1], -.85 - i * .03))), 40, .045, 6), M.rubber)); broken.visible = false;
  // съёмное ограждение клиноремённой передачи: рама и решётка
  const gd = dyn(new THREE.Group()); g.add(gd); { const F = [[2.5, .95], [5.75, .75], [5.75, 1.75], [3.6, 2.95], [2.5, 2.95]]; for (const z of [-.6, -1.0]) for (let i = 0; i < 5; i++) { const a = F[i], b = F[(i + 1) % 5]; bar(gd, M.dy.yellow, V(a[0], a[1], z), V(b[0], b[1], z), .025, 6); } for (const a of F) bar(gd, M.dy.yellow, V(a[0], a[1], -.6), V(a[0], a[1], -1), .02, 6); for (let i = 1; i < 11; i++) { const x = 2.5 + i * .3, lo = .95 - (x - 2.5) * .0615, hi = x < 3.6 ? 2.95 : 2.95 - (x - 3.6) * .558; bar(gd, M.dy.yellow, V(x, lo, -1), V(x, hi, -1), .009, 4); } for (let y = 1.15; y < 2.9; y += .25) bar(gd, M.dy.yellow, V(2.5, y, -1), V(y < 1.75 ? 5.75 : 3.6 + (2.95 - y) / .558, y, -1), .009, 4); }
  Object.assign(m.vis, { belt, broken, guard: gd }); const pn = panel(g, 1.6, 1.15, 3.2, 'СУ ' + id, 0); m.vis.panel = pn;
  bar(g, M.dark, V(1.6, .1, 3), V(4.9, .1, .7), .035);
  // ограждение кривошипов с двух сторон; у ремня проём, закрытый съёмной решёткой
  rail(g, [[-2, -2.1], [2.3, -2.1], [2.3, -1.4]]); rail(g, [[5.9, -1.4], [5.9, -2.1], [6.6, -2.1]]); rail(g, [[.7, 1.45], [.7, 2.05], [4.35, 2.05], [4.35, 1.45]]);
  solid(g, -1.5, 6.2, -1.05, .95, 3); round(g, -4.6, 0, .34, 1.8); solid(g, -2, 2.35, -2.15, -2.05, 1.15); solid(g, 5.85, 6.6, -2.15, -2.05, 1.15); solid(g, .65, 4.4, 2, 2.1, 1.15); solid(g, -4.75, -4.45, .25, 4.75, 1.5); solid(g, -5.65, -5.4, 0, 4.75, .6); round(g, 6.3, .5, .2, .9); round(g, -4.6, -.95, .22, .6);
  m.vis.valves = { v1: v1.wheel, v2: v2.wheel, bop: bw, eq: eq.wheel };
  m.pt('line', 'comp', 'Выкидная линия', V(-4.52, 1.28, 2.28)); m.pt('panel', 'panel', 'Станция управления', pn.p); m.pt('belt', 'comp', 'Клиноремённая передача', V(4.5, 1.5, -1.0)); m.pt('guard', 'guard', 'Ограждение ремня', V(3.3, 1.7, -1.05)); m.pt('brake', 'brake', 'Тормоз станка', V(6.3, 1.3, .55)); m.pt('motor', 'comp', 'Электродвигатель', V(5.25, 1.35, .7)); m.pt('pack', 'comp', 'Устьевой сальник', V(-4.55, 1.72, .05)); m.pt('v1', 'valve', 'Задвижка у устья', v1.p); m.pt('v2', 'valve', 'Линейная задвижка', v2.p); m.pt('bop', 'valve', 'Превентор штока', V(-3.95, .86, 0)); m.pt('eq', 'valve', 'Перемычка', eq.p); m.pt('dr', 'bleed', 'Слив перемычки', dr.p); m.pt('bleed', 'bleed', 'Спускной кран устья', bl.p);
  m.src = V(x - 4.6, 1.75, z); let th = Math.random() * 6;
  m.anim = (dt, s) => {
    m.spd = THREE.MathUtils.damp(m.spd ?? 1, s.run && !s.lock && m.fault?.k !== 'belt' && s.power ? 1 : 0, s.brk ? 6 : 1.6, dt); th += dt * .95 * m.spd;
    C.rotation.z = -th; const px = 3.2 + Math.cos(-th) * .52, py = 2.15 + Math.sin(-th) * .52, f = Math.asin(Math.sin(-th) * .52 / 3.2); B.rotation.z = f;
    const tx = Math.cos(f) * 3.2, ty = 5.52 + Math.sin(f) * 3.2; for (const o of pit) { o.position.x = (px + tx) / 2; o.position.y = (py + ty) / 2; o.scale.y = Math.hypot(tx - px, ty - py); o.rotation.z = -Math.atan2(tx - px, ty - py); }
    const hy = 5.6 - f * R * 1.0, cy = 3.1 - f * R; for (const o of br) { o.position.set(-4.44, (hy + cy) / 2, o.position.z); o.scale.y = hy - cy; } car.position.set(-4.5, cy, 0); rod.position.y = (cy + .1 + 1.4) / 2; rod.scale.y = cy + .1 - 1.4;
    P1.rotation.z -= dt * 5 * m.spd; P2.rotation.z -= dt * 15 * (m.fault?.k === 'belt' && s.run && !s.lock ? 1 : m.spd); belt.visible = !(broken.visible = m.fault?.k === 'belt' && !s.fixed);
    brk.rotation.z = THREE.MathUtils.damp(brk.rotation.z, s.brk ? .75 : -.35, 8, dt); const off = s.grd === 0; gd.position.set(off ? .3 : 0, off ? -.72 : 0, off ? -.9 : 0); gd.rotation.x = off ? .28 : 0;
  };
  return m;
}
/* ---------- насос ---------- */
function pump(id, x, z) {
  const m = machine('pump', id, 'Насос внешней перекачки ' + id, x, z, 4.5), g = m.g;
  pad(g, 7.6, 3, -.2, 0, .3); box(g, M.dark, 4.8, .25, 1.3, 0, .42, 0, .03);
  cyl(g, M.blue, .56, .62, -1.3, 1.15, 0, 'x'); cyl(g, M.blue, .4, .3, -1.68, 1.15, 0, 'x'); box(g, M.blue, .9, .5, .7, -1.3, .75, 0, .05); for (let i = 0; i < 12; i++) cyl(g, M.dark, .028, .68, -1.3, 1.15 + Math.sin(i * .5236) * .5, Math.cos(i * .5236) * .5, 'x', undefined, 6);
  cyl(g, M.steel, .2, .34, -.82, 1.15, 0, 'x'); box(g, M.green, .55, .42, .5, -.35, 1.12, 0, .07); box(g, M.dark, .5, .4, .4, -.35, .75, 0, .03);
  const sh = dyn(new THREE.Group()); sh.position.set(.25, 1.15, 0); g.add(sh); cyl(sh, M.dy.steel, .05, 1.1, 0, 0, 0, 'x'); cyl(sh, M.dy.red, .17, .24, .1, 0, 0, 'x'); for (let i = 0; i < 6; i++) cyl(sh, M.dy.dark, .02, .28, .1, Math.cos(i * 1.047) * .13, Math.sin(i * 1.047) * .13, 'x', undefined, 6);
  // съёмный кожух муфты
  const gd = dyn(new THREE.Group()); g.add(gd); gd.position.set(.33, 1.15, 0); const gh = add(gd, new THREE.CylinderGeometry(.26, .26, .62, LITE ? 12 : 24, 1, true, Math.PI * .5, Math.PI), M.dy.yellow); gh.material = M.dy.yellow2; gh.rotation.set(0, 0, Math.PI / 2); for (const s of [-1, 1]) box(gd, M.dy.yellow, .62, .62, .02, 0, -.3, s * .26);
  cyl(g, M.blue, .46, 1.35, 1.4, 1.15, 0, 'x'); for (let i = 0; i < 20; i++) { const a = i * .314, f = box(g, M.blue, 1.15, .015, .06, 1.35, 1.15 + Math.sin(a) * .48, Math.cos(a) * .48); f.rotation.x = -a; } cyl(g, M.dark, .47, .2, 2.12, 1.15, 0, 'x'); box(g, M.blue, .42, .34, .3, 1.3, 1.72, 0, .03); box(g, M.dark, 1.1, .3, .9, 1.4, .62, 0, .03);
  // приём: коллектор — задвижка — фильтр — насос; выкид: насос — обратный клапан — задвижка — коллектор
  pipe(g, M.green, [[-3.7, .6, -1.95], [-3.7, 1.15, -1.95], [-3.7, 1.15, 0], [-1.75, 1.15, 0]], .17); const vi = valve(g, -3.0, 1.15, 0, { r: .16, name: 'приём ' + id }); cyl(g, M.grey, .23, .34, -2.32, 1.15, 0, 'x'); bar(g, M.grey, V(-2.3, 1.1, 0), V(-2.12, .72, .12), .12, 14); flange(g, V(-2.1, .7, .13), V(.42, -.88, .28).normalize(), .09); stand(g, -3.7, 1.15, -.9, .17);
  pipe(g, M.green, [[-1.3, 1.6, 0], [-1.3, 3.7, 0]], .14); flange(g, V(-1.3, 1.74, 0), AX.y, .14); check(g, -1.3, 1.99, 0, .14, 'y'); const vo = valve(g, -1.3, 2.52, 0, { r: .14, along: 'y', wheel: 'z', name: 'выкид ' + id });
  pipe(g, M.steel, [[-1.6, .72, .2], [-1.6, .72, .72], [-1.6, -.2, .72]], .03); const bl = cock(g, -1.6, .72, .5, { along: 'z', wheel: 'up', name: 'дренаж ' + id });
  m.vis.gauge = gauge(g, -.98, 1.95, .24, 0, .11); bar(g, M.steel, V(-1.25, 1.68, .1), V(-1.0, 1.86, .2), .012); sign(g, id, 1.35, 1.2, .5, .7, .28);
  const pn = panel(g, 3.0, 1.1, .9, 'ЩУ ' + id, 0); m.vis.panel = pn; solid(g, -2.1, 2.3, -.6, .6, 1.7); solid(g, -3.9, -2, -.2, .2, 1.35); solid(g, -3.9, -3.5, -1.95, .2, 1.35); m.vis.valves = { vin: vi.wheel, vout: vo.wheel }; m.vis.guard = gd;
  m.pt('panel', 'panel', 'Щит насоса', pn.p); m.pt('vin', 'valve', 'Задвижка на приёме', vi.p); m.pt('vout', 'valve', 'Задвижка на выкиде', vo.p); m.pt('pi', 'read', 'Манометр на выкиде', V(-.98, 1.95, .26)); m.pt('bleed', 'bleed', 'Дренажный кран', bl.p); m.pt('seal', 'comp', 'Торцевое уплотнение', V(-.86, 1.15, .25)); m.pt('bear', 'comp', 'Подшипниковый узел', V(-.34, 1.3, .3)); m.pt('guard', 'guard', 'Кожух муфты', V(.42, 1.15, .3));
  m.src = V(x - .8, 1.2, z + .15);
  m.anim = (dt, s, t) => { m.spd = THREE.MathUtils.damp(m.spd ?? 1, s.run && !s.lock && s.power ? 1 : 0, 1.5, dt); sh.rotation.x += dt * 24 * m.spd; if (m.fault?.k === 'bear' && !s.fixed) sh.position.y = 1.15 + Math.sin(t * 70) * .012 * m.spd; const off = s.grd === 0; gd.position.set(off ? .9 : .33, off ? .9 : 1.15, off ? .95 : 0); };
  return m;
}
/* ---------- сепаратор с входной гребёнкой, узлами регулирования нефти и газа, СППК, азотом ---------- */
function separator(id, x, z) {
  const main = id === 'С-1', m = machine('sep', id, 'Нефтегазовый сепаратор ' + id, x, z, 7.5), g = m.g, W = M.white, Gr = M.green, Ye = M.yellow;
  pad(g, 13.6, 8, .4, .05, .2); if (main) pad(g, 7.6, 6, -10.4, 0, .16); else pad(g, 3.2, 2.4, -8, -1.6, .16); for (const s of [-2.6, 2.6]) { box(g, M.concrete, .7, 1.1, 2, s, .7, 0, .03); box(g, M.dark, .35, .7, 1.8, s, 1.45, 0, .02); }
  cyl(g, M.shell, 1.25, 7.4, 0, 2.65, 0, 'x', undefined, 48); for (const s of [-1, 1]) ball(g, W, 1.25, s * 3.7, 2.65, 0, .5, 1, 1); for (const s of [-3.7, -1.2, 1.2, 3.7]) cyl(g, M.grey, 1.265, .05, s, 2.65, 0, 'x', undefined, 48);
  // вход: три скважины → гребёнка БГ-1 → входная задвижка → штуцер сверху; второй конец гребёнки идёт в аварийную ёмкость
  flange(g, V(-3, 3.97, 0), AX.y, .17); let ve, vi; if (main) {
    pipe(g, Gr, [[-13.8, -.2, -1.6], [-13.8, .9, -1.6], [-5.4, .9, -1.6], [-5.4, 4.6, -1.6], [-3, 4.6, -1.6], [-3, 4.6, 0], [-3, 3.7, 0]], .17);
    ve = valve(g, -13.05, .9, -1.6, { r: .15, name: 'в ЕА-1' }); vi = valve(g, -6.7, .9, -1.6, { r: .16, name: 'вход ' + id });
    [-11.9, -10.5, -9.1].forEach((q, i) => { pipe(g, M.steel, [[q, -.2, 2.4], [q, .9, 2.4], [q, .9, -1.6]], .09); valve(g, q, .9, 1.2, { r: .09, along: 'z', wheel: 'up', fix: 1, name: 'СК-' + (i + 1) + ' на гребёнке' }); check(g, q, .9, .2, .09, 'z'); stand(g, q, .9, -.5, .09); sign(g, 'СК-' + (i + 1), q, 1.3, 2.45, .5, .22, '#e9e7df', '#111'); bar(g, M.steel, V(q, .95, 2.36), V(q, 1.2, 2.43), .012, 5); solid(g, q - .13, q + .13, -1.6, 2.55, 1.1); });
    for (const q of [-12.4, -9.8, -7.9]) stand(g, q, .9, -1.6, .17); sign(g, 'БГ-1, гребёнка', -8.6, 1.42, -1.55, 1.1, .24, '#e9e7df', '#111'); bar(g, M.steel, V(-8.6, .9, -1.6), V(-8.6, 1.34, -1.58), .014, 5); sign(g, 'в аварийную ёмкость ЕА-1', -13.05, 1.75, -1.5, 1.3, .24, '#e9e7df', '#111'); bar(g, M.steel, V(-13.6, .9, -1.6), V(-13.4, 1.64, -1.53), .014, 5);
    // отвод гребёнки на резервный сепаратор С-2
    rack(g, Gr, [[-7.4, .9, -1.6], [-7.4, 3.3, -1.6], [-7.4, 3.3, -5.2], [-3.2, 3.3, -5.2], [-3.2, 3.3, -21.6]], .15, { from: 1 }); sign(g, 'на С-2', -7.4, 2.35, -1.42, .7, .22, '#e9e7df', '#111');
  } else { pipe(g, Gr, [[-9.2, 3.3, -1.6], [-9.2, .9, -1.6], [-5.4, .9, -1.6], [-5.4, 4.6, -1.6], [-3, 4.6, -1.6], [-3, 4.6, 0], [-3, 3.7, 0]], .16); vi = valve(g, -7.2, .9, -1.6, { r: .16, name: 'вход ' + id }); stand(g, -8.3, .9, -1.6, .16); sign(g, 'с гребёнки БГ-1', -8.4, 1.42, -1.55, 1.1, .24, '#e9e7df', '#111'); bar(g, M.steel, V(-8.4, .9, -1.6), V(-8.4, 1.34, -1.58), .014, 5); }
  // нефть: коренная задвижка → узел регулятора уровня с байпасом → эстакада на печь П-1
  pipe(g, Gr, [[1.6, 1.6, 0], [1.6, 1, 0], [1.6, 1, 2.9], [8.5, 1, 2.9], [8.5, 1.9, 2.9]], .14); flange(g, V(1.6, 1.3, 0), AX.y, .14); const vo = valve(g, 1.6, 1, 1.5, { r: .13, along: 'z', wheel: 'x', s: -1, name: 'выход нефти ' + id });
  const L = station(g, Gr, 1, 2.9, .14, { t1: 2.2, a: 2.95, c: 4.05, b: 5.15, t2: 5.95, bx: 3.5 }, { dz: -.9, s: 1, br: .1, names: ['до регулятора', 'после регулятора', 'байпас регулятора'] }); for (const q of [2.45, 5.6]) stand(g, q, 1, 2.9, .14); stand(g, 7.5, 1, 2.9, .14); sign(g, 'нефть на печи', 7.3, 1.35, 2.95, .9, .22, '#e9e7df', '#111'); bar(g, M.steel, V(7.3, 1, 2.9), V(7.3, 1.26, 2.93), .012, 5);
  // газ: отключающая задвижка → регулятор давления с байпасом → компрессор К-1; до задвижки отвод на факел
  pipe(g, Ye, [[2.2, 3.7, 0], [2.2, 4.75, 0], [2.2, 4.75, -2.4], [2.2, 1.2, -2.4], [-5.5, 1.2, -2.4], ...(main ? [[-5.5, 4.4, -2.4], [-5.5, 4.4, -3.4]] : [[-5.5, 5.1, -2.4]])], .13); if (!main) rack(g, Ye, [[-5.5, 5.1, -2.4], [-5.5, 5.1, 15], [-11.5, 5.1, 15], [-11.5, 4.4, 15]], .13, { from: 1 }); flange(g, V(2.2, 3.97, 0), AX.y, .13); const vg = valve(g, 1.35, 1.2, -2.4, { r: .125, wheel: 'z', s: -1, name: 'выход газа ' + id });
  station(g, Ye, 1.2, -2.4, .12, { t1: .7, a: .05, c: -1, b: -2.05, t2: -2.75, bx: -.45 }, { dz: -.9, s: -1, br: .085, fix: 1, names: ['до регулятора давления', 'после регулятора давления', 'байпас регулятора давления'] }); for (const q of [.4, -2.5, -4.6]) stand(g, q, 1.2, -2.4, .13); sign(g, 'газ на К-1', -3.9, 1.55, -2.45, .9, .22, '#e9e7df', '#111', Math.PI); bar(g, M.steel, V(-3.9, 1.2, -2.4), V(-3.9, 1.46, -2.44), .012, 5);
  pipe(g, Ye, [[2.2, 1.95, -2.4], [3.5, 1.95, -2.4], [3.5, 5.32, -2.4]], .06); const bl = valve(g, 2.85, 1.95, -2.4, { r: .055, wheel: 'z', s: -1, mat: Ye, name: 'сброс на факел' });
  const o1 = psv(g, -1.3, 3.8, 0, DN), o2 = psv(g, -.4, 3.8, 0, DN); for (const o of [o1, o2]) pipe(g, Ye, [o, [o[0], o[1], -.8], [o[0], 5.35, -.8]], .06); pipe(g, Ye, [[-1.3, 5.35, -.8], [3.5, 5.35, -.8]], .075); bar(g, M.steel, V(1.1, 3.85, -.3), V(1.1, 5.3, -.8), .03, 6); rack(g, Ye, main ? [[3.5, 5.35, -.8], [3.5, 5.42, -14.6]] : [[3.5, 5.35, -2.4], [3.5, 5.34, 5.4]], .075, { from: 1, skip: main ? null : [[3.5, 1.5, 1.2]] });
  // подтоварная вода
  pipe(g, M.steel, [[-1.2, 1.6, 0], [-1.2, .85, 0], [-1.2, .85, 2.35], [-1.2, -.2, 2.35]], .075); valve(g, -1.2, .85, 1.75, { r: .075, along: 'z', wheel: 'x', s: -1, fix: 1, name: 'сброс воды' }); sign(g, 'вода на очистку', -1.2, 1.2, 2.4, .8, .22, '#e9e7df', '#111'); bar(g, M.steel, V(-1.2, .85, 2.3), V(-1.2, 1.12, 2.38), .012, 5);
  // уровнемер с отсекающими кранами
  for (const s of [-.12, .12]) cyl(g, M.steel, .02, 2, -.4 + s, 2.65, 1.34); box(g, M.steel, .34, .08, .14, -.4, 3.68, 1.34); box(g, M.steel, .34, .08, .14, -.4, 1.62, 1.34); for (const y of [1.72, 3.58]) { pipe(g, M.steel, [[-.4, y, .6], [-.4, y, 1.34]], .025); cock(g, -.4, y, 1.17, { along: 'z', wheel: 'x', r: .025, fix: 1, name: 'кран уровнемера' }); }
  const lv = dyn(new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 1, 12), new THREE.MeshStandardMaterial({ color: 0x2a1508, roughness: .1, emissive: 0x200c02 }))); lv.position.set(-.4, 2, 1.35); g.add(lv); const tube = dyn(new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.95, 12), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .25, roughness: .05 }))); tube.position.set(-.4, 2.65, 1.35); g.add(tube);
  sign(g, 'ВЗРЫВООПАСНО', 1.4, 2.65, 1.29, 1.7, .4, '#d8d4c8', '#a11710'); sign(g, id, -2.2, 2.85, 1.29, 1, .45);
  m.vis.gauge = gauge(g, -1.75, 2.05, 1.36, 0, .13); bar(g, M.steel, V(-1.75, 2.05, 1.05), V(-1.75, 2.05, 1.3), .014);
  // азотная рампа для продувки
  for (const q of [-.16, .16]) { cyl(g, M.dark, .115, 1.3, -3 + q, .88, 2.7); ball(g, M.dark, .115, -3 + q, 1.53, 2.7); cyl(g, M.yellow, .118, .05, -3 + q, 1.35, 2.7); cyl(g, M.steel, .03, .12, -3 + q, 1.68, 2.7); } box(g, M.steel, .7, .05, .05, -3, 1.1, 2.86); for (const q of [-.33, .33]) box(g, M.steel, .05, 1.2, .05, -3 + q, .78, 2.86); pipe(g, M.steel, [[-3.16, 1.7, 2.7], [-2.84, 1.7, 2.7], [-2.84, 1.7, 1.9], [-2.84, 1.95, 1.9], [-2.84, 1.95, .9]], .022); const n2 = cock(g, -2.84, 1.7, 2.3, { along: 'z', wheel: 'up', r: .025, name: 'азот' }); sign(g, 'АЗОТ', -3, .85, 2.9, .5, .2, '#15181a', '#e0b514');
  // люк в левом днище и подмости под него
  cyl(g, M.steel, .5, .12, -4.32, 2.4, 0, 'x'); for (let i = 0; i < 12; i++) cyl(g, M.dark, .028, .2, -4.32, 2.4 + Math.sin(i * .5236) * .43, Math.cos(i * .5236) * .43, 'x', undefined, 6); box(g, M.steel, 1.1, .05, 1.5, -5.05, .52, .45); for (const a of [-5.5, -4.6]) for (const b of [-.2, 1.1]) box(g, M.steel, .06, .34, .06, a, .33, b); solid(g, -5.6, -4.5, -.3, 1.2, .55);
  solid(g, -4.3, 4.3, -1.2, 1.2, 4); solid(g, 1.4, 8.7, 2.72, 3.08, 1.2); solid(g, 2.05, 6.1, 1.88, 2.12, 1.2); solid(g, 1.45, 1.75, 0, 2.9, 1.2); solid(g, main ? -13.95 : -9.4, -5.2, -1.8, -1.4, 1.1); round(g, -5.4, -1.6, .2, 5); solid(g, -5.7, 2.35, -2.56, -2.24, 1.4); solid(g, -2.9, .85, -3.4, -3.2, 1.4); round(g, 2.2, -2.4, .16, 5); round(g, 3.5, -2.4, .1, 5); round(g, 8.5, 2.9, .2, 4); solid(g, -3.4, -2.6, 2.5, 2.9, 1.7); solid(g, -1.3, -1.1, 1.2, 2.45, 1);
  m.vis.valves = { vin: vi.wheel, ...(main ? { ea: ve.wheel } : {}), vout: vo.wheel, gas: vg.wheel, lb1: L.a.wheel, lb2: L.b.wheel, byp: L.by.wheel };
  m.pt('vin', 'valve', 'Входная задвижка', vi.p); if (main) m.pt('ea', 'valve', 'Задвижка в ёмкость ЕА-1', ve.p); m.pt('vout', 'valve', 'Задвижка выхода нефти', vo.p); m.pt('gas', 'valve', 'Задвижка выхода газа', vg.p); m.pt('lb1', 'valve', 'Задвижка до регулятора', L.a.p); m.pt('lb2', 'valve', 'Задвижка после регулятора', L.b.p); m.pt('byp', 'valve', 'Байпас регулятора', L.by.p); m.pt('ldr', 'bleed', 'Дренаж узла регулятора', L.dr.p); m.pt('bleed', 'bleed', 'Сброс на факел', bl.p); m.pt('n2', 'purge', 'Азотная рампа', n2.p); m.pt('lcv', 'comp', 'Регулятор уровня', V(4.05, 1.75, 3.05)); m.pt('flange', 'comp', 'Фланец люка', V(-4.42, 2.15, .3)); m.pt('level', 'read', 'Уровнемер', V(-.4, 1.95, 1.4));
  m.src = V(x - 4.5, 2.4, z + .4); m.src2 = V(x + 4.05, 1.1, z + 3.05); m.anim = (dt, s) => { lv.scale.y = Math.max(.02, s.lvl * 1.9); lv.position.y = 1.7 + lv.scale.y / 2; };
  return m;
}
/* ---------- печь подогрева ---------- */
function heater(id, x, z) {
  const m = machine('heat', id, 'Печь подогрева ' + id, x, z, 6), g = m.g, Gr = M.green, Ye = M.yellow;
  pad(g, 11.6, 5.8, .2, .1, .2); for (const s of [-2, 2]) box(g, M.dark, .4, 1, 2, s, .7, 0, .02); cyl(g, M.silver, 1.2, 6, 0, 2.2, 0, 'x', undefined, 44); for (let i = -2; i <= 2; i++) cyl(g, M.steel, 1.215, .04, i * 1.4, 2.2, 0, 'x', undefined, 44); cyl(g, M.dark, 1.3, .12, 3.02, 2.2, 0, 'x', undefined, 44); cyl(g, M.dark, 1.3, .12, -3.02, 2.2, 0, 'x', undefined, 44);
  cyl(g, M.dark, .34, 7, -2.2, 6.6, 0, 'y', .3); cyl(g, M.steel, .5, .16, -2.2, 3.4, 0); cyl(g, M.dark, .5, .1, -2.2, 10.2, 0, 'y', .1); for (const a of [.35, 2.45, 4.5]) bar(g, M.steel, V(-2.2, 8.5, 0), V(-2.2 + Math.cos(a) * 4, .1, Math.sin(a) * 4), .012, 5);
  cyl(g, M.red, .4, .7, 3.4, 2, 0, 'x'); cyl(g, M.dark, .28, .3, 3.85, 2, 0, 'x'); const fl = dyn(new THREE.Mesh(new THREE.CircleGeometry(.17, 24), new THREE.MeshBasicMaterial({ color: 0xff7a22 }))); fl.position.set(4.01, 2, 0); fl.rotation.y = Math.PI / 2; g.add(fl); m.vis.flame = fl;
  // топливный газ: ручной кран → отсекающий клапан → свеча безопасности → второй отсекающий клапан → горелка
  pipe(g, Ye, [[-1.6, -.2, 2.6], [-1.6, 1, 2.6], [3.45, 1, 2.6], [3.45, 1, 0], [3.45, 1.75, 0]], .06); const vf = valve(g, -.95, 1, 2.6, { r: .08, mat: Ye, name: 'топливный газ' }); for (const q of [.1, 1.35]) { cyl(g, M.blue, .1, .22, q, 1, 2.6, 'x'); for (const s of [-1, 1]) flange(g, V(q + s * .16, 1, 2.6), AX.x, .06); box(g, M.dark, .16, .2, .16, q, 1.22, 2.6, .02); VALVES.push({ p: wp(g, [q, 1, 2.6]), along: 'x', r: .06, name: 'отсекающий клапан', fix: 1 }); }
  pipe(g, Ye, [[.72, 1, 2.6], [.72, 4.6, 2.6]], .03, 0, { vent: 1 }); cock(g, .72, 1.35, 2.6, { r: .03, wheel: 'z', fix: 1, name: 'свеча безопасности' }); cyl(g, M.dark, .07, .05, .72, 4.68, 2.6, 'y', .02); bar(g, M.steel, V(.72, 3, 2.6), V(.72, 2.95, .85), .02, 6); for (const q of [-.45, 2.9]) stand(g, q, 1, 2.6, .06);
  // нефть: вход и выход с задвижками, байпас вокруг печи
  pipe(g, Gr, [[-5, 1.3, 0], [-2.9, 1.3, 0]], .14); const vh = valve(g, -4.1, 1.3, 0, { r: .135, name: 'вход ' + id }); pipe(g, Gr, [[1.5, 3.1, 0], [1.5, 3.95, 0], [1.5, 3.95, -2.1], [1.5, 1.3, -2.1]], .14); flange(g, V(1.5, 3.45, 0), AX.y, .14); valve(g, 1.5, 2.35, -2.1, { r: .13, along: 'y', wheel: 'z', s: -1, fix: 1, name: 'выход ' + id });
  valve(g, -1.7, 1.3, -2.1, { r: .13, wheel: 'z', s: -1, fix: 1, name: 'байпас ' + id }); for (const q of [-3.6, .3, 3.5]) stand(g, q, 1.3, -2.1, .14); stand(g, -4.75, 1.3, 0, .14); sign(g, id, 0, 2.3, 1.24, 1.1, .5); sign(g, 'байпас печи', -1.7, 1.75, -2.15, .8, .22, '#e9e7df', '#111', Math.PI); bar(g, M.steel, V(-2.05, 1.3, -2.1), V(-2.05, 1.66, -2.14), .012, 5);
  const pn = panel(g, 5, 1.1, 2.2, 'РОЗЖИГ ' + id, 0); m.vis.panel = pn; m.vis.gauge = gauge(g, 2.2, 1.35, 2.64, 0, .1); bar(g, M.steel, V(2.2, 1, 2.6), V(2.2, 1.27, 2.6), .012); solid(g, -3.2, 4, -1.2, 1.2, 3.4); solid(g, -1.75, 3.6, 2.48, 2.72, 1.1); solid(g, 3.3, 3.6, 1, 2.6, 1.1); solid(g, -5.2, -3, -.2, .2, 1.5); solid(g, -5.2, 5.4, -2.3, -1.9, 1.5); solid(g, -5.2, -4.8, -2.1, 0, 1.5); m.vis.valves = { fuel: vf.wheel, oin: vh.wheel };
  m.pt('oin', 'valve', 'Вход нефти в печь', vh.p); m.pt('fuel', 'valve', 'Кран топливного газа', vf.p); m.pt('ign', 'ignite', 'Пульт розжига', pn.p); m.pt('eye', 'comp', 'Датчик пламени', V(3.55, 2.4, .4)); box(g, M.silver, .16, .3, .16, 3.55, 2.46, .3, .03); m.src = V(x + 4, 2, z); m.anim = (dt, s, t) => { fl.visible = s.flame; fl.scale.setScalar(.9 + Math.sin(t * 31) * .06); }; return m;
}
/* ---------- компрессор ---------- */
function compressor(x, z) {
  const m = machine('comp', 'К-1', 'Газовый компрессор К-1', x, z, 6), g = m.g, Ye = M.yellow;
  pad(g, 12.4, 5.6, 2, -.05, .25); box(g, M.dark, 7.4, .3, 2.4, 0, .4, 0, .03); box(g, M.green, 2, 1.1, 1.2, -.4, 1.15, 0, .08); for (const s of [-1, 1]) { cyl(g, M.green, .42, 1, -.4, 1.2, s * 1.1, 'z'); cyl(g, M.steel, .46, .1, -.4, 1.2, s * 1.62, 'z'); }
  cyl(g, M.blue, .55, 1.7, 2, 1.25, 0, 'x'); for (let i = 0; i < 24; i++) { const a = i * .2618, f = box(g, M.blue, 1.5, .015, .06, 2, 1.25 + Math.sin(a) * .57, Math.cos(a) * .57); f.rotation.x = -a; } box(g, M.dark, 1.4, .3, 1, 2, .68, 0); cyl(g, M.steel, .06, .6, .88, 1.22, 0, 'x'); box(g, M.yellow, .5, .62, .6, .88, 1.1, 0, .03);
  // буферные ёмкости приёма и нагнетания, от каждой по отводу к обоим цилиндрам
  for (const q of [-.96, .32]) { cyl(g, M.silver, .3, 1.5, q, 2.55, 0); ball(g, M.silver, .3, q, 3.3, 0, 1, .6, 1); for (const s of [-1, 1]) { const e = q < -.5 ? -.62 : -.16; pipe(g, Ye, [[q, 2.15, 0], [q, 2.15, s * 1.15], [e, 2.15, s * 1.15], [e, 1.5, s * 1.15]], .07); flange(g, V(e, 1.68, s * 1.15), AX.y, .07); } }
  // охладитель с вентилятором
  box(g, M.grey, .8, 2.7, 2.6, -3.1, 1.75, 0, .04); cyl(g, M.dark, 1.08, .1, -2.68, 1.85, 0, 'x'); const fan = dyn(new THREE.Group()); fan.position.set(-2.6, 1.85, 0); g.add(fan); for (let i = 0; i < 6; i++) { const b = box(fan, M.dy.silver, .03, .95, .26, 0, 0, 0); b.geometry.translate(0, .5, 0); b.rotation.x = i * 1.047; b.rotation.y = 0; } for (let i = 1; i < 6; i++) { const t = add(g, new THREE.TorusGeometry(i * .2, .009, 6, 40), M.steel, -2.52, 1.85, 0); t.rotation.y = Math.PI / 2; }
  cyl(g, M.white, .32, .75, .9, 2.35, 1.0, 'y'); cyl(g, M.dark, .36, .06, .9, 2.75, 1.0); pipe(g, M.steel, [[.9, 2.05, 1], [.9, 1.6, 1], [.3, 1.5, .5]], .05); pipe(g, M.steel, [[.9, 2.3, .75], [.9, 2.3, .3], [.45, 1.6, .3]], .04); bar(g, M.dark, V(1.15, .6, 1), V(1.0, 2.0, 1), .03, 6);
  // приём: С-1 → задвижка → каплеотбойник Г-1 → буферная ёмкость
  pipe(g, Ye, [[7.5, 4.4, 4.2], [7.5, 4.4, -1.4], [7.5, 1.3, -1.4], [5.6, 1.3, -1.4]], .12); const vi = valve(g, 6.65, 1.3, -1.4, { r: .115, name: 'приём К-1' });
  cyl(g, M.silver, .42, 2.2, 5.6, 1.75, -1.4); ball(g, M.silver, .42, 5.6, 2.85, -1.4, 1, .45, 1); ball(g, M.silver, .42, 5.6, .65, -1.4, 1, .4, 1); for (const a of [0, 2.09, 4.19]) box(g, M.dark, .09, .5, .09, 5.6 + Math.cos(a) * .34, .45, -1.4 + Math.sin(a) * .34); sign(g, 'Г-1', 5.6, 2.1, -.965, .4, .2); pipe(g, M.steel, [[5.6, .6, -1.4], [5.6, .38, -1.4], [5.6, .38, -2.2], [5.6, .05, -2.2]], .03); cock(g, 5.6, .38, -1.95, { along: 'z', wheel: 'up', r: .028, fix: 1, name: 'дренаж Г-1' });
  pipe(g, Ye, [[5.6, 2.9, -1.4], [5.6, 3.9, -1.4], [5.6, 3.9, 0], [-.96, 3.9, 0], [-.96, 3.3, 0]], .1); stand(g, 3.05, 3.9, 0, .1);
  // нагнетание: буферная ёмкость → охладитель → обратный клапан → задвижка → газопровод на УКПГ
  pipe(g, Ye, [[.32, 2.9, 0], [.32, 2.9, -2.1], [-3.1, 2.9, -2.1], [-3.1, 2.9, -1]], .09); pipe(g, Ye, [[-3.1, .9, -1], [-3.1, .9, -2.1], [4.1, .9, -2.1], [4.1, .9, .85], [4.1, -.2, .85]], .1); check(g, 4.1, .9, -1.3, .1, 'z'); const vo = valve(g, 4.1, .9, -.4, { r: .1, along: 'z', wheel: 'x', name: 'нагнетание К-1' }); for (const q of [-1.6, 1.2]) stand(g, q, .9, -2.1, .1); stand(g, 4.1, .9, .3, .1); stand(g, 7.1, 1.3, -1.4, .12); sign(g, 'газ на УКПГ', 4.1, 1.3, .9, .8, .22, '#e9e7df', '#111'); bar(g, M.steel, V(4.1, .9, .8), V(4.1, 1.2, .88), .012, 5);
  // сброс и СППК на факельный коллектор
  pipe(g, Ye, [[3.4, .9, -2.1], [3.4, 5.5, -2.1], [3.4, 5.5, -4.6]], .06); const bl = valve(g, 3.4, 1.5, -2.1, { r: .055, along: 'y', wheel: 'z', mat: Ye, name: 'сброс К-1 на факел' }); const o = psv(g, -1.5, 2.85, -2.1, V(1, 0, 0)); pipe(g, Ye, [o, [3.4, o[1], -2.1]], .05); stand(g, 1.0, o[1], -2.1, .05);
  // сброс всего газа на факел до компрессора: ручная задвижка и рядом автоматический клапан с выбором режима
  pipe(g, Ye, [[7.5, 1.3, -1.4], [7.5, 1.3, -3.1], [7.5, 5.46, -3.1], [7.5, 5.46, -4.6]], .11); const vh = valve(g, 7.5, 1.3, -2.45, { r: .105, along: 'z', wheel: 'x', mat: Ye, name: 'весь газ на факел' }); stand(g, 7.5, 1.3, -1.95, .11);
  pipe(g, Ye, [[7.5, 2.0, -3.1], [8.3, 2.0, -3.1], [8.3, 3.5, -3.1], [7.5, 3.5, -3.1]], .07); cyl(g, M.blue, .11, .2, 8.3, 2.75, -3.1); for (const q of [-1, 1]) flange(g, V(8.3, 2.75 + q * .13, -3.1), AX.y, .07); bar(g, M.steel, V(8.3, 2.75, -3.1), V(8.62, 2.75, -3.1), .02, 6); ball(g, M.blue, .17, 8.7, 2.75, -3.1, .5, 1, 1); VALVES.push({ p: wp(g, [8.3, 2.75, -3.1]), along: 'y', r: .07, name: 'автосброс', fix: 1 });
  box(g, M.steel, .06, 1.2, .06, 8.5, .6, -2.2); box(g, M.grey, .16, .34, .3, 8.5, 1.3, -2.2, .02); const kn = dyn(new THREE.Group()); kn.position.set(8.6, 1.32, -2.2); g.add(kn); box(kn, M.dy.red, .04, .15, .04, 0, 0, 0); sign(g, 'АВТО | РУЧН', 8.59, 1.62, -2.2, .5, .14, '#e0b514', '#111', Math.PI / 2); sign(g, 'ВЕСЬ ГАЗ НА ФАКЕЛ', 7.62, 1.95, -2.45, 1.0, .24, '#e0b514', '#111', Math.PI / 2); m.vis.kn = kn; solid(g, 7.35, 7.65, -3.25, -1.4, 1.5); solid(g, 8.4, 8.6, -2.35, -2.05, 1.5);
  m.vis.gauge = gauge(g, .15, 1.9, .66, 0, .13); bar(g, M.steel, V(.15, 1.66, .5), V(.15, 1.86, .62), .012); sign(g, 'К-1', 2, 1.3, .66, .8, .34); const pn = panel(g, 2.4, 1.1, 2.0, 'ЩУ К-1', 0); m.vis.panel = pn;
  solid(g, -3.6, 3.1, -1.7, 1.25, 2.6); solid(g, -3.3, 4.25, -2.25, -1.95, 1.1); solid(g, 3.95, 4.25, -2.2, .95, 1.1); round(g, 5.6, -1.4, .45, 3); solid(g, 5.9, 7.65, -1.55, -1.25, 1.5); round(g, 7.5, -1.4, .15, 4.4); m.vis.valves = { vin: vi.wheel, vout: vo.wheel, hf: vh.wheel }; m.pt('hf', 'valve', 'Сброс всего газа на факел', vh.p); m.pt('mode', 'mode', 'Режим сброса на факел', V(8.65, 1.32, -2.2));
  m.pt('panel', 'panel', 'Щит компрессора', pn.p); m.pt('vin', 'valve', 'Задвижка на приёме', vi.p); m.pt('vout', 'valve', 'Задвижка на нагнетании', vo.p); m.pt('bleed', 'bleed', 'Сброс на факел', bl.p); m.pt('filt', 'comp', 'Масляный фильтр', V(.9, 2.2, 1.35)); m.pt('rad', 'comp', 'Охладитель', V(-2.75, 1.5, 1.35)); m.pt('rod', 'comp', 'Сальник штока', V(-.4, 1.35, 1.7));
  m.src = V(x - .35, 1.4, z + 1.6); m.anim = (dt, s) => { m.spd = THREE.MathUtils.damp(m.spd ?? 1, s.run && !s.lock && s.power ? 1 : 0, 1.3, dt); fan.rotation.x += dt * 17 * m.spd; kn.rotation.x = s.auto ? .6 : -.6; }; return m;
}
/* ---------- трансформаторная подстанция ---------- */
function substation(x, z) {
  const m = machine('ktp', 'КТП', 'Подстанция КТП-630', x, z, 5.5), g = m.g; pad(g, 8, 4.4, 0, 0, .25);
  box(g, M.grey, 1.9, 1.7, 1.2, -2.2, 1.3, 0, .05); for (let i = 0; i < 13; i++) for (const s of [-1, 1]) box(g, M.grey, .035, 1.35, .32, -3.02 + i * .137, 1.25, s * .76); cyl(g, M.grey, .22, 1.5, -2.2, 2.75, -.35, 'x'); for (let i = 0; i < 3; i++) { for (let k = 0; k < 4; k++) cyl(g, paint(0x5a2b1a, { rough: .2, rust: 0, dirt: .2 }), .11 - k * .008, .05, -2.75 + i * .55, 2.25 + k * .09, .2); cyl(g, M.chrome, .025, .5, -2.75 + i * .55, 2.4, .2); }
  box(g, M.clad, 3.4, 2.5, 2.1, 1.6, 1.5, 0, .03); box(g, M.roof, 3.7, .12, 2.5, 1.6, 2.82, 0, .02); for (let i = 0; i < 4; i++) { box(g, M.grey, .76, 2, .04, .35 + i * .83, 1.42, 1.06, .012); box(g, M.dark, .04, .22, .05, .62 + i * .83, 1.4, 1.1); for (let k = 0; k < 5; k++) box(g, M.dark, .4, .02, .02, .35 + i * .83, .7 + k * .06, 1.09); }
  sign(g, 'СТОЙ\nНАПРЯЖЕНИЕ', .35, 1.95, 1.09, .55, .34, '#e0b514', '#111'); sign(g, 'СТОЙ\nНАПРЯЖЕНИЕ', -2.2, 1.4, .95, .7, .42, '#e0b514', '#111'); sign(g, 'КТП-630', 1.6, 2.55, 1.07, 1.5, .28);
  const pn = panel(g, 4.4, 1.1, 1.3, 'ВВОД QF1', 0); m.vis.panel = pn;
  // открытый отсек предохранителей и болт заземления; диэлектрический коврик под ногами
  box(g, M.dark, .62, .8, .06, 2.84, 1.55, 1.08); for (let i = 0; i < 3; i++) { cyl(g, M.white, .05, .3, 2.66 + i * .18, 1.42, 1.14); for (const s of [-.17, .17]) box(g, M.steel, .05, .06, .06, 2.66 + i * .18, 1.42 + s, 1.13); } for (let i = 0; i < 3; i++) box(g, paint([0xc7a015, 0x2c7a3a, 0xa3221a][i], { rust: 0, dirt: .1 }), .42 - i * .0, .035, .03, 2.84, 1.72 + i * .07, 1.12);
  box(g, M.steel, .7, .05, .03, 2.84, .52, 1.09); cyl(g, M.chrome, .03, .06, 2.55, .52, 1.13, 'z'); box(g, M.rubber, 1.3, .03, .8, 2.84, .265, 1.65);
  // переносное заземление: три зажима на шинах и общий провод на болт
  const pz = dyn(new THREE.Group()); g.add(pz); pz.visible = false; for (let i = 0; i < 3; i++) { box(pz, M.dy.red, .05, .13, .07, 2.7 + i * .14, 1.72 + i * .07, 1.17); add(pz, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(2.7 + i * .14, 1.7 + i * .07, 1.2), V(2.62 + i * .1, 1.25, 1.34), V(2.6, .85, 1.3)]), 12, .014, 5), M.dy.yellow); } add(pz, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(2.6, .85, 1.3), V(2.5, .65, 1.26), V(2.55, .53, 1.16)]), 8, .02, 5), M.dy.yellow); m.vis.pz = pz;
  solid(g, -3.2, -1.1, -1, 1, 2.6); solid(g, -.1, 3.4, -1.05, 1.1, 2.9); m.pt('panel', 'panel', 'Вводной автомат', pn.p); m.pt('bus', 'verify', 'Шины 0,4 кВ', V(2.84, 1.85, 1.2)); m.pt('fuse', 'comp', 'Предохранители', V(2.84, 1.35, 1.2)); m.pt('gnd', 'ground', 'Переносное заземление', V(2.5, .62, 1.2)); m.src = V(x + 2.84, 1.6, z + 1.2); m.anim = (dt, s) => { pz.visible = !!s.gnd; }; return m;
}
/* ---------- резервуары: приёмный коллектор, расходный коллектор на насосы, обвалование ---------- */
function tanks(x, z) {
  const m = machine('tank', 'РВС', 'Резервуарный парк', x, z, 6), g = m.g, X = 7.8, Gr = M.green;
  for (const [i, dz] of [[1, -11.5], [2, 11.5]]) {
    cyl(g, M.concrete, 7.4, .3, X, .15, dz, 'y', undefined, 72); cyl(g, M.tank, 7, 8.6, X, 4.5, dz, 'y', undefined, 96); for (let k = 1; k < 6; k++) cyl(g, M.tank, 7.018, .03, X, .3 + k * 1.45, dz, 'y', undefined, 96); cyl(g, M.tank, 7.08, .14, X, 8.8, dz, 'y', undefined, 96); cyl(g, M.tank, 7.05, .8, X, 9.25, dz, 'y', .3, 72);
    /* доступ на крышу: ступени снаружи обвалования → площадка поверх стенки → винтовая лестница → проём в ограждении крыши */
    const w = Math.sign(dz), N = 38, A0 = Math.PI - w * .262, da = -w * .034, H0 = 1.15, at = (q, a, y) => V(X + Math.cos(a) * q, y, dz + Math.sin(a) * q), end = A0 + da * (N + .5), z0 = dz + w * .75, zm = dz + w * 1.3;
    for (let k = 1; k <= N; k++) { const a = A0 + da * k, y = H0 + k * .2; const t = box(g, M.steel, .82, .04, .27, X + Math.cos(a) * 7.47, y, dz + Math.sin(a) * 7.47); t.rotation.y = -a; if (k % 3 === 1) bar(g, M.yellow, at(7.88, a, y), at(7.88, a, y + 1.05), .02, 6); if (k < N) bar(g, M.yellow, at(7.88, a, y + 1.05), at(7.88, a + da, y + 1.25), .02, 6); if (k % 6 === 0) bar(g, M.steel, at(7.82, a, y - .04), at(7.02, a, y - .5), .025, 6); }
    box(g, M.steel, 1.75, .05, 1.2, -.22, H0 - .025, zm); solid(g, -1.1, .66, zm - .6, zm + .6, H0); for (const [px, pz] of [[-1.02, zm - .55], [-1.02, zm + .55], [.2, zm - .55], [.2, zm + .55]]) { box(g, M.steel, .07, H0, .07, px, H0 / 2, pz); bar(g, M.yellow, V(px, H0, pz), V(px, H0 + 1.05, pz), .02, 6); } for (const q of [.55, 1.05]) { bar(g, M.yellow, V(-1.02, H0 + q, zm - .55), V(.2, H0 + q, zm - .55), .02, 6); bar(g, M.yellow, V(-1.02, H0 + q, zm + .55), V(.2, H0 + q, zm + .55), .02, 6); }
    for (let k = 1; k < 5; k++) { box(g, M.steel, .32, .04, 1.1, -1.1 - k * .3 + .15, H0 - k * .23, zm); solid(g, -1.1 - k * .3, -1.1 - (k - 1) * .3, zm - .55, zm + .55, H0 - k * .23); } for (const e of [-.55, .55]) { bar(g, M.steel, V(-1.1, H0 - .06, zm + e), V(-2.3, .1, zm + e), .035, 6); bar(g, M.yellow, V(-1.02, H0 + 1.05, zm + e), V(-2.2, 1.2, zm + e), .02, 6); bar(g, M.yellow, V(-2.2, .2, zm + e), V(-2.2, 1.2, zm + e), .02, 6); }
    const n = 26, open = q => Math.abs(Math.atan2(Math.sin(q - end), Math.cos(q - end))) < .17; for (let k = 0; k < n; k++) { const a = k / n * 6.283, b = (k + 1) / n * 6.283, P = (q, y) => V(X + Math.cos(q) * 6.95, y, dz + Math.sin(q) * 6.95); if (!open(a)) bar(g, M.yellow, P(a, 8.85), P(a, 9.9), .02, 6); if (!open(a) && !open(b) && !open((a + b) / 2)) for (const y of [9.4, 9.9]) bar(g, M.yellow, P(a, y), P(b, y), .02, 6); }
    box(g, M.steel, 1.1, .04, .9, X + Math.cos(end) * 7.15, 8.83, dz + Math.sin(end) * 7.15).rotation.y = -end; climbs.push({ x: x + X, z: z + dz, a0: A0, da, n: N, h0: H0, end }); m.pt('dip' + i, 'read', 'Замерный люк РВС-' + i, V(X, 10.35, dz));
    sign(g, 'РВС-' + i + '\n1000 м³', X - 7.07, 5.4, dz, 2.9, 1.8, '#b9bebf', '#1d3d5c', -Math.PI / 2); colliders.push({ x: x + X, z: z + dz, r: 7.02, h: 9, roof: 1 }); cyl(g, M.steel, .16, .7, X, 9.9, dz); cyl(g, M.steel, .34, .2, X, 10.3, dz);
    // приём сверху коллектора, расход ближе к середине парка
    const s = Math.sign(dz); pipe(g, Gr, [[-2.2, .95, 0], [-2.2, .95, dz], [1, .95, dz]], .17); flange(g, V(.62, .95, dz), AX.x, .17); for (const q of [2.1, 6.4, 10]) stand(g, -2.2, .95, s * q, .17);
    pipe(g, Gr, [[-1.35, .55, 0], [-1.35, .55, s * 8.3], [1.9, .55, s * 8.3]], .17); valve(g, -1.35, .55, s * 5.6, { r: .16, along: 'z', wheel: 'up', fix: 1, name: 'расход РВС-' + i }); for (const q of [3, 7.5]) stand(g, -1.35, .55, s * q, .17);
  }
  pipe(g, Gr, [[-6, .95, 0], [-2.2, .95, 0]], .19); stand(g, -4.2, .95, 0, .19); const a = valve(g, -2.2, .95, -4, { r: .17, along: 'z', wheel: 'x', s: -1, name: 'приём РВС-1' }), b = valve(g, -2.2, .95, 4, { r: .17, along: 'z', wheel: 'x', s: -1, name: 'приём РВС-2' }); for (const [t, q] of [['на РВС-1', -4], ['на РВС-2', 4]]) { sign(g, t, -2.35, 1.75, q, 1, .3, '#e9e7df', '#111', -Math.PI / 2); cyl(g, M.steel, .025, 1.7, -2.32, .85, q + .52, 'y', undefined, 8); }
  pipe(g, Gr, [[-1.35, .55, 0], [-1.35, -.25, 0]], .19); sign(g, 'на приём Н-1, Н-2', -1.62, .75, 1.3, 1.1, .2, '#e9e7df', '#111', -Math.PI / 2); cyl(g, M.steel, .02, .7, -1.58, .35, 1.3, 'y', undefined, 6);
  // обвалование; переходы через него сделаны вместе с лестницами
  const w = .26, H = 1.05; for (const [bx, bz, bw, bd] of [[-.72, 0, w, 40.6], [16.1, 0, w, 40.6], [7.69, -20.3, 17.08, w], [7.69, 20.3, 17.08, w]]) { box(g, M.concrete, bw, H, bd, bx, H / 2, bz); solid(g, bx - bw / 2, bx + bw / 2, bz - bd / 2, bz + bd / 2, H); }
  solid(g, -2.45, -1.15, -11.7, 11.7, 1.15); solid(g, -6, -2.2, -.2, .2, 1.15); m.vis.gauge = gauge(g, -2.45, 1.5, .9, -Math.PI / 2, .16); bar(g, M.steel, V(-2.2, .95, .9), V(-2.4, 1.4, .9), .016); m.vis.valves = { t1: a.wheel, t2: b.wheel }; m.pt('t1', 'valve', 'Задвижка РВС-1', a.p); m.pt('t2', 'valve', 'Задвижка РВС-2', b.p); m.pt('level', 'read', 'Манометр коллектора', V(-2.5, 1.5, .9)); m.src = V(x + 1.6, 8.8, z - 11.5); return m;
}
/* ---------- факел с каплеотбойником ---------- */
function flare(x, z) {
  const m = machine('flare', 'Ф-1', 'Факельная установка Ф-1', x, z, 5.5), g = m.g, Ye = M.yellow; pad(g, 4, 4, 0, 0, .3); lattice(g, M.red, 0, 0, 2, 1, 20, 2, .055); cyl(g, M.steel, .24, 23, 0, 11.6, 0); cyl(g, M.dark, .36, 1.6, 0, 23.3, 0, 'y', .42); cyl(g, M.dark, .6, .12, 0, 20, 0);
  // дежурная горелка: газ из земли → кран → огнепреградитель → стояк к оголовку
  pipe(g, Ye, [[3.4, -.2, 2.6], [3.4, 1.1, 2.6], [0, 1.1, 2.6], [0, 1.1, .33], [.2, 1.1, .33], [.33, 2, .1], [.33, 22.9, .1]], .055, 0, { vent: 1 }); const v = valve(g, 1.7, 1.1, 2.6, { r: .09, wheel: 'z', mat: Ye, name: 'газ дежурной горелки' }); for (const q of [2.75, .55]) stand(g, q, 1.1, 2.6, .055); cyl(g, M.silver, .16, .4, 0, 1.1, 1.7, 'z'); for (const q of [-.24, .24]) flange(g, V(0, 1.1, 1.7 + q), AX.z, .07);
  // факельный сепаратор: капли не должны долететь до пламени
  pad(g, 4.4, 2.4, -6, 1.5, .2); for (const q of [-1, 1]) box(g, M.concrete, .4, .8, 1.1, -6 + q, .5, 1.5, .03); cyl(g, M.silver, .6, 3, -6, 1.45, 1.5, 'x'); for (const q of [-1, 1]) ball(g, M.silver, .6, -6 + q * 1.5, 1.45, 1.5, .5, 1, 1); sign(g, 'СФ-1', -6, 1.5, 2.11, .8, .34); solid(g, -7.9, -4.1, .85, 2.15, 2.1);
  pipe(g, Ye, [[-5, 1.95, 1.5], [-5, 3.1, 1.5], [-5, 3.1, 0], [-.1, 3.1, 0]], .13); flange(g, V(-5, 2.2, 1.5), AX.y, .13); flange(g, V(-7, 2.2, 1.5), AX.y, .13); stand(g, -3.2, 3.1, 0, .13); pipe(g, M.steel, [[-6, .9, 1.5], [-6, .5, 1.5], [-6, .5, 2.4], [-6, -.2, 2.4]], .04); cock(g, -6, .5, 2.1, { along: 'z', wheel: 'up', fix: 1, name: 'слив конденсата' });
  const pn = panel(g, -2.6, 1.1, 2.8, 'РОЗЖИГ Ф-1', 0); m.vis.panel = pn; solid(g, -1.1, 1.1, -1.1, 1.1, 9); solid(g, -.15, 3.5, 2.5, 2.7, 1.2); solid(g, -.15, .15, 1, 2.6, 1.2); m.vis.valves = { pilot: v.wheel };
  m.vis.gauge = gauge(g, .95, 1.45, 2.62, 0, .11); bar(g, M.steel, V(.95, 1.1, 2.6), V(.95, 1.36, 2.6), .012); m.pt('pilot', 'valve', 'Газ дежурной горелки', v.p); m.pt('ign', 'ignite', 'Пульт розжига', pn.p); m.pt('eye', 'comp', 'Огнепреградитель', V(-.15, 1.2, 1.75)); m.src = V(x, 24.3, z); return m;
}
/* ---------- склад, медпункт, обстановка ---------- */
export const PARTS = { belt: 'Клиновой ремень', seal: 'Комплект уплотнений', bear: 'Подшипник', filt: 'Масляный фильтр', meth: 'Метанол', ext: 'Огнетушитель' };
export function partMesh(k) {
  const g = new THREE.Group();
  if (k === 'belt') { for (let i = 0; i < 3; i++) { const t = add(g, new THREE.TorusGeometry(.17, .018, 8, 40), M.rubber, 0, 0, i * .035 - .035); t.scale.y = 1.25; } }
  if (k === 'seal') { box(g, M.dy.blue, .34, .12, .24, 0, -.04, 0, .02); for (const [x, r] of [[-.07, .07], [.08, .055]]) { const t = add(g, new THREE.TorusGeometry(r, .016, 8, 28), M.chrome, x, .04, 0); t.rotation.x = Math.PI / 2; } }
  if (k === 'bear') { for (const r of [.15, .075]) add(g, new THREE.TorusGeometry(r, .026, 10, 36), M.chrome); for (let i = 0; i < 9; i++) ball(g, M.chrome, .03, Math.cos(i * .698) * .112, Math.sin(i * .698) * .112, 0); }
  if (k === 'filt') { cyl(g, M.dy.yellow, .1, .28, 0, 0, 0); cyl(g, M.dy.dark, .106, .04, 0, .14, 0); }
  if (k === 'meth') { const o = model('metal_jerrycan', .95); o.position.y = -.24; o.rotation.y = Math.PI / 2; g.add(o); }
  if (k === 'ext') { const o = model('korean_fire_extinguisher_01', 1); o.position.y = -.12; g.add(o); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
export const store = { points: {} };
function buildings(S) {
  const g = new THREE.Group(); g.position.set(0, 0, 6); S.add(g); pad(g, 15, 9.4, 0, 1, .16);
  corrugated(g, M.clad, 14, 4.2, 0, 2.2, -3.4, Math.PI); corrugated(g, M.clad, 6.8, 4.2, -7, 2.2, 0, -Math.PI / 2); corrugated(g, M.clad, 6.8, 4.2, 7, 2.2, 0, Math.PI / 2); for (const x of [-7, 7]) for (const z of [-3.35, 3.35]) box(g, M.blue, .2, 4.3, .2, x, 2.2, z); for (const x of [-2.4, 2.4]) box(g, M.blue, .16, 4.3, .16, x, 2.2, 3.35);
  corrugated(g, M.roof, 15, 8.6, 0, 4.75, .5, 0, -Math.PI / 2 + .09); box(g, M.dark, 15, .1, 8.4, 0, 4.6, .5).rotation.x = .09; box(g, M.blue, 14.2, .5, .12, 0, 4.05, 3.45); sign(g, 'СКЛАД ЗАПЧАСТЕЙ', 0, 4.05, 3.54, 5.4, .44, '#27548a', '#f3f1ea');
  for (const y of [.9, 1.75]) { box(g, M.wood, 12, .05, .9, 0, y, .2); } for (let i = 0; i <= 5; i++) for (const z of [-.2, .6]) box(g, M.steel, .06, 2.3, .06, -6 + i * 2.4, 1.2, z);
  const ks = Object.keys(PARTS).filter(k => k !== 'ext'); ks.forEach((k, i) => { const x = -5 + i * 2; for (const d of k === 'meth' ? [-.4, .1] : [-.45, .05, .5]) { const o = still(partMesh(k)); o.position.set(x + d, 1.14, .2 + (d === .05 ? .12 : 0)); o.rotation.y = d; g.add(o); } sign(g, PARTS[k], x, 1.62, .68, 1.5, .2, '#e9e7df', '#111'); store.points[k] = { k, type: 'item', label: PARTS[k], p: V(x, 1.2, 6.65), m: null }; });
  // стеллажи у задней стены и всё, что на них копится
  const R = rnd(5); for (let i = 0; i < 9; i++) { const x = -5.5 + i * 1.22; prop('steel_frame_shelves_01', x, 3.2, { s: .1, y: .16 }); for (const y of [.62, 1.12, 1.62]) if (R() > .25) { const k = ['cardboard_box_01', 'metal_toolbox', 'cardboard_box_01', 'metal_jerrycan', 'wooden_crate_01'][R() * 5 | 0]; prop(k, x + (R() - .5) * .3, 3.2, { y: y + .02, ry: (R() - .5) * .5, s: k === 'metal_jerrycan' ? .75 : .85 }); } }
  for (const [k, x, z, o] of [['cardboard_box_01', -4.4, 6.1, { y: 1.93 }], ['cardboard_box_01', -3.5, 6.2, { y: 1.93, ry: .4 }], ['metal_tool_chest', -.9, 6.1, { y: 1.78, ry: .1 }], ['metal_toolbox', 1.6, 6.2, { y: 1.78, ry: -.3 }], ['cardboard_box_01', 3.2, 6.1, { y: 1.93, ry: 1.2 }], ['bench_vice_01', 5.6, 6.5, { y: .93, ry: .2 }], ['cement_bag', -6.2, 8.2, { y: .16, ry: .1, r: .4 }], ['cement_bag', -6.15, 8.25, { y: .33, ry: -.15 }], ['cement_bag', -6.25, 8.2, { y: .5, ry: .3 }], ['hand_truck', 6.3, 8.3, { y: .16, ry: -1.2, r: .35 }], ['tool_cart', 4.5, 9.3, { y: .16, ry: .25, r: .6 }]]) prop(k, x, z, o);
  solid(g, -7.1, 7.1, -3.5, -3.3, 4.5); solid(g, -7.1, -6.9, -3.4, 3.4, 4.5); solid(g, 6.9, 7.1, -3.4, 3.4, 4.5); solid(g, -6.1, 6.1, -.3, .7, 2.4);
  // пожарные щиты
  [[-14, 12], [13, -8], [27, 7], [-32, -13], [-1.4, -37.6]].forEach(([x, z], i) => { const h = new THREE.Group(); h.position.set(x, 0, z); S.add(h); for (const s of [-.75, .75]) box(h, M.steel, .07, 2.1, .07, s, 1.05, 0); box(h, M.red, 1.7, 1.3, .06, 0, 1.4, 0, .01); sign(h, '01', 0, 1.85, .04, .5, .25, '#a81e17', '#fff'); for (const s of [-.4, .4]) { const o = still(partMesh('ext')); o.position.set(s, 1.25, .14); h.add(o); } store.points['ext' + i] = { k: 'ext', type: 'item', label: PARTS.ext, p: V(x, 1.3, z + .2) }; colliders.push({ x0: x - .85, x1: x + .85, z0: z - .1, z1: z + .1, h: 2.1 }); });
  // операторная и медпункт
  const o = new THREE.Group(); o.position.set(23, 0, 24); S.add(o); pad(o, 11, 6, 0, .6, .2); box(o, M.white, 9.5, 2.88, 3.86, 0, 1.7, 0); for (const q of [-1, 1]) { corrugated(o, M.siding, 9.6, 2.9, 0, 1.7, q * 1.95, q > 0 ? 0 : Math.PI); corrugated(o, M.siding, 3.95, 2.9, q * 4.77, 1.7, 0, q * Math.PI / 2); for (const w of [-1, 1]) box(o, M.blue, .16, 2.95, .16, q * 4.78, 1.7, w * 1.97); } box(o, M.roof, 10, .16, 4.6, 0, 3.24, .1, .03); for (const x of [-3.6, -1.6, 3.2]) { box(o, win, 1.2, 1.05, .06, x, 1.95, 2.05); box(o, M.blue, 1.32, .07, .1, x, 2.5, 2.05); box(o, M.blue, 1.32, .07, .1, x, 1.4, 2.05); } box(o, M.blue, .95, 2.05, .08, .9, 1.25, 2.05, .01); sign(o, 'МЕДПУНКТ', .9, 2.62, 2.1, 1.3, .3, '#f1f0ec', '#b01810'); sign(o, 'ОПЕРАТОРНАЯ', -2.6, 2.86, 2.1, 2.4, .32, '#27548a', '#f3f1ea'); for (const x of [-3.6, -1.6, 3.2]) box(o, M.blue, .05, 1.05, .1, x, 1.95, 2.06); prop('exterior_aircon_unit', 27.95, 24.4, { ry: Math.PI / 2, y: 1.55 }); box(o, M.steel, 2.2, .06, 1, .9, .23, 2.6); cyl(o, M.steel, .04, 5, -4.3, 5.6, -1.4); solid(o, -4.8, 4.8, -2, 2, 3.3); store.points.med = { k: 'med', type: 'med', label: 'Медпункт', p: V(23.9, 1.2, 26.1) };
}
/* ---------- места огневых работ: участок трубы между двумя заглушками ----------
   Реквизит появляется вместе с заданием; что из него на месте, решает правила игры. */
export const welds = [], post = {};
/* где стоит курящий и куда смотрит: на ворота */
export const CABIN = { x: 21.5, z: 37.6, get door() { return V(this.x - .6, 0, this.z - 2.3); }, warm: (x, z) => Math.hypot(x - 21.5, z - 36) < 4.6 };
export const SMOKE = { p: V(10.9, 0, 36.9), a: -Math.PI / 2 + .5 };
function weldSite(S, id, line, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g); const w = { id, line, x, z, pts: {}, vis: {} }, on = (k, o) => { dyn(o); o.visible = false; w.vis[k] = o; g.add(o); return o; };
  const pt = (k, type, label, p) => { w.pts[k] = { k, type, label, p: p.clone().add(V(x, 0, z)), m: null, w }; };
  pipe(g, M.steel, [[0, -.2, -3.6], [0, .85, -3.6], [0, .85, 3.6], [0, -.2, 3.6]], .12); for (const s of [-1, 1]) { valve(g, 0, .85, s * 2.6, { r: .115, along: 'z', wheel: 'up', fix: 1, name: line }); stand(g, 0, .85, s * 1.25, .12); cyl(g, M.red, .24, .03, 0, .85, s * 2.02, 'z'); box(g, M.red, .06, .22, .03, 0, 1.17, s * 2.02); flange(g, V(0, .85, s * 2.02), AX.z, .12); }
  sign(g, line, .45, 1.32, 3.15, .9, .26, '#e9e7df', '#111', Math.PI / 2); cyl(g, M.steel, .02, 1.3, .44, .65, 3.15, 'y', undefined, 6); solid(g, -.16, .16, -3.75, 3.75, 1);
  // шов: дефектный валик и новый
  const bead = (m, r) => { const o = new THREE.Mesh(new THREE.TorusGeometry(.124, r, 6, 28), m); return o; }, bad = on('bad', new THREE.Group()), good = on('good', new THREE.Group()); { const a = bead(M.dy.dark, .013); a.position.set(0, .85, 0); bad.add(a); const c = box(bad, M.dy.dark, .012, .012, .34, .124, .87, .02); c.rotation.x = .5; bad.visible = true; const hot = new THREE.MeshStandardMaterial({ color: 0x5c6063, roughness: .45, metalness: .8, emissive: 0xff5a14, emissiveIntensity: 0 }); w.hot = hot; const b = bead(hot, .017); b.position.set(0, .85, 0); good.add(b); }
  // ограждение лентой, щит, сварочный кабель, огнетушитель, чужая канистра, баллон, стойка с заглушкой
  const T4 = on('tape', new THREE.Group()), tm = new THREE.MeshStandardMaterial({ color: 0xd42a1c, side: THREE.DoubleSide, roughness: .7 }), C = [[-2.6, -4.2], [3.4, -4.2], [3.4, 4.2], [-2.6, 4.2]]; C.forEach((c, i) => { cyl(T4, M.dy.yellow, .03, 1.05, c[0], .52, c[1], 'y', undefined, 6); cyl(T4, M.dy.dark, .16, .05, c[0], .03, c[1]); const d = C[(i + 1) % 4], L = Math.hypot(d[0] - c[0], d[1] - c[1]), gap = i === 1; if (gap) for (const q of [-1, 1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .07), tm); o.position.set(3.4, .95, q * 2.9); o.rotation.y = Math.PI / 2; T4.add(o); } else { const o = new THREE.Mesh(new THREE.PlaneGeometry(L, .07), tm); o.position.set((c[0] + d[0]) / 2, .95, (c[1] + d[1]) / 2); o.rotation.y = -Math.atan2(d[1] - c[1], d[0] - c[0]); T4.add(o); } });
  const P = (k, m, s, px, pz, ry = 0) => { const o = model(m, s); o.position.set(px, 0, pz); o.rotation.y = ry; return on(k, o); }; P('gen', 'portable_generator', 1, 2.7, -1.3, .4);
  const cab = on('cable', new THREE.Group()); add(cab, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(2.42, .38, -1.35), V(2.0, .03, -1.45), V(1.4, .03, -.9), V(.7, .03, -.5), V(.35, .3, -.3), V(.14, .85, -.35)]), 24, .016, 5), M.dy.dark);
  const ex = partMesh('ext'); ex.position.set(1.35, .32, 1.7); on('ext', ex); P('fuel', 'metal_jerrycan', 1, 1.15, .75, .7); const rag = on('rag', new THREE.Group()); { const q = ball(rag, new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 1 }), .22, 1.55, .06, .55, 1, .32, .8); q.rotation.y = .5; }
  P('cyl', 'propane_tank', 1, 1.9, 1.1); P('cyl2', 'propane_tank', 1, 12, 3.2);
  pt('tag', 'wtag', 'Бирка линии', V(.45, 1.3, 3.15)); pt('blind', 'wblind', 'Заглушка', V(.06, 1.2, -2.02)); pt('area', 'warea', 'Место вокруг шва', V(1.45, .3, .7)); pt('ext', 'wext', 'Огнетушитель', V(1.35, .5, 1.7)); pt('gas', 'wgas', 'Проба воздуха', V(.3, 1.15, .85)); pt('joint', 'wjoint', 'Сварной шов', V(.12, 1.0, 0)); w.src = V(x + .1, .9, z); welds.push(w); return w;
}
/* ---------- реквизит: одинаковые модели рисуются одним вызовом ---------- */
const placed = {};
export function prop(k, x, z, { ry = 0, rx = 0, rz = 0, y = 0, s = 1, r = 0 } = {}) { (placed[k] ??= []).push(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s))); if (r) colliders.push({ x, z, r, h: y + P3[k].size.y * s }); }
function flushProps(scene) { for (const k in placed) for (const p of P3[k]) { const o = new THREE.InstancedMesh(p.g, p.m, placed[k].length); placed[k].forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = !/stones|branches/.test(k) && !(LITE && P3[k].size.y < .62); /* на телефоне тень мелочи не стоит команды */ o.userData.noAO = /stones|branches|shrub/.test(k); o.receiveShadow = true; o.computeBoundingSphere(); { o.frustumCulled = false; near3.push({ o, m: placed[k], R: p.g.boundingSphere ?? (p.g.computeBoundingSphere(), p.g.boundingSphere), at: [], r: /stones/.test(k) ? 22 : /branches|shrub/.test(k) ? 30 : P3[k].size.y > .7 ? 60 : 32 }); } o.userData.stat = 1; scene.add(o); } }
const near3 = []; let px = 1e9, pz = 1e9;
export function updateProps(x, z, q = 1) { // на телефоне мелочь вдали не рисуется
  if (!LITE) q *= 1.7; if (!near3.length || Math.hypot(x - px, z - pz) < 2) return; px = x; pz = z; for (const e of near3) { const { o, m, r, at } = e; let n = 0; for (const a of m) if (Math.hypot(a.elements[12] - x, a.elements[14] - z) < r * q) { (at[n] ??= new THREE.Sphere()).copy(e.R).applyMatrix4(a); o.setMatrixAt(n++, a); } o.count = n; o.visible = e.on = n > 0; o.instanceMatrix.needsUpdate = true; } }
/* штурвалы одинаковые, а рисовались поштучно: на телефоне все лежат в одном меше, и вершины переписываются только у того, который крутят */
const wheels = [];
export function batchWheels(scene) {
  const by = new Map(); scene.updateMatrixWorld(true); scene.traverse(g => { if (!g.userData.r || !g.userData.dyn || g.children.length !== 1 || !g.children[0].isMesh) return; let v = true; for (let p = g; p; p = p.parent) if (!p.visible) v = false; if (!v) return; const m = g.children[0], l = by.get(m.material); l ? l.push(g) : by.set(m.material, [g]); });
  for (const [mat, l] of by) { if (l.length < 2) continue; const ms = l.map(g => g.children[0]), geo = merge(ms), o = new THREE.Mesh(geo, mat); o.castShadow = ms[0].castShadow; o.receiveShadow = ms[0].receiveShadow; o.frustumCulled = false; o.userData.dyn = 1; scene.add(o); for (const k of ['aId', 'uv']) if (ms[0].geometry.attributes[k]) { const p = ms.map(m => m.geometry.attributes[k]), z = p[0].itemSize, arr = new p[0].array.constructor(p.reduce((s, b) => s + b.count, 0) * z); let w = 0; for (const b of p) { arr.set(b.array, w); w += b.array.length; } geo.setAttribute(k, new THREE.BufferAttribute(arr, z)); } let at = 0; l.forEach((g, i) => { const n = ms[i].geometry.attributes.position.count; wheels.push({ g, m: ms[i], o, at, n, q: g.quaternion.clone() }); at += n; ms[i].visible = false; ms[i].layers.disableAll(); }); }
  return wheels.length;
}
const wv = new THREE.Vector3(), wn = new THREE.Matrix3();
export function turnWheels() { for (const w of wheels) { if (w.q.equals(w.g.quaternion)) continue; w.q.copy(w.g.quaternion); w.g.updateWorldMatrix(true, true); const A = w.m.geometry.attributes, B = w.o.geometry.attributes, M_ = w.m.matrixWorld; wn.getNormalMatrix(M_); for (let i = 0; i < w.n; i++) { wv.fromBufferAttribute(A.position, i).applyMatrix4(M_); B.position.setXYZ(w.at + i, wv.x, wv.y, wv.z); wv.fromBufferAttribute(A.normal, i).applyMatrix3(wn).normalize(); B.normal.setXYZ(w.at + i, wv.x, wv.y, wv.z); } for (const b of [B.position, B.normal]) { b.addUpdateRange(w.at * 3, w.n * 3); b.needsUpdate = true; } } }
/* реквизит, которого нет в кадре, не рисуется: на телефоне дороги сами команды. Когда обновляется карта теней, включается весь */
const frus = new THREE.Frustum(), pvm = new THREE.Matrix4();
export function cullProps(cam, all, f = cam.position) { // f — середина карты теней: дальше 10 м от неё тень реквизита не нужна
  frus.setFromProjectionMatrix(pvm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const e of near3) { if (!e.on) continue; let v = false; for (let i = 0; !v && i < e.o.count; i++) v = all && e.o.castShadow && Math.hypot(e.at[i].center.x - f.x, e.at[i].center.z - f.z) < 10 || frus.intersectsSphere(e.at[i]); e.o.visible = v; }
}
function farJack(S, x, z, a) { // соседние скважины на горизонте
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = a; S.add(g); const Y = M.yellow, t = Math.sin(x) * .22; box(g, M.dark, 8, .4, 1.6, 2, .4, 0); for (const s of [-.8, .8]) { bar(g, Y, V(-1.35, .5, s), V(0, 5.4, 0), .1); bar(g, Y, V(1.3, .5, s), V(0, 5.4, 0), .1); } box(g, M.green, 1.3, 1.6, 1, 3.2, 1.6, 0); box(g, M.blue, .8, .7, .7, 5.2, 1.1, 0); const b = new THREE.Group(); b.position.y = 5.6; b.rotation.z = t; g.add(b); box(b, Y, 7, .5, .3, -.1, 0, 0); box(b, Y, .55, 1.9, .34, -3.8, -.1, 0); for (const s of [-.9, .9]) { const c = box(g, M.dark, 1.5, 1, .25, 2.5, 2.1 + t * 3, s); c.rotation.z = t * 4; bar(g, Y, V(3.6, 2.2, s), V(3.2, 5.5 + t * 3, s), .07); } bar(g, M.steel, V(-4, 1, 0), V(-4, 4.8 - t * 4, 0), .03); cyl(g, M.steel, .2, 1.4, -4, .7, 0);
}
function yard(S) {
  // сбор: выкидные линии скважин идут под землёй до гребёнки БГ-1, трасса обозначена столбиками
  for (const [x, z, t] of [[-43.6, -20.6, 'СК-1 → БГ-1'], [-29.2, -19.2, 'СК-1 → БГ-1'], [-43.6, 5.4, 'СК-2 → БГ-1'], [-30, -1.6, 'СК-2 → БГ-1'], [-43.6, 31.4, 'СК-3 → БГ-1'], [-30, 20, 'СК-3 → БГ-1'], [-21.5, -16.8, 'нефть, 3 линии']]) mark(S, x, z, t);
  // эстакада: нефть С-1 → печь П-1 → резервуары
  const G = M.green, Ye = M.yellow; rack(S, G, [[8.5, 1.9, -17.1], [8.5, 4.4, -17.1], [8.5, 4.4, -26], [15, 4.4, -26], [15, 1.3, -26], [15.2, 1.3, -26]], .14, { from: 1 });
  rack(S, G, [[15, 1.3, -26], [15, 1.3, -28.1], [25.2, 1.3, -28.1], [25.2, 4.4, -28.1], [31.3, 4.4, -28.1], [31.3, 4.4, 0], [31.3, .95, 0], [33, .95, 0]], .16, { from: 1 });
  // общий нефтяной коллектор: любой сепаратор работает на любую печь; П-2 отдаёт нефть в ту же линию на резервуары
  rack(S, G, [[8.5, 4.4, -26], [8.5, 4.4, -32.6], [14.5, 4.4, -32.6], [14.5, 4.4, -37.1]], .14, { from: 1 }); rack(S, G, [[14.5, 1.9, -37.1], [14.5, 4.4, -37.1], [14.5, 4.4, -41], [17, 4.4, -41], [17, 1.3, -41], [17.2, 1.3, -41]], .14, { from: 1 });
  rack(S, G, [[17, 1.3, -41], [17, 1.3, -43.1], [27.2, 1.3, -43.1], [27.2, 4.4, -43.1], [31.3, 4.4, -43.1], [31.3, 4.4, -28.1]], .16, { from: 1 }); mark(S, 15.2, -44.6, 'топливный газ');
  // нефть из резервуаров под дорогой на приём насосов; после насосов через узел учёта в нефтепровод
  pipe(S, G, [[24.7, -.25, -3.95], [24.7, .6, -3.95], [9.3, .6, -3.95]], .19); for (const x of [23.4, 20.4, 14.6, 11.4]) stand(S, x, .6, -3.95, .19); colliders.push({ x0: 9.1, x1: 24.95, z0: -4.15, z1: -3.75, h: .85 }); mark(S, 24.9, -5.2, 'РВС → Н-1, Н-2'); mark(S, 31.9, -1.4, 'РВС → Н-1, Н-2');
  pipe(S, G, [[19.7, 3.7, -2], [13.7, 3.7, -2], [13.7, 3.7, 3.6], [13.7, .85, 3.6], [13.7, .85, 9.8], [13.7, -.25, 9.8]], .16); pipe(S, G, [[11.7, 3.7, -2], [13.75, 3.7, -2]], .14); for (const x of [12.6, 16.6]) { SUPS.push([x, 3.7, -2]); bar(S, M.steel, V(x, 3.8, -2), V(x, 5.1, -2), .02, 6); } SUPS.push([13.7, 3.7, 1.8]); bar(S, M.steel, V(13.7, 3.8, 1.8), V(13.7, 4.9, 1.8), .02, 6);
  valve(S, 13.7, .85, 4.6, { r: .15, along: 'z', wheel: 'up', fix: 1, name: 'вход УУН-1' }); valve(S, 13.7, .85, 8.9, { r: .15, along: 'z', wheel: 'up', fix: 1, name: 'выход УУН-1' }); for (const z of [5.9, 7.4]) { cyl(S, M.blue, .24, .5, 13.7, .85, z, 'z'); for (const q of [-1, 1]) flange(S, V(13.7, .85, z + q * .3), AX.z, .16); cyl(S, M.blue, .05, .34, 13.7, 1.2, z); box(S, M.blue, .26, .2, .2, 13.7, 1.45, z, .03); } for (const z of [5.3, 6.65, 8.1]) stand(S, 13.7, .85, z, .16); sign(S, 'УУН-1\nузел учёта нефти', 13.42, 1.25, 6.65, 1.1, .42, '#e9e7df', '#111', -Math.PI / 2); cyl(S, M.steel, .02, 1.2, 13.46, .6, 6.65, 'y', undefined, 6); colliders.push({ x0: 13.4, x1: 13.95, z0: 3.4, z1: 10, h: 1.3 }); mark(S, 14.6, 10.3, 'нефтепровод на ЦПС');
  // газ: С-1 → К-1; сбросы и предохранительные клапаны → факельный коллектор с уклоном к сепаратору СФ-1
  pipe(S, Ye, [[-5.5, 4.4, -23.4], [-5.5, 4.4, -25.8]], .125); SUPS.push([-5.5, 4.4, -24.6]); box(S, M.steel, .17, 4.1, .17, -5.5, 2.1, -24.6); box(S, M.concrete, .6, .3, .6, -5.5, .1, -24.6); colliders.push({ x: -5.5, z: -24.6, r: .28, h: 4 });
  rack(S, Ye, [[-9.6, 5.5, -34.6], [39, 5.1, -34.6], [39, 5.1, -38], [39, 1.95, -38]], .13, { from: 0, skip: [[4, -34, 1.2]] });
  // топливный газ: редуцирующий шкаф берёт газ после К-1 и по подземной линии питает П-1 и Ф-1
  { const g = new THREE.Group(); g.position.set(-1.2, 0, -30); S.add(g); pad(g, 2.2, 1.4, 0, 0, .16); box(g, M.yellow, 1.3, 1.1, .6, 0, 1, 0, .03); for (const q of [-.4, .4]) box(g, M.dark, .06, .4, .06, q, .3, 0); sign(g, 'ГРПШ\nтопливный газ', 0, 1.1, .31, .95, .42, '#e0b514', '#111'); pipe(g, Ye, [[-.95, -.2, 0], [-.95, .9, 0], [-.6, .9, 0]], .05); pipe(g, Ye, [[.6, .9, 0], [.95, .9, 0], [.95, -.2, 0]], .05); solid(g, -1.05, 1.05, -.35, .35, 1.6); } mark(S, 12.4, -22.6, 'топливный газ'); mark(S, 33.8, -36.6, 'топливный газ'); mark(S, -7.6, -27.2, 'газопровод на УКПГ', Math.PI / 2);
  // подземная аварийная ёмкость: люк, насос и дыхательная труба с огнепреградителем
  { const g = new THREE.Group(); g.position.set(-18.6, 0, -21.6); S.add(g); pad(g, 3.6, 2.4, 0, 0, .18); cyl(g, M.steel, .42, .3, -.8, .33, 0); flange(g, V(-.8, .5, 0), AX.y, .28); cyl(g, M.blue, .16, .9, .1, .75, 0); cyl(g, M.dark, .22, .1, .1, .3, 0); pipe(g, M.steel, [[1.1, -.2, 0], [1.1, 3.4, 0]], .06, 0, { vent: 1 }); cyl(g, M.silver, .13, .3, 1.1, 3.1, 0); cyl(g, M.dark, .15, .06, 1.1, 3.46, 0, 'y', .03); sign(g, 'ЕА-1 аварийная ёмкость', 0, 1.35, .6, 1.5, .26, '#e9e7df', '#111'); for (const q of [-.6, .6]) cyl(g, M.steel, .02, 1.3, q, .65, .57, 'y', undefined, 6); solid(g, -1.3, 1.3, -.45, .65, 1.2); }
  // сварочный пост: щит с нарядами-допусками и инструмент звена
  { const g = new THREE.Group(); g.position.set(-10.4, 0, 2.6); S.add(g); for (const q of [-.7, .7]) box(g, M.steel, .07, 2, .07, q, 1, 0); box(g, M.blue, 1.6, 1.1, .06, 0, 1.4, 0, .01); sign(g, 'СВАРОЧНЫЙ ПОСТ', 0, 1.82, -.04, 1.4, .2, '#27548a', '#f3f1ea', Math.PI); for (const q of [-.45, 0, .45]) box(g, M.white, .32, .44, .02, q, 1.35, -.04); solid(g, -.8, .8, -.08, .08, 2); Object.assign(post, { k: 'wpost', type: 'wpost', label: 'Сварочный пост', p: V(-10.4, 1.35, 2.5), m: null }); }
  // места огневых работ
  weldSite(S, 'W1', 'Резерв СК-2, уч. 4', -31.6, -5); weldSite(S, 'W2', 'Водовод В-1, уч. 2', -16, 22.6); weldSite(S, 'W3', 'Пенопровод РВС, уч. 1', 34.6, -27);
  // навес насосной
  for (const x of [8.5, 17, 25.5]) for (const z of [-4.6, 1.8]) { box(S, M.steel, .16, 4.9, .16, x, 2.45, z); colliders.push({ x, z, r: .2, h: 5 }); } for (const z of [-4.6, 1.8]) beam(S, M.steel, V(8, 4.95, z), V(26, 4.95, z), .16, .26); corrugated(S, M.roof, 19, 8, 17, 5.25, -1.4, 0, -Math.PI / 2 + .05);
  // забор
  const mesh = canvasTex(64, 64, g => { g.clearRect(0, 0, 64, 64); g.strokeStyle = '#8d9294'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }); mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 3), t = mesh.clone(); t.repeat.set(L * 7, 15); const f = dyn(new THREE.Mesh(new THREE.PlaneGeometry(L, 2.1), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, metalness: .3, roughness: .55 }))); f.position.set((x0 + x1) / 2, 1.1, (z0 + z1) / 2); f.rotation.y = -Math.atan2(z1 - z0, x1 - x0); S.add(f); for (let i = 0; i <= n; i++) cyl(S, M.steel, .035, 2.4, x0 + (x1 - x0) * i / n, 1.2, z0 + (z1 - z0) * i / n, 'y', undefined, 8); bar(S, M.steel, V(x0, 2.15, z0), V(x1, 2.15, z1), .02, 6); };
  fence(-56, -46, 58, -46); fence(-56, 42, -4, 42); fence(4, 42, 58, 42); fence(-56, -46, -56, 42); fence(58, -46, 58, 42); for (const s of [-4, 4]) { box(S, M.concrete, .5, 5.2, .5, s, 2.6, 42); box(S, M.hazard, .54, .9, .54, s, .6, 42); colliders.push({ x0: s - .25, x1: s + .25, z0: 41.75, z1: 42.25, h: 5.2 }); } /* габарит проезда 5 м: вахтовка высотой 3,5 м */ { const p = dyn(new THREE.Group()); p.position.set(-3.6, 1.05, 41.2); S.add(p); box(S, M.grey, .3, 1.15, .34, -3.75, .575, 41.2, .02); for (let i = 0; i < 6; i++) box(p, i % 2 ? M.dy.white : M.dy.red, 1.27, .12, .12, .64 + i * 1.27, 0, 0); S.userData.gate = p; } for (const q of [0, 1]) sign(S, 'НЕФТЕПРОМЫСЕЛ № 3', 0, 5.5, q ? 41.95 : 42.11, 6, .8, '#27548a', '#f3f1ea', q * Math.PI); box(S, M.steel, 8.2, .1, .1, 0, 5.05, 42); for (const s of [-2.8, 0, 2.8]) box(S, M.steel, .07, .9, .07, s, 5.5, 42.06);
  // прожекторные мачты и ЛЭП
  const l = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b0, emissiveIntensity: 0 }); S.userData.lamps = []; for (const [x, y, z] of LOCAL) { box(S, M.dark, 1.3, .07, .16, x, y + .12, z, .02); const o = still(new THREE.Mesh(new THREE.BoxGeometry(1.2, .035, .10), l)); o.position.set(x, y + .07, z); S.add(o); } for (const [x, z] of LAMPS) { cyl(S, M.concrete, .2, 9, x, 4.5, z, 'y', .12); for (const s of [-.35, .35]) box(S, M.dark, .5, .4, .2, x + s, 9, z, .03); for (const s of [-.35, .35]) for (const q of [-.11, .11]) { const o = still(new THREE.Mesh(new THREE.PlaneGeometry(.42, .32), l)); o.position.set(x + s, 9, z + q); o.rotation.y = q < 0 ? Math.PI : 0; S.add(o); } S.userData.lamps.push({ x, z, l }); colliders.push({ x, z, r: .28, h: 9 }); }
  const poles = []; for (let i = 0; i < 9; i++) { const x = -70 + i * 26, z = 50; cyl(S, M.wood, .16, 10, x, 5, z, 'y', .11, 10); box(S, M.wood, 2.4, .14, .14, x, 9.4, z).rotation.y = Math.PI / 2; poles.push(x); } for (let i = 0; i < 8; i++) for (const s of [-1.1, 0, 1.1]) add(S, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(poles[i], 9.6, 50 + s), V(poles[i] + 13, 8.1, 50 + s), V(poles[i + 1], 9.6, 50 + s)), 14, .015, 4), M.dark).castShadow = false;
  for (const s of [-.6, 0, .6]) add(S, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(8, 9.6, 50 + s), V(-1, 9.4, 42), V(-10.2 + s, 2.6, 33.2)), 16, .015, 4), M.dark);
  // бытовка: вагончик на санях, печная труба, крыльцо; здесь греются и обедают
  { const g = new THREE.Group(), c = CABIN; g.position.set(c.x, 0, c.z); S.add(g); for (const z of [-.85, .85]) box(g, M.dark, 7.2, .2, .22, 0, .16, z, .02); box(g, M.white, 6.8, 2.45, 2.5, 0, 1.5, 0, .04); for (const q of [-1, 1]) { corrugated(g, M.siding, 6.86, 2.45, 0, 1.5, q * 1.29, q > 0 ? 0 : Math.PI); corrugated(g, M.siding, 2.56, 2.45, q * 3.44, 1.5, 0, q * Math.PI / 2); for (const w of [-1, 1]) box(g, M.blue, .12, 2.5, .12, q * 3.43, 1.5, w * 1.28); }
    box(g, M.roof, 7.1, .14, 2.9, 0, 2.82, 0, .03); for (const x of [-2.3, 1.1, 2.4]) { box(g, win, .95, .8, .06, x, 1.75, -1.34); for (const y of [2.18, 1.32]) box(g, M.blue, 1.07, .07, .1, x, y, -1.35); for (const e of [-.5, .5]) box(g, M.blue, .06, .9, .1, x + e, 1.75, -1.35); } box(g, M.blue, .9, 2, .08, -.6, 1.36, -1.34, .01); box(g, M.steel, .05, .16, .06, -.25, 1.32, -1.4); sign(g, 'БЫТОВКА', -.6, 2.56, -1.42, 1.5, .28, '#27548a', '#f3f1ea', Math.PI);
    for (let i = 0; i < 2; i++) box(g, M.steel, 1.2, .05, .34, -.6, .32 - i * .16, -1.55 - i * .32); for (const x of [-1.15, -.05]) bar(g, M.yellow2, V(x, .2, -1.95), V(x, 1.1, -1.95), .02, 6), bar(g, M.yellow2, V(x, 1.1, -1.95), V(x, 1.3, -1.38), .02, 6); cyl(g, M.dark, .07, 1.5, 2.9, 3.3, .5); cyl(g, M.dark, .12, .05, 2.9, 4.1, .5); // крыльцо и труба печки
    solid(g, -3.5, 3.5, -1.35, 1.35, 2.9); colliders.push({ x: c.x - 1.15, z: c.z - 1.95, r: .06, h: 1.1 }, { x: c.x - .05, z: c.z - 1.95, r: .06, h: 1.1 }); store.points.cabin = { k: 'cabin', type: 'cabin', label: 'Бытовка', p: V(c.x - .6, 1.4, c.z - 1.4), m: null }; }
  // место для курения: у шлагбаума, в 14 м от ближайшего оборудования; навес, лавка, урна, ящик с песком
  { const g = new THREE.Group(); g.position.set(11.6, 0, 37.4); S.add(g); pad(g, 4, 2.6, 0, 0, .04); for (const x of [-1.8, 1.8]) for (const z of [-1.1, 1.1]) { box(g, M.blue, .08, z > 0 ? 2.5 : 2.3, .08, x, z > 0 ? 1.3 : 1.2, z); colliders.push({ x: 11.6 + x, z: 37.4 + z, r: .08, h: 2.4 }); } corrugated(g, M.roof, 4.3, 3, 0, 2.52, 0, 0, -Math.PI / 2 - .08); corrugated(g, M.siding, 3.7, 1.5, 0, 1.0, 1.16, Math.PI);
    for (let i = 0; i < 3; i++) box(g, M.wood, 2.1, .045, .13, -.3, .52, .62 + i * .15); for (const x of [-1.15, .55]) box(g, M.dark, .07, .42, .4, x, .3, .77); colliders.push({ x0: 10.2, x1: 12.45, z0: 37.95, z1: 38.45, h: .55 }); // лавка
    cyl(g, M.red, .17, .5, 1.25, .35, .7); cyl(g, M.dark, .15, .03, 1.25, .6, .7); colliders.push({ x: 12.85, z: 38.1, r: .2, h: .6 }); box(g, M.red, .7, .5, .45, 1.3, .35, -.75, .02); sign(g, 'ПЕСОК', 1.3, .36, -.985, .5, .16, '#a81e17', '#fff', Math.PI); colliders.push({ x0: 12.5, x1: 13.3, z0: 36.4, z1: 36.9, h: .6 }); }
  // бочки, ящики, буровая вышка вдали
  const BARS = [['Barrel_01', 9.2, 8.4], ['barrel_03', 9.95, 8.9], ['Barrel_01', 9.35, 9.35], ['Barrel_02', 10.1, 9.7], ['barrel_03', -9, 10.6], ['Barrel_02', -9.75, 10.2], ['barrel_03', -9.55, 11], ['Barrel_01', 27.4, -31], ['barrel_03', 28.1, -31.4], ['Barrel_01', -19, -25], ['Barrel_02', -27, 31], ['barrel_03', -27.7, 30.6], ['Barrel_01', 7.6, -23.5], ['Barrel_02', 8.3, -23.2]]; BARS.forEach(([k, x, z], i) => prop(k, x, z, { ry: i * 1.7, r: .33 }));
  for (const [k, x, z, o] of [
    ['wooden_crate_02', -8.7, 7, { ry: .2, r: .6 }], ['wooden_crate_01', -8.65, 7.05, { ry: .35, y: .47 }], ['wooden_crate_01', -8.8, 5.8, { ry: -.2, r: .45 }], ['wooden_crate_02', 10.6, 4.6, { ry: -.3, r: .6 }], ['wooden_crate_02', -20, 32, { ry: .5, r: .6 }],
    ['old_tyre', -10.2, 8.5, { rx: Math.PI / 2, y: .083, r: .3 }], ['old_tyre', -10.15, 8.55, { rx: Math.PI / 2, y: .248 }], ['old_tyre', -10.25, 8.5, { rx: Math.PI / 2, y: .413 }], ['old_tyre', -9.55, 8.0, { rx: -.32, ry: 1.2, y: .02 }], ['rusted_wheel_rim_01', -10.9, 9.2, { rx: Math.PI / 2, y: .08, ry: .5 }], ['old_tyre', 27.2, 12.4, { rx: Math.PI / 2, y: .083, r: .3 }],
    ['portable_generator', 17.6, 24.6, { ry: .3, r: .5 }], ['metal_jerrycan', 18.4, 25, { ry: 1.1, r: .2 }], ['metal_jerrycan', 18.6, 24.5, { ry: .3 }], ['old_military_compressor', 8.6, 5.4, { ry: 1.9, r: .75 }], ['portable_welding_cart', -8.3, 3.9, { ry: 2.2, r: .45 }], ['propane_tank', -8.4, 4.8, { r: .2 }], ['propane_tank', -8.05, 5.05, { ry: 2 }], ['propane_tank', 28.6, 21.6, { r: .2 }], ['propane_tank', 28.6, 21.2, { ry: 1, r: .2 }],
    ['ladder_sectioned_01', 7.35, 4.6, { ry: Math.PI / 2, rx: -.13, y: 0 }], ['rusted_spade_01', 7.25, 5.7, { ry: Math.PI / 2, rx: -.1, y: .02 }], ['tool_cart', -3.4, -16.2, { ry: .4, r: .6 }], ['metal_toolbox', -3.3, -16.2, { ry: .6, y: .93 }], ['metal_tool_chest', 25.2, -21.6, { ry: -.4, y: .0, r: .4 }], ['utility_box_02', -10.4, 33.6, { ry: 0, r: .5 }], ['utility_box_02', 30.6, 8.8, { ry: -Math.PI / 2, r: .5 }], ['utility_box_02', -17.4, -26, { ry: Math.PI / 2, r: .5 }], ['utility_box_02', 7.2, -1.2, { ry: Math.PI / 2, r: .5 }],
    ['covered_car', 9.6, 18.2, { ry: Math.PI / 2 + .1 }], ['covered_car', 33.6, 30.5, { ry: .06 }], ['hand_truck', 12.2, 5.4, { ry: .7, r: .3 }]]) prop(k, x, z, o);
  colliders.push({ x0: 7.3, x1: 11.9, z0: 17.2, z1: 19.2, h: 1.25 }, { x0: 32.6, x1: 34.6, z0: 28.2, z1: 32.8, h: 1.25 });
  // бетонные блоки у въезда и вдоль проезда, сигнальные столбики
  for (const [x, z, a] of [[-6.2, 38.5, 1.5], [-6.3, 36.7, 1.62], [6.2, 38.5, 1.6], [6.25, 36.7, 1.5], [-20.6, -7.2, .05], [-18.9, -7.1, -.04], [32.2, -8.6, 1.55], [32.25, -10.3, 1.62], [35, 18.4, .1]]) { prop('concrete_road_barrier_02', x, z, { ry: a }); const c = Math.abs(Math.cos(a)) > .7; colliders.push({ x0: x - (c ? .8 : .22), x1: x + (c ? .8 : .22), z0: z - (c ? .22 : .8), z1: z + (c ? .22 : .8), h: 1.1 }); }
  for (const [x, z] of [[8, -5.2], [26, -5.2], [8, 2.6], [26, 2.6], [32.8, -4.6], [32.8, 4.6], [-7, -16], [7.6, -15.6], [-7.6, 9.9], [7.6, 9.9], [-3, 29.3], [-13, 29.3]]) { cyl(S, M.hazard, .07, 1, x, .5, z); cyl(S, M.dark, .072, .16, x, .72, z); cyl(S, M.dark, .072, .16, x, .36, z); ball(S, M.hazard, .07, x, 1, z, 1, .5, 1); colliders.push({ x, z, r: .1, h: 1 }); }
  // кабельные лотки, трубы в теплоизоляции, валежник
  for (const [a, b] of [[[7.2, -1.9], [7.2, -15]], [[-2.6, 28.5], [-2.6, 17.4]], [[-17.4, -27], [-17.4, -34]]]) { const A = V(a[0], .14, a[1]), B = V(b[0], .14, b[1]); for (const q of [-.07, 0, .07]) bar(S, q ? M.rubber : M.dark, A.clone().add(V(q, 0, 0)), B.clone().add(V(q, 0, 0)), .022, 6); const n = Math.floor(A.distanceTo(B) / 2.5); for (let i = 0; i <= n; i++) box(S, M.concrete, .34, .1, .16, a[0], .05, THREE.MathUtils.lerp(a[1], b[1], i / n)); }
  for (const [x, z, a] of [[-84, -20, .4], [-95, 34, -.3], [-70, 78, .8], [84, 58, 2.6], [112, 10, 3.4], [38, 96, .2], [-30, -98, 1.1]]) farJack(S, x, z, a);
  const D = new THREE.Group(); D.position.set(-96, 0, -70); S.add(D); lattice(D, M.red, 0, 0, 8, 2.2, 40, 4, .13); box(D, M.grey, 12, 5, 10, 0, 2.5, 0); box(D, M.blue, 14, 3, 4, 14, 1.5, 2); box(D, M.white, 9, 3, 3, -13, 1.5, 4);
  const D2 = new THREE.Group(); D2.position.set(110, 0, -90); S.add(D2); for (const [a, b] of [[0, 0], [17, 6], [-16, 9]]) { cyl(D2, M.tank, 7, 9, a, 4.5, b, 'y', undefined, 40); cyl(D2, M.tank, 7, 1, a, 9.5, b, 'y', .4, 40); }
  // ветроуказатель
  cyl(S, M.white, .06, 7, -12, 3.5, 22, 'y', .04, 10); const w = dyn(new THREE.Group()); w.position.set(-12, 6.9, 22); S.add(w); for (let i = 0, wm = [0xd2431c, 0xe8e4da].map(color => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .8 })); i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.3 - i * .035, .3 - (i + 1) * .035, .5, 20, 1, true), wm[i % 2]); c.rotation.z = Math.PI / 2; c.position.x = .3 + i * .5; c.castShadow = true; w.add(c); } S.userData.sock = w; colliders.push({ x: -12, z: 22, r: .15, h: 7 });
}

/* ---------- земля ---------- */
export const ROADS = [[-35.5, 14, 28, 14, 6], [0, 60, 0, 14, 7], [-26, 14, -26, -36, 5], [-26, -12, 28, -10.5, 5], [28, -36, 28, 34, 5], [-26, 14, -26, 32, 5]];
const PADS = [[-39, -26, 9, 5], [-39, 0, 9, 5], [-39, 26, 9, 5], [-3.5, -20, 11.5, 6], [20, -26, 7, 5], [17, -2, 11, 6], [-13, -30, 7, 5], [5.5, -40, 9.5, 5], [22, -41, 7, 4.5], [-7, 32, 7, 5], [44, 0, 13, 22], [44, -38, 8, 5], [-31.6, -5, 4, 5], [-16, 22.6, 4, 5], [34.6, -27, 4, 5], [0, 9, 10, 8], [23, 25, 8, 6]];
const segDist = (x, z, [a, b, c, d]) => { const dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a - dx * t, z - b - dz * t); };
export const bare = (x, z) => ROADS.some(r => segDist(x, z, r) < r[4] / 2 + .4) || PADS.some(p => Math.abs(x - p[0]) < p[2] && Math.abs(z - p[1]) < p[3]);
function ground(scene) {
  const S = 1024, W = 160, c = canvasTex(S, S, g => { const k = S / W, X = v => (v + W / 2) * k; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.filter = 'blur(7px)'; g.strokeStyle = g.fillStyle = '#e00000'; g.lineCap = 'round'; for (const r of ROADS) { g.lineWidth = r[4] * k; g.beginPath(); g.moveTo(X(r[0]), X(r[1])); g.lineTo(X(r[2]), X(r[3])); g.stroke(); } for (const p of PADS) g.fillRect(X(p[0] - p[2]), X(p[1] - p[3]), p[2] * 2 * k, p[3] * 2 * k); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(3px)'; g.strokeStyle = '#00b000'; g.lineWidth = .55 * k; for (const r of ROADS) for (const s of [-.95, .95]) { const h = Math.abs(r[0] - r[2]) > Math.abs(r[1] - r[3]); g.beginPath(); g.moveTo(X(r[0] + (h ? 0 : s)), X(r[1] + (h ? s : 0))); g.lineTo(X(r[2] + (h ? 0 : s)), X(r[3] + (h ? s : 0))); g.stroke(); } g.filter = 'blur(5px)'; g.fillStyle = '#0000c0'; for (const [x, z, r] of [[-43.6, -26, 1.7], [-43.6, 0, 1.4], [-43.6, 26, 1.6], [16, -2.3, 1.2], [13.2, -1, 1], [-13, -28.3, 1.3], [9.6, 9, 1.2], [9.5, 18, 1.1], [3.5, -17, 1.2]]) for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(X(x + Math.sin(i * 5 + x) * r * .7), X(z + Math.cos(i * 3 + z) * r * .7), r * k * .5, r * k * .35, i, 0, 7); g.fill(); } g.filter = 'none'; }); c.colorSpace = THREE.NoColorSpace; c.flipY = false;
  const m = LITE ? new THREE.MeshLambertMaterial({ transparent: true }) : new THREE.MeshStandardMaterial({ roughness: .95, transparent: true });
  if (LITE) groundLite(m, c); else m.onBeforeCompile = s => {
    for (const [k, t] of [['A', 'steppe'], ['S', 'soil'], ['B', 'road'], ['U', 'mud'], ['W', 'snow']]) { s.uniforms['t' + k] = { value: T[t] }; s.uniforms['n' + k] = { value: T[t + '_n'] }; } Object.assign(s.uniforms, { tM: { value: c }, tR: { value: T.rust }, uSnow: uni.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG;uniform sampler2D tA,nA,tS,nS,tB,nB,tU,nU,tW,nW,tM,tR;uniform float uSnow;vec3 gN;float gWet,gS;float lu(vec3 c){return dot(c,vec3(.33));}
      vec2 rot(vec2 p){return vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 mk=texture2D(tM,vG/160.+.5).rgb;if(max(abs(vG.x),abs(vG.y))>79.)mk=vec3(0.);vec2 r2=rot(vG);
      float n1=texture2D(tR,vG*.021).r*1.9,n2=texture2D(tR,r2*.0063+.3).r*1.9,n3=texture2D(tR,vG*.13).g*2.3,n4=texture2D(tR,r2*.052).r*1.9;
      vec3 a=mix(texture2D(tA,vG*.27).rgb,texture2D(tA,r2*.11+.4).rgb,.4)*vec3(.66,.73,.69),so=mix(texture2D(tS,vG*.34).rgb,texture2D(tS,r2*.11).rgb,.35)*vec3(1.55,1.85,2.4),b=mix(texture2D(tB,vG*.66).rgb,texture2D(tB,r2*.21).rgb,.35)*vec3(1.42,1.45,1.50),u=texture2D(tU,r2*.36).rgb*1.6;
      // шаги смешивания учитывают высоту зерна: камни торчат из грунта, трава наползает на обочину
      float hs=lu(so)/.17-1.,hb=lu(b)/.2-1.,ha=lu(a)/.165-1.;
      float ks=smoothstep(.36,.60,n1*.45+n4*.35+(hs-ha)*.10+mk.r*.95-.12),kb=smoothstep(.42,.62,mk.r+(n3-.45)*.42+(hb-hs)*.09),ku=smoothstep(.30,.62,mk.g*.95+(n4-.45)*.35-hb*.08)*kb;
      a*=.72+n2*.42+n4*.18;so*=.74+n1*.5;b*=.70+n1*.40+n4*.18;b=mix(b,so*1.05,smoothstep(.45,.75,n4)*.45);
      vec3 al=mix(a,so,ks);al=mix(al,b,kb);al=mix(al,mix(u,b*.62,.45),ku*.8);
      gWet=smoothstep(.25,.62,mk.b*1.1+(n3-.45)*.5);al=mix(al,al*.35+vec3(.006,.004,.002),smoothstep(.05,.3,mk.b*1.1+(n3-.45)*.4)*.8);al=mix(al,vec3(.014,.011,.009),gWet*.92);
      gN=texture2D(nA,vG*.27).xyz;gN=mix(gN,texture2D(nS,vG*.34).xyz,ks);gN=mix(gN,texture2D(nB,vG*.66).xyz,kb);gN=mix(gN,texture2D(nU,r2*.36).xyz,ku*.7);gN=gN*2.-1.;gN.xy*=1.-gWet*.85;
      gS=uSnow*smoothstep(.10,.45,1.06-mk.r*.56-mk.g*.62-gWet*.6+(n3-.45)*.6+(n4-.45)*.5*mk.r-hb*.06*mk.r);vec3 sc=texture2D(tW,vG*.16).rgb*vec3(1.02,.985,.965)*(.90+n1*.12);sc=mix(sc,sc*vec3(.80,.78,.76),kb*.35);al=mix(al,sc,gS);
      vec3 sN=mix(texture2D(nW,vG*.16).xyz,texture2D(nW,r2*.045).xyz,.5)*2.-1.;gN=mix(gN,vec3(sN.xy*1.5,sN.z),gS);
      diffuseColor.rgb=al;diffuseColor.a=1.-smoothstep(70.,150.,length(vG));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.95,.14,gWet),.68,gS);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(gN.x*1.25,gN.z,-gN.y*1.25,0.)).xyz);');
  };
  const g = new THREE.PlaneGeometry(400, 400); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = -1; scene.add(o);
}
// та же земля для телефона: около 9 выборок вместо 19, снег и грунт считаются раздельно
function groundLite(m, c) {
  m.onBeforeCompile = s => {
    for (const [k, t] of [['A', 'steppe'], ['S', 'soil'], ['B', 'road'], ['U', 'mud'], ['W', 'snow']]) s.uniforms['t' + k] = { value: T[t] }; for (const [k, t] of [['S', 'soil'], ['B', 'road'], ['W', 'snow']]) s.uniforms['n' + k] = { value: T[t + '_n'] }; Object.assign(s.uniforms, { tM: { value: c }, tR: { value: T.rust }, uSnow: uni.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG;uniform sampler2D tA,tS,nS,tB,nB,tU,tW,nW,tM,tR;uniform float uSnow;vec3 gN;float gWet;float lu(vec3 c){return dot(c,vec3(.33));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 mk=texture2D(tM,vG/160.+.5).rgb;if(max(abs(vG.x),abs(vG.y))>79.)mk=vec3(0.);vec2 r2=vec2(vG.x*.8-vG.y*.6,vG.x*.6+vG.y*.8);
      vec3 q1=texture2D(tR,vG*.021).rgb,q2=texture2D(tR,r2*.085).rgb;float n1=q1.r*1.9,n2=q1.g*2.3,n3=q2.g*2.3,n4=q2.r*1.9,kb,hb;vec3 al,b=texture2D(tB,vG*.66).rgb*vec3(1.42,1.45,1.50);hb=lu(b)/.2-1.;gN=texture2D(nB,vG*.66).xyz;float ds=(1.-smoothstep(6.,26.,length(vViewPosition)));
      if(uSnow<.5){vec3 a=texture2D(tA,vG*.27).rgb*vec3(.66,.73,.69),so=texture2D(tS,vG*.34).rgb*vec3(1.55,1.85,2.4),u=texture2D(tU,r2*.36).rgb*1.6;
        float hs=lu(so)/.17-1.,ha=lu(a)/.165-1.,ks=smoothstep(.36,.60,n1*.45+n4*.35+(hs-ha)*.10+mk.r*.95-.12);kb=smoothstep(.42,.62,mk.r+(n3-.45)*.42+(hb-hs)*.09);float ku=smoothstep(.30,.62,mk.g*.95+(n4-.45)*.35-hb*.08)*kb;
        a*=.72+n2*.42+n4*.18;so*=.74+n1*.5;b*=.70+n1*.40+n4*.18;b=mix(b,so*1.05,smoothstep(.45,.75,n4)*.45);al=mix(mix(a,so,ks),b,kb);al=mix(al,mix(u,b*.62,.45),ku*.8);
        gWet=smoothstep(.25,.62,mk.b*1.1+(n3-.45)*.5);al=mix(al,al*.35+vec3(.006,.004,.002),smoothstep(.05,.3,mk.b*1.1+(n3-.45)*.4)*.8);al=mix(al,vec3(.014,.011,.009),gWet*.92);
        gN=mix(texture2D(nS,vG*.34).xyz,gN,kb)*2.-1.;gN.xy*=(1.-gWet*.85)*(.35+.65*ds);
      }else{kb=smoothstep(.42,.62,mk.r+(n3-.45)*.42);b*=.70+n1*.40+n4*.18;gWet=smoothstep(.25,.62,mk.b*1.1+(n3-.45)*.5);al=mix(b,vec3(.014,.011,.009),gWet*.92);float gS=smoothstep(.10,.45,1.06-mk.r*.56-mk.g*.62-gWet*.6+(n3-.45)*.6+(n4-.45)*.5*mk.r-hb*.06*mk.r);
        vec3 sc=texture2D(tW,vG*.16).rgb*vec3(1.02,.985,.965)*(.90+n1*.12);sc=mix(sc,sc*vec3(.80,.78,.76),kb*.35);al=mix(al,sc,gS);vec3 sN=mix(texture2D(nW,vG*.16).xyz,texture2D(nW,r2*.045).xyz,.5)*2.-1.;gN=mix(gN*2.-1.,vec3(sN.xy*1.5,sN.z),gS);gWet*=1.-gS;}
      diffuseColor.rgb=al;diffuseColor.a=1.-smoothstep(70.,150.,length(vG));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(gN.x*1.25,gN.z,-gN.y*1.25,0.)).xyz);')
      .replace('#include <opaque_fragment>', `if(gWet>.02){vec3 v=normalize(vViewPosition);float f=.03+.97*pow(1.-max(dot(normal,v),0.),5.);outgoingLight+=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.01))*f*gWet*1.4;}\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'gl';
}
function rnd(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/* ---------- трава, кусты, камни: вблизи сканированные кустики, вдали их же снимки на плоскостях ---------- */
let veg; const GR = ['grass_medium_02_0', 'grass_medium_02_2', 'grass_medium_02_1', 'grass_medium_02_3', 'grass_medium_02_4'];
function vegetation(scene, dense, renderer) {
  const R = rnd(77), d = new THREE.Object3D(), map = P3[GR[0]][0].m.map, straw = `{float l=dot(diffuseColor.rgb,vec3(.3,.5,.2));diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.1,.95,.7),vec3(1.38,1.05,.64)*(l*2.5+.075),.8);}`;
  const wind = s => { Object.assign(s.uniforms, { uT: uni.time, uW: uni.wind, uSnow: uni.snow }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uSnow;uniform vec2 uW;varying float vH;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vH=position.y;transformed.y*=1.-uSnow*.45;vec2 ip=instanceMatrix[3].xz;float gu=sin(uT*1.1+ip.x*.11+ip.y*.09)*.5+.5;transformed.xz+=(mat2(instanceMatrix[0].x,instanceMatrix[2].x,instanceMatrix[0].z,instanceMatrix[2].z)*uW)*(.05+gu*.16+.05*sin(uT*5.+ip.x*3.+ip.y*2.)*(.3+gu))*position.y*position.y*2.2;`); };
  const lit = (s, tint) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;varying float vH;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(mix(normalize(vNormal)*(gl_FrontFacing?1.:-1.),(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.93));vec3 nonPerturbedNormal=normal;').replace('#include <color_fragment>', `${tint}\n#include <color_fragment>\ndiffuseColor.rgb*=smoothstep(-.12,.30,vH)*.75+.35;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.82,.88),uSnow*smoothstep(.1,.35,vH)*.45);`); };
  const GM = o => LITE ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial({ roughness: .9, ...o }), near = m => { const q = GM({ map: m, alphaTest: .45, side: 2 }); q.onBeforeCompile = s => { wind(s); lit(s, straw); }; q.customProgramCacheKey = () => 'grass'; return q; }, mat = near(map);
  // снимок пучка: те же модели, вид сбоку
  const IW = 512, IH = 256, rt = new THREE.WebGLRenderTarget(IW, IH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType }), is = new THREE.Scene(), ic = new THREE.OrthographicCamera(-1.1, 1.1, 1.06, -.04, -5, 5), im = [map].map(m => { const q = new THREE.MeshBasicMaterial({ map: m, alphaTest: .4, side: 2, toneMapped: false }); q.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=(modelMatrix*vec4(position,1.)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', straw + 'diffuseColor.rgb*=smoothstep(-.1,.5,vH)*.7+.4;'); }; return q; });
  for (let i = 0; i < 52; i++) { const k = R() < .6 ? R() * 3 | 0 : 3 + (R() * 2 | 0), o = new THREE.Mesh(P3[GR[k]][0].g, im[0]); const u = (R() + R() + R() - 1.5) / 1.5; o.position.set(u * .95, 0, (R() - .5) * 2); o.rotation.y = R() * 6; o.scale.setScalar((1.15 + R() * 1.3) * (1 - Math.abs(u) * .45) * (k < 3 ? 1.5 : 1.1)); is.add(o); }
  const pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(); renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color().setRGB(.16, .115, .065), 0); renderer.clear(); renderer.render(is, ic); renderer.setRenderTarget(null); renderer.setClearColor(pc, pa);
  const pl = new THREE.PlaneGeometry(2.2, 1.1); pl.translate(0, .51, 0); const cp = [0, 1.05, 2.1].map(a => pl.clone().rotateY(a)), cg = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]]) cg.setAttribute(n, new THREE.Float32BufferAttribute(cp.flatMap(g => [...g.attributes[n].array]), k)); cg.setIndex(cp.flatMap((g, k) => [...g.index.array].map(i => i + k * 4)));
  const cm = GM({ map: rt.texture, alphaTest: .3, side: 2 }); cm.onBeforeCompile = s => { wind(s); lit(s, ''); };
  // куртины
  const CL = [], n = dense ? 7200 : 3000; let guard = 0; const dens = (x, z) => Math.sin(x * .21 + Math.sin(z * .13) * 2) + Math.cos(z * .19 + x * .07) + Math.sin(x * .053 - z * .047) * 1.1;
  while (CL.length < n && guard++ < n * 8) { const inn = R() < .72, a = R() * TAU, q = 50 + Math.pow(R(), .7) * 85, x = inn ? -56 + R() * 114 : Math.cos(a) * q, z = inn ? -46 + R() * 88 : Math.sin(a) * q; if (bare(x, z) || dens(x, z) + R() * 2.6 < .1) continue; const edge = bare(x + 1.4, z) || bare(x - 1.4, z) || bare(x, z + 1.4) || bare(x, z - 1.4), T_ = []; for (let i = 0; i < (edge ? 5 : 10); i++) { const b = R() * TAU, r = Math.sqrt(R()) * 1.1, k = R() < .72 ? R() * 3 | 0 : 3 + (R() * 2 | 0), s = ((edge ? .75 : 1.05) + R() * .8) * (k < 3 ? 1.55 : 1.15); d.position.set(x + Math.cos(b) * r, -.015, z + Math.sin(b) * r); d.rotation.set(0, R() * TAU, 0); d.scale.set(s, s * (.85 + R() * .4), s); d.updateMatrix(); T_.push([k, d.matrix.clone()]); } d.position.set(x, -.03, z); d.rotation.set(0, R() * 6, 0); const s = (edge ? .55 : .8) + R() * .45; d.scale.set(s, s * (.8 + R() * .45), s); d.updateMatrix(); CL.push({ x, z, T: T_, M: d.matrix.clone(), c: new THREE.Color().setHSL(.09 + R() * .05, .25, .72 + R() * .24) }); }
  const NR = dense ? 11 : 8, cap = dense ? 1100 : 260, nm = GR.map((k, i) => { const o = new THREE.InstancedMesh(P3[k][0].g, mat, cap); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.userData.noAO = true; scene.add(o); return o; }), fm = new THREE.InstancedMesh(cg, cm, n); fm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); fm.frustumCulled = false; fm.receiveShadow = true; fm.userData.noAO = true; scene.add(fm);
  veg = { CL, NR, nm, fm, x: 1e9, z: 1e9, near: true };
  // кусты перекати-поля, валежник, щебень вдоль обочин
  for (let i = 0, g = 0; i < (dense ? 80 : 36) && g < 900; g++) { const x = -58 + R() * 118, z = -48 + R() * 92; if (bare(x, z) || bare(x + 1, z) || bare(x - 1, z) || dens(x, z) < -.4 || colliders.some(c => c.r ? Math.hypot(x - c.x, z - c.z) < c.r + .8 : x > c.x0 - .8 && x < c.x1 + .8 && z > c.z0 - .8 && z < c.z1 + .8)) continue; prop('shrub_02_' + (R() * 4 | 0), x, z, { ry: R() * 6, s: .55 + R() * .5, y: -.02 }); i++; }
  for (let i = 0; i < 26; i++) { const x = -56 + R() * 114, z = -46 + R() * 88; if (!bare(x, z)) prop('dry_branches_medium_01_' + (R() * 3 | 0), x, z, { ry: R() * 6, y: .0 }); }
  const lay = []; for (const r of ROADS) for (let i = 0; i < (dense ? 260 : 90); i++) { const k = R(), hz = Math.abs(r[0] - r[2]) > Math.abs(r[1] - r[3]), o = (r[4] / 2 + (R() + R() - 1) * 1.1) * (R() < .5 ? -1 : 1), x = lerp(r[0], r[2], k) + (hz ? 0 : o), z = lerp(r[1], r[3], k) + (hz ? o : 0); if (Math.abs(z) < 46) lay.push([x, z, .25 + Math.pow(R(), 5) * 1.6]); } for (let i = 0; i < (dense ? 900 : 260); i++) lay.push([-56 + R() * 114, -46 + R() * 88, .2 + Math.pow(R(), 6) * 2.4]);
  for (const [x, z, s] of lay) prop('namaqualand_stones_01_' + (R() * 5 | 0), x, z, { ry: R() * 6, rx: R() * 6, s, y: s * .02 }); for (const k in P3) if (/shrub/.test(k)) for (const p of P3[k]) { p.m.color.setRGB(1.25, 1.02, .78); p.m.alphaTest = .4; p.m.side = 2; }
}
export const resetVeg = () => { if (veg) veg.x = 1e9; };
export function updateVeg(x, z, q = 1) { // пересборка ближней травы, когда игрок сместился
  if (!veg || Math.hypot(x - veg.x, z - veg.z) < 2.5) return; veg.x = x; veg.z = z; const R = veg.NR * q, c = GR.map(() => 0); let f = 0, i = 0; const w = uni.snow.value > 0; for (const q of veg.CL) { if (w && ++i % 5 < 3) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < R) { for (const [k, m] of q.T) { const o = veg.nm[k]; if (c[k] < o.instanceMatrix.count) { o.setMatrixAt(c[k], m); o.setColorAt(c[k]++, q.c); } } } else { veg.fm.setMatrixAt(f, q.M); veg.fm.setColorAt(f++, q.c); } }
  veg.nm.forEach((o, k) => { o.count = c[k]; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; }); veg.fm.count = w ? 0 : f; veg.fm.instanceMatrix.needsUpdate = veg.fm.instanceColor.needsUpdate = true;
}

/* снежные валы: расчищенные обочины и надувы у стен, один вызов отрисовки, видны только зимой */
export let banks = null;
function snowBanks(scene) {
  const R = rnd(19), P = [], I = [], n1 = (x, z) => .5 + .22 * Math.sin(x * .9 + z * .7) + .16 * Math.sin(x * 2.3 - z * 1.9 + 1.7) + .12 * Math.sin(x * .31 + z * .43 + 4), road = (x, z, r0) => ROADS.some(r => r !== r0 && segDist(x, z, r) < r[4] / 2 + .9) || PADS.some(p => Math.abs(x - p[0]) < p[2] + .8 && Math.abs(z - p[1]) < p[3] + .8);
  const strip = (x0, z0, x1, z1, hh, w, skip) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / .55)), tx = (x1 - x0) / L, tz = (z1 - z0) / L, prof = [[-.5, 0], [-.30, .45], [-.08, .92], [.12, 1], [.32, .5], [.5, 0]], K = prof.length; let e = 0; const b0 = P.length / 3;
    for (let i = 0; i <= n; i++) { const q = i / n * L, x = x0 + tx * q, z = z0 + tz * q, on = !skip || !skip(x, z), t = on ? Math.min(1, Math.min(q, L - q) / 1.4) : 0; e += (t - e) * .45; const h = hh * e * (.45 + n1(x, z)); for (const [a, b] of prof) { const o = a * w * (.8 + .4 * n1(z, x)) + .18 * Math.sin(q * 1.3); P.push(x - tz * o, h * b * (.86 + R() * .28) - .02, z + tx * o); } } for (let i = 0; i < n; i++) for (let k = 0; k < K - 1; k++) { const a = b0 + i * K + k; I.push(a, a + 1, a + K, a + 1, a + K + 1, a + K); } };
  for (const r of ROADS) { const L = Math.hypot(r[2] - r[0], r[3] - r[1]), nx = -(r[3] - r[1]) / L, nz = (r[2] - r[0]) / L; for (const s of [-1, 1]) { const o = s * (r[4] / 2 + .75); strip(r[0] + nx * o, r[1] + nz * o, r[2] + nx * o, r[3] + nz * o, .42, 1.5, (x, z) => road(x, z, r)); } }
  for (const [a, b, c, d, h] of [[-7.6, 2.4, 7.6, 2.4, .7], [18, 21.6, 28, 21.6, .75], [-55, -45.2, 56, -45.2, .55], [57.2, -44, 57.2, 40, .55], [-55.2, 40, -55.2, -44, .55], [-54, 41.3, -6, 41.3, .5], [6, 41.3, 56, 41.3, .5], [31, -13.5, 31, 13, .4]]) strip(a, b, c, d, h, 2.1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  const m = new THREE.MeshLambertMaterial({ side: 2 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { tW: { value: T.snow }, nW: { value: T.snow_n } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;uniform sampler2D tW,nW;').replace('#include <color_fragment>', 'diffuseColor.rgb=texture2D(tW,vG*.16).rgb*vec3(1.02,.985,.965)*.97;').replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 sn=texture2D(nW,vG*.32).xyz*2.-1.;vec3 normal=normalize(normalize(vNormal)+(viewMatrix*vec4(sn.x,0.,-sn.y,0.)).xyz*.9);vec3 nonPerturbedNormal=normal;'); }; m.customProgramCacheKey = () => 'bank';
  banks = new THREE.Mesh(g, m); banks.receiveShadow = true; banks.visible = false; scene.add(banks);
}
/* ---------- запекание статики: один меш на материал ---------- */
function bake(root, scene) {
  root.updateMatrixWorld(true); const by = new Map(), keep = [];
  (function walk(o) { if (o.userData.dyn) { keep.push(o); return; } if (o.isMesh) { const k = o.material === M.clad ? M.clad : o.material.userData.fam ?? o.material; if (!by.has(k)) by.set(k, []); by.get(k).push(o); } o.children.forEach(walk); })(root);
  const sg = new THREE.Group(); scene.add(sg); for (const o of keep) { if (o.userData.still) sg.attach(o); else { scene.attach(o); squash(o); } } squash(sg); sg.traverse(o => { if (o.isMesh) o.userData.stat = 1; });
  for (const [mat, list] of by) {
    // крупные материалы делятся на участки: что не видно и не в тени, то не считается
    const n = list.reduce((a, o) => a + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0), gr = new Map(); for (const o of list) { const e = o.matrixWorld.elements, k = n > 40000 ? Math.floor((e[12] + 60) / 24) + Math.floor((e[14] + 50) / 26) * 10 : n > 6000 ? (e[12] < -20 ? 0 : e[12] < 12 ? 1 : 2) + (e[14] < -14 ? 0 : 3) : 0; if (!gr.has(k)) gr.set(k, []); gr.get(k).push(o); }
    for (const l of gr.values()) { const o = new THREE.Mesh(merge(l), mat === M.clad ? mat.userData.fam ?? mat : mat); o.castShadow = true; o.receiveShadow = mat !== M.clad; /* волны профлиста складываются с точками карты теней в рябь, стенам хватает запечённого света */ o.userData.stat = 1; scene.add(o); }
  }
}
// таблички: рисунки в одну картинку, щитки в одну геометрию
function plates(scene) {
  scene.updateMatrixWorld(true); const l = []; scene.traverse(o => { if (!o.userData.sg) return; let q = o.parent, ok = o.visible; while (q && q !== scene) { if (q.userData.part || !q.visible || q.userData.live) ok = false; q = q.parent; } if (ok) l.push(o); }); if (l.length < 2) return;
  const W = 2048, P = 6, B = l.map(o => ({ o, im: o.material.map.image })).sort((a, b) => b.im.height - a.im.height || b.im.width - a.im.width); let x = 0, y = 0, h = 0; for (const b of B) { const w = b.im.width + P * 2, q = b.im.height + P * 2; if (x + w > W) { x = 0; y += h; h = 0; } b.x = x + P; b.y = y + P; x += w; h = Math.max(h, q); }
  const H = Math.min(4096, 2 ** Math.ceil(Math.log2(y + h))), t = canvasTex(W, H, g => { for (const { im, x, y } of B) { g.drawImage(im, x - P, y - P, im.width + P * 2, im.height + P * 2); g.drawImage(im, x, y); } }); if (y + h > H) return;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .5 }); for (const { o, im, x, y } of B) { const g = o.geometry = o.geometry.clone(), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + u.getX(i) * im.width) / W, 1 - (y + (1 - u.getY(i)) * im.height) / H); o.material.map.dispose(); o.material = mat; }
  const o = new THREE.Mesh(merge(B.map(b => b.o)), mat); o.receiveShadow = B[0].o.receiveShadow; o.userData.stat = 1; for (const b of B) b.o.removeFromParent(); scene.add(o);
}
export function buildWorld(scene, dense, renderer) {
  initMats(); ground(scene); const S = new THREE.Group(); scene.add(S);
  pumpjack('СК-1', -40, -26); pumpjack('СК-2', -40, 0); pumpjack('СК-3', -40, 26); separator('С-1', 0, -20); separator('С-2', 6, -40); heater('П-1', 20, -26); heater('П-2', 22, -41); pump('Н-1', 13, -2); pump('Н-2', 21, -2); compressor(-13, -30); substation(-8, 32); tanks(39, 0); flare(46, -39.5);
  for (const k of ['sep', 'heat', 'pump']) { const [a, b] = machines.filter(m => m.kind === k); a.peer = b; b.peer = a; a.pri = 0; b.pri = 1; if (k === 'sep') b.ea = a; } // пары: рабочий и резервный
  for (const m of machines) S.add(m.g); buildings(S); yard(S); makeSigns(S, { box, cyl, M, colliders }); vegetation(scene, dense, renderer); flushProps(scene); snowBanks(scene);
  // подвижные узлы остаются в своих группах: переносим их в отдельную группу станка
  for (const m of machines) { const D = new THREE.Group(); D.position.copy(m.g.position); D.userData.dyn = true; for (const c of [...m.g.children]) if (c.userData.dyn) D.add(c); S.add(D); }
  bake(S, scene); scene.remove(S); if (LITE) plates(scene); return S.userData;
}

export function wrenchMesh() { const g = model('pipe_wrench', .92); g.rotation.x = Math.PI / 2; g.position.z = -.12; return g; }
