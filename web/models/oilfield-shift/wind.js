// Утечка газа, как в жизни: дрожащее марево, которое сносит по ветру, и зелёная дорожка подхода с наветренной стороны.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = 7.5, LEN = 13; // UP — за сколько метров начинается дорожка, LEN — длина облака, как в расчёте загазованности
export function makeWind(scene, c) { // c: wind — вектор ветра, time — униформа времени
  const G = new THREE.Group(); G.visible = false; scene.add(G);
  /* дорожка подхода: стрелки бегут по ветру к узлу */
  { const g = new THREE.PlaneGeometry(UP - 1.4, 1.7); g.rotateX(-Math.PI / 2); g.translate(-(UP + 1.4) / 2, 0, 0);
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: c.time }, vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float t;varying vec2 p;void main(){float e=abs(p.y)/.85;if(e>1.)discard;float s=fract((p.x-t*1.5+abs(p.y)*.9)*.62),k=.18+.75*(1.-smoothstep(.10,.20,abs(s-.5)))*(1.-smoothstep(.72,.86,e))+.5*smoothstep(.90,.97,e);k*=smoothstep(-${UP.toFixed(1)},-${(UP - 1).toFixed(1)},p.x);gl_FragColor=vec4(.10,.88,.46,clamp(k,0.,1.));}` })); o.position.y = .28; o.frustumCulled = false; o.renderOrder = 3; G.add(o); }
  /* марево: клубы плывут по ветру и преломляют готовый кадр позади себя; снимок кадра делается один раз, перед первым клубом */
  const N = 22, pos = [], uv = [], k = [], idx = []; for (let i = 0; i < N; i++) { for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(x, y, 0); uv.push(x * .5 + .5, y * .5 + .5); k.push(i / N, Math.sin(i * 12.9) * .5, .75 + (i * .37 % 1) * .5); } const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(idx);
  const U = { t: c.time, bg: { value: null }, res: { value: new THREE.Vector2(1, 1) }, a: { value: 1 }, sy: { value: 1.2 }, lit: { value: 1 } }, size = new THREE.Vector2();
  const haze = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `attribute vec3 k;uniform float t,sy;varying vec2 u;varying float f,sd;void main(){u=uv;sd=k.x*37.;float q=fract(k.x+t*.085),al=q*${LEN}.,w=1.5+al*.28;f=smoothstep(0.,.06,q)*(1.-smoothstep(.70,1.,q));
      vec4 c=modelMatrix*vec4(al,mix(sy,1.5,smoothstep(0.,.35,q))+.25*sin(t*.7+sd),k.y*w*1.1,1.);vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);c.xyz+=r*position.x*(.9+al*.17)*k.z+vec3(0.,1.,0.)*position.y*(.8+al*.095)*k.z;gl_Position=projectionMatrix*viewMatrix*c;}`,
    fragmentShader: `uniform sampler2D bg;uniform vec2 res;uniform float t,a,lit;varying vec2 u;varying float f,sd;
      float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float Z(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(H(i),H(i+vec2(1.,0.)),q.x),mix(H(i+vec2(0.,1.)),H(i+vec2(1.,1.)),q.x),q.y);}
      void main(){vec2 p=u*vec2(5.5,10.)+sd;float n1=Z(p+vec2(t*.9,-t*2.1)),n2=Z(p*1.9+vec2(-t*1.3,-t*3.1)+7.),n3=Z(p*.32+vec2(t*.3,-t*.5)+3.);float d=length((u-.5)*2.),m=(1.-smoothstep(.45,1.05,d+(n3-.5)*.5))*f*a;if(m<.01)discard;
      vec2 o=vec2(n1-.5,(n2-.5)*.7)*.021*m*vec2(res.y/res.x,1.);vec2 s=gl_FragCoord.xy/res+o;vec3 c0=texture2D(bg,s).rgb;float r=(n1-.5)*(n2-.5)*4.,w=smoothstep(.42,.80,n1*.6+n3*.5);vec3 col=c0*(1.+r*.60*m);col=mix(col,vec3(.86,.89,.92)*lit,m*(.12+.46*w));gl_FragColor=vec4(col,smoothstep(0.,.22,m));}` }));
  haze.frustumCulled = false; haze.renderOrder = 7; haze.onBeforeRender = r => { // последним из прозрачных
    r.getDrawingBufferSize(size); if (!U.bg.value || U.res.value.x !== size.x || U.res.value.y !== size.y) { U.bg.value?.dispose(); U.bg.value = new THREE.FramebufferTexture(size.x, size.y); U.bg.value.minFilter = U.bg.value.magFilter = THREE.LinearFilter; U.res.value.copy(size); } r.copyFramebufferToTexture(U.bg.value);
  }; G.add(haze);
  const spot = V(); let on = null;
  return {
    get on() { return on; }, get spot() { return spot; },
    /* m — узел с живой утечкой или null; k — сила: газ заметнее, чем пары нефти, и слабеет вместе с давлением */
    set(m, k = 1, night = false) { on = m; G.visible = !!m; if (!m) return; const w = c.wind; U.a.value = k; U.lit.value = night ? .42 : 1; U.sy.value = Math.min(m.src.y, 3); G.position.set(m.src.x, 0, m.src.z); G.rotation.y = -Math.atan2(w.y, w.x); spot.set(m.src.x - w.x * 4, .9, m.src.z - w.y * 4); },
  };
}
