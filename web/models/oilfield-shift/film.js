// Вступления — заранее снятые фильмы (tools/film). Включаются прямо по нажатию кнопки, а игра в это время загружается за ними.
// Показ открывает авария на С-1, полную смену — приезд вахты с инструктажем. Если видео не пошло, игра начинается без него
import { BOSS, DISP, LINES, ME, PROTO, REPLY } from './radio.js';
const MAN = 'Мастер', el = document.getElementById('film'), vid = el.querySelector('video'), cap = document.getElementById('filmt'), skip = document.getElementById('filmx');
/* субтитры: [начало, конец, кто, текст]; времена те же, что у звука в tools/film/cut.py */
const line = k => ({ m0: [MAN, BOSS.m0], m0n: [MAN, BOSS.m0n], m1: [MAN, BOSS.m1], m2: [MAN, BOSS.m2], m3: [MAN, BOSS.m3], m4: [MAN, BOSS.m4], slv: [ME, REPLY[0].slv], call: [DISP, PROTO.call], a0: [ME, PROTO.a0], flange: [DISP, LINES.flange.replace('#', '1')], ack: [ME, REPLY[0].ack1] })[k];
export const look = L => L.ny ? 'ny' : L.id;
export const film = {
  on: false, times: null,
  /* зовётся из обработчика нажатия: иначе телефон не включит звук */
  play(name, L, muted) {
    if (this.on) return this.done; const f = name + '-' + look(L), tag = name === 'arrival' && LANG === 'ru' ? 'ru2' : LANG /* новый звук — новое имя: старый файл держит кэш */, shape = () => innerHeight > innerWidth ? 't' : 'w', url = () => `assets/film/${f}-${sh = shape()}-${tag}.mp4`; let sh; this.on = true; el.hidden = false; cap.textContent = ''; cap.hidden = true; vid.muted = !!muted; vid.src = url(); let T = [];
    fetch(`assets/film/${f}-${tag}.json`).then(r => r.json()).then(j => { T = j; }).catch(() => { });
    return this.done = new Promise(res => {
      let started = false, over = false; const end = why => { if (over) return; over = true; clearTimeout(wait); vid.pause(); removeEventListener('keydown', key); clearTimeout(rot); removeEventListener('resize', turn); vid.onloadedmetadata = null; skip.onclick = vid.onended = vid.onerror = vid.ontimeupdate = vid.onplaying = null; this.on = false; res(why); }, key = e => { if (/^(Escape|Space|Enter|KeyE)$/.test(e.code) && !e.repeat) { e.preventDefault(); end('skip'); } };
      const go = () => vid.play()?.catch(e => { if (over) return; if (!vid.muted && e.name === 'NotAllowedError') { vid.muted = true; vid.play().catch(() => end('error')); } else if (e.name !== 'AbortError') end('error'); });
      /* телефон повернули: тот же фильм, снятый под другую форму экрана, с той же секунды */
      let rot; const turn = () => { clearTimeout(rot); rot = setTimeout(() => { if (over || shape() === sh || vid.duration - vid.currentTime < 1.5) return; const t = vid.currentTime; vid.onloadedmetadata = () => { vid.onloadedmetadata = null; vid.currentTime = t; }; vid.src = url(); go(); }, 350); };
      let wait = setTimeout(() => end('slow'), 7000); vid.onplaying = () => { started = true; clearTimeout(wait); }; vid.onwaiting = () => { if (started && !over) { clearTimeout(wait); wait = setTimeout(() => end('slow'), 6000); } };
      vid.ontimeupdate = () => { const t = vid.currentTime, c = T.find(([a, b]) => t >= a && t < b), l = c && line(c[2]), s = l ? l[0] + ': ' + l[1] : ''; if (cap.textContent !== s) { cap.textContent = s; cap.hidden = !s; } };
      vid.onended = () => end('end'); vid.onerror = () => end('error'); skip.onclick = () => end('skip'); addEventListener('keydown', key); addEventListener('resize', turn); go();
    });
  },
  hide() { el.hidden = true; vid.removeAttribute('src'); vid.load(); },
};
