// Режим промысла: сколько идёт нефти, через что, с каким давлением, уровнем и температурой. Без графики и интерфейса.
// Цепочка: скважины → гребёнка → С-1 | С-2 (или ЕА-1) → П-1 | П-2 → РВС → Н-1 | Н-2 → нефтепровод. Газ: С → К-1, иначе факел.
import { PUMP, can, inService, sepOpen } from './jobs.js';
export const PM = .8; // показанию манометра 1 соответствует 0,8 МПа
const UNIT = 1.1; // т/ч одного станка: насос 44 мм, ход 3 м, 6 качаний в минуту, подача 0,7 — около 26 т/сут. На площадке нарисован один станок, расход куста общий
const WELL = 30, SEP = 130, TANK = 860, EA = 60; // т/ч куста (на схеме один станок) и сепаратора, тонн в полном РВС и в ЕА-1
/* Уставки, МПа, °C, доли уровня, секунды. Порядок слоёв: регулятор 0,62 → автосброс 0,74 → останов скважин 0,90 → предохранительный клапан 1,00.
   Останов обязан сработать раньше клапана. Те же числа показывает таблица защит, см. F.table */
export const SET = { gas: .62, hand: .52, auto: .74, esd: .90, back: .80, psv: 1.0, seat: .9, hi: .93, coil: 95, out: 62, dry: 3, shut: 30, line: 2.5, head: .34, comp: 3, low: .11, hot: 100 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), r0 = v => String(Math.round(v)), r1 = v => v.toFixed(1).replace('.', ','), r2 = v => v.toFixed(2).replace('.', ',');

