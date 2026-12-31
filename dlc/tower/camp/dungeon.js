// Tower Cohesion Labyrinth: the screens and controls of the 3D dungeon roguelike.
// The rules live in dungeon-rules.js, the 3D chamber in dungeon-3d.js and the saves in slots.js. This file joins them.
//
// The engine settles a whole turn at once (the player's move and the enemy's answer). The screen plays it back in two beats:
// the player's hit straight away, the enemy's 650 ms later. What the player learned stays on screen until the next move.
import {
  ACTS, ENEMIES, FAST_SECONDS, GAP, REST_SHARE, SKIP_RELIC_GOLD, TEMPER_POWER, TowerDungeonRun, getDifficulty,
} from './dungeon-rules.js';
import { clearAuto, listSlots, loadFromSlot, saveAuto, saveToSlot } from './slots.js';
import { createDungeon3D } from './dungeon-3d.js';
import { createMusic } from '../run/music.js';

const ENEMY_BEAT = 650;  // from the player's answer to the enemy's move
const LAST_BEAT = 1100;  // from a fall (theirs or ours) to the next screen

const ACTIONS = [
  { id: 'strike', key: '1', look: 'is-strike', name: '⚔️ Linker Strike' },
  { id: 'guard', key: '2', look: 'is-guard', name: '🛡️ Grammar Ward' },
  { id: 'skill', key: '3', look: 'is-skill', name: '✨ Band 9 Spell' },
  { id: 'potion', key: '4', look: 'is-tonic', name: '🧪 Tonic' },
];
const ROOMS = {
  combat: ['⚔️', 'Battle'], elite: ['☠️', 'Elite'], treasure: ['💎', 'Reliquary'],
  campfire: ['🔥', 'Hearth'], merchant: ['⚖️', 'Scribe Merchant'], boss: ['👑', 'Boss'],
};
const STATUSES = {
  burn: ['🔥', 'Burn', 'loses this much HP each turn, then it halves'],
  vulnerable: ['⚡', 'Vulnerable', 'takes 30% more damage'],
  weak: ['🌫️', 'Weak', 'deals 25% less damage'],
};
const INTENT_LOOK = { attack: 'is-attack', block: 'is-guard', ultimate: 'is-ultimate' };

// 29.12.2026: camp.css draws the dungeon. These rules only place things that depend on how tall the status strip and the enemy
// plate are on this screen. The strip stays above the room screens, so a phone player can always reach Pause and see HP and
// gold, and the question card scrolls inside itself before it could cover the enemy's next move.
const PLACING = `
  #tower-dungeon .dg-hud { z-index: 13; }
  #tower-dungeon .dg-enemy-plate { top: calc(var(--dg-hud-h, 70px) + 10px); }
  #tower-dungeon .dg-modal { padding-top: calc(var(--dg-hud-h, 70px) + 12px); }
  #tower-dungeon .dg-modal > div { max-height: calc(100dvh - var(--dg-hud-h, 70px) - 30px); }
  #tower-dungeon .dg-modal.is-pause { z-index: 14; padding-top: max(18px, env(safe-area-inset-top)); }
  #tower-dungeon .dg-modal.is-pause > div { width: min(100%, 480px); max-height: 90dvh; }
  #tower-dungeon .dg-bottom { display: flex; flex-direction: column; max-height: calc(100dvh - var(--dg-plate-b, 190px) - 22px); }
  #tower-dungeon .dg-bottom > * { flex: none; }
  #tower-dungeon .dg-log { align-self: center; }
  #tower-dungeon .dg-qbox { flex: 0 1 auto; min-height: 0; overflow-y: auto; }
  #tower-dungeon .dg-slim { display: none; }
  #tower-dungeon [tabindex="-1"]:focus-visible { outline: none; }
  #tower-dungeon kbd { font-family: inherit; }
  #tower-dungeon .dg-hud kbd, #tower-dungeon .dg-map kbd { font-size: .68rem; font-weight: 800; opacity: .72; }
  #tower-dungeon .dg-hud button:disabled { opacity: .42; cursor: default; }
  #tower-dungeon .dg-float { transform: translateX(-50%); }
  #tower-dungeon .dg-foe-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  #tower-dungeon .dg-foe-row:empty { display: none; }
  #tower-dungeon .dg-pause-list { display: grid; gap: 9px; }
  #tower-dungeon .dg-missed { display: grid; gap: 9px; margin: 0; padding: 0; list-style: none; }
  #tower-dungeon .dg-missed li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(255, 255, 255, .055); font-size: .86rem; line-height: 1.42; }
  #tower-dungeon .dg-missed b { display: block; color: #ffe494; }
  #tower-dungeon .dg-missed small { display: block; color: #a8b8d6; }
  #tower-dungeon .dg-missed button { flex: none; }
  #tower-dungeon .dg-note { position: absolute; z-index: 25; left: 50%; bottom: max(20px, env(safe-area-inset-bottom)); transform: translateX(-50%); width: max-content; max-width: min(460px, calc(100% - 28px)); padding: 10px 17px; border-radius: 14px; background: #16224a; border: 1px solid rgba(255, 209, 102, .55); color: #fff6dc; font-size: .88rem; font-weight: 650; line-height: 1.4; text-align: center; box-shadow: 0 12px 30px -8px #000; pointer-events: none; }
  #tower-dungeon .dg-note:empty { display: none; }
  #tower-dungeon.is-flat { background: #060b18 url(art/reunion-citadel.jpg) center / cover; }
  @media (max-width: 700px), (max-height: 480px) {
    #tower-dungeon .dg-wide { display: none; }
    #tower-dungeon .dg-slim { display: inline; }
    #tower-dungeon .dg-hud-btns button { min-width: 44px; }
  }
  @media (max-width: 700px) {
    #tower-dungeon .dg-hud > .dg-floor, #tower-dungeon .dg-hud > .dg-diff, #tower-dungeon .dg-hud > .dg-gold, #tower-dungeon .dg-hud > .dg-score, #tower-dungeon .dg-hud > .dg-streak { padding-inline: 7px; }
    #tower-dungeon .dg-hud > .dg-foe-row, #tower-dungeon .dg-relic-bar { order: 1; }
    #tower-dungeon .dg-relic-bar { flex: 1 1 50%; flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    #tower-dungeon .dg-relic-bar button { flex: none; min-width: 36px; min-height: 36px; }
    #tower-dungeon .dg-log { padding: 4px 13px; font-size: .8rem; }
    #tower-dungeon .dg-bottom { gap: 7px; }
    #tower-dungeon .dg-qbox { gap: 8px; }
    #tower-dungeon .is-known .dg-qsent, #tower-dungeon .is-known .dg-qwhy { display: none; }
  }
  @media (max-height: 480px) and (orientation: landscape) {
    #tower-dungeon .dg-enemy-plate { left: auto; width: 250px; }
    #tower-dungeon .dg-bottom { right: 278px; margin: 0; max-height: calc(100dvh - var(--dg-hud-h, 60px) - 20px); }
    #tower-dungeon .dg-act { min-height: 48px; }
    #tower-dungeon .dg-act small { display: none; }
  }
`;

