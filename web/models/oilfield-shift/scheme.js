// Схема режима: пять ступеней от скважин до насосов, цвет линии показывает, где идёт нефть. Рисуется вдоль экрана или сверху вниз.
import { inService } from './jobs.js';
import { SET } from './flow.js';
const n0 = v => String(Math.round(v)), n2 = v => v.toFixed(2).replace('.', ',');
export function drawScheme(cv, F, machines, up) {
  const by = id => machines.filter(m => m.kind === id), [s1, s2] = by('sep'), [h1, h2] = by('heat'), [n1, nn] = by('pump'), comp = by('comp')[0], fl = by('flare')[0], tank = by('tank')[0], W = up ? 470 : 980, H = up ? 700 : 400, k = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== W * k || cv.height !== H * k) { cv.width = W * k; cv.height = H * k; } const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'middle'; g.lineCap = 'butt';
  const bw = 138, bh = up ? 62 : 66, at = (i, j) => up ? [18 + j * 148 + bw / 2, 46 + i * 136 + bh / 2] : [26 + i * 193 + bw / 2, 56 + j * 100 + bh / 2];
  const line = (a, b, on, col = '#4fc06f') => { g.strokeStyle = on ? col : '#4a5358'; g.lineWidth = on ? 6 : 3; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
  const oil = '#d79a2b', S = [ // [заголовок, строки, идёт ли поток, тревога, уровень]
    by('well').map(m => [m.id, [n0(m.f.q) + ' т/ч', m.f.q > 1 ? 'весь куст' : 'стоит'], m.f.q > 1, m.f.q < 1]),
    [...[s1, s2].map(m => [m.id, [n0(m.f.q) + ' т/ч, ' + n2(m.s.p * .8) + ' МПа', 'уровень ' + n0(m.s.lvl * 100) + ' %'], m.f.q > 1, !!m.fault || m.fire > 0, m.s.lvl]), ['ЕА-1', ['занято ' + n0(F.ea * 100) + ' %', s1.s.v.ea ? 'принимает' : ''], !!s1.s.v.ea, !!s1.s.v.ea, F.ea]],
    [...[h1, h2].map(m => [m.id, [n0(m.f.q) + ' т/ч, ' + n0(m.f.T) + ' °C', m.s.flame ? 'горит' : 'пламени нет'], m.f.q > 1, !!m.fault || m.f.q > 1 && !m.s.flame]), ['К-1', [comp.f.q.toFixed(1).replace('.', ',') + ' тыс. м³/ч', comp.f.q > .1 ? 'газ на УКПГ' : comp.s.run && !comp.s.lock && comp.s.power ? 'газа нет' : 'стоит'], comp.f.q > .1, comp.f.q <= .1]],
    [...[0, 1].map(i => ['РВС-' + (i + 1), [n0(F.L[i] * 100) + ' %, ' + n0(F.Tt) + ' °C', tank.s.v['t' + (i + 1)] ? 'на приёме' : F.del === i ? 'на откачке' : ''], !!tank.s.v['t' + (i + 1)] && F.qo > 1, F.L[i] > .9 || F.L[i] < .16, F.L[i]]), ['Ф-1', [((1 - F.gas) * F.qw * .12).toFixed(1).replace('.', ',') + ' тыс. м³/ч', !fl.s.flame ? 'погас' : F.gas < .5 ? 'сжигает газ' : 'дежурный'], F.gas < .5, !fl.s.flame || F.gas < .5]],
    [...[n1, nn].map(m => [m.id, [n0(m.f.q) + ' т/ч', inService(m) ? n2(F.pd) + ' МПа' : m.s.lock ? 'на замке' : 'резерв'], m.f.q > 1, !!m.fault]), ['Сдача', [n0(F.qe) + ' т/ч', 'в нефтепровод'], F.qe > 1, F.qe < 5]],
  ];
  const mid = i => { const [a, b] = [at(i, 0), at(i + 1, 0)]; return up ? (a[1] + bh / 2 + b[1] - bh / 2) / 2 : (a[0] + bw / 2 + b[0] - bw / 2) / 2; }, bar = [F.qw > 1, F.qo > 1, F.qo > 1, F.qe > 1];
  for (let i = 0; i < 4; i++) { // коллекторы между ступенями
    const c = mid(i), lanes = i ? 2 : 3, p = j => { const [x, y] = at(i, j); return up ? [x, c] : [c, y]; }; line(p(0), p(i === 0 ? 2 : i === 3 ? 2 : 1), bar[i], oil);
    for (let j = 0; j < 3; j++) { const [x, y] = at(i, j), [X, Y] = at(i + 1, j); if (j < lanes) line(up ? [x, y + bh / 2] : [x + bw / 2, y], up ? [x, c] : [c, y], i === 3 ? F.del === j && F.qe > 1 : S[i][j][2], oil); if (j < 2 || i === 0 || i === 3) line(up ? [X, c] : [c, Y], up ? [X, Y - bh / 2] : [X - bw / 2, Y], S[i + 1][j][2], oil); }
  }
  g.textAlign = up ? 'left' : 'center'; g.font = '700 16px "Sofia Sans",Arial'; g.fillStyle = F.pm > SET.back ? '#ff7a66' : '#fff';
  const lab = (i, t) => { const c = mid(i); if (up) { g.textAlign = 'right'; g.fillText(t, W - 8, c - 15); } else g.fillText(t, c, 30); }; lab(0, n2(F.pm) + ' МПа'); g.fillStyle = F.To < 45 ? '#ff7a66' : '#fff'; lab(2, n0(F.To) + ' °C'); g.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const [x, y] = at(i, j), [id, rows, on, bad, lv] = S[i][j], X = x - bw / 2, Y = y - bh / 2; g.fillStyle = '#20282c'; g.fillRect(X, Y, bw, bh); if (lv !== undefined) { g.fillStyle = 'rgba(215,154,43,.38)'; g.fillRect(X, Y + bh * (1 - lv), bw, bh * lv); }
    g.strokeStyle = bad ? '#ff5a45' : on ? oil : '#6b767c'; g.lineWidth = 2; g.strokeRect(X, Y, bw, bh); g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '800 17px "Sofia Sans",Arial'; g.fillText(id, X + 8, Y + 14); g.font = '14px "Sofia Sans",Arial'; g.fillText(rows[0], X + 8, Y + 33); g.fillStyle = bad ? '#ff9a8a' : '#c3ccd0'; g.fillText(rows[1], X + 8, Y + 51);
  }
}
