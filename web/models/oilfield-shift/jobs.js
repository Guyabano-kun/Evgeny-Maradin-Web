// Наряды: неисправности, порядок работ, чем опасен каждый узел и что проверить до пуска. Здесь нет графики и интерфейса.
/* Давление стравливается только там, где участок отсечён: для каждого крана указано, какое давление он снимает и какие задвижки его питают */
export const BLEED = {
  well: { bleed: ['p', 'bop', 'v1'], dr: ['p', 'v1', 'v2'] }, pump: { bleed: ['p', 'vout', 'vin'] }, comp: { bleed: ['p', 'vin', 'vout'] },
  sep: { bleed: ['p', 'vin', 'vout', 'gas'], ldr: ['lp', 'lb1', 'lb2'] },
};
export const feedOpen = (m, k) => BLEED[m.kind][k].slice(1).find(v => m.s.v[v]);
export const fed = m => { const v = m.s.v; return m.kind === 'well' ? m.fault?.k === 'hyd' ? v.v1 || v.v2 : v.bop || v.v1 : m.kind === 'sep' ? v.vin || v.vout || v.gas : m.kind === 'pump' || m.kind === 'comp' ? v.vin || v.vout : 1; };
export const COOL = { well: 'motor', pump: 'bear', comp: 'rad' };
/* Резерв: у С-1, П-1 и Н-1 есть пара (m.peer). Один аппарат в работе, второй готов принять поток */
export const sepOpen = m => { const v = m.s.v; return !!(v.vin && v.gas && v.vout && (v.byp || v.lb1 && v.lb2)); };
export const can = m => !!m && !m.fault && !(m.fire > 0) && !m.esc && (m.kind !== 'pump' || !!m.s.power); // резервный насос без напряжения не поможет
export const inService = m => { if (!m || m.fire > 0 || m.esc) return false; const s = m.s, v = s.v; return m.kind === 'sep' ? sepOpen(m) : m.kind === 'heat' ? !!(v.oin && s.flame) : m.kind === 'pump' ? !!(s.run && !s.lock && v.vin && v.vout) : !!(s.run && !s.lock); };
export function reserve(m) { const s = m.s; s.run = m.kind === 'pump' ? 0 : 1; if (m.kind === 'sep') { s.v.vin = 0; s.lvl = .3; } if (m.kind === 'heat') Object.assign(s, { flame: 0, purged: 0 }, { v: { fuel: 0, oin: 0 } }); if (m.kind === 'pump') s.v.vout = 0; }
export const initS = m => ({ auto: 1, run: 1, lock: 0, power: 1, p: m.kind === 'well' ? 1.25 : .7, lp: .7, lvl: .45, fixed: 0, known: 0, acc: 0, verified: 0, air: 0, test: 0, gnd: 0, grd: 1, brk: 0, purged: 0, flame: 1, temp: 52 + Math.random() * 14, hr: .17 + Math.random() * .16, v: { well: { v1: 1, v2: 1, bop: 1, eq: 0 }, pump: { vin: 1, vout: 1 }, sep: { vin: 1, ea: 0, vout: 1, gas: 1, lb1: 1, lb2: 1, byp: 0 }, heat: { fuel: 1, oin: 1 }, comp: { vin: 1, vout: 1, hf: 0 }, ktp: {}, tank: { t1: 1, t2: 0 }, flare: { pilot: 1 } }[m.kind] });

