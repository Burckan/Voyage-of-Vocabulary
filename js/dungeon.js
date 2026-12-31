// The Sunken Archipelago on the screen: the 3D chamber behind, the map, the fights, the rooms and the pause drawer in front.
// Every rule and every number is in dungeon-rules.js. This file only shows the run and passes the player's choices on.
import { ITEMS, ISLANDS } from './words.js';
import { BAND9_UPGRADES } from './content-extra.js';
import { DIFFICULTIES, RELICS, ACTS, ENEMIES, getDifficulty, saveDifficulty, DungeonRun, FAST_SECONDS, FLOORS, SKIP_GOLD, REST_HEAL, FORGE_POWER } from './dungeon-rules.js';
import { SLOT_COUNT, listSlots, saveToSlot, loadFromSlot, saveAuto } from './slots.js';
// A namespace import on purpose: a named one that is missing stops the whole game from starting,
// this way a missing renderer only means the flat chamber (29.12.2026).
import * as chamber3D from './dungeon-3d.js';
import { hasVoice } from './voice.js';
import { el, esc, cover, SPEAKER } from './dom.js';

const BEAT = 650;            // between the player's blow and the enemy's answer
const BREATH = 420;          // between the enemy's blow and the next turn
const HIT_GAP = 170;         // between the shots of one barrage
const ROOMS = {
  combat: { icon: '⚔️', name: 'Battle' }, elite: { icon: '☠️', name: 'Elite' }, treasure: { icon: '💎', name: 'Treasure' },
  campfire: { icon: '🔥', name: 'Campfire' }, merchant: { icon: '⚖️', name: 'Merchant' }, boss: { icon: '👑', name: 'Boss' },
};
const INTENTS = { attack: ['⚔️', 'is-attack'], heavy: ['💥', 'is-attack'], debuff: ['🌀', 'is-attack'], fortify: ['🛡️', 'is-guard'], ultimate: ['☠️', 'is-ultimate'] };
const ACTIONS = [
  { id: 'strike', icon: '⚔️', name: 'Strike', sub: () => 'Damage, +1 Focus' },
  { id: 'guard', icon: '🛡️', name: 'Guard', sub: () => 'Shield, +1 Focus' },
  { id: 'skill', icon: '✨', name: 'Band 9 Skill', sub: run => (run.focus < run.skillCost ? `Needs ${run.skillCost} Focus` : 'Huge critical hit') },
  { id: 'potion', icon: '🧪', name: 'Tonic', sub: run => (!run.potions ? 'None left' : run.hp >= run.maxHp ? 'Your HP is full' : 'Heal now, keep your turn') },
];
const FOE_GLYPH = { reaver: '🏴‍☠️', siren: '🧜‍♀️', mimic: '🧰', reef_kraken: '🐙', phantom: '👻', corsair: '⚓', golem: '🗿', mist_admiral: '🎖️', wraith: '🌫️', serpent: '🐍', warden_elite: '🗝️', leviathan_lord: '🐉' };
const numeral = act => ACTS[act - 1]?.numeral || String(act);
const stillQuery = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const spoken = (...texts) => texts.find(t => t && hasVoice(t)) || '';

