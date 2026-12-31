// Tower Run: a three-lane 3D runner where the gap in the sentence is a gap in the stairs, and the right linker builds the bridge.
// The rules live in rules.js, the 3D picture in world.js, the music in music.js. This file joins them to the screen and the controls.
// `host` (window.towerHost in index.html) lends the game's questions, voice, sounds, review list and career record.
import { Run, HEARTS, GATES_PER_CHAPTER, SUMMIT_GATES, readingSeconds, runLevel } from './rules.js';
import { createWorld, LANES, LANE_COLORS, GAP } from './world.js';
import { createMusic } from './music.js';

const SAVE = 'ielts_tower_run_v1';
const DIFFICULTY = 'ielts_tower_difficulty_v1';
const EXTREME_PACE = 1.22;
const EXTREME_BADGE = '<span class="tr-extreme" style="justify-self:center;padding:2px 7px;border:1px solid var(--gold);border-radius:99px;background:#871632;color:#ffe694;font-size:11px;font-weight:800;letter-spacing:.05em;line-height:1.2">EXTREME</span>';

// 29.12.2026 — Respect the shared setting first, then an existing offline run preference.
function initialLevel(saved) {
  let level;
  try { if (typeof localStorage !== 'undefined') level = localStorage.getItem(DIFFICULTY); } catch {}
  return runLevel(level ?? saved ?? 'medium');
}
const ICON = {
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  listen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 2.5 12 2.5 8.4A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 9.500 1.8c0 3.600-2.500 7.100-9.500 12.100z"/></svg>',
  rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 14.5a4 4 0 0 1-.4-7.9A5.5 5.5 0 0 1 16.9 6a3.5 3.5 0 0 1 1.1 6.8"/><path d="M9 17l-1 3M13 17l-1 3M17 16l-1 3"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
};
const REACH = 112;                       // how far ahead the gates stand when a question opens
const SWIFT = 0.55;                      // through the gate in this share of the reading time = swift bonus
const CAMERAS = ['chase', 'close', 'high'];
const CAMERA_LABELS = { chase: 'Chase', close: 'Close', high: 'High' };

let open = null;