let active = null;

export function openTowerDungeon(host, { difficulty = 'medium', savedRun = null, slotIndex = -1, onQuitToTitle = null } = {}) {
  if (active) return active;

  const esc = host.esc;
  const items = host.items();
  const bank = new Map(items.map(q => [q.id, q]));
  const music = createMusic(host.audio);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IS_DLC = Boolean(window.__isDlcMode) || new URLSearchParams(location.search).has('dlc') || (window.self !== window.top);

  const app = document.getElementById('app-root');
  const backTo = document.activeElement;
  const root = document.createElement('div');
  root.id = 'tower-dungeon';
  root.className = 'dg-root';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Tower Cohesion Labyrinth');
  root.innerHTML = `
    <style>${PLACING}</style>
    <canvas class="dg-canvas" aria-hidden="true"></canvas>
    <header class="dg-hud" aria-label="Your run">
      <span class="dg-floor" data-el="floor"></span>
      <span class="dg-diff" data-el="diff"></span>
      <span class="dg-gold" title="Gold">🪙 <b data-el="gold"></b></span>
      <span class="dg-score" title="Score"><span class="dg-wide">Score</span><span class="dg-slim">⭐</span> <b data-el="score"></b></span>
      <span class="dg-streak" data-el="streak" hidden></span>
      <span class="dg-hp" role="img" data-el="hp"><i></i><b></b></span>
      <span class="dg-shield" data-el="shield" title="Shield stops damage. Half of what is left fades each turn."></span>
      <span class="dg-focus" role="img" data-el="focus" title="A right Linker Strike gives 1 Focus. Band 9 Spells spend it."></span>
      <span class="dg-foe-row" data-el="statuses"></span>
      <span class="dg-relic-bar" data-el="relics" role="group" aria-label="Your relics"></span>
      <span class="dg-hud-btns">
        <button type="button" data-do="map" data-el="mapBtn" aria-label="Map"><span class="dg-slim">🗺️</span><span class="dg-wide">Map <kbd>M</kbd></span></button>
        <button type="button" data-do="pause" data-el="pauseBtn" aria-label="Save or pause"><span class="dg-slim">⏸</span><span class="dg-wide">Save / Pause <kbd>Esc</kbd></span></button>
      </span>
    </header>

    <div class="dg-battle" data-el="battle" hidden>
      <section class="dg-enemy-plate" data-el="plate" aria-label="Enemy">
        <div class="dg-enemy-head"><h2 data-el="foeName"></h2><small data-el="foeTier"></small></div>
        <span class="dg-boss-phase" data-el="foePhase"></span>
        <span class="dg-hp" role="img" data-el="foeHp"><i></i><b></b></span>
        <div class="dg-foe-row" data-el="foeStatuses"></div>
        <div class="dg-intent" data-el="intent"></div>
      </section>
      <div class="dg-bottom" data-el="deck">
        <div class="dg-log" role="status" data-el="log"></div>
        <div class="dg-qbox" data-el="qbox" tabindex="-1"></div>
        <div class="dg-actions" data-el="actions" role="group" aria-label="Your move"></div>
      </div>
    </div>

    <div class="dg-modal" data-el="modal" hidden></div>
    <div class="dg-modal is-pause" data-el="pause" hidden></div>
    <div class="dg-note" role="status" data-el="note"></div>
  `;
  const el = Object.fromEntries([...root.querySelectorAll('[data-el]')].map(n => [n.dataset.el, n]));
  const canvas = root.querySelector('canvas');
  const hud = root.querySelector('.dg-hud');

  document.body.appendChild(root);
  document.body.classList.add('run-open');
  if (app) app.inert = true;

  // ---------- State ----------
  let run = null;
  let slot = Number.isInteger(slotIndex) ? slotIndex : -1; // the memory card this run was last saved to or loaded from
  let phase = 'choose';       // in a battle: 'choose' a move, 'question' on screen, 'busy' while a turn plays
  let ch = null;              // the question on screen
  let lesson = null;          // { ch, picked, right }: the last answer, explained until the next move
  let reward = null;          // what the last victory paid
  let roomNote = '';          // what the hearth just did
  let peek = false;           // the map opened over a room that is not finished
  let pausePage = null;       // null | 'menu' | 'save' | 'load' | 'settings'
  let armed = '';             // the slot button that waits for a second tap
  let done = false;
  const firstSeen = new WeakMap(); // question -> when it appeared, for the "under 4 seconds" bonus

  // ---------- Sound, voice and small helpers ----------
  const sfx = (name, ...args) => {
    if (!host.config.sound) return;
    try { music[name]?.(...args); } catch (_) { /* a browser without audio still plays the game */ }
  };
  const tone = (kind, n) => host.tone?.(kind, n);
  const say = (text, force) => host.speak?.(text, force);
  const label = text => (host.label ? host.label(text) : text);
  const key = n => (n <= 9 ? `data-key="${n}"` : '');

  const timers = new Set();
  const pulseTimers = new Map();
  const later = (ms, fn) => {
    const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
  };
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers.clear();
    pulseTimers.clear();
  };

  function pulse(node, cls, ms) {
    if (!node || reducedMotion) return;
    const prev = pulseTimers.get(cls);
    if (prev) {
      clearTimeout(prev);
      timers.delete(prev);
      pulseTimers.delete(cls);
    }
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    const t = setTimeout(() => {
      timers.delete(t);
      pulseTimers.delete(cls);
      node.classList.remove(cls);
    }, ms);
    timers.add(t);
    pulseTimers.set(cls, t);
  }

  function showPhaseBanner(phaseShift) {
    root.querySelectorAll('.dg-phase-banner').forEach(n => n.remove());
    const banner = document.createElement('div');
    banner.className = 'dg-phase-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `<strong>⚡ PHASE 2 · ENRAGED</strong><span>Break ${esc(phaseShift.ultimate)} with a Band 9 Spell!</span>`;
    root.appendChild(banner);
    later(1850, () => banner.remove());
  }

  let noteTimer = 0;
  function note(text) {
    clearTimeout(noteTimer);
    el.note.textContent = text;
    noteTimer = setTimeout(() => { el.note.textContent = ''; }, Math.max(3200, text.length * 60));
  }

  // Popups rise in the open part of the chamber, between the status strip (on a phone, the enemy plate) and the question card.
  function float(who, text, look, line = 0) {
    const plate = el.plate.getBoundingClientRect(), deck = el.deck.getBoundingClientRect();
    const top = plate.left < root.clientWidth / 2 ? plate.bottom : hud.getBoundingClientRect().bottom;
    const f = document.createElement('div');
    f.className = `dg-float is-${look}`;
    f.textContent = text;
    f.setAttribute('aria-hidden', 'true');
    f.style.left = who === 'foe' ? '63%' : '27%'; // a long boss line still fits a phone here
    f.style.top = `${top + Math.max(18, (deck.top - top) * (who === 'foe' ? 0.36 : 0.55)) + line * 36}px`;
    root.appendChild(f);
    later(1050, () => f.remove());
  }

  // The words keep their place in the sentence; a linker that starts with a mark ("; nevertheless,") closes the space before it.
  function sentenceHtml(prompt, text = null) {
    const [before, after = ''] = prompt.split(GAP);
    if (text === null) return `${esc(before)}<span class="dg-gap" role="img" aria-label="gap">&nbsp;</span>${esc(after)}`;
    return `${esc(/^[,;.]/.test(text) ? before.trimEnd() : before)}<span class="dg-gap">${esc(text)}</span>${esc(after)}`;
  }

  // Every sentence of the question bank has a recording. The 40 Masterclass sentences have none, so they get no Listen button.
  function hearButton(q) {
    if (!q || !Array.isArray(q.o) || !host.speak) return '';
    const text = host.spoken ? host.spoken(q, true) : q.q.replace(GAP, q.o[0]);
    return `<button type="button" class="dg-qhear" data-do="hear" data-v="${esc(text)}" aria-label="Listen to the sentence with ${esc(q.o[0])}">🔊 Listen</button>`;
  }

  // ---------- The 3D chamber ----------
  let world = null, raf = 0, last = 0, staged = '';
  function goFlat() { // no WebGL, or the chamber broke: the game goes on over a picture of the Citadel
    cancelAnimationFrame(raf);
    try { world?.dispose(); } catch (_) { /* it is already broken */ }
    world = null;
    canvas.hidden = true;
    root.classList.add('is-flat');
  }
  const fx = (name, ...args) => {
    try { world?.[name](...args); } catch (err) { console.warn('Dungeon 3D:', err); goFlat(); }
  };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    fx('update', dt);
  }
  function measure() {
    root.style.setProperty('--dg-hud-h', `${hud.offsetTop + hud.offsetHeight}px`);
    if (!el.battle.hidden) root.style.setProperty('--dg-plate-b', `${el.plate.offsetTop + el.plate.offsetHeight}px`);
  }
  function fit() {
    measure();
    fx('resize', root.clientWidth, root.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    drawPaths();
  }

  // The chamber follows the rules. On the map it keeps the last room, so nothing jumps behind the map.
  function stage() {
    const foe = run.battle?.enemy;
    const roomType = foe ? { boss: 'boss', elite: 'elite' }[foe.tier] || 'combat' : run.state === 'draft' ? 'treasure' : ROOMS[run.state] ? run.state : staged ? '' : 'campfire';
    const next = `${run.nodeId}:${roomType}`;
    if (!roomType || next === staged) return;
    staged = next;
    fx('setRoom', { act: run.act, roomType, enemyId: foe?.id, isBoss: !!run.battle?.isBoss, phase: foe?.phase || 1 });
    if (foe) fx('playerGuard', { active: run.shield > 0 });
  }

  // ---------- Saving ----------
  // A new run replaces the auto-save only when its first room is open, so "New Game" by mistake does not cost the old run.
  function persist() {
    if (!run) return;
    if (run.over) clearAuto();
    else if (run.path.length) saveAuto(run.toJSON());
  }

  // ---------- Status strip ----------
  function bar(node, value, max, extra = '') {
    node.querySelector('i').style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    node.querySelector('b').textContent = `HP ${Math.max(0, value)}/${max}${extra}`;
    node.setAttribute('aria-label', `HP ${Math.max(0, value)} of ${max}`);
  }
  const statusHtml = (s, who) => Object.entries(STATUSES).filter(([id]) => s[id] > 0)
    .map(([id, [icon, name, what]]) => `<span class="dg-stat" title="${name}: ${who} ${what}.">${icon} ${name} ${s[id]}</span>`).join('');

  function syncHud({ hp = run.hp, shield = run.shield } = {}) {
    const diff = getDifficulty(run.difficulty);
    el.floor.innerHTML = `ACT ${run.actInfo.numeral} · <span class="dg-wide">FLOOR</span> ${run.floor}/${run.floors}`;
    el.floor.title = `Act ${run.actInfo.numeral}, ${run.actInfo.name}. Floor ${run.floor} of ${run.floors}`;
    el.diff.className = `dg-diff is-diff-${diff.id}`;
    el.diff.textContent = diff.name.toUpperCase();
    el.diff.title = diff.band;
    el.gold.textContent = run.gold;
    el.score.textContent = run.score.toLocaleString('en-GB');
    const hotStreak = run.streak >= 2;
    el.streak.hidden = !hotStreak;
    el.streak.textContent = hotStreak ? `🔥 ${run.streak} Streak` : '';
    el.streak.title = hotStreak ? `${run.streak} correct answers in a row` : '';
    bar(el.hp, hp, run.maxHp);
    el.hp.classList.toggle('is-low', hp > 0 && hp <= run.maxHp * 0.3);
    el.shield.textContent = `🛡️ ${shield}`;
    el.shield.classList.toggle('is-zero', !shield);
    el.focus.setAttribute('aria-label', `Focus ${run.focus} of ${run.maxFocus}`);
    el.focus.innerHTML = `✦ <span class="dg-wide">${run.focus}/${run.maxFocus}</span> ${Array.from({ length: run.maxFocus }, (_, i) => `<i class="dg-fpip${i < run.focus ? ' is-on' : ''}"></i>`).join('')}`;
    el.statuses.innerHTML = statusHtml(run.statuses, 'you');
    el.relics.hidden = !run.relics.length;
    el.relics.innerHTML = run.relicList.map(r => {
      const tip = esc(`${r.icon} ${r.name} — ${r.desc}`);
      return `<button type="button" data-do="tip" data-v="${tip}" title="${tip}" aria-label="${tip}">${r.icon}</button>`;
    }).join('');
    el.mapBtn.disabled = run.over || run.state === 'map';
    el.pauseBtn.disabled = run.over;
  }

  // ---------- Battle ----------
  function syncFoe(foe) {
    el.foeName.textContent = `${foe.icon} ${foe.name}`;
    el.foeTier.textContent = foe.tier === 'elite' ? 'Elite' : foe.tier === 'boss' ? 'Act boss' : '';
    el.foePhase.hidden = foe.tier !== 'boss';
    el.foePhase.textContent = `PHASE ${foe.phase}${foe.enraged ? ' · ENRAGED' : ''}`;
    bar(el.foeHp, foe.hp, foe.maxHp);
    el.foeStatuses.innerHTML = `${foe.shield > 0 ? `<span class="dg-shield" title="Shield stops damage before HP.">🛡️ ${foe.shield}</span>` : ''}${statusHtml(foe.statuses, 'it')}`;
    const it = foe.intent;
    const adds = Object.keys(it.status || {}).map(id => ` + ${STATUSES[id][0]} ${STATUSES[id][1]}`).join('');
    el.intent.className = `dg-intent ${INTENT_LOOK[it.kind]}`;
    el.intent.textContent = `${it.icon} ${it.text}${adds}`;
    el.intent.setAttribute('aria-label', `Next enemy move: ${it.text}${adds}`);
  }

  function lessonHtml() {
    const { ch: asked, picked, right } = lesson;
    const { explain, rule, band9 } = asked.after;
    return `
      <div class="dg-qhead"><span class="dg-qkind">${right ? '✓ Correct' : '✗ Not this time'}</span>${hearButton(asked.item)}</div>
      <p class="dg-qsent">${sentenceHtml(asked.prompt, asked.options[asked.right])}</p>
      <div class="dg-qfb ${right ? 'is-good' : 'is-bad'}">${right ? '' : `You chose “${esc(asked.options[picked])}”. `}${esc(explain)}</div>
      ${band9 ? `<div class="dg-qwhy"><b>Band 6:</b> ${esc(asked.band6)}<br><b>Band 9:</b> ${esc(band9)}</div>`
        : right || !rule ? '' : `<div class="dg-qwhy"><b>Pattern:</b> ${esc(rule)}</div>`}`;
  }

  function questionHtml() {
    const name = ACTIONS.find(a => a.id === ch.action).name;
    return `
      <div class="dg-qhead"><span class="dg-qkind">${name}</span><button type="button" class="dg-qhear" data-do="back">Change move</button></div>
      <div class="dg-qwhy">${esc(ch.lead)}</div>
      <p class="dg-qsent">${sentenceHtml(ch.prompt)}</p>
      <div class="dg-qopts" role="group" aria-label="Your answer">
        ${ch.options.map((o, i) => `<button type="button" data-do="answer" data-v="${i}" ${key(i + 1)}><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}
      </div>
      ${ch.hint ? `<div class="dg-qwhy">💡 Cue: ${esc(ch.hint)}</div>` : ''}`;
  }

  function actionsHtml() {
    const breaks = run.battle.enemy.intent.interruptible;
    const full = run.hp >= run.maxHp;
    const about = {
      strike: 'Choose the exact linker · +1 Focus',
      guard: 'Repair the trap · Shield and reflect',
      skill: run.canCast ? `${breaks ? 'Breaks the ultimate!' : 'Heavy critical damage'} · ${run.spellCost} Focus` : `Needs ${run.spellCost} Focus`,
      potion: full && run.potions ? 'Your HP is full' : `Heals ${run.tonicHeal} HP · free move`,
    };
    return ACTIONS.map(a => {
      const off = a.id === 'skill' ? !run.canCast : a.id === 'potion' ? !run.potions || full : false;
      const breakReady = a.id === 'skill' && breaks && run.canCast;
      return `<button type="button" class="dg-act ${a.look}${breakReady ? ' is-break-ready' : ''}" data-do="act" data-v="${a.id}" ${key(a.key)} ${off ? 'disabled' : ''}>
        <strong>${a.name}${a.id === 'potion' ? ` ×${run.potions}` : ''}</strong><small>${about[a.id]}</small><kbd>${a.key}</kbd></button>`;
    }).join('');
  }

  function renderDeck() {
    const asking = phase === 'question';
    const taunt = ENEMIES.find(e => e.id === run.battle.enemy.id).taunt;
    el.qbox.innerHTML = asking ? questionHtml() : lesson ? lessonHtml() : `<div class="dg-qkind">Your move</div><p class="dg-qsent">“${esc(taunt)}”</p>`;
    el.qbox.classList.toggle('is-known', !asking && !!lesson?.right); // on a phone, a right answer needs only its reason
    el.qbox.scrollTop = 0;
    el.actions.hidden = asking;
    if (!asking) el.actions.innerHTML = actionsHtml();
    focusOn(el.qbox);
  }

  function chooseAction(id) { // 'strike' | 'guard' | 'skill' | 'potion', or its key 1-4
    const move = ACTIONS.find(a => a.id === id || a.key === String(id));
    if (!move || run.state !== 'battle' || phase !== 'choose') return null;
    if (move.id === 'potion') return drinkTonic();
    if (move.id === 'skill' && !run.canCast) {
      note(`A Band 9 Spell needs ${run.spellCost} Focus. Right Linker Strikes give you Focus.`);
      return null;
    }
    ch = run.buildChallenge(move.id);
    if (!ch) return null;
    if (!firstSeen.has(ch)) firstSeen.set(ch, performance.now());
    phase = 'question';
    el.log.textContent = '';
    sfx('menuSelect');
    renderDeck();
    return ch;
  }

  function backToMoves() { // the engine keeps the question open, so this cannot be used to look for an easier one
    if (phase !== 'question') return;
    phase = 'choose';
    ch = null;
    sfx('menuMove');
    renderDeck();
  }

  function drinkTonic() {
    const out = run.resolvePlayerTurn({ action: 'potion' });
    if (!out.ok) {
      note(out.reason === 'full-hp' ? 'Your HP is already full.' : 'You have no tonics left.');
      return out;
    }
    sfx('menuSelect');
    float('you', `+${out.heal} HP`, 'heal');
    el.log.textContent = `Tonic: +${out.heal} HP. It is still your move.`;
    syncHud();
    renderDeck();
    return out;
  }

  function answerChallenge(index) {
    const i = Number(index);
    if (phase !== 'question' || ch.options[i] === undefined) return null;
    const asked = ch;
    const right = i === asked.right;
    const fast = performance.now() - firstSeen.get(asked) < FAST_SECONDS * 1000;
    const before = { hp: run.hp, shield: run.shield, foe: JSON.parse(JSON.stringify(run.battle.enemy)) };
    const out = run.resolvePlayerTurn({ action: asked.action, right, fast, item: asked.item });
    if (!out.ok) return out;
    phase = 'busy';
    ch = null;
    lesson = { ch: asked, picked: i, right };

    el.qbox.querySelectorAll('.dg-qopts button').forEach((b, n) => {
      b.disabled = true;
      if (n === asked.right) b.classList.add('is-yes');
      else if (n === i) b.classList.add('is-no');
    });
    el.qbox.querySelector('[data-do="back"]').disabled = true;
    if (!right) tone('wrong', 0);

    // Beat one: the player's move.
    if (asked.action === 'guard') {
      fx('playerGuard', { active: true });
      if (right) sfx('shield');
      float('you', `+${out.shield} Shield`, 'shield');
      if (out.heal) float('you', `+${out.heal} HP`, 'heal', 1);
    } else {
      fx('playerAttack', { kind: asked.action, crit: out.crit });
      if (right) sfx('slash', out.crit);
      const hit = out.damage ? `-${out.damage}` : 'Blocked';
      float('foe', !out.damage ? hit : !right ? `Glancing ${hit}` : out.crit ? `CRIT ${hit}` : hit, !right || !out.damage ? 'miss' : out.crit ? 'crit' : 'dmg');
      if (out.interrupted) float('foe', 'ULTIMATE BROKEN!', 'crit', 1);
      else if (out.absorbed) float('foe', `Shield stops ${out.absorbed}`, 'shield', 1);
    }
    if (out.burn.enemy) float('foe', `🔥 -${out.burn.enemy}`, 'dmg', 2);
    if (out.damage > 0 || out.burn.enemy > 0) pulse(el.plate, 'is-hit', 320);
    if (out.crit || (asked.action === 'skill' && right) || out.interrupted) pulse(root, 'is-crit-flash', 420);
    const foe = before.foe;
    foe.hp -= out.damage + out.burn.enemy;
    foe.shield -= out.absorbed;
    syncFoe(foe);
    syncHud({ hp: before.hp + out.heal, shield: before.shield + out.shield });
    say(`${label(asked.after.linker)}.`);

    // Beat two: the enemy falls or answers.
    later(ENEMY_BEAT, () => (foe.hp <= 0 ? foeFalls(out, foe) : foeAnswers(out, foe)));
    return out;
  }

  function foeLine(out, foe) {
    const act = out.enemyAction;
    if (act.kind === 'block') return `${foe.name} raises ${act.name}: +${act.shield} Shield.`;
    if (act.kind === 'stagger') return `You broke ${act.name}. The enemy loses its turn.`;
    if (act.kind === 'charge') return `${act.name} is charged. It lands after your next move, so break it now with a Band 9 Spell.`;
    if (act.kind === 'phase-shift') return `Phase 2: ${act.name} gives it ${act.shield} Shield, and ${out.phaseShift.ultimate} is coming.`;
    if (!act.hpLost) return `${act.name}: your Shield stops all ${act.dmg}.`;
    return `${act.name} costs you ${act.hpLost} HP.${act.blocked ? ` Your Shield stops ${act.blocked}.` : ''}`;
  }

  function foeAnswers(out, foe) {
    const act = out.enemyAction;
    if (act.kind === 'attack' || act.kind === 'ultimate') {
      fx('enemyAttack', { dmg: act.dmg, blocked: !act.hpLost });
      if (act.hpLost) { tone('shieldBreak'); float('you', `-${act.hpLost}`, 'dmg'); pulse(root, 'is-hurt', 380); }
      else { sfx('shield'); float('you', 'Blocked!', 'shield'); }
    } else if (act.kind === 'block') {
      sfx('shield');
      float('foe', `+${act.shield} Shield`, 'shield');
    } else if (act.kind === 'stagger') {
      float('foe', 'Staggered!', 'crit');
    } else if (act.kind === 'charge') {
      sfx('bossRoar');
      float('foe', 'Charging…', 'crit');
    }
    if (out.reflected) { float('foe', `Reflected -${out.reflected}`, 'dmg'); pulse(el.plate, 'is-hit', 320); }
    if (out.burn.player) { float('you', `🔥 -${out.burn.player}`, 'dmg', 1); if (!act.hpLost) pulse(root, 'is-hurt', 380); }
    if (out.survived) float('you', 'Gilded Bookmark!', 'heal', 2);
    if (out.phaseShift) {
      fx('setBossPhase', 2);
      sfx('bossRoar');
      float('foe', 'PHASE 2 · ENRAGED', 'crit', 1);
      showPhaseBanner(out.phaseShift);
    }
    el.log.textContent = foeLine(out, foe);
    syncHud();

    if (out.victory) { // the reflected hit was the last one
      foe.hp = 0;
      syncFoe(foe);
      later(400, () => foeFalls(out, foe));
    } else if (out.defeat) {
      later(LAST_BEAT, render);
    } else {
      fx('playerGuard', { active: run.shield > 0 });
      syncFoe(run.battle.enemy);
      phase = 'choose';
      renderDeck();
    }
  }

  function foeFalls(out, foe) {
    reward = out.reward;
    fx('enemyDefeat');
    if (reward.final) tone('victory');
    else sfx('relic');
    float('foe', `+${reward.gold} gold`, 'heal');
    el.log.textContent = `${foe.name} falls. +${reward.gold} gold.`;
    syncHud();
    later(LAST_BEAT, render);
  }

  // ---------- Room screens ----------
  const nodeById = id => run.map.nodes.find(n => n.id === id);

  function mapHtml() {
    const open = run.availableNodes(); // empty while a room is still open
    const act = ACTS[(open[0]?.act ?? run.act) - 1];
    const rows = run.map.rows.filter(ids => nodeById(ids[0]).act === act.id).reverse(); // the boss waits at the top
    const nodeHtml = n => {
      const [icon, name] = ROOMS[n.type];
      const way = open.indexOf(n);
      const here = n.id === run.nodeId;
      const been = run.path.includes(n.id);
      const foe = n.enemyId ? `, ${ENEMIES.find(e => e.id === n.enemyId).name}` : '';
      const about = `Floor ${n.row + 1}: ${name}${foe}${way >= 0 ? '. You can go here' : here ? '. You are here' : been ? '. Done' : ''}`;
      return `<button type="button" class="dg-node${way >= 0 ? ' is-avail' : ''}${been ? ' is-done' : ''}${here ? ' is-current' : ''}${n.type === 'boss' ? ' is-boss' : ''}"
        data-do="node" data-v="${n.id}" data-node="${n.id}" title="${about}" aria-label="${about}" ${way >= 0 ? key(way + 1) : 'disabled'}>
        <span aria-hidden="true">${icon}</span>${name}${way >= 0 ? `<kbd aria-hidden="true">${way + 1}</kbd>` : ''}</button>`;
    };
    return `<div class="dg-map" role="group" aria-label="Dungeon map" tabindex="-1">
      <h2>Act ${act.numeral} · ${act.name}</h2>
      <p>${peek ? 'Finish this room to move on.' : `${act.desc} Choose your next room.`}</p>
      <div class="dg-map-board"><svg class="dg-map-svg" aria-hidden="true"></svg>
        ${rows.map(ids => `<div class="dg-map-row">${ids.map(id => nodeHtml(nodeById(id))).join('')}</div>`).join('')}
      </div>
      ${peek ? '<div class="dg-row"><button type="button" class="dg-go" data-do="map">Back to the room</button></div>' : ''}
    </div>`;
  }

  // Measured from the laid-out rooms with offsets, which the card's opening animation does not disturb.
  function drawPaths() {
    const svg = el.modal.querySelector('.dg-map-svg');
    if (!svg) return;
    const at = new Map([...el.modal.querySelectorAll('[data-node]')].map(b => {
      const row = b.offsetParent;
      return [b.dataset.node, { x: row.offsetLeft + b.offsetLeft + b.offsetWidth / 2, top: row.offsetTop + b.offsetTop, h: b.offsetHeight }];
    }));
    const open = new Set(run.availableNodes().map(n => n.id));
    svg.innerHTML = [...at].flatMap(([id, a]) => nodeById(id).next.filter(to => at.has(to)).map(to => {
      const b = at.get(to), y1 = a.top, y2 = b.top + b.h, mid = (y1 + y2) / 2;
      const step = run.path.indexOf(id);
      const look = step >= 0 && run.path[step + 1] === to ? 'is-done' : id === run.nodeId && open.has(to) ? 'is-avail' : '';
      return `<path class="${look}" d="M${a.x} ${y1}C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${y2}"/>`;
    })).join('');
  }

  const relicCard = (r, n) => `<button type="button" class="dg-relic-card" data-do="relic" data-v="${r.id}" ${key(n)}>
    <strong>${r.icon} ${esc(r.name)}</strong><p>${esc(r.desc)}</p><em>${n} · ${r.rarity}</em></button>`;

  function relicsHtml(title, text) {
    const choices = run.relicChoices;
    return `<div class="dg-panel" role="group" aria-label="${title}" tabindex="-1">
      <h2>${title}</h2><p>${text}</p>
      <div class="dg-relics">${choices.map((r, i) => relicCard(r, i + 1)).join('')}</div>
      <div class="dg-row"><button type="button" class="dg-alt" data-do="gold" ${key(choices.length + 1)}>🪙 +${SKIP_RELIC_GOLD} Gold instead <kbd>${choices.length + 1}</kbd></button></div>
      ${lesson ? `<div class="dg-qwhy"><b>${lesson.right ? 'Your last answer:' : 'The right answer was:'}</b> ${sentenceHtml(lesson.ch.prompt, lesson.ch.options[lesson.ch.right])}</div>` : ''}
    </div>`;
  }

  const draftHtml = () => relicsHtml('Choose a Tower Relic', reward
    ? `You earn ${reward.gold} gold and ${reward.score.toLocaleString('en-GB')} points${reward.heal ? `, and recover ${reward.heal} HP` : ''}.`
    : 'Take one with you.');

  const treasureHtml = () => relicsHtml('Reliquary', `You find ${run.room.gold} gold. One relic may leave this room with you.`);

  function campfireHtml() {
    const { used } = run.room;
    const heal = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * REST_SHARE));
    return `<div class="dg-event" role="group" aria-label="Hearth" tabindex="-1">
      <h2>🔥 Hearth</h2>
      <p>${used ? roomNote || 'The fire has given what it can.' : 'The fire is good for one thing tonight: rest, or a sharper quill.'}</p>
      ${used ? '' : `<div class="dg-event-opts">
        <button type="button" data-do="fire" data-v="rest" ${key(1)}><b>1 · Rest</b><span>${heal ? `+${heal} HP (35%)` : 'Your HP is already full'}</span></button>
        <button type="button" data-do="fire" data-v="temper" ${key(2)}><b>2 · Temper Quill</b><span>Linker Strikes deal ${TEMPER_POWER} more damage</span></button>
      </div>`}
      <div class="dg-row"><button type="button" class="${used ? 'dg-go' : 'dg-alt'}" data-do="leave" ${key(used ? 1 : 3)}>${used ? 'Back to the map' : 'Leave without using it'}</button></div>
    </div>`;
  }

  function merchantHtml() {
    const { stock } = run.room;
    return `<div class="dg-event" role="group" aria-label="Scribe Merchant" tabindex="-1">
      <h2>⚖️ Scribe Merchant</h2><p>You have 🪙 ${run.gold} gold.</p>
      <div class="dg-shop-grid">${stock.map((s, i) => `<button type="button" class="dg-shop-item" data-do="buy" data-v="${i}" ${key(i + 1)} ${s.sold || run.gold < s.price ? 'disabled' : ''}>
        <span><b>${i + 1} · ${s.icon} ${esc(s.name)}</b><br><small>${esc(s.desc)}</small></span>
        <span>${s.sold ? 'Sold' : `🪙 ${s.price}${run.gold < s.price ? ` · ${s.price - run.gold} short` : ''}`}</span></button>`).join('')}</div>
      <div class="dg-row"><button type="button" class="dg-go" data-do="leave" ${key(stock.length + 1)}>Back to the map</button></div>
    </div>`;
  }

  function endHtml() {
    const won = run.state === 'victory';
    const diff = getDifficulty(run.difficulty);
    const stats = [
      ['Floors cleared', `${run.stats.floors}/${run.floors}`], ['Bosses defeated', `${run.stats.bosses}/${ACTS.length}`],
      ['Accuracy', `${run.accuracy}%`], ['Best streak', run.stats.bestStreak], ['Score', run.score.toLocaleString('en-GB')],
    ];
    return `<div class="dg-end ${won ? 'is-win' : 'is-loss'}" role="group" aria-label="${won ? 'Victory' : 'Defeat'}" tabindex="-1">
      <h2>${won ? 'The Citadel is yours' : 'The Labyrinth holds for now'}</h2>
      <div class="dg-row"><span class="dg-diff is-diff-${diff.id}">${won ? `👑 ${diff.name} clear` : diff.name} · ${diff.band}</span></div>
      <dl>${stats.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <div class="dg-row">
        <button type="button" class="dg-go" data-do="again" ${key(1)}>New Run</button>
        <button type="button" class="dg-alt" data-do="quit" ${key(2)}>Return to Title</button>
        ${IS_DLC ? `<button type="button" class="dg-alt" data-do="exitDlc" ${key(3)}>Return to Voyage</button>` : ''}
      </div>
      ${run.missed.length ? `<h3>Linkers to review</h3><ul class="dg-missed">${run.missed.map(m => `<li>
        <span><b>${esc(m.linker)}</b>${esc(m.sentence)}<small>${esc(m.explain)}</small></span>${hearButton(bank.get(m.id))}</li>`).join('')}</ul>`
        : run.stats.answered ? '<p>Every answer was right. That is Band 9 control.</p>' : ''}
    </div>`;
  }

  const SCREENS = { map: mapHtml, draft: draftHtml, treasure: treasureHtml, campfire: campfireHtml, merchant: merchantHtml, victory: endHtml, defeat: endHtml };

  // ---------- Showing the right screen ----------
  function showRoom() {
    const html = peek ? mapHtml : SCREENS[run.state];
    el.modal.hidden = !html;
    el.modal.innerHTML = html ? html() : '';
    el.battle.hidden = run.state !== 'battle';
    syncLayers();
    drawPaths();
    focusOn(html ? el.modal.firstElementChild : el.qbox);
    el.modal.querySelector('.dg-node.is-avail')?.scrollIntoView({ block: 'nearest' }); // the rooms ahead are at the foot of the map
  }

  function render() {
    peek = false;
    syncHud();
    stage();
    persist();
    if (run.battle) { syncFoe(run.battle.enemy); renderDeck(); }
    showRoom();
  }

  function syncLayers() { // only the top layer takes clicks, focus and screen readers
    el.pause.hidden = !pausePage;
    el.modal.inert = hud.inert = !!pausePage;
    el.battle.inert = !!pausePage || !el.modal.hidden;
  }

  function focusOn(node) {
    if (node && (!pausePage || el.pause.contains(node))) node.focus({ preventScroll: true });
  }

  function begin(next, card) {
    clearTimers();
    root.classList.remove('is-hurt', 'is-crit-flash');
    el.plate.classList.remove('is-hit');
    root.querySelectorAll('.dg-float, .dg-phase-banner').forEach(f => f.remove());
    host.hush?.();
    run = next;
    slot = card;
    phase = 'choose';
    ch = lesson = reward = null;
    roomNote = staged = el.log.textContent = '';
    pausePage = null;
    // A question that was already open in the save may have been read before, so it earns no speed bonus.
    for (const open of Object.values(run.battle?.challenges || {})) firstSeen.set(open, -Infinity);
    render();
  }

  // ---------- What the player can do outside a battle ----------
  function enterNode(id) {
    const out = run.enterNode(id);
    if (!out.ok) return out;
    phase = 'choose';
    ch = lesson = reward = null;
    roomNote = el.log.textContent = '';
    sfx(out.node.type === 'boss' ? 'bossRoar' : 'menuSelect');
    render();
    return out;
  }

  function takeRelic(id) {
    const out = run.pickRelic(id);
    if (!out.ok) return;
    sfx(out.relic ? 'relic' : 'menuSelect');
    note(out.relic ? `${out.relic.icon} ${out.relic.name} is yours.` : `+${out.gold} gold.`);
    render();
  }

  function useFire(choice) {
    const out = run.useCampfire(choice);
    if (!out.ok) return;
    sfx('menuSelect');
    roomNote = choice === 'rest' ? `You rest by the fire and recover ${out.heal} HP.` : `Your quill is sharper: Linker Strikes now deal ${out.strikePower} more damage.`;
    render();
  }

  function buy(index) {
    const out = run.buyMerchant(Number(index));
    if (!out.ok) return;
    sfx(out.offer.kind === 'relic' ? 'relic' : 'menuSelect');
    note(`${out.offer.icon} ${out.offer.name} is yours.`);
    render();
  }

  function toggleMap() {
    if (run.over || run.state === 'map') return;
    peek = !peek;
    sfx('menuMove');
    showRoom();
  }

  // ---------- Pause drawer ----------
  function slotsHtml(mode) {
    return `<div class="ps-slots">${listSlots().map(s => {
      const wait = armed === `${mode}:${s.index}`;
      const when = s.empty ? '' : new Date(s.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const act = s.empty ? null : ACTS[s.act - 1];
      return `<button type="button" class="ps-slot${s.empty ? ' is-empty' : ''}" data-do="${mode}" data-v="${s.index}" ${key(s.index + 1)} ${s.empty && mode === 'load' ? 'disabled' : ''}>
        <span class="ps-slot-head"><strong>${s.label}${s.index === slot ? ' · this run' : ''}</strong><span class="ps-slot-time">${when}</span></span>
        <span class="ps-slot-stats">${s.empty ? 'Empty Memory Slot'
          : wait ? `<b>${mode === 'save' ? 'Tap again to overwrite this save.' : 'Tap again to load it. Unsaved progress in this run will be lost.'}</b>`
          : `<span>${getDifficulty(s.difficulty).name}</span><span>Act ${act?.numeral ?? s.act} · Floor ${s.floor}</span><span>HP ${s.hp}/${s.maxHp}</span><span>🪙 ${s.gold}</span><span>Relics ${s.relics}</span>`}</span>
      </button>`;
    }).join('')}</div>`;
  }

  const PAUSE_PAGES = {
    menu: () => `<h2>Paused</h2><div class="dg-pause-list">
      ${[
        ['resume', '', 'Resume', 'dg-go'],
        ['page', 'save', 'Save Game', 'dg-btn'],
        ['page', 'load', 'Load Game', 'dg-btn'],
        ['page', 'settings', 'Settings', 'dg-btn'],
        ['quit', '', 'Quit to Title', 'dg-btn'],
        ...(IS_DLC ? [['exitDlc', '', 'Return to Voyage', 'dg-alt']] : []),
      ].map(([act, v, name, cls], i) => `<button type="button" class="${cls}" data-do="${act}" data-v="${v}" ${key(i + 1)}>${name}</button>`).join('')}
      </div><p>Your run is also saved by itself after every room and when you leave.</p>`,
    save: () => `<h2>Save Game</h2>${slotsHtml('save')}`,
    load: () => `<h2>Load Game</h2>${slotsHtml('load')}`,
    settings: () => `<h2>Settings</h2><div class="ps-settings">
      ${[['sound', 'Sound effects'], ['voice', 'Voice']].map(([k, name], i) => `<div class="ps-setting-row"><span>${name}</span>
        <button type="button" data-do="toggle" data-v="${k}" ${key(i + 1)} aria-label="${name}" aria-pressed="${!!host.config[k]}">${host.config[k] ? 'On' : 'Off'}</button></div>`).join('')}
      </div><p>Keys: 1 to 4 for your move, 1 to 3 for an answer, M for the map, Esc to pause.</p>`,
  };

  function showPause(page) {
    pausePage = page;
    el.pause.innerHTML = page ? `<div class="dg-pause" role="group" aria-label="Pause menu" tabindex="-1">${PAUSE_PAGES[page]()}
      ${page === 'menu' ? '' : '<div class="dg-row"><button type="button" class="dg-alt" data-do="page" data-v="menu">Back</button></div>'}</div>` : '';
    syncLayers();
    focusOn(page ? el.pause.firstElementChild : el.modal.hidden ? el.qbox : el.modal.firstElementChild);
  }

  function openPause() {
    if (pausePage || run.over) return;
    armed = '';
    sfx('menuSelect');
    showPause('menu');
  }
  function turnPage(page) {
    armed = '';
    sfx('menuMove');
    showPause(page || null);
  }

  // A card that holds a run, or a run that is not on a card yet, needs a second tap.
  function confirmed(mode, index) {
    if (armed === `${mode}:${index}`) { armed = ''; return true; }
    armed = `${mode}:${index}`;
    sfx('menuMove');
    showPause(mode);
    return false;
  }

  function saveGame(index) {
    if (!listSlots()[index].empty && index !== slot && !confirmed('save', index)) return;
    const stored = saveToSlot(index, run.toJSON());
    slot = index;
    sfx('menuSelect');
    note(stored ? `Saved to Slot ${index + 1}.` : 'This browser does not allow saving. The save lasts only until you close this page.');
    armed = '';
    showPause('save');
  }

  function loadGame(index) {
    if (!confirmed('load', index)) return;
    const next = TowerDungeonRun.fromJSON(loadFromSlot(index), items);
    if (!next) { note('This save could not be read.'); showPause('load'); return; }
    sfx('menuSelect');
    begin(next, index);
    note(`Slot ${index + 1} loaded.`);
  }

  // ---------- Controls ----------
  const deeds = {
    map: toggleMap,
    pause: openPause,
    resume: () => turnPage(null),
    page: turnPage,
    save: v => saveGame(Number(v)),
    load: v => loadGame(Number(v)),
    toggle: k => { host.toggle(k); sfx('menuMove'); showPause('settings'); },
    quit: () => { sfx('menuSelect'); close(); },
    exitDlc: () => {
      persist();
      host.hush?.();
      try { music.stop?.(); } catch (_) {}
      close();
      if (typeof window.__psMenu?.exitDlc === 'function') {
        window.__psMenu.exitDlc();
      } else {
        try { window.parent?.postMessage?.({ type: 'dlc-exit' }, location.origin); } catch (_) {}
      }
    },
    again: () => { sfx('menuSelect'); begin(new TowerDungeonRun(items, { difficulty: run.difficulty }), -1); },
    act: chooseAction,
    answer: answerChallenge,
    back: backToMoves,
    hear: text => say(text, true),
    tip: text => { sfx('menuMove'); note(text); },
    node: enterNode,
    relic: takeRelic,
    gold: () => takeRelic(null),
    fire: useFire,
    buy,
    leave: () => { sfx('menuMove'); run.leaveRoom(); render(); },
  };
  function onClick(e) {
    const b = e.target.closest('button[data-do]');
    if (b && !b.disabled) deeds[b.dataset.do](b.dataset.v);
  }

  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation(); // the quiz behind the dungeon has keys of its own
    const layer = pausePage ? el.pause : el.modal.hidden ? el.battle : el.modal;
    const buttons = () => [...layer.querySelectorAll('button:not(:disabled)')].filter(b => !b.closest('[hidden]'));
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const all = buttons(), now = all.indexOf(document.activeElement), step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      if (!all.length) return;
      all[now < 0 ? (step > 0 ? 0 : all.length - 1) : (now + step + all.length) % all.length].focus();
      if (!e.repeat) sfx('menuMove');
      return;
    }
    if (e.repeat) { // a held key must not answer the next question too
      if (e.key !== 'Tab') e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (pausePage) turnPage(pausePage === 'menu' ? null : 'menu');
      else if (peek) toggleMap();
      else openPause();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      if (!pausePage) toggleMap();
    } else if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      buttons().find(b => b.dataset.key === e.key)?.click();
    }
  }

  const onHide = () => { if (document.visibilityState === 'hidden') persist(); };

  function close() {
    if (done) return;
    persist();
    done = true;
    active = null;
    delete window.__towerDungeon;
    clearTimers();
    clearTimeout(noteTimer);
    root.classList.remove('is-hurt', 'is-crit-flash');
    el.plate.classList.remove('is-hit');
    root.querySelectorAll('.dg-float, .dg-phase-banner').forEach(f => f.remove());
    cancelAnimationFrame(raf);
    sizes.disconnect();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pagehide', persist);
    document.removeEventListener('visibilitychange', onHide);
    host.hush?.();
    try { music.stop?.(); } catch (_) { /* it never started */ }
    try { world?.dispose(); } catch (_) { /* nothing left to free */ }
    world = null;
    root.remove();
    document.body.classList.remove('run-open');
    if (app) app.inert = false;
    host.closed?.();
    if (onQuitToTitle) onQuitToTitle();
    else backTo?.focus?.({ preventScroll: true });
  }

  // ---------- Start ----------
  const sizes = new ResizeObserver(changes => (changes.some(c => c.target === root) ? fit() : measure()));
  try {
    world = createDungeon3D(canvas, { reducedMotion });
  } catch (_) {
    goFlat();
  }
  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', onHide);

  const saved = savedRun ? TowerDungeonRun.fromJSON(savedRun, items) : null;
  begin(saved || new TowerDungeonRun(items, { difficulty }), saved ? slot : -1);
  if (savedRun && !saved) note('That save could not be read, so a new run has started.');
  fit();
  sizes.observe(root);
  sizes.observe(hud);
  sizes.observe(el.plate);
  if (world) raf = requestAnimationFrame(frame);

  active = { get run() { return run; }, enterNode, chooseAction, answerChallenge, openPause, close };
  window.__towerDungeon = active;
  return active;
}
