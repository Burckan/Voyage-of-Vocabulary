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

  let done = false, raf = 0, last = 0, time = 0, pauseNext = 0, shake = 0, hitStop = 0, bannerTimer = 1.4;
  let seenPrompt = null, lastPrompt = null, wrongPicks = [new Set(), new Set()];
  const anim = [
    { x: 230, baseX: 230, lunge: 0, hurt: 0, knock: 0, special: 0, flash: 0, flashSpecial: false, ko: false },
    { x: 670, baseX: 670, lunge: 0, hurt: 0, knock: 0, special: 0, flash: 0, flashSpecial: false, ko: false },
  ];
  const sparks = [], floats = [], shots = [], rings = [], smokes = [];

  const addSparks = (x, y, color, count = 22) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 210;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: 0.65, max: 0.65, color });
    }
  };
  const addFloat = (x, y, text, color) => floats.push({ x, y, text, color, life: 1.05, max: 1.05 });
  const addRing = (x, y, color, maxR = 72) => rings.push({ x, y, color, r: 10, maxR, life: 0.34, max: 0.34 });
  const launchShot = (fromIdx, toIdx, { special, counter }) => {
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
        color: special ? '#ffd86b' : counter ? '#6ee7b7' : fromIdx === 0 ? '#6ec6ff' : '#ff6b7a',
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
    $('[data-round]').textContent = `ROUND ${match.round}`;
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
    if (res.type === 'hit') {
      if (!res.ko) { $('[data-banner]').hidden = true; bannerTimer = 0; }
      const att = anim[res.attacker], def = anim[res.defender];
      att.lunge = 1;
      def.hurt = 1;
      def.knock = res.special ? 1.35 : 1;
      if (res.special) att.special = 1;
      hitStop = res.special ? 0.085 : 0.055;
      shake = res.special ? 16 : 8;
      const fx = def.baseX, fy = 176;
      launchShot(res.attacker, res.defender, res);
      addRing(fx, fy, res.special ? '#ffd86b' : '#ffffff', res.special ? 105 : 64);
      addSparks(fx, fy, res.special ? '#ffd86b' : res.attacker === 0 ? '#6ec6ff' : '#ff6b7a', res.special ? 46 : 26);
      addSparks(fx, fy + 26, '#8b5e38', res.special ? 16 : 8);
      addFloat(fx, fy - 48, `${res.special ? 'BAND 9 SPECIAL! ' : res.counter ? 'COUNTER! ' : ''}-${res.dmg}`, res.special ? '#ffd86b' : '#fff');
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
      if (res.matchWinner >= 0) setTimeout(showVictory, 1900);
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
    const box = el(`<div class="mini-done">
      <h2>${esc(win.name)} wins the Duel!</h2>
      <p class="means">${esc(a.name)}: ${a.wins} rounds · ${a.hits} hits · best ${a.bestCombo}× combo (${a.specials} specials)<br>
      ${esc(b.name)}: ${b.wins} rounds · ${b.hits} hits · best ${b.bestCombo}× combo (${b.specials} specials)</p>
      ${match.missed.length ? `<h3>Phrases to review</h3><ul class="caught">${match.missed.slice(0, 6).map(i => `<li><span><b>${esc(i.p)}</b> — ${esc(i.def)}</span>${hasVoice(i.p) ? `<button type="button" class="quiet" data-say="${esc(i.p)}">${SPEAKER}</button>` : ''}</li>`).join('')}</ul>` : '<p class="mini-reward">Flawless vocabulary accuracy!</p>'}
      <div class="row"><button type="button" class="main" data-first data-again>Rematch</button><button type="button" class="plain" data-back>Back to chart</button></div>
    </div>`);
    box.querySelectorAll('[data-say]').forEach(btn => btn.addEventListener('click', () => voice.say(btn.dataset.say, true)));
    const sheet = openSheet(box, { label: 'Duel results', onClose: () => { if (!restarting) leave(); } });
    let restarting = false;
    box.querySelector('[data-again]').addEventListener('click', () => { restarting = true; sheet.close(); leave(); openDuelArena(host, items, names, { rival }); });
    box.querySelector('[data-back]').addEventListener('click', () => sheet.close());
  }

  function drawFighter(f, i) {
    const dir = i === 0 ? 1 : -1;
    const hp = match.fighters[i].hp;
    const dmg = hp <= 35 ? 2 : hp <= 65 ? 1 : 0;
    const armed = !f.ko && match.fighters[i].combo >= 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 7.5 + i);
    const lungeEase = f.lunge * (2 - f.lunge);
    const knockEase = Math.min(1.35, f.knock);
    const knockHop = f.ko ? 0 : Math.sin(clamp(f.knock, 0, 1) * Math.PI) * 9;
    const x = f.baseX + dir * lungeEase * 76 - dir * knockEase * 28;
    const y = 204 + (f.ko ? 36 : Math.sin(time * 5 + i * 2) * 4) + dmg * 3 - knockHop;
    ctx.save();
    ctx.translate(x, y);
    if (f.ko) ctx.rotate(-dir * 1.25);
    else ctx.rotate(-dir * dmg * 0.055 + dir * f.lunge * 0.13 - dir * clamp(f.knock, 0, 1) * 0.2);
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
        const a = time * 3.8 + k * ((Math.PI * 2) / 3) + i * 1.4;
        if (Math.sin(a) >= 0) continue;
        const ox = Math.cos(a) * 50, oy = -14 + Math.sin(a) * 20 - Math.cos(a) * dir * 10;
        ctx.fillStyle = 'rgba(255,216,107,.35)'; ctx.beginPath(); ctx.arc(ox, oy, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(ox, oy, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Ship prow / deck platform under each captain with progressive naval battle scars!
    ctx.fillStyle = '#5c3b20'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-58, 22); ctx.lineTo(58, 22); ctx.lineTo(44, 48); ctx.lineTo(-44, 48); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = i === 0 ? '#1c4d7a' : '#bc2130';
    ctx.fillRect(-52, 22, 104, 8);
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
    const capeWave = Math.sin(time * 7 + i) * 5;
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
        const a = time * 3.8 + k * ((Math.PI * 2) / 3) + i * 1.4;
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
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // Starry moonlit harbor sky with subtle illustrated reunion beacon backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#0d1a33'); sky.addColorStop(0.62, '#1f3e63'); sky.addColorStop(1, '#102b46');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 900, 320);
    if (duelBgReady) {
      ctx.save(); ctx.globalAlpha = 0.28;
      ctx.drawImage(duelBgImg, 0, -40, 900, 506);
      ctx.restore();
      const veil = ctx.createLinearGradient(0, 0, 0, 320);
      veil.addColorStop(0, 'rgba(13,26,51,.55)'); veil.addColorStop(1, 'rgba(14,32,56,.45)');
      ctx.fillStyle = veil; ctx.fillRect(0, 0, 900, 320);
    }
    ctx.fillStyle = 'rgba(255,246,214,.75)';
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 117) % 880 + 10, 14 + (i * 41) % 130, 2.2, 2.2);
    // Moon glow
    ctx.fillStyle = 'rgba(255,232,168,.16)'; ctx.beginPath(); ctx.arc(450, 74, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(450, 74, 22, 0, Math.PI * 2); ctx.fill();
    // Rolling moonlit harbour swells between the two ships
    ctx.fillStyle = '#0f3654'; ctx.fillRect(0, 246, 900, 74);
    ctx.strokeStyle = 'rgba(160,220,245,.32)'; ctx.lineWidth = 2.5;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      const wy = 256 + row * 22;
      for (let x = 0; x <= 900; x += 30) {
        const y = wy + Math.sin(x * 0.03 + time * (2.6 + row * 0.5) + row) * 4;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Hanging harbour lanterns
    for (const lx of [140, 450, 760]) {
      const g = ctx.createRadialGradient(lx, 124, 4, lx, 124, 64);
      g.addColorStop(0, 'rgba(255,216,107,.38)'); g.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, 124, 64, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(lx, 124, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Progressive battle smoke from damaged ships
    for (const sm of smokes) {
      ctx.globalAlpha = clamp(sm.life / sm.max, 0, 1) * 0.55;
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawFighter(anim[0], 0);
    drawFighter(anim[1], 1);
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
    // Hit impact shockwave rings
    for (const rg of rings) {
      ctx.globalAlpha = clamp(rg.life / rg.max, 0, 1);
      ctx.strokeStyle = rg.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life / s.max, 0, 1);
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const fl of floats) {
      ctx.globalAlpha = clamp(fl.life / fl.max, 0, 1);
      ctx.fillStyle = fl.color; ctx.font = '800 22px -apple-system, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function step(dt) {
    time += dt;
    if (hitStop > 0) { hitStop = Math.max(0, hitStop - dt); drawArena(); return; }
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
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) { const fl = floats[i]; fl.y -= 42 * dt; fl.life -= dt; if (fl.life <= 0) floats.splice(i, 1); }

    if (pauseNext > 0) {
      pauseNext -= dt;
      if (pauseNext <= 0 && !match.over) {
        if (match.roundOver) {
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
        if (ev.type === 'sudden-death') { showBanner('SUDDEN DEATH! +15s', 1.6); if (sound.bell) sound.bell(); }
        else if (ev.type === 'timeout') {
          if (sound.horn) sound.horn();
          showBanner(ev.matchWinner >= 0 ? `TIME! ${match.fighters[ev.matchWinner].name.toUpperCase()} WINS!` : `TIME! ${match.fighters[ev.winner].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.1);
          pauseNext = 2.0; syncHud(); syncPrompt();
          if (ev.matchWinner >= 0) setTimeout(showVictory, 1900);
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
    done = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey);
    voice.hush(); sound.stop(); root.remove(); stage.hidden = true; document.body.classList.remove('at-sea'); cover();
    delete window.__duel;
    host.closed('home', { island: ISLANDS[0], review: false });
  }

  syncHud(); syncPrompt(); drawArena();
  last = performance.now(); raf = requestAnimationFrame(loop);
  window.__duel = { match, handlePick, close: leave };
}
