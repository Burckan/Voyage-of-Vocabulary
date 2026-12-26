// Voyage of Vocabulary — 2-Player IELTS Duel Arena (same keyboard or classroom smartboard).
// Player 1: A / S / D (or left touch pad) · Player 2: J / K / L (or right touch pad).
import { ISLANDS, ITEMS } from './words.js';
import { fill } from './rules.js';
import { DuelMatch, MAX_HP, WINS_NEEDED } from './duel-rules.js';
import { hasVoice } from './voice.js';
import { el, esc, openSheet, cover, SPEAKER } from './dom.js';

const P1_KEYS = { a: 0, s: 1, d: 2 };
const P2_KEYS = { j: 0, k: 1, l: 2 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function openDuelSetup(host) {
  const names = host.settings.duelNames || ['Captain 1', 'Captain 2'];
  const box = el(`<form class="setup">
    <h2>IELTS Duel (2 Players)</h2>
    <p class="means">Head-to-head vocabulary clash on one keyboard or smartboard. First to pick the right IELTS phrase strikes — 3 in a row unleashes a Band 9 Special!</p>
    <fieldset><legend>Island</legend>
      <select id="duel-island">
        <option value="all">All eight islands (160 phrases)</option>
        ${ISLANDS.map(i => `<option value="${esc(i.id)}">${esc(i.name)} (20 phrases)</option>`).join('')}
      </select>
    </fieldset>
    <fieldset><legend>Captains</legend>
      <div class="names">
        <input id="duel-p1" value="${esc(names[0])}" maxlength="18" style="--team:#1c4d7a" aria-label="Player 1 name">
        <input id="duel-p2" value="${esc(names[1])}" maxlength="18" style="--team:#bc2130" aria-label="Player 2 name">
      </div>
    </fieldset>
    <p class="count" style="margin-top:.75rem">Keyboard: Player 1 uses <b>A / S / D</b> · Player 2 uses <b>J / K / L</b>. Touch/smartboard buttons work side by side.</p>
    <div class="row"><button type="submit" class="main" data-first>Start Duel</button></div>
  </form>`);
  const sheet = openSheet(box, { label: 'IELTS Duel setup' });
  box.addEventListener('submit', e => {
    e.preventDefault();
    const id = box.querySelector('#duel-island').value;
    const items = id === 'all' ? ITEMS : (ISLANDS.find(i => i.id === id) || ISLANDS[0]).items;
    const p1 = box.querySelector('#duel-p1').value.trim() || 'Captain 1';
    const p2 = box.querySelector('#duel-p2').value.trim() || 'Captain 2';
    host.settings.duelNames = [p1, p2];
    if (host.keepSettings) host.keepSettings();
    sheet.close();
    openDuelArena(host, items, [p1, p2]);
  });
}

export function openDuelArena(host, items, names) {
  const { sound, voice } = host;
  const match = new DuelMatch(items, { names });
  const root = el(`<div class="duel-arena" lang="en">
    <div class="duel-top">
      <div class="duel-fighter is-p1">
        <div class="duel-fname"><b>${esc(match.fighters[0].name)}</b><span class="duel-pips" data-pips="0"></span></div>
        <div class="duel-hp"><i data-hp="0"></i></div>
        <div class="duel-meta"><span data-combo="0"></span><span class="duel-keys-tag">A · S · D</span></div>
      </div>
      <div class="duel-clock-box">
        <span data-round>ROUND 1</span>
        <strong data-clock>60</strong>
        <button type="button" class="duel-exit" data-leave aria-label="Leave duel">Exit</button>
      </div>
      <div class="duel-fighter is-p2">
        <div class="duel-fname"><span class="duel-pips" data-pips="1"></span><b>${esc(match.fighters[1].name)}</b></div>
        <div class="duel-hp"><i data-hp="1"></i></div>
        <div class="duel-meta"><span class="duel-keys-tag">J · K · L</span><span data-combo="1"></span></div>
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
      <div class="duel-pad is-p2" role="group" aria-label="${esc(match.fighters[1].name)} choices">
        ${['J', 'K', 'L'].map((k, i) => `<button type="button" data-p="1" data-c="${i}"><kbd>${k}</kbd><span></span></button>`).join('')}
      </div>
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

  let done = false, raf = 0, last = 0, time = 0, pauseNext = 0, shake = 0, bannerTimer = 1.4;
  const anim = [
    { x: 250, baseX: 250, lunge: 0, hurt: 0, special: 0, ko: false },
    { x: 650, baseX: 650, lunge: 0, hurt: 0, special: 0, ko: false },
  ];
  const sparks = [], floats = [];

  const addSparks = (x, y, color, count = 22) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 190;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.65, max: 0.65, color });
    }
  };
  const addFloat = (x, y, text, color) => floats.push({ x, y, text, color, life: 1.05, max: 1.05 });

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
      comboEl.textContent = f.combo >= 2 ? `${f.combo} HITS — SPECIAL NEXT!` : f.combo === 1 ? '1 HIT' : '';
      comboEl.className = f.combo >= 2 ? 'is-hot' : '';
    }
  }

  function syncPrompt() {
    const p = match.prompt;
    const btns = root.querySelectorAll('.duel-pad button');
    if (!p) { btns.forEach(b => { b.disabled = true; }); return; }
    $('[data-ask]').textContent = p.kind === 'form' ? 'Spot the correct IELTS form' : 'Complete the sentence';
    $('[data-sent]').innerHTML = p.kind === 'form'
      ? `Meaning: <b>${esc(p.text)}</b>`
      : esc(p.text).replace('___', '<span class="duel-gap">___</span>');
    $('[data-opts]').innerHTML = p.options.map((o, i) => `<span><b>${i + 1}</b> ${esc(o)}</span>`).join('');
    btns.forEach(b => {
      const pi = Number(b.dataset.p), ci = Number(b.dataset.c);
      b.disabled = match.fighters[pi].lock > 0 || match.promptTried[pi];
      b.className = '';
      b.querySelector('span').textContent = p.options[ci];
    });
  }

  function handlePick(player, choice) {
    if (done || pauseNext > 0) return;
    const res = match.pick(player, choice);
    if (!res) return;

    if (res.type === 'hit') {
      if (!res.ko) { $('[data-banner]').hidden = true; bannerTimer = 0; }
      const att = anim[res.attacker], def = anim[res.defender];
      att.lunge = 1;
      def.hurt = 1;
      if (res.special) att.special = 1;
      shake = res.special ? 14 : 7;
      const fx = def.baseX, fy = 172;
      addSparks(fx, fy, res.special ? '#ffd86b' : res.attacker === 0 ? '#6ec6ff' : '#ff6b7a', res.special ? 42 : 24);
      addFloat(fx, fy - 48, `${res.special ? 'BAND 9 SPECIAL! ' : res.counter ? 'COUNTER! ' : ''}-${res.dmg}`, res.special ? '#ffd86b' : '#fff');
      if (res.special && sound.bell) sound.bell();
      else sound.right(res.combo);
      const spoken = res.kind === 'sentence' ? fill(res.item.s, res.item.p) : res.item.p;
      if (hasVoice(spoken)) voice.say(spoken);
      if (res.ko) {
        def.ko = true;
        if (sound.horn) sound.horn();
        showBanner(res.matchWinner >= 0 ? `KO! ${match.fighters[res.matchWinner].name.toUpperCase()} WINS!` : `KO! ${match.fighters[res.attacker].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.4);
        pauseNext = 2.1;
      } else {
        pauseNext = 0.9;
      }
      syncHud();
      syncPrompt();
      if (res.matchWinner >= 0) setTimeout(showVictory, 1900);
    } else if (res.type === 'miss') {
      anim[res.player].hurt = 0.45;
      sound.miss();
      addFloat(anim[res.player].baseX, 130, 'GUARD OPEN!', '#ff8596');
      syncPrompt();
    } else if (res.type === 'both-miss') {
      sound.miss();
      showBanner(`Answer: ${res.right}`, 1.2);
      pauseNext = 1.25;
      syncPrompt();
    }
  }

  function showVictory() {
    if (done) return;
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
    box.querySelector('[data-again]').addEventListener('click', () => { restarting = true; sheet.close(); leave(); openDuelArena(host, items, names); });
    box.querySelector('[data-back]').addEventListener('click', () => sheet.close());
  }

  function drawFighter(f, i) {
    const dir = i === 0 ? 1 : -1;
    const x = f.baseX + dir * f.lunge * 115 - dir * f.hurt * 24;
    const y = 212 + (f.ko ? 36 : Math.sin(time * 5 + i * 2) * 4);
    ctx.save();
    ctx.translate(x, y);
    if (f.ko) ctx.rotate(-dir * 1.25);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 38, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
    // Band-9 special energy wave
    if (f.special > 0) {
      const w = (1 - f.special) * 340 + 40;
      const g = ctx.createLinearGradient(0, 0, dir * w, 0);
      g.addColorStop(0, 'rgba(255,216,107,.95)'); g.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(dir > 0 ? 14 : -14 - w, -26, w, 40, 20); ctx.fill();
    }
    // Coat & body
    ctx.fillStyle = f.hurt > 0.5 ? '#fff' : i === 0 ? '#1c4d7a' : '#bc2130';
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-20, -24, 40, 48, 12); ctx.fill(); ctx.stroke();
    // Sash
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(-18, -2, 36, 7);
    // Head & hat
    ctx.fillStyle = '#f5d2b0'; ctx.beginPath(); ctx.arc(0, -40, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Expressive eyes facing opponent
    ctx.fillStyle = '#142238';
    ctx.beginPath(); ctx.arc(dir * 5, -41, 2.2, 0, Math.PI * 2); ctx.arc(dir * 11, -41, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i === 0 ? '#142238' : '#7a121d';
    ctx.beginPath(); ctx.roundRect(-21, -60, 42, 13, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(-20, -51, 40, 4);
    // Cutlass/lantern arc on lunge
    if (f.lunge > 0.15) {
      ctx.strokeStyle = f.special > 0 ? '#ffd86b' : '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(dir * 26, -12, 34, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
    }
    ctx.restore();
  }

  function drawArena() {
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // Starry moonlit harbor sky
    const sky = ctx.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, '#0f1e38'); sky.addColorStop(0.62, '#24476e'); sky.addColorStop(1, '#12314d');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 900, 320);
    ctx.fillStyle = 'rgba(255,246,214,.75)';
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 117) % 880 + 10, 14 + (i * 41) % 140, 2.2, 2.2);
    // Moon glow
    ctx.fillStyle = 'rgba(255,232,168,.18)'; ctx.beginPath(); ctx.arc(450, 74, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(450, 74, 24, 0, Math.PI * 2); ctx.fill();
    // Wooden ship deck
    ctx.fillStyle = '#6f4b2b'; ctx.fillRect(0, 238, 900, 82);
    ctx.fillStyle = '#8b5e38'; ctx.fillRect(0, 238, 900, 10);
    ctx.strokeStyle = 'rgba(20,34,56,.45)'; ctx.lineWidth = 2;
    for (let x = 30; x < 900; x += 72) { ctx.beginPath(); ctx.moveTo(x, 248); ctx.lineTo(x - 16, 320); ctx.stroke(); }
    // Hanging ship lanterns
    for (const lx of [140, 450, 760]) {
      const g = ctx.createRadialGradient(lx, 128, 4, lx, 128, 66);
      g.addColorStop(0, 'rgba(255,216,107,.42)'); g.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, 128, 66, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(lx, 128, 7, 0, Math.PI * 2); ctx.fill();
    }
    drawFighter(anim[0], 0);
    drawFighter(anim[1], 1);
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
    shake = Math.max(0, shake - dt * 28);
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('[data-banner]').hidden = true; }
    for (const a of anim) {
      a.lunge = Math.max(0, a.lunge - dt * 3.4);
      a.hurt = Math.max(0, a.hurt - dt * 2.8);
      a.special = Math.max(0, a.special - dt * 2.2);
    }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) { const fl = floats[i]; fl.y -= 42 * dt; fl.life -= dt; if (fl.life <= 0) floats.splice(i, 1); }

    if (pauseNext > 0) {
      pauseNext -= dt;
      if (pauseNext <= 0 && !match.over) {
        if (match.roundOver) {
          anim[0].ko = false; anim[1].ko = false;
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
    if (k in P1_KEYS) { e.preventDefault(); handlePick(0, P1_KEYS[k]); }
    else if (k in P2_KEYS) { e.preventDefault(); handlePick(1, P2_KEYS[k]); }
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
