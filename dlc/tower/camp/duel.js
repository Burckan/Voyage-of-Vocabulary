// Tower of Cohesion — 2-Player IELTS Duel Arena (same keyboard or classroom smartboard).
// Player 1: A / S / D (left touch pad) · Player 2: J / K / L (right touch pad).
import { TowerDuelMatch, RIVALS, WINS_NEEDED } from './duel-rules.js';

const P1_KEYS = { a: 0, s: 1, d: 2 };
const P1_SOLO_KEYS = { a: 0, s: 1, d: 2, 1: 0, 2: 1, 3: 2 };
const P2_KEYS = { j: 0, k: 1, l: 2 };
const CAMP_SAVE_KEY = 'ielts_tower_camp_v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduced = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (_) { return false; }
};
const KO_STOP = 0.14, KO_DURATION = 0.68;
let towerDuelBg = null, towerDuelBgReady = false;
function ensureTowerDuelBg() {
  if (towerDuelBg) return;
  towerDuelBg = new Image();
  towerDuelBg.decoding = 'async';
  towerDuelBg.onload = () => { towerDuelBgReady = true; };
  towerDuelBg.src = 'art/reunion-citadel.jpg';
}

let active = null;

export function openTowerDuel(host, opts = null) {
  if (active) return active;
  ensureTowerDuelBg();
  const esc = host.esc;
  const conf = Array.isArray(opts) ? { mode: '2p', names: opts } : (opts || {});
  const autoStart = !!(conf.mode || conf.rival);
  let rival = conf.rival || null;
  let names = conf.names || ['Scholar 1', 'Scholar 2'];
  let match = new TowerDuelMatch(host.items(), { names, rival });
  let isSolo = !!match.rival;
  const backTo = document.activeElement;
  const root = document.createElement('div');
  root.id = 'tower-duel';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'IELTS Duel Arena');
  root.innerHTML = `
    <div class="td-top">
      <div class="td-f is-p1">
        <div class="td-fn"><b data-name="0">${esc(match.fighters[0].name)}</b><span class="td-pips" data-pips="0"></span></div>
        <div class="td-hp"><i data-hp="0"></i></div>
        <div class="td-meta"><span data-combo="0"></span><span class="td-ktag" data-ktag="0">${isSolo ? 'A·S·D / 1·2·3' : 'A · S · D'}</span></div>
      </div>
      <div class="td-clock">
        <span data-round>ROUND 1</span>
        <strong data-clock>60</strong>
        <button type="button" class="td-exit" data-leave>Exit</button>
      </div>
      <div class="td-f is-p2">
        <div class="td-fn"><span class="td-pips" data-pips="1"></span><b data-name="1">${esc(match.fighters[1].name)}</b></div>
        <div class="td-hp"><i data-hp="1"></i></div>
        <div class="td-meta"><span class="td-ktag" data-ktag="1">${isSolo ? 'RIVAL AI' : 'J · K · L'}</span><span data-combo="1"></span></div>
      </div>
    </div>

    <div class="td-stage">
      <canvas width="900" height="310" aria-label="Citadel Bridge Duel Arena"></canvas>
      <div class="td-banner" data-banner>ROUND 1 — FIGHT!</div>
    </div>

    <section class="td-qcard" aria-live="polite">
      <p class="td-sent" data-sent></p>
      <div class="td-opts" data-opts></div>
    </section>

    <div class="td-pads" data-pads></div>
    <div class="td-pick-wrap" ${autoStart ? 'hidden' : ''}>
      <div class="td-card td-picker">
        <h2>IELTS Duel Arena</h2>
        <p style="color:var(--soft);margin:0 0 14px">Challenge a Citadel Rival solo or battle 2-player on one keyboard / smartboard.</p>
        <div class="td-mode-grid">
          ${Object.values(RIVALS).map(r => `<button type="button" class="td-mode-btn" data-start-rival="${r.id}">
            <img src="art/npc-${r.portrait}.jpg" alt="" width="44" height="44">
            <span><b>Solo vs ${esc(r.name)}</b><small>Beat the rival’s casting bar · Keys A/S/D or 1/2/3</small></span>
          </button>`).join('')}
          <button type="button" class="td-mode-btn is-2p" data-start-2p>
            <span class="td-2p-badge">2P</span>
            <span><b>2 Players (Keyboard / Smartboard)</b><small>Scholar 1: A / S / D · Scholar 2: J / K / L · Best of 3</small></span>
          </button>
        </div>
        <div class="td-erow"><button type="button" class="td-alt" data-cancel-pick>Back to Lobby</button></div>
      </div>
    </div>
    <div class="td-end" hidden></div>
  `;

  const $ = q => root.querySelector(q);
  const canvas = $('canvas'), ctx = canvas.getContext('2d'), endWrap = $('.td-end'), pickWrap = $('.td-pick-wrap'), padsWrap = $('[data-pads]');
  document.body.appendChild(root);
  document.body.classList.add('run-open');
  const app = document.getElementById('app-root');
  if (app) app.inert = true;

  function renderPads() {
    padsWrap.innerHTML = `<div class="td-pad is-p1" role="group" aria-label="${esc(match.fighters[0].name)} choices">
        ${['A', 'S', 'D'].map((k, i) => `<button type="button" data-p="0" data-c="${i}"><kbd>${k}</kbd><span></span></button>`).join('')}
      </div>
      ${isSolo ? `<div class="td-ai-box" aria-live="polite">
        <img class="td-ai-face" src="art/npc-${match.rival.portrait}.jpg" alt="" width="48" height="48">
        <div class="td-ai-info">
          <div class="td-ai-head"><b>${esc(match.rival.name)}</b><span data-ai-state>Channeling linker…</span></div>
          <div class="td-ai-meter"><i data-ai-bar></i></div>
        </div>
      </div>` : `<div class="td-pad is-p2" role="group" aria-label="${esc(match.fighters[1].name)} choices">
        ${['J', 'K', 'L'].map((k, i) => `<button type="button" data-p="1" data-c="${i}"><kbd>${k}</kbd><span></span></button>`).join('')}
      </div>`}`;
    padsWrap.querySelectorAll('.td-pad button').forEach(b => b.addEventListener('click', () => handlePick(Number(b.dataset.p), Number(b.dataset.c))));
    $('[data-name="0"]').textContent = match.fighters[0].name;
    $('[data-name="1"]').textContent = match.fighters[1].name;
    $('[data-ktag="0"]').textContent = isSolo ? 'A·S·D / 1·2·3' : 'A · S · D';
    $('[data-ktag="1"]').textContent = isSolo ? 'RIVAL AI' : 'J · K · L';
  }

  function startMode(nextRival) {
    rival = nextRival;
    match = new TowerDuelMatch(host.items(), { names, rival });
    isSolo = !!match.rival;
    lastPrompt = null; lastOptions = [];
    clearTimeout(victoryTimer); victoryTimer = 0;
    pauseNext = 0; shake = 0; hitStop = 0; stormTimer = 0;
    clearFinisher();
    resetCamera();
    for (const a of anim) { a.lunge = 0; a.hurt = 0; a.special = 0; a.cast = 0; a.ko = false; }
    sparks.length = 0; floats.length = 0; bolts.length = 0; rings.length = 0;
    embers.length = 0; starbursts.length = 0; lightning.length = 0; confetti.length = 0;
    endWrap.hidden = true;
    pickWrap.hidden = true;
    renderPads();
    syncHud();
    syncPrompt();
    showBanner('ROUND 1 — FIGHT!', 1.4);
  }
  pickWrap.querySelectorAll('[data-start-rival]').forEach(b => b.addEventListener('click', () => startMode(b.dataset.startRival)));
  pickWrap.querySelector('[data-start-2p]').addEventListener('click', () => startMode(null));
  pickWrap.querySelector('[data-cancel-pick]').addEventListener('click', close);

  const tone = (k, n) => host.tone && host.tone(k, n);
  let done = false, raf = 0, last = 0, time = 0, pauseNext = 0, shake = 0, hitStop = 0, bannerTimer = 1.4, stormTimer = 0, victoryTimer = 0;
  let finisher = null;
  function clearFinisher() {
    finisher = null;
    root.classList.remove('is-ko-zoom');
  }
  let lastPrompt = null, lastOptions = [];
  const anim = [
    { baseX: 230, lunge: 0, hurt: 0, special: 0, cast: 0, castColor: '#4cc9ff', ko: false },
    { baseX: 670, lunge: 0, hurt: 0, special: 0, cast: 0, castColor: '#ff5d73', ko: false },
  ];
  const sparks = [], floats = [], bolts = [], rings = [], embers = [], starbursts = [], lightning = [], confetti = [];
  // Spring-damped stage camera tracking attacker/defender momentum (zeroed under prefers-reduced-motion).
  const cam = { x: 0, vx: 0, y: 0, vy: 0, zoom: 1, vzoom: 0, targetX: 0, targetY: 0, targetZoom: 1, focusTimer: 0 };
  const nudgeCamera = (tx, tz = 1, vxKick = 0, hold = 0.72) => {
    if (reduced()) return;
    cam.targetX = clamp(tx, -20, 20);
    cam.targetZoom = clamp(tz, 1, 1.045);
    cam.vx += vxKick;
    cam.focusTimer = Math.max(cam.focusTimer, hold);
  };
  const resetCamera = () => {
    cam.targetX = 0; cam.targetY = 0; cam.targetZoom = 1; cam.focusTimer = 0;
    if (reduced()) { cam.x = 0; cam.vx = 0; cam.y = 0; cam.vy = 0; cam.zoom = 1; cam.vzoom = 0; }
  };
  // Pre-allocated pool of backlit golden cathedral dust & floating arcane firefly bokeh particles.
  const FIREFLY_COUNT = 38;
  const fireflies = Array.from({ length: FIREFLY_COUNT }, (_, idx) => {
    const depth = idx < 20 ? 0.14 + (idx / 20) * 0.34 : 0.56 + ((idx - 20) / 18) * 0.44;
    const fg = depth >= 0.5;
    return {
      x: ((idx * 149.3) % 950) - 25,
      y: fg ? 74 + ((idx * 67) % 218) : 24 + ((idx * 53) % 192),
      vx: ((idx % 2 ? 1 : -1) * (fg ? 9 : 4.5)) + ((idx % 5) - 2) * 1.8,
      vy: -(fg ? 8.5 : 4.2) - (idx % 4) * 2.1,
      r: fg ? 2.4 + (idx % 4) * 1.25 : 1.3 + (idx % 3) * 0.85,
      depth,
      phase: idx * 1.47,
      kind: idx % 3,
    };
  });
  const addSparks = (x, y, color, count = 24) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 210;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: 0.65, max: 0.65, color });
    }
  };
  const addFloat = (x, y, text, color) => floats.push({ x, y, text, color, life: 1.05, max: 1.05 });
  const addRing = (x, y, color, maxR = 72) => rings.push({ x, y, color, r: 10, maxR, life: 0.34, max: 0.34 });
  const addStarburst = (x, y, maxR = 58) => starbursts.push({ x, y, maxR, rot: Math.random() * Math.PI, life: 0.42, max: 0.42 });
  const spawnLightning = () => {
    const startX = 90 + Math.random() * 720;
    const endX = startX + (Math.random() - 0.5) * 180;
    const endY = 125 + Math.random() * 100;
    const segs = 7 + Math.floor(Math.random() * 4);
    const pts = [{ x: startX, y: 0 }];
    for (let k = 1; k <= segs; k++) {
      const p = k / segs;
      const jitter = (1 - Math.abs(p - 0.5) * 1.4) * 34;
      pts.push({
        x: startX + (endX - startX) * p + (Math.random() - 0.5) * jitter,
        y: endY * p + (Math.random() - 0.5) * 8,
      });
    }
    const forks = [];
    const fi = 2 + Math.floor(Math.random() * Math.max(1, segs - 4));
    const fp = pts[fi];
    if (fp) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const f1 = { x: fp.x + dir * (18 + Math.random() * 24), y: fp.y + 18 + Math.random() * 20 };
      const f2 = { x: f1.x + dir * (12 + Math.random() * 22), y: f1.y + 14 + Math.random() * 18 };
      forks.push([fp, f1, f2]);
    }
    const life = 0.2 + Math.random() * 0.14;
    lightning.push({ pts, forks, color: Math.random() < 0.65 ? '#4cc9ff' : '#c084fc', life, max: life });
  };
  const launchConfetti = (count = 76) => {
    if (reduced()) return;
    const palette = ['#ffd166', '#ffe89e', '#4cc9ff', '#8ee2ff', '#5ee6a8', '#fff5cc'];
    const winX = match.winner === 1 ? anim[1].baseX : anim[0].baseX;
    for (let i = 0; i < count; i++) {
      const burst = i < count * 0.45;
      const x = burst ? winX + (Math.random() - 0.5) * 140 : 30 + Math.random() * 840;
      const y = burst ? 176 + (Math.random() - 0.5) * 28 : -12 - Math.random() * 80;
      const vx = burst ? (Math.random() - 0.5) * 240 : (Math.random() - 0.5) * 55;
      const vy = burst ? -(140 + Math.random() * 175) : 35 + Math.random() * 70;
      const life = 3.4 + Math.random() * 2.2;
      confetti.push({
        x, y, vx, vy,
        w: 6 + Math.random() * 5,
        h: 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        flutter: Math.random() * Math.PI * 2,
        color: palette[i % palette.length],
        life, max: life,
      });
    }
  };
  const launchBolt = (fromIdx, toIdx, { special, counter, crit }) => {
    const dir = fromIdx === 0 ? 1 : -1;
    const sx = anim[fromIdx].baseX + dir * 32, ex = anim[toIdx].baseX;
    const boltColor = special || crit ? '#ffd166' : counter ? '#5ee6a8' : fromIdx === 0 ? '#4cc9ff' : '#ff5d73';
    anim[fromIdx].cast = 1;
    anim[fromIdx].castColor = boltColor;
    addSparks(anim[fromIdx].baseX + dir * 114, 168, crit ? '#4cc9ff' : boltColor, special || crit ? 12 : 7);
    const count = special ? 3 : 1;
    for (let k = 0; k < count; k++) {
      bolts.push({
        sx, sy: 186 - k * 10, ex, ey: 176, t: -k * 0.045, dur: 0.17,
        arc: special ? 72 + k * 16 : 52,
        color: boltColor,
        r: special ? 10 : crit ? 9 : 7.5,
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
      const el = $(`[data-combo="${i}"]`);
      const charge = Array.from({ length: 3 }, (_, k) => `<i class="td-cpip${k < f.combo ? ' is-on' : ''}"></i>`).join('');
      const label = f.combo >= 2 ? 'SPECIAL NEXT!' : f.combo === 1 ? '1 HIT' : '';
      el.innerHTML = `<span class="td-charge" aria-label="Special charge ${f.combo} of 3">${charge}</span>${label ? ` <b>${label}</b>` : ''}`;
      el.className = f.combo >= 2 ? 'is-hot' : '';
    }
  }

  function syncPrompt() {
    const p = match.prompt;
    const btns = root.querySelectorAll('.td-pad button');
    if (!p) { btns.forEach(b => { b.disabled = true; }); return; }
    const fresh = p !== lastPrompt;
    if (fresh) {
      lastPrompt = p; lastOptions = p.options.slice();
      // 29.12.2026 – A miss stays counterable until the next prompt, even after lock expires.
      for (const a of anim) a.guardBreak = null;
    }
    $('[data-sent]').innerHTML = esc(p.q.q).replace('________', '<span class="td-gap">___</span>');
    $('[data-opts]').innerHTML = p.options.map((o, i) => `<span><b>${i + 1}</b> ${esc(o)}</span>`).join('');
    btns.forEach(b => {
      const pi = Number(b.dataset.p), ci = Number(b.dataset.c);
      if (fresh) b.classList.remove('is-yes', 'is-no');
      b.disabled = match.fighters[pi].lock > 0 || match.promptTried[pi];
      b.querySelector('span').textContent = p.options[ci];
    });
  }

  function highlightChoices({ rightText = '', wrong = null }) {
    if (wrong && wrong.choice !== undefined) {
      const wb = root.querySelector(`.td-pad button[data-p="${wrong.player}"][data-c="${wrong.choice}"]`);
      if (wb) wb.classList.add('is-no');
    }
    if (rightText) {
      const rightIdx = lastOptions.indexOf(rightText);
      root.querySelectorAll('.td-pad button').forEach(b => {
        const hit = rightIdx >= 0 ? Number(b.dataset.c) === rightIdx : b.querySelector('span')?.textContent === rightText;
        if (hit) b.classList.add('is-yes');
      });
    }
  }

  function applyOutcome(res, picked = null) {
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
      att.lunge = 1; def.hurt = 1;
      if (res.special) att.special = 1;
      const still = reduced();
      hitStop = still ? 0 : res.ko ? KO_STOP : res.special ? 0.085 : res.crit ? 0.07 : 0.055;
      shake = still ? 0 : (res.special ? 16 : res.crit ? 12 : 8);
      launchBolt(res.attacker, res.defender, res);
      addRing(def.baseX, 170, res.special ? '#ffd166' : '#ffffff', res.special ? 105 : 64);
      addSparks(def.baseX, 170, res.special ? '#ffd166' : res.attacker === 0 ? '#4cc9ff' : '#ff5d73', res.special ? 46 : 26);
      addSparks(def.baseX, 206, '#90a4d4', res.special ? 14 : 7);
      if (res.crit) {
        addStarburst(def.baseX, 170, res.special ? 74 : 56);
        addRing(def.baseX, 170, '#4cc9ff', res.special ? 132 : 96);
        addRing(def.baseX, 170, '#ffd166', res.special ? 116 : 78);
        addSparks(def.baseX, 168, '#ffd166', 16);
        addSparks(def.baseX, 168, '#4cc9ff', 16);
      }
      const label = res.special && res.crit ? 'BAND 9 CRIT! '
        : res.special ? 'BAND 9 SPECIAL! '
        : res.crit ? 'QUICK CAST! '
        : res.counter ? 'COUNTER! '
        : '';
      addFloat(def.baseX, 122, `${label}-${res.dmg}`, res.special || res.crit ? '#ffd166' : '#fff');
      tone(res.special ? 'chapter' : 'correct', res.combo);
      if (host.speak && host.label) host.speak(`${host.label(res.q.o[0])}.`);
      const gapEl = $('.td-gap');
      if (gapEl) { gapEl.textContent = res.q.o[0]; gapEl.classList.add('is-filled'); }
      if (res.ko) {
        def.ko = true;
        resetCamera();
        if (!still) {
          finisher = { x: def.baseX, age: 0 };
          root.classList.add('is-ko-zoom');
        }
        tone('victory');
        showBanner(res.matchWinner >= 0 ? `KO! ${match.fighters[res.matchWinner].name.toUpperCase()} WINS!` : `KO! ${match.fighters[res.attacker].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.4);
        if (res.matchWinner >= 0) launchConfetti(56);
        pauseNext = 2.1;
      } else {
        const focusSide = res.defender === 0 ? -1 : 1;
        nudgeCamera(
          focusSide * (res.special ? 18 : res.crit ? 15 : 11),
          res.special ? 1.04 : res.crit ? 1.028 : 1.015,
          focusSide * (res.special ? 82 : 52),
          res.special ? 0.95 : 0.68
        );
        pauseNext = 0.9;
      }
      syncHud(); syncPrompt();
      highlightChoices({ rightText: res.q && res.q.o ? res.q.o[0] : '' });
      if (res.matchWinner >= 0) { clearTimeout(victoryTimer); victoryTimer = setTimeout(showVictory, 1850); }
    } else if (res.type === 'miss') {
      anim[res.player].hurt = 0.45;
      nudgeCamera(res.player === 0 ? -9 : 9, 1.01, (res.player === 0 ? -1 : 1) * 28, 0.45);
      tone('wrong', 0);
      addFloat(anim[res.player].baseX, 126, 'GUARD OPEN!', '#ff8596');
      syncPrompt();
      const ci = picked && picked.player === res.player ? picked.choice : res.choice;
      if (ci !== undefined) highlightChoices({ wrong: { player: res.player, choice: ci } });
    } else if (res.type === 'both-miss') {
      tone('wrong', 0);
      const gapEl = $('.td-gap');
      if (gapEl) { gapEl.textContent = res.right; gapEl.classList.add('is-filled'); }
      showBanner(`Answer: ${res.right}`, 1.2);
      pauseNext = 1.25;
      syncPrompt();
      highlightChoices({ rightText: res.right, wrong: picked });
    }
  }

  function handlePick(player, choice) {
    if (done || pauseNext > 0 || !pickWrap.hidden) return;
    applyOutcome(match.pick(player, choice), { player, choice });
  }

  function showVictory() {
    if (done) return;
    if (!isSolo || match.winner === 0) {
      try {
        const saved = JSON.parse(host.load(CAMP_SAVE_KEY) || '{}') || {};
        saved.duelWins = (saved.duelWins || 0) + 1;
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const cur = saved.daily && saved.daily.day === today ? saved.daily : { day: today, progress: { harvest: 0, chat: 0, zone: 0 }, claimed: false };
        cur.progress = { harvest: 0, chat: 0, ...(cur.progress || {}), zone: 1 };
        saved.daily = cur;
        host.save(CAMP_SAVE_KEY, JSON.stringify(saved));
      } catch (_) {}
    }
    launchConfetti(84);
    const win = match.fighters[match.winner] || match.fighters[0];
    const [a, b] = match.fighters;
    const focus = isSolo ? a : win;
    const acc = focus.attempts > 0 ? Math.round((focus.hits / focus.attempts) * 100) : 0;
    const missedList = match.missed.slice(0, 6);
    const canSpeak = typeof host.speak === 'function';
    endWrap.innerHTML = `<div class="td-card">
      <h2>${esc(win.name)} wins the IELTS Duel!</h2>
      <div class="td-stats" aria-label="${esc(focus.name)} match stats">
        <div class="td-stat"><b>${acc}%</b><span>Accuracy</span></div>
        <div class="td-stat"><b>${focus.crits}</b><span>Quick-Cast Crits</span></div>
        <div class="td-stat"><b>${focus.bestCombo}×</b><span>Best Combo</span></div>
      </div>
      <p>${esc(a.name)}: ${a.wins} rounds · ${a.hits} hits · best ${a.bestCombo}× combo (${a.specials} specials)<br>
      ${esc(b.name)}: ${b.wins} rounds · ${b.hits} hits · best ${b.bestCombo}× combo (${b.specials} specials)</p>
      ${missedList.length ? `<h3>Linkers to review</h3><ul class="td-review">${missedList.map((q, idx) => `<li><b>${esc(q.o[0])}</b> — ${esc(q.q.replace('________', q.o[0]))}${canSpeak ? ` <button type="button" class="td-exit td-hear" data-hear="${idx}" aria-label="Listen to ${esc(q.o[0])} example">Listen</button>` : ''}</li>`).join('')}</ul>` : '<p class="td-perf">Flawless Band 9 accuracy!</p>'}
      <div class="td-erow"><button type="button" class="td-go" data-again>Rematch</button><button type="button" class="td-alt" data-back>Lobby</button></div>
    </div>`;
    endWrap.hidden = false;
    if (canSpeak) {
      endWrap.querySelectorAll('[data-hear]').forEach(btn => {
        btn.addEventListener('click', () => {
          const q = missedList[Number(btn.dataset.hear)];
          if (!q) return;
          const full = q.q.replace('________', q.o[0]);
          host.speak(host.spoken ? host.spoken(q, true) : full, true);
        });
      });
    }
    endWrap.querySelector('[data-again]').addEventListener('click', () => { close(); openTowerDuel(host, { mode: isSolo ? 'solo' : '2p', rival, names }); });
    endWrap.querySelector('[data-back]').addEventListener('click', close);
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

  function drawBloomHalo(x, y, r, inner, mid, ringColor, alpha = 1) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const g = ctx.createRadialGradient(x, y, r * 0.05, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.42, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (ringColor) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = Math.max(1.2, r * 0.055);
      ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFireflies(t, sudden, still, layer, parX = 0) {
    ctx.save();
    ctx.translate(parX, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const f = fireflies[i];
      const isFg = f.depth >= 0.5;
      if ((layer === 1) !== isFg) continue;
      const pulse = still ? 0.72 : 0.38 + 0.62 * Math.sin(t * (isFg ? 2.8 : 1.7) + f.phase);
      // Dust motes brighten subtly as they drift through stained-glass shafts.
      const shaftHit = 0.5 + 0.5 * Math.sin((f.x - 46) / 164 * Math.PI * 2);
      const alpha = (isFg ? 0.34 : 0.22) * pulse + shaftHit * (isFg ? 0.14 : 0.16);
      const r = f.r * (0.85 + pulse * 0.28);
      const outerCol = sudden
        ? (f.kind === 0 ? 'rgba(116,220,255,' : f.kind === 1 ? 'rgba(204,148,255,' : 'rgba(255,222,126,')
        : (f.kind === 0 ? 'rgba(255,216,118,' : f.kind === 1 ? 'rgba(120,224,255,' : 'rgba(214,166,255,');
      const coreCol = f.kind === 0 ? 'rgba(255,250,214,' : 'rgba(232,250,255,';
      ctx.fillStyle = `${outerCol}${(alpha * 0.38).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `${coreCol}${(alpha * 0.92).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.68, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawCitadel(t, parX = 0) {
    ctx.save();
    ctx.translate(parX, 0);
    // The distant stained glass drifts more slowly than the near crystal pinnacles.
    const drift = Math.sin(t * 0.22) * 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      const x = 46 + k * 164 + drift;
      const slope = -0.45 + Math.sin(t * 0.29 + k) * 0.16;
      const breathe = 0.8 + 0.2 * Math.sin(t * 0.72 + k * 1.1);
      ctx.save(); ctx.transform(1, 0, slope, 1, x, -20);
      const light = ctx.createLinearGradient(-76, 0, 78, 0);
      light.addColorStop(0, 'rgba(0,0,0,0)');
      light.addColorStop(0.24, `rgba(155,108,255,${(0.18 * breathe).toFixed(3)})`);
      light.addColorStop(0.36, `rgba(255,214,132,${(0.22 * breathe).toFixed(3)})`);
      light.addColorStop(0.5, `rgba(255,244,202,${(0.12 * breathe).toFixed(3)})`);
      light.addColorStop(0.68, `rgba(74,228,255,${(0.19 * breathe).toFixed(3)})`);
      light.addColorStop(1, 'rgba(0,0,0,0)');
      facet(light, -48, -12, 48, -12, 114, 256, -114, 256);
      ctx.restore();
    }
    // Central warm golden rose-window key beam descending between the spires.
    const centerRay = ctx.createLinearGradient(450, 0, 450, 260);
    centerRay.addColorStop(0, match.suddenDeath ? 'rgba(104,218,255,0.22)' : 'rgba(255,222,138,0.24)');
    centerRay.addColorStop(1, 'rgba(255,222,138,0)');
    facet(centerRay, 405, -24, 495, -24, 620, 260, 280, 260);
    ctx.restore();
    const haze = ctx.createLinearGradient(0, 74, 0, 326);
    haze.addColorStop(0, 'transparent'); haze.addColorStop(0.61, '#7a6ce88f'); haze.addColorStop(1, '#16123d');
    ctx.fillStyle = haze; ctx.fillRect(-64, 74, 1028, 264);
    const spires = [24, 79, 126, 330, 373, 534, 571, 774, 815, 870];
    for (let k = 0; k < spires.length; k++) {
      const depth = k % 3, size = 0.38 + depth * 0.19;
      const x = spires[k] + drift * (0.5 + depth * 0.5);
      const y = 118 + k * 47 % 76 + Math.sin(t * 0.78 + k) * (3 + depth);
      ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
      ctx.globalAlpha = 0.26 + depth * 0.09;
      facet('#171f54', -19, -12, 19, -12, 14, 35, 0, 74, -14, 38);
      facet('#5c77bd', -19, -12, 0, -12, 0, 74, -14, 38);
      facet('#79e7ff', -25, -9, 0, -89, 25, -9, 0, 1);
      facet('#8454dc', 0, -89, 25, -9, 0, 1);
      facet('#daeaff', -25, -9, 0, -89, -8, -13);
      ctx.fillStyle = '#9ae2ff'; ctx.fillRect(-7, 9, 4, 15); ctx.fillRect(4, 9, 4, 15);
      ctx.restore();
    }
    ctx.translate(450, 88);
    ctx.globalAlpha = 0.76;
    glow(0, 0, 112, match.suddenDeath ? '#4cc9ff91' : '#ffb96069');
    facet('#15214e', -36, 14, 36, 14, 36, 139, 0, 201, -36, 139);
    facet('#2f437c', -36, 14, 0, 18, 0, 201, -36, 139);
    for (const dir of [-1, 1]) {
      ctx.save(); ctx.scale(dir, 1);
      facet('#3b4c92', 28, 42, 63, 42, 63, 122, 28, 156);
      facet('#1f2864', 46, 42, 63, 42, 63, 122, 46, 140);
      facet('#64cbf4', 24, 42, 46, -9, 68, 42);
      facet('#8067d8', 46, -9, 68, 42, 46, 47);
      facet('#ffd166', 0, -53, 41, 15, 0, 20);
      facet(dir > 0 ? '#c37a48' : '#ffe89e', 0, -53, 19, 14, 0, 20);
      facet('#e8b77f', 0, 87, 31, 79, 31, 82, 0, 91);
      facet('#63649c', 0, 159, 31, 95, 0, 201);
      for (let j = 0; j < 3; j++) {
        const x = 8 + j * 18, y = j === 2 ? 59 : 29 + j * 9;
        glow(x, y + 16, 27, '#81d4ff84');
        facet(j === 1 ? '#d6b3ff' : '#80ddff', x - 4, y + 9, x, y, x + 4, y + 9, x + 4, y + 36, x - 4, y + 36);
        ctx.fillStyle = '#383b79'; ctx.fillRect(x - 4, y + 18, 8, 2);
      }
      ctx.restore();
    }
    facet('#fff4be', 0, -65, 4, -52, 0, -40, -4, -52);
    glow(0, -52, 19, '#ffe487bc');
    drawBloomHalo(0, -52, 30, 'rgba(255,250,218,0.68)', 'rgba(255,212,102,0.28)', 'rgba(255,238,166,0.34)', 0.85);
    ctx.restore();
  }

  function drawBridges() {
    for (const dir of [1, -1]) {
      ctx.save();
      if (dir < 0) { ctx.translate(900, 0); ctx.scale(-1, 1); }
      const glass = ctx.createLinearGradient(0, 220, 0, 281);
      glass.addColorStop(0, '#44528f'); glass.addColorStop(0.24, '#1d275a'); glass.addColorStop(1, '#0c1235');
      facet('#0f1436', -56, 278, 405, 278, 399, 292, 346, 336, -56, 336);
      facet('#343874', 267, 280, 402, 280, 349, 308);
      facet(glass, -56, 223, 370, 223, 405, 280, -56, 280);
      // Subtle wet-obsidian specular sheen & stained-glass reflections across the flagstones.
      const sheen = ctx.createLinearGradient(120, 223, 360, 280);
      sheen.addColorStop(0, 'rgba(130,192,255,0.04)');
      sheen.addColorStop(0.5, 'rgba(255,222,148,0.1)');
      sheen.addColorStop(1, 'rgba(154,116,255,0.06)');
      facet(sheen, -56, 223, 370, 223, 405, 280, -56, 280);
      ctx.strokeStyle = '#94afff47'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let j = -1; j < 8; j++) {
        const x = j * 52;
        ctx.moveTo(x, 223); ctx.lineTo(x + (x - 230) * 0.26, 280);
      }
      ctx.moveTo(-56, 242); ctx.lineTo(381, 242); ctx.moveTo(-56, 261); ctx.lineTo(393, 261); ctx.stroke();
      ctx.strokeStyle = '#ffc666'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-56, 223); ctx.lineTo(370, 223); ctx.lineTo(405, 280); ctx.lineTo(-56, 280); ctx.stroke();
      ctx.fillStyle = dir > 0 ? '#58cdff' : '#ff8098';
      ctx.fillRect(-56, 285, 448, 2);
      for (let x = 38; x < 348; x += 91) {
        facet('#243263', x - 29, 290, x + 29, 290, x, 324);
        facet('#d4b675', x - 5, 295, x, 290, x + 5, 295, x, 303);
      }
      ctx.restore();
    }
  }

  function drawBridgeReflection(x, y, dir, i, f, armed, t, still) {
    // Grounded Contact-AO shadow + clipped vertical mirror reflection on the wet obsidian bridge deck.
    ctx.save();
    ctx.beginPath();
    if (dir > 0) {
      ctx.moveTo(-56, 223); ctx.lineTo(370, 223); ctx.lineTo(405, 280); ctx.lineTo(-56, 280);
    } else {
      ctx.moveTo(956, 223); ctx.lineTo(530, 223); ctx.lineTo(495, 280); ctx.lineTo(956, 280);
    }
    ctx.closePath();
    ctx.clip();

    // Soft radial Contact-AO shadow grounding the Scholar & parapet on the obsidian stone.
    const ao = ctx.createRadialGradient(x, 245, 8, x, 245, 78);
    ao.addColorStop(0, 'rgba(3,5,18,0.82)');
    ao.addColorStop(0.55, 'rgba(4,7,24,0.46)');
    ao.addColorStop(1, 'rgba(4,7,24,0)');
    ctx.save(); ctx.translate(x, 245); ctx.scale(1, 0.24);
    ctx.fillStyle = ao;
    ctx.beginPath(); ctx.arc(0, 0, 78, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(2,4,14,0.78)';
    ctx.beginPath(); ctx.ellipse(0, 0, 52, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Crisp subtle inverted vertical mirror reflection of robes, glowing staff, hex ward & spell bursts.
    const robeTint = f.hurt > 0.5 ? '#ffffff' : (i ? '#d63859' : '#2789d3');
    const cloakTint = i ? '#584499' : '#ffd166';
    const wardTint = i ? '#ff879e' : '#75e6ff';
    const staffTint = f.cast > 0.02 ? f.castColor : armed ? '#ffd166' : '#4cc9ff';
    const bobLift = Math.max(0, 198 - y);
    ctx.save();
    ctx.translate(x, 247 + bobLift * 0.35);
    ctx.scale(1, -0.45);
    ctx.globalAlpha = f.ko ? 0.14 : 0.26;

    // Mirrored Band-9 Special armed golden aura
    if (armed && !f.ko) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + i);
      glow(0, -18, 62 + pulse * 10, 'rgba(255,214,102,0.52)');
    }
    // Mirrored hexagonal arcane ward
    if (!f.ko) {
      ctx.save();
      ctx.translate(0, -16);
      if (f.guardBreak == null) {
        ctx.strokeStyle = wardTint; ctx.lineWidth = 2.4;
        hexagon(70); ctx.stroke();
      } else {
        ctx.strokeStyle = '#ff766f'; ctx.lineWidth = 2.2;
        hexagon(64); ctx.stroke();
      }
      ctx.restore();
    }
    // Mirrored parapet rim + scholar cloak, robe & mortarboard silhouette
    ctx.fillStyle = '#202a59';
    ctx.beginPath(); ctx.roundRect(-50, 22, 100, 22, 5); ctx.fill();
    ctx.fillStyle = cloakTint;
    ctx.beginPath(); ctx.moveTo(-dir * 16, -20); ctx.lineTo(-dir * 40, -2); ctx.lineTo(-dir * 18, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = robeTint;
    ctx.beginPath(); ctx.roundRect(-20, -24, 40, 48, 12); ctx.fill();
    ctx.fillStyle = '#e8c4a2';
    ctx.beginPath(); ctx.arc(0, -40, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#182154';
    ctx.beginPath(); ctx.roundRect(-22, -59, 44, 11, 4); ctx.fill();
    // Mirrored staff crystal & cast/special spell burst
    const tipX = dir * (32 + f.lunge * 12), tipY = -22 - f.lunge * 10;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(dir * 16, -10); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.globalAlpha = f.ko ? 0.16 : (0.55 + f.cast * 0.4);
    glow(tipX, tipY, 24 + f.cast * 26, staffTint);
    if (f.special > 0 && !still) {
      const w = (1 - f.special) * 380 + 48;
      const g = ctx.createLinearGradient(0, 0, dir * w, 0);
      g.addColorStop(0, 'rgba(255,209,102,0.85)'); g.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(dir > 0 ? 18 : -18 - w, -26, w, 40, 20); ctx.fill();
    }
    ctx.restore();

    // Reflected spell bursts (impact shockwaves, crits & hit flashes) glistening on the wet obsidian stone.
    if (!still) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (f.hurt > 0.04) {
        ctx.globalAlpha = clamp(f.hurt, 0, 1) * 0.42;
        glow(x, 250, 68, i === 0 ? '#7ad8ff' : '#ff8aa0');
      }
      for (const rg of rings) {
        if (Math.abs(rg.x - x) > 140) continue;
        const a = clamp(rg.life / rg.max, 0, 1);
        ctx.globalAlpha = a * 0.34;
        ctx.strokeStyle = rg.color; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.ellipse(rg.x, 254, rg.r * 0.9, rg.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (const sb of starbursts) {
        if (Math.abs(sb.x - x) > 140) continue;
        const k = clamp(sb.life / sb.max, 0, 1);
        ctx.globalAlpha = k * 0.48;
        glow(sb.x, 254, sb.maxR * 0.95, '#ffe082');
      }
      ctx.restore();
    }

    // Wet-obsidian stone glaze & specular micro-lines softening the reflection downward.
    const glaze = ctx.createLinearGradient(0, 245, 0, 280);
    glaze.addColorStop(0, 'rgba(12,18,52,0)');
    glaze.addColorStop(0.7, 'rgba(12,18,52,0.38)');
    glaze.addColorStop(1, 'rgba(10,14,42,0.72)');
    ctx.fillStyle = glaze;
    ctx.fillRect(x - 95, 245, 190, 36);
    ctx.restore();
  }

  function drawSigil(x, dir, armed, f, t, still) {
    ctx.save(); ctx.translate(x, 249);
    const tint = armed ? '#ffd166' : dir > 0 ? '#54daff' : '#ff8298';
    ctx.save(); ctx.scale(1, 0.23);
    glow(0, 0, 123, tint + 'bd');
    ctx.strokeStyle = tint; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 88, 0, 2 * Math.PI); ctx.stroke();
    ctx.rotate(t * dir * 0.36);
    for (let k = 0; k < 12; k++) {
      ctx.rotate(Math.PI / 6);
      facet('#fff5d4bc', 89, 0, 98, -4, 112, 0, 98, 4);
    }
    ctx.restore();
    for (let k = 0; k < 7; k++) {
      const shine = Math.sin(t * 3 + k * 1.8);
      ctx.fillStyle = k % 2 ? tint + '73' : '#edfaff88';
      ctx.fillRect(-39 + 11 * shine, k * 4.1, 83 - k * 6, 1.4);
    }
    if (f.cast && !still) {
      ctx.globalAlpha = f.cast;
      glow(dir * 42, 0, 43, f.castColor);
    }
    ctx.restore();
  }

  function drawRunes(x, t) {
    ctx.save(); ctx.translate(x, 242);
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff3ac'; ctx.lineJoin = 'round';
    for (let k = 0; k < 10; k++) {
      const p = (t * (0.32 + k % 3 * 0.05) + k * 0.618) % 1;
      const rx = (k % 2 ? 1 : -1) * (64 + k * 17 % 51) + Math.sin(t * 1.7 + k) * 8;
      const ry = -p * 159;
      const alpha = Math.sin(p * Math.PI);
      ctx.globalAlpha = alpha;
      glow(rx, ry, 16, '#ffab1ab8');
      drawBloomHalo(rx, ry, 19, 'rgba(255,248,200,0.52)', 'rgba(255,196,62,0.22)', 'rgba(255,232,140,0.42)', alpha * 0.85);
      ctx.beginPath(); ctx.moveTo(rx, ry - 8); ctx.lineTo(rx, ry + 8);
      ctx.moveTo(rx - 5, ry - 5); ctx.lineTo(rx, ry + 1); ctx.lineTo(rx + 5, ry - 5);
      if (k % 3 === 0) { ctx.lineTo(rx, ry - 9); ctx.lineTo(rx - 5, ry - 5); }
      if (k % 3 === 1) { ctx.moveTo(rx - 4, ry + 6); ctx.lineTo(rx + 4, ry + 2); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function hexagon(r) {
    const w = r * Math.sqrt(3) / 2;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(w, -r / 2); ctx.lineTo(w, r / 2);
    ctx.lineTo(0, r); ctx.lineTo(-w, r / 2); ctx.lineTo(-w, -r / 2); ctx.closePath();
  }

  function drawWard(f, i, t, still) {
    const tint = i ? '#ff879e' : '#75e6ff';
    ctx.save(); ctx.translate(0, -16);
    if (f.guardBreak == null) {
      const shine = Math.sin(t * 2.8 + i);
      const prism = ctx.createLinearGradient(-66, -60, 66, 60);
      prism.addColorStop(0, tint + '50'); prism.addColorStop(0.51 + shine * 0.25, '#acdaff05'); prism.addColorStop(1, tint + '66');
      hexagon(72);
      ctx.fillStyle = prism; ctx.fill();
      ctx.strokeStyle = tint; ctx.lineWidth = 2; ctx.globalAlpha = 0.66 + shine * 0.14; ctx.stroke();
      ctx.strokeStyle = '#daffff88'; ctx.lineWidth = 1.2; hexagon(66); ctx.stroke();
      for (let k = 0; k < 6; k++) {
        facet(k % 2 ? tint + '66' : '#edffff77', 0, -72, 62, -36, 38, -39);
        facet('#fff', 0, -78, 4, -72, 0, -66, -4, -72);
        ctx.rotate(Math.PI / 3);
      }
    } else {
      const p = still ? 1 : Math.min(1, (time - f.guardBreak) / 0.62);
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        facet('#ff766f', 0, -72, 13, -65, 0, -68, -13, -65);
        if (p >= 1) continue;
        for (let j = -1; j <= 1; j++) {
          ctx.save();
          ctx.globalAlpha = 1 - p * p;
          ctx.translate(j * (21 + 29 * p), -65 - p * (67 + (k * 17 + j * 23 + 48) % 54));
          ctx.rotate((k % 2 ? -1 : 1) * (p * 5 + j * 0.45));
          glow(0, 0, 19, tint + 'b0');
          facet(tint, -7, -7, 9, -12, 3, 12);
          facet('#efffff', -7, -7, 9, -12, 0, -3);
          facet('#b69aff', 0, -3, 9, -12, 3, 12);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  function drawShockwave({ x, age }) {
    const p = age / KO_DURATION, radius = 54 + 173 * (1 - (1 - p) ** 2);
    ctx.save(); ctx.translate(x, 178);
    ctx.globalAlpha = 1 - p;
    glow(0, 0, radius + 84, '#83eaffec');
    const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    flash.addColorStop(0, '#fff'); flash.addColorStop(0.58, '#b784ff40');
    flash.addColorStop(0.92, '#82edff99'); flash.addColorStop(1, '#edfaff');
    ctx.fillStyle = flash; ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(p * 0.75); ctx.strokeStyle = '#cefaff'; ctx.lineWidth = 2.6;
    hexagon(radius * 1.16); ctx.stroke();
    ctx.strokeStyle = '#ffe48b'; hexagon(radius * 0.88); ctx.stroke();
    for (let k = 0; k < 6; k++) {
      facet('#fff8da', 0, -radius - 46, 6, -radius - 9, 0, -radius + 32, -6, -radius - 9);
      ctx.rotate(Math.PI / 3);
    }
    ctx.restore();
  }

  function drawFighter(f, i, t, still) {
    const dir = i === 0 ? 1 : -1;
    const hp = match.fighters[i].hp;
    const armed = !f.ko && match.fighters[i].combo >= 2;
    const dmg = hp <= 35 ? 2 : hp <= 65 ? 1 : 0;
    const x = f.baseX + dir * f.lunge * 84 - dir * f.hurt * 24;
    const fall = finisher ? clamp((finisher.age - KO_STOP) / 0.34, 0, 1) : 1;
    const y = 198 + (f.ko ? 36 * fall : Math.sin(t * 5 + i * 2) * 4);
    drawBridgeReflection(x, y, dir, i, f, armed, t, still);
    drawSigil(x, dir, armed, f, t, still);
    if (armed && !still) drawRunes(x, t);
    ctx.save(); ctx.translate(x, y);
    if (f.ko) ctx.rotate(-dir * 1.25 * fall);
    else if (dmg) ctx.rotate(-dir * dmg * 0.04);
    if (!f.ko) drawWard(f, i, t, still);
    // Pulsing golden Band-9 Special Armed aura with additive bloom ring
    if (armed) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 7.5 + i);
      const auraR = 56 + pulse * 10;
      const ag = ctx.createRadialGradient(0, -18, 10, 0, -18, auraR);
      ag.addColorStop(0, `rgba(255,232,138,${(0.36 + pulse * 0.18).toFixed(2)})`);
      ag.addColorStop(0.55, `rgba(255,209,102,${(0.2 + pulse * 0.12).toFixed(2)})`);
      ag.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(0, -18, auraR, 0, Math.PI * 2); ctx.fill();
      drawBloomHalo(0, -16, 62 + pulse * 12, 'rgba(255,248,204,0.34)', 'rgba(255,204,72,0.18)', `rgba(255,236,148,${(0.4 + pulse * 0.24).toFixed(3)})`, 0.92);
      ctx.strokeStyle = `rgba(255,220,115,${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.5 + pulse * 1.3;
      ctx.beginPath(); ctx.arc(0, -16, 47 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      for (let k = 0; k < 3; k++) {
        const ang = t * 3.4 * dir + k * (Math.PI * 2 / 3);
        ctx.beginPath(); ctx.arc(Math.cos(ang) * (47 + pulse * 4), -16 + Math.sin(ang) * (47 + pulse * 4), 3 + pulse * 1.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Stone rune parapet with progressive siege fractures
    ctx.fillStyle = '#334078'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-52, 22, 104, 24, 6); ctx.fill(); ctx.stroke();
    facet('#617ec0', -51, 27, -45, 22, 45, 22, 51, 27, 40, 32, -40, 32);
    facet('#15183e', -49, 32, -40, 34, 40, 34, 49, 32, 40, 45, -40, 45);
    facet('#ffd166', -8, 36, 0, 27, 8, 36, 0, 45);
    facet(armed ? '#fff7bf' : i ? '#d83469' : '#26afed', -5, 36, 0, 30, 5, 36, 0, 42);
    if (dmg >= 1) {
      ctx.strokeStyle = '#0a0f2c'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(dir * 16, 22); ctx.lineTo(dir * 26, 33); ctx.lineTo(dir * 14, 44); ctx.stroke();
    }
    if (dmg >= 2) {
      ctx.strokeStyle = '#ff8596'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-dir * 22, 23); ctx.lineTo(-dir * 10, 35); ctx.lineTo(-dir * 20, 45); ctx.stroke();
    }
    if (f.special > 0) {
      const w = (1 - f.special) * 410 + 48;
      const g = ctx.createLinearGradient(0, 0, dir * w, 0);
      g.addColorStop(0, 'rgba(255,209,102,.95)'); g.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(dir > 0 ? 18 : -18 - w, -26, w, 40, 20); ctx.fill();
      drawBloomHalo(dir * 30, -6, 52 + (1 - f.special) * 28, 'rgba(255,252,224,0.68)', 'rgba(255,204,82,0.34)', 'rgba(255,236,156,0.58)', clamp(f.special * 1.4, 0, 1));
    }
    // Flowing embroidered cloak + glowing fountain-quill staff
    const capeWave = Math.sin(t * 7 + i) * 5;
    ctx.fillStyle = i === 0 ? '#ffd166' : '#3a2c6b';
    ctx.beginPath(); ctx.moveTo(-dir * 16, -20); ctx.quadraticCurveTo(-dir * 35, -14 + capeWave, -dir * 42, -2 + capeWave); ctx.lineTo(-dir * 18, -6); ctx.closePath(); ctx.fill();
    const robe = ctx.createLinearGradient(-dir * 19, 0, dir * 19, 0);
    robe.addColorStop(0, i ? '#761c48' : '#15407e'); robe.addColorStop(0.65, i ? '#d63859' : '#2789d3');
    robe.addColorStop(1, i ? '#ff7d80' : '#63caff');
    ctx.fillStyle = f.hurt > 0.5 ? '#fff' : robe;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-20, -24, 40, 48, 12); ctx.fill(); ctx.stroke();
    facet('#171f4c', -14, -21, 14, -21, 0, 1);
    facet('#ffda7e', -10, -22, 10, -22, 0, -5);
    facet('#ffffe2', 0, -9, 4, -4, 0, 1, -4, -4);
    ctx.fillStyle = '#ffda7e'; ctx.fillRect(-19, 10, 38, 3);
    const tipX = dir * (32 + f.lunge * 12), tipY = -22 - f.lunge * 10;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dir * 16, -10); ctx.lineTo(dir * (30 + f.lunge * 12), -20 - f.lunge * 10); ctx.stroke();
    // Radiant additive bloom halo on staff crystal.
    const crystalPulse = 0.85 + 0.15 * Math.sin(t * 5.6 + i * 2);
    const crystalMid = f.cast > 0.02 ? 'rgba(255,232,140,0.44)' : armed ? 'rgba(255,206,82,0.36)' : 'rgba(76,201,255,0.34)';
    const crystalRing = f.cast > 0.02 ? 'rgba(255,250,214,0.62)' : armed ? 'rgba(255,234,148,0.5)' : 'rgba(148,236,255,0.42)';
    drawBloomHalo(tipX, tipY, (armed ? 24 : 18) + f.cast * 20, 'rgba(255,255,244,0.72)', crystalMid, crystalRing, 0.86 * crystalPulse);
    ctx.fillStyle = f.cast > 0.02 ? '#fff' : armed ? '#ffd166' : '#4cc9ff';
    ctx.beginPath(); ctx.arc(tipX, tipY, 5 + f.cast * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5d2b0'; ctx.beginPath(); ctx.arc(0, -40, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#141a45';
    ctx.beginPath(); ctx.arc(dir * 5, -41, 2.2, 0, Math.PI * 2); ctx.arc(dir * 11, -41, 2.2, 0, Math.PI * 2); ctx.fill();
    if (i === 1 && match.rival && match.rival.portrait === 'beatrice') {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(dir * 5, -41, 4.2, 0, Math.PI * 2); ctx.arc(dir * 11, -41, 4.2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#141a45'; ctx.beginPath(); ctx.roundRect(-22, -59, 44, 11, 4); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(dir * 14, -52, 4, 14);
    // Warm-key cathedral rim light on inner-facing edge + cool-shadow arcane rim on outer silhouette.
    ctx.strokeStyle = 'rgba(255,232,164,0.68)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, -40, 16.5, dir > 0 ? -0.85 : Math.PI - 0.65, dir > 0 ? 0.65 : Math.PI + 0.85); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dir * 19.5, -18); ctx.lineTo(dir * 19.5, 19); ctx.stroke();
    ctx.strokeStyle = 'rgba(116,184,255,0.42)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-dir * 19.5, -18); ctx.lineTo(-dir * 19.5, 19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-dir * 51, 25); ctx.lineTo(-dir * 51, 44); ctx.stroke();
    if (f.lunge > 0.15) {
      ctx.strokeStyle = f.special > 0 ? '#ffd166' : '#4cc9ff'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(dir * 26, -12, 34, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
    }
    if (f.cast > 0.02) {
      const k = f.cast;
      const fr = (f.special > 0 ? 44 : 30) * (0.55 + 0.55 * (1 - k));
      ctx.save(); ctx.translate(tipX, tipY); ctx.globalAlpha = k;
      const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, fr);
      fg.addColorStop(0, 'rgba(255,255,255,0.95)');
      fg.addColorStop(0.4, f.castColor);
      fg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, fr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * k;
      const ray = (f.special > 0 ? 34 : 22) * k;
      ctx.beginPath();
      ctx.moveTo(-ray, 0); ctx.lineTo(ray, 0);
      ctx.moveTo(0, -ray); ctx.lineTo(0, ray);
      ctx.moveTo(-ray * 0.6, -ray * 0.6); ctx.lineTo(ray * 0.6, ray * 0.6);
      ctx.moveTo(-ray * 0.6, ray * 0.6); ctx.lineTo(ray * 0.6, -ray * 0.6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawArena() {
    const isReduced = reduced(), t = isReduced ? 0 : time;
    const dpr = Math.ceil(clamp(window.devicePixelRatio || 1, 1, 2) * 2) / 2;
    if (canvas.width !== 900 * dpr) {
      canvas.width = 900 * dpr;
      canvas.height = 310 * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    const activeCamX = isReduced || finisher ? 0 : cam.x;
    const activeCamY = isReduced || finisher ? 0 : cam.y;
    const activeCamZoom = isReduced || finisher ? 1 : cam.zoom;
    if (finisher && !isReduced) {
      const { x, age } = finisher;
      const phase = age < KO_STOP ? age / KO_STOP : (KO_DURATION - age) / (KO_DURATION - KO_STOP);
      const zoom = 1 + 0.13 * Math.sin(phase * Math.PI / 2) ** 2;
      ctx.translate(x, 182); ctx.scale(zoom, zoom); ctx.translate(-x, -182);
    } else if (!isReduced && (activeCamZoom > 1.0005 || Math.abs(activeCamX) > 0.05 || Math.abs(activeCamY) > 0.05)) {
      ctx.translate(450, 155);
      ctx.scale(activeCamZoom, activeCamZoom);
      ctx.translate(-450 - activeCamX, -155 - activeCamY);
    }
    if (!isReduced && shake > 0.2 && !(finisher && hitStop > 0)) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const bgParX = activeCamX * 0.52;
    const fgParX = -activeCamX * 0.28;
    const sky = ctx.createLinearGradient(0, -32, 0, 342);
    sky.addColorStop(0, '#0a0f2c'); sky.addColorStop(0.65, '#1d2b64'); sky.addColorStop(1, '#362e66');
    ctx.fillStyle = sky; ctx.fillRect(-56, -32, 1012, 374);
    if (towerDuelBgReady) {
      ctx.save(); ctx.globalAlpha = 0.28;
      ctx.drawImage(towerDuelBg, -48 + bgParX * 0.6, -58, 996, 560);
      ctx.restore();
      const veil = ctx.createLinearGradient(0, -32, 0, 342);
      veil.addColorStop(0, 'rgba(10,15,44,.6)'); veil.addColorStop(1, 'rgba(20,27,72,.52)');
      ctx.fillStyle = veil; ctx.fillRect(-56, -32, 1012, 374);
    }
    if (match.suddenDeath) {
      const pulse = isReduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.2);
      const stormVeil = ctx.createLinearGradient(0, -32, 0, 236);
      stormVeil.addColorStop(0, `rgba(42,16,96,${(0.42 + pulse * 0.12).toFixed(2)})`);
      stormVeil.addColorStop(0.55, `rgba(44,126,196,${(0.18 + pulse * 0.08).toFixed(2)})`);
      stormVeil.addColorStop(1, 'rgba(18,16,58,0)');
      ctx.fillStyle = stormVeil;
      ctx.fillRect(-56, -32, 1012, 268);
      // Charged arcane storm mist clouds drifting across the upper sky
      for (let m = 0; m < 4; m++) {
        const drift = isReduced ? 0 : Math.sin(time * (0.55 + m * 0.14) + m * 1.9) * 54;
        const mx = 140 + m * 210 + drift;
        const my = 46 + (m % 2) * 34;
        const mr = 145 + (m % 2) * 30;
        const mg = ctx.createRadialGradient(mx, my, 12, mx, my, mr);
        mg.addColorStop(0, m % 2 === 0 ? 'rgba(76,201,255,0.2)' : 'rgba(192,132,252,0.18)');
        mg.addColorStop(1, 'rgba(76,201,255,0)');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      }
      if (!isReduced && lightning.length) {
        const peak = Math.max(...lightning.map(b => clamp(b.life / b.max, 0, 1)));
        ctx.fillStyle = `rgba(130,224,255,${(peak * 0.14).toFixed(3)})`;
        ctx.fillRect(-56, -32, 1012, 268);
      }
    }
    ctx.fillStyle = 'rgba(255,244,210,.78)';
    for (let i = 0; i < 28; i++) ctx.fillRect((i * 113) % 880 + 10 + bgParX * 0.7, 12 + (i * 37) % 135, 2.2, 2.2);
    drawCitadel(t, bgParX);
    drawFireflies(t, !!match.suddenDeath, isReduced, 0, bgParX * 0.45);
    if (match.suddenDeath && !isReduced && lightning.length) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const arc of lightning) {
        const a = clamp(arc.life / arc.max, 0, 1);
        const trace = pts => {
          ctx.beginPath();
          pts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
          ctx.stroke();
        };
        ctx.globalAlpha = a * 0.65;
        ctx.strokeStyle = arc.color; ctx.lineWidth = 6 * a;
        trace(arc.pts);
        for (const fk of arc.forks) { ctx.lineWidth = 3.6 * a; trace(fk); }
        ctx.globalAlpha = a * 0.95;
        ctx.strokeStyle = '#eefcff'; ctx.lineWidth = 2 * a;
        trace(arc.pts);
        for (const fk of arc.forks) { ctx.lineWidth = 1.3 * a; trace(fk); }
      }
      ctx.restore();
    }
    drawBridges();
    if (finisher && !isReduced) drawShockwave(finisher);
    for (const em of embers) {
      ctx.globalAlpha = clamp(em.life / em.max, 0, 1) * 0.65;
      ctx.fillStyle = em.color;
      ctx.beginPath(); ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawFighter(anim[0], 0, t, isReduced); drawFighter(anim[1], 1, t, isReduced);
    for (const b of bolts) {
      if (b.t < 0) continue;
      const p = clamp(b.t / b.dur, 0, 1);
      const px = b.sx + (b.ex - b.sx) * p;
      const py = b.sy + (b.ey - b.sy) * p - Math.sin(p * Math.PI) * b.arc;
      drawBloomHalo(px, py, b.r * 3.2, 'rgba(255,255,255,0.65)', b.color + '55', b.color + '88', 0.88);
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(px, py, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(px, py, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    for (const rg of rings) {
      const a = clamp(rg.life / rg.max, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.45;
      ctx.strokeStyle = rg.color; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a * 0.95;
      ctx.strokeStyle = '#fffef2'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = a;
      ctx.strokeStyle = rg.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const sb of starbursts) {
      const k = clamp(sb.life / sb.max, 0, 1);
      const r = sb.maxR * (0.42 + 0.68 * (1 - k));
      drawBloomHalo(sb.x, sb.y, r * 1.15, 'rgba(255,254,232,0.58)', 'rgba(255,209,102,0.28)', 'rgba(116,224,255,0.52)', k);
      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.rot + (1 - k) * 0.45);
      ctx.globalAlpha = k;
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.65);
      core.addColorStop(0, 'rgba(255,255,255,0.95)');
      core.addColorStop(0.45, 'rgba(255,209,102,0.75)');
      core.addColorStop(1, 'rgba(76,201,255,0)');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2); ctx.fill();
      const rays = 12;
      ctx.lineCap = 'round';
      for (let rIdx = 0; rIdx < rays; rIdx++) {
        const ang = (rIdx * Math.PI * 2) / rays;
        const len = r * (rIdx % 2 === 0 ? 1 : 0.68);
        ctx.strokeStyle = rIdx % 2 === 0 ? '#ffd166' : '#4cc9ff';
        ctx.lineWidth = (rIdx % 2 === 0 ? 3.5 : 2.4) * k;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (r * 0.16), Math.sin(ang) * (r * 0.16));
        ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) { ctx.globalAlpha = clamp(s.life / s.max, 0, 1); ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    // Foreground backlit golden dust & floating arcane firefly bokeh particles.
    drawFireflies(t, !!match.suddenDeath, isReduced, 1, fgParX);
    for (const c of confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = clamp(c.life / Math.min(0.85, c.max), 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h * (0.42 + 0.58 * Math.abs(Math.cos(c.rot * 1.4))));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const fl of floats) {
      ctx.globalAlpha = clamp(fl.life / fl.max, 0, 1);
      ctx.font = '800 22px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,15,44,.82)';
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
    // Update spring-damped stage camera & pre-allocated floating arcane fireflies.
    if (reduced()) {
      resetCamera();
    } else {
      if (cam.focusTimer > 0) {
        cam.focusTimer = Math.max(0, cam.focusTimer - dt);
      } else {
        const p1Armed = !anim[0].ko && match.fighters[0].combo >= 2;
        const p2Armed = !anim[1].ko && match.fighters[1].combo >= 2;
        const armedBias = p1Armed && !p2Armed ? -7 : p2Armed && !p1Armed ? 7 : 0;
        cam.targetX = armedBias + Math.sin(time * 0.52) * 4;
        cam.targetY = Math.cos(time * 0.68) * 1.6;
        cam.targetZoom = 1;
      }
      const k = 38, damp = 10.5;
      cam.vx += ((cam.targetX - cam.x) * k - cam.vx * damp) * dt;
      cam.vy += ((cam.targetY - cam.y) * k - cam.vy * damp) * dt;
      cam.vzoom += ((cam.targetZoom - cam.zoom) * 44 - cam.vzoom * 12) * dt;
      cam.x = clamp(cam.x + cam.vx * dt, -22, 22);
      cam.y = clamp(cam.y + cam.vy * dt, -6, 6);
      cam.zoom = clamp(cam.zoom + cam.vzoom * dt, 1, 1.05);
      const speedMul = match.suddenDeath ? 1.85 : 1;
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const f = fireflies[i];
        f.x += (f.vx + Math.sin(time * 1.4 + f.phase) * 9) * speedMul * dt;
        f.y += (f.vy + Math.cos(time * 1.1 + f.phase) * 5) * speedMul * dt;
        if (f.x > 948) f.x = -44;
        else if (f.x < -48) f.x = 944;
        if (f.y < (f.depth >= 0.5 ? 44 : 10)) {
          f.y = f.depth >= 0.5 ? 304 : 228;
          f.x = ((f.x + 197 + 960) % 960) - 30;
        }
      }
    }
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('[data-banner]').hidden = true; }
    for (const a of anim) { a.lunge = Math.max(0, a.lunge - dt * 3.4); a.hurt = Math.max(0, a.hurt - dt * 2.8); a.special = Math.max(0, a.special - dt * 2.2); a.cast = Math.max(0, a.cast - dt * 4.2); }
    for (const i of [0, 1]) {
      const hp = match.fighters[i].hp;
      if (hp <= 65 && Math.random() < dt * (hp <= 35 ? 10 : 5)) {
        embers.push({ x: anim[i].baseX + (Math.random() - 0.5) * 46, y: 218, vy: -26 - Math.random() * 20, vx: (Math.random() - 0.5) * 18, r: 4 + Math.random() * 4, color: Math.random() < 0.45 ? '#ffd166' : '#8b99c4', life: 0.95, max: 0.95 });
      }
      if (!anim[i].ko && match.fighters[i].combo >= 2 && Math.random() < dt * 7) {
        embers.push({ x: anim[i].baseX + (Math.random() - 0.5) * 68, y: 216 - Math.random() * 34, vy: -36 - Math.random() * 28, vx: (Math.random() - 0.5) * 16, r: 2.6 + Math.random() * 2.4, color: Math.random() < 0.35 ? '#fff5cc' : '#ffd166', life: 0.75, max: 0.75 });
      }
    }
    if (match.suddenDeath && !reduced() && !match.over) {
      stormTimer -= dt;
      if (stormTimer <= 0 && lightning.length < 3) {
        spawnLightning();
        stormTimer = 0.42 + Math.random() * 0.68;
      }
      if (Math.random() < dt * 8) {
        embers.push({ x: 40 + Math.random() * 820, y: 224, vy: -42 - Math.random() * 34, vx: (Math.random() - 0.5) * 32, r: 2.2 + Math.random() * 2.2, color: Math.random() < 0.6 ? '#4cc9ff' : '#ffd166', life: 0.9, max: 0.9 });
      }
    }
    for (let i = lightning.length - 1; i >= 0; i--) { lightning[i].life -= dt; if (lightning[i].life <= 0) lightning.splice(i, 1); }
    for (let i = starbursts.length - 1; i >= 0; i--) { starbursts[i].life -= dt; if (starbursts[i].life <= 0) starbursts.splice(i, 1); }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.vx *= Math.max(0.85, 1 - dt * 0.9);
      c.vy = Math.min(135, c.vy + 135 * dt);
      c.x += (c.vx + Math.sin(time * 5.5 + c.flutter) * 26) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > 325) confetti.splice(i, 1);
    }
    for (let i = embers.length - 1; i >= 0; i--) { const em = embers[i]; em.x += em.vx * dt; em.y += em.vy * dt; em.life -= dt; if (em.life <= 0) embers.splice(i, 1); }
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; if (b.t >= b.dur) bolts.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { const rg = rings[i]; rg.life -= dt; rg.r = 10 + (1 - rg.life / rg.max) * rg.maxR; if (rg.life <= 0) rings.splice(i, 1); }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt; if (s.life <= 0) sparks.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) { const fl = floats[i]; fl.y -= 42 * dt; fl.life -= dt; if (fl.life <= 0) floats.splice(i, 1); }

    if (pauseNext > 0) {
      pauseNext -= dt;
      if (pauseNext <= 0 && !match.over) {
        if (match.roundOver) {
          clearFinisher();
          resetCamera();
          anim[0].ko = false; anim[1].ko = false; lightning.length = 0; stormTimer = 0;
          match.startNextRound(); showBanner(`ROUND ${match.round} — FIGHT!`, 1.4);
        }
        else match.nextPrompt();
        syncHud(); syncPrompt();
      }
    } else if (!match.over && pickWrap.hidden) {
      const beforeLock = [match.fighters[0].lock > 0, match.fighters[1].lock > 0];
      const ev = match.tick(dt);
      const afterLock = [match.fighters[0].lock > 0, match.fighters[1].lock > 0];
      if (beforeLock[0] !== afterLock[0] || beforeLock[1] !== afterLock[1]) syncPrompt();
      $('[data-clock]').textContent = String(Math.ceil(match.clock));
      if (isSolo) {
        const aiBar = $('[data-ai-bar]'), aiState = $('[data-ai-state]');
        if (aiBar) aiBar.style.width = `${Math.round(match.aiProgress * 100)}%`;
        if (aiState) aiState.textContent = match.promptTried[1] ? 'GUARD OPEN — COUNTER!' : match.aiProgress > 0.72 ? 'CASTING SOON!' : 'Channeling linker…';
        const aiRes = match.stepAI(dt);
        if (aiRes) applyOutcome(aiRes);
      }
      if (ev) {
        if (ev.type === 'sudden-death') {
          syncHud();
          showBanner('SUDDEN DEATH! +15s', 1.6);
          tone('chapter');
          if (!reduced()) { spawnLightning(); stormTimer = 0.45; addRing(450, 88, '#4cc9ff', 110); }
        }
        else if (ev.type === 'timeout') {
          tone('victory');
          showBanner(ev.matchWinner >= 0 ? `TIME! ${match.fighters[ev.matchWinner].name.toUpperCase()} WINS!` : `TIME! ${match.fighters[ev.winner].name.toUpperCase()} TAKES ROUND ${match.round}`, 2.1);
          if (ev.matchWinner >= 0) launchConfetti(56);
          pauseNext = 2.0; syncHud(); syncPrompt();
          if (ev.matchWinner >= 0) { clearTimeout(victoryTimer); victoryTimer = setTimeout(showVictory, 1850); }
        }
      }
    }
    drawArena();
  }

  function loop(t) { raf = requestAnimationFrame(loop); if (!last) { last = t; return; } const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!done) step(dt); }

  $('[data-leave]').addEventListener('click', close);

  function onKey(e) {
    if (done || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !endWrap.hidden || !pickWrap.hidden) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    const k = e.key.toLowerCase();
    const p1Map = isSolo ? P1_SOLO_KEYS : P1_KEYS;
    if (k in p1Map) { e.preventDefault(); handlePick(0, p1Map[k]); }
    else if (!isSolo && k in P2_KEYS) { e.preventDefault(); handlePick(1, P2_KEYS[k]); }
  }
  window.addEventListener('keydown', onKey, true);

  function close() {
    if (done) return;
    clearFinisher();
    done = true; clearTimeout(victoryTimer); cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey, true);
    if (host.hush) host.hush();
    root.remove(); document.body.classList.remove('run-open');
    if (app) app.inert = false;
    active = null; delete window.__towerDuel;
    if (host.closed) host.closed();
    if (backTo && backTo.focus) backTo.focus({ preventScroll: true });
  }

  renderPads(); syncHud(); syncPrompt(); drawArena();
  last = performance.now(); raf = requestAnimationFrame(loop);
  active = { get match() { return match; }, handlePick, startMode, close };
  window.__towerDuel = active;
  return active;
}