const S = {
  doc: { k: 'doc', t: 'Принять наряд-заказ', ok: s => s.acc }, lock: { k: 'panel', t: 'Остановить, повесить замок и плакат', ok: s => s.lock }, start: { k: 'panel', get t() { return START; }, ok: (s, m) => !s.lock && (s.run || inService(m.peer)) },
  close: (k, t) => ({ k, t, ok: s => !s.v[k] }), open: (k, t) => ({ k, t, ok: s => s.v[k] }), bleed: (k, t, p = 'p') => ({ k, t, bl: 1, ok: s => s[p] < .06 }), fix: (k, t) => ({ k, t, fx: 1, ok: s => s.fixed }),
  air: k => ({ k, t: 'Проверить воздух газоанализатором', ok: s => s.air }), brk: { k: 'brake', t: 'Затянуть тормоз', ok: s => s.brk }, unb: { k: 'brake', t: 'Отпустить тормоз', ok: s => !s.brk },
  goff: t => ({ k: 'guard', t: 'Снять ' + t, ok: s => !s.grd }), gon: t => ({ k: 'guard', t: 'Вернуть ' + t + ' на место', ok: s => s.grd }),
};
export const START = 'Снять замок и пустить';
/* Перевод на резерв. Если пары нет или она сама сломана, скважины временно качают в ЕА-1, а печь и насос просто стоят */
const first = m => m.ea ?? m; // задвижка в ЕА-1 стоит на гребёнке у С-1
const toSep = m => { const p = m.peer; return { get at() { return can(p) ? p : first(m); }, get k() { return can(p) ? !p.s.v.gas ? 'gas' : !p.s.v.vout ? 'vout' : !(p.s.v.byp || p.s.v.lb1 && p.s.v.lb2) ? p.s.v.lb1 ? 'lb2' : 'lb1' : 'vin' : 'ea'; }, get t() { return can(p) ? 'Принять поток на резервный ' + p.id : 'Перевести скважины в ёмкость ЕА-1'; }, ok: () => inService(p) || first(m).s.v.ea }; };
const toHeat = m => { const p = m.peer; return [{ at: p, k: 'oin', t: 'Пустить нефть через резервную ' + p?.id, ok: () => !can(p) || p.s.v.oin }, { at: p, get k() { const s = p.s; return s.purged ? s.v.fuel ? 'ign' : 'fuel' : s.v.fuel ? 'fuel' : 'ign'; }, get t() { const s = p.s; return s.purged ? s.v.fuel ? 'Разжечь ' + p.id : 'Открыть топливный газ на ' + p.id : s.v.fuel ? 'Закрыть топливный газ на ' + p.id : 'Продуть топку ' + p.id; }, ok: () => !can(p) || p.s.flame }]; };
/* Центробежный насос: приём открыт, выкид закрыт → пуск → давление набрано (на закрытую задвижку оно выше рабочего) → плавно открыть выкид. Останов: двигатель → выкид → приём; обратный поток держит обратный клапан */
export const PUMP = { off: 2.9, k: 2.9 / .9, up: .86 }; // напор на закрытую задвижку, МПа; МПа на единицу манометра; доля, с которой насос считается набравшим давление
export const nextStart = p => { const s = p.s, v = s.v, on = s.run && !s.lock; return !v.vin ? 'vin' : !on ? v.vout ? 'vout' : 'panel' : v.vout ? null : s.pok ? 'vout' : 'pi'; };
const START_T = { vin: id => 'Открыть приём ' + id, panel: id => 'Пустить ' + id + ' на закрытый выкид', pi: id => 'Проверить, что ' + id + ' набрал давление', vout: (id, on) => (on ? 'Плавно открыть выкид ' : 'Закрыть выкид перед пуском ') + id };
const startT = p => { const k = nextStart(p); return k ? START_T[k](p.id, p.s.run && !p.s.lock) : ''; };
const toPump = m => { const p = m.peer; return { at: p, get k() { return nextStart(p) ?? 'vout'; }, get t() { return can(p) && startT(p) || 'Пустить резервный ' + p.id; }, ok: () => !can(p) || inService(p) }; };
/* единое правило для узлов с парой: сначала принять поток на резерв, потом останавливать рабочий */
export const reserveFirst = m => !!m.peer && can(m.peer) && !inService(m.peer) && inService(m);
const back = m => [{ k: 'panel', get t() { return inService(m.peer) ? 'Снять замок, оставить в резерве' : START; }, ok: s => !s.lock && (s.run || inService(m.peer)) }, { k: 'pi', t: 'Проверить, что насос набрал давление', ok: s => s.pok || s.v.vout || inService(m.peer) }, { k: 'vout', t: 'Плавно открыть выкид, следить за давлением', ok: s => s.v.vout || inService(m.peer) }];
/* look — где видно причину; part — деталь; haz — что проверяется перед вскрытием узла; live — пока верно, авария развивается; op — переключение без ремонта, наряд-заказ не нужен */
export const FAULTS = {
  well: [
    { k: 'belt', look: 'belt', part: 'belt', t: 130, sym: 'Подача упала до нуля, двигатель работает', cause: 'Порван клиновой ремень', work: 'Замена клинового ремня', haz: ['spin', 'brk'], grd: 1, bolts: 3, live: s => !s.lock, steps: [S.doc, S.lock, S.brk, S.goff('ограждение ремня'), S.fix('belt', 'Надеть новый ремень и натянуть'), S.gon('ограждение'), S.unb, S.start] },
    { k: 'pack', look: 'pack', part: 'seal', t: 110, sym: 'Нефть у устья, пахнет газом', cause: 'Изношен устьевой сальник', work: 'Замена набивки устьевого сальника', haz: ['spin', 'brk', 'press', 'bop'], air: 1, leak: 1, fire: 1, bolts: 4, live: s => s.p > .15, steps: [S.doc, S.lock, S.brk, S.close('bop', 'Закрыть превентор штока'), S.close('v1', 'Закрыть задвижку у устья'), S.bleed('bleed', 'Стравить остаток спускным краном'), S.air('pack'), S.fix('pack', 'Заменить набивку сальника'), S.open('bop', 'Открыть превентор'), S.open('v1', 'Открыть задвижку, осмотреть на течь'), S.unb, S.start] },
    /* двигатель ремонтирует электрик: слесарь смотрит, что показывает щит, и вызывает восемнадцатого */
    { k: 'phase', op: 1, crew: 1, look: 'panel', t: 140, sym: 'Станок остановлен защитой', cause: 'Защита двигателя: пропала фаза, нужен электрик', trip: 1, live: s => !s.called, steps: [{ t: 'Вызвать восемнадцатого: у слесаря нет допуска', ok: s => s.called }, { t: 'Электрик отключает станок, вешает замок и плакат', ok: s => s.lock }, { t: 'Проверяет отсутствие напряжения', ok: s => s.verified || s.fixed }, { fx: 1, t: 'Подтягивает контакт в коробке двигателя', ok: s => s.fixed }, { t: 'Снимает замок и пускает станок', ok: s => !s.lock && s.run }] },
    { k: 'hyd', winter: 1, look: 'line', part: 'meth', t: 115, sym: 'Давление на выкиде растёт, подача падает', cause: 'Гидратная пробка между задвижками выкидной линии', work: 'Удаление гидратной пробки', haz: ['spin', 'ends', 'press'], bolts: 0, sec: 4, press: 1, live: s => s.run && !s.lock, steps: [S.doc, S.lock, S.close('v1', 'Закрыть задвижку у устья'), S.close('v2', 'Закрыть линейную задвижку'), S.open('eq', 'Открыть перемычку: давление с двух сторон пробки сравняется'), S.bleed('dr', 'Медленно стравить через слив перемычки'), S.fix('line', 'Закачать метанол, не греть огнём'), S.close('eq', 'Закрыть перемычку'), S.open('v2', 'Открыть линейную задвижку'), S.open('v1', 'Открыть задвижку у устья'), S.start] }],
  pump: [
    { k: 'seal', look: 'seal', part: 'seal', t: 105, sym: 'Нефть под насосом', cause: 'Пробито торцевое уплотнение', work: 'Замена торцевого уплотнения', haz: ['spin', 'iso2', 'press'], air: 1, grd: 1, leak: 1, fire: 1, bolts: 4, live: s => s.p > .15, steps: m => [S.doc, toPump(m), S.lock, S.close('vout', 'Закрыть задвижку на выкиде'), S.close('vin', 'Закрыть задвижку на приёме'), S.bleed('bleed', 'Сдренировать насос до нуля'), S.air('seal'), S.goff('кожух муфты'), S.fix('seal', 'Заменить торцевое уплотнение'), S.gon('кожух муфты'), S.open('vin', 'Открыть приём, заполнить, выпустить воздух, осмотреть на течь'), ...back(m)] },
    { k: 'bear', look: 'bear', part: 'bear', t: 95, sym: 'Вибрация 11 мм/с, посторонний шум', cause: 'Разрушен подшипник', work: 'Замена подшипника', haz: ['spin', 'iso2', 'press'], grd: 1, fire: 1, smoke: 1, bolts: 4, live: s => !s.lock, steps: m => [S.doc, toPump(m), S.lock, S.close('vout', 'Закрыть задвижку на выкиде'), S.close('vin', 'Закрыть задвижку на приёме'), S.bleed('bleed', 'Сдренировать насос до нуля'), S.goff('кожух муфты'), S.fix('bear', 'Заменить подшипник'), S.gon('кожух муфты'), S.open('vin', 'Открыть приём, заполнить насос, выпустить воздух'), ...back(m)] }],
  sep: [
    { k: 'lcv', look: 'level', t: 95, sym: 'Уровень в сепараторе растёт', cause: 'Регулятор уровня заклинило закрытым', work: 'Ревизия регулятора уровня', haz: ['byp', 'lcviso', 'lcvp'], air: 1, bolts: 3, live: s => !s.v.byp && s.v.vin, steps: [S.doc, { k: 'byp', t: 'Приоткрыть байпас, держать уровень', ok: s => s.v.byp || !s.v.vin }, S.close('lb1', 'Закрыть задвижку до регулятора'), S.close('lb2', 'Закрыть задвижку после регулятора'), S.bleed('ldr', 'Сдренировать узел регулятора до нуля', 'lp'), S.air('lcv'), S.fix('lcv', 'Разобрать и расходить регулятор'), S.open('lb2', 'Открыть задвижку после регулятора'), S.open('lb1', 'Открыть задвижку до регулятора, осмотреть'), S.close('byp', 'Закрыть байпас')] },
    { k: 'flange', look: 'flange', part: 'seal', t: 115, sym: 'Свист у люка, сработал газоанализатор', cause: 'Пробита прокладка фланца люка', work: 'Замена прокладки люка сепаратора', haz: ['sepiso', 'press', 'n2'], air: 1, gas: 1, fire: 1, bolts: 4, live: s => s.p > .15, steps: m => [S.doc, toSep(m), S.close('vin', 'Закрыть входную задвижку'), S.close('vout', 'Закрыть выход нефти'), S.close('gas', 'Закрыть выход газа'), S.bleed('bleed', 'Сбросить давление на факел до нуля'), { k: 'n2', t: 'Продуть азотом', ok: s => s.purged }, { ...S.air('flange'), t: 'Проверить воздух у люка: газ и кислород' }, S.fix('flange', 'Заменить прокладку, обтянуть крест-накрест'), { k: 'n2', t: 'Опрессовать азотом, проверить на течь', ok: s => s.test }, S.open('gas', 'Открыть выход газа'), S.open('vout', 'Открыть выход нефти'), { k: 'vin', t: 'Открыть вход', ok: s => s.v.vin || inService(m.peer) }, { at: first(m), k: 'ea', t: 'Закрыть отвод в ЕА-1', ok: () => !first(m).s.v.ea }] }],
  heat: [{ k: 'flame', look: 'ign', t: 90, sym: 'Нет пламени, нефть остывает', cause: 'Закоптился датчик пламени, газ идёт в топку', work: 'Чистка датчика пламени', haz: ['fuel'], sec: 2.5, live: s => s.v.fuel && !s.flame, steps: m => [S.doc, S.close('fuel', 'Закрыть топливный газ'), ...toHeat(m), { k: 'oin', t: 'Закрыть вход нефти в печь', ok: s => !s.v.oin || !inService(m.peer) }, { k: 'ign', t: 'Продуть топку воздухом', ok: s => s.purged }, S.fix('eye', 'Очистить датчик пламени'), ...[['oin', 'Открыть вход нефти в печь', s => s.v.oin], ['ign', 'Снова продуть топку, газ ещё закрыт', s => s.purged || s.flame], ['fuel', 'Открыть топливный газ', s => s.v.fuel], ['ign', 'Розжиг', s => s.flame]].map(([k, t, ok]) => ({ k, t, ok: s => ok(s) || inService(m.peer) }))] }],
  comp: [
    { k: 'filt', look: 'filt', part: 'filt', t: 120, sym: 'Низкое давление масла', cause: 'Забит масляный фильтр', work: 'Замена масляного фильтра', haz: ['spin'], smoke: 1, sec: 3, live: s => !s.lock, steps: [S.doc, S.lock, S.fix('filt', 'Заменить масляный фильтр'), S.start] },
    { k: 'rod', look: 'rod', part: 'seal', t: 100, sym: 'Утечка газа в компрессорной', cause: 'Пропускает сальник штока', work: 'Замена сальника штока', haz: ['spin', 'iso2', 'press'], air: 1, gas: 1, fire: 1, bolts: 4, live: s => s.p > .15, steps: [S.doc, S.lock, S.close('vin', 'Закрыть задвижку на приёме'), S.close('vout', 'Закрыть задвижку на нагнетании'), S.bleed('bleed', 'Сбросить газ на факел до нуля'), S.air('rod'), S.fix('rod', 'Заменить сальник штока'), S.open('vin', 'Открыть приём, вытеснить воздух на факел, осмотреть на течь'), S.open('vout', 'Открыть нагнетание до пуска'), S.start] }],
  /* у слесаря нет допуска к подстанции: 17-й вызывает электрика, порядок работ выполняет восемнадцатый (crew.js, makeSpark) */
  ktp: [{ k: 'fuse', op: 1, crew: 1, look: 'panel', t: 115, sym: 'Нет напряжения на промысле', cause: 'Сгорел предохранитель, нужен электрик', live: s => !s.called, steps: [{ t: 'Вызвать восемнадцатого: у слесаря нет допуска', ok: s => s.called }, { t: 'Электрик отключает ввод, вешает замок и плакат', ok: s => s.lock }, { t: 'Проверяет отсутствие напряжения', ok: s => s.verified }, { t: 'Накладывает переносное заземление', ok: s => s.gnd }, { fx: 1, t: 'Меняет предохранители', ok: s => s.fixed }, { t: 'Снимает заземление', ok: s => !s.gnd }, { t: 'Снимает замок и включает ввод', ok: s => !s.lock && s.run }] }],
  tank: [{ k: 'full', op: 1, look: 'level', t: 95, sym: m => (m.full ?? 1) ? 'Резервуар на приёме почти полон' : 'Резервуар на откачке почти пуст', cause: 'Пора переключить приём на другой резервуар', live: s => s.v.t1 + s.v.t2 === 1, steps: m => { const a = m.s.v.t1 ? 1 : 2, b = 3 - a; return [S.open('t' + b, 'Сначала открыть приём РВС-' + b), S.close('t' + a, 'Затем закрыть приём РВС-' + a)]; } }],
  flare: [{ k: 'pilot', op: 1, look: 'ign', t: 90, sym: 'Факел погас, газ идёт в атмосферу', cause: 'Закрылся клапан дежурной горелки', live: s => !s.flame, steps: [S.open('pilot', 'Открыть газ дежурной горелки'), { k: 'ign', t: 'Розжиг', ok: s => s.flame }] }],
};
export const heatFault = m => { const k = COOL[m.kind]; return { k: 'hot', look: k, t: 120, sym: 'Останов по перегреву', cause: 'Охлаждение забито пылью', work: 'Чистка охлаждения', haz: ['spin'], smoke: 1, trip: 1, sec: 3, live: s => !s.lock, steps: [S.doc, ...(m.kind === 'pump' ? [toPump(m)] : []), S.lock, ...(m.kind === 'pump' ? [S.close('vout', 'Закрыть задвижку на выкиде')] : []), S.fix(k, 'Продуть охлаждение'), { k: 'panel', t: 'Дать остыть ниже 70 °C', ok: s => s.temp < 70 }, ...(m.kind === 'pump' ? back(m) : [S.start])] }; };
export const fixPoint = f => f.steps.find(x => x.fx)?.k;

