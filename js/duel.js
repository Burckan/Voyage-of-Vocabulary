// Voyage of Vocabulary — 2-Player IELTS Duel Arena (same keyboard or classroom smartboard).
// Player 1: A / S / D (or left touch pad) · Player 2: J / K / L (or right touch pad).
import { ISLANDS, ITEMS } from './words.js';
import { fill } from './rules.js';
import { DuelMatch, RIVALS, MAX_HP, WINS_NEEDED } from './duel-rules.js';
import { hasVoice } from './voice.js';
import { el, esc, openSheet, cover, SPEAKER } from './dom.js';

const P1_KEYS = { a: 0, s: 1, d: 2 };
const P1_SOLO_KEYS = { a: 0, s: 1, d: 2, 1: 0, 2: 1, 3: 2 };
const P2_KEYS = { j: 0, k: 1, l: 2 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const KO_STOP = 0.14, KO_DURATION = 0.68;
let duelBgImg = null, duelBgReady = false;
function ensureDuelBg() {
  if (duelBgImg) return;
  duelBgImg = new Image();
  duelBgImg.decoding = 'async';
  duelBgImg.onload = () => { duelBgReady = true; };
  duelBgImg.src = 'art/reunion-beacon.jpg';
}

export function openDuelSetup(host) {
  const names = host.settings.duelNames || ['Captain 1', 'Captain 2'];
  const lastMode = host.settings.duelMode || 'solo';
  const lastRival = host.settings.duelRival || 'captain';
  const box = el(`<form class="setup">
    <h2>IELTS Duel Arena</h2>
    <p class="means">Head-to-head vocabulary broadsides. Battle a Rival Captain solo or challenge a friend on one keyboard or smartboard — 3 hits in a row unleashes a Band 9 Special!</p>
    <fieldset><legend>Mode</legend>
      <div class="duel-mode-row">
        <button type="button" class="plain" data-mode="solo" aria-pressed="${lastMode === 'solo'}">Solo vs Rival AI</button>
        <button type="button" class="plain" data-mode="2p" aria-pressed="${lastMode === '2p'}">2 Players (Same Keyboard)</button>
      </div>
    </fieldset>
    <fieldset data-solo-only ${lastMode === '2p' ? 'hidden' : ''}><legend>Choose your rival</legend>
      <select id="duel-rival">
        ${Object.values(RIVALS).map(r => `<option value="${r.id}" ${r.id === lastRival ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
      </select>
    </fieldset>
    <fieldset><legend>Island</legend>
      <select id="duel-island">
        <option value="all">All eight islands (160 phrases)</option>
        ${ISLANDS.map(i => `<option value="${esc(i.id)}">${esc(i.name)} (20 phrases)</option>`).join('')}
      </select>
    </fieldset>
    <fieldset><legend>Captains</legend>
      <div class="names">
        <input id="duel-p1" value="${esc(names[0])}" maxlength="18" style="--team:#1c4d7a" aria-label="Player 1 name">
        <input id="duel-p2" value="${esc(names[1])}" maxlength="18" style="--team:#bc2130" aria-label="Player 2 name" ${lastMode === 'solo' ? 'hidden' : ''}>
      </div>
    </fieldset>
    <p class="count" style="margin-top:.75rem" data-key-hint>${lastMode === 'solo' ? 'Keys: A / S / D or 1 / 2 / 3 (or tap cards). Beat the rival’s aiming bar!' : 'Keyboard: Player 1 uses A / S / D · Player 2 uses J / K / L.'}</p>
    <div class="row"><button type="submit" class="main" data-first>Start Duel</button></div>
  </form>`);
  let mode = lastMode;
  const setMode = m => {
    mode = m;
    box.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    box.querySelector('[data-solo-only]').hidden = m !== 'solo';
    box.querySelector('#duel-p2').hidden = m === 'solo';
    box.querySelector('[data-key-hint]').textContent = m === 'solo'
      ? 'Keys: A / S / D or 1 / 2 / 3 (or tap cards). Beat the rival’s aiming bar!'
      : 'Keyboard: Player 1 uses A / S / D · Player 2 uses J / K / L.';
  };
  box.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const sheet = openSheet(box, { label: 'IELTS Duel setup' });
  box.addEventListener('submit', e => {
    e.preventDefault();
    const id = box.querySelector('#duel-island').value;
    const items = id === 'all' ? ITEMS : (ISLANDS.find(i => i.id === id) || ISLANDS[0]).items;
    const p1 = box.querySelector('#duel-p1').value.trim() || 'Captain 1';
    const p2 = box.querySelector('#duel-p2').value.trim() || 'Captain 2';
    const rival = mode === 'solo' ? box.querySelector('#duel-rival').value : null;
    host.settings.duelNames = [p1, p2];
    host.settings.duelMode = mode;
    if (rival) host.settings.duelRival = rival;
    if (host.keepSettings) host.keepSettings();
    sheet.close();
    openDuelArena(host, items, [p1, p2], { rival });
  });
}

export function openDuelArena(host, items, names, { rival = null } = {}) {
  ensureDuelBg();
  const { sound, voice } = host;
  const match = new DuelMatch(items, { names, rival });
  const isSolo = !!match.rival;
  const root = el(`<div class="duel-arena${isSolo ? ' is-solo' : ''}" lang="en">
    <div class="duel-top">
      <div class="duel-fighter is-p1">
        <div class="duel-fname"><b>${esc(match.fighters[0].name)}</b><span class="duel-pips" data-pips="0"></span></div>
        <div class="duel-hp"><i data-hp="0"></i></div>
        <div class="duel-meta"><span data-combo="0"></span><span class="duel-keys-tag">${isSolo ? 'A·S·D / 1·2·3' : 'A · S · D'}</span></div>
      </div>
      <div class="duel-clock-box">
        <span data-round>ROUND 1</span>
        <strong data-clock>60</strong>
        <button type="button" class="duel-exit" data-leave aria-label="Leave duel">Exit</button>
      </div>
      <div class="duel-fighter is-p2">
        <div class="duel-fname"><span class="duel-pips" data-pips="1"></span><b>${esc(match.fighters[1].name)}</b></div>
        <div class="duel-hp"><i data-hp="1"></i></div>
        <div class="duel-meta"><span class="duel-keys-tag">${isSolo ? 'RIVAL AI' : 'J · K · L'}</span><span data-combo="1"></span></div>
      </div>
    </div>

    <div class="duel-stage-wrap">
      <canvas width="900" height="320" aria-label="IELTS Duel ship deck arena"></canvas>
      <div class="duel-banner" data-banner>ROUND 1 — FIGHT!</div>
    </div>

    <section class="duel-qcard" aria-live="polite">
      <p class="duel-ask" data-ask></p>
      <p class="duel-sent" data-sent></p>
      <div class="duel-opts" data-opts></div>
    </section>

    <div class="duel-pads">
      <div class="duel-pad is-p1" role="group" aria-label="${esc(match.fighters[0].name)} choices">
        ${['A', 'S', 'D'].map((k, i) => `<button type="button" data-p="0" data-c="${i}"><kbd>${k}</kbd><span></span></button>`).join('')}
      </div>
      ${isSolo ? `<div class="duel-ai-box" aria-live="polite">
        <img class="duel-ai-face" src="art/npc-${match.rival.portrait}.jpg" alt="" width="48" height="48">
        <div class="duel-ai-info">
          <div class="duel-ai-head"><b>${esc(match.rival.name)}</b><span data-ai-state>Aiming broadside…</span></div>
          <div class="duel-ai-meter"><i data-ai-bar></i></div>
        </div>
      </div>` : `<div class="duel-pad is-p2" role="group" aria-label="${esc(match.fighters[1].name)} choices">
        ${['J', 'K', 'L'].map((k, i) => `<button type="button" data-p="1" data-c="${i}"><kbd>${k}</kbd><span></span></button>`).join('')}
      </div>`}
    </div>
  </div>`);

  const $ = q => root.querySelector(q);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  stage.hidden = false;
  stage.append(root);
  document.body.classList.add('at-sea');
  cover();

  if (sound && sound.start) { sound.start(); sound.energy(0.68); }

  let done = false, raf = 0, last = 0, time = 0, pauseNext = 0, shake = 0, hitStop = 0, bannerTimer = 1.4, victoryTimer = 0;
  let finisher = null;
  function clearFinisher() {
    finisher = null;
    root.classList.remove('is-ko-zoom');
  }
  let stormFlash = 0, stormNext = 0.45;
  let seenPrompt = null, lastPrompt = null, wrongPicks = [new Set(), new Set()];
  const anim = [
    { x: 230, baseX: 230, lunge: 0, hurt: 0, knock: 0, special: 0, flash: 0, flashSpecial: false, ko: false },
    { x: 670, baseX: 670, lunge: 0, hurt: 0, knock: 0, special: 0, flash: 0, flashSpecial: false, ko: false },
  ];
  const sparks = [], floats = [], shots = [], rings = [], smokes = [], confetti = [], stormBolts = [];

  const addSparks = (x, y, color, count = 22) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 210;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: 0.65, max: 0.65, color });
    }
  };
  const addCritStreaks = (x, y, count = 20) => {
    const palette = ['#7ef6ff', '#ffd86b', '#fff7d6'];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const sp = 210 + Math.random() * 240;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 35,
        life: 0.42 + Math.random() * 0.16,
        max: 0.58,
        color: palette[i % palette.length],
        streak: true,
        w: 2.6 + Math.random() * 1.6,
      });
    }
  };
  const addFloat = (x, y, text, color) => floats.push({ x, y, text, color, life: 1.05, max: 1.05 });
  const addRing = (x, y, color, maxR = 72, width = 4, life = 0.34) => rings.push({ x, y, color, r: 10, maxR, width, life, max: life });
  const spawnLightningBolt = () => {
    const sx = 120 + Math.random() * 660;
    const pts = [{ x: sx, y: 26 + Math.random() * 20 }];
    let cx = sx, cy = pts[0].y;
    const endY = 175 + Math.random() * 55;
    const branches = [];
    while (cy < endY) {
      cx += (Math.random() - 0.5) * 38;
      cy += 18 + Math.random() * 22;
      pts.push({ x: cx, y: Math.min(cy, endY) });
      if (branches.length < 2 && cy > 70 && cy < 165 && Math.random() < 0.35) {
        const bDir = Math.random() < 0.5 ? -1 : 1;
        const bx1 = cx + bDir * (14 + Math.random() * 18), by1 = cy + 16 + Math.random() * 14;
        const bx2 = bx1 + bDir * (12 + Math.random() * 16), by2 = by1 + 14 + Math.random() * 16;
        branches.push([{ x: cx, y: cy }, { x: bx1, y: by1 }, { x: bx2, y: by2 }]);
      }
    }
    const life = 0.24 + Math.random() * 0.12;
    stormBolts.push({ pts, branches, life, max: life, seed: Math.random() * 20 });
    stormFlash = Math.min(0.5, stormFlash + 0.26 + Math.random() * 0.16);
  };
  const launchVictoryConfetti = winnerIdx => {
    if (reduced()) return;
    const team = winnerIdx === 1
      ? ['#ff6b7a', '#ff99a4', '#e03547']
      : ['#6ec6ff', '#a8deff', '#2d8ee0'];
    const colors = ['#ffd86b', '#fff3be', '#f5b530', ...team];
    const origins = [
      { x: anim[winnerIdx === 1 ? 1 : 0].baseX, y: 170, spread: 190 },
      { x: 450, y: 135, spread: 340 },
    ];
    for (const o of origins) {
      for (let i = 0; i < 34; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const sp = 140 + Math.random() * 250;
        const life = 1.9 + Math.random() * 1.1;
        confetti.push({
          x: o.x + (Math.random() - 0.5) * 44,
          y: o.y + (Math.random() - 0.5) * 18,
          vx: Math.cos(angle) * sp + (Math.random() - 0.5) * o.spread * 0.35,
          vy: Math.sin(angle) * sp - 40,
          w: 6 + Math.random() * 5,
          h: 3.5 + Math.random() * 3.5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          flutter: Math.random() * Math.PI * 2,
          color: colors[i % colors.length],
          life,
          max: life,
        });
      }
    }
  };
  const launchShot = (fromIdx, toIdx, { special, counter, crit }) => {
    const dir = fromIdx === 0 ? 1 : -1;
    const sx = anim[fromIdx].baseX + dir * 48, ex = anim[toIdx].baseX;
    anim[fromIdx].flash = 1;
    anim[fromIdx].flashSpecial = !!special;
    for (let s = 0; s < (special ? 6 : 4); s++) {
      smokes.push({
        x: sx + dir * (4 + Math.random() * 10),
        y: 214 + (Math.random() - 0.5) * 8,
        vx: dir * (28 + Math.random() * 44),
        vy: -18 - Math.random() * 24,
        r: 6 + Math.random() * 5,
        life: 0.42 + Math.random() * 0.25,
        max: 0.67,
      });
    }
    const count = special ? 3 : 1;
    for (let k = 0; k < count; k++) {
      shots.push({
        sx, sy: 214 - k * 9, ex, ey: 184, t: -k * 0.045, dur: 0.17,
        arc: special ? 68 + k * 18 : 54,
        color: special ? '#ffd86b' : crit ? '#7ef6ff' : counter ? '#6ee7b7' : fromIdx === 0 ? '#6ec6ff' : '#ff6b7a',
        r: special ? 10 : 7.5,
      });
    }
  };

  function showBanner(text, sec = 1.4) {
    const b = $('[data-banner]');
    b.textContent = text;
    b.hidden = false;
    bannerTimer = sec;
  }

  function syncHud() {
    root.classList.toggle('is-sudden', !!match.suddenDeath);
    $('[data-round]').textContent = match.suddenDeath ? 'SUDDEN DEATH' : `ROUND ${match.round}`;
    $('[data-clock]').textContent = String(Math.ceil(match.clock));
    for (const i of [0, 1]) {
      const f = match.fighters[i];
      $(`[data-hp="${i}"]`).style.width = `${f.hp}%`;
      $(`[data-pips="${i}"]`).innerHTML = Array.from({ length: WINS_NEEDED }, (_, k) => `<b class="${k < f.wins ? 'is-won' : ''}"></b>`).join('');
      const comboEl = $(`[data-combo="${i}"]`);
      const charge = Array.from({ length: 3 }, (_, k) => `<i class="duel-cpip${k < f.combo ? ' is-on' : ''}"></i>`).join('');
      const label = f.combo >= 2 ? 'SPECIAL NEXT!' : f.combo === 1 ? '1 HIT' : '';
      comboEl.innerHTML = `<span class="duel-charge" aria-label="Special charge ${f.combo} of 3">${charge}</span>${label ? ` <b>${label}</b>` : ''}`;
      comboEl.className = f.combo >= 2 ? 'is-hot' : '';
    }
  }

  function syncPrompt() {
    const p = match.prompt;
    const btns = root.querySelectorAll('.duel-pad button');
    if (!p) { btns.forEach(b => { b.disabled = true; }); return; }
    if (p !== seenPrompt) {
      seenPrompt = p;
      // 29.12.2026 – A miss stays counterable until the next prompt, even after lock expires.
      for (const a of anim) a.guardBreak = null;
      wrongPicks = [new Set(), new Set()];
      lastPrompt = { options: [...p.options], right: typeof p.right === 'number' ? p.right : -1 };
    }
    $('[data-ask]').textContent = p.kind === 'form' ? 'Spot the correct IELTS form' : 'Complete the sentence';
    $('[data-sent]').innerHTML = p.kind === 'form'
      ? `Meaning: <b>${esc(p.text)}</b>`
      : esc(p.text).replace('___', '<span class="duel-gap">___</span>');
    $('[data-opts]').innerHTML = p.options.map((o, i) => `<span><b>${i + 1}</b> ${esc(o)}</span>`).join('');
    btns.forEach(b => {
      const pi = Number(b.dataset.p), ci = Number(b.dataset.c);
      b.disabled = match.fighters[pi].lock > 0 || match.promptTried[pi];
      b.className = wrongPicks[pi].has(ci) ? 'is-no' : '';
      b.querySelector('span').textContent = p.options[ci];
    });
  }

  function resolveWinIndex(answerText, pickedChoice = -1) {
    if (pickedChoice >= 0) return pickedChoice;
    if (lastPrompt && lastPrompt.right >= 0) return lastPrompt.right;
    if (lastPrompt && answerText) {
      const exact = lastPrompt.options.indexOf(answerText);
      if (exact >= 0) return exact;
      const low = answerText.trim().toLowerCase();
      return lastPrompt.options.findIndex(o => o.trim().toLowerCase() === low);
    }
    return -1;
  }

  function markChoiceButtons(winIdx) {
    root.querySelectorAll('.duel-pad button').forEach(b => {
      const pi = Number(b.dataset.p), ci = Number(b.dataset.c);
      b.classList.toggle('is-yes', ci === winIdx);
      b.classList.toggle('is-no', ci !== winIdx && wrongPicks[pi].has(ci));
    });
  }

  function applyOutcome(res, pickPlayer = -1, pickChoice = -1) {
    if (!res) return;
    if (res.type === 'miss' || res.type === 'both-miss') {
      anim[res.player].guardBreak = time;
      syncHud();
    }
    if (res.type === 'hit') {
      // A fast counter replaces the guard callout at the same position.
      if (res.counter && floats.at(-1)?.text === 'GUARD OPEN!') floats.pop();
      if (!res.ko) { $('[data-banner]').hidden = true; bannerTimer = 0; }
      const att = anim[res.attacker], def = anim[res.defender];
      att.lunge = 1;
      def.hurt = 1;
      def.knock = res.special ? 1.35 : 1;
      if (res.special) att.special = 1;
      const still = reduced();
      hitStop = still ? 0 : res.ko ? KO_STOP : res.special ? 0.085 : res.crit ? 0.068 : 0.055;
      shake = still ? 0 : (res.special ? (res.crit ? 19 : 16) : res.crit ? 11 : 8);
      const fx = def.baseX, fy = 176;
      launchShot(res.attacker, res.defender, res);
      addRing(fx, fy, res.special ? '#ffd86b' : '#ffffff', res.special ? 105 : 64);
      if (res.crit) {
        addRing(fx, fy, '#7ef6ff', res.special ? 136 : 98, 5, 0.28);
        addRing(fx, fy, '#fff6cc', res.special ? 84 : 56, 2.8, 0.2);
        addCritStreaks(fx, fy, res.special ? 26 : 18);
      }
      addSparks(fx, fy, res.special ? '#ffd86b' : res.attacker === 0 ? '#6ec6ff' : '#ff6b7a', res.special ? 46 : 26);
      addSparks(fx, fy + 26, '#8b5e38', res.special ? 16 : 8);
      const tag = res.special && res.crit ? 'BAND 9 CRIT! '
        : res.special ? 'BAND 9 SPECIAL! '
        : res.crit ? 'QUICK DRAW! '
        : res.counter ? 'COUNTER! '
        : '';
      const floatColor = res.special ? '#ffd86b' : res.crit ? '#7ef6ff' : '#fff';
      addFloat(fx, fy - 48, `${tag}-${res.dmg}`, floatColor);
      if (res.special && sound.bell) sound.bell();
      else sound.right(res.combo);
      const spoken = res.kind === 'sentence' ? fill(res.item.s, res.item.p) : res.item.p;
      if (hasVoice(spoken)) voice.say(spoken);
      // Fill the blank in emerald green so players & classrooms see the winning IELTS phrase clearly!
      const gapEl = $('.duel-gap');
      if (gapEl) { gapEl.textContent = res.item.p; gapEl.classList.add('is-filled'); }
      else if (res.kind === 'form') $('[data-sent]').innerHTML = `<span class="duel-filled-ans">✓ ${esc(res.item.p)}</span> — ${esc(res.item.def)}`;
      if (res.ko) {
        def.ko = true;
        if (!still) {
          finisher = { x: def.baseX, age: 0 };
          root.classList.add('is-ko-zoom');
        }
        if (sound.horn) sound.horn();
        showBanner(res.matchWinner >= 0 ? `KO! ${match.fighters[res.matchWinner].name.toUpperCase()} WINS!` : `KO! ${match.fighters[res.attacker].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.4);
        pauseNext = 2.1;
      } else {
        pauseNext = 0.9;
      }
      const winIdx = resolveWinIndex(res.item && res.item.p, pickPlayer === res.attacker ? pickChoice : -1);
      syncHud();
      syncPrompt();
      markChoiceButtons(winIdx);
      if (res.matchWinner >= 0) victoryTimer = setTimeout(showVictory, 1900);
    } else if (res.type === 'miss') {
      if (pickPlayer === res.player && pickChoice >= 0) wrongPicks[res.player].add(pickChoice);
      else if (typeof res.choice === 'number') wrongPicks[res.player].add(res.choice);
      anim[res.player].hurt = 0.45;
      anim[res.player].knock = 0.45;
      sound.miss();
      addFloat(anim[res.player].baseX, 130, 'GUARD OPEN!', '#ff8596');
      syncPrompt();
    } else if (res.type === 'both-miss') {
      if (pickPlayer >= 0 && pickChoice >= 0) wrongPicks[pickPlayer].add(pickChoice);
      sound.miss();
      const gapEl = $('.duel-gap');
      if (gapEl) { gapEl.textContent = res.right; gapEl.classList.add('is-filled'); }
      showBanner(`Answer: ${res.right}`, 1.2);
      pauseNext = 1.25;
      const winIdx = resolveWinIndex(typeof res.right === 'string' ? res.right : '');
      syncPrompt();
      markChoiceButtons(winIdx);
    }
  }

  function handlePick(player, choice) {
    if (done || pauseNext > 0) return;
    applyOutcome(match.pick(player, choice), player, choice);
  }

  function showVictory() {
    if (done) return;
    launchVictoryConfetti(match.winner);
    if (host.save) {
      host.save.cove = host.save.cove || {};
      if (!isSolo || match.winner === 0) {
        host.save.cove.duelWins = (host.save.cove.duelWins || 0) + 1;
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const cur = host.save.cove.daily && host.save.cove.daily.day === today ? host.save.cove.daily : { day: today, progress: { harvest: 0, chat: 0, zone: 0 }, claimed: false };
        cur.progress = { harvest: 0, chat: 0, ...(cur.progress || {}), zone: 1 };
        host.save.cove.daily = cur;
      }
      if (host.keep) host.keep();
    }
    const win = match.fighters[match.winner] || match.fighters[0];
    const [a, b] = match.fighters;
    const focus = isSolo ? a : win;
    const accuracy = focus.attempts > 0 ? Math.round((focus.hits / focus.attempts) * 100) : 0;
    const box = el(`<div class="mini-done">
      <h2>${esc(win.name)} wins the Duel!</h2>
      <dl class="duel-stats pass-stats" aria-label="${esc(focus.name)} duel stats">
        <div><dt>Accuracy</dt><dd>${accuracy}%</dd></div>
        <div><dt>Quick-Draw Crits</dt><dd>${focus.crits}</dd></div>
        <div><dt>Best Combo</dt><dd>${focus.bestCombo}×</dd></div>
      </dl>
      <p class="means">${esc(a.name)}: ${a.wins} rounds · ${a.hits} hits · best ${a.bestCombo}× combo (${a.specials} specials)<br>
      ${esc(b.name)}: ${b.wins} rounds · ${b.hits} hits · best ${b.bestCombo}× combo (${b.specials} specials)</p>
      ${match.missed.length ? `<h3>Phrases to review</h3><ul class="caught">${match.missed.slice(0, 6).map(i => `<li><span><b>${esc(i.p)}</b> — ${esc(i.def)}</span>${hasVoice(i.p) ? `<button type="button" class="quiet" data-say="${esc(i.p)}" aria-label="Listen to ${esc(i.p)}">${SPEAKER}</button>` : ''}</li>`).join('')}</ul>` : '<p class="mini-reward">Flawless vocabulary accuracy!</p>'}
      <div class="row"><button type="button" class="main" data-first data-again>Rematch</button><button type="button" class="plain" data-back>Back to chart</button></div>
    </div>`);
    box.querySelectorAll('[data-say]').forEach(btn => btn.addEventListener('click', () => voice.say(btn.dataset.say, true)));
    const sheet = openSheet(box, { label: 'Duel results', onClose: () => { if (!restarting) leave(); } });
    let restarting = false;
    box.querySelector('[data-again]').addEventListener('click', () => { restarting = true; sheet.close(); leave(); openDuelArena(host, items, names, { rival }); });
    box.querySelector('[data-back]').addEventListener('click', () => sheet.close());
  }

  function facet(color, ...xy) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(xy[0], xy[1]);
    for (let k = 2; k < xy.length; k += 2) ctx.lineTo(xy[k], xy[k + 1]);
    ctx.closePath(); ctx.fill();
  }

  function glow(x, y, r, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color); light.addColorStop(1, 'transparent');
    ctx.fillStyle = light; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function drawMoonlight(t, sudden) {
    ctx.save();
    ctx.globalAlpha = sudden ? 0.4 : 1;
    glow(450, 74, 152, '#ffefbc55');
    for (let k = -4; k <= 4; k++) {
      const slope = k * 0.39 + 0.14 * Math.sin(t * 0.34 + k * 0.7);
      const w = k % 2 ? 48 : 15;
      ctx.save();
      ctx.transform(1, 0, slope, 1, 450, 74);
      const shaft = ctx.createLinearGradient(-w, 0, w, 0);
      shaft.addColorStop(0, 'transparent'); shaft.addColorStop(0.48, '#fff3ce1e'); shaft.addColorStop(1, 'transparent');
      facet(shaft, -5, 0, 5, 0, w, 136, -w, 136);
      ctx.restore();
    }
    const mist = ctx.createLinearGradient(0, 116, 0, 214);
    mist.addColorStop(0, 'transparent'); mist.addColorStop(1, '#8adbf55c');
    ctx.fillStyle = mist; ctx.fillRect(-12, 116, 924, 98);
    ctx.restore();
  }

  function drawSea(t, sudden) {
    ctx.save();
    const sea = ctx.createLinearGradient(0, 202, 0, 320);
    sea.addColorStop(0, sudden ? '#254365' : '#32719a');
    sea.addColorStop(0.52, sudden ? '#102849' : '#104368'); sea.addColorStop(1, '#081c38');
    ctx.fillStyle = sea; ctx.fillRect(-12, 202, 924, 130);
    // Swell crests get wider and travel faster towards the viewer.
    for (let row = 0; row < 5; row++) {
      const y = 205 + row * 13 + row * row * 2.2;
      const phase = t * (0.65 + row * 0.24) + row * 2;
      const amp = (1.8 + row * 0.95) * (sudden ? 1.35 : 1);
      ctx.beginPath(); ctx.moveTo(-12, y);
      for (let x = -12; x <= 920; x += 12) {
        const a = x / (16 + row * 5) + phase;
        ctx.lineTo(x, y + amp * (Math.sin(a) + Math.sin(a * 1.7 - phase * 2) * 0.42));
      }
      ctx.strokeStyle = sudden ? '#92b9e64d' : '#95eaff59'; ctx.lineWidth = 1 + row * 0.22; ctx.stroke();
      ctx.lineTo(924, 332); ctx.lineTo(-12, 332); ctx.fillStyle = '#03152f26'; ctx.fill();
    }
    for (let k = 0; k < 38; k++) {
      const w = 6 + (k * 17 % 43) + k * 0.55;
      ctx.fillStyle = k % 3 ? '#8be2ff45' : '#fff0b57d';
      ctx.fillRect(450 + Math.sin(k * 2.3 + t * 1.4) * (12 + k) - w / 2, 205 + k * 3.1, w, 1.6);
    }
    ctx.restore();
  }

  function drawReflection(x, y, dir, f, t, still) {
    const flash = still ? 0 : stormFlash, muzzle = still ? 0 : f.flash;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.fillStyle = '#040f24ac'; ctx.beginPath(); ctx.ellipse(0, 0, 78, 8, 0, 0, 2 * Math.PI); ctx.fill();
    glow(-54, 14, 44, '#ff9b3a60');
    if (muzzle) {
      ctx.globalAlpha = muzzle;
      glow(48, 10, f.flashSpecial ? 95 : 70, '#ffcd5cf0');
    }
    for (let k = 0; k < 17; k++) {
      const p = k / 17, drift = Math.sin(t * 3 + k * 1.7) * (3 + p * 7);
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.fillStyle = k % 2 ? '#0a1b35' : '#975232';
      ctx.fillRect(drift - 44, k * 4, 88 - p * 32, 3);
      ctx.fillStyle = k % 3 ? '#ffc454' : '#fff0af';
      ctx.fillRect(-60 + drift, k * 4, 12 + 7 * Math.cos(k + t * 2), 2);
      ctx.globalAlpha = (1 - p) * (0.15 + muzzle * 0.85);
      ctx.fillRect(21 - drift, k * 4, 34 + drift, 2.5);
      if (flash) {
        ctx.globalAlpha = flash * (1 - p);
        ctx.fillStyle = '#c5faff'; ctx.fillRect(-63 + drift, k * 4, 118 - p * 52, 2);
      }
    }
    ctx.restore();
  }

  function drawSunburst({ x, age }) {
    const p = age / KO_DURATION;
    ctx.save(); ctx.translate(x, 190); ctx.rotate(p * 0.56);
    ctx.globalAlpha = (1 - p) ** 1.4;
    glow(0, 0, 165 + 100 * p, '#fff4b8');
    const sun = ctx.createRadialGradient(0, 0, 28, 0, 0, 212 + p * 135);
    sun.addColorStop(0, '#fff'); sun.addColorStop(0.42, '#ffd568cf'); sun.addColorStop(1, 'transparent');
    for (let k = 0; k < 24; k++) {
      const len = (k % 2 ? 144 : 245) + p * 106;
      facet(sun, 0, 0, len, -7, len, k % 2 ? 5 : 19);
      ctx.rotate(Math.PI / 12);
    }
    ctx.restore();
  }

  function drawShip(i, dir, t) {
    const paint = i ? '#bc2130' : '#1c6096', trim = i ? '#ff7880' : '#73d6ff';
    const wind = Math.sin(t * 2.4 + i) * 5;
    ctx.save(); ctx.scale(dir, 1);
    ctx.strokeStyle = '#182334'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-64, 18); ctx.lineTo(-34, -89); ctx.lineTo(51, 20); ctx.stroke();
    ctx.fillStyle = '#623719'; ctx.fillRect(-37, -94, 6, 118);
    ctx.fillStyle = '#e4a35a'; ctx.fillRect(-33, -94, 2, 114);
    facet(paint, -34, -93, -65, -88 + wind, -54, -83 + wind, -63, -78 + wind, -34, -81);
    const linen = ctx.createLinearGradient(-76, 0, -18, 0);
    linen.addColorStop(0, '#8198b6'); linen.addColorStop(0.45, '#fff8d9'); linen.addColorStop(1, '#b88862');
    ctx.fillStyle = linen;
    ctx.beginPath(); ctx.moveTo(-34, -78);
    ctx.quadraticCurveTo(-83 + wind, -51, -71 + wind, 3);
    ctx.quadraticCurveTo(-54, -7 + wind, -34, 1);
    ctx.quadraticCurveTo(-23 + wind, -41, -34, -78);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#945c3c73'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-34, -78); ctx.quadraticCurveTo(-60 + wind, -42, -52, -2); ctx.stroke();
    facet(paint, -59, -25, -48, -42, -41, -25, -50, -11);
    facet(trim, -59, -25, -48, -42, -50, -11);
    // Bevelled stern, bow, keel and illuminated rubbing strake.
    facet('#0b172c', -71, 13, 40, 19, 77, 9, 62, 38, 39, 51, -46, 51, -65, 37);
    facet('#a65c35', -66, 17, 41, 23, 37, 45, -46, 45, -62, 36);
    facet('#613321', -62, 36, 39, 36, 37, 47, -45, 47);
    facet('#ce8150', 41, 23, 72, 14, 59, 36, 37, 45);
    facet('#63301d', -66, 17, -47, 21, -45, 45, -62, 36);
    facet(paint, -68, 17, 40, 22, 73, 13, 67, 24, 40, 32, -64, 27);
    facet('#ffce68', -70, 13, 40, 19, 76, 9, 74, 13, 40, 23, -69, 17);
    facet('#ffd27d', 71, 15, 65, 29, 40, 38, 63, 26);
    for (let k = -36; k <= 36; k += 18) {
      ctx.fillStyle = '#f2ae53'; ctx.beginPath(); ctx.arc(k, 36, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c2030'; ctx.beginPath(); ctx.arc(k, 36, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#663517'; ctx.fillRect(-57, -10, 5, 27);
    glow(-55, 3, 29 + wind * 0.4, '#ffac25e0');
    facet('#b97522', -64, -4, -55, -11, -46, -4, -48, 12, -62, 12);
    ctx.fillStyle = '#ffe296'; ctx.fillRect(-60, -3, 10, 12);
    ctx.fillStyle = '#ffffe9'; ctx.fillRect(-58, -2, 5, 9);
    ctx.restore();
  }

  function drawGuard(f, dir, t, still) {
    ctx.save(); ctx.translate(0, -13); ctx.scale(dir, 1);
    if (f.guardBreak == null) {
      const halo = ctx.createRadialGradient(0, 0, 60, 0, 0, 88);
      halo.addColorStop(0, 'transparent'); halo.addColorStop(1, '#71e8ff42');
      ctx.fillStyle = halo; ctx.strokeStyle = '#abefff8a'; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.arc(0, 0, 88, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const sweep = Math.sin(t * 1.45) * 0.48;
      ctx.strokeStyle = '#d4fbff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 88, sweep - 0.54, sweep + 0.1); ctx.stroke();
      glow(88, 0, 21, '#59e6ffad');
      facet('#eaffff', 88, -14, 97, 0, 88, 14, 79, 0);
      facet('#41cefb', 88, -11, 95, 0, 88, 10, 81, 0);
      facet('#2365a9', 81, 0, 95, 0, 88, 10);
    } else {
      const age = still ? 1 : time - f.guardBreak;
      ctx.strokeStyle = '#ff806d'; ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(0, 0, 88, s * 0.65 - 0.21, s * 0.65 + 0.21); ctx.stroke();
      }
      if (age < 0.16) {
        ctx.strokeStyle = '#fff4d0';
        ctx.beginPath(); ctx.moveTo(80, -35); ctx.lineTo(71, -16); ctx.lineTo(90, -6);
        ctx.lineTo(74, 12); ctx.lineTo(86, 25); ctx.lineTo(79, 38); ctx.stroke();
      }
      if (age < 0.58) {
        const p = age / 0.58;
        ctx.globalAlpha = 1 - p;
        for (let k = 0; k < 18; k++) {
          const a = k * Math.PI / 9, r = 88 + p * (48 + k * 31 % 63);
          ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r + 45 * p * p); ctx.rotate(a + p * (k % 2 ? 5 : -5));
          facet(k % 3 ? '#8aeaff' : '#ffac80', -6, -9, 6, 0, -3, 10);
          facet('#fff', -6, -9, 6, 0, -2, -1);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  function drawFighter(f, i, t, still) {
    const dir = i === 0 ? 1 : -1;
    const hp = match.fighters[i].hp;
    const dmg = hp <= 35 ? 2 : hp <= 65 ? 1 : 0;
    const armed = !f.ko && match.fighters[i].combo >= 2;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + i);
    const lungeEase = f.lunge * (2 - f.lunge);
    const knockEase = Math.min(1.35, f.knock);
    const knockHop = f.ko ? 0 : Math.sin(clamp(f.knock, 0, 1) * Math.PI) * 9;
    const x = f.baseX + dir * lungeEase * 76 - dir * knockEase * 28;
    const fall = finisher ? clamp((finisher.age - KO_STOP) / 0.34, 0, 1) : 1;
    const y = 204 + (f.ko ? 36 * fall : Math.sin(t * 5 + i * 2) * 4) + dmg * 3 - knockHop;
    drawReflection(x, y + 47, dir, f, t, still);
    if (armed && !still) {
      ctx.save();
      for (let k = 0; k < 30; k++) {
        const p = (t * (0.32 + k % 5 * 0.036) + k * 0.618) % 1;
        const ex = f.baseX - 195 + k * 107 % 390 + 8 * Math.sin(p * 6 + k);
        const ey = 290 - p * (145 + k * 17 % 88);
        ctx.globalAlpha = Math.sin(p * Math.PI);
        glow(ex, ey, 7, '#ffaf2da6');
        ctx.fillStyle = '#ffe78d'; ctx.fillRect(ex - 1, ey - 2, 2.4, 4);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    if (f.ko) ctx.rotate(-dir * 1.25 * fall);
    else ctx.rotate(-dir * dmg * 0.055 + dir * f.lunge * 0.13 - dir * clamp(f.knock, 0, 1) * 0.2);
    if (!f.ko) drawGuard(f, dir, t, still);
    // Band-9 Special Armed golden aura (rear halo, back orbital ring & rear orbiting motes)
    if (armed) {
      const haloR = 72 + pulse * 10;
      const halo = ctx.createRadialGradient(0, -14, 10, 0, -14, haloR);
      halo.addColorStop(0, `rgba(255,232,138,${(0.36 + pulse * 0.14).toFixed(3)})`);
      halo.addColorStop(0.55, `rgba(255,204,77,${(0.18 + pulse * 0.08).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(255,204,77,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, -14, haloR, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(0, -12);
      ctx.rotate(-dir * 0.22);
      ctx.strokeStyle = `rgba(255,216,107,${(0.45 + pulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 0, 50, 18, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 3; k++) {
        const a = t * 3.8 + k * ((Math.PI * 2) / 3) + i * 1.4;
        if (Math.sin(a) >= 0) continue;
        const ox = Math.cos(a) * 50, oy = -14 + Math.sin(a) * 20 - Math.cos(a) * dir * 10;
        ctx.fillStyle = 'rgba(255,216,107,.35)'; ctx.beginPath(); ctx.arc(ox, oy, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(ox, oy, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawShip(i, dir, t);
    // Brass deck cannon pointing toward opponent (with recoil & muzzle flash bloom)
    const recoil = -dir * f.flash * 5.5;
    ctx.fillStyle = '#243247'; ctx.fillRect((dir > 0 ? 22 : -44) + recoil, 8, 22, 11);
    ctx.fillStyle = '#ffd86b'; ctx.fillRect((dir > 0 ? 40 : -44) + recoil, 7, 4, 13);
    if (f.flash > 0) {
      const fl = f.flash, sc = f.flashSpecial ? 1.45 : 1;
      const mx = dir * 45 + recoil, my = 13.5;
      ctx.save();
      ctx.translate(mx, my);
      const bloomR = (26 + (1 - fl) * 20) * sc;
      const mg = ctx.createRadialGradient(dir * 4, 0, 2, dir * 4, 0, bloomR);
      mg.addColorStop(0, `rgba(255,252,224,${(0.95 * fl).toFixed(3)})`);
      mg.addColorStop(0.38, `rgba(255,214,96,${(0.72 * fl).toFixed(3)})`);
      mg.addColorStop(0.75, `rgba(255,134,42,${(0.32 * fl).toFixed(3)})`);
      mg.addColorStop(1, 'rgba(255,110,30,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(dir * 4, 0, bloomR, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,244,184,${(0.92 * fl).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, -4 * sc);
      ctx.lineTo(dir * 18 * sc, -11 * sc * fl);
      ctx.lineTo(dir * 12 * sc, -3 * sc);
      ctx.lineTo(dir * 28 * sc, 0);
      ctx.lineTo(dir * 12 * sc, 3 * sc);
      ctx.lineTo(dir * 18 * sc, 11 * sc * fl);
      ctx.lineTo(0, 4 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${fl.toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(dir * 5 * sc, 0, 7 * sc * fl, 4.5 * sc * fl, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (dmg >= 1) {
      // Jagged hull crack #1
      ctx.fillStyle = '#141110';
      ctx.beginPath(); ctx.moveTo(dir * 18, 26); ctx.lineTo(dir * 30, 34); ctx.lineTo(dir * 22, 42); ctx.lineTo(dir * 10, 35); ctx.closePath(); ctx.fill();
    }
    if (dmg >= 2) {
      // Jagged hull crack #2 + splintered rail
      ctx.fillStyle = '#141110';
      ctx.beginPath(); ctx.moveTo(-dir * 24, 28); ctx.lineTo(-dir * 8, 36); ctx.lineTo(-dir * 18, 45); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b98a56'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-dir * 20, 26); ctx.lineTo(-dir * 28, 16); ctx.stroke();
    }
    // Band-9 special energy wave
    if (f.special > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(f.special * 2.4, 0, 1);
      const w = (1 - f.special) * 410 + 48;
      const g = ctx.createLinearGradient(0, 0, dir * w, 0);
      g.addColorStop(0, 'rgba(255,216,107,.95)'); g.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(dir > 0 ? 18 : -18 - w, -26, w, 40, 20); ctx.fill();
      ctx.restore();
    }
    // Coat & flowing scarf + articulated cutlass arm
    const capeWave = Math.sin(t * 7 + i) * 5;
    ctx.fillStyle = i === 0 ? '#ffd86b' : '#2c4a6e';
    ctx.beginPath(); ctx.moveTo(-dir * 16, -20); ctx.quadraticCurveTo(-dir * 34, -14 + capeWave, -dir * 42, -2 + capeWave); ctx.lineTo(-dir * 18, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = f.hurt > 0.55 ? '#fff' : i === 0 ? '#1c4d7a' : '#bc2130';
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-20, -24, 40, 48, 12); ctx.fill(); ctx.stroke();
    // Brass buttons + belt sash
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(-18, -2, 36, 7);
    ctx.beginPath(); ctx.arc(dir * 6, -13, 2.5, 0, Math.PI * 2); ctx.arc(dir * 6, 11, 2.5, 0, Math.PI * 2); ctx.fill();
    // Raised weapon/lantern arm
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dir * 16, -10); ctx.lineTo(dir * (28 + lungeEase * 12), -16 - lungeEase * 10); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(dir * (30 + lungeEase * 12), -17 - lungeEase * 10, 5.5, 0, Math.PI * 2); ctx.fill();
    // Head, beard/portrait trait & hat
    ctx.fillStyle = '#f5d2b0'; ctx.beginPath(); ctx.arc(0, -40, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (i === 1 && match.rival && match.rival.portrait === 'barnaby') {
      ctx.fillStyle = '#e5e9f0'; ctx.beginPath(); ctx.arc(0, -30, 13, 0.1, Math.PI - 0.1); ctx.fill();
    }
    ctx.fillStyle = '#142238';
    ctx.beginPath(); ctx.arc(dir * 5, -41, 2.2, 0, Math.PI * 2); ctx.arc(dir * 11, -41, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i === 0 ? '#142238' : '#7a121d';
    ctx.beginPath(); ctx.roundRect(-21, -60, 42, 13, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(-20, -51, 40, 4);
    if (f.lunge > 0.12) {
      ctx.save();
      ctx.globalAlpha = clamp((f.lunge - 0.12) / 0.55, 0, 1);
      ctx.strokeStyle = f.special > 0 ? '#ffd86b' : '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(dir * 26, -12, 34, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
      ctx.restore();
    }
    // Band-9 Special Armed golden aura (front orbital arc & orbiting golden sparks)
    if (armed) {
      ctx.save();
      ctx.translate(0, -12);
      ctx.rotate(-dir * 0.22);
      ctx.strokeStyle = `rgba(255,232,140,${(0.62 + pulse * 0.3).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 50, 18, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 3; k++) {
        const a = t * 3.8 + k * ((Math.PI * 2) / 3) + i * 1.4;
        if (Math.sin(a) < 0) continue;
        const ox = Math.cos(a) * 50, oy = -14 + Math.sin(a) * 20 - Math.cos(a) * dir * 10;
        const pa = a - 0.24;
        const px = Math.cos(pa) * 50, py = -14 + Math.sin(pa) * 20 - Math.cos(pa) * dir * 10;
        ctx.strokeStyle = 'rgba(255,226,120,.48)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox, oy); ctx.stroke();
        ctx.fillStyle = 'rgba(255,216,107,.42)'; ctx.beginPath(); ctx.arc(ox, oy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff9df'; ctx.beginPath(); ctx.arc(ox, oy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawArena() {
    const isReduced = reduced(), t = isReduced ? 0 : time;
    const dpr = Math.ceil(clamp(window.devicePixelRatio || 1, 1, 2) * 2) / 2;
    if (canvas.width !== 900 * dpr) {
      canvas.width = 900 * dpr;
      canvas.height = 320 * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    if (finisher && !isReduced) {
      const { x, age } = finisher;
      const phase = age < KO_STOP ? age / KO_STOP : (KO_DURATION - age) / (KO_DURATION - KO_STOP);
      const zoom = 1 + 0.13 * Math.sin(phase * Math.PI / 2) ** 2;
      ctx.translate(x, 182); ctx.scale(zoom, zoom); ctx.translate(-x, -182);
    }
    if (!isReduced && shake > 0.2 && !(finisher && hitStop > 0)) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const sudden = !!match.suddenDeath;
    // Starry moonlit harbor sky with subtle illustrated reunion beacon backdrop (or Sudden-Death storm sky)
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    if (sudden) {
      sky.addColorStop(0, '#070d1c'); sky.addColorStop(0.58, '#13213c'); sky.addColorStop(1, '#0b182d');
    } else {
      sky.addColorStop(0, '#0d1a33'); sky.addColorStop(0.62, '#1f3e63'); sky.addColorStop(1, '#102b46');
    }
    ctx.fillStyle = sky; ctx.fillRect(-12, -12, 924, 344);
    if (duelBgReady) {
      ctx.save(); ctx.globalAlpha = sudden ? 0.18 : 0.28;
      ctx.drawImage(duelBgImg, 0, -40, 900, 506);
      ctx.restore();
      const veil = ctx.createLinearGradient(0, 0, 0, 320);
      veil.addColorStop(0, sudden ? 'rgba(6,11,24,.72)' : 'rgba(13,26,51,.55)');
      veil.addColorStop(1, sudden ? 'rgba(9,20,38,.62)' : 'rgba(14,32,56,.45)');
      ctx.fillStyle = veil; ctx.fillRect(0, 0, 900, 320);
    }
    ctx.fillStyle = sudden ? 'rgba(205,224,255,.28)' : 'rgba(255,246,214,.75)';
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 117) % 880 + 10, 14 + (i * 41) % 130, 2.2, 2.2);
    // Moon glow
    drawMoonlight(t, sudden);
    glow(450, 74, 66, sudden ? '#afcdf544' : '#ffdf98a0');
    ctx.fillStyle = sudden ? 'rgba(220,234,255,.55)' : '#fff3cf';
    ctx.beginPath(); ctx.arc(450, 74, 22, 0, Math.PI * 2); ctx.fill();
    // Sudden-Death storm: distant flickering lightning arcs & darker dramatic storm clouds
    if (sudden) {
      if (!isReduced && stormFlash > 0.01) {
        const fg = ctx.createRadialGradient(450, 72, 20, 450, 90, 440);
        fg.addColorStop(0, `rgba(170,222,255,${(stormFlash * 0.45).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(120,175,255,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, 900, 250);
      } else if (isReduced) {
        const cg = ctx.createLinearGradient(0, 30, 0, 185);
        cg.addColorStop(0, 'rgba(110,165,230,.12)');
        cg.addColorStop(1, 'rgba(110,165,230,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 30, 900, 155);
      }
      if (!isReduced) {
        for (const b of stormBolts) {
          const p = clamp(b.life / b.max, 0, 1);
          const flick = 0.5 + 0.5 * Math.sin(time * 58 + b.seed);
          const alpha = clamp(p * (0.45 + 0.55 * flick), 0, 1);
          const trace = pts => {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
            ctx.stroke();
          };
          ctx.save();
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.globalAlpha = alpha * 0.55;
          ctx.strokeStyle = '#7ed3ff'; ctx.lineWidth = 6;
          trace(b.pts);
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#eef8ff'; ctx.lineWidth = 2;
          trace(b.pts);
          ctx.lineWidth = 1.3;
          ctx.globalAlpha = alpha * 0.78;
          for (const br of b.branches) trace(br);
          ctx.restore();
        }
      }
      const drift = isReduced ? 0 : time * 11;
      const clouds = [
        { x: 60, y: 36, rx: 135, ry: 44, c: '#0d1629' },
        { x: 240, y: 48, rx: 165, ry: 50, c: '#121f38' },
        { x: 460, y: 34, rx: 185, ry: 54, c: '#0b1426' },
        { x: 680, y: 46, rx: 165, ry: 48, c: '#13223d' },
        { x: 860, y: 38, rx: 145, ry: 44, c: '#0e182d' },
      ];
      for (let ci = 0; ci < clouds.length; ci++) {
        const cl = clouds[ci];
        const cx = ((cl.x + drift * (ci % 2 === 0 ? 1 : 0.65) + 180) % 1260) - 180;
        ctx.fillStyle = cl.c;
        ctx.beginPath(); ctx.ellipse(cx, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx - cl.rx * 0.45, cl.y + 12, cl.rx * 0.62, cl.ry * 0.65, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + cl.rx * 0.48, cl.y + 10, cl.rx * 0.58, cl.ry * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(145,198,255,${(!isReduced && stormFlash > 0.02 ? 0.16 + stormFlash * 0.45 : 0.14).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cl.y + cl.ry * 0.55, cl.rx * 0.72, cl.ry * 0.25, 0, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
    }
    drawSea(t, sudden);
    // Hanging harbour lanterns
    for (const lx of [106, 794]) {
      ctx.strokeStyle = '#081630b3'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, -12); ctx.lineTo(lx, 116); ctx.stroke();
      glow(lx, 124, 58, '#ffcc6773');
      facet('#af7231', lx - 8, 118, lx, 111, lx + 8, 118, lx + 6, 132, lx - 6, 132);
      ctx.fillStyle = '#ffe690'; ctx.fillRect(lx - 5, 119, 10, 10);
      ctx.fillStyle = '#fff9d9'; ctx.fillRect(lx - 3, 119, 4, 10);
      ctx.fillStyle = '#fff6d250';
      for (let k = 0; k < 9; k++) {
        ctx.fillRect(lx - 8 + Math.sin(k * 4 + t * 2) * 7, 212 + k * 4, 16 + Math.cos(k + t) * 8, 1.5);
      }
    }
    // Progressive battle smoke from damaged ships
    for (const sm of smokes) {
      ctx.globalAlpha = clamp(sm.life / sm.max, 0, 1) * 0.55;
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (finisher && !isReduced) drawSunburst(finisher);
    drawFighter(anim[0], 0, t, isReduced);
    drawFighter(anim[1], 1, t, isReduced);
    // Arcing broadside cannonballs
    for (const sh of shots) {
      if (sh.t < 0) continue;
      const p = clamp(sh.t / sh.dur, 0, 1);
      const px = sh.sx + (sh.ex - sh.sx) * p;
      const py = sh.sy + (sh.ey - sh.sy) * p - Math.sin(p * Math.PI) * sh.arc;
      ctx.fillStyle = sh.color;
      ctx.beginPath(); ctx.arc(px, py, sh.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(px - 2, py - 2, sh.r * 0.42, 0, Math.PI * 2); ctx.fill();
    }
    // Hit impact shockwave & crit flash rings
    for (const rg of rings) {
      ctx.globalAlpha = clamp(rg.life / rg.max, 0, 1);
      ctx.strokeStyle = rg.color; ctx.lineWidth = rg.width || 4;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life / s.max, 0, 1);
      if (s.streak) {
        ctx.strokeStyle = s.color; ctx.lineWidth = s.w || 3; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x - s.vx * 0.045, s.y - s.vy * 0.045);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const c of confetti) {
      ctx.save();
      ctx.globalAlpha = clamp(c.life / Math.min(0.65, c.max), 0, 1);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      const tumble = 0.28 + 0.72 * Math.abs(Math.cos(c.rot * 1.4));
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * tumble * 0.5, c.w, c.h * tumble);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const fl of floats) {
      ctx.globalAlpha = clamp(fl.life / fl.max, 0, 1);
      ctx.font = '800 22px -apple-system, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,20,38,.82)'; ctx.lineJoin = 'round';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function step(dt) {
    // 29.12.2026 – Let the camera and impact light move through hitstop while combat is frozen.
    if (finisher) {
      finisher.age += dt;
      if (reduced()) { hitStop = 0; shake = 0; clearFinisher(); }
      else if (finisher.age >= KO_DURATION) clearFinisher();
    }
    if (hitStop > 0) { hitStop = Math.max(0, hitStop - dt); drawArena(); return; }
    time += dt;
    shake = Math.max(0, shake - dt * 28);
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('[data-banner]').hidden = true; }
    for (const a of anim) {
      a.lunge = a.lunge > 0.004 ? a.lunge * Math.exp(-dt * 5.2) : 0;
      a.hurt = a.hurt > 0.004 ? a.hurt * Math.exp(-dt * 5.4) : 0;
      a.knock = a.knock > 0.004 ? a.knock * Math.exp(-dt * 4.5) : 0;
      a.special = a.special > 0.004 ? a.special * Math.exp(-dt * 3.4) : 0;
      a.flash = Math.max(0, a.flash - dt * 5.6);
    }
    for (const i of [0, 1]) {
      const hp = match.fighters[i].hp;
      if (hp <= 65 && Math.random() < dt * (hp <= 35 ? 9 : 4.5)) {
        smokes.push({ x: anim[i].baseX + (Math.random() - 0.5) * 44, y: 222, vy: -24 - Math.random() * 18, vx: (Math.random() - 0.5) * 14, r: 7 + Math.random() * 6, life: 1.0, max: 1.0 });
      }
    }
    for (let i = smokes.length - 1; i >= 0; i--) { const sm = smokes[i]; sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.r += dt * 7; sm.life -= dt; if (sm.life <= 0) smokes.splice(i, 1); }
    for (let i = shots.length - 1; i >= 0; i--) { const sh = shots[i]; sh.t += dt; if (sh.t >= sh.dur) shots.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { const rg = rings[i]; rg.life -= dt; rg.r = 10 + (1 - rg.life / rg.max) * rg.maxR; if (rg.life <= 0) rings.splice(i, 1); }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.streak ? 110 : 260) * dt; s.life -= dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.vx *= Math.exp(-dt * 1.15);
      c.vy += 210 * dt;
      c.x += (c.vx + Math.sin(time * 8 + c.flutter) * 32) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > 340) confetti.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) { const fl = floats[i]; fl.y -= 42 * dt; fl.life -= dt; if (fl.life <= 0) floats.splice(i, 1); }
    const sudden = !!match.suddenDeath;
    if (root.classList.contains('is-sudden') !== sudden) root.classList.toggle('is-sudden', sudden);
    if (sudden && !reduced()) {
      stormFlash = Math.max(0, stormFlash - dt * 1.9);
      stormNext -= dt;
      if (stormNext <= 0) {
        spawnLightningBolt();
        stormNext = 1.35 + Math.random() * 2.1;
      }
      for (let i = stormBolts.length - 1; i >= 0; i--) {
        stormBolts[i].life -= dt;
        if (stormBolts[i].life <= 0) stormBolts.splice(i, 1);
      }
    } else if (!sudden && (stormFlash > 0 || stormBolts.length)) {
      stormFlash = 0;
      stormBolts.length = 0;
      stormNext = 0.45;
    }

    if (pauseNext > 0) {
      pauseNext -= dt;
      if (pauseNext <= 0 && !match.over) {
        if (match.roundOver) {
          clearFinisher();
          for (const a of anim) { a.ko = false; a.lunge = 0; a.hurt = 0; a.knock = 0; a.special = 0; a.flash = 0; }
          match.startNextRound();
          showBanner(`ROUND ${match.round} — FIGHT!`, 1.4);
        } else {
          match.nextPrompt();
        }
        syncHud(); syncPrompt();
      }
    } else if (!match.over) {
      const beforeLock = [match.fighters[0].lock > 0, match.fighters[1].lock > 0];
      const ev = match.tick(dt);
      const afterLock = [match.fighters[0].lock > 0, match.fighters[1].lock > 0];
      if (beforeLock[0] !== afterLock[0] || beforeLock[1] !== afterLock[1]) syncPrompt();
      $('[data-clock]').textContent = String(Math.ceil(match.clock));
      if (isSolo) {
        const aiBar = $('[data-ai-bar]'), aiState = $('[data-ai-state]');
        if (aiBar) aiBar.style.width = `${Math.round(match.aiProgress * 100)}%`;
        if (aiState) aiState.textContent = match.promptTried[1] ? 'GUARD OPEN — COUNTER!' : match.aiProgress > 0.72 ? 'FIRING SOON!' : 'Aiming broadside…';
        const aiRes = match.stepAI(dt);
        if (aiRes) applyOutcome(aiRes);
      }
      if (ev) {
        if (ev.type === 'sudden-death') {
          syncHud();
          if (!reduced()) { spawnLightningBolt(); stormNext = 1.5; }
          showBanner('SUDDEN DEATH! +15s', 1.6);
          if (sound.bell) sound.bell();
        }
        else if (ev.type === 'timeout') {
          if (sound.horn) sound.horn();
          showBanner(ev.matchWinner >= 0 ? `TIME! ${match.fighters[ev.matchWinner].name.toUpperCase()} WINS!` : `TIME! ${match.fighters[ev.winner].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.1);
          pauseNext = 2.0; syncHud(); syncPrompt();
          if (ev.matchWinner >= 0) victoryTimer = setTimeout(showVictory, 1900);
        }
      }
    }
    drawArena();
  }

  function loop(t) { raf = requestAnimationFrame(loop); if (!last) { last = t; return; } const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!done) step(dt); }

  root.querySelectorAll('.duel-pad button').forEach(b => b.addEventListener('click', () => handlePick(Number(b.dataset.p), Number(b.dataset.c))));
  $('[data-leave]').addEventListener('click', leave);

  function onKey(e) {
    if (done || e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('.veil')) return;
    if (e.key === 'Escape') { e.preventDefault(); return leave(); }
    const k = e.key.toLowerCase();
    const p1Map = isSolo ? P1_SOLO_KEYS : P1_KEYS;
    if (k in p1Map) { e.preventDefault(); handlePick(0, p1Map[k]); }
    else if (!isSolo && k in P2_KEYS) { e.preventDefault(); handlePick(1, P2_KEYS[k]); }
  }
  addEventListener('keydown', onKey);

  function leave() {
    if (done) return;
    clearFinisher();
    done = true; cancelAnimationFrame(raf); clearTimeout(victoryTimer); removeEventListener('keydown', onKey);
    voice.hush(); sound.stop(); root.remove(); stage.hidden = true; document.body.classList.remove('at-sea'); cover();
    delete window.__duel;
    host.closed('home', { island: ISLANDS[0], review: false });
  }

  syncHud(); syncPrompt(); drawArena();
  last = performance.now(); raf = requestAnimationFrame(loop);
  window.__duel = { match, handlePick, close: leave };
}
