// Вахтовка: КамАЗ с пассажирским кузовом. Модель «Avtozak Draft», ilyakapustin, CC BY 4.0, переделана (tools/bus_*.py): сняты решётки и маячки, другая окраска, отдельные дверь и колёса.
// Едет к −z, дверь справа по ходу (+x), середина двери z = −0.1, пол 1,02 м
import * as THREE from 'three';
import { M, V, bar, box, sign } from './world.js';
const WZ = [-1.46, 2.115, 3.57], WY = .685, WX = 1.095; // оси, ось колеса, колея
let data = null;
export const busReady = () => data ??= fetch('assets/bus.bin').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).catch(e => { data = null; throw e; });
export async function makeBus(winter) {
  const buf = await busReady(), n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), B = 4 + n, geo = k => {
    const [v, i, a, b, c, d] = H[k], g = new THREE.BufferGeometry(), p = new Float32Array(new Int16Array(buf, B + a, v * 3)).map(x => x / 4000);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, B + b, v * 3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, B + c, v * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, B + d, i), 1)); return g;
  };
  const cut = { value: 0 }, snow = { value: winter ? 1 : 0 };
  const paint = (o = {}, body, low = .12) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1.1, ...o }); m.onBeforeCompile = s => {
    s.uniforms.uCut = cut; s.uniforms.uSn = snow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bP,bN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbP=position;bN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 bP,bN;uniform float uCut,uSn;float bH(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float bF(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bH(i),bH(i+vec3(1,0,0)),f.x),mix(bH(i+vec3(0,1,0)),bH(i+vec3(1,1,0)),f.x),f.y),mix(mix(bH(i+vec3(0,0,1)),bH(i+vec3(1,0,1)),f.x),mix(bH(i+vec3(0,1,1)),bH(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `${body ? 'if(uCut>.5&&bP.x>.36&&bP.z>-.45&&bP.z<.25&&bP.y>1.02&&bP.y<2.82)discard;' : ''}
      vec3 bC=vColor.rgb*vColor.rgb;float bD=bF(bP*2.1)*.6+bF(bP*7.)*.4,bL=${body ? 'smoothstep(2.7,.8,bP.y+bD*1.1)' : low.toFixed(2)};bL=clamp(bL*.75+smoothstep(.72,.95,bD)*.18,0.,.85);
      bC=mix(bC,mix(vec3(.075,.058,.042),vec3(.20,.21,.225),uSn*.75),bL*.8);float bS=${body ? 'uSn*smoothstep(.75,.97,bN.y+(bD-.5)*.4)*step(1.3,bP.y)' : '0.'};bC=mix(bC,vec3(.86,.89,.94),bS);diffuseColor.rgb=bC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vColor.a,.92,max(bL,bS));'); }; m.customProgramCacheKey = () => 'bus' + (body ? 1 : 0) + low; return m; };
  const g = new THREE.Group(), mesh = (k, m, p = g) => { const o = new THREE.Mesh(geo(k), m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; };
  const pb = paint({}, true), pw = paint({}, false, .22), glass = new THREE.MeshStandardMaterial({ color: 0x0b1115, roughness: .06, metalness: .55, envMapIntensity: 1.5 }), cab = new THREE.MeshStandardMaterial({ color: 0x10191d, roughness: .05, metalness: .3, transparent: true, opacity: .72, envMapIntensity: 1.6 }), lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d2, emissiveIntensity: 3.2, roughness: .2 });
  mesh('body', pb); mesh('glass', glass); mesh('cab', cab).castShadow = false; mesh('lamp', lamp).castShadow = false;
  const door = new THREE.Group(), hinge = V(1.34, 0, -.5); door.position.copy(hinge); g.add(door); { const d = mesh('door', paint({}, false, .02), door); d.position.copy(hinge).negate(); d.userData.door = 1; }
  const wh = [], gR = geo('wheelR'), gL = geo('wheelL'); for (const z of WZ) for (const s of [-1, 1]) { const w = new THREE.Mesh(s > 0 ? gR : gL, pw); w.position.set(s * WX, WY, z); w.castShadow = w.receiveShadow = true; w.frustumCulled = false; g.add(w); wh.push(w); }
  /* тёмный салон за дверным проёмом и откидная подножка */
  const dark = new THREE.MeshStandardMaterial({ color: 0x0e1113, roughness: .95 }), room = new THREE.Group(); room.visible = false; g.add(room); box(room, dark, .04, 1.9, .9, .35, 1.95, -.1); box(room, dark, .95, .04, .9, .85, 1.0, -.1); box(room, dark, .95, .04, .9, .85, 2.86, -.1); for (const z of [-.5, .3]) box(room, dark, .95, 1.9, .04, .85, 1.95, z);
  const st = new THREE.Group(); g.add(st); for (let i = 0; i < 3; i++) box(st, M.dy.steel, .26, .035, .66, 1.44 + i * .24, .76 - i * .255, -.1); for (const e of [-.42, .22]) bar(st, M.dy.dark, V(1.32, .86, e), V(2.04, .2, e), .022, 6);
  sign(g, 'ВАХТА', 1.372, 2.19, 2.6, 1.7, .24, '#1d3f86', '#f3f1ea', Math.PI / 2); sign(g, 'ВАХТА', -1.372, 2.19, 2.6, 1.7, .24, '#1d3f86', '#f3f1ea', -Math.PI / 2);
  g.userData = { wh, R: WY, step: st, door: q => { door.rotation.y = q * 1.85; cut.value = q > .01 ? 1 : 0; room.visible = q > .01; st.visible = q > .15; } }; g.userData.door(0); return g;
}