/* Что случится, если вскрыть узел без подготовки: [условие безопасности, урон, объяснение, выброс]. Урон 0 — потеря времени */
const HAZ = {
  spin: [s => s.lock, 40, 'Привод запустился: оборудование не остановлено и не заблокировано'],
  brk: [s => s.brk, 30, 'Балансир пошёл под своим весом: тормоз не затянут'],
  press: [s => s.p < .15, 35, 'Выброс под давлением: участок не отсечён и не стравлен', 1],
  bop: [s => !s.v.bop, 35, 'Нефть пошла по штоку: превентор не закрыт', 1],
  iso2: [s => !s.v.vin && !s.v.vout, 35, 'Выброс: узел не отсечён с двух сторон', 1],
  ends: [s => !s.v.v1 && !s.v.v2, 40, 'Пробка сорвалась под давлением: линия не отсечена с двух сторон', 1],
  byp: [s => s.v.byp || !s.v.vin, 0, 'Без байпаса нефти некуда деться: уровень подскочил'],
  lcviso: [s => !s.v.lb1 && !s.v.lb2, 35, 'Выброс нефти: регулятор не отсечён задвижками с двух сторон', 1],
  lcvp: [s => s.lp < .15, 35, 'Выброс нефти: узел регулятора отсечён, но не сдренирован', 1],
  sepiso: [s => !s.v.vin && !s.v.vout && !s.v.gas, 35, 'Выброс: сепаратор отсечён не со всех сторон', 1],
  n2: [s => s.purged, 40, 'Вспышка у люка: в сепараторе остался газ, азотом не продули', 1],
  elec: [s => s.lock && s.verified && s.gnd, 50, s => !s.lock ? 'Удар током: ввод не отключён' : !s.verified ? 'Удар током: отсутствие напряжения не проверено' : 'Удар током: пришло обратное напряжение, а шины не заземлены', 2],
  fuel: [s => !s.v.fuel, 25, 'Газ идёт в топку. Сначала закройте топливный газ'],
};
/* как было правильно: для разбора смены и для наблюдающего */
export const RIGHT = {
  pstop: 'Остановить насос, закрыть выкид, потом приём', pstart: 'Приём открыт, выкид закрыт, пуск, по манометру убедиться, что давление набрано, и только потом плавно открыть выкид',
  spin: 'Остановить, повесить замок и плакат, потом вскрывать', brk: 'Затянуть тормоз станка до начала ремонта', press: 'Отсечь участок и стравить давление до нуля', bop: 'Закрыть превентор штока до работ на сальнике',
  iso2: 'Закрыть задвижки с двух сторон узла', ends: 'Отсечь линию с двух сторон и выровнять давление через перемычку', byp: 'Сначала приоткрыть байпас, потом отсекать регулятор', lcviso: 'Закрыть задвижки до и после регулятора', lcvp: 'Сдренировать узел регулятора до нуля',
  sepiso: 'Закрыть вход, выход нефти и выход газа', n2: 'Продуть сепаратор азотом и проверить воздух', elec: 'Отключить, повесить замок, проверить отсутствие напряжения, заземлить', fuel: 'Закрыть топливный газ до работ в топке',
};
export function violation(m, f) { for (const h of f.haz) { const [ok, dmg, why, fx] = HAZ[h]; if (!ok(m.s)) return { h, dmg, why: typeof why === 'function' ? why(m.s) : why, fx }; } return null; }

