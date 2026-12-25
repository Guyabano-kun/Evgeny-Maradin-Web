// Режим промысла: сколько идёт нефти, через что, с каким давлением, уровнем и температурой. Без графики и интерфейса.
// Цепочка: скважины → гребёнка → С-1 | С-2 (или ЕА-1) → П-1 | П-2 → РВС → Н-1 | Н-2 → нефтепровод. Газ: С → К-1, иначе факел.
import { can, inService, sepOpen } from './jobs.js';
export const PM = .8; // показанию манометра 1 соответствует 0,8 МПа
const WELL = 30, SEP = 130, TANK = 860, EA = 60, MAX = 1.05; // т/ч скважины и сепаратора, тонн в полном РВС и в ЕА-1, уставка защиты, МПа
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), r0 = v => String(Math.round(v)), r1 = v => v.toFixed(1).replace('.', ','), r2 = v => v.toFixed(2).replace('.', ',');

export function makeFlow(machines) {
  const all = k => machines.filter(m => m.kind === k), one = k => all(k)[0], F = { ev: [] };
  F.reset = winter => {
    Object.assign(F, { way: undefined, winter, qw: 90, qo: 90, qe: 95, pm: .65, esd: false, ea: .08, L: [.45, .72], Tt: winter ? 48 : 54, To: 60, gas: 1, flared: 0, recv: 0, del: 1, dry: false, quiet: 2, pd: 2.4, sold: 0, route: null, ev: [] });
    for (const m of machines) m.f = { q: 0, T: m.kind === 'heat' ? (inService(m) ? 60 : winter ? 5 : 32) : 0, over: 0, p: 0 };
  };
  const tell = (t, bad = false) => { if (F.quiet <= 0) F.ev.push([t, bad]); };
  const powered = m => m.s.run && !m.s.lock && m.s.power && !m.fire && !m.esc;

  // dt — секунды игрока, h — часы смены
  F.step = (dt, h) => {
    F.quiet -= dt; const wells = all('well'), seps = all('sep'), heats = all('heat'), pumps = all('pump'), tank = one('tank'), comp = one('comp'), flare = one('flare'), ea = seps[0].s.v.ea;
    const trip = (m, bad, lim, text) => { m.f.over = powered(m) && bad ? m.f.over + dt : 0; if (m.f.over > lim) { m.f.over = 0; m.s.run = 0; F.ev.push([m.id + ' ' + text, true]); } };

    /* скважины: станок-качалка качает почти постоянно, противодавление гребёнки чуть снижает подачу */
    const back = 1 - .3 * clamp((F.pm - .65) / .4, 0, 1), fl = flare.s.flame ? 1 : .9; let qw = 0;
    for (const m of wells) {
      const v = m.s.v, open = v.v1 && v.v2 && v.bop, k = m.fault?.k; trip(m, !open, 6, 'остановлен защитой: выкидная линия закрыта');
      const q = !powered(m) || !open || F.esd || k === 'belt' ? 0 : WELL * back * fl * (m.s.fixed ? 1 : k === 'hyd' ? .35 : k === 'pack' ? .8 : 1); m.f.q = damp(m.f.q, q, 1.6, dt); qw += m.f.q;
    }
    F.qw = qw;

    /* гребёнка: поток делится между открытыми сепараторами, часть может уходить в аварийную ёмкость */
    const takes = seps.filter(m => m.s.v.vin && m.s.lvl < .95 && !m.esc), toEa = ea && F.ea < 1 ? (takes.length ? .3 : 1) : 0, blocked = !takes.length && !toEa, qs = blocked ? 0 : qw * (1 - toEa);
    F.ea = clamp(F.ea + (qw * toEa * h - (ea ? 0 : 25 * h)) / EA, 0, 1); if (!ea && F.ea <= .08) F.ea = .08;
    const mean = takes.length ? takes.reduce((a, m) => a + m.s.p * PM, 0) / takes.length : .2;
    const hf = comp.s.v.hf, auto = comp.s.auto; F.pm = blocked ? Math.min(1.35, F.pm + dt * (.012 + .055 * qw / 90)) : damp(F.pm, mean + .02 + .02 * qw / 90, 1.1, dt);
    if (F.pm > MAX && !F.esd) { F.esd = true; F.ev.push(['Гребёнка закрыта, давление ' + r2(F.pm) + ' МПа. Защита остановила скважины', true]); } else if (F.esd && F.pm < .85 && !blocked) { F.esd = false; tell('Поток принят, скважины снова в работе'); }

    /* сепараторы: давление держит регулятор газа, уровень — регулятор уровня */
    const kRun = powered(comp) && comp.s.v.vin && comp.s.v.vout, kOn = kRun && !hf, out_ = hf ? .52 : kOn ? .62 : auto ? .74 : .93; // куда уходит газ: ручной сброс, компрессор, автоматический сброс, а без них только предохранительные клапаны trip(comp, !comp.s.v.vin || !comp.s.v.vout, 3, 'остановлен защитой: закрыта задвижка на приёме или нагнетании');
    const openT = [tank.s.v.t1, tank.s.v.t2], drain = openT[0] || openT[1]; let qo = 0;
    for (const m of seps) {
      const s = m.s, v = s.v, i = takes.includes(m) ? qs / takes.length : 0, stuck = m.fault?.k === 'lcv' && !s.fixed; m.f.q = damp(m.f.q, i, 2.2, dt);
      const p = v.gas ? out_ + (i ? 0 : -.02) : v.vin ? (i > 1 ? .95 : F.pm) : v.vout ? .3 : s.p * PM; m.f.pt = p / PM; if (!v.gas && i > 1 && s.p * PM > .9 && !m.f.psv) { m.f.psv = 1; F.ev.push([m.id + ': выход газа закрыт, сработал предохранительный клапан', true]); } if (v.gas) m.f.psv = 0;
      const path = v.vout && drain && (v.byp || v.lb1 && v.lb2 && !stuck), auto = v.lb1 && v.lb2 && !stuck; let out = 0;
      if (path) out = clamp(auto && v.byp ? m.f.q + 60 * (s.lvl - .1) : auto ? m.f.q + 160 * (s.lvl - .5) : m.f.q + 120 * (s.lvl - .35), 0, SEP); if (s.lvl < .03) out = Math.min(out, m.f.q);
      if (!(stuck && !v.byp && v.vin)) s.lvl = clamp(s.lvl + (m.f.q - out) / 90 * dt * .035, 0, 1); // при заклиненном регуляторе уровень ведёт сама неисправность
      m.f.out = path ? out : stuck && v.vout ? m.f.q * .5 : 0; qo += m.f.out;
      if (s.lvl > .93 && !m.f.hi && v.vin && !stuck) { m.f.hi = 1; F.ev.push([m.id + ': уровень 93 %, вход закрывается защитой', true]); } else if (s.lvl < .8) m.f.hi = 0; if (auto && v.byp && s.lvl < .2 && m.f.q > 5 && !m.f.lo) { m.f.lo = 1; tell(m.id + ': байпас открыт при исправном регуляторе, уровень падает', true); } else if (s.lvl > .3) m.f.lo = 0;
    }
    F.qo = qo;

    /* печи: на горящей и проточной печи выход держится у 62 °C, без потока змеевик перегревается */
    const Tin = F.winter ? 14 : 34, through = heats.filter(m => m.s.v.oin); let T = 0;
    for (const m of heats) {
      const s = m.s, q = s.v.oin ? qo / through.length : 0; m.f.q = q; if (s.flame && q < 8) { m.f.T += dt * 1.2; if (m.f.T > 105) { s.flame = 0; s.purged = 0; F.ev.push([m.id + ' погашена защитой: нефть через печь не идёт, змеевик перегрет', true]); } } else m.f.T = damp(m.f.T, s.flame ? 62 : q > 8 ? Tin : F.winter ? 0 : 30, s.flame ? .16 : q > 8 ? .07 : .02, dt); if (q > 8) T += m.f.T * q;
    }
    F.To = damp(F.To, qo > 8 && through.length ? T / qo : Tin, 1, dt); if (qo > 8) { if (F.To < 45 && !F.cold) { F.cold = 1; tell('Нефть остывает: после печей ' + r0(F.To) + ' °C. Вязкость растёт, насосы теряют подачу', true); } else if (F.To > 54) F.cold = 0; }

    /* резервуары: один на приёме, из другого откачивают */
    const n = openT[0] + openT[1]; if (n === 1) { F.recv = openT[0] ? 0 : 1; F.del = 1 - F.recv; } else if (n === 2) F.del = F.L[0] > F.L[1] ? 0 : 1; const qin = tank.esc ? qo * .3 : qo;
    F.Tt += (F.To - F.Tt) * clamp(qin * h / (TANK * (F.L[0] + F.L[1]) * .5), 0, 1) - (F.Tt - (F.winter ? -10 : 32)) * .006 * h; if (n) for (const i of [0, 1]) if (openT[i]) F.L[i] = Math.min(.99, F.L[i] + qin / n * h / TANK);

    /* откачка: холодная нефть вязкая, подача падает, давление растёт */
    const low = F.L[F.del] < (F.dry ? .16 : .11); if (low && !F.dry) F.ev.push(['РВС-' + (F.del + 1) + ' пуст, насосы теряют подачу. Переключите резервуары', true]); F.dry = low;
    const work = pumps.filter(m => powered(m) && m.s.v.vin && m.s.v.vout), visc = clamp((F.Tt - 12) / 33, 0, 1), cap = F.dry ? 0 : (work.length > 1 ? 135 : work.length ? 95 : 0) * (.5 + .5 * visc);
    for (const m of pumps) { trip(m, !m.s.v.vin, 3, 'остановлен защитой по сухому ходу: приём закрыт'); if (m.s.v.vin) trip(m, !m.s.v.vout, 20, 'остановлен защитой: долго работал на закрытую задвижку'); m.f.q = damp(m.f.q, work.includes(m) ? cap / work.length : 0, 1.8, dt); }
    F.qe = damp(F.qe, cap, 1.8, dt); F.pd = damp(F.pd, work.length ? 1.3 + 1.1 * (F.qe / 95) ** 2 + (1 - visc) * .8 : 1.3, 1.2, dt); F.L[F.del] = Math.max(.02, F.L[F.del] - F.qe * h / TANK); F.sold += F.qe * h;

    /* газ */
    F.gas = damp(F.gas, kOn ? 1 : 0, 1, dt); F.flared += (1 - F.gas) * qw * .12 * h; comp.f.q = kOn ? qw * .12 : 0; comp.f.p = kOn ? 3.6 : comp.s.p * PM;
    const way = hf ? 'hf' : kOn ? 'k' : auto ? 'auto' : 'psv'; if (way !== F.way && F.way !== undefined) tell({ hf: 'Весь газ сброшен на факел вручную, компрессор на рециркуляции', k: 'Компрессор принял газ, давление в сепараторах 0,62 МПа', auto: 'Компрессор стоит: автоматика сбросила газ на факел, давление в сепараторах 0,74 МПа', psv: 'Компрессор стоит, автосброс выключен: давление растёт, сработают предохранительные клапаны' }[way], way !== 'k' && way !== 'hf'); F.way = way;

    /* смена маршрута: игрок сразу узнаёт, куда теперь идёт поток */
    const ids = l => l.map(m => m.id).join(' + '), route = [blocked ? '' : takes.length ? ids(takes) + (toEa ? ' + ЕА-1' : '') : 'ЕА-1', ids(through), ids(work)].join('|'); F.rt = (F.rt ?? 0) + dt; if (route !== F.cand) { F.cand = route; F.rt = 0; }
    if (F.rt > 1.2 && F.route !== route) {
      if (F.route !== null) {
        const [a, b, c] = F.route.split('|'), [x, y, z] = route.split('|');
        if (x !== a && x) tell(x === 'ЕА-1' ? 'Скважины качают в ЕА-1. Свободно ' + r0((1 - F.ea) * EA / Math.max(qw, 1) * 60) + ' мин, в добычу эта нефть не идёт' : 'Поток идёт через ' + x + ', давление ' + r2(mean) + ' МПа', x === 'ЕА-1');
        else if (y !== b) tell(y ? 'Нефть греется через ' + y : 'Обе печи закрыты: нефть идёт по байпасу холодной', !y); else if (z !== c) tell(z ? 'Откачка: ' + z + ', ' + r0(cap) + ' т/ч' : 'Откачка встала. Резервуары наполняются, до верха ' + r0((.97 - F.L[F.recv]) * TANK / Math.max(qo, 1)) + ' ч', !z);
      } F.route = route;
    }
  };

  // пора переключать резервуары
  F.tankDue = k => { const v = one('tank').s.v; return v.t1 + v.t2 === 1 && (F.L[F.recv] > k || F.L[F.del] < 1.07 - k); };
  // строка приборов у ближайшего аппарата
  F.pv = m => {
    const s = m.s, f = m.f; if (!f) return '';
    switch (m.kind) {
      case 'well': return r0(f.q) + ' т/ч · ' + r2(f.q > 1 || !s.v.v1 ? s.p * PM : F.pm) + ' МПа';
      case 'sep': return r0(f.q) + ' т/ч · ' + r2(s.p * PM) + ' МПа · уровень ' + r0(s.lvl * 100) + ' %' + (f.q < 1 && sepOpen(m) === false && can(m) ? ' · резерв' : '');
      case 'heat': return r0(f.q) + ' т/ч · ' + r0(f.T) + ' °C' + (s.flame ? '' : ' · пламени нет');
      case 'pump': return r0(f.q) + ' т/ч · ' + r2(f.q > 1 ? F.pd : s.p * PM * 2) + ' МПа' + (!s.run && !s.lock ? ' · резерв' : '');
      case 'comp': return r1(f.q) + ' тыс. м³/ч · ' + r2(f.p) + ' МПа';
      case 'tank': return 'РВС-1 ' + r0(F.L[0] * 100) + ' % · РВС-2 ' + r0(F.L[1] * 100) + ' % · ' + r0(F.Tt) + ' °C';
      case 'flare': return s.flame ? 'На факел ' + r1((1 - F.gas) * F.qw * .12) + ' тыс. м³/ч' : 'Пламени нет';
      default: return s.power && s.run ? '0,4 кВ' : 'Напряжения нет';
    }
  };
  return F;
}
