// Загрузка с честным счётом: доля — по скачанным байтам, остаток — по скорости за последние секунды и времени сборки сцены
import { SIZE } from './sizes.js';
const el = k => document.getElementById(k), KEY = 'oilbuild', now = () => performance.now() / 1000;
let need = 0, have = 0, on = false, timer = 0, hist = [], est = null, built = 0, full = true, hot = 0;
const prior = () => { let s = 0; try { s = +localStorage.getItem(KEY); } catch { } return s > 0 ? Math.min(40, s) : 5; }; // сборка сцены в прошлый раз на этом устройстве
export async function get(name) { // файл целиком, по кускам
  const size = SIZE[name] ?? 1e5, mine = on; let n = 0; if (mine) need += size; const add = k => { n += k; if (mine) have += k; };
  try {
    const r = await fetch('assets/' + name + (name === 'light.png' ? '?v=' + size : '')); if (!r.ok) throw new Error(name + ' ' + r.status);
    if (!r.body) { const b = await r.arrayBuffer(); add(size); return new Uint8Array(b); }
    const rd = r.body.getReader(), l = []; for (;;) { const { done, value } = await rd.read(); if (done) break; l.push(value); add(Math.min(value.length, size - n)); }
    add(size - n); const o = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let i = 0; for (const b of l) { o.set(b, i); i += b.length; } return o;
  } catch (e) { if (mine) { need -= size; have -= n; } throw e; }
}
export async function img(name) { const b = await get(name), u = URL.createObjectURL(new Blob([b])), i = new Image(); i.src = u; try { await i.decode(); } finally { URL.revokeObjectURL(u); } return i; }
export const say = s => { el('ltx').textContent = s; el('lbar').hidden = true; el('load').hidden = false; };
function show() {
  const t = now(), tail = full ? prior() : 1.5; let p, left; hist.push([t, have]); while (hist.length > 2 && t - hist[0][0] > 5) hist.shift();
  if (!built) { const v = (have - hist[0][1]) / Math.max(.1, t - hist[0][0]); p = need ? have / need * (full ? 85 : 95) : 0; left = v > 0 && t - hot > .8 ? (need - have) / v + tail : null; }
  else { const k = (t - built) / tail; p = (full ? 85 : 95) + (full ? 14 : 4) * (1 - Math.exp(-1.6 * k)); left = Math.max(1, tail - (t - built)); }
  if (left !== null) est = est === null || built ? left : est + (left - est) * .3;
  const s = est === null ? 0 : Math.max(1, Math.round(est)); p = Math.min(99, Math.floor(p)); el('ltx').textContent = built && t - built > tail + 1 ? `Загружено ${p} %, последние приготовления` : s ? `Загружено ${p} %, осталось около ${s} с` : `Загружено ${p} %, считаем время`; el('lbar').hidden = false; el('lbar').firstElementChild.style.width = p + '%';
}
export function begin(first) { need = have = built = 0; est = null; hist = []; hot = now(); full = first; on = true; clearInterval(timer); timer = setInterval(show, 250); show(); el('load').hidden = false; }
// файлы скачаны, дальше работает само устройство
export async function build() { built = now(); on = false; show(); await new Promise(r => setTimeout(r, 30)); }
export const step = () => { show(); return new Promise(r => setTimeout(r, 20)); };
export function end() { clearInterval(timer); if (full && built) try { localStorage.setItem(KEY, (now() - built).toFixed(1)); } catch { } on = false; built = 0; el('load').hidden = true; }
export const stop = () => { clearInterval(timer); on = false; built = 0; };