/* Проверка перед пуском: null — можно. hurt — травма, иначе пуск просто запрещён */
export function startCheck(m) {
  const s = m.s, v = s.v, f = m.fault;
  if (!s.grd) return { t: 'Ограждение снято. Пуск запрещён, верните его на место' };
  if (m.kind === 'pump' && !s.power) return { t: 'Напряжения нет, насос не пустить. Дождитесь электрика' };
  if (m.kind === 'ktp' && s.gnd) return { t: 'Дуга: напряжение подали на неснятое заземление', hurt: 50, arc: 1 };
  if (f && !s.fixed && (f.trip || f.k === 'fuse')) return { t: 'Защита снова сработала: неисправность не устранена' };
  if (f?.k === 'hot' && s.temp >= 70) return { t: `Ещё ${Math.round(s.temp)} °C. Дайте остыть ниже 70 °C` };
  if (s.brk) return { t: 'Тормоз затянут: сгорит ремень. Отпустите тормоз' };
  if (s.hold) return { t: 'Защита не снята: в гребёнке ' + s.hold.toFixed(2).replace('.', ',') + ' МПа. Сначала откройте путь потоку' };
  if (m.kind === 'well') { if (!v.bop) return { t: 'Превентор закрыт: шток порвёт плашки. Откройте его' }; if (!v.v1 || !v.v2) return { t: 'Выкидная линия закрыта: давление сорвёт сальник. Откройте задвижки до пуска' }; }
  if (m.kind === 'pump' && !v.vin) return { t: 'Приём закрыт: насос сорвёт подачу и пойдёт всухую. Сначала откройте приём' };
  if (m.kind === 'pump' && v.vout) return { t: 'Выкид открыт: двигатель уйдёт в перегрузку, насос не наберёт давление и встанет. Закройте выкид, потом пускайте' };
  if (m.kind === 'comp' && !v.vin) return { t: 'Приём компрессора закрыт. Пуск запрещён' };
  if (m.kind === 'comp' && !v.vout) return { t: 'Поршневой компрессор нельзя пускать на закрытое нагнетание. Откройте его' };
  return null;
}
/* Сначала прекратить подпитку огня, потом тушить: что ещё не отсечено */
export function fireNext(m) {
  const s = m.s, v = s.v, f = m.fault, l = { panel: [s.lock, 'Обесточить и остановить'], v1: [!v.v1, 'Закрыть задвижку у устья'], vin: [!v.vin, m.kind === 'sep' ? 'Закрыть входную задвижку' : 'Закрыть задвижку на приёме'], };
  if (m.kind === 'sep' && v.vin) { const q = toSep(m); if (!q.ok()) return { k: q.k, t: q.t, at: q.at }; }
  const k = ({ well: ['panel', 'v1'], pump: f?.leak ? ['panel', 'vin'] : ['panel'], comp: ['panel', 'vin'], sep: ['vin'] }[m.kind] ?? []).find(k => !l[k][0]); return k ? { k, t: l[k][1], at: m } : null;
}

