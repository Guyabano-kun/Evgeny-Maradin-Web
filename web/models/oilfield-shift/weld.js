// Сварочное звено: взять наряд-допуск, сверить его с местом, устранить несоответствия, сварить стык, проследить за местом, закрыть допуск
import * as W from './world.js';
const { V, welds, post } = W, BONUS = 20, WATCH = 14;
const SEASON = { summer: { today: '14 июля', old: '13 июля', cert: '2 декабря', bad: '30 июня' }, winter: { today: '14 января', old: '13 января', cert: '2 марта', bad: '9 января' } };
const FLASH = { blind: 'Вспышка: линия не была заглушена, газ пришёл к дуге', area: 'Искры подожгли горючее у шва', ext: 'Загорелась трава, а огнетушителя рядом нет', gas: 'Вспышка: воздух у шва был загазован' };
const PAPER = { line: 'в допуске другой участок', date: 'допуск выдан на другой день', sign: 'нет подписи допускающего', cert: 'у сварщика просрочены документы' };
export function makeWeld(c) {
  let j = null, wait = 60, n = 0, last = null;
  const show = (w, on) => { for (const k in w.vis) if (k !== 'bad' && k !== 'good') w.vis[k].visible = on; };
  const props = () => { const { w } = j, r = j.rows, b = k => r[k].bad; show(w, true); w.vis.ext.visible = !b('ext'); w.vis.fuel.visible = w.vis.rag.visible = b('area') && !j.cyl; w.vis.cyl.visible = b('area') && j.cyl; w.vis.cyl2.visible = !w.vis.cyl.visible; };
  const row = (t, p, f, site) => ({ t, p, f, site, bad: false, seen: !site });
  function offer(site, bad) {
    const w = site ?? c.pick(welds.filter(x => x !== last)), d = SEASON[c.state.L.id], sh = c.state.L.night ? 'ночь' : 'день', keys = ['line', 'date', 'sign', 'cert', 'blind', 'area', 'ext', 'gas'], lo = c.D().id === 'easy' ? 1 : Math.random() < .2 ? 0 : 1 + (Math.random() * 2 | 0);
    bad ??= keys.sort(() => Math.random() - .5).slice(0, lo); last = w; j = { w, n: 31 + n++, stage: 'take', cyl: Math.random() < .5, pass: 0, q: 0, err: 0, t: 0 }; const B = k => bad.includes(k), wrong = w.line.replace(/\d+$/, q => +q + 1);
    j.rows = {
      line: row('Место', B('line') ? wrong : w.line, 'На бирке: ' + w.line, 1), date: row('Действует', (B('date') ? d.old : d.today) + ', ' + sh, 'Сегодня ' + d.today + ', ' + sh), sign: row('Подписи', B('sign') ? 'Выдал, согласовал' : 'Выдал, согласовал, допустил', 'Нужны все три: выдал, согласовал, допустил'),
      cert: row('Сварщик', 'Удостоверение до: ' + (B('cert') ? d.bad : d.cert), 'Сегодня ' + d.today), blind: row('Отключение', 'Заглушки с двух сторон', B('blind') ? 'Заглушка только с одной стороны' : 'Обе заглушки стоят', 1),
      area: row('Горючее', 'Убрано на 10 м', B('area') ? j.cyl ? 'Газовый баллон в 2 м от шва' : 'Канистра и ветошь у шва' : 'Вокруг шва чисто', 1), ext: row('Огнетушитель', 'Стоит у шва', B('ext') ? 'Огнетушителя нет' : 'На месте, заряжен', 1), gas: row('Воздух', '0 % НКПР', 'Прибор: ' + (B('gas') ? '26' : '0') + ' % НКПР', 1),
    };
    for (const k of bad) j.rows[k].bad = true; w.vis.bad.visible = true; w.vis.good.visible = false; w.hot.emissiveIntensity = 0; props(); j.w.vis.tape.visible = true; c.call('weld', { pr: 1, life: 40 });
  }
  const site = () => Object.values(j.rows).filter(r => r.site), left = () => site().filter(r => !r.seen).length, wrong = () => Object.entries(j.rows).filter(([, r]) => r.bad && r.flag);
  function end(ok) { const w = j.w; show(w, false); if (ok) { c.state.oil += BONUS; c.stats.weld++; c.note('job', 'Сварочное звено: ' + w.line + ', допуск закрыт'); c.good(); c.say(`Наряд-допуск закрыт, линия сдана в эксплуатацию. Плюс ${BONUS} т`, false, 5); w.fixedT = 90; } else { w.vis.bad.visible = true; w.vis.good.visible = false; } j = null; wait = 100; }
  function sheet(msg = '') {
    const seen = !left(), flags = Object.values(j.rows).filter(r => r.flag).length;
    c.doc({
      title: 'Наряд-допуск № ' + j.n, sub: 'Огневые работы: электросварка стыка. ' + (j.stage === 'take' ? 'Сверьте каждую строку с местом.' : seen ? 'Отметьте строки, где допуск не сходится с местом.' : `Сначала осмотрите место: ${5 - left()} из 5.`), msg,
      rows: Object.values(j.rows).map(r => ({ t: r.t, v: r.p, f: r.seen ? r.f : 'не проверено на месте', on: !!r.flag, tap: seen && j.stage === 'check' ? () => { r.flag = !r.flag; sheet(); } : null })),
      btns: j.stage === 'take' ? [['Взять и идти на место', () => { j.stage = 'check'; c.paper(); }], ['Позже', () => { }]] : !seen ? [['Продолжить осмотр', () => { }]] : [flags ? ['Не начинать, устранить отмеченное', reject] : ['Всё сходится, приступить', () => { j.stage = 'weld'; c.paper(); c.say('Допуск проверен. Опустите щиток и варите стык'); }], ['Ещё раз осмотреть', () => { }]],
    });
  }
  function reject() {
    const extra = Object.values(j.rows).filter(r => r.flag && !r.bad); if (extra.length) { c.bad(); if (c.D().guide) for (const r of extra) r.flag = false; sheet(c.D().guide ? 'Эта строка сходится: ' + extra.map(r => r.t.toLowerCase()).join(', ') + '. Отметка снята.' : 'Среди отмеченного есть строка, которая сходится. Проверьте ещё раз.'); return true; }
    j.stage = 'fix'; c.paper(); c.say('Правильно: работу не начинаем, пока это не устранено');
  }
  const fixAt = { line: 'post', date: 'post', sign: 'post', cert: 'post', blind: 'blind', area: 'area', ext: 'ext', gas: 'gas' };
  function repaired(k) { const r = j.rows[k]; r.bad = r.flag = false; if (k === 'area') j.cyl = false; const d = SEASON[c.state.L.id]; if (k === 'line') r.p = j.w.line; if (k === 'date') r.p = r.f.replace('Сегодня ', ''); if (k === 'sign') r.p = 'Выдал, согласовал, допустил'; if (k === 'cert') r.p = 'Удостоверение до: ' + d.cert; if (k === 'blind') r.f = 'Обе заглушки стоят'; if (k === 'area') r.f = 'Вокруг шва чисто'; if (k === 'ext') r.f = 'На месте, заряжен'; if (k === 'gas') r.f = 'Прибор: 0 % НКПР'; props(); c.good(); if (!wrong().length) { j.stage = 'weld'; c.say('Несоответствия устранены. Можно варить'); } }
  const DO = { blind: ['Поставить вторую заглушку', 2.5], area: ['Убрать горючее от шва', 1.4], ext: ['Поставить огнетушитель у шва', .5], gas: ['Проветрить и повторить замер', 3] }, LOOK = { tag: ['line', 'Сверить бирку линии', .5], blind: ['blind', 'Осмотреть заглушки', .7], area: ['area', 'Осмотреть место вокруг шва', .8], ext: ['ext', 'Проверить огнетушитель', .5], gas: ['gas', 'Взять пробу воздуха', 1.4] };
  function action(pt) {
    if (pt === post) { if (!j) return { info: 'Нарядов-допусков пока нет' }; if (j.stage === 'take') return { label: 'Взять наряд-допуск', sec: .4, go: () => sheet() }; const q = wrong().filter(([k]) => fixAt[k] === 'post'); if (j.stage === 'fix' && q.length) return { label: 'Вернуть допуск и получить исправленный', sec: .8, go: () => { c.paper(); q.forEach(([k]) => repaired(k)); } }; return { info: 'Допуск у вас. Идите на место: ' + j.w.line }; }
    if (!j || pt.w !== j.w) return { info: 'Работ здесь нет' }; if (j.stage === 'take') return { info: 'Сначала возьмите наряд-допуск на сварочном посту' };
    if (j.stage === 'watch' && pt.k === 'area' && j.smoke) return { label: 'Залить тлеющее место из огнетушителя', sec: 1.2, go() { j.smoke = 0; c.good(); c.say('Очаг потушен. Продолжайте наблюдать'); } };
    if (pt.k === 'joint') {
      if (j.stage === 'check') return { label: 'Сверить наряд-допуск', sec: .3, go: () => sheet() }; if (j.stage === 'fix') return { info: 'Сначала устраните: ' + wrong().map(([, r]) => r.t.toLowerCase()).join(', ') };
      if (j.stage === 'weld') return { label: 'Опустить щиток и варить', sec: .4, go: () => c.weldMini(j) }; if (j.stage === 'vt') return { label: 'Отбить шлак и осмотреть шов', sec: 1.6, go() { j.stage = 'watch'; j.t = 0; j.smAt = 4 + Math.random() * 5; c.say('Шов годен. Не уходите: понаблюдайте, чтобы нигде не затлело', false, 5); } };
      if (j.stage === 'watch') return { info: 'Наблюдайте за местом ещё ' + Math.ceil(WATCH - j.t) + ' с' }; return { label: 'Закрыть наряд-допуск', sec: .8, go: () => end(true) };
    }
    if (j.stage === 'fix' && j.rows[pt.k]?.bad && j.rows[pt.k].flag) { if (pt.k === 'ext' && !(c.P.ext > 0)) return { info: 'Возьмите огнетушитель на красном щите' }; const [label, sec] = DO[pt.k]; return { label, sec, go() { if (pt.k === 'ext') { c.P.ext = 0; c.inv(); } repaired(pt.k); } }; }
    if (LOOK[pt.k]) { const [k, label, sec] = LOOK[pt.k], r = j.rows[k]; return { label, sec, go() { r.seen = true; c.tone(700, .08, 'sine', .1, 900); c.say(r.f + (j.stage === 'check' && !left() ? '. Всё осмотрено, сверьте допуск у шва' : '')); } }; }
    return { info: 'Исправно' };
  }
  // сварка началась: пропущенное несоответствие проявляется на первом проходе
  function strike() { const miss = Object.keys(j.rows).filter(k => j.rows[k].bad); if (!miss.length || j.q < .5 || j.pass) return false; const k = miss.find(q => FLASH[q]) ?? miss[0]; c.closeMini(); c.stats.viol++; const how = 'До сварки сверить строку допуска с местом: ' + j.rows[k].t.toLowerCase(); if (FLASH[k]) { for (let i = 0; i < 30; i++) c.fire(j.w.src, 1.2); c.hurt(45, FLASH[k], how); } else { c.bad(); c.note('bad', 'Инспектор остановил сварку: ' + PAPER[k], how); c.say('Инспектор остановил работу: ' + PAPER[k], true, 6); } if (c.state.mode === 'play') end(false); else j = null; return true; }
  function passed() { j.pass++; j.q = j.err = 0; j.w.vis.good.visible = true; j.w.vis.bad.visible = false; if (j.pass >= 3) { j.stage = 'vt'; c.closeMini(); c.good(); c.say('Стык заварен. Отбейте шлак и осмотрите шов'); return true; } c.clank(); return false; }
  function tick(dt) {
    if (!j) { if (c.D().demo) return; wait -= dt; if (wait <= 0 && (!c.D().guide || c.quiet())) offer(); return; } const w = j.w, d = Math.hypot(c.P.pos.x - w.x, c.P.pos.z - w.z); w.hot.emissiveIntensity = Math.max(0, w.hot.emissiveIntensity - dt * .5);
    if (j.stage === 'watch') { if (d < 8) j.t += dt; else if (c.state.msgT <= 0) c.say('Вернитесь: за местом огневых работ нужно наблюдать', true, 2); if (j.smAt && j.t > j.smAt) { j.smAt = 0; j.smoke = 12; c.say('Тлеет трава у шва! Огнетушитель под рукой', true); c.bad(); } if (j.smoke > 0) { j.t = Math.min(j.t, WATCH - 1); if (Math.random() < dt * 16) c.puff(w.pts.area.p, V(c.R(.3), .8, c.R(.3)), 2, .2, 1.4, [.3, .3, .3], .4); j.smoke -= dt; if (j.smoke <= 0) { j.smoke = 0; c.stats.viol++; for (let i = 0; i < 14; i++) c.fire(w.pts.area.p, 1); c.hurt(d < 5 ? 20 : 0, 'Трава у шва вспыхнула: очаг не потушили вовремя', 'Не уходить от шва и держать огнетушитель рядом'); } } else if (j.t >= WATCH) { j.stage = 'close'; c.say('Всё спокойно. Закройте наряд-допуск у шва'); } }
  }
  function next() { // куда идти и что делать
    if (!j) return null; const w = j.w, p = k => ({ p: w.pts[k].p, k }); if (j.stage === 'take') return { p: post.p, t: 'Взять наряд-допуск' };
    if (j.stage === 'check') { const k = Object.keys(LOOK).find(k => !j.rows[LOOK[k][0]].seen); return k ? { ...p(k), t: LOOK[k][1] } : { ...p('joint'), t: 'Сверить наряд-допуск' }; }
    if (j.stage === 'fix') { const [k] = wrong()[0]; if (fixAt[k] === 'post') return { p: post.p, t: 'Получить исправленный допуск' }; if (k === 'ext' && !(c.P.ext > 0)) return { p: c.nearest('ext'), t: 'Взять огнетушитель' }; return { ...p(k), t: DO[k][0] }; }
    if (j.stage === 'watch') return j.smoke > 0 ? { ...p('area'), t: 'Потушить тление' } : { ...p('joint'), t: `Наблюдать ${Math.ceil(WATCH - j.t)} с` }; return { ...p('joint'), t: { weld: 'Сварить стык', vt: 'Осмотреть шов', close: 'Закрыть наряд-допуск' }[j.stage] };
  }
  const ST = ['take', 'check', 'fix', 'weld', 'vt', 'watch', 'close'];
  function card() { const i = ST.indexOf(j.stage), l = [['take', 'Взять наряд-допуск на сварочном посту'], ['check', left() ? `Осмотреть место: ${5 - left()} из 5` : 'Сверить наряд-допуск у шва'], ...(j.stage === 'fix' ? [['fix', 'Устранить: ' + wrong().map(([, r]) => r.t.toLowerCase()).join(', ')]] : []), ['weld', 'Сварить стык, 3 прохода'], ['vt', 'Осмотреть шов'], ['watch', 'Наблюдать за местом' + (j.stage === 'watch' ? `, ${Math.ceil(WATCH - j.t)} с` : '')], ['close', 'Закрыть наряд-допуск']]; return { title: 'Сварочное звено', sub: j.w.line + '. По желанию, плюс ' + BONUS + ' т', list: l.map(([k, t]) => [t, ST.indexOf(k) < i ? 'd' : k === j.stage ? 'n' : '']) }; }
  return {
    get job() { return j; }, offer, action, tick, next, card, sheet, strike, passed, end, engaged: () => !!j && j.stage !== 'take', soon() { if (!j) wait = Math.min(wait, 9); }, busy: () => j && j.stage !== 'take' && c.P.pos.distanceTo(V(j.w.x, c.P.pos.y, j.w.z)) < 14, at: () => j && (j.stage === 'take' || j.stage === 'fix' && fixAt[wrong()[0][0]] === 'post' ? post.p : V(j.w.x, 1.4, j.w.z)),
    points: () => j ? [post, ...Object.values(j.w.pts)] : [post], reset() { if (j) end(false); for (const w of welds) { show(w, false); w.vis.bad.visible = true; w.vis.good.visible = false; } j = null; wait = 60; n = 0; },
  };
}