export function makeFlow(machines) {
  const all = k => machines.filter(m => m.kind === k), one = k => all(k)[0], F = { ev: [] };
  F.reset = winter => {
    Object.assign(F, { way: undefined, winter, qw: 90, qo: 90, qe: 95, pm: .65, esd: false, ea: .08, L: [.45, .72], Tt: winter ? 48 : 54, To: 60, gas: 1, relief: 0, flared: 0, recv: 0, del: 1, dry: false, quiet: 2, pd: 2.4, sold: 0, route: null, ev: [], hits: {} });
    for (const m of machines) m.f = { q: 0, T: m.kind === 'heat' ? (inService(m) ? 60 : winter ? 5 : 32) : 0, over: 0, p: 0 };
  };
  const tell = (t, bad = false, how, k) => { if (F.quiet <= 0) F.ev.push([t, bad, how, k]); }, hit = k => { F.hits[k] = (F.hits[k] ?? 0) + 1; };
  const powered = m => m.s.run && !m.s.lock && m.s.power && !m.fire && !m.esc;

  // dt — секунды игрока, h — часы смены
  F.step = (dt, h) => {
    F.quiet -= dt; const wells = all('well'), seps = all('sep'), heats = all('heat'), pumps = all('pump'), tank = one('tank'), comp = one('comp'), ea = seps[0].s.v.ea;
    const trip = (m, bad, lim, text, k, how) => { m.f.over = powered(m) && bad ? m.f.over + dt : 0; if (m.f.over > lim) { m.f.over = 0; m.s.run = 0; hit(k); F.ev.push([m.id + ' ' + text, true, how, k]); } };

    /* скважины: станок-качалка качает почти постоянно, противодавление гребёнки чуть снижает подачу */
    const back = 1 - .3 * clamp((F.pm - .65) / .4, 0, 1); let qw = 0;
    for (const m of wells) {
      const v = m.s.v, open = v.v1 && v.v2 && v.bop, k = m.fault?.k; const plug = k === 'hyd' && !m.s.fixed;
      /* штанговый насос объёмный: на закрытую линию давление растёт с каждым ходом, пока электроконтактный манометр не остановит станок */
      if (powered(m) && (!open || plug) && m.s.p * PM >= SET.line) { m.s.run = 0; hit('line'); F.ev.push([m.id + ' остановлен защитой: на выкиде ' + r2(m.s.p * PM) + ' МПа' + (plug ? ', линию закупорило' : ', линия закрыта'), true, plug ? 'При росте давления на выкиде сразу остановить станок и отсечь линию' : 'Сначала остановить станок, потом закрывать выкидную линию', 'line']); }
      const q = !powered(m) || !open || F.esd || k === 'belt' ? 0 : WELL * back * (m.s.fixed ? 1 : k === 'hyd' ? .35 : k === 'pack' ? .8 : 1); m.f.q = damp(m.f.q, q, 1.6, dt); qw += m.f.q;
    }
    F.qw = qw;

    /* гребёнка: поток делится между открытыми сепараторами, часть может уходить в аварийную ёмкость */
    const takes = seps.filter(m => m.s.v.vin && m.s.lvl < .95 && !m.esc), toEa = ea && F.ea < 1 ? (takes.length ? .3 : 1) : 0, blocked = !takes.length && !toEa, ret = !ea && F.ea > .081 && takes.length ? 25 : 0, qs = blocked ? 0 : qw * (1 - toEa) + ret; /* накопленное в ЕА-1 подпорный насос возвращает в сепараторы, 25 т/ч */
    F.ea = clamp(F.ea + (qw * toEa - ret) * h / EA, 0, 1);
    const mean = takes.length ? takes.reduce((a, m) => a + m.s.p * PM, 0) / takes.length : .2;
    const hf = comp.s.v.hf, auto = comp.s.auto; F.pm = blocked ? Math.min(SET.psv, F.pm + dt * (.008 + .036 * qw / 90)) : damp(F.pm, mean + .02 + .02 * qw / 90, 1.1, dt);
    if (F.pm > SET.esd && !F.esd) { F.esd = true; hit('esd'); for (const m of wells) if (m.s.run && !m.s.lock) { m.s.run = 0; m.s.esd = 1; } /* станки встают по-настоящему и сами обратно не пускаются */ F.ev.push([(blocked ? 'Гребёнка закрыта' : 'Газу некуда идти') + ', давление ' + r2(F.pm) + ' МПа. Защита остановила скважины', true, blocked ? 'Сначала открыть вход резервного сепаратора, потом закрывать рабочий' : 'Держать открытым выход газа, а при остановке компрессора открыть сброс на факел', 'esd']); } else if (F.esd && F.pm < SET.back && !blocked) { F.esd = false; if (wells.some(m => m.s.esd)) tell('Давление упало до ' + r2(F.pm) + ' МПа, защита снята. Осмотрите станки и пустите каждый со щита'); } for (const m of wells) { m.s.hold = F.esd ? F.pm : 0; if (m.s.run) m.s.esd = 0; }

    /* сепараторы: давление держит регулятор газа, уровень — регулятор уровня */
    const kRun = powered(comp) && comp.s.v.vin && comp.s.v.vout, kOn = kRun && !hf, out_ = hf ? SET.hand : kOn ? SET.gas : auto ? SET.auto : 0; /* куда уходит газ: ручной сброс, компрессор, автоматический сброс; 0 — некуда, давление растёт, пока идёт поток */
    trip(comp, !comp.s.v.vin || !comp.s.v.vout, SET.comp, 'остановлен защитой: закрыта задвижка на приёме или нагнетании', 'comp', 'Сначала остановить компрессор, потом закрывать задвижки');
    const openT = [tank.s.v.t1, tank.s.v.t2], drain = openT[0] || openT[1]; let qo = 0;
    for (const m of seps) {
      const s = m.s, v = s.v, i = takes.includes(m) ? qs / takes.length : 0, stuck = m.fault?.k === 'lcv' && !s.fixed; m.f.q = damp(m.f.q, i, 2.2, dt);
      const p = v.gas && out_ ? out_ + (i ? 0 : -.02) : v.vin || v.gas ? s.p * PM + (i > 1 ? .045 * i / 90 : 0) : v.vout ? .3 : s.p * PM; m.f.pt = (m.f.psv ? SET.seat - .05 : Math.min(SET.psv + .04, p)) / PM; m.f.psvT = (m.f.psvT ?? 99) + dt;
      /* клапан открывается на уставке, сбрасывает газ на факел и садится на 0,90; пока газу некуда идти, он будет открываться снова */
      if (s.p * PM >= SET.psv && !m.f.psv) { m.f.psv = 1; hit('psv'); if (m.f.psvT > 25) { m.f.psvT = 0; F.ev.push([m.id + ': ' + r2(s.p * PM) + ' МПа, открылся предохранительный клапан, газ идёт на факел', true, 'Не закрывать выход газа у работающего сепаратора', 'psv']); } } else if (m.f.psv && s.p * PM < SET.seat) m.f.psv = 0;
      const path = v.vout && drain && (v.byp || v.lb1 && v.lb2 && !stuck), auto = v.lb1 && v.lb2 && !stuck; let out = 0;
      if (path) out = clamp(auto && v.byp ? m.f.q + 60 * (s.lvl - .1) : auto ? m.f.q + 160 * (s.lvl - .5) : m.f.q + 120 * (s.lvl - .35), 0, SEP); if (s.lvl < .03) out = Math.min(out, m.f.q);
      if (!(stuck && !v.byp && v.vin)) s.lvl = clamp(s.lvl + (m.f.q - out) / 90 * dt * .035, 0, 1); // при заклиненном регуляторе уровень ведёт сама неисправность
      m.f.out = path ? out : stuck && v.vout ? m.f.q * .5 : 0; qo += m.f.out;
      if (s.lvl > SET.hi && v.vin && !stuck) { v.vin = 0; m.f.hi = 1; hit('hi'); F.ev.push([m.id + ': уровень 93 %, защита закрыла вход. Дайте уровню упасть, потом открывайте', true, 'Не закрывать выход нефти у работающего сепаратора', 'hi']); } else if (s.lvl < .8) m.f.hi = 0; if (auto && v.byp && s.lvl < .2 && m.f.q > 5 && !m.f.lo) { m.f.lo = 1; tell(m.id + ': байпас открыт при исправном регуляторе, уровень падает', true); } else if (s.lvl > .3) m.f.lo = 0;
    }
    F.qo = qo;

    /* печи: на горящей и проточной печи выход держится у 62 °C, без потока змеевик перегревается */
    const Tin = F.winter ? 14 : 34, through = heats.filter(m => m.s.v.oin); let T = 0;
    for (const m of heats) {
      const s = m.s, q = s.v.oin ? qo / through.length : 0; m.f.q = q; if (s.flame && q < 8) { m.f.T += dt * 1.2; if (m.f.T > SET.coil) { s.flame = 0; s.purged = 0; hit('coil'); F.ev.push([m.id + ' погашена защитой: нефть через печь не идёт, змеевик перегрет', true, 'Сначала закрыть топливный газ, потом останавливать нефть через печь', 'coil']); } } else m.f.T = damp(m.f.T, s.flame ? SET.out : q > 8 ? Tin : F.winter ? 0 : 30, s.flame ? .16 : q > 8 ? .07 : .02, dt); if (q > 8) T += m.f.T * q;
    }
    F.To = damp(F.To, qo > 8 && through.length ? T / qo : Tin, 1, dt); if (qo > 8) { if (F.To < 45 && !F.cold) { F.cold = 1; tell('Нефть остывает: после печей ' + r0(F.To) + ' °C. Вязкость растёт, насосы теряют подачу', true, heats.some(inService) ? undefined : 'Держать в работе хотя бы одну печь', 'cold'); } else if (F.To > 54) F.cold = 0; }

    /* резервуары: один на приёме, из другого откачивают */
    const n = openT[0] + openT[1]; if (n === 1) { F.recv = openT[0] ? 0 : 1; F.del = 1 - F.recv; } else if (n === 2) F.del = F.L[0] > F.L[1] ? 0 : 1; const qin = tank.esc ? qo * .3 : qo;
    F.Tt += (F.To - F.Tt) * clamp(qin * h / (TANK * (F.L[0] + F.L[1]) * .5), 0, 1) - (F.Tt - (F.winter ? -10 : 32)) * .006 * h; if (n) for (const i of [0, 1]) if (openT[i]) F.L[i] = Math.min(.99, F.L[i] + qin / n * h / TANK);

    /* откачка: холодная нефть вязкая, подача падает, давление растёт */
    const low = F.L[F.del] < (F.dry ? SET.low + .05 : SET.low); if (low && !F.dry) F.ev.push(['РВС-' + (F.del + 1) + ' пуст, насосы теряют подачу. Переключите резервуары', true, 'Переключать резервуары заранее, пока на откачке есть 15 %', 'low']), hit('low'); F.dry = low;
    const work = pumps.filter(m => powered(m) && m.s.v.vin && m.s.v.vout), visc = clamp((F.Tt - 12) / 33, 0, 1), cap = F.dry ? 0 : (work.length > 1 ? 125 : work.length ? 95 : 0) * (.5 + .5 * visc);
    for (const m of pumps) { m.f.kp = damp(m.f.kp ?? (powered(m) ? PUMP.k : .5), powered(m) ? PUMP.k : .5, 1.6, dt); if (!powered(m)) m.s.pok = m.s.built = 0; else if (m.s.p > PUMP.up) m.s.built = 1; /* built — насос набрал давление, pok — слесарь убедился в этом по манометру */ trip(m, !m.s.v.vin, SET.dry, 'остановлен защитой по сухому ходу: приём закрыт', 'dry', 'Сначала остановить насос, потом закрывать приём'); if (m.s.v.vin) trip(m, !m.s.v.vout, SET.shut, 'остановлен защитой: долго работал на закрытую задвижку', 'shut', 'После пуска проверить давление и открыть выкид, долго на закрытую задвижку не работать'); m.f.q = damp(m.f.q, work.includes(m) ? cap / work.length : 0, 1.8, dt); }
    F.qe = damp(F.qe, cap, 1.8, dt); /* сеть: 2,0 МПа подпора и трение; один насос 2,4 МПа, два вместе 2,7, на закрытую задвижку каждый даёт 2,9 */ F.pd = damp(F.pd, work.length ? 2 + .4 * (F.qe / 95) ** 2 + (1 - visc) * .25 : 2, 1.2, dt); F.L[F.del] = Math.max(.02, F.L[F.del] - F.qe * h / TANK); F.sold += F.qe * h;

    /* газ */
    const rel = seps.some(m => m.f.psv); F.relief = damp(F.relief, rel ? 1 : 0, rel ? 4 : 1.2, dt); F.flared += F.relief * 90 * .12 * h;
    F.gas = damp(F.gas, kOn ? 1 : 0, 1, dt); F.flared += (1 - F.gas) * qw * .12 * h; comp.f.q = kOn ? qw * .12 : 0; comp.f.p = kOn ? 3.6 : comp.s.p * PM;
    const way = hf ? 'hf' : kOn ? 'k' : auto ? 'auto' : 'psv'; if (way !== F.way && F.way !== undefined) { if (way === 'auto') hit('auto'); tell({ hf: 'Весь газ сброшен на факел вручную, компрессор на рециркуляции', k: 'Компрессор принял газ, давление в сепараторах 0,62 МПа', auto: 'Компрессор стоит: автоматика сбросила газ на факел, давление в сепараторах 0,74 МПа', psv: 'Компрессор стоит, автосброс выключен: давление растёт, при 0,90 МПа защита остановит скважины' }[way], way !== 'k' && way !== 'hf', way === 'psv' ? 'Держать автосброс включённым или сразу открыть сброс на факел' : undefined, way); } F.way = way;

    /* смена маршрута: игрок сразу узнаёт, куда теперь идёт поток */
    const ids = l => l.map(m => m.id).join(' + '), route = [blocked ? '' : takes.length ? ids(takes) + (toEa ? ' + ЕА-1' : '') : 'ЕА-1', ids(through), ids(work)].join('|'); F.rt = (F.rt ?? 0) + dt; if (route !== F.cand) { F.cand = route; F.rt = 0; }
    if (F.rt > 1.2 && F.route !== route) {
      if (F.route !== null) {
        const [a, b, c] = F.route.split('|'), [x, y, z] = route.split('|');
        if (x !== a && x) tell(x === 'ЕА-1' ? 'Скважины качают в ЕА-1. Свободно ' + r0((1 - F.ea) * EA / Math.max(qw, 1) * 60) + ' мин, в добычу эта нефть не идёт' : 'Поток идёт через ' + x + ', давление ' + r2(mean) + ' МПа', x === 'ЕА-1');
        else if (y !== b) tell(y ? 'Нефть греется через ' + y : 'Обе печи закрыты: нефть идёт по байпасу холодной', !y); else if (z !== c) tell(z ? 'Откачка: ' + z + ', ' + r0(cap) + ' т/ч' : 'Откачка встала. Резервуары наполняются, до верха ' + r0((.97 - F.L[F.recv]) * TANK / Math.max(qo, 1)) + ' ч', !z, 'Сначала пустить резервный насос, потом останавливать рабочий', 'noexp');
      } F.route = route;
    }
  };

  /* причинно-следственная таблица защит: [параметр, сейчас, уставка, действие, '' | near | trip, сколько раз сработала] */
  F.table = summer => {
    const seps = all('sep'), heats = all('heat'), pumps = all('pump'), wells = all('well'), comp = one('comp'), n = k => F.hits[k] ?? 0, top = (l, f) => l.reduce((a, b) => f(b) > f(a) ? b : a), st = (v, near, trip) => v >= trip ? 'trip' : v >= near ? 'near' : '';
    const w = top(wells, m => m.s.p), p = top(seps, m => m.s.p), l = top(seps, m => m.s.lvl), h = top(heats, m => m.f.T), run = l => l.filter(powered).map(m => m.id).join(', ') || 'стоят', off = (l, bad) => l.some(m => powered(m) && bad(m)) ? 'near' : '', t = wells.concat(pumps, comp).filter(m => m.s.run).reduce((a, m) => Math.max(a, m.s.temp), 0);
    return [
      ['Давление газа в сепараторах', r2(p.s.p * PM) + ' МПа', r2(SET.auto) + ' МПа', comp.s.auto ? 'Газ автоматически уходит на факел' : 'Автосброс выключен, открыть сброс вручную', st(p.s.p * PM, SET.auto - .03, SET.psv), n('auto')],
      ['Давление в гребёнке', r2(F.pm) + ' МПа', r2(SET.esd) + ' МПа', 'Останов всех скважин', F.esd ? 'trip' : st(F.pm, SET.back, SET.esd), n('esd')],
      ['Давление в сепараторе, клапан', p.id + ' ' + r2(p.s.p * PM) + ' МПа', r2(SET.psv) + ' МПа', 'Предохранительный клапан открывается на факел', st(p.s.p * PM, SET.esd, SET.psv), n('psv')],
      ['Уровень в сепараторе', l.id + ' ' + r0(l.s.lvl * 100) + ' %', r0(SET.hi * 100) + ' %', 'Закрывается вход в сепаратор', st(l.s.lvl, .8, SET.hi), n('hi')],
      ['Температура змеевика печи', h.id + ' ' + r0(h.f.T) + ' °C', SET.coil + ' °C', 'Печь гаснет, топливный газ отсечён', st(h.f.T, SET.coil - 15, SET.coil), n('coil')],
['Давление на выкиде скважины', w.id + ' ' + r2(w.s.p * PM) + ' МПа', r2(SET.line) + ' МПа', 'Останов станка-качалки', st(w.s.p * PM, 1.5, SET.line), n('line')],
      ['Приём насоса закрыт', run(pumps), SET.dry + ' с', 'Останов насоса по сухому ходу', off(pumps, m => !m.s.v.vin), n('dry')],
      ['Выкид насоса закрыт', run(pumps), SET.shut + ' с', 'Останов насоса', off(pumps, m => !m.s.v.vout), n('shut')],
      ['Приём или нагнетание К-1 закрыты', run([comp]), SET.comp + ' с', 'Останов компрессора, газ на факел', off([comp], m => !(m.s.v.vin && m.s.v.vout)), n('comp')],
      ['Уровень в РВС на откачке', 'РВС-' + (F.del + 1) + ' ' + r0(F.L[F.del] * 100) + ' %', r0(SET.low * 100) + ' %', 'Срыв подачи насосов, переключить резервуары', st(1 - F.L[F.del], .82, 1 - SET.low), n('low')],
      ...(summer ? [['Температура привода', r0(t) + ' °C', SET.hot + ' °C', 'Останов по перегреву', st(t, 85, SET.hot), n('hot')]] : []),
    ];
  };
  /* давление на устье: рабочее = гребёнка + трение в линии; без пути растёт; станок стоит и линия закрыта — остаётся запертым до стравливания */
  F.headP = (m, dt) => {
    const s = m.s, v = s.v, plug = m.fault?.k === 'hyd' && !s.fixed, open = v.v1 && v.v2 && !plug, on = powered(m) && m.fault?.k !== 'belt';
    if (on && (!open || !v.bop)) return Math.min((SET.line + .02) / PM, s.p + dt * (plug && v.v1 && v.v2 ? 1.5 / (.6 * (m.fault.T || 120)) : .3) / PM);
    if (open) return damp(s.p, (F.pm + SET.head * (m.f.q / WELL) ** 2) / PM, 1.4, dt);
    return plug && (v.v1 || v.v2) ? Math.max(s.p, F.pm / PM) : s.p;
  };
  // пора переключать резервуары
  F.tankDue = k => { const v = one('tank').s.v; return v.t1 + v.t2 === 1 && (F.L[F.recv] > k || F.L[F.del] < 1.07 - k); };
  // строка приборов у ближайшего аппарата
  F.pv = m => {
    const s = m.s, f = m.f; if (!f) return '';
    switch (m.kind) {
      case 'well': return r1(f.q / WELL * UNIT) + ' т/ч (' + r0(f.q / WELL * UNIT * 24) + ' т/сут) · куст ' + r0(f.q) + ' т/ч · ' + r2(s.p * PM) + ' МПа';
      case 'sep': return r0(f.q) + ' т/ч · ' + r2(s.p * PM) + ' МПа · уровень ' + r0(s.lvl * 100) + ' %' + (f.q < 1 && sepOpen(m) === false && can(m) ? ' · резерв' : '');
      case 'heat': return r0(f.q) + ' т/ч · ' + r0(f.T) + ' °C' + (s.flame ? '' : ' · пламени нет');
      case 'pump': return r0(f.q) + ' т/ч · ' + r2(s.p * (f.kp ?? .5)) + ' МПа' + (s.run && !s.lock && !s.v.vout ? s.built ? ' · давление набрано' : ' · набирает давление' : '') + (!s.run && !s.lock ? ' · резерв' : '');
      case 'comp': return r1(f.q) + ' тыс. м³/ч · ' + r2(f.p) + ' МПа';
      case 'tank': return 'РВС-1 ' + r0(F.L[0] * 100) + ' % · РВС-2 ' + r0(F.L[1] * 100) + ' % · ' + r0(F.Tt) + ' °C';
      case 'flare': return s.flame ? 'На факел ' + r1((1 - F.gas) * F.qw * .12) + ' тыс. м³/ч' : 'Пламени нет';
      default: return s.power && s.run ? '0,4 кВ' : 'Напряжения нет';
    }
  };
  return F;
}