/* ---------- бланк наряда-заказа ---------- */
const RISK = { spin: 'самопуск привода', brk: 'движение балансира под весом', press: 'выброс под давлением', elec: 'поражение током, дуга', fuel: 'хлопок газа в топке', byp: 'перелив сепаратора', lcvp: 'остаток нефти в узле', ends: 'срыв гидратной пробки', n2: 'взрывоопасная смесь' };
export function order(m, f, n) {
  const before = f.steps.slice(1, f.steps.findIndex(x => x.fx)).filter(x => x.k !== fixPoint(f)).map(x => x.t), risk = [...new Set([...f.haz.map(h => RISK[h]).filter(Boolean), ...(f.gas || f.leak ? ['загазованность'] : []), ...(f.elec && !f.haz.includes('elec') ? ['поражение током'] : [])])];
  return { n, rows: [['Объект', m.id + ', ' + m.name.replace(' ' + m.id, '').toLowerCase()], ['Работа', f.work], ['Опасности', risk.join(', ')], ['До начала', before.join('. ')], ['Защита', 'каска, очки, перчатки' + (f.gas || f.leak || f.haz.includes('press') ? ', газоанализатор, противогаз при себе' : '') + (f.elec ? ', диэлектрические перчатки, щиток от дуги' : '')]] };
}

