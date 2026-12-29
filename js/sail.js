// One voyage: ten gates at sea, then the harbour, where every phrase is typed from memory.
import { ITEMS } from './words.js';
import { Voyage, Later, LIFEBUOYS, shuffle, pickPhrases, checkTyped, clean, fill, firstLetters, isLit, litOn, meet, settle } from './rules.js';
import { createWorld, CHANNELS } from './world.js';
import { readShipSpec } from './models3d.js';
import { newCoveSave } from './cove-rules.js';
import { hasVoice } from './voice.js';
import { RECORDED } from './voice-index.js';
import { el, esc, plural, dayName, openSheet, cover, SPEAKER, LANTERN } from './dom.js';

const LEG = 92, still = typeof matchMedia === 'undefined' ? { matches: true } : matchMedia('(prefers-reduced-motion: reduce)');
const WEATHERS = ['clear', 'rain'], TIMES = ['auto', 'day', 'night'], CAMS = ['chase', 'close', 'aerial'];
const TIME_LABELS = { auto: 'Auto', day: 'Day', night: 'Night' };
const CAM_LABELS = { chase: 'Chase', close: 'Close', aerial: 'Aerial' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bare = t => clean(t).replace(/^(an?|the) /, '');
const meaningOf = new Map(ITEMS.map(i => [bare(i.p), i.def]));

// Without WebGL the voyage still works, over a plain blue background.
export function makeWorld(canvas, options) {
  try { return createWorld(canvas, options); } catch (e) {
    console.warn('No 3D on this device', e); canvas.hidden = true; let harbour = 900;
    const flat = () => ({ x: 0, s: 0, speed: 0, wantBelly: 0, lean: 0, yaw: 0, lift: 0 });
    const w = { flat: true, boats: (options.teams || [0]).map(flat), coins: [], get harbour() { return harbour; }, setHarbour(s) { harbour = s; }, lowerQuality: () => false };
    w.boat = w.boats[0]; return new Proxy(w, { get: (o, k) => (k in o ? o[k] : () => {}) });
  }
}
export function soundSwitches(host) {
  const box = el(`<div class="switches">${[['music', 'Music'], ['effects', 'Sounds'], ...(RECORDED.length ? [['voice', 'Emma’s voice']] : [])].map(([k, t]) => `<label><input type="checkbox" id="set-${k}" ${host.settings[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`);
  box.querySelectorAll('input').forEach(i => i.addEventListener('change', () => host.setSound(i.id.slice(4), i.checked)));
  return box;
}

const BOSS_OIL = 5, BOSS_NAME = 'THE FOG LEVIATHAN';
// 29.12.2026 — Lock in the wind, hit count and rewards for the whole crossing,
// including the harbour. A standalone voyage can override the chart's setting.
const TIERS = {
  easy:    { label: 'Easy',    speed: 0.86, hits: 5, reward: 1 },
  medium:  { label: 'Medium',  speed: 1,    hits: 6, reward: 1 },
  hard:    { label: 'Hard',    speed: 1.18, hits: 7, reward: 1.4 },
  extreme: { label: 'Extreme', speed: 1.35, hits: 8, reward: 2 },
};
function sailDifficulty(level) {
  try { if (level == null && typeof localStorage !== 'undefined') level = localStorage.getItem('voyage_difficulty_v1'); } catch {}
  return typeof level === 'string' && Object.hasOwn(TIERS, level) ? level : 'medium';
}

// 29.12.2026 — A boss takes one distinct collocation per hit, even if the normal
// learning queue supplied five phrases or would repeat an unfamiliar phrase.
function bossVoyage(items, island, save, hits) {
  const pool = [...new Map([...items, ...shuffle(island.items)].map(item => [item.id, item])).values()];
  const voyage = new Voyage(pool.slice(0, hits), save);
  voyage.queue = voyage.items.map(item => ({ item, kind: 'sentence', tries: 0 }));
  voyage.total = voyage.queue.length;
  return voyage;
}

export function openVoyage(host, island, items, options = {}) {
  const { save, sound, voice, day } = host, later = new Later();
  // The chart passes its chosen items. Standalone entries can pass just options.
  if (!Array.isArray(items)) {
    options = items || options;
    items = pickPhrases(save, island.items, day());
  }
  const { review = false, mode } = options, bossMode = mode === 'boss';
  const difficulty = sailDifficulty(options.difficulty), { label, speed, hits, reward } = TIERS[difficulty];
  const voyage = bossMode ? bossVoyage(items, island, save, hits) : new Voyage(items, save);
  const pointsFor = base => Math.round(base * reward);
  const badge = difficulty === 'medium' ? '' : `<span data-difficulty="${difficulty}" style="padding:3px 8px;border-radius:99px;background:var(--glow);color:var(--night);font-size:.72rem;font-weight:800">${label}</span>`;
  const trophy = () => difficulty === 'extreme' && !voyage.towed && voyage.passed === voyage.total
    ? '<span class="extreme-clear" style="display:inline-block;margin:.35rem 0;padding:4px 10px;border-radius:99px;background:linear-gradient(#ffe58a,#f5b530);color:#3d2400;font-size:.82rem;font-weight:800">🏆 EXTREME CLEAR!</span>' : '';
  let bossHp = bossMode ? 100 : 0, fighting = bossMode;
  const bossHud = bossMode ? `<div class="boss-hud">
    <div class="boss-head"><span class="boss-name">${BOSS_NAME}</span>
      <span class="boss-phase"><span data-boss-phase>Phase 1</span>&nbsp;·&nbsp;<span data-boss-hp>HP 100%</span></span></div>
    <div class="boss-bar" role="progressbar" aria-label="Leviathan health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><i></i></div>
  </div>` : '';
  const root = el(`<div class="voyage" lang="en">
    <div class="cloud-veil" aria-hidden="true"><i class="cloud-l"></i><i class="cloud-r"></i></div>
    <canvas aria-hidden="true"></canvas>
    <div class="hud"><button type="button" class="round" data-pause aria-label="Pause"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button><div class="course" aria-hidden="true"></div><span class="sail-fever" data-fever aria-live="polite" hidden></span><div class="sail-env" role="group" aria-label="Sea environment">${badge}<button type="button" data-weather="clear" aria-pressed="false" title="Weather (R)">Clear</button><button type="button" data-time="auto" title="Time of day (N)">Auto</button><button type="button" data-cam="chase" title="Camera view (C)">Chase</button></div><div class="hull" role="img"></div><output class="points" aria-label="Points">0</output></div>
    ${bossHud}
    <div class="sail-flash" data-sflash aria-live="polite" hidden></div>
    <section class="card" aria-live="polite"></section>
    <div class="channels" role="group" aria-label="Channels">${[0, 1, 2].map(i => `<button type="button" data-channel="${i}"><kbd>${i + 1}</kbd><span></span></button>`).join('')}</div>
  </div>`);
  const $ = q => root.querySelector(q), card = $('.card'), channels = $('.channels'), buttons = [...channels.children], stage = document.getElementById('stage'), feverBadge = $('[data-fever]');
  const weatherBtn = $('[data-weather]'), timeBtn = $('[data-time]'), camBtn = $('[data-cam]');
  const flashPop = (text, good = true) => {
    const f = $('[data-sflash]');
    if (!f) return;
    f.hidden = true;
    f.textContent = text;
    f.className = 'sail-flash' + (good ? ' is-good' : '');
    void f.offsetWidth;
    f.hidden = false;
    later.in(1.4, () => { if (f.textContent === text) f.hidden = true; });
  };
  stage.classList.remove('is-fever'); stage.hidden = false; stage.append(root); document.body.classList.add('at-sea'); cover();
  if (!still.matches) setTimeout(() => root.querySelector('.cloud-veil')?.classList.add('is-open'), 40);
  else root.querySelector('.cloud-veil')?.remove();

  const lights = i => (i.island === island.id ? i.n - 1 : -1);
  const world = makeWorld($('canvas'), { island: island.id, ship: readShipSpec(host.save), lit: island.items.map(i => isLit(save, i.id)), reducedMotion: still.matches }), boat = world.boat;
  let phase = 'start', gate = null, gateS = 0, chosen = -1, lane = 1, time = 0, since = 0, need = 5, paused = null, raf = 0, last = 0, coinsTaken = 0, done = false, dockFrom = 0, slow = 0, frames = 0, resultLit = [], typedRound = [], fever = false;
  const view = { mode: 'sail', fast: 0 };
  function setFever(on, streak = voyage.streak) {
    const next = !!on, changed = next !== fever;
    fever = next;
    stage.classList.toggle('is-fever', fever);
    if (feverBadge) {
      feverBadge.hidden = !fever;
      feverBadge.textContent = fever ? (bossMode ? `★ ${streak}×` : `★ TRADEWIND FEVER ${streak}×`) : '';
    }
    if (changed) {
      world.setFever(fever);
      sound.fever?.(fever);
    }
  }
  const envPrefs = host.settings || {};
  let weather = WEATHERS.includes(envPrefs.weather) ? envPrefs.weather : 'clear';
  let timeMode = TIMES.includes(envPrefs.timeMode) ? envPrefs.timeMode : 'auto';
  let camView = CAMS.includes(envPrefs.camView) ? envPrefs.camView : 'chase';
  function renderEnv() {
    if (weatherBtn) {
      const raining = weather === 'rain';
      weatherBtn.dataset.weather = weather;
      weatherBtn.setAttribute('aria-pressed', String(raining));
      weatherBtn.classList.toggle('is-active', raining);
      weatherBtn.textContent = raining ? 'Rain' : 'Clear';
      weatherBtn.setAttribute('aria-label', `Weather: ${raining ? 'Rain' : 'Clear'} (R)`);
    }
    if (timeBtn) {
      timeBtn.dataset.time = timeMode;
      timeBtn.classList.toggle('is-active', timeMode !== 'auto');
      timeBtn.textContent = TIME_LABELS[timeMode];
      timeBtn.setAttribute('aria-label', `Time: ${TIME_LABELS[timeMode]} (N)`);
    }
    if (camBtn) {
      camBtn.dataset.cam = camView;
      camBtn.classList.toggle('is-active', camView !== 'chase');
      camBtn.textContent = CAM_LABELS[camView];
      camBtn.setAttribute('aria-label', `Camera: ${CAM_LABELS[camView]} (C)`);
    }
  }
  function saveEnv() {
    if (!host.settings) return;
    host.settings.weather = weather;
    host.settings.timeMode = timeMode;
    host.settings.camView = camView;
    host.keepSettings?.();
  }
  function setWeather(mode, now = false) {
    weather = mode === 'rain' ? 'rain' : 'clear';
    saveEnv();
    renderEnv();
    world.setWeather?.(weather, now);
    sound.rain?.(!done && !paused && weather === 'rain');
  }
  function setTimeMode(mode, now = false) {
    timeMode = TIMES.includes(mode) ? mode : 'auto';
    saveEnv();
    renderEnv();
    world.setTimeMode?.(timeMode, now);
  }
  function setCameraView(mode, now = false) {
    camView = CAMS.includes(mode) ? mode : 'chase';
    saveEnv();
    renderEnv();
    world.setCameraView?.(camView, now);
  }
  boat.wantBelly = 0.6;
  world.mood(0, true); sound.start(); sound.energy(0.2);
  renderEnv(); world.setWeather?.(weather, true); world.setTimeMode?.(timeMode, true); world.setCameraView?.(camView, true); sound.rain?.(weather === 'rain');

  if (bossMode) {
    world.setBoss(true, { hpRatio: 1, name: BOSS_NAME });
    sound.boss?.(true);
  }
  function broadside() {
    const remaining = Math.max(0, voyage.total - voyage.passed), ratio = remaining / voyage.total;
    bossHp = Math.round(100 * ratio);
    world.fireBroadside(0, { crit: remaining === 0 || voyage.streak % 3 === 0 });
    sound.cannon?.();
    world.setBoss(true, { hpRatio: ratio, name: BOSS_NAME });
    if (!remaining) {
      fighting = false; sound.boss?.(false);
      const cove = save.cove ||= newCoveSave();
      cove.oil = (Number(cove.oil) || 0) + BOSS_OIL;
      cove.bossWins = (Number(cove.bossWins) || 0) + 1;
    }
    // Use the game clock so a pause also holds back the impact and HP bar.
    later.in(still.matches ? 0 : 0.56, () => {
      $('.boss-bar i').style.width = bossHp + '%';
      $('.boss-bar').setAttribute('aria-valuenow', String(bossHp));
      $('[data-boss-hp]').textContent = `HP ${bossHp}%`;
      $('[data-boss-phase]').textContent = !remaining ? 'Defeated' : ratio > 2 / 3 ? 'Phase 1' : ratio > 1 / 3 ? 'Phase 2' : difficulty === 'extreme' ? 'Enraged' : 'Phase 3';
      if (!remaining) {
        sound.horn(); flashPop(`+${BOSS_OIL} Cove oil`);
      }
    });
  }
  // ---------- the bar at the top ----------
  function hud() {
    $('.points').textContent = voyage.points; const h = $('.hull'); h.setAttribute('aria-label', plural(voyage.hull, 'lifebuoy') + ' left');
    h.innerHTML = Array.from({ length: LIFEBUOYS }, (_, i) => `<svg viewBox="0 0 24 24" width="24" height="24" class="${i < voyage.hull ? '' : 'is-gone'}"><circle cx="12" cy="12" r="7.4"/><path d="M12 4.6v0M12 1.8v5.6M12 16.6v5.6M1.8 12h5.6M16.6 12h5.6"/></svg>`).join('');
    const left = voyage.queue.length + (gate ? 1 : 0), all = voyage.passed + left; $('.course').innerHTML = Array.from({ length: all }, (_, i) => `<i class="${i < voyage.passed ? 'is-passed' : i === voyage.passed && gate ? 'is-here' : ''}"></i>`).join('');
  }
  function measure() {
    const vv = window.visualViewport, h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0;
    root.style.setProperty('--top', top + 'px'); root.style.setProperty('--seen', h + 'px'); root.classList.toggle('has-keys', innerHeight - h > 140);
    const low = card.classList.contains('is-low');
    if (bossMode) {
      card.style.top = '';
      const hud = $('.boss-hud'), landscape = innerWidth > innerHeight && innerHeight <= 480;
      const env = $('.sail-env');
      if (landscape && env.parentElement !== root) root.append(env);
      if (!landscape && env.parentElement === root) $('.hull').before(env);
      const small = hud.clientWidth < 345;
      $('.boss-name').style.fontSize = small ? '0.72rem' : '';
      $('.boss-phase').style.fontSize = small ? '0.61rem' : '';
      $('.boss-phase').style.paddingInline = small ? '0.32rem' : '';
      const sentence = $('.sentence');
      if (sentence && !hud.hidden) sentence.style.fontSize = h < 700 ? '1rem' : '';
      if (card.classList.contains('is-result') || low) {
        card.style.maxHeight = Math.max(140, h - (hud.hidden ? 135 : hud.getBoundingClientRect().bottom + 20)) + 'px';
        card.style.overflowY = 'auto';
      } else { card.style.maxHeight = ''; card.style.overflowY = ''; }
      if (!hud.hidden && !low && !card.hidden) {
        const bar = hud.getBoundingClientRect(), rect = card.getBoundingClientRect();
        if (bar.left < rect.right) card.style.top = (bar.bottom + 6) + 'px';
        // Leave the answers reachable even with a long translation or zoomed text.
        if (!channels.hidden) {
          card.style.maxHeight = Math.max(90, channels.getBoundingClientRect().top - card.getBoundingClientRect().top - 12) + 'px';
          card.style.overflowY = 'auto';
        }
      }
    }
    const c = card.getBoundingClientRect(), b = channels.getBoundingClientRect();
    if (innerWidth >= 700 && /is-(typing|result|low)/.test(card.className)) return world.setInset(0, 0); // the card stands at the side
    world.setInset(low ? 0 : clamp(c.bottom + (bossMode ? 4 : -20), 0, h * 0.7), low ? clamp(innerHeight - c.top, 0, h * 0.7) : (channels.hidden ? 0 : clamp(innerHeight - b.top, 0, h * 0.5)) + Math.max(0, innerHeight - h - top));
  }
  const resize = () => { if (!channels.hidden) fitWords(); world.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)); measure(); if (paused) step(0); };
  function show(html, cls = '') { card.className = 'card ' + cls; card.innerHTML = html; card.hidden = !html; wire(card); measure(); }
  // Listen and Turkish buttons work the same on every card.
  const turkish = item => `<button type="button" class="quiet" data-tr aria-expanded="false">Turkish</button><p class="tr" lang="tr" hidden>${esc(item.tr)}</p>`;
  const listen = (text, label = 'Listen') => (hasVoice(text) ? `<button type="button" class="quiet" data-say="${esc(text)}">${SPEAKER}${label}</button>` : '');
  function wire(box) {
    box.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { const p = b.parentElement.querySelector('.tr'); p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); measure(); }));
    box.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => voice.say(b.dataset.say, true)));
  }

  // Three narrow buttons on a phone: long words get smaller letters instead of a break in the middle.
  function fitWords() { channels.style.fontSize = ''; for (const b of buttons) b.style.fontSize = ''; let size = parseFloat(getComputedStyle(buttons[0]).fontSize); const wide = () => buttons.some(b => b.lastElementChild.scrollWidth > b.clientWidth - 6); while (size > 11 && wide()) { size -= 0.5; for (const b of buttons) b.style.fontSize = size + 'px'; } }

  // ---------- at sea ----------
  function nextGate() {
    gate = voyage.next(); if (!gate) return arrive();
    gateS = boat.s + (voyage.passed || voyage.missed.size ? LEG * 0.72 : LEG * 0.82); chosen = -1; phase = 'read'; since = time; lane = 1;
    world.setGate(gateS, gate.options); world.setHarbour(gateS + voyage.queue.length * LEG + 150); world.mood((voyage.passed / Math.max(voyage.total, voyage.passed + voyage.queue.length)) * 3.7);
    need = (2.2 + [gate.text, ...gate.options].join(' ').split(' ').length * 0.24) / speed;
    if (bossMode) need *= 0.8;
    const again = gate.tries ? `<p class="again">This one is back.${voyage.hull < LIFEBUOYS ? ' Get it right and the hull is repaired.' : ''}</p>` : '';
    const first = !save.voyages && !voyage.passed && !voyage.missed.size && gate.kind === 'sentence'
      ? (bossMode ? '<p class="again">Tap to try. Tap again to fire.</p>' : '<p class="again">Tap a channel to try its phrase. Tap it again to sail through.</p>') : '';
    show(gate.kind === 'sentence' ? `<p class="sentence">${esc(gate.text).replace('___', '<span class="gap"></span>')}</p>${again || first}<div class="aids">${turkish(gate.item)}</div>`
      : `<p class="ask">Which form is correct?</p><p class="sentence"><span class="gap"></span></p><p class="means">${esc(gate.item.def)}</p>${again}<div class="aids">${turkish(gate.item)}</div>`, gate.kind === 'form' ? 'is-form' : '');
    buttons.forEach((b, i) => { b.className = ''; b.disabled = false; b.lastElementChild.textContent = gate.options[i]; b.setAttribute('aria-pressed', 'false'); }); channels.hidden = false; fitWords(); hud(); measure();
    voice.prepare(gate.kind === 'sentence' ? fill(gate.item.s, gate.item.p) : gate.item.p); sound.energy(0.16 + Math.min(0.3, voyage.streak * 0.05));
  }
  function choose(i) {
    if (phase !== 'read' || paused) return; if (chosen === i) return go();
    chosen = lane = i; sound.tap(); if (world.markChannel) world.markChannel(i); else world.pick(i);
    const gap = $('.gap'), text = gate.options[i];
    gap.textContent = gate.kind === 'sentence' && /(^|[.?!] )___/.test(gate.text) ? text[0].toUpperCase() + text.slice(1) : text; gap.classList.add('is-tried');
    buttons.forEach((b, k) => { b.classList.toggle('is-chosen', k === i); b.setAttribute('aria-pressed', String(k === i)); }); measure();
  }
  function go() { if (phase !== 'read' || chosen < 0) return; phase = 'go'; sound.sail(); sound.energy(fever ? 0.72 : 0.56); boat.wantBelly = fever ? 1.24 : 1.15; if (world.markChannel) world.markChannel(chosen, true); buttons.forEach(b => { b.disabled = true; }); }
  function cross() {
    const protectedHull = difficulty === 'easy' && !voyage.missed.size;
    const g = gate, res = voyage.answer(chosen); gate = null; world.verdict(chosen, g.right);
    buttons.forEach((b, i) => { b.classList.toggle('is-right', i === g.right); b.classList.toggle('is-wrong', i === chosen && !res.right); });
    const whole = g.kind === 'sentence' ? fill(g.item.s, g.item.p) : g.item.p;
    if (res.right) {
      voyage.points += pointsFor(res.points) - res.points; // answer() already credited the base points.
      if (bossMode) broadside();
      const wasFever = fever, feverActive = res.streak >= 5, feverIgnite = feverActive && !wasFever;
      if (feverActive) setFever(true, res.streak);
      meet(save, g.item.id, day()); host.keep(); phase = 'open'; since = time; sound.right(voyage.streak); boat.wantBelly = feverActive ? 1.28 : 1.2; boat.speed = Math.max(boat.speed, speed * (feverActive ? 32.5 : voyage.streak >= 3 ? 31 : 28.5)); sound.energy(feverActive || voyage.streak >= 3 ? 1 : 0.7); world.sparkle(boat.x, 3, -boat.s - 3, '#ffd76a', feverActive ? 40 : voyage.streak >= 3 ? 34 : 26, feverActive ? 7.2 : voyage.streak >= 3 ? 6.8 : 6);
      world.surge(feverActive ? 1.35 : voyage.streak >= 6 ? 1.3 : voyage.streak >= 3 ? 1.0 : 0.38);
      card.classList.add('is-right'); const gap = $('.gap'); if (gap) gap.classList.add('is-ticked');
      const dolphinWave = res.streak >= 3 && res.streak % 3 === 0;
      if (res.repaired) {
        card.querySelector('.again')?.replaceChildren('The hull is repaired.');
        world.setDamage(LIFEBUOYS - voyage.hull);
        if (sound.repair) later.in(0.32, () => sound.repair());
        if (feverIgnite) {
          flashPop(`TRADEWIND FEVER! ${res.streak}×`);
          later.in(1.15, () => { if (phase === 'open') flashPop('Hull repaired!'); });
        } else {
          flashPop('Hull repaired!');
        }
      } else {
        card.querySelector('.again')?.remove();
        if (feverIgnite) flashPop(`TRADEWIND FEVER! ${res.streak}×`);
        else if (dolphinWave) flashPop(`${res.streak} in a row!`);
      }
      if (feverIgnite || dolphinWave) {
        world.leap();
        if (dolphinWave && !feverIgnite) later.in(1.15, () => { if (phase === 'open') flashPop('Dolphins!'); });
      }
      voice.say(whole); later.in(0.5, () => { if (phase === 'open') { channels.hidden = true; measure(); } });
      const list = []; let at = lane; for (let i = 0; i < 5; i++) { if (i === 1 || i === 3) at = clamp(at + (at === 1 ? (voyage.passed + i) % 2 ? 1 : -1 : at === 0 ? 1 : -1), 0, 2); list.push({ x: CHANNELS[at], s: gateS + 20 + i * 8 }); } world.setCoins(list);
    } else {
      // Keep the first miss in the retry queue, but spare the lifebuoy on Easy.
      if (protectedHull) voyage.hull++;
      setFever(false);
      if (bossMode) world.bossStrike();
      phase = 'aground'; since = time; world.raiseReef(chosen, gateS + 6.2); later.in(0.18, () => { sound.crash(); if (!bossMode) world.shake(1.1); world.splash(boat.x, boat.s + 2, 42, 6.5); world.setDamage(LIFEBUOYS - voyage.hull); world.splinter(boat.x, boat.s + 0.4); }); sound.energy(0.04); boat.wantBelly = 0.1;
      const known = meaningOf.get(bare(res.chosen)), pick = esc(res.chosen);
      const why = g.kind === 'form' ? `We do not say <s>${pick}</s>.` : known ? `<b>${pick[0].toUpperCase() + pick.slice(1)}</b> means “${esc(known)}”.` : `<s>${pick}</s> does not fit here.`;
      later.in(0.95, () => { channels.hidden = true;
        show(`<h2>${bossMode ? 'Tentacle strike!' : 'Aground'}</h2><p class="why">${why}</p><p class="answer">${esc(g.item.p)}</p><p class="means">${esc(g.item.def)}</p>${g.kind === 'sentence' ? `<p class="whole">${esc(fill(g.item.s, '{'))}</p>`.replace('{', `<b>${esc(g.item.p)}</b>`) : ''}<div class="aids">${listen(whole)}${turkish(g.item)}</div>${protectedHull ? '<p class="again">Easy saved your first lifebuoy.</p>' : res.towed ? '<p class="again">That was your last lifebuoy, so a tug takes you to the harbour.</p>' : ''}<button type="button" class="main" data-off data-first>${res.towed ? 'Go to the harbour' : 'Sail on'}</button>`, 'is-low is-wrong');
        $('[data-off]').addEventListener('click', pushOff); $('[data-off]').focus({ preventScroll: true }); voice.say(whole); });
    }
    hud();
  }
  function pushOff() { if (phase !== 'aground' || paused) return; voice.hush(); world.sinkReef(); world.setCoins([]); sound.sail(); boat.wantBelly = 0.9; lane = lane === 1 ? (voyage.passed % 2 ? 0 : 2) : 1; show(''); phase = 'open'; since = time - 1.6 / speed; if (voyage.towed) { phase = 'open'; world.setHarbour(boat.s + 230); } }

  function arrive() {
    phase = 'arrive'; channels.hidden = true; gate = null; hud();
    if (bossMode) {
      fighting = false; sound.boss?.(false); world.setBoss(false); $('.boss-hud').hidden = true;
      show(bossHp === 0
        ? `<h2>Boss Conquered!</h2>${trophy()}<p class="means">${voyage.total} hits cleared the fog. You earned ${BOSS_OIL} Cove oil. Recall the phrases in the harbour to light their lanterns.</p>`
        : '<h2>The Leviathan escaped</h2><p class="means">Practise the phrases in the harbour and try the crossing again.</p>', 'is-brief');
    } else show(`<p class="ask">${esc(island.name)}</p><p class="sentence">Land ahead.</p>`, 'is-brief');
    if (!bossMode || bossHp > 0) sound.horn();
    sound.energy(0.7); world.mood(4); world.setHarbour(boat.s + 165); dockFrom = boat.s;
  }

  // ---------- in the harbour ----------
  let current = null, sent = -1;
  function harbour() {
    setFever(false);
    phase = 'harbour'; $('.hud').classList.add('in-harbour'); sound.energy(0.3); boat.speed = 0; boat.wantBelly = 0.05;
    typedRound = voyage.harbour.map(item => ({ item, second: false })); nextTyping();
  }
  const total = () => voyage.harbour.length;
  function nextTyping() {
    const next = typedRound.shift(); if (!next) return finish();
    current = { ...next, tries: 0, hinted: false, shown: false, over: false }; const { item } = current, left = total() - typedRound.filter(t => !t.second).length;
    show(`<form><p class="ask">${next.second ? 'Once more, without help' : `Phrase ${left} of ${total()}: type it from memory`}</p><p class="means">${esc(item.def[0].toUpperCase() + item.def.slice(1))}</p><p class="sentence">${esc(item.h).replace('___', '<span class="gap"></span>')}</p>
      <div class="type"><label class="sr" for="typed">The missing phrase</label><input id="typed" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Type it here"><button type="submit" class="main">Check</button></div>
      <p class="reply" role="status"></p><div class="aids"><button type="button" class="quiet" data-hint>First letters</button>${turkish(item)}</div></form>`, 'is-typing');
    voice.prepare(item.p); voice.prepare(fill(item.h, item.p)); const input = $('#typed'); input.focus({ preventScroll: true });
    input.addEventListener('input', () => { if (!current.over) $('.gap').textContent = input.value; });
    $('[data-hint]').addEventListener('click', () => { current.hinted = true; reply(`It starts like this: <b class="letters">${esc(firstLetters(item.p))}</b>`); $('[data-hint]').remove(); input.focus({ preventScroll: true }); });
    $('form').addEventListener('submit', e => { e.preventDefault(); if (time - sent < 0.45) return; sent = time; if (current.over) nextTyping(); else check(input); }); // a double tap counts once
  }
  const reply = (html, cls = '') => { const r = $('.reply'); r.className = 'reply ' + cls; r.innerHTML = html; measure(); };
  function check(input) {
    const c = current, { item } = c, r = checkTyped(item, input.value), letters = `<b class="letters">${esc(firstLetters(item.p))}</b>`;
    if (r === 'empty') return reply(c.shown ? `Copy it here: <b>${esc(item.p)}</b>` : 'Type the phrase first, or ask for the first letters.');
    if (r === 'other') return reply(`That fits the sentence too, well done. The phrase from this voyage is another one: ${letters}`);
    if (r !== 'right') {
      sound.miss(); c.tries++; if (c.shown) return reply(`Not yet. Copy it letter by letter: <b>${esc(item.p)}</b>`, 'is-off');
      if (c.tries >= 2) { c.shown = true; input.value = ''; $('.gap').textContent = ''; $('[data-hint]')?.remove(); voice.say(item.p); return reply(`The phrase is <b>${esc(item.p)}</b>. Type it once now.`, 'is-off'); }
      return reply(r === 'close' ? 'Very close. Check the spelling and the small words.' : `Not this one. It starts like this: ${letters}`, 'is-off');
    }
    const how = c.shown ? 'copied' : c.tries || c.hinted ? 'helped' : 'clean', was = isLit(save, item.id); settle(save, item.id, how, day()); host.keep();
    c.over = true; input.readOnly = true; const gap = $('.gap'); gap.textContent = fill(item.h, item.p).startsWith(item.p[0].toUpperCase()) && item.h.startsWith('___') ? item.p[0].toUpperCase() + item.p.slice(1) : item.p; gap.classList.add('is-tried', 'is-ticked');
    $('.aids').innerHTML = listen(fill(item.h, item.p)) + turkish(item); wire($('.aids')); $('.type button').textContent = 'Next'; $('.type button').focus({ preventScroll: true });
    voyage.points += pointsFor(how !== 'clean' ? 50 : c.second ? 100 : 200); hud();
    if (isLit(save, item.id) && !was) { const k = lights(item); if (k >= 0) world.light(k); sound.lantern(resultLit.length); resultLit.push(item); reply(`${LANTERN(true)}Its lantern is lit.`, 'is-good'); }
    else if (how === 'clean') { sound.right(1); reply('Right, from memory.', 'is-good'); }
    else { sound.right(0); reply(c.second ? 'Right. It comes back tomorrow.' : 'Right. You will get it once more at the end, without help.', 'is-good'); }
    if (how !== 'clean' && !c.second) typedRound.push({ item, second: true });
    voice.say(fill(item.h, item.p));
  }
  function finish() {
    phase = 'done'; const lit = litOn(save, island), all = lit === 20 && resultLit.some(i => i.island === island.id), tomorrow = voyage.harbour.filter(i => !isLit(save, i.id)); save.voyages++; if (!save.days.includes(day())) save.days = [...save.days, day()].slice(-400); save.here = island.id; host.keep();
    sound.energy(all ? 1 : 0.6); if (all) { sound.horn(); let n = 0; const party = () => { if (n++ > 9) return; later.in(0.42, party); world.sparkle((Math.random() - 0.5) * 30, 13 + Math.random() * 7, -world.harbour + 6, ['#ffd76a', '#f79aa1', '#9fe3ff'][n % 3], 46, 8, 0.9, 5); }; party(); }
    const title = bossMode ? (bossHp === 0 ? 'Boss Conquered!' : 'Back from the storm') : all ? `${esc(island.name)} is yours` : resultLit.length ? `${plural(resultLit.length, 'new lantern')}` : 'Safe in the harbour';
    const soon = voyage.harbour.map(i => save.words[i.id].due).filter(Boolean).sort()[0], next = soon ? dayName(soon, day()) : '';
    const more = bossMode || (review ? host.dueCount() : 20 - lit);
    show(`<h2>${title}</h2>${trophy()}${bossMode && bossHp === 0 ? `<p class="again">Fog Leviathan defeated · +${BOSS_OIL} Cove oil</p>` : ''}<p class="means">${review ? '' : `${lit} of 20 lanterns ${lit === 1 ? 'shines' : 'shine'} on ${esc(island.name)}. `}${voyage.points} points${coinsTaken ? `, ${plural(coinsTaken, 'coin')}` : ''}.</p>
      <ul class="caught">${voyage.harbour.map(i => `<li>${LANTERN(isLit(save, i.id))}<span>${esc(i.p)}</span>${hasVoice(i.p) ? `<button type="button" class="quiet" data-say="${esc(i.p)}" aria-label="Listen to ${esc(i.p)}">${SPEAKER}</button>` : ''}</li>`).join('')}</ul>
      <p class="again">${!tomorrow.length ? (!next ? 'You know these phrases by heart.' : next === 'tomorrow' ? 'Type these phrases again tomorrow and they will stay with you.' : `They come back for review ${next}.`) : tomorrow.length === voyage.harbour.length ? 'These lanterns wait for you tomorrow.' : 'Come back tomorrow: type the phrases again and light the dark lanterns.'}</p>
      <div class="row"><button type="button" class="main" data-first data-more>${bossMode ? 'Battle again' : review ? (more ? 'Review more' : 'Back to the chart') : more ? 'Next five phrases' : 'Back to the chart'}</button><button type="button" class="plain" data-cove>Explore cove</button>${more ? '<button type="button" class="plain" data-home>Back to the chart</button>' : ''}</div>`, 'is-result');
    $('[data-more]').addEventListener('click', () => close(more ? 'again' : 'home')); $('[data-cove]').addEventListener('click', () => close('cove')); $('[data-home]')?.addEventListener('click', () => close('home')); $('[data-more]').focus({ preventScroll: true });
  }

  // ---------- the clock ----------
  function step(dt) {
    time += dt; later.run(dt); if (done) return; let want = 0; const aim = clamp((phase === 'read' && chosen < 0) ? 0 : CHANNELS[lane], -6, 6);
    if (phase === 'read') { const d = gateS - 20 - boat.s, left = need - (time - since); want = d > 0 ? clamp(d / Math.max(0.7, left), 5 * speed, 17 * speed) : boat.s < gateS - 16 ? 0.7 : 0; if (chosen < 0) boat.wantBelly = d > 0 ? 0.75 : 0.3; }
    else if (phase === 'go') { want = 27 * speed; if (boat.s >= gateS) cross(); }
    else if (phase === 'open') { want = 21 * speed; const t = time - since; if (t > 3.3 / speed) voyage.over ? arrive() : nextGate(); }
    else if (phase === 'aground') { want = 0; const stop = gateS + 3.4; if (boat.s < stop) boat.speed = Math.min(boat.speed, 5 + (stop - boat.s) * 6); else boat.speed = 0; }
    else if (phase === 'arrive') { const d = world.harbour - 34 - boat.s; want = clamp(d * 0.62, 0, 27 * speed); if (d < 60) boat.wantBelly = 0.25; if (d < 1.2) harbour(); }
    boat.speed += (want - boat.speed) * Math.min(1, dt * (phase === 'go' ? 3.4 : phase === 'arrive' ? 5 : 2.2)); boat.s += boat.speed * dt;
    const x = phase === 'arrive' || phase === 'harbour' || phase === 'done' ? 3.5 : aim, dx = (x - boat.x) * Math.min(1, dt * (boat.speed > 14 ? 5.9 : 3.1)); boat.x += dx; boat.lean += (clamp(dx / Math.max(dt, 0.001) / 9, -1, 1) - boat.lean) * Math.min(1, dt * 7.1);
    if (phase === 'open') for (const c of world.coins) if (!c.taken && Math.abs(c.s - boat.s - 0.6) < 1.8 && Math.abs(c.x - boat.x) < 1.9) {
      c.taken = true; coinsTaken++; voyage.points += pointsFor(10);
      const takenNow = world.coins.filter(q => q.taken).length, fullWave = takenNow === world.coins.length && world.coins.length >= 5;
      sound.coin(fullWave ? 5 : takenNow - 1);
      world.coinGlint(c.x, c.s, fullWave);
      $('.points').textContent = voyage.points;
    }
    view.mode = phase === 'harbour' || phase === 'done' || (phase === 'arrive' && world.harbour - boat.s < 78) ? 'harbour' : 'sail';
    view.fast = clamp((boat.speed - 15) / 12, 0, 1);
    world.update(dt, view);
  }
  function loop(t) {
    raf = requestAnimationFrame(loop); const ms = t - last; last = t; if (paused || ms <= 0) return; step(Math.min(0.05, ms / 1000));
    if (ms < 200) { slow = slow * 0.96 + ms * 0.04; if (++frames > 90 && slow > 25) { world.lowerQuality(); frames = 0; slow = 16; } }
  }
  // ---------- pause, keys and touch ----------
  function pause() {
    if (paused || done) return; voice.hush(); if (bossMode) sound.boss?.(false); sound.rain?.(false); sound.stop();
    const box = el(`<div><h2>Paused</h2><p class="means">${host.stored ? 'Phrases you have typed are saved.' : 'This device is not saving your lanterns.'}</p></div>`); box.append(soundSwitches(host), el('<div class="row"><button type="button" class="main" data-first data-on>Sail on</button><button type="button" class="plain" data-leave>Leave the voyage</button></div>'));
    let leave = false; paused = openSheet(box, { label: 'Paused', onClose: () => { paused = null; if (leave) close('home'); else { sound.start(); if (fighting) sound.boss?.(true); if (fever) sound.fever?.(true); sound.rain?.(weather === 'rain'); } } });
    box.querySelector('[data-on]').addEventListener('click', () => paused.close()); box.querySelector('[data-leave]').addEventListener('click', () => { leave = true; paused.close(); });
  }
  const steer = d => { if (phase === 'open') lane = clamp(lane + d, 0, 2); else if (phase === 'read') { const n = chosen < 0 ? (d < 0 ? 0 : 2) : clamp(chosen + d, 0, 2); if (n !== chosen) choose(n); } };
  function keys(e) {
    if (paused || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.veil')) return;
    const active = document.activeElement;
    const typing = (e.target && e.target.matches && e.target.matches('input, textarea, select, [contenteditable]'))
      || (active && active.matches && active.matches('input, textarea, select, [contenteditable]'));
    if (e.repeat && !/^Arrow/.test(e.key) && (!typing || e.key === 'Enter')) return e.preventDefault(); // a key held down counts once
    if (e.key === 'Escape') { e.preventDefault(); return pause(); } if (typing) return;
    if (/^[1-3]$/.test(e.key)) { e.preventDefault(); choose(Number(e.key) - 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); steer(e.key === 'ArrowLeft' ? -1 : 1); }
    else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') && !(e.target.matches && e.target.matches('button'))) { e.preventDefault(); if (chosen >= 0) go(); }
    else if (phase !== 'type' && !(phase === 'harbour' && current && !current.over) && e.key.length === 1) {
      const ch = e.key.toLowerCase();
      if (ch === 'r') { e.preventDefault(); sound.tap(); setWeather(weather === 'rain' ? 'clear' : 'rain'); }
      else if (ch === 'n') { e.preventDefault(); sound.tap(); setTimeMode(TIMES[(TIMES.indexOf(timeMode) + 1) % TIMES.length]); }
      else if (ch === 'c') { e.preventDefault(); sound.tap(); setCameraView(CAMS[(CAMS.indexOf(camView) + 1) % CAMS.length]); }
    }
  }
  let down = null; const canvas = $('canvas');
  root.addEventListener('pointerdown', e => { down = e.target === canvas ? [e.clientX, e.clientY] : null; });
  root.addEventListener('pointerup', e => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null; if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) steer(dx < 0 ? -1 : 1); else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { const third = clamp(Math.floor((e.clientX / innerWidth) * 3), 0, 2); if (phase === 'open') lane = third; else choose(third); } });
  buttons.forEach((b, i) => b.addEventListener('click', () => choose(i))); $('[data-pause]').addEventListener('click', pause);
  weatherBtn?.addEventListener('click', e => { sound.tap(); setWeather(weather === 'rain' ? 'clear' : 'rain'); if (e.detail) weatherBtn.blur(); });
  timeBtn?.addEventListener('click', e => { sound.tap(); setTimeMode(TIMES[(TIMES.indexOf(timeMode) + 1) % TIMES.length]); if (e.detail) timeBtn.blur(); });
  camBtn?.addEventListener('click', e => { sound.tap(); setCameraView(CAMS[(CAMS.indexOf(camView) + 1) % CAMS.length]); if (e.detail) camBtn.blur(); });
  const hidden = () => { if (phase !== 'done') { if (document.hidden) pause(); } else if (document.hidden) { sound.rain?.(false); sound.stop(); } else { sound.start(); sound.rain?.(weather === 'rain'); } };
  addEventListener('keydown', keys); addEventListener('resize', resize); document.addEventListener('visibilitychange', hidden); if (window.visualViewport) { visualViewport.addEventListener('resize', measure); visualViewport.addEventListener('scroll', measure); }

  function close(next) {
    if (done) return; done = true; cancelAnimationFrame(raf); setFever(false); voice.hush(); if (bossMode) sound.boss?.(false); sound.rain?.(false); sound.stop(); removeEventListener('keydown', keys); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', hidden); if (window.visualViewport) { visualViewport.removeEventListener('resize', measure); visualViewport.removeEventListener('scroll', measure); }
    world.dispose(); root.remove(); stage.hidden = true; document.body.classList.remove('at-sea'); cover(); delete window.__voyage; save.here = island.id; host.keep(); host.closed(next, { island, review, mode });
  }
  resize(); nextGate(); last = performance.now(); raf = requestAnimationFrame(loop);
  window.__voyage = { voyage, world, bossMode, get difficulty() { return difficulty; }, get bossHp() { return bossHp; }, step, choose, go, pushOff, close, setWeather, setTimeMode, setCameraView, get weather() { return weather; }, get timeMode() { return timeMode; }, get camView() { return camView; }, get phase() { return phase; }, get gate() { return gate; }, get typing() { return current; }, get time() { return time; }, get fever() { return fever; } }; // for tests
}
