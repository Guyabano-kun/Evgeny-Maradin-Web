// Запечённый свет и общий вид картинки. Подключается первым: правит шейдерные куски three.js и раздаёт общие униформы всем материалам.
// Объёмная карта assets/light2.png: сетка 240 × 24 × 200 по полметра. R — сколько неба видно, G — доля света прожекторов без загороженных, B и A — солнце летом и зимой.
// Одна выборка на пиксель заменяет затенение в экранном пространстве, шесть прожекторов и дальние тени. Карта собирается в tools/bake.js и пересчитывается, если двигали оборудование.
import { img } from './load.js';
import * as THREE from 'three';

export const VOL = { x: -60, y: 0, z: -50, w: 120, h: 12, d: 100, nx: 240, ny: 24, nz: 200 };
export const LAMPS = [[-24, -10], [-24, 18], [4, -34], [32, -14], [32, 18], [2, 24]]; // прожекторные мачты, высота 9,2 м
export const LOCAL = [[-3.4, 2.7, 6.2, 9], [3.4, 2.7, 6.2, 9], [12.5, 4.7, -1.4, 11], [21.5, 4.7, -1.4, 11], [23, 2.9, 27, 8]]; // светильники под навесами и у операторной: x, y, z, радиус
const blank = new THREE.Data3DTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1); blank.needsUpdate = true;
export const L = { uVol: { value: blank }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunFog: { value: new THREE.Color(0) }, uLamp: { value: new THREE.Color(0) }, uSunCh: { value: 0 }, uBounce: { value: new THREE.Color(0) }, uAo: { value: 1 } };

/* любой материал получает общие униформы, в том числе с собственным onBeforeCompile */
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', { configurable: true, get() { const f = this._obc, g = function (s, r) { Object.assign(s.uniforms, L); f?.call(this, s, r); }; g.src = f; return g; }, set(f) { this._obc = f?.src !== undefined ? f.src : f; } });
THREE.Material.prototype.customProgramCacheKey = function () { return this._obc ? this._obc.toString() : ''; };

const C = THREE.ShaderChunk, sub = (k, a, b) => { if (!C[k].includes(a)) console.error('light: ' + k + ' ' + a.slice(0, 40)); C[k] = C[k].replace(a, () => b); }, f1 = v => v.toFixed(4);
C.common += `
uniform highp sampler3D uVol;uniform vec3 uSunW,uSunFog,uLamp,uBounce;uniform float uSunCh,uAo;
vec4 volAt(vec3 p){vec3 q=(p-vec3(${VOL.x}.,0.,${VOL.z}.))/vec3(${VOL.w}.,${VOL.h}.,${VOL.d}.);vec3 e=smoothstep(vec3(0.,-.02,0.),vec3(.02,-.01,.02),q)*smoothstep(vec3(0.),vec3(.02,.06,.02),1.-q);return mix(vec4(1.),texture(uVol,q),e.x*e.z*e.y);}
// прожекторы: сумма силы и общее направление, дальше один обычный источник света
vec4 lampSum(vec3 p){vec4 s=vec4(0.);vec3 l;float r,c,d,a;${LAMPS.map(([x, z]) => `l=vec3(${x}.,9.2,${z}.)-p;r=inversesqrt(dot(l,l));c=l.y*r;d=1./(r*46.);d*=d;d=max(1.-d*d,0.);a=smoothstep(.36,.86,c)*r*sqrt(r)*d*d;s+=vec4(l*r*a,a);`).join('')}return s;}
vec4 localSum(vec3 p){vec4 s=vec4(0.);vec3 l;float d2,a;${LOCAL.map(([x, y, z, r]) => `l=vec3(${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)})-p;d2=dot(l,l);a=max(1.-d2/${(r * r).toFixed(1)},0.);a=a*a*(.30+.70*clamp(l.y*2.,0.,1.))/(1.5+d2)*.16;s+=vec4(l*inversesqrt(d2)*a,a);`).join('')}return s;}
`;
/* карта теней промысла и карта человека; за краем карты тень берётся из объёма */
{ const k = 'lights_fragment_begin', a = C[k].indexOf('directionalLight = directionalLights[ i ];'), b = C[k].indexOf('RE_Direct(', a), e = C[k].indexOf(';', b) + 1; if (a < 0 || b < 0) console.error('light: dir');
  const sh = C[k].indexOf('#if defined( USE_SHADOWMAP )', a), se = C[k].indexOf('#endif', sh) + 6;
  C[k] = `
  vec3 gWP=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz,gWN=normalize((vec4(normal,0.)*viewMatrix).xyz);vec4 gVol=volAt(gWP+gWN*.30+vec3(0.,.06,0.));float gSun=uSunCh<.5?gVol.b:gVol.a;
  ` + C[k].slice(0, a) + '\n#if UNROLLED_LOOP_INDEX == 0\n' + C[k].slice(a, sh) + `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  {float s0=1.;if(receiveShadow){vec2 q=abs(vDirectionalShadowCoord[0].xy-.5);float ed=smoothstep(.43,.49,max(q.x,q.y));s0=ed<1.?getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]):1.;s0=mix(s0,smoothstep(.15,.85,gSun),ed);
  #if NUM_DIR_LIGHT_SHADOWS > 1
  s0*=getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowIntensity,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]);
  #endif
  s0*=smoothstep(.0,.14,gSun);}else s0=smoothstep(.2,.8,gSun);directLight.color*=s0;}
  #endif
  ` + C[k].slice(se, e) + '\n#endif\n' + C[k].slice(e); }