/* Исправное оборудование, которое игрок сам остановил или перекрыл: что сделать, чтобы вернуть его в работу. Резерв при работающей паре простоем не считается */
export function idle(m) {
  if (m.fault || m.fire > 0) return null; const s = m.s, v = s.v, L = k => m.points[k].label.toLowerCase(), o = (k, t = 'Открыть: ' + L(k)) => ({ k, t }), c = k => o(k, 'Закрыть: ' + L(k)), st = s.lock || !s.run ? o('panel', s.lock ? START : 'Пустить') : null, g = !s.grd ? o('guard', 'Вернуть ограждение на место') : null;
  if (!s.power) return null; /* напряжения нет: пускать нечем, ждём электрика */
  const p = m.peer; if (p) { if (m.kind === 'sep' && v.ea && (inService(m) || inService(p))) return c('ea'); if (inService(p) && !inService(m)) return g ?? (m.kind === 'heat' && v.fuel && !s.flame ? o('fuel', 'Закрыть топливный газ') : null); if (!inService(m) && can(p) && p.pri < m.pri) return null; }
  switch (m.kind) {
    case 'well': return s.hold ? null : g ?? (v.eq ? c('eq') : !v.bop ? o('bop') : !v.v2 ? o('v2') : !v.v1 ? o('v1') : s.brk && st ? o('brake', 'Отпустить тормоз') : st);
    case 'pump': { const k = nextStart(m); return g ?? (k ? { k, t: k === 'panel' && s.lock ? START : startT(m) } : null); }
    case 'comp': return !v.vin ? o('vin') : !v.vout ? o('vout') : st;
    case 'sep': return !v.gas ? o('gas') : !v.vout ? o('vout') : !v.lb2 ? o('lb2') : !v.lb1 ? o('lb1') : !v.vin ? o('vin') : v.byp ? c('byp') : v.ea ? c('ea') : null;
    case 'heat': return !v.oin ? o('oin') : s.flame ? null : !s.purged ? v.fuel ? o('fuel', 'Закрыть топливный газ') : o('ign', 'Продуть топку воздухом') : v.fuel ? o('ign', 'Розжиг') : o('fuel');
    case 'flare': return !v.pilot ? o('pilot') : s.flame ? null : o('ign', 'Розжиг');
    case 'ktp': return s.gnd ? o('gnd', 'Снять заземление') : st;
  } return null;
}
