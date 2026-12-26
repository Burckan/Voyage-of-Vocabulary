// Class mode: two to four teams race their boats on the smartboard. Every round is one question for all teams, so nobody
// waits for a turn. Three rounds are taps; every fourth is written on paper and marked by the teacher.
import { ISLANDS, ITEMS } from './words.js';
import { Race, Later, LEGS, fill } from './rules.js';
import { TEAM_COLORS } from './world.js';
import { makeWorld, soundSwitches } from './sail.js';
import { hasVoice } from './voice.js';
import { el, esc, openSheet, cover, plural, SPEAKER } from './dom.js';

const LEG = 17, START = 6, NAMES = ['Red', 'Blue', 'Yellow', 'Green'];
const filledPhrase = (sentence, phrase) => {
  const [before] = sentence.split('___');
  return /^$|[.?!]\s*$/.test(before) ? phrase[0].toUpperCase() + phrase.slice(1) : phrase;
};

export function openRaceSetup(host) {
  const s = host.settings, n0 = Math.max(2, Math.min(4, s.teams.length)), names = NAMES.map((d, i) => (s.teams[i] && !/^Team \d$/.test(s.teams[i]) ? s.teams[i] : d));
  const box = el(`<form class="setup"><h2>Race in class</h2><p class="means">Open the game on the smartboard. Every team answers every question, and a right answer moves its boat.</p>
    <fieldset><legend>Teams</legend><div class="pick">${[2, 3, 4].map(n => `<label><input type="radio" name="teams" id="teams-${n}" value="${n}" ${n === n0 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><div class="names">${names.map((n, i) => `<label style="--team:${TEAM_COLORS[i]}"><span class="sr">Name of team ${i + 1}</span><input type="text" id="team-name-${i + 1}" maxlength="14" value="${esc(n)}" autocomplete="off" spellcheck="false"></label>`).join('')}</div></fieldset>
    <fieldset><legend>Words from</legend><select id="race-island"><option value="">All eight islands</option>${ISLANDS.map(i => `<option value="${i.id}" ${s.raceIsland === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></fieldset>
    <fieldset><legend>Length</legend><div class="pick">${[[6, 'Short, about 6 minutes'], [10, 'Full, about 12 minutes']].map(([n, t]) => `<label><input type="radio" name="legs" id="legs-${n}" value="${n}" ${n === (s.raceLegs || LEGS) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
    <button type="submit" class="main" data-first>Start the race</button></form>`);
  const count = () => Number(box.querySelector('[name=teams]:checked').value), show = () => box.querySelectorAll('.names label').forEach((l, i) => { l.hidden = i >= count(); });
  box.addEventListener('change', show); show();
  const sheet = openSheet(box, { label: 'Race in class' });
  box.addEventListener('submit', e => { e.preventDefault(); const teams = [...box.querySelectorAll('.names input')].slice(0, count()).map((i, k) => i.value.trim() || NAMES[k]), id = box.querySelector('select').value, legs = Number(box.querySelector('[name=legs]:checked').value); Object.assign(s, { teams, raceIsland: id, raceLegs: legs }); host.setSound('music', s.music); sheet.close(); openRace(host, teams, id, legs); });
}

export function openRace(host, teams, islandId, legs) {
  const { sound, voice } = host, items = islandId ? ISLANDS.find(i => i.id === islandId).items : ITEMS, goal = ISLANDS.find(i => i.id === islandId) || ISLANDS[Math.floor(Math.random() * 8)], race = new Race(items, teams, Math.random, legs);
  const root = el(`<div class="voyage race" lang="en"><canvas aria-hidden="true"></canvas><section class="card" aria-live="polite"></section>
    <button type="button" class="round" data-pause aria-label="Pause"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
    <div class="teams" style="--n:${teams.length}">${teams.map((t, i) => `<section class="team" style="--team:${TEAM_COLORS[i]}" aria-label="${esc(t)}"><header><b>${esc(t)}</b><span class="race-streak" hidden></span><span class="legs"></span></header><div class="taps"></div><p class="state"></p></section>`).join('')}</div></div>`);
  const $ = q => root.querySelector(q), card = $('.card'), panels = [...root.querySelectorAll('.team')], stage = document.getElementById('stage'); stage.hidden = false; stage.append(root); document.body.classList.add('at-sea'); cover();
  const world = makeWorld($('canvas'), { island: goal.id, lit: new Array(20).fill(true), teams: teams.map((t, i) => ({ color: TEAM_COLORS[i], label: [...t][0].toUpperCase() })), reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
  world.setHarbour(START + legs * LEG + 46 - 5); // the winner stops just behind the finish line
  world.mood(0.6, true); world.boats.forEach((b, i) => { b.x = (i - (teams.length - 1) / 2) * 6.4; b.s = START; b.to = START; b.wantBelly = 0.4; });
  sound.start(); sound.energy(0.2);
  let gate = null, picks = [], phase = 'ask', paused = null, raf = 0, last = 0, done = false, timer = null; const later = new Later();

  const measure = () => { const c = card.getBoundingClientRect(), t = $('.teams').getBoundingClientRect(); world.setInset(Math.min(innerHeight * 0.6, c.bottom), Math.max(0, innerHeight - t.top)); };
  const resize = () => { world.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)); measure(); if (paused) step(0); };
  const standing = () => panels.forEach((p, i) => {
    const t = race.teams[i], s = t.streak, st = p.querySelector('.race-streak');
    p.querySelector('.legs').textContent = `${Math.min(t.at, legs)} / ${legs}`;
    if (s > 0) {
      const tailwind = s % 3 === 0, lit = tailwind ? 3 : s % 3;
      st.hidden = false;
      st.className = 'race-streak' + (tailwind ? ' is-hot is-tailwind' : '');
      st.setAttribute('aria-label', tailwind ? `${s} in a row, tailwind bonus` : `${s} in a row`);
      st.innerHTML = `<span class="race-pips" aria-hidden="true">${'●'.repeat(lit)}${'○'.repeat(3 - lit)}</span> ${tailwind ? `${s}× TAILWIND!` : `${s}×`}`;
    } else {
      st.hidden = true;
      st.className = 'race-streak';
      st.removeAttribute('aria-label');
      st.textContent = '';
    }
  });
  const state = (i, text, cls = '') => { panels[i].className = 'team ' + cls; panels[i].querySelector('.state').textContent = text; };
  const ask = html => { card.className = 'card'; card.innerHTML = html; card.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => voice.say(b.dataset.say, true))); measure(); };

  function round() {
    gate = race.next(); picks = teams.map((_, i) => (race.plays(i) ? null : false)); phase = 'ask'; const { item } = gate, write = gate.kind === 'write'; standing(); sound.energy(0.25);
    const head = `${race.level ? 'Deciding round' : `Round ${race.round}`}: ${write ? 'write the phrase on paper' : gate.kind === 'form' ? 'which form is correct?' : 'choose the phrase'}`;
    ask(`<p class="ask">${head}</p><p class="sentence">${write ? esc(item.def[0].toUpperCase() + item.def.slice(1)) : gate.kind === 'form' ? esc(item.def[0].toUpperCase() + item.def.slice(1)) : esc(gate.text).replace('___', '<span class="gap"></span>')}</p>${write ? `<p class="means">${esc(item.h).replace('___', '<span class="gap"></span>')}</p>` : `<ol class="options">${gate.options.map(o => `<li>${esc(o)}</li>`).join('')}</ol>`}<div class="row"><button type="button" class="${write ? 'main' : 'plain'}" data-show>Show the answer</button></div>`);
    card.querySelector('[data-show]').addEventListener('click', reveal);
    panels.forEach((p, i) => { const taps = p.querySelector('.taps'); taps.innerHTML = write || !race.plays(i) ? '' : [0, 1, 2].map(k => `<button type="button" aria-label="${esc(teams[i])}: option ${k + 1}">${k + 1}</button>`).join(''); [...taps.children].forEach((b, k) => b.addEventListener('click', () => pick(i, k))); state(i, !race.plays(i) ? 'Watching' : write ? 'Writing' : 'Tap 1, 2 or 3'); });
    voice.prepare(write || gate.kind === 'form' ? item.p : fill(item.s, item.p)); measure();
  }
  // The choice stays hidden until the end, so no team can copy another.
  function pick(i, k) { if (phase !== 'ask' || paused || !race.plays(i)) return; picks[i] = k; sound.tap(); state(i, 'Ready', 'is-ready'); if (picks.every(p => p !== null)) { later.drop(timer); timer = later.in(0.9, reveal); } }
  function reveal() {
    if (phase !== 'ask') return; later.drop(timer); const { item } = gate, whole = gate.kind === 'sentence' ? fill(item.s, item.p) : gate.kind === 'write' ? fill(item.h, item.p) : item.p, listen = hasVoice(whole) ? `<button type="button" class="quiet" data-say="${esc(whole)}">${SPEAKER}Listen</button>` : ''; voice.say(whole);
    if (gate.kind === 'write') {
      phase = 'mark'; ask(`<p class="ask">Teacher: tap Right or Not yet for each team</p><p class="answer">${esc(item.p)}</p><p class="means">${esc(item.h).replace('___', `<span class="gap is-tried is-ticked">${esc(filledPhrase(item.h, item.p))}</span>`)}</p><div class="row">${listen}</div>`);
      panels.forEach((p, i) => { if (!race.plays(i)) return; const taps = p.querySelector('.taps'); taps.innerHTML = '<button type="button" class="is-word">Right</button><button type="button" class="is-word">Not yet</button>'; [...taps.children].forEach((b, k) => b.addEventListener('click', () => { if (phase !== 'mark') return; picks[i] = k === 0; [...taps.children].forEach(x => x.classList.toggle('is-chosen', x === b)); state(i, k ? 'Not yet' : 'Right', k ? 'is-wrong' : 'is-right'); if (picks.every(q => q !== null)) { phase = 'sail'; later.in(0.7, () => sailOn(picks)); } })); state(i, ''); });
      return measure();
    }
    phase = 'sail'; const got = picks.map((p, i) => (p === null || !race.plays(i) ? null : p === gate.right));
    card.querySelectorAll('.options li').forEach((l, k) => l.classList.add(k === gate.right ? 'is-right' : 'is-out')); const gap = card.querySelector('.gap'); if (gap) { gap.textContent = filledPhrase(gate.item.s, item.p); gap.classList.add('is-tried', 'is-ticked'); }
    panels.forEach((p, i) => { if (!race.plays(i)) return; [...p.querySelectorAll('.taps button')].forEach((b, k) => { b.disabled = true; b.classList.toggle('is-chosen', picks[i] === k); }); state(i, got[i] === null ? 'No answer' : got[i] ? 'Right' : 'Not this time', got[i] ? 'is-right' : 'is-wrong'); });
    card.querySelector('.row').innerHTML = listen; card.querySelectorAll('.row [data-say]').forEach(b => b.addEventListener('click', () => voice.say(whole, true))); sailOn(got);
  }
  function sailOn(got) {
    const moves = race.settle(got), bonusTeams = [];
    moves.forEach((m, i) => {
      world.boats[i].to = START + Math.min(m.to, legs) * LEG + Math.min(5, Math.max(0, m.to - legs) * 1.4);
      if (m.bonus) {
        bonusTeams.push(race.teams[i].name);
        panels[i].querySelector('.state').textContent = '3× TAILWIND! +2 legs';
        const b = world.boats[i];
        world.sparkle(b.x, 3.2, -b.s - 2.5, '#ffd86b', 42, 7.2, 0.9, 4.5);
        world.sparkle(b.x, 4.5, -b.s - 3.5, '#fff6cc', 20, 5.2, 1.05, 3);
      }
    });
    if (got.some(Boolean)) { sound.right(bonusTeams.length ? 4 : 2); sound.sail(); sound.energy(bonusTeams.length ? 1 : 0.85); } else { sound.miss(); sound.energy(0.1); }
    standing(); world.mood(0.6 + 2.6 * Math.min(1, Math.max(...race.teams.map(t => t.at)) / legs));
    const row = card.querySelector('.row');
    if (bonusTeams.length) {
      card.querySelector('.race-gust')?.remove();
      const gust = el(`<p class="race-gust" role="status">3× TAILWIND! +2 LEGS · ${esc(bonusTeams.join(', '))}</p>`);
      card.insertBefore(gust, row);
      later.in(2.4, () => { if (gust.isConnected) gust.remove(); });
    }
    const next = el(`<button type="button" class="main">${race.winner ? 'See the result' : 'Next round'}</button>`); next.addEventListener('click', () => (race.winner ? result() : round())); row.append(next); next.focus({ preventScroll: true }); measure();
  }
  function result() {
    phase = 'done'; const won = race.winners, hard = race.hardest.slice(0, 5); world.mood(4); sound.horn(); sound.energy(1); $('.teams').hidden = true;
    hard.forEach(h => voice.prepare(h.p));
    let n = 0; const party = () => { if (n++ > 10) return; later.in(0.42, party); const i = race.teams.indexOf(won[n % won.length]), b = world.boats[i]; world.sparkle(b.x + (Math.random() - 0.5) * 8, 8 + Math.random() * 5, -b.s - 4, TEAM_COLORS[i], 40, 7, 0.9, 5); }; party();
    const review = hard.length ? `<div class="race-review"><p class="again">Worth another look:</p><ul class="caught race-missed">${hard.map(h => `<li><span><b>${esc(h.p)}</b></span>${hasVoice(h.p) ? `<button type="button" class="quiet" data-say="${esc(h.p)}" aria-label="Listen to ${esc(h.p)}">${SPEAKER}</button>` : ''}</li>`).join('')}</ul></div>` : '';
    ask(`<h2>${won.length > 1 ? `${esc(won.map(t => t.name).join(' and '))} share the win` : `${esc(won[0].name)} wins the race`}</h2><ul class="caught">${[...race.teams].sort((a, b) => b.at - a.at).map(t => `<li><span>${esc(t.name)}</span><span>${plural(t.right, 'right answer')}</span></li>`).join('')}</ul>${review}<div class="row"><button type="button" class="main" data-again>Race again</button><button type="button" class="plain" data-home>Back to the chart</button></div>`);
    card.classList.add('is-result'); card.querySelector('[data-again]').addEventListener('click', () => { close(); openRace(host, teams, islandId, legs); }); card.querySelector('[data-home]').addEventListener('click', () => { close(); host.closed('home', {}); }); measure();
  }
  function step(dt) {
    later.run(dt); if (done) return;
    for (const b of world.boats) { const d = b.to - b.s, want = Math.max(0, Math.min(15, d * 1.5)); b.speed += (want - b.speed) * Math.min(1, dt * 3); b.s = Math.min(b.to, b.s + b.speed * dt); b.wantBelly = d > 0.6 ? 1.15 : 0.35; }
    world.update(dt, phase === 'done' ? { mode: 'finish', focus: race.teams.indexOf(race.winner) } : { mode: 'race' });
  }
  function loop(t) { raf = requestAnimationFrame(loop); const ms = t - last; last = t; if (!paused && ms > 0) step(Math.min(0.05, ms / 1000)); }
  function pause() {
    if (paused || done) return; sound.stop(); voice.hush(); const box = el('<div><h2>Paused</h2></div>'); let leave = false; box.append(soundSwitches(host), el('<div class="row"><button type="button" class="main" data-first data-on>Sail on</button><button type="button" class="plain" data-leave>End the race</button></div>'));
    paused = openSheet(box, { label: 'Paused', onClose: () => { paused = null; if (leave) { close(); host.closed('home', {}); } else sound.start(); } }); box.querySelector('[data-on]').addEventListener('click', () => paused.close()); box.querySelector('[data-leave]').addEventListener('click', () => { leave = true; paused.close(); });
  }
  const hidden = () => { if (phase !== 'done') { if (document.hidden) pause(); } else if (document.hidden) sound.stop(); else sound.start(); };
  const keys = e => { if (e.repeat && !document.querySelector('.veil')) return e.preventDefault(); if (e.key === 'Escape' && !paused && !document.querySelector('.veil')) { e.preventDefault(); pause(); } };
  function close() { if (done) return; done = true; document.removeEventListener('visibilitychange', hidden); cancelAnimationFrame(raf); voice.hush(); sound.stop(); removeEventListener('resize', resize); removeEventListener('keydown', keys); world.dispose(); root.remove(); stage.hidden = true; document.body.classList.remove('at-sea'); cover(); delete window.__race; }
  addEventListener('resize', resize); addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden); $('[data-pause]').addEventListener('click', pause);
  round(); resize(); last = performance.now(); raf = requestAnimationFrame(loop);
  window.__race = { race, world, pick, reveal, step, close, get gate() { return gate; }, get phase() { return phase; } }; // for tests
}