// прожекторы одним источником, затем затенение неба: сильнее у земли и под аппаратами; uBounce — свет, отражённый от освещённой земли
C.aomap_fragment += `
#if defined( RE_Direct )
if(uLamp.r>0.){vec4 ls=lampSum(gWP)*mix(.05,1.,gVol.g)+localSum(gWP);if(ls.w>0.){IncidentLight gl;gl.direction=normalize((viewMatrix*vec4(normalize(ls.xyz)*.8+gWN*.12,0.)).xyz);gl.color=uLamp*ls.w;gl.visible=true;RE_Direct(gl,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}}
{float ao=mix(1.,.46+.54*gVol.r*(.35+.65*gVol.r),uAo);reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;
  reflectedLight.indirectDiffuse+=material.diffuseColor*uBounce*(.55-.45*gWN.y)*(.45+.55*max(gSun,gVol.r));}
#endif
`;
/* воздух: дымка гуще у земли и светится в сторону солнца */
sub('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
  vec3 fgC=fogColor;
  #if defined( STANDARD ) || defined( LAMBERT )
  vec3 fgD=normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz);float fgS=max(dot(fgD,uSunW),0.);fgC+=uSunFog*(pow(fgS,3.)*.35+pow(fgS,24.)*.8);fogFactor*=mix(1.,.45,smoothstep(1.,16.,gWP.y));
  #endif
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fgC,fogFactor);`);
/* цвет: плёночная кривая three.js, холоднее в тенях, теплее в светах, чуть насыщеннее */
{ const k = 'tonemapping_pars_fragment', i = C[k].indexOf('vec3 ACESFilmicToneMapping'), r = C[k].indexOf('return saturate( color );', i); if (i < 0 || r < 0) console.error('light: tone');
  C[k] = C[k].slice(0, r) + `color=saturate(color);float lm=dot(color,vec3(.25,.65,.10));color=mix(vec3(lm),color,1.13);color*=mix(vec3(.95,1.,1.07),vec3(1.035,1.,.95),smoothstep(.05,.7,lm));color=mix(color,color*color*(3.-2.*color),.16);\nreturn saturate( color );` + C[k].slice(r + 'return saturate( color );'.length); }

/* карта лежит в сером PNG: слои по высоте плиткой 6 × 4, четыре канала друг под другом */
export async function loadVolume(url) {
  const im = await img(url), { nx, ny, nz } = VOL, c = document.createElement('canvas'); c.width = nx * 6; c.height = nz * 4; const g = c.getContext('2d', { willReadFrequently: true }), o = new Uint8Array(nx * ny * nz * 4);
  for (let k = 0; k < 4; k++) { g.drawImage(im, 0, -k * nz * 4); const d = g.getImageData(0, 0, c.width, c.height).data; for (let y = 0; y < ny; y++) { const X = y % 6 * nx, Z = (y / 6 | 0) * nz; for (let z = 0; z < nz; z++) for (let x = 0, i = (z * ny + y) * nx * 4 + k, j = ((Z + z) * c.width + X) * 4; x < nx; x++, i += 4, j += 4) o[i] = d[j]; } }
  const t = new THREE.Data3DTexture(o, nx, ny, nz); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; L.uVol.value = t;
}
/* купол неба: снимок без нижней половины, поэтому памяти вдвое меньше, чем у полной панорамы */
export function makeSky() {
  // рисуется после непрозрачных предметов: закрытые ими пиксели неба не считаются
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 vU;void main(){vU=vec2(1.-uv.x,(1.-uv.y)/.6);vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: 'varying vec2 vU;uniform sampler2D map;uniform float k;void main(){gl_FragColor=vec4(texture2D(map,vec2(vU.x,1.-min(vU.y,.998))).rgb*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), m); o.frustumCulled = false; o.renderOrder = 10; o.userData.noAO = true; return o;
}
