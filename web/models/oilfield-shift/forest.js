// Лес за забором: снимки отсканированной ели (Poly Haven fir_tree_01 и fir_sapling_medium, CC0) на плоскостях, которые поворачиваются к камере.
// Весь лес — один вызов отрисовки и два треугольника на дерево. Свет, тень и снег считаются по карте нормалей; B в ней — где лежит снег.
import { img } from './load.js';
import * as THREE from 'three';
import { LITE } from './lite.js';
import { uni } from './world.js';
const CELLS = [[0.00293, 0.0, 0.1792, 1.0, 6.82, 19.03], [0.18604, 0.0, 0.21924, 1.0, 6.19, 14.11], [0.40918, 0.0, 0.1792, 1.0, 6.82, 19.03], [0.59229, 0.0, 0.17432, 0.58594, 5.25, 8.83], [0.77051, 0.0, 0.15918, 0.58594, 4.21, 7.75], [0.59229, 0.58594, 0.15088, 0.41406, 4.24, 5.81]]; // [u, v, ширина, высота] в атласе, ширина и высота дерева в метрах: три взрослые ели, три молодые
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const CLEAR = [[-84, -20, 11], [-95, 34, 11], [-70, 78, 11], [84, 58, 11], [112, 10, 11], [38, 96, 11], [-30, -98, 11], [-96, -70, 27], [110, -90, 32]]; // соседние скважины и промысел на горизонте

export const forestTex = () => Promise.all(['firs', 'firs_n'].map(f => img(f + '.webp').then(i => { const t = new THREE.Texture(i); t.needsUpdate = true; return t; })));
export async function makeForest(scene, [map, nor]) {
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 2;
  const R = rnd(41), T = [], G = new Map(), key = (x, z) => Math.round(x / 2.6) + ',' + Math.round(z / 2.6), wave = (x, z) => Math.sin(x * .071 + 1.3) + Math.cos(z * .083 - x * .021) + Math.sin(x * .19 + z * .17) * .5;
  for (let i = 0; i < 24000 && T.length < (LITE ? 1150 : 1700); i++) {
    const x = -128 + R() * 258, z = -118 + R() * 232, d = Math.max(-56 - x, x - 58, -46 - z, z - 42); if (d < 9 || d > 66 || Math.abs(x) < 8 + Math.max(0, z - 90) * .2 && z > 0 || CLEAR.some(c => Math.hypot(x - c[0], z - c[1]) < c[2])) continue;
    const edge = 23 + wave(x, z) * 5, small = d < edge; if (small && R() > .05 + .22 * Math.max(0, 1 - (edge - d) / 7)) continue; if (!small && R() > (d < edge + 14 ? 1 : .40)) continue; const k = key(x, z); if (G.has(k)) continue; G.set(k, 1);
    const c = small || R() < (d < edge + 6 ? .42 : .10) ? 3 + (R() * 3 | 0) : R() * 3 | 0, s = small ? .35 + R() * .55 : .72 + R() * .42; T.push([x, z, c, s, R() < .5 ? -1 : 1, .82 + R() * .34, d]);
  }
  T.sort((a, b) => a[6] - b[6]); const n = T.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = n;
  const P = new Float32Array(n * 4), S = new Float32Array(n * 4), C = new Float32Array(n * 4); T.forEach(([x, z, c, s, m, t], i) => { const q = CELLS[c]; P.set([x, z, m, t], i * 4); S.set([q[4] * s, q[5] * s, 0, 0], i * 4); C.set(q.slice(0, 4), i * 4); });
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4));
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaTest: .5, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tC: { value: map }, tN: { value: nor }, uSnow: uni.snow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iP,iS,iC;varying vec2 vF;varying vec3 vR;varying float vT;').replace('#include <begin_vertex>', `
      vec2 to=normalize(cameraPosition.xz-iP.xy),rt=vec2(to.y,-to.x);vec3 transformed=vec3(iP.x+rt.x*position.x*iS.x,position.y*iS.y-.12,iP.y+rt.y*position.x*iS.x);vF=iC.xy+vec2(iP.z>0.?uv.x:1.-uv.x,uv.y)*iC.zw;vR=vec3(rt,iP.z);vT=iP.w;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tC,tN;uniform float uSnow;varying vec2 vF;varying vec3 vR;varying float vT;vec3 gT;')
      .replace('#include <map_fragment>', `vec4 tx=texture2D(tC,vF,-.6);float a=(tx.a-.36)/max(fwidth(tx.a),.0008)+.5;if(a<.5)discard;gT=texture2D(tN,vF).rgb;
      diffuseColor.rgb=mix(vec3(dot(tx.rgb,vec3(.3,.55,.15))),tx.rgb,.80)*vec3(.92,.92,.84)*vT;float lu=dot(tx.rgb,vec3(.333));float sn=uSnow*smoothstep(.16,.52,gT.b+(lu-.06)*1.6);diffuseColor.rgb=mix(diffuseColor.rgb*(1.-uSnow*.25),vec3(.74,.80,.90),sn*.92);`)
      .replace('#include <normal_fragment_begin>', `float faceDirection=1.;vec3 nn=vec3((gT.r*2.-1.)*vR.z,gT.g*2.-1.,0.);nn.z=sqrt(max(1.-dot(nn,nn),.02));vec3 normal=normalize((viewMatrix*vec4(vR.x*nn.x-vR.y*nn.z,nn.y,vR.y*nn.x+vR.x*nn.z,0.)).xyz);vec3 nonPerturbedNormal=normal;`);
  }; m.customProgramCacheKey = () => 'forest';
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; o.userData.noAO = true; scene.add(o); return o;
}