// Without WebGL the chamber is a painted one, with the same methods as the 3D chamber, and the whole game still works.
function createFlatStage(root, { reducedMotion }) {
  const sky = ['#0d3b3a', '#1d2350', '#4a1626'];
  const flat = el(`<div class="dg-canvas" data-flat aria-hidden="true" style="overflow:hidden;transition:background .8s ease">
    <i style="position:absolute;left:50%;bottom:16%;width:min(78vw,760px);height:26%;transform:translateX(-50%);border-radius:50%;border:2px solid rgba(255,216,107,.34);box-shadow:inset 0 0 60px rgba(126,246,255,.18)"></i>
    <b data-hero style="position:absolute;left:18%;top:44%;font-size:clamp(3rem,11vw,6.5rem);line-height:1;filter:drop-shadow(0 12px 18px rgba(0,0,0,.6))">🧭</b>
    <b data-foe style="position:absolute;right:20%;top:38%;font-size:clamp(4rem,15vw,9rem);line-height:1;filter:drop-shadow(0 14px 22px rgba(0,0,0,.6))"></b>
  </div>`);
  root.querySelector('.dg-canvas')?.remove(); root.prepend(flat);
  const hero = flat.querySelector('[data-hero]'), foe = flat.querySelector('[data-foe]');
  const play = (node, frames, duration) => { if (!reducedMotion) node.animate?.(frames, { duration, easing: 'ease-out' }); };
  return {
    flat: true, resize() {}, update() {},
    setRoom({ act = 1, roomType = 'combat', enemyId, phase = 1 } = {}) {
      flat.style.background = `radial-gradient(ellipse at 62% 34%, ${phase > 1 ? '#7a2b7e' : sky[act - 1] || sky[0]} 0%, #0a1226 58%, #050914 100%)`;
      foe.textContent = ROOMS[roomType] && !enemyId ? ROOMS[roomType].icon : FOE_GLYPH[enemyId] || '⚔️';
      foe.style.opacity = '1';
    },
    playerAttack({ crit = false } = {}) { play(hero, [{ transform: 'none' }, { transform: 'translateX(60px) rotate(12deg)' }, { transform: 'none' }], 320); play(foe, [{ transform: 'none' }, { transform: `translateX(${crit ? 34 : 18}px) scale(.92)`, opacity: .5 }, { transform: 'none', opacity: 1 }], 360); },
    playerGuard({ active = true } = {}) { hero.style.textShadow = active ? '0 0 28px #7ef6ff' : 'none'; },
    enemyAttack({ blocked = false } = {}) { play(foe, [{ transform: 'none' }, { transform: 'translateX(-70px) scale(1.12)' }, { transform: 'none' }], 340); if (!blocked) play(hero, [{ transform: 'none' }, { transform: 'translateX(-18px)', opacity: .5 }, { transform: 'none', opacity: 1 }], 360); },
    setBossPhase() { flat.style.background = 'radial-gradient(ellipse at 62% 34%, #7a2b7e 0%, #150d2c 58%, #050914 100%)'; },
    enemyDefeat() { play(foe, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.5) rotate(14deg)', opacity: 0 }], 520); foe.style.opacity = '0'; },
    dispose() { flat.remove(); },
  };
}

export function openDungeon(host, { difficulty = 'medium', savedRun = null, slotIndex = -1, onQuitToTitle = null } = {}) {
  window.__dungeon?.close?.({ toTitle: false }); // never two dungeons on one stage
  const sound = host.sound || {}, voice = host.voice || {}, reducedMotion = stillQuery();
  const keys = typeof matchMedia !== 'function' || matchMedia('(hover: hover)').matches; // no key hints where there are no keys
  const newRun = level => new DungeonRun({ items: ITEMS, upgrades: BAND9_UPGRADES, difficulty: level });
  const reopen = data => (data ? DungeonRun.fromJSON(data, ITEMS, BAND9_UPGRADES) : null);
  let run = reopen(savedRun), slot = Number.isInteger(slotIndex) && run ? slotIndex : -1;
  const broken = !!savedRun && !run;
  if (!run || run.over) run = newRun(difficulty);
  let nextLevel = run.difficulty;

  const root = el(`<div class="dg-root" lang="en">
    <canvas class="dg-canvas" aria-hidden="true"></canvas>
    <header class="dg-hud">
      <span class="dg-floor" data-floor></span><span class="dg-diff" data-diff></span>
      <span class="dg-gold" data-gold role="img"></span><span class="dg-score" data-score role="img"></span>
      <div class="dg-hp" data-hp role="img" style="flex:1 1 130px;max-width:230px"><i></i><b></b></div>
      <span class="dg-shield" data-shield role="img"></span>
      <span class="dg-focus" data-focus role="img"></span>
      <span class="dg-streak" data-streak role="img" hidden></span>
      <span class="dg-relic-chip" data-weak hidden title="Your next right answer deals less damage.">🌀 Weak</span>
      <div class="dg-relic-bar" data-relics role="group" aria-label="Your relics"></div>
      <div class="dg-hud-btns">
        <button type="button" data-map title="Dungeon map (M)">Map</button>
        <button type="button" data-pause title="Save or pause (Esc)" aria-label="Save or pause">${keys ? 'Save / Pause' : 'Pause'}</button>
      </div>
    </header>
    <div class="dg-battle" data-battle hidden>
      <section class="dg-enemy-plate" aria-label="Enemy" style="top:calc(var(--dg-under,70px) + 8px)">
        <div class="dg-enemy-head"><b class="dg-enemy-name" data-foe-name></b><span class="dg-boss-phase" data-foe-role></span></div>
        <div class="dg-hp" data-foe-hp role="img"><i></i><b></b></div>
        <div class="dg-relic-bar" data-foe-status></div>
        <div class="dg-intent" data-intent></div>
        <small class="dg-enemy-sub" data-intent-why></small>
      </section>
      <div class="dg-bottom">
        <section class="dg-qbox" data-qbox aria-live="polite" hidden></section>
        <div class="dg-actions" data-actions role="group" aria-label="Your move">${ACTIONS.map((a, i) => `<button type="button" class="dg-act is-${a.id === 'potion' ? 'tonic' : a.id}" data-act="${a.id}" data-n="${i + 1}"><b>${a.icon} ${a.name}</b><em data-count></em><small></small>${keys ? `<kbd style="top:auto;bottom:8px">${i + 1}</kbd>` : ''}</button>`).join('')}</div>
      </div>
    </div>
    <div data-layer></div>
    <div data-floats aria-hidden="true"></div>
    <div data-over style="position:relative;z-index:20"></div>
    <p class="sr" role="status" data-say></p>
  </div>`);
  const $ = q => root.querySelector(q);
  const hud = $('.dg-hud'), battle = $('[data-battle]'), qbox = $('[data-qbox]'), layer = $('[data-layer]'), over = $('[data-over]'), floats = $('[data-floats]');
  const stage = document.getElementById('stage');
  stage.hidden = false; stage.append(root); document.body.classList.add('at-sea', 'dungeon-open'); cover();

  let done = false, busy = false, question = null, askedAt = 0, view = null, chestShut = false, drawer = null, raf = 0, last = 0, scene = null, pausedAt = 0;
  const lanes = { hero: 0, foe: 0 };

  // ==================== the chamber ====================
  let chamber = null;
  const measure = () => { const r = root.getBoundingClientRect(); return [Math.max(1, Math.round(r.width || innerWidth)), Math.max(1, Math.round(r.height || innerHeight)), Math.min(2, window.devicePixelRatio || 1)]; };
  function goFlat(why) {
    if (done || chamber?.flat) return;
    console.warn('The dungeon goes on without 3D', why);
    try { chamber?.dispose?.(); } catch (_) { /* it was broken already */ }
    chamber = createFlatStage(root, { reducedMotion });
    if (scene) chamber.setRoom(scene);
  }
  // One broken animation must not end a run: the chamber turns flat and the fight goes on.
  const fx = (name, ...args) => { try { chamber[name]?.(...args); } catch (e) { goFlat(e); } };
  const resize = () => { fx('resize', ...measure()); underHud(); fit(); };
  // The strip grows with the relics. The enemy's plate and the room screens start under it, wherever it ends.
  const underHud = () => root.style.setProperty('--dg-under', `${hud.offsetTop + hud.offsetHeight}px`);
  function setScene(next) { scene = { isBoss: false, phase: 1, ...next }; fx('setRoom', scene); }
  try {
    const canvas = $('.dg-canvas'); chamber = chamber3D.createDungeon3D(canvas, { reducedMotion });
    canvas.addEventListener('webglcontextlost', () => goFlat('the 3D context was lost'));
  } catch (e) { goFlat(e); }
  function loop(t) {
    if (done) return;
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t; fx('update', dt);
  }

  // ==================== time, sound and small words ====================
  // A sound is an extra: a missing or failing one must never stop a turn halfway.
  function play(name, ...args) { try { sound[name]?.(...args); } catch (e) { console.warn(`No sound for ${name}`, e); } }
  // Delayed steps of a turn wait while the drawer or the map is open, and closing the game forgets them.
  const timers = new Set(), pulses = new Set(); let held = [];
  function after(ms, fn) { const id = setTimeout(() => { timers.delete(id); if (done) return; if (over.firstChild) held.push(fn); else fn(); }, ms); timers.add(id); }
  function pulse(node, cls, ms) {
    if (!node || reducedMotion) return;
    for (const p of pulses) if (p.node === node && p.cls === cls) { clearTimeout(p.id); pulses.delete(p); }
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
    const entry = { node, cls, id: 0 };
    entry.id = setTimeout(() => { pulses.delete(entry); node.classList.remove(cls); }, ms);
    pulses.add(entry);
  }
  function forget() {
    timers.forEach(clearTimeout); timers.clear(); held = [];
    pulses.forEach(p => { clearTimeout(p.id); p.node.classList.remove(p.cls); }); pulses.clear();
    root.querySelectorAll('.dg-phase-banner').forEach(b => b.remove());
  }
  const say = text => { $('[data-say]').textContent = text; };
  function float(side, text, tone = '') {
    const n = el(`<span class="dg-float ${tone}"></span>`); n.textContent = text;
    n.style.left = text.length > 12 && root.clientWidth < 700 ? '50%' : side === 'foe' ? '66%' : '27%'; n.style.top = `${46 - 8 * (lanes[side]++ % 4)}%`;
    floats.append(n); setTimeout(() => n.remove(), 1250);
  }
  function toast(text) {
    root.querySelectorAll('[data-toast]').forEach(t => t.remove());
    const lift = !battle.hidden ? ($('.dg-bottom')?.offsetHeight || 86) + 22 : 18;
    const n = el(`<div class="dg-banner" data-toast style="position:absolute;z-index:21;left:50%;translate:-50% 0;bottom:calc(var(--b) + ${lift}px);width:max-content;max-width:min(92vw,560px);border-radius:16px;pointer-events:none"></div>`); n.textContent = text; root.append(n); say(text);
    setTimeout(() => n.remove(), 3200);
  }
  const listenButton = (text, label = 'Listen') => (text ? `<button type="button" class="dg-qhear" data-listen="${esc(text)}" aria-label="Listen: ${esc(text)}">${SPEAKER}${label ? `<span>${label}</span>` : ''}</button>` : '');

  // ==================== saving ====================
  const titleOf = r => `Act ${numeral(r.act)} · Floor ${r.floor} · ${getDifficulty(r.difficulty).name}`;
  function payload() {
    const facts = { difficulty: run.difficulty, act: run.act, floor: run.floor, hp: run.hp, maxHp: run.maxHp, gold: run.gold };
    return { ...facts, relics: [...run.relics], relicsCount: run.relics.length, score: run.score, title: titleOf(run), meta: { ...facts, relics: run.relics.length, actName: ACTS[run.act - 1]?.name, mode: run.mode }, runState: run.toJSON() };
  }
  // After every room and every turn, so a closed tab costs nothing. A finished run clears the automatic save by itself (slots.js).
  function persist() { try { return saveAuto(payload()); } catch (e) { console.warn('The run could not be saved', e); return null; } }

  // ==================== the strip at the top ====================
  const copyFoe = foe => (foe ? { name: foe.name, role: foe.role, isBoss: foe.isBoss, hp: foe.hp, maxHp: foe.maxHp, shield: foe.shield, burn: foe.burn, vulnerable: foe.vulnerable, phase: foe.phase, intent: foe.intent } : null);
  // The run already stands after both halves of a turn, so the screen keeps its own numbers and moves them blow by blow.
  const snapshot = () => ({ hp: run.hp, maxHp: run.maxHp, shield: run.shield, focus: run.focus, weak: run.weak, foe: copyFoe(run.enemy) || view?.foe || null });
  function bar(node, hp, max, label) {
    const part = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0;
    node.querySelector('i').style.width = `${part * 100}%`; node.querySelector('b').textContent = `HP ${hp}/${max}`;
    node.classList.toggle('is-low', part > 0 && part <= 0.3); node.setAttribute('aria-label', `${label}: ${hp} of ${max} HP`);
  }
  function syncHud() {
    const d = getDifficulty(run.difficulty), chip = $('[data-diff]'), heldGold = chestShut ? run.room?.gold || 0 : 0;
    $('[data-floor]').textContent = `ACT ${numeral(run.act)} · FLOOR ${run.floor}/${FLOORS}`;
    chip.textContent = d.name.toUpperCase(); chip.className = `dg-diff is-diff-${d.id}`; chip.title = d.band;
    $('[data-gold]').textContent = `🪙 ${run.gold - heldGold}`; $('[data-gold]').setAttribute('aria-label', `${run.gold - heldGold} Gold`);
    $('[data-score]').textContent = `★ ${run.score}`; $('[data-score]').setAttribute('aria-label', `Score ${run.score}`);
    bar($('[data-hp]'), view.hp, view.maxHp, 'You');
    $('[data-shield]').textContent = `🛡️ ${view.shield}`; $('[data-shield]').setAttribute('aria-label', `Shield ${view.shield}`); $('[data-shield]').classList.toggle('is-zero', !view.shield);
    const f = $('[data-focus]'); f.setAttribute('aria-label', `Focus ${view.focus} of ${run.maxFocus}`);
    f.innerHTML = `${Array.from({ length: run.maxFocus }, (_, i) => `<i class="dg-fpip${i < view.focus ? ' is-on' : ''}"></i>`).join('')}<span>✦ ${view.focus}/${run.maxFocus}</span>`;
    const streak = $('[data-streak]');
    if (run.streak >= 2) { streak.hidden = false; streak.textContent = `🔥 ${run.streak} Streak`; streak.setAttribute('aria-label', `Answer streak ${run.streak}`); }
    else { streak.hidden = true; streak.textContent = ''; streak.removeAttribute('aria-label'); }
    if (root.clientWidth < 700) { $('[data-score]').hidden = run.mode === 'battle'; $('[data-shield]').hidden = !view.shield; } // a phone has room for what the fight needs
    else { $('[data-score]').hidden = false; $('[data-shield]').hidden = false; }
    $('[data-weak]').hidden = !view.weak;
    $('[data-relics]').innerHTML = run.relics.map(id => RELICS[id]).filter(Boolean).map(r => `<button type="button" class="dg-relic-pip" data-relic-info="${r.id}" title="${esc(r.name)}: ${esc(r.desc)}" aria-label="${esc(r.name)}: ${esc(r.desc)}">${r.icon}</button>`).join('');
    $('[data-relics]').hidden = !run.relics.length;
    $('[data-pause]').hidden = run.over; $('[data-map]').hidden = run.over || run.mode === 'map'; // the map is on the screen already
    underHud();
  }
  function syncFoe() {
    const foe = view.foe; if (!foe) return;
    $('[data-foe-name]').textContent = foe.name;
    const role = $('[data-foe-role]'), second = foe.isBoss && foe.phase > 1;
    role.textContent = foe.isBoss ? (second ? 'PHASE 2 · ENRAGED' : 'BOSS · PHASE 1') : foe.role === 'elite' ? 'ELITE' : 'GUARDIAN';
    bar($('[data-foe-hp]'), foe.hp, foe.maxHp, foe.name);
    $('[data-foe-status]').innerHTML = [
      foe.shield > 0 ? `<span class="dg-shield" title="Shield stops damage first.">🛡️ ${foe.shield}</span>` : '',
      foe.burn > 0 ? `<span class="dg-relic-chip" title="Burn hurts before every enemy move, then halves.">🔥 Burn ${foe.burn}</span>` : '',
      foe.vulnerable > 0 ? `<span class="dg-relic-chip" title="Takes 30% more damage from your next hits.">⚡ Vulnerable ${foe.vulnerable}</span>` : '',
    ].join('');
    syncIntent(foe.intent);
  }
  function syncIntent(intent) {
    const box = $('[data-intent]'), why = $('[data-intent-why]'); box.hidden = why.hidden = !intent; if (!intent) return;
    const [icon, tone] = INTENTS[intent.type] || INTENTS.attack, ultimate = intent.type === 'ultimate';
    box.className = `dg-intent ${tone}`; why.textContent = `Next move: ${intent.desc}`;
    box.textContent = `${icon} ${intent.label}${ultimate ? ' — Break with Band 9 Skill!' : ''}`;
  }
  function syncActions() {
    const asking = !!question && !question.answered;
    const breakReady = Boolean(view?.foe?.intent?.interruptible && run.canUse('skill'));
    $('[data-actions]').querySelectorAll('[data-act]').forEach(b => {
      const a = ACTIONS.find(x => x.id === b.dataset.act), tonic = a.id === 'potion', isBreak = a.id === 'skill' && breakReady;
      b.disabled = busy || !run.canUse(a.id);
      b.classList.toggle('is-break-ready', isBreak);
      b.querySelector('small').textContent = isBreak ? 'Breaks the Ultimate!' : a.sub(run);
      const count = b.querySelector('[data-count]'); count.textContent = tonic ? `×${run.potions}` : a.id === 'skill' ? `✦${run.skillCost}` : ''; count.hidden = !count.textContent;
    });
    // One thing at a time: from the question to the enemy's answer the four cards make room, and the tonic moves into the head line.
    $('[data-actions]').hidden = asking || (busy && !!question); const sip = qbox.querySelector('[data-sip]');
    if (sip) { sip.hidden = !asking || !run.canUse('potion'); sip.textContent = `🧪 Tonic ×${run.potions}`; }
    fit();
  }
  // The deck and the enemy's plate share a small screen. On a phone held sideways they stand side by side; upright, the
  // answered card gets shorter, and the plate steps back only while a question needs its room.
  function fit() {
    if (battle.hidden || !view?.foe) return;
    const plate = $('.dg-enemy-plate'), deck = $('.dg-bottom'), actions = $('[data-actions]'), W = root.clientWidth, H = root.clientHeight;
    const beside = W >= 700 && H < 560, small = beside || W < 700, open = !qbox.hidden, asking = open && !question?.answered, chosen = open && !asking && !actions.hidden;
    plate.hidden = false; deck.style.right = beside ? `${plate.offsetWidth + 28}px` : ''; actions.style.gridTemplateColumns = beside ? 'repeat(2,minmax(0,1fr))' : '';
    $('[data-intent-why]').hidden = !view.foe.intent || (small && open);
    actions.querySelectorAll('[data-act]').forEach(b => { const short = beside || (small && open); b.querySelector('small').hidden = short; b.style.minHeight = short ? '46px' : ''; });
    qbox.querySelectorAll('[data-option]').forEach(b => { b.hidden = small && !asking && (chosen || !b.matches('.is-yes, .is-no')); b.style.fontSize = beside ? '.82rem' : ''; b.querySelector('kbd').hidden = beside && !keys; });
    if (!open) return;
    qbox.style.maxHeight = ''; qbox.style.overflowY = 'auto';
    const under = hud.offsetTop + hud.offsetHeight + 8, below = actions.hidden ? 20 : actions.offsetHeight + 30, room = top => Math.max(110, H - top - below);
    if (asking && !beside && qbox.offsetHeight > room(plate.offsetTop + plate.offsetHeight)) plate.hidden = true;
    qbox.style.maxHeight = `${room(beside || plate.hidden ? under : plate.offsetTop + plate.offsetHeight)}px`;
  }
  const syncBattle = () => { syncHud(); syncFoe(); syncActions(); };

  // ==================== the screens ====================
  const topView = () => over.firstElementChild || layer.firstElementChild || (battle.hidden ? null : $('.dg-bottom'));
  const buttonsOf = box => [...(box?.querySelectorAll('button, input') || [])].filter(b => !b.disabled && b.offsetParent !== null);
  function focusFirst(box) { (box?.querySelector('[data-first]:not(:disabled)') || buttonsOf(box)[0])?.focus({ preventScroll: true }); }
  function show(node) { layer.replaceChildren(...(node ? [node] : [])); if (node && !over.firstChild) focusFirst(node); }
  // A room screen lies under the strip, so that Save / Pause stays in reach without a keyboard. The drawer covers everything.
  const modal = (inner, label, room = true) => {
    const box = el(`<div class="dg-modal" role="dialog" aria-label="${esc(label)}">${inner}</div>`);
    if (room) { box.style.zIndex = '3'; box.style.paddingTop = 'calc(var(--dg-under,70px) + 12px)'; box.firstElementChild.style.maxHeight = 'calc(100dvh - var(--dg-under,70px) - 34px)'; }
    return box;
  };

  function render() {
    busy = false; question = null; qbox.hidden = true; qbox.replaceChildren();
    const fighting = run.mode === 'battle';
    view = null; view = snapshot(); battle.hidden = !fighting;
    play('boss', fighting && run.enemy.isBoss); play('energy', fighting ? (run.enemy.isBoss ? 0.9 : 0.62) : 0.35);
    if (fighting) { show(null); beginBattle(); }
    else if (run.mode === 'map') {
      // Between acts the navigator waits at a fire; otherwise the room just left stays behind the map.
      if (!scene || scene.act !== run.act) setScene({ act: run.act, roomType: 'campfire' });
      show(mapView(true));
    } else if (run.mode === 'draft') {
      if (run.draft.from === 'treasure' || !scene) setScene({ act: run.act, roomType: 'treasure' });
      show(chestShut ? treasureView() : draftView());
    } else if (run.mode === 'campfire') { setScene({ act: run.act, roomType: 'campfire' }); show(campfireView()); }
    else if (run.mode === 'merchant') { setScene({ act: run.act, roomType: 'merchant' }); show(merchantView()); }
    else show(endView());
    syncHud(); if (fighting) { syncFoe(); syncActions(); focusFirst($('.dg-bottom')); }
  }
  // Another run takes over: a new one, or one from a slot.
  function adopt(next, from = -1) { forget(); closeOver(true); run = next; slot = from; scene = null; chestShut = false; voice.hush?.(); persist(); render(); }

  // ---------- the map ----------
  function mapView(choose) {
    const a = ACTS[run.act - 1], nodes = run.map.filter(n => n.act === run.act), firstRow = Math.min(...nodes.map(n => n.row));
    const open = choose ? run.availableNodes().map(n => n.id) : [], here = run.position;
    // From left to right: four rows fit a phone held either way, and the boss waits at the end.
    const at = n => [12.5 + (n.row - firstRow) * 25, [18, 50, 82][n.col] ?? 50];
    const lines = nodes.flatMap(n => n.next.map(id => nodes.find(m => m.id === id)).filter(Boolean).map(m => {
      const [x1, y1] = at(n), [x2, y2] = at(m), mid = (x1 + x2) / 2, walked = n.visited && m.visited, now = n.id === here && open.includes(m.id);
      return `<path class="${walked ? 'is-done' : now ? 'is-avail' : ''}" style="filter:none${walked ? ';opacity:.5' : ''}" d="M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}" vector-effect="non-scaling-stroke"/>`;
    })).join('');
    const rooms = nodes.map(n => {
      const r = ROOMS[n.type], [x, y] = at(n), i = open.indexOf(n.id), foe = ENEMIES[n.enemyId], state = i >= 0 ? 'open' : n.id === here ? 'you are here' : n.visited ? 'cleared' : 'not reachable now';
      return `<button type="button" class="dg-node is-${n.type}${i >= 0 ? ' is-avail' : ''}${n.id === here ? ' is-current' : n.visited ? ' is-done' : ''}" style="position:absolute;left:${x}%;top:${y}%;translate:-50% -50%" data-node="${n.id}"${i >= 0 ? ` data-n="${i + 1}"${i ? '' : ' data-first'}` : ' disabled'} title="${esc(foe ? foe.name : r.name)}" aria-label="${r.name}${foe ? `, ${esc(foe.name)}` : ''}, floor ${n.row + 1}, ${state}"><span aria-hidden="true" style="font-size:1.4rem">${r.icon}</span>${r.name}</button>`;
    }).join('');
    const box = modal(`<section class="dg-map">
      <h2>Act ${a.numeral} · ${esc(a.name)}</h2><p${root.clientHeight < 480 ? ' class="sr"' : ''}>${choose ? (here ? 'Choose your next room.' : 'Choose your first room. The boss waits at the end of every path.') : esc(a.desc)}</p>
      <div class="dg-map-stage" style="overflow:visible;min-height:clamp(200px,calc(100dvh - var(--dg-under,70px) - 190px),340px)"><svg class="dg-map-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${rooms}</div>
      ${choose ? '' : '<div class="dg-row"><button type="button" class="dg-go" data-shut data-first>Back to the fight</button></div>'}
    </section>`, `Dungeon map, act ${a.numeral}`, choose);
    if (!choose && run.mode !== 'battle') box.querySelector('[data-shut]').textContent = 'Back to the room';
    return box;
  }
  function enterNode(id) {
    if (done || busy || over.firstChild) return null;
    const got = run.enterNode(id); if (!got.ok) return got;
    chestShut = got.type === 'treasure' && run.mode === 'draft';
    if (run.enemy?.isBoss) play('bossRoar'); else play('menuSelect');
    persist(); render();
    if (got.type === 'treasure' && !chestShut) toast('Every relic is on board already. You take the Gold.');
    return got;
  }

  // ---------- treasure, relics, campfire, merchant ----------
  const relicCard = (id, i) => `<button type="button" class="dg-relic-card" data-relic="${id}" data-n="${i + 1}"${i ? '' : ' data-first'}><span aria-hidden="true" style="font-size:1.9rem;line-height:1.1">${RELICS[id].icon}</span><b>${esc(RELICS[id].name)}</b><small>${esc(RELICS[id].desc)}</small></button>`;
  const row = (i, attr, icon, name, desc, tag = '', off = false) => `<button type="button" class="dg-shop-item" ${attr} data-n="${i + 1}"${i ? '' : ' data-first'}${off ? ' disabled style="opacity:.5;cursor:default"' : ''}><span style="flex:1 1 200px">${icon} <b>${esc(name)}</b><br><small>${esc(desc)}</small></span>${tag ? `<strong style="color:#ffd166">${tag}</strong>` : ''}</button>`;
  const treasureView = () => modal(`<section class="dg-event"><h2>💎 Sunken Treasure</h2><p>An oak chest with brass locks. Nothing in this room is breathing.</p>
    <div class="dg-row"><button type="button" class="dg-go" data-open-chest data-n="1" data-first>Open the chest</button></div></section>`, 'Treasure room');
  function draftView() {
    const chest = run.draft.from === 'treasure';
    return modal(`<section class="dg-modal-card"><h2>${chest ? `The chest holds ${run.room?.gold || 0} Gold and a relic` : 'Victory! Choose a relic'}</h2><p>Take one. It stays with you until the run ends.</p>
      <div class="dg-relics">${run.draft.options.map(relicCard).join('')}</div>
      <div class="dg-row"><button type="button" class="dg-btn" data-skip data-n="${run.draft.options.length + 1}">Skip for +${SKIP_GOLD} Gold</button></div></section>`, 'Choose a relic');
  }
  const campfireView = () => modal(`<section class="dg-event"><h2>🔥 Campfire</h2><p>Dry wood, a quiet hour, and time for one thing only.</p>
    <div class="dg-event-opts">
      ${row(0, 'data-fire="rest"', '🛌', 'Rest', `You have ${run.hp} of ${run.maxHp} HP.`, `+${Math.round(REST_HEAL * 100)}% HP`)}
      ${row(1, 'data-fire="forge"', '⚒️', 'Temper Blade', 'Every Strike hits harder until the run ends.', `+${FORGE_POWER} Strike`)}
    </div></section>`, 'Campfire');
  function merchantView() {
    return modal(`<section class="dg-event"><h2>⚖️ The Merchant</h2><p>You have <b>${run.gold} Gold</b>. The prices are not open to discussion.</p>
      <div class="dg-shop-grid">${run.room.stock.map((item, i) => row(i, `data-buy="${i}"`, item.icon, item.name, item.desc, item.sold ? 'Sold' : `🪙 ${item.price}`, item.sold || run.gold < item.price)).join('')}</div>
      <div class="dg-row"><button type="button" class="dg-btn" data-leave data-n="${run.room.stock.length + 1}">Leave the shop</button></div></section>`, 'Merchant');
  }
  function openChest() { chestShut = false; play('relic'); render(); say(`You found ${run.room?.gold || 0} Gold. Choose a relic.`); }
  // Every room ends here: the engine goes back to its map, the run is saved, and the player hears what was gained.
  function leaveWith(got, text, tone) { if (!got?.ok) return got; tone?.(); persist(); render(); if (text) toast(text); return got; }
  function pickRelic(id) { return leaveWith(run.pickRelic(id), `${RELICS[id]?.name} is yours. ${RELICS[id]?.desc}`, () => play('relic')); }
  function useCampfire(choice) { const got = run.useCampfire(choice); return leaveWith(got, choice === 'rest' ? `You rest and heal ${got.healed} HP.` : `Your blade is sharper: +${got.power} Strike power in all.`, () => (choice === 'rest' ? play('lantern', 0) : play('shield'))); }
  function buy(index) {
    const got = run.buyMerchant(index);
    if (!got.ok) { play('miss'); toast(got.reason === 'full' ? 'Your belt is full: five tonics is the most you can carry.' : 'You cannot buy that.'); return got; }
    if (got.item.kind === 'relic') play('relic'); else play('coin');
    persist(); render(); toast(`${got.item.name} is on board.`); return got;
  }

  // ==================== a fight ====================
  function beginBattle() {
    const foe = run.enemy;
    setScene({ act: run.act, roomType: 'combat', enemyId: foe.id, isBoss: foe.isBoss, phase: foe.phase });
    if (run.shield > 0) fx('playerGuard', { active: true });
    say(`${foe.name}. ${foe.hp} HP. Next move: ${foe.intent.label}.`);
  }
  function chooseAction(which) {
    const id = typeof which === 'number' ? ACTIONS[which - 1]?.id : which === 'tonic' ? 'potion' : which;
    if (done || busy || over.firstChild || run.mode !== 'battle') return null;
    if (id === 'potion') return drink();
    if (question && !question.answered) return null;
    const q = run.buildChallenge(id); if (!q) { play('miss'); return null; }
    voice.hush?.(); play('menuSelect'); question = { q, answered: false }; askedAt = performance.now();
    const text = spoken(q.full, q.item.p); if (text) voice.prepare?.(text);
    qbox.className = `dg-qbox is-${id}`; qbox.hidden = false;
    const gap = esc(q.prompt).replace('___', '<span class="dg-gap">___</span>');
    qbox.innerHTML = `<div class="dg-qhead"><span class="dg-qkind">${ACTIONS.find(a => a.id === id).icon} ${esc(q.title)}</span><div data-qtools style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end"><button type="button" class="dg-btn" data-act="potion" data-n="4" data-sip style="white-space:nowrap" hidden></button><button type="button" class="dg-qhear" data-back-move style="white-space:nowrap">Change move</button></div></div>
      <p class="dg-qtext">${q.kind === 'form' ? `Meaning: <b>${gap}</b>` : gap}</p>
      ${q.hint ? `<div class="dg-qwhy" data-hint>💡 ${esc(q.hint)}</div>` : ''}
      <div class="dg-qopts" role="group" aria-label="Answers">${q.options.map((o, i) => `<button type="button" data-option="${i}" data-n="${i + 1}"${i === q.eliminated ? ' disabled style="text-decoration:line-through"' : ''}><kbd>${i + 1}</kbd><span style="min-width:0;overflow-wrap:anywhere">${esc(o)}</span></button>`).join('')}</div>
      <div class="dg-qwhy" data-note hidden></div>`;
    syncActions(); focusFirst(qbox.querySelector('.dg-qopts'));
    return q;
  }
  function backToMoves() {
    if (done || busy || over.firstChild || run.mode !== 'battle' || !question || question.answered) return false;
    voice.hush?.(); question = null; qbox.hidden = true; qbox.replaceChildren();
    play('menuMove'); syncActions(); focusFirst($('[data-actions]'));
    return true;
  }
  function drink() {
    const got = run.resolvePlayerTurn({ action: 'potion' }); if (!got.ok) { play('miss'); return got; }
    persist(); lanes.hero = 0; float('hero', `+${got.healed} HP`, 'is-heal'); play('lantern', 0);
    view.hp = run.hp; syncHud(); syncActions(); say(`Tonic: ${got.healed} HP back. It is still your turn.`);
    return got;
  }
  function answerChallenge(choice) {
    if (done || busy || over.firstChild || !question || question.answered) return null;
    const { q } = question, i = Number(choice); if (!q.options[i] || i === q.eliminated) return null;
    const right = i === q.right, fast = right && (performance.now() - askedAt) / 1000 < FAST_SECONDS;
    const report = run.resolvePlayerTurn({ action: q.action, right, fast, item: q.item }); if (!report.ok) return report;
    question.answered = true; busy = true; persist(); lanes.hero = lanes.foe = 0;
    showAnswer(q, i); playerBeat(report); syncBattle();
    if (report.victory && !report.enemyTurn) after(BREATH, () => victory(report)); else after(BEAT, () => enemyBeat(report));
    return report;
  }
  // The card stays open with the answer on it until the next action, so the fight is quick and nobody has to read in a hurry.
  function showAnswer(q, picked) {
    const right = picked === q.right, text = spoken(q.full, q.item.p), gap = qbox.querySelector('.dg-gap');
    qbox.querySelectorAll('[data-option]').forEach(b => {
      const i = Number(b.dataset.option); b.disabled = true; b.removeAttribute('data-n');
      if (i === q.right) b.classList.add('is-yes'); else if (i === picked) b.classList.add('is-no');
    });
    if (gap) { gap.textContent = q.answer; }
    qbox.querySelector('[data-back-move]')?.remove();
    const tools = qbox.querySelector('[data-qtools]'); if (tools) tools.hidden = true;
    qbox.querySelector('[data-hint]')?.remove(); if (text) qbox.querySelector('.dg-qhead').append(el(listenButton(text)));
    const verdict = qbox.querySelector('.dg-qkind'); verdict.className = `dg-qfb ${right ? 'is-good' : 'is-bad'}`;
    verdict.textContent = right ? '✓ Right.' : `✗ You chose “${q.options[picked]}”. The answer is “${q.answer}”.`;
    const note = qbox.querySelector('[data-note]'); note.hidden = false;
    note.innerHTML = `${q.kind === 'form' ? `In a sentence: ${esc(q.full)}` : q.kind === 'upgrade' ? esc(q.note) : `It means: ${esc(q.note)}`}${q.kind === 'upgrade' ? `<br><b>Band 6:</b> ${esc(q.band6)}<br><b>Band 9:</b> ${esc(q.band9)}` : ''}`;
  }

  // First half of a turn: what the player did.
  function playerBeat(r) {
    const foe = view.foe;
    if (r.action === 'skill') view.focus = Math.max(0, view.focus - run.skillCost); else if (r.right) view.focus = Math.min(run.maxFocus, view.focus + 1);
    if (!r.right) { play('miss'); float('hero', 'MISSED', 'is-miss'); return; }
    if (r.fast) float('hero', 'QUICK!', '');
    if (r.action === 'guard') {
      view.shield += r.shield; view.hp += r.healed; play('shield'); fx('playerGuard', { active: true });
      float('hero', `+${r.shield} SHIELD`, 'is-shield'); if (r.healed) float('hero', `+${r.healed} HP`, 'is-heal');
      return;
    }
    foe.shield = r.interrupted ? 0 : Math.max(0, foe.shield - r.absorbed); foe.hp = Math.max(0, foe.hp - (r.dmg - r.absorbed));
    foe.burn += r.burn; foe.vulnerable = r.action === 'skill' ? run.enemy?.vulnerable || 0 : Math.max(0, foe.vulnerable - 1);
    play('slash', r.crit); play('right', 2); fx('playerAttack', { kind: r.action, crit: r.crit });
    if (r.right && r.dmg > 0) pulse($('.dg-enemy-plate'), 'is-hit', 320);
    if (r.right && (r.action === 'skill' || r.crit || r.interrupted)) pulse(root, 'is-crit-flash', 420);
    float('foe', `-${r.dmg}${r.crit ? ' CRIT!' : ''}`, r.crit ? 'is-crit' : 'is-dmg');
    if (r.absorbed) float('foe', `🛡️ ${r.absorbed} STOPPED`, 'is-shield');
    if (r.interrupted) { float('foe', 'INTERRUPTED!', 'is-crit'); play('bell'); foe.intent = null; }
    if (r.phaseShift && foe.hp > 0 && foe.hp <= foe.maxHp * 0.5) after(BEAT / 2, secondPhase);
  }
  function secondPhase() {
    const foe = view.foe; if (!foe || foe.phase > 1) return;
    foe.phase = 2; if (run.enemy) { foe.shield = run.enemy.shield; foe.intent = run.enemy.intent; view.focus = run.focus; }
    scene.phase = 2; play('bossRoar'); fx('setBossPhase', 2); float('foe', 'PHASE 2 · ENRAGED', 'is-crit');
    root.querySelectorAll('.dg-phase-banner').forEach(b => b.remove());
    const banner = el(`<div class="dg-phase-banner" role="status" aria-live="polite"><strong>⚡ PHASE 2 · ENRAGED</strong><span>Break ${esc(foe.intent?.name || 'the Ultimate')} with a Band 9 Skill!</span></div>`);
    root.append(banner); after(1850, () => banner.remove());
    syncBattle();
  }
  // Second half: what the enemy did. From here on the screen shows the run itself again.
  function enemyBeat(r) {
    const t = r.enemyTurn; lanes.hero = lanes.foe = 0;
    if (t) {
      if (t.burn > 0) { float('foe', `🔥 -${t.burn}`, 'is-dmg'); pulse($('.dg-enemy-plate'), 'is-hit', 260); }
      if (t.type === 'fortify') { play('shield'); float('foe', `+${t.shield} SHIELD`, 'is-shield'); }
      else if (t.type === 'gather') float('foe', t.name.toUpperCase(), 'is-crit');
      else if (t.type === 'staggered') float('foe', 'STAGGERED', 'is-crit');
      else if (t.type !== 'none') {
        const stopped = t.lost === 0;
        for (let k = 0; k < t.hits; k++) after(k * HIT_GAP, () => fx('enemyAttack', { dmg: Math.ceil(t.dmg / t.hits), blocked: stopped }));
        if (stopped) play('shield'); else if (t.type === 'ultimate') play('cannon'); else play('crash');
        if (t.blocked) float('hero', `🛡️ ${t.blocked} BLOCKED`, 'is-shield');
        if (t.lost > 0) { float('hero', `-${t.lost}`, 'is-dmg'); pulse(root, 'is-hurt', 380); }
        if (t.drained) float('hero', '-1 FOCUS', 'is-miss');
        if (t.reflected) float('foe', `-${t.reflected} REFLECTED`, 'is-dmg');
        if (t.survived) { float('hero', '🕊️ SAVED AT 10 HP', 'is-heal'); play('relic'); }
      }
    }
    if (r.phaseShift) secondPhase();
    if (r.victory) { view.foe.hp = 0; view.hp = run.hp - (r.reward?.healed || 0); syncHud(); syncFoe(); after(BREATH, () => victory(r)); return; }
    view = snapshot(); if (!view.shield) fx('playerGuard', { active: false });
    syncHud(); syncFoe(); syncActions();
    if (r.defeat) { say('You have fallen.'); play('horn'); after(1100, render); return; }
    after(BREATH, nextTurn);
  }
  function nextTurn() {
    busy = false; syncActions();
    if (root.contains(document.activeElement) ? document.activeElement.disabled : true) focusFirst($('[data-actions]'));
    say(`Your turn. You have ${run.hp} HP. ${run.enemy.name} has ${run.enemy.hp}. Next move: ${run.enemy.intent.label}.`);
  }
  function victory(r) {
    view.foe.hp = 0; view.foe.intent = null; syncFoe(); fx('enemyDefeat'); play('boss', false); play('horn'); float('foe', r.enemy.isBoss ? 'BOSS SLAIN!' : 'VICTORY!', 'is-crit');
    after(1150, () => { render(); toast(`+${r.reward.gold} Gold · +${r.reward.score} Score${r.reward.healed ? ` · +${r.reward.healed} HP` : ''}`); });
  }

  // ==================== the end of a run ====================
  function endView() {
    const d = getDifficulty(run.difficulty), s = run.stats, stat = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
    return modal(`<section class="dg-end ${run.won ? 'is-win' : 'is-loss'}">
      <span class="is-diff-${d.id}" style="justify-self:start">${run.won ? `👑 ${d.name.toUpperCase()} CLEAR!` : `${d.name.toUpperCase()} · ${d.band.toUpperCase()}`}</span>
      <h2>${run.won ? 'The lighthouse burns again' : `You fell on floor ${run.floor}`}</h2>
      <p>${run.won ? 'Three acts, three bosses, and the vault is open.' : 'The sea keeps your Gold. You keep every phrase you learned.'}</p>
      <dl>${stat('Floors cleared', `${s.floors}/${FLOORS}`)}${stat('Bosses slain', `${s.bosses}/${ACTS.length}`)}${stat('Accuracy', `${run.accuracy}%`)}${stat('Best streak', s.bestStreak)}${stat('Score', run.score)}</dl>
      ${run.missed.length ? `<h3>Phrases to look at again</h3><ul class="caught">${run.missed.map(m => `<li><span><b>${esc(m.p)}</b> — ${esc(m.def)}</span>${listenButton(spoken(m.p), '')}</li>`).join('')}</ul>` : s.answered ? '<p>You did not miss a single phrase.</p>' : ''}
      <div class="dg-row"><button type="button" class="dg-go" data-again data-first>New Run</button><button type="button" class="dg-btn" data-quit>Return to Title</button></div>
    </section>`, run.won ? 'Victory' : 'Defeat');
  }

  // ==================== pause: save, load, settings, quit ====================
  function openOver(node) {
    if (!over.firstChild) pausedAt = performance.now();
    over.replaceChildren(node); [hud, battle, layer].forEach(n => { n.inert = true; }); focusFirst(node);
  }
  function closeOver(quiet = false) {
    if (!over.firstChild) return;
    over.replaceChildren(); drawer = null; [hud, battle, layer].forEach(n => { n.inert = false; }); askedAt += performance.now() - pausedAt;
    if (quiet) return;
    if (!busy) focusFirst(topView()); const list = held; held = []; list.forEach(fn => { if (!done) fn(); });
  }
  function peekMap() { if (done || run.over || run.mode === 'map') return; if (over.firstChild) { if (!drawer) closeOver(); return; } play('menuSelect'); openOver(mapView(false)); }
  function openPause(page = 'main') {
    if (done || run.over) return null;
    voice.hush?.();
    if (!drawer) play('menuSelect');
    drawer = ['main', 'save', 'load', 'settings'].includes(page) ? page : 'main'; openOver(drawerView()); return drawer;
  }
  const back = '<button type="button" class="dg-btn" data-page="main">Back</button>';
  function drawerView(message = '') {
    const pages = {
      main: () => `<h2>Paused</h2><p>${titleOf(run)}. The run saves itself after every room and every turn.</p>
        <div class="ps-list">
          <button type="button" class="ps-item" data-shut data-first>Resume</button>
          <button type="button" class="ps-item" data-page="save">Save Game</button>
          <button type="button" class="ps-item" data-page="load">Load Game</button>
          <button type="button" class="ps-item" data-page="settings">Settings</button>
          <button type="button" class="ps-item" data-quit>Quit to Title</button>
        </div>`,
      save: () => `<h2>Save Game</h2><p>${esc(message || 'Choose a slot for this run.')}</p>${slotList('save')}<div class="dg-row">${back}</div>`,
      load: () => `<h2>Load Game</h2><p>${esc(message || 'The run you are in now ends when you load another one. Save it first if you want to keep it.')}</p>${slotList('load')}<div class="dg-row">${back}</div>`,
      settings: () => `<h2>Settings</h2>
        <div class="ps-settings">${[['music', 'Music'], ['effects', 'Sounds'], ['voice', 'Emma’s voice']].map(([k, t]) => `<label><span>${t}</span><input type="checkbox" data-sound="${k}"${host.settings?.[k] ? ' checked' : ''}></label>`).join('')}</div>
        <h3>Difficulty of your next run</h3><p>This run stays on ${getDifficulty(run.difficulty).name}.</p>
        <div class="ps-diff-grid" style="grid-template-columns:1fr 1fr" role="group" aria-label="Difficulty of your next run">${Object.values(DIFFICULTIES).map(d => `<button type="button" class="ps-diff-card is-${d.id}" data-level="${d.id}" aria-pressed="${d.id === nextLevel}"><b>${d.name}</b><em>${d.band}</em></button>`).join('')}</div>
        <div class="dg-row">${back}</div>`,
    };
    return modal(`<section class="dg-pause">${pages[drawer]()}</section>`, 'Pause menu', false);
  }
  let armed = ''; // a slot that asks for a second tap before anything is lost
  function slotList(mode) {
    const saves = listSlots();
    return `<div class="ps-slots">${Array.from({ length: SLOT_COUNT }, (_, i) => {
      const s = saves[i], d = s && getDifficulty(s.difficulty), sure = armed === `${mode}${i}`;
      const when = s ? new Date(s.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      return `<button type="button" class="ps-slot${s ? '' : ' is-empty'}" data-${mode}="${i}" data-n="${i + 1}"${mode === 'load' && !s ? ' disabled' : ''}>
        <span class="ps-slot-head"><b>Slot ${i + 1}${i === slot ? ' · this run' : ''}</b>${s ? `<span class="is-diff-${d.id}">${d.name}</span>` : '<span>Empty Memory Slot</span>'}</span>${s
        ? `<span class="ps-slot-meta"><span>Act ${numeral(s.act)} · Floor ${s.floor}</span><span>HP ${s.hp}/${s.maxHp}</span><span>${s.gold} Gold</span><span>${s.relicsCount} ${s.relicsCount === 1 ? 'relic' : 'relics'}</span></span><span class="ps-slot-time">${when}</span>` : ''}${sure
        ? `<b style="color:#ffb3bf">${mode === 'save' ? 'Press again to replace this save' : 'Press again to leave this run and load'}</b>` : ''}</button>`;
    }).join('')}</div>`;
  }
  function turnPage(page, message = '') { drawer = page; openOver(drawerView(message)); }
  function useSlot(mode, i) {
    const saves = listSlots();
    if ((mode === 'load' || (saves[i] && i !== slot)) && armed !== `${mode}${i}`) { armed = `${mode}${i}`; turnPage(mode); over.querySelector(`[data-${mode}="${i}"]`)?.focus({ preventScroll: true }); return null; }
    armed = '';
    if (mode === 'load') {
      const save = loadFromSlot(i), next = reopen(save);
      if (!next || next.over) { play('miss'); turnPage('load', 'This save cannot be opened.'); return null; }
      play('menuSelect'); adopt(next, i); toast(`Slot ${i + 1} loaded.`); return next;
    }
    let saved = null; try { saved = saveToSlot(i, payload()); } catch (e) { console.warn('The slot could not be written', e); }
    if (saved) { slot = i; play('menuSelect'); } else play('miss');
    turnPage('save', !saved ? 'This device refused to store the save.' : host.stored === false ? `Saved in slot ${i + 1}, but this browser forgets it when the page closes.` : `Saved in slot ${i + 1}.`); say(over.querySelector('p')?.textContent || '');
    return saved;
  }
  function setLevel(id) { nextLevel = saveDifficulty(id); turnPage('settings'); over.querySelector(`[data-level="${nextLevel}"]`)?.focus({ preventScroll: true }); }

  // ==================== clicks and keys ====================
  root.addEventListener('click', e => {
    const b = e.target.closest('button, [data-relic-info]'); if (!b || b.disabled || done) return;
    const d = b.dataset;
    if (d.listen) return void voice.say?.(d.listen, true);
    if ('backMove' in d) return void backToMoves();
    if (d.act) return void chooseAction(d.act);
    if (d.option) return void answerChallenge(Number(d.option));
    if (d.node) return void enterNode(d.node);
    if (d.relicInfo) { const r = RELICS[d.relicInfo]; if (!r) return; play('menuMove'); return toast(`${r.icon} ${r.name} — ${r.desc}`); }
    if (d.relic) return void pickRelic(d.relic);
    if (d.fire) return void useCampfire(d.fire);
    if (d.buy) return void buy(Number(d.buy));
    if (d.save) return void useSlot('save', Number(d.save));
    if (d.load) return void useSlot('load', Number(d.load));
    if (d.level) { play('menuMove'); return setLevel(d.level); }
    if (d.page) { armed = ''; play('menuSelect'); return turnPage(d.page); }
    if ('openChest' in d) return openChest();
    if ('skip' in d) return void leaveWith(run.skipRelic(), `+${SKIP_GOLD} Gold instead.`, () => play('coin'));
    if ('leave' in d) return void leaveWith(run.leaveRoom(), '', () => play('menuSelect'));
    if ('map' in d) return peekMap();
    if ('pause' in d) return void openPause();
    if ('shut' in d) { play('menuSelect'); return closeOver(); }
    if ('again' in d) { play('menuSelect'); return adopt(newRun(nextLevel)); }
    if ('quit' in d) { play('menuSelect'); return close(); }
  });
  root.addEventListener('change', e => {
    const k = e.target.dataset?.sound; if (!k) return;
    host.setSound?.(k, e.target.checked); if (k === 'music' && e.target.checked) { play('start'); play('boss', run.mode === 'battle' && !!run.enemy?.isBoss); }
    play('tap');
  });
  function move(step) {
    const list = buttonsOf(topView()); if (!list.length) return;
    const i = list.indexOf(document.activeElement); list[i < 0 ? 0 : (i + step + list.length) % list.length].focus({ preventScroll: false }); play('menuMove');
  }
  function onKey(e) {
    if (done || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.veil')) return;
    if (e.repeat) { if (['Enter', ' '].includes(e.key)) e.preventDefault(); return; } // a held key must not answer the next question
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); return move(step); }
    if (e.key === 'Backspace' && question && !question.answered && !over.firstChild && !busy && run.mode === 'battle') {
      const tag = e.target?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !e.target?.isContentEditable) { e.preventDefault(); return void backToMoves(); }
    }
    if (e.key === 'Escape') {
      e.preventDefault(); play('menuMove');
      if (!over.firstChild) return void openPause();
      if (drawer && drawer !== 'main') { armed = ''; return turnPage('main'); }
      return closeOver();
    }
    if (e.key.toLowerCase() === 'm') { e.preventDefault(); return peekMap(); }
    if (!/^[1-9]$/.test(e.key)) return;
    e.preventDefault(); const target = topView(), n = `[data-n="${e.key}"]:not(:disabled)`;
    // While a question is open 1–3 are its answers, and 4 is still the tonic.
    ((question && !question.answered && target?.querySelector(`.dg-qopts ${n}`)) || [...(target?.querySelectorAll(n) || [])].find(b => b.offsetParent !== null))?.click();
  }
  addEventListener('keydown', onKey); addEventListener('resize', resize);

  // "Quit to Title" and the end of the page of this game. The run is already saved; saving once more costs nothing.
  function close({ toTitle = true } = {}) {
    if (done) return;
    persist(); forget(); cancelAnimationFrame(raf); removeEventListener('keydown', onKey); removeEventListener('resize', resize);
    done = true; try { chamber?.dispose?.(); } catch (e) { console.warn('The chamber did not close cleanly', e); }
    voice.hush?.(); play('boss', false); play('stop');
    root.remove(); stage.hidden = true; document.body.classList.remove('at-sea', 'dungeon-open'); cover();
    if (window.__dungeon === api) delete window.__dungeon;
    if (!toTitle) return;
    if (onQuitToTitle) onQuitToTitle(); else host.closed?.('home', { island: ISLANDS[0], review: false });
  }

  const api = {
    get run() { return run; }, get busy() { return busy; }, get question() { return question?.q || null; }, get flat() { return !!chamber?.flat; },
    enterNode, chooseAction, backToMoves, answerChallenge, openPause, close, pickRelic, useCampfire, buy, openChest, resume: () => closeOver(),
  };
  window.__dungeon = api;
  play('start'); resize(); persist(); render(); raf = requestAnimationFrame(loop);
  if (broken) toast('That save could not be opened, so a new run has started.');
  return api;
}
