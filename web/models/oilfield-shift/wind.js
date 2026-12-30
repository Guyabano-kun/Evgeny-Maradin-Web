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
  const U = { t: c.time, bg: { value: null }, res: { value: new THREE.Vector2(1, 1) }, a: { value: 1 }, eco: { value: 0 }, sy: { value: 1.2 }, lit: { value: 1 } }, size = new THREE.Vector2();
  const haze = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `attribute vec3 k;uniform float t,sy;varying vec2 u;varying float f,sd;void main(){u=uv;sd=k.x*37.;float q=fract(k.x+t*.085),al=q*${LEN}.,w=1.5+al*.28;f=smoothstep(0.,.06,q)*(1.-smoothstep(.70,1.,q));
      vec4 c=modelMatrix*vec4(al,mix(sy,1.5,smoothstep(0.,.35,q))+.25*sin(t*.7+sd),k.y*w*1.1,1.);vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);c.xyz+=r*position.x*(.9+al*.17)*k.z+vec3(0.,1.,0.)*position.y*(.8+al*.095)*k.z;gl_Position=projectionMatrix*viewMatrix*c;}`,
    fragmentShader: `uniform sampler2D bg;uniform vec2 res;uniform float t,a,lit,eco;varying vec2 u;varying float f,sd;
      float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float Z(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(H(i),H(i+vec2(1.,0.)),q.x),mix(H(i+vec2(0.,1.)),H(i+vec2(1.,1.)),q.x),q.y);}
      void main(){vec2 p=u*vec2(5.5,10.)+sd;float n1=Z(p+vec2(t*.9,-t*2.1)),n2=Z(p*1.9+vec2(-t*1.3,-t*3.1)+7.),n3=Z(p*.32+vec2(t*.3,-t*.5)+3.);float d=length((u-.5)*2.),m=(1.-smoothstep(.45,1.05,d+(n3-.5)*.5))*f*a;if(m<.01)discard;if(eco>.5){float w0=smoothstep(.42,.80,n1*.6+n3*.5);gl_FragColor=vec4(vec3(.86,.89,.92)*lit,m*(.10+.42*w0));return;}
      vec2 o=vec2(n1-.5,(n2-.5)*.7)*.021*m*vec2(res.y/res.x,1.);vec2 s=gl_FragCoord.xy/res+o;vec3 c0=texture2D(bg,s).rgb;float r=(n1-.5)*(n2-.5)*4.,w=smoothstep(.42,.80,n1*.6+n3*.5);vec3 col=c0*(1.+r*.60*m);col=mix(col,vec3(.86,.89,.92)*lit,m*(.12+.46*w));gl_FragColor=vec4(col,smoothstep(0.,.22,m));}` }));
  haze.frustumCulled = false; haze.renderOrder = 7; haze.onBeforeRender = r => { // последним из прозрачных; на слабой ступени без преломления: снимок экрана на телефоне дорог
    if (U.eco.value) return;
    r.getDrawingBufferSize(size); if (!U.bg.value || U.res.value.x !== size.x || U.res.value.y !== size.y) { U.bg.value?.dispose(); U.bg.value = new THREE.FramebufferTexture(size.x, size.y); U.bg.value.minFilter = U.bg.value.magFilter = THREE.LinearFilter; U.res.value.copy(size); } r.copyFramebufferToTexture(U.bg.value);
  }; G.add(haze);
  const spot = V(), lane = G.children[0]; let on = null;
  return {
    set eco(v) { U.eco.value = v ? 1 : 0; }, get on() { return on; }, get spot() { return spot; },
    /* m — узел с живой утечкой или null; k — сила: газ заметнее, чем пары нефти, и слабеет вместе с давлением */
    set(m, k = 1, night = false, strip = true) { lane.visible = strip; on = m; G.visible = !!m; if (!m) return; const w = c.wind; U.a.value = k; U.lit.value = night ? .42 : 1; U.sy.value = Math.min(m.src.y, 3); G.position.set(m.src.x, 0, m.src.z); G.rotation.y = -Math.atan2(w.y, w.x); spot.set(m.src.x - w.x * 4, .9, m.src.z - w.y * 4); },
  };
}
/* Дорожка к цели (в шейдере стрелки чуть придвинуты к глазу, иначе их съедает неровный снег): стрелки по земле от игрока до узла, в обход оборудования. Стрелки отсчитываются от цели, поэтому при беге стоят на месте, а не едут вместе с игроком */
export function makePath(scene, c) { // c: blocked(x, z) — туда не встать, floor(x, z) — высота земли, time — униформа времени
  /* проходимость считается один раз сеткой в полметра; от цели расходится поле расстояний, по нему дорога из любой точки находится мгновенно */
  const H = .5, X0 = -55, Z0 = -45, W_ = 225, D_ = 173, NX = [1, -1, 0, 0, 1, 1, -1, -1], NZ = [0, 0, 1, -1, 1, -1, 1, -1]; let grid = null; const fields = new Map(), cl = (v, n) => Math.max(0, Math.min(n - 1, v)), id = (x, z) => cl(Math.round((z - Z0) / H), D_) * W_ + cl(Math.round((x - X0) / H), W_), px = i => X0 + i % W_ * H, pz = i => Z0 + (i / W_ | 0) * H;
  const build = () => { if (grid) return; grid = new Uint8Array(W_ * D_); for (let i = 0; i < grid.length; i++) grid[i] = c.blocked(px(i), pz(i)) ? 0 : 1; const f = field(open(id(0, 18))); for (let i = 0; i < grid.length; i++) if (f[i] === 65535) grid[i] = 0; /* замкнутые карманы внутри обвязки */ };
  const open = i => { if (grid[i]) return i; for (let r = 1; r < 9; r++) { let b = -1, e = 1e9; for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { const j = i + z * W_ + x; if (grid[j] && x * x + z * z < e) { e = x * x + z * z; b = j; } } if (b >= 0) return b; } return i; };
  const see = (a, b) => { const n = Math.ceil(Math.hypot(px(b) - px(a), pz(b) - pz(a)) / .2); for (let k = 1; k < n; k++) if (!grid[id(px(a) + (px(b) - px(a)) * k / n, pz(a) + (pz(b) - pz(a)) * k / n)]) return false; return true; };
  const field = z => { let f = fields.get(z); if (f) return f; if (fields.size > 6) fields.delete(fields.keys().next().value); f = new Uint16Array(W_ * D_).fill(65535); f[z] = 0; let q = [z]; const B = [[], [], []]; for (let d = 0, idle = 0; idle < 4; d++) { const l = d ? B[d % 3] : q; if (!l.length) { idle++; continue; } idle = 0; B[d % 3] = []; for (const i of l) { if (f[i] !== d) continue; const x = i % W_; for (let k = 0; k < 8; k++) { const dx = NX[k], dz = NZ[k], j = i + dz * W_ + dx; if (x + dx < 0 || x + dx >= W_ || j < 0 || j >= f.length || !grid[j]) continue; const diag = dx && dz; if (diag && !(grid[i + dx] && grid[i + dz * W_])) continue; const e = d + (diag ? 2 : 1); if (e < f[j]) { f[j] = e; B[e % 3].push(j); } } } } fields.set(z, f); return f; };
  const route = (a, b) => { build(); const Z = open(id(b.x, b.z)), f = field(Z); let i = open(id(a.x, a.z)); if (f[i] === 65535) return [b.clone()]; const P = [i]; while (i !== Z && P.length < 900) { let n = i; for (let k = 0; k < 8; k++) { const j = i + NZ[k] * W_ + NX[k]; if (NX[k] && NZ[k] && !(grid[i + NX[k]] && grid[i + NZ[k] * W_])) continue; if (f[j] < f[n]) n = j; } if (n === i) break; i = n; P.push(i); } const o = []; let k = 0; while (k < P.length - 1) { let j = Math.min(P.length - 1, k + 40); while (j > k + 1 && !see(P[k], P[j])) j -= j - k > 12 ? 3 : 1; k = j; o.push(V(px(P[k]), 0, pz(P[k]))); } o.push(b.clone()); return o; };
  const N = 64, GAP = .85, s = new THREE.Shape(); s.moveTo(-.36, -.26); s.lineTo(0, .12); s.lineTo(.36, -.26); s.lineTo(.36, .02); s.lineTo(0, .40); s.lineTo(-.36, .02); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); const k = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); g.setAttribute('k', k);
  const U = { t: c.time, me: { value: new THREE.Vector2() } }, m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: U,
    vertexShader: 'attribute float k;uniform float t;uniform vec2 me;varying float a;void main(){vec4 w=instanceMatrix*vec4(position,1.);float d=distance(instanceMatrix[3].xz,me),f=fract(k*.17+t*1.1);a=smoothstep(1.,2.4,d)*(1.-smoothstep(26.,42.,d))*(.62+.38*smoothstep(.0,.5,f)*(1.-smoothstep(.5,1.,f))*2.);vec4 v=viewMatrix*w;v.xyz*=1.-.8/max(length(v.xyz),1.);gl_Position=projectionMatrix*v;}',
    fragmentShader: 'varying float a;void main(){if(a<.02)discard;gl_FragColor=vec4(.16,1.,.50,a*.92);}' }), N);
  m.frustumCulled = false; m.renderOrder = 3; m.visible = false; m.count = 0; m.userData.noAO = true; m.userData.dyn = 1; scene.add(m); const O = new THREE.Object3D(), at = V(1e9), end = V(1e9), mid = V(1e9); let left = 0; const api = {
    get on() { return m.visible; }, mesh: m, build, route, pts: [], /* a — где игрок, b — цель, via — через какую точку зайти (или null) */
    set(a, b, via, dt) {
      if (!b) { m.visible = false; end.x = 1e9; return; } U.me.value.set(a.x, a.z); left -= dt; const v = via ?? b, same = end.distanceToSquared(b) < .01 && mid.distanceToSquared(v) < .01; if (same && (left > 0 || at.distanceTo(a) < 1)) return; end.copy(b); mid.copy(v); at.copy(a); left = .5;
      const A = V(a.x, 0, a.z), B = V(b.x, 0, b.z), W = via && V(via.x, 0, via.z), P = [A, ...(W ? [...route(A, W), ...route(W, B)] : route(A, B))].reverse(); api.pts = P; let n = 0, d = .75, L = 0;
      for (let i = 1; i < P.length && n < N; i++) { const p = P[i - 1], q = P[i], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 1e-3) continue; for (; d < L + l && n < N; d += GAP) { const f = (d - L) / l, x = p.x + (q.x - p.x) * f, z = p.z + (q.z - p.z) * f; O.position.set(x, c.floor(x, z) + .10, z); O.rotation.set(0, Math.atan2(p.x - q.x, p.z - q.z), 0); O.updateMatrix(); m.setMatrixAt(n, O.matrix); k.array[n] = d; n++; } L += l; }
      m.count = n; m.instanceMatrix.needsUpdate = k.needsUpdate = true; m.visible = n > 0;
    },
  }; return api;
}
