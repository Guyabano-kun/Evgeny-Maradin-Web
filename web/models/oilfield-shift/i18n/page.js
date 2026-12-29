// Английские тексты самой страницы. Остальное лежит в en/*.js, их собирает i18n/build.js
const $ = (s, t, a) => { const e = document.querySelector(s); if (!e) return; if (a) e.setAttribute(a, t); else e.textContent = t; };
const tail = (s, t) => { const n = document.querySelector(s); n.lastChild.textContent = t; }; // подпись после значка
export default function () {
  $('#view', '3D view of the oilfield', 'aria-label'); $('#map', 'Map', 'aria-label'); $('#minix', 'Stop the repair', 'aria-label'); $('#bpause', 'Pause', 'aria-label'); $('#bfs', 'Full screen', 'aria-label');
  document.querySelectorAll('.vit>span').forEach((e, i) => { e.textContent = ['Health', 'Stamina', 'Heat'][i]; }); $('#gas span', '% LEL, gas');
  for (const [k, t] of [['tE', 'Action'], ['tJ', 'Jump'], ['tR', 'Run'], ['tV', 'View'], ['tF', 'Torch']]) $('#' + k, t);
  $('#menu h1', 'Oilfield Shift');
  $('#lead', 'You are the fitter on duty. Find the cause of the failure, accept the work order, isolate and make the equipment safe, replace the part and put it back into service. Between failures take a job with the welding crew: check the hot work permit against the site and weld the joint.');
  $('#diff', 'Difficulty', 'aria-label'); $('#tod', 'Time of day', 'aria-label'); $('#load', ''); $('#load', 'Loading the site: '); document.getElementById('load').append(Object.assign(document.createElement('b'), { id: 'pct', textContent: '0' }), ' %');
  tail('#mfs', 'Full screen'); $('#menu summary', 'Controls');
  $('#fst', 'Full screen on iPhone'); $('#fsi p', 'Safari on iPhone allows full screen for video only. To play without browser bars:');
  ['Open the game in Safari if it is running inside another app.', 'Tap Share (the square with an arrow) and choose “Add to Home Screen”. Leave “Open as Web App” on.', 'Start the game from the new icon and turn the phone sideways.'].forEach((t, i) => { document.querySelectorAll('#fsi li')[i].textContent = t; });
  $('#introx', 'Skip'); $('#mdemo b', '4-minute demo'); $('#mdemo small', 'One fault, from work order to debrief, step by step'); $('#mgo b', 'Full shift'); $('#mgo small', 'Difficulty and weather below'); $('#sct0', 'Diagram'); $('#sct1', 'Trips'); $('#schx', 'Close', 'aria-label'); $('#levels', 'Shift', 'aria-label'); $('#mint', 'Intro'); $('#schv', 'Flow diagram', 'aria-label'); $('#fso', 'Open the game in its own Chrome, Edge or Firefox tab and press the button again.'); $('#fsx', 'Got it');
}