export function openTowerRun(host) {
  if (open) return open;
  const saved = (() => { try { return JSON.parse(host.load(SAVE)) || {}; } catch (_) { return {}; } })();
  const prefs = {
    level: initialLevel(saved.level),
    pace: saved.pace || 'steady',
    music: saved.music !== false,
    weather: saved.weather === 'rain' ? 'rain' : 'clear',
    camera: CAMERAS.includes(saved.camera) ? saved.camera : 'chase',
  };
  const best = { score: Number(saved.score) || 0, passed: Number(saved.passed) || 0 };
  let recent = Array.isArray(saved.recent) ? saved.recent : [];
  let runs = Number(saved.runs) || 0;
  // Written at every gate, so a score counts even if the player simply closes the game.
  const save = () => host.save(SAVE, JSON.stringify({ ...prefs, score: Math.max(best.score, run ? run.score : 0), passed: Math.max(best.passed, run ? run.passed : 0), recent: recent.slice(-60), runs }));
  const esc = host.esc;

  // ---------- screen ----------
  const root = document.createElement('div');
  root.id = 'tower-run';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Tower Run');
  root.classList.toggle('is-big', !!host.config.projector);
  root.innerHTML = `<div class="tr-clouds" aria-hidden="true"><i class="tr-cl"></i><i class="tr-cr"></i></div>
    <canvas aria-hidden="true"></canvas>
    <div class="tr-top" data-hud hidden>
      <div class="tr-bar">
        <div style="display:grid;gap:2px;flex:none"><div class="tr-hearts" role="img"></div>${EXTREME_BADGE}</div>
        <div class="tr-climb"><b></b><i><span></span></i></div>
        <div class="tr-score"><b>0</b><span></span></div>
        <div class="tr-env">
          <button type="button" data-do="weather" aria-pressed="false" aria-label="Weather: Clear" title="Weather (R)">${ICON.rain}<span>Clear</span></button>
          <button type="button" data-do="camera" aria-label="Camera: Chase" title="Camera view (C)">${ICON.cam}<span>Chase</span></button>
        </div>
        <button type="button" class="tr-icon" data-do="pause" aria-label="Pause">${ICON.pause}</button>
      </div>
      <div class="tr-boss-bar" role="status" hidden><b>COHESION SENTINEL</b> · <span>CHAPTER GUARDIAN</span></div>
      <div class="tr-say"><span class="tr-kind"></span><button type="button" class="tr-icon" data-do="listen" aria-label="Read the sentence aloud">${ICON.listen}</button><p class="tr-text" aria-live="polite"></p></div>
      <div class="tr-tip" hidden></div>
      <div data-flash aria-live="polite"></div>
    </div>
    <div class="tr-lanes" data-hud hidden>${LANE_COLORS.map((c, i) => `<button type="button" class="tr-lane" data-lane="${i}" style="--lane:${c}"></button>`).join('')}<button type="button" class="tr-lane tr-slide-btn" data-slide style="--lane:#ffd166" hidden><span>Slide ↓</span></button></div>
    <div class="tr-panel" hidden></div>`;
  const $ = q => root.querySelector(q);
  const [canvas, panel, sayBox, textEl, kindEl, tipEl, flashEl, lanesBox, slideBtn, weatherBtn, cameraBtn] = ['canvas', '.tr-panel', '.tr-say', '.tr-text', '.tr-kind', '.tr-tip', '[data-flash]', '.tr-lanes', '[data-slide]', '[data-do="weather"]', '[data-do="camera"]'].map($);
  const laneBtns = [...root.querySelectorAll('.tr-lane[data-lane]')];
  const bossBar = $('.tr-boss-bar');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let world;
  try { world = createWorld(canvas, { reducedMotion: reduced }); } // before the lobby is switched off, so a device without 3D just stays there
  catch (_) { throw new Error('no-3d'); }

  const backTo = document.activeElement;
  document.body.appendChild(root);
  document.body.classList.add('run-open');
  if (!reduced) setTimeout(() => root.querySelector('.tr-clouds')?.classList.add('is-open'), 40);
  else root.querySelector('.tr-clouds')?.remove();
  const app = document.getElementById('app-root');
  if (app) app.inert = true;
  const music = createMusic(host.audio);

  // ---------- state of the climber ----------
  const me = { s: 3, lat: 0, lane: 1, v: 0, h: 0, vy: 0, slide: 0, mode: 'run' };
  let phase = 'title', run = null, gate = null, gateS = 0, seconds = 0, clock = 0, chosen = -1, sprint = false, stretchEnd = 0, bonus = false;
  let paused = false, failClock = 0, coinRow = 0, footstep = 0, badgesBefore = 0, topInset = 0, bottomInset = 0, chapterShown = 1;
  let feverActive = false, stretchTime = 0, lastCleanJump = -99, lastCleanSlide = -99;
  let isSentinel = false, vaulting = false;

  // 29.12.2026: capture the guardian before answer() advances the chapter. On a
  // miss the next question still guards that same step, without carrying over audio.
  function guardian(active, shattered = false) {
    isSentinel = active;
    bossBar.hidden = !active;
    music.sentinel?.(active);
    if (shattered) {
      const points = run.recordSentinel();
      world.shatterSentinel();
      music.shatter?.();
      return points;
    } else world.setSentinel(active, gateS);
  }

  const flash = (text, small = '', cls = '') => {
    if (!cls && /^is-[a-z0-9-]+$/i.test(small)) { cls = small; small = ''; }
    flashEl.innerHTML = `<div class="tr-flash${cls ? ` ${esc(cls)}` : ''}">${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}</div>`;
  };
  const syncFever = on => {
    const next = !!on;
    if (next === feverActive) return;
    feverActive = next;
    if (music.fever) music.fever(feverActive);
  };
  function syncEnv() {
    const rain = prefs.weather === 'rain';
    if (weatherBtn) {
      const span = weatherBtn.querySelector('span');
      if (span) span.textContent = rain ? 'Rain' : 'Clear';
      weatherBtn.setAttribute('aria-pressed', String(rain));
      weatherBtn.setAttribute('aria-label', `Weather: ${rain ? 'Rain' : 'Clear'}`);
    }
    if (cameraBtn) {
      const label = CAMERA_LABELS[prefs.camera] || 'Chase';
      const span = cameraBtn.querySelector('span');
      if (span) span.textContent = label;
      cameraBtn.classList.toggle('is-active', prefs.camera !== 'chase');
      cameraBtn.setAttribute('aria-label', `Camera: ${label}`);
    }
  }
  function setWeather(mode) {
    const next = mode === 'rain' ? 'rain' : 'clear';
    prefs.weather = next;
    world.setWeather(next);
    syncEnv();
    if (run && !paused && phase !== 'title' && phase !== 'over' && host.config.sound) music.rain?.(next === 'rain');
    else music.rain?.(false);
    save();
    return next;
  }
  function setCameraView(mode) {
    const next = CAMERAS.includes(mode) ? mode : 'chase';
    prefs.camera = next;
    world.setCameraView(next);
    syncEnv();
    save();
    return next;
  }
  world.setWeather(prefs.weather);
  world.setCameraView(prefs.camera);
  syncEnv();
  function awardAcrobat(s, lat, h) {
    lastCleanJump = -99; lastCleanSlide = -99;
    const points = run.recordAcrobat();
    $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
    world.burst(s, lat, h, '#ffd76a', 22, 6.2, 0.62);
    world.burst(s, lat, h + 0.25, '#4cc9ff', 22, 5.8, 0.58);
    if (music.whoosh) music.whoosh();
    flash(`ACROBAT COMBO! +${points}`, 'is-acro');
  }
  const show = on => root.querySelectorAll('[data-hud]').forEach(e => { e.hidden = !on; });
  const tone = (t, n) => host.tone(t, n);
  function say(text) { if (!text) return; music.duck(true); clearTimeout(say.t); host.speak(text); say.t = setTimeout(() => music.duck(false), Math.min(14000, 1100 + text.length * 72)); }
  function hush() { host.hush(); clearTimeout(say.t); music.duck(false); }

  function drawBar(newHeart = false) {
    const c = run.chapter, inChapter = run.passed >= SUMMIT_GATES ? GATES_PER_CHAPTER : run.passed % GATES_PER_CHAPTER;
    $('.tr-hearts').innerHTML = Array.from({ length: HEARTS }, (_, i) => ICON.heart.replace('<svg', `<svg class="${i >= run.hearts ? 'is-lost' : newHeart && i === run.hearts - 1 ? 'is-new' : ''}"`)).join('');
    $('.tr-hearts').setAttribute('aria-label', `${run.hearts} of ${HEARTS} hearts left`);
    $('.tr-climb b').textContent = run.passed >= SUMMIT_GATES ? 'Above the Citadel' : host.chapters[c - 1].name;
    $('.tr-climb i span').style.width = `${(inChapter / GATES_PER_CHAPTER) * 100}%`;
    $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
    $('.tr-score span').textContent = run.fever ? `★ FEVER ${run.streak}× · 2× COINS` : run.streak > 1 ? `${run.streak} in a row` : '';
  }
  function drawSentence(filled, look = '') {
    textEl.innerHTML = host.sentence(gate.q, filled);
    sayBox.classList.toggle('is-settled', look === 'yes');
    sayBox.classList.toggle('is-lost', look === 'no');
    requestAnimationFrame(measure);
  }
  function measure() {
    if (!root.isConnected || sayBox.offsetParent === null) return;
    topInset = sayBox.getBoundingClientRect().bottom;
    bottomInset = window.innerHeight - laneBtns[1].getBoundingClientRect().top;
  }

  const prose = t => esc(t).replace(/`([^`]+)`/g, '“$1”'); // the question bank marks punctuation with backticks

  // ---------- one question ----------
  function ask() {
    gate = run.nextGate();
    recent.push(gate.q.id); save();
    phase = 'approach'; chosen = -1; sprint = false; clock = 0; bonus = false;
    lastCleanJump = -99; lastCleanSlide = -99;
    seconds = readingSeconds(gate.q, prefs.pace) / (run.extreme ? EXTREME_PACE : 1);
    gateS = world.gateSpot(me.s + REACH);
    world.setGates(gateS, gate.options);
    guardian(run.isSentinelGate());
    world.setPads([]);
    world.openGap(gateS);
    kindEl.textContent = gate.retryOf ? 'Second chance: win a heart back' : gate.review ? 'From your review list' : `Gate ${run.passed + 1}`;
    drawSentence(null);
    lanesBox.classList.remove('is-bonus'); slideBtn.hidden = true;
    laneBtns.forEach((b, i) => { delete b.dataset.jump; b.className = 'tr-lane'; b.disabled = false; b.innerHTML = `<span>${esc(gate.options[i])}</span>`; b.setAttribute('aria-pressed', 'false'); });
    fitLabels();
    tip(runs <= 1 && run.asked <= 2 ? 'Tap a linker to try it in the gap' : '');
    music.energy(Math.min(0.5, 0.12 + run.streak * 0.07));
    drawBar();
  }
  function tip(t) { tipEl.textContent = t; tipEl.hidden = !t; }

  function pick(lane) {
    if (paused || lane < 0 || lane > 2) return;
    if (phase === 'approach') {
      if (chosen === lane) { go(); return; }
      chosen = lane; me.lane = lane; sprint = false;
      world.pickGate(lane);
      drawSentence(gate.options[lane]);
      laneBtns.forEach((b, i) => {
        b.classList.toggle('is-picked', i === lane); b.classList.toggle('is-dim', i !== lane);
        b.setAttribute('aria-pressed', String(i === lane));
        b.innerHTML = `<span>${esc(gate.options[i])}</span>${i === lane ? '<small>Tap again to run</small>' : ''}`;
      });
      if (!tipEl.hidden) tip('Does it fit? Tap it again to run, or try another');
      tone('tick');
    } else if (phase === 'bridge' || phase === 'stretch') me.lane = lane;
  }
  function go() { if (phase === 'approach' && chosen >= 0 && !sprint) { sprint = true; music.jump(); } }
  function jump() {
    if (paused || me.h > 0 || (phase !== 'stretch' && phase !== 'bridge')) return;
    me.slide = 0; me.vy = 10.8; me.h = 0.01;
    if (world.jump) world.jump();
    music.jump();
  }
  function slide() {
    if (paused || (phase !== 'stretch' && phase !== 'bridge')) return;
    if (me.h > 0) me.vy = Math.min(me.vy, -18);
    me.slide = 0.68;
    world.burst(me.s, me.lat, 0.25, '#ffd76a', 8, 2.4, 0.42, 3);
    if (music.whoosh) music.whoosh();
    tone('tick');
  }
  // "Notwithstanding" has to fit a third of a phone: all three labels shrink together until no word breaks.
  function fitLabels() {
    laneBtns.forEach(b => { b.style.fontSize = ''; });
    let size = parseFloat(getComputedStyle(laneBtns[0]).fontSize);
    const tooWide = () => laneBtns.some(b => b.firstElementChild && b.firstElementChild.scrollWidth > b.firstElementChild.clientWidth + 1);
    while (size > 11 && tooWide()) { size -= 0.5; laneBtns.forEach(b => { b.style.fontSize = `${size}px`; }); }
  }
  function stepLane(d) {
    const from = phase === 'approach' && chosen < 0 ? 1 : me.lane;
    const lane = Math.max(0, Math.min(2, from + d));
    if (phase !== 'approach' || lane !== chosen) pick(lane);
  }

  function cross() {
    const swift = clock < seconds * SWIFT;
    const lane = chosen, q = gate.q, right = q.o[0], res = run.answer(lane, { swift, topic: host.topic(q) });
    if (!res) return;
    const sentinelPoints = isSentinel && guardian(false, res.ok);
    host.record(q, res.ok, run.streak, gate.retryOf ? (gate.retryOf.id === q.id ? 'same' : 'sibling') : '', res.chosen);
    tip('');
    world.verdict(lane, gate.right);
    laneBtns.forEach((b, i) => { b.innerHTML = `<span>${esc(gate.options[i])}</span>`; b.className = `tr-lane ${i === gate.right ? 'is-yes' : i === lane ? 'is-no' : 'is-dim'}`; b.setAttribute('aria-pressed', 'false'); });
    const gapEnd = gateS + 3 + GAP;
    if (res.ok) {
      save();
      phase = 'bridge'; bonus = res.bonus;
      stretchEnd = gapEnd + (bonus ? 92 : 30);
      world.bridge(gateS); music.sweep(true); me.v = Math.min(me.v, 14);
      world.burst(gateS, LANES[lane], 2.4, '#ffd76a', 34, 9, 0.55); world.burst(gateS, LANES[lane], 2.4, LANE_COLORS[lane], 16, 6, 0.6);
      drawSentence(right, 'yes');
      kindEl.textContent = host.topic(q);
      layCoins(gapEnd);
      music.energy(bonus ? 1 : Math.min(0.9, 0.5 + run.streak * 0.08));
      syncFever(run.fever);
      tone(res.newChapter || res.summit ? 'chapter' : swift ? 'fast' : 'correct', run.streak);
      if (res.summit) {
        host.summit(run.missed.length === 0);
        for (let i = 0; i < 9; i++) world.burst(gapEnd + 6 + i * 9, LANES[i % 3] * 1.3, 5 + (i % 4) * 1.4, ['#ffd76a', '#ffffff', ...LANE_COLORS][i % 5], 30, 8, 1.5 + i * 0.25);
      }
      if (sentinelPoints) {
        const milestone = res.summit ? 'You reached the Citadel! The stairs go on.' : res.newChapter ? host.chapters[res.newChapter - 1].name : '';
        const extra = res.feverStart ? 'BAND 9 FEVER! 2× coins' : res.heartBack ? 'You won a heart back' : bonus ? 'Bonus gauntlet' : '';
        flash(`SENTINEL SHATTERED! +${sentinelPoints}`, [milestone, extra].filter(Boolean).join(' · '), 'is-acro');
      }
      else if (res.feverStart) flash('BAND 9 FEVER!', '5 in a row · 2× coins on every stair');
      else if (res.heartBack) flash('You won a heart back', `+${res.points}`);
      else if (bonus) flash(`${run.streak} in a row`, 'Bonus gauntlet: jump over books (↑) and slide under arches (↓)');
      else flash(`+${res.points}`, swift ? 'Fast answer' : '');
      if (res.newChapter) { world.setMood(res.newChapter); chapterShown = res.newChapter; }
      drawBar(res.heartBack);
      say(host.label(right) ? `${host.label(right)}.` : '');
    } else {
      phase = 'fail'; failClock = 0;
      world.crumble(gateS); music.sweep(false); music.energy(0.05); syncFever(false); world.shake(1);
      world.burst(gateS, LANES[lane], 2.2, '#ff4d5e', 34, 6, 0.8);
      drawSentence(res.chosen, 'no');
      tone('wrong', res.hadStreak);
      drawBar();
      gate.result = res;
    }
  }

  // Coins show the line to run; on bonus stairs alternate jumpable book piles and slide-under overhead arches.
  function layCoins(from) {
    const coins = [], books = [], arches = [], pads = [];
    let lane = me.lane;
    coinRow = 0;
    if (!bonus) for (let i = 0; i < 6; i++) coins.push({ s: from - 9 + i * 3.1, lat: LANES[lane] });
    else {
      for (let part = 0; part < 4; part++) {
        const s = from + 4 + part * 21;
        for (let i = 0; i < 4; i++) coins.push({ s: s + i * 2, lat: LANES[lane], h: part === 0 && i === 3 ? 1.95 : 0 });
        if (part < 3) {
          if (part % 2 === 0) {
            // At 19 units/s the pad crests eight units later. Leave the second
            // jump manual so the quick jump/slide combination is still playable.
            if (part === 0) pads.push({ s: s + 3, lane });
            books.push({ s: s + 11, lane, double: part === 0 });
            for (let i = 0; i < 3; i++) coins.push({ s: s + 9 + i * 2, lat: LANES[lane], h: part === 0 ? (i === 1 ? 3.14 : 2.82) : (i === 1 ? 1.75 : 1.3) });
            books.push({ s: s + 11, lane: (lane + 1) % 3 });
            // Quick combo follow-up: overhead arch right after landing on Fever / part 2!
            if (part === 2) {
              arches.push({ s: s + 18, lane });
              coins.push({ s: s + 18, lat: LANES[lane], h: 0 });
            }
          } else {
            arches.push({ s: s + 12, lane });
            for (let i = 0; i < 3; i++) coins.push({ s: s + 10 + i * 2, lat: LANES[lane], h: 0 });
            arches.push({ s: s + 12, lane: (lane + 2) % 3 });
          }
        }
        lane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
      }
    }
    world.setCoins(coins); world.setBooks(books); world.setArches(arches); world.setPads(pads);
  }

  // ---------- panels ----------
  let guard = 0;
  const hud = on => root.querySelectorAll('[data-hud]').forEach(e => { e.inert = !on; }); // nothing behind a panel can be reached, by VoiceOver either
  function openPanel(kind, html, focus = '[data-do]') {
    panel.className = `tr-panel is-${kind}`;
    panel.innerHTML = `<div class="tr-sheet">${html}</div>`;
    panel.hidden = false; panel.scrollTop = 0; hud(false);
    guard = performance.now() + (kind === 'card' ? 550 : 200); // a tap meant for the gate must not close the card
    const f = panel.querySelector(focus);
    if (f) f.focus({ preventScroll: true });
  }
  const closePanel = () => { panel.hidden = true; hud(true); panel.innerHTML = ''; };
  const pills = (name, options) => `<div class="tr-pills">${options.map(([v, t]) => `<button type="button" data-set="${name}" data-value="${v}" aria-pressed="${prefs[name] === v}">${t}</button>`).join('')}</div>`;

  function title() {
    phase = 'title'; run = null; show(false); closePanel();
    guardian(false); world.setPads([]); vaulting = false;
    feverActive = false; if (music.fever) music.fever(false);
    stretchTime = 0; lastCleanJump = -99; lastCleanSlide = -99;
    Object.assign(me, { s: 3, lat: 0, lane: 1, v: 0, h: 0, vy: 0, slide: 0, mode: 'run' });
    world.closeGaps(1e9); world.setCoins([]); world.setBooks([]); world.setArches([]);
    world.setMood(1, true); chapterShown = 1;
    const g = world.gateSpot(18);
    world.setGates(g, ['However', 'Therefore', 'Although']); world.openGap(g); world.pickGate(-1);
    openPanel('title', `<h2>Tower <em>Run</em></h2>
      <p class="tr-lead">The stairs have gaps, and so do the sentences. Run through the gate with the right linker to build the bridge.</p>
      <div class="tr-set" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))"><fieldset><legend>Level</legend>${pills('level', [['easy', 'Easy'], ['default', 'Medium'], ['hard', 'Hard'], ['extreme', 'Extreme']])}</fieldset>
      <fieldset><legend>Reading time</legend>${pills('pace', [['calm', 'Long'], ['steady', 'Normal'], ['fast', 'Short']])}</fieldset></div>
      <div class="tr-row is-lead"><button type="button" class="tr-go" data-do="start">Start running</button>${best.score ? `<p class="tr-note" style="align-self:center">Your best: ${best.score.toLocaleString('en-GB')} points, ${best.passed} gate${best.passed === 1 ? '' : 's'}</p>` : ''}</div>
      `, '.tr-go');
    panel.insertAdjacentHTML('beforeend', `<button type="button" class="tr-icon tr-exit" data-do="leave" aria-label="Back to the lobby">${ICON.close}</button>`);
  }
  function start() {
    closePanel(); show(true); runs += 1; save();
    vaulting = false;
    badgesBefore = host.badges().length;
    run = new Run({ items: host.items(), level: prefs.level, due: host.due(), recent, sameFunction: host.sameFunction });
    $('.tr-bar .tr-extreme').hidden = !run.extreme;
    world.closeGaps(1e9);
    Object.assign(me, { s: 3, lat: 0, lane: 1, v: 6, h: 0, vy: 0, slide: 0, mode: 'run' });
    feverActive = false; stretchTime = 0; lastCleanJump = -99; lastCleanSlide = -99;
    world.setMood(1, true); world.setCoins([]); world.setBooks([]); world.setArches([]); flashEl.innerHTML = '';
    if (prefs.music && host.config.sound) music.start();
    music.rain?.(host.config.sound && prefs.weather === 'rain');
    if (music.fever) music.fever(false);
    tone('chapter');
    ask();
  }
  function card() {
    phase = 'card';
    const q = gate.q, r = gate.result, why = host.whyNot(q, r.chosen);
    hush();
    openPanel('card', `<h2>${run.over ? 'That was your last heart' : 'The bridge didn’t hold'}</h2>
      <p class="tr-right is-settled">${host.sentence(q, q.o[0])}</p>
      ${why ? `<p>${esc(why)}</p>` : ''}
      <p>${prose(q.x)}</p>
      <p class="tr-rule">${prose(q.g)}</p>
      ${r.comesBack ? '<p class="tr-note">This linker will come back a few gates from now. Get it right and you’ll win the heart back.</p>' : ''}
      <div class="tr-row"><button type="button" class="tr-alt" data-do="hear">Listen</button><button type="button" class="tr-go" data-do="${run.over ? 'finish' : 'resume-run'}">${run.over ? 'See your results' : 'Build the bridge'}</button></div>`, '.tr-go');
  }
  function onwards() {
    closePanel(); hush();
    phase = 'bridge'; bonus = false; me.mode = 'run'; me.lane = gate.right;
    stretchEnd = gateS + 3 + GAP + 20;
    drawSentence(gate.q.o[0], 'yes'); kindEl.textContent = host.topic(gate.q);
    world.verdict(-1, gate.right); world.bridge(gateS); music.sweep(true); music.energy(0.35);
    world.setCoins([]); world.setBooks([]); world.setArches([]);
    tone('correct', 1);
  }
  function finish() {
    phase = 'over'; show(false); hush();
    guardian(false); world.setPads([]);
    feverActive = false; if (music.fever) music.fever(false);
    music.rain?.(false);
    music.stop(); flashEl.innerHTML = '';
    const newBest = run.score > best.score;
    best.score = Math.max(best.score, run.score); best.passed = Math.max(best.passed, run.passed);
    save();
    const badges = host.badges().slice(badgesBefore), c = host.chapters[run.chapter - 1];
    const seen = new Map();
    for (const item of run.log) {
      const k = String(item.linker || '').toLowerCase().trim();
      if (!k) continue;
      const prev = seen.get(k);
      if (!prev) seen.set(k, { linker: item.linker, ok: !!item.ok, topic: item.topic || '' });
      else if (!item.ok) prev.ok = false;
    }
    const chips = [...seen.values()].sort((a, b) => Number(a.ok) - Number(b.ok)).slice(0, 8);
    const reviewHtml = chips.length ? `<div class="tr-review"><p class="tr-rule">Linker breakdown${run.acrobats ? ` · ${run.acrobats} acrobat combo${run.acrobats === 1 ? '' : 's'}` : ''}</p><div class="tr-review-list">${chips.map(ch => `<span class="tr-chip ${ch.ok ? 'is-ok' : 'is-miss'}"${ch.topic ? ` title="${esc(ch.topic)}"` : ''}>${ch.ok ? '✓' : '✕'} ${esc(ch.linker)}</span>`).join('')}</div></div>` : '';
    if (newBest && run.passed > 0) tone('victory');
    openPanel('full', `${run.extreme ? EXTREME_BADGE : ''}<h2>${run.passed >= SUMMIT_GATES ? 'You climbed past the Citadel' : run.passed === 0 ? 'The first gate is the hardest' : `You climbed to the ${esc(c.name)}`}</h2>
      <dl class="tr-nums"><div><dt>Gates</dt><dd>${run.passed}</dd></div><div><dt>Best streak</dt><dd>${run.bestStreak}</dd></div><div><dt>Coins</dt><dd>${run.coins}</dd></div><div><dt>Score</dt><dd>${run.score.toLocaleString('en-GB')}</dd></div></dl>
      ${newBest && run.passed > 0 ? '<p class="tr-note">Your best score so far.</p>' : best.score ? `<p class="tr-rule">Your best: ${best.score.toLocaleString('en-GB')}</p>` : ''}
      ${badges.length ? `<p class="tr-note">New badge${badges.length > 1 ? 's' : ''}: ${badges.map(esc).join(', ')}</p>` : ''}
      ${reviewHtml}
      <div class="tr-row"><button type="button" class="tr-alt" data-do="leave">Lobby</button>${host.openCamp ? '<button type="button" class="tr-alt" data-do="camp">Tower Camp</button>' : ''}<button type="button" class="tr-go" data-do="again">Run again</button></div>
      ${run.missed.length ? `<p>These linkers are on your review list for tomorrow:</p><ul class="tr-miss">${run.missed.map((m, i) => `<li><b>${esc(m.right)}</b><button type="button" class="tr-star" data-star="${i}" aria-pressed="${host.starred(m.q)}">${host.starred(m.q) ? 'Saved' : 'Save'}</button><p class="is-settled">${host.sentence(m.q, m.right)}</p><p class="tr-rule">You chose <s>${esc(m.chosen)}</s>. ${prose(m.q.g)}</p></li>`).join('')}</ul>` : ''}`, '.tr-go');
  }
  function pause(on = true) {
    if (!run || phase === 'over' || phase === 'card' || paused === on) return;
    paused = on;
    if (on) {
      hush(); if (music.fever) music.fever(false); music.rain?.(false); music.stop();
      const sw = (k, t, v) => `<button type="button" class="tr-alt" data-toggle="${k}" aria-pressed="${v}">${t}: ${v ? 'on' : 'off'}</button>`;
      openPanel('full', `<h2>Paused</h2><p class="tr-rule">Keyboard: arrow keys or 1–3 to choose a gate, Space/↑ to run or jump, ↓ or S to slide under arches, R for rain, C for camera, Esc to pause.</p>
        <div class="tr-row">${sw('music', 'Music', prefs.music)}${sw('sound', 'Sound', host.config.sound)}${sw('voice', 'Voice', host.config.voice)}</div>
        <div class="tr-row"><button type="button" class="tr-alt" data-do="end">End this run</button><button type="button" class="tr-go" data-do="continue">Keep running</button></div>`, '.tr-go');
    } else {
      closePanel(); last = 0;
      if (prefs.music && host.config.sound) music.start();
      music.sentinel?.(isSentinel);
      music.rain?.(host.config.sound && prefs.weather === 'rain');
      feverActive = !!(run && run.fever);
      if (music.fever) music.fever(feverActive);
    }
  }

  const actions = {
    pause: () => pause(true), continue: () => pause(false), start, again: start, 'resume-run': onwards, finish, leave: close,
    weather: () => { setWeather(prefs.weather === 'rain' ? 'clear' : 'rain'); tone('tick'); },
    camera: () => { setCameraView(CAMERAS[(CAMERAS.indexOf(prefs.camera) + 1) % CAMERAS.length]); tone('tick'); },
    camp: () => { close(); if (host.openCamp) host.openCamp(); },
    listen: () => host.speak(host.spoken(gate.q, phase !== 'approach'), true),
    hear: () => host.speak(host.spoken(gate.q, true), true),
    end: () => { paused = false; closePanel(); if (run.asked > 1 || run.passed) finish(); else { music.stop(); title(); } },
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !root.contains(b)) return;
    if (panel.contains(b) && performance.now() < guard) return;
    if (b.dataset.slide !== undefined) { slide(); return; }
    if (b.dataset.lane) {
      if (bonus && (phase === 'stretch' || phase === 'bridge') && laneBtns[1].dataset.jump) { if (b.dataset.lane === '1') jump(); else stepLane(b.dataset.lane === '0' ? -1 : 1); }
      else pick(Number(b.dataset.lane));
    } else if (b.dataset.do) actions[b.dataset.do]();
    else if (b.dataset.set) {
      prefs[b.dataset.set] = b.dataset.value; save(); tone('tick');
      if (b.dataset.set === 'level') host.save(DIFFICULTY, prefs.level === 'default' ? 'medium' : prefs.level);
      b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    } else if (b.dataset.toggle) {
      const k = b.dataset.toggle, v = k === 'music' ? (prefs.music = !prefs.music) : host.toggle(k);
      save(); b.setAttribute('aria-pressed', String(v)); b.textContent = `${{ music: 'Music', sound: 'Sound', voice: 'Voice' }[k]}: ${v ? 'on' : 'off'}`;
    } else if (b.dataset.star) {
      const on = host.star(run.missed[Number(b.dataset.star)].q); b.textContent = on ? 'Saved' : 'Save'; b.setAttribute('aria-pressed', String(on)); tone('tick');
    }
  });

  // Swipes and taps on the picture itself.
  let down = null;
  canvas.addEventListener('pointerdown', e => { if (e.isPrimary) down = { x: e.clientX, y: e.clientY, used: false }; });
  canvas.addEventListener('pointercancel', () => { down = null; }); // the phone took the finger for something of its own
  canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary || !down || down.used) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    down.used = true;
    if (Math.abs(dx) > Math.abs(dy)) stepLane(dx > 0 ? 1 : -1);
    else if (dy < 0) { if (phase === 'approach') go(); else jump(); }
    else if (dy > 0) slide();
  });
  canvas.addEventListener('pointerup', e => {
    if (!e.isPrimary) return;
    if (down && !down.used && run) { if (bonus && phase === 'stretch') jump(); else pick(Math.min(2, Math.floor((e.clientX / window.innerWidth) * 3))); }
    down = null;
  });

  let tabbed = false; // the player moved to a button with Tab: Enter and Space then press that button
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();                 // the quiz behind this screen has its own shortcuts
    const k = e.key, inPanel = !panel.hidden;
    if (k === 'Tab') { // keep the focus inside
      const f = [...root.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent !== null && (!inPanel || panel.contains(b)));
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); tabbed = true;
      return;
    }
    if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); if (e.repeat) return; if (paused) pause(false); else if (phase === 'title' || phase === 'over') close(); else pause(true); return; }
    if (inPanel) return;
    if (tabbed && (k === 'Enter' || k === ' ') && document.activeElement !== document.body && root.contains(document.activeElement)) return;
    tabbed = false;
    const lower = k.toLowerCase();
    if (lower === 'r') { e.preventDefault(); if (!e.repeat) actions.weather(); return; }
    if (lower === 'c') { e.preventDefault(); if (!e.repeat) actions.camera(); return; }
    const n = { 1: 0, 2: 1, 3: 2 }[lower];
    if (n !== undefined) { e.preventDefault(); if (!e.repeat) pick(n); return; }
    if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); if (!e.repeat) stepLane(k === 'ArrowLeft' ? -1 : 1); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); if (!e.repeat) slide(); }
    else if (k === 'ArrowUp' || k === ' ' || k === 'Enter') { e.preventDefault(); if (e.repeat) return; if (phase === 'approach') { if (chosen < 0) pick(me.lane); else go(); } else jump(); }
    else if (k === 'l' || k === 'L') { e.preventDefault(); actions.listen(); }
  }
  window.addEventListener('keydown', onKey, true);
  const onHide = () => { if (document.hidden) { save(); pause(true); } };
  document.addEventListener('visibilitychange', onHide);

  // ---------- the loop ----------
  function advance(dt) {
    let want = 0;
    if (phase === 'approach') {
      clock += dt;
      const d = gateS - me.s, jog = REACH / seconds;
      // Nobody loses a heart for reading slowly: without a choice the climber stops in front of the gates and waits.
      want = chosen >= 0 ? (sprint ? 38 : 15) * (run.extreme ? EXTREME_PACE : 1) : Math.min(jog, Math.max(0, (d - 9) * 0.6));
      if (chosen < 0 && d < 10 && tipEl.hidden) tip('Choose a gate');
      // The lane change has to be finished at the gate, however late the tap came.
      if (chosen >= 0 && d < 5 && Math.abs(LANES[chosen] - me.lat) > 0.9) want = 3;
      if (chosen >= 0 && me.s + me.v * dt >= gateS) { me.lat = LANES[chosen]; cross(); }
    } else if (phase === 'bridge' || phase === 'stretch') {
      const gapEnd = gateS + 3 + GAP;
      want = bonus ? 19 : 16;
      if (phase === 'bridge' && me.s > gapEnd - 2) {
        phase = 'stretch';
        if (bonus) {
          lanesBox.classList.add('is-bonus'); slideBtn.hidden = false;
          laneBtns.forEach((b, i) => { b.className = 'tr-lane'; b.innerHTML = `<span>${['← Left', 'Jump ↑', 'Right →'][i]}</span>`; b.dataset.jump = '1'; });
        }
      }
      if (me.s > gapEnd + 2) world.closeGaps(me.s);
      if (me.s > stretchEnd && me.h === 0) { lanesBox.classList.remove('is-bonus'); slideBtn.hidden = true; laneBtns.forEach(b => { delete b.dataset.jump; }); flashEl.innerHTML = ''; ask(); }
    } else if (phase === 'fail') {
      failClock += dt;
      const left = gateS + 1.7 - me.s;
      want = Math.max(0, left * 7);
      me.v = Math.min(me.v, Math.max(0.0, left * 9));
      if (left < 0.5) me.mode = 'teeter';
      if (failClock > 1.35) card();
    } else if (phase === 'card') { want = 0; me.v = 0; }
    me.v += (want - me.v) * Math.min(1, dt * (want > me.v ? 3.2 : 5));
    if (want === 0 && me.v < 0.15) me.v = 0;
    me.s += me.v * dt;

    const goal = LANES[me.lane], before = me.lat;
    me.lat += (goal - me.lat) * Math.min(1, dt * (me.h > 0 ? 12 : 9.5));
    me.pull = Math.max(-1, Math.min(1, (me.lat - before) / Math.max(dt, 0.001) / 14));
    if (me.h > 0) {
      me.vy -= (me.vy < 0 ? 35.5 : 32) * dt;
      me.h += me.vy * dt;
      if (me.h <= 0) { me.h = 0; me.vy = 0; vaulting = false; world.land(); if (music.land) music.land(); else music.step(); }
    }
    if (me.slide > 0) me.slide = Math.max(0, me.slide - dt);
    footstep += me.v * dt;
    if (footstep > 3.1 && me.h === 0 && me.slide <= 0) { footstep = 0; music.step(); }

    if (phase === 'bridge' || phase === 'stretch') {
      stretchTime += dt;
      for (const pad of world.pads) if (!pad.hit && me.h <= 0.26 && Math.abs(pad.s - me.s) < 0.92 && Math.abs(pad.lat - me.lat) < 1.16) {
        pad.hit = true; vaulting = true;
        me.slide = 0; me.vy = 14.2; me.h = Math.max(me.h, 0.12);
        const points = run.recordVault(); world.jump(); music.whoosh?.();
        if (!reduced) {
          world.burst(pad.s, pad.lat, 0.42, '#4cc9ff', 32, 6.6, 0.74);
          world.burst(pad.s, pad.lat, 0.86, '#ffd166', 19, 5.2, 0.58);
        }
        $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
        flash(`SKY VAULT! +${points}`, 'is-vault');
      }
      for (const c of world.coins) if (!c.taken && Math.abs(c.s - me.s) < 0.9 && Math.abs(c.lat - me.lat) < 1.3 && Math.abs((c.h || 0) - me.h) < 1.5) {
        c.taken = true; run.coin(); music.coin(coinRow++ % 6);
        world.burst(c.s, c.lat, 1.4 + (c.h || 0), '#ffd76a', 9, 3, 0.45);
        $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
      }
      for (const b of world.books) if (!b.hit && Math.abs(b.s - me.s) < (b.double ? 1.85 : 0.9) && Math.abs(LANES[b.lane] - me.lat) < 1.5) {
        if (me.h < 0.7) {
          if (!b.cleared) { world.kick(b); world.shake(0.6); me.v *= 0.35; coinRow = 0; tone('tick'); } // books cost time and coins, never a heart
        } else if (!b.cleared) {
          b.cleared = true; run.score += 15; music.coin(5);
          lastCleanJump = stretchTime;
          if (stretchTime - lastCleanSlide <= 4.5) awardAcrobat(b.s, LANES[b.lane], 1.1 + me.h * 0.4);
          else {
            $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
            world.burst(b.s, LANES[b.lane], 1.1 + me.h * 0.4, '#ffd76a', 18, 5, 0.55);
            if (!vaulting) flash('CLEAN JUMP! +15');
          }
        }
      }
      for (const a of world.arches) if (!a.hit && Math.abs(a.s - me.s) < 0.9 && Math.abs(LANES[a.lane] - me.lat) < 1.45) {
        if (me.slide <= 0.02) {
          if (!a.cleared) { world.knockArch(a); world.shake(0.6); me.v *= 0.42; coinRow = 0; tone('tick'); } // overhead arches reward sliding, never cost a heart
        } else if (!a.cleared) {
          a.cleared = true; run.score += 15; music.coin(5);
          lastCleanSlide = stretchTime;
          if (stretchTime - lastCleanJump <= 4.5) awardAcrobat(a.s, LANES[a.lane], 0.9);
          else {
            $('.tr-score b').textContent = run.score.toLocaleString('en-GB');
            world.burst(a.s, LANES[a.lane], 0.9, '#4cc9ff', 12, 4.5, 0.5);
            world.burst(a.s, LANES[a.lane], 0.9, '#ffd76a', 12, 4.5, 0.5);
            flash('CLEAN SLIDE! +15');
          }
        }
      }
    }
  }

  const inset = { top: 0, bottom: 0 }, view = {};
  let last = 0, raf = 0, slow = 0, frames = 0, titleInset = 0;
  function render(dt) {
    const it = phase === 'title' || !run ? 0 : 1;
    inset.top += (topInset * it - inset.top) * Math.min(1, dt * 5);
    inset.bottom += ((it ? bottomInset : titleInset) - inset.bottom) * Math.min(1, dt * 5);
    world.setInset(inset.top, inset.bottom);
    view.s = me.s; view.lat = me.lat; view.h = me.h; view.vy = me.vy;
    view.slide = Math.min(1, me.slide / 0.14); view.speed = me.v; view.pull = me.pull || 0;
    view.mode = me.mode; view.title = phase === 'title'; view.sprint = sprint && phase === 'approach'; view.fever = !!run?.fever;
    world.update(dt, view);
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (!last) { last = t; return; }
    const real = (t - last) / 1000, dt = Math.min(0.05, real);
    last = t;
    if (paused || open.hold) return;
    if (phase !== 'title' && phase !== 'over') advance(dt);
    render(dt);
    // A slow phone gets a slightly softer picture instead of a jerky one.
    if (real < 0.2) { frames++; slow += real; if (frames === 90) { if (slow / frames > 0.0225) world.lowerQuality(); frames = 0; slow = 0; } }
  }
  function resize() {
    world.resize(root.clientWidth, root.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    if (gate) fitLabels();
    measure();
    const sheet = phase === 'title' && panel.querySelector('.tr-sheet');
    if (sheet) titleInset = inset.bottom = sheet.offsetHeight * 0.82;
  }
  window.addEventListener('resize', resize);

  function close() {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onHide);
    save(); hush(); feverActive = false; if (music.fever) music.fever(false); music.rain?.(false); music.stop(); world.dispose();
    root.remove();
    document.body.classList.remove('run-open');
    if (app) app.inert = false;
    if (backTo && backTo.focus) backTo.focus({ preventScroll: true });
    open = null;
    delete window.__run;
    host.closed(best);
  }

  title();
  resize();
  if (document.fonts && document.fonts.load) document.fonts.load('700 100px Fraunces').then(() => { if (phase === 'title' && root.isConnected) world.setGates(world.gateSpot(18), ['However', 'Therefore', 'Although']); }).catch(() => {});
  raf = requestAnimationFrame(frame);

  open = { hold: false, close, get run() { return run; }, get gate() { return gate; }, get phase() { return phase; }, get weather() { return prefs.weather; }, get cameraView() { return prefs.camera; },
    get isSentinel() { return isSentinel; }, get pads() { return world.pads; },
    me, pick, go, jump, slide, setWeather, setCameraView, world, step(dt) { if (phase !== 'title' && phase !== 'over') advance(dt); render(dt); } };
  window.__run = open;
  return open;
}
