// Iconic PlayStation RPG Title Screen & Memory-Card Save Menu for Voyage of Vocabulary.
import { DIFFICULTIES, getDifficulty, readDifficulty, saveDifficulty } from './dungeon-rules.js';
import { SLOT_COUNT, listSlots, hasAnySave, saveToSlot, loadFromSlot, deleteSlot, loadAuto, saveAuto } from './slots.js';
import { openDungeon } from './dungeon.js';
import { DLC_INFO, getDlcSummary } from './dlc.js';
import { ITEMS } from './words.js';
import { isLit } from './rules.js';
import { el, esc, plural, cover, note } from './dom.js';

const FALLBACK_TIERS = [
  {
    id: 'easy',
    name: 'Easy',
    band: 'Band 6.0',
    accent: 'Emerald',
    tone: 'emerald',
    desc: 'Calm seas, generous hull HP and forgiving timers for steady Band 6–7 mastery.',
  },
  {
    id: 'medium',
    name: 'Medium',
    band: 'Band 7.0',
    accent: 'Sky',
    tone: 'sky',
    desc: 'Balanced dungeon expedition across the Sunken Archipelago at classic IELTS pace.',
  },
  {
    id: 'hard',
    name: 'Hard',
    band: 'Band 8.0',
    accent: 'Amber',
    tone: 'amber',
    desc: 'Fierce guardians, tighter windows and sharper distractors for Band 8 readiness.',
  },
  {
    id: 'extreme',
    name: 'Extreme',
    band: 'Band 9.0',
    accent: 'Crimson-Gold',
    tone: 'crimson',
    desc: 'Ruthless Band 9 trials, elite bosses and razor-thin margins for Master Navigators.',
  },
];

const CLASSIC_MODES = [
  { id: 'chart',    name: 'Sea Chart',           sub: 'Eight-island world map & daily reviews' },
  { id: 'cove',     name: 'Island Cove',         sub: 'Lantern Garden, Pier, Workshop & quests' },
  { id: 'shipyard', name: '3D Shipyard & Codex', sub: 'Customise your vessel & drill Band 9 lexis' },
  { id: 'duel',     name: 'IELTS Duel Arena',    sub: '1P AI rivals or 2P split-keyboard battle' },
  { id: 'boss',     name: 'Boss Voyage',         sub: 'Confront the Storm Fog Leviathan at sea' },
  { id: 'gallery',  name: 'Trophy Gallery',      sub: 'Framed nautical paintings & beacons' },
  { id: 'passport', name: 'Passport',            sub: 'Estimated IELTS band & island stamps' },
  { id: 'race',     name: 'Class Race',          sub: 'Whole-class multi-boat projector race' },
];

const AUDIO_TOGGLES = [
  { key: 'music',   label: 'Music',         hint: 'Ambient archipelago & battle score' },
  { key: 'effects', label: 'Sound Effects', hint: 'Menu chimes, combat hits & sea cues' },
  { key: 'voice',   label: 'British Voice', hint: 'Recorded British English pronunciation' },
];

const MENU_ITEMS = [
  { id: 'continue', label: 'Continue' },
  { id: 'new',      label: 'New Game' },
  { id: 'save',     label: 'Save Game' },
  { id: 'load',     label: 'Load Game' },
  { id: 'dlc',      label: 'DLC · Tower of Cohesion', isDlc: true },
  { id: 'settings', label: 'Settings' },
  { id: 'quit',     label: 'Quit' },
];

const CREST_SVG = `<svg class="ps-crest" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
  <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".42"/>
  <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".55"/>
  <path d="M32 6l4.6 19.4L56 32l-19.4 4.6L32 58l-4.6-21.4L8 32l19.4-6.6z" fill="currentColor" opacity=".92"/>
  <path d="M32 14l2.4 13.6L48 32l-13.6 2.4L32 50l-2.4-15.6L16 32l13.6-4.4z" fill="#0b1528"/>
  <circle cx="32" cy="32" r="4.2" fill="currentColor"/>
</svg>`;

const STARS_SVG = `<svg class="ps-stars" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <g fill="#fff4d6">
    <circle cx="94" cy="82" r="1.4" opacity=".72"/><circle cx="186" cy="148" r="1" opacity=".45"/>
    <circle cx="274" cy="64" r="1.6" opacity=".82"/><circle cx="368" cy="126" r="1.1" opacity=".52"/>
    <circle cx="484" cy="58" r="1.5" opacity=".75"/><circle cx="566" cy="112" r="1" opacity=".48"/>
    <circle cx="678" cy="74" r="1.7" opacity=".85"/><circle cx="764" cy="142" r="1.1" opacity=".5"/>
    <circle cx="882" cy="68" r="1.5" opacity=".78"/><circle cx="964" cy="118" r="1.2" opacity=".56"/>
    <circle cx="1076" cy="86" r="1.6" opacity=".82"/><circle cx="1142" cy="154" r="1" opacity=".44"/>
    <circle cx="144" cy="242" r="1.1" opacity=".36"/><circle cx="320" cy="218" r="1.3" opacity=".42"/>
    <circle cx="848" cy="214" r="1.2" opacity=".4"/><circle cx="1032" cy="238" r="1.4" opacity=".46"/>
    <circle cx="612" cy="196" r="1" opacity=".38"/><circle cx="442" cy="184" r="1.2" opacity=".4"/>
  </g>
</svg>`;

function safeCall(fn, ...args) {
  try {
    return typeof fn === 'function' ? fn(...args) : undefined;
  } catch (_) {
    return undefined;
  }
}

function formatBand(raw, fallback) {
  if (raw == null || raw === '') return fallback;
  if (typeof raw === 'number' && Number.isFinite(raw)) return `Band ${raw.toFixed(1)}`;
  const str = String(raw).trim();
  if (/^\d(\.\d)?$/.test(str)) return `Band ${Number(str).toFixed(1)}`;
  return /^band\b/i.test(str) ? str : `Band ${str}`;
}

function normalizeTiers() {
  const sourceList = Array.isArray(DIFFICULTIES) ? DIFFICULTIES : null;
  const sourceMap = (!sourceList && DIFFICULTIES && typeof DIFFICULTIES === 'object') ? DIFFICULTIES : null;

  return FALLBACK_TIERS.map(base => {
    const fromSource = sourceList
      ? sourceList.find(d => d && (d.id === base.id || d.key === base.id))
      : sourceMap?.[base.id];
    const fromGetter = safeCall(getDifficulty, base.id);
    const merged = { ...base, ...(fromSource || {}), ...(fromGetter && typeof fromGetter === 'object' ? fromGetter : {}) };
    const hp = merged.playerHp ?? merged.startHp ?? merged.maxHp ?? merged.hp ?? null;
    const timer = merged.turnTime ?? merged.timeLimit ?? merged.timerSec ?? merged.timer ?? null;
    const gold = merged.startGold ?? merged.gold ?? null;
    return {
      ...merged,
      id: base.id,
      name: merged.label || merged.name || base.name,
      band: formatBand(merged.band ?? merged.bandTarget ?? merged.ieltsBand, base.band),
      accent: merged.accentLabel || base.accent,
      tone: base.tone,
      desc: merged.desc || merged.description || merged.summary || merged.subtitle || base.desc,
      hp,
      timer,
      gold,
    };
  });
}

function normalizeDiffId(raw) {
  const id = typeof raw === 'string' ? raw.toLowerCase() : (raw && typeof raw === 'object' ? String(raw.id || '').toLowerCase() : '');
  return FALLBACK_TIERS.some(t => t.id === id) ? id : 'medium';
}

function isEmptySlot(entry) {
  if (!entry || typeof entry !== 'object') return true;
  if (entry.empty === true || entry.occupied === false) return true;
  if ('data' in entry && entry.data == null && !entry.run && !entry.savedAt && !entry.difficulty) return true;
  if ('run' in entry && entry.run == null && !entry.savedAt && !entry.checkpointOnly && !entry.difficulty) return true;
  return false;
}

function countRelics(raw) {
  if (Array.isArray(raw)) return raw.length;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return 0;
}

function parseSlotEntry(entry, index) {
  if (isEmptySlot(entry)) {
    return { slotIndex: index, occupied: false, raw: null };
  }
  const summary = (entry.summary && typeof entry.summary === 'object')
    ? entry.summary
    : (entry.meta && typeof entry.meta === 'object' ? entry.meta : entry);
  const run = (entry.run && typeof entry.run === 'object')
    ? entry.run
    : (entry.savedRun && typeof entry.savedRun === 'object')
      ? entry.savedRun
      : (entry.data && typeof entry.data === 'object')
        ? (entry.data.run && typeof entry.data.run === 'object' ? entry.data.run : entry.data)
        : entry;
  const player = (run && typeof run.player === 'object') ? run.player : null;
  const diffId = normalizeDiffId(summary.difficulty ?? run?.difficulty ?? entry.difficulty);
  const act = Number(summary.act ?? run?.act ?? entry.act ?? 1) || 1;
  const floor = Number(summary.floor ?? run?.floor ?? entry.floor ?? 1) || 1;
  const hpRaw = summary.hp ?? run?.hp ?? player?.hp ?? entry.hp;
  const maxHpRaw = summary.maxHp ?? run?.maxHp ?? player?.maxHp ?? entry.maxHp;
  const goldRaw = summary.gold ?? run?.gold ?? player?.gold ?? entry.gold;
  // 29.12.2026 — slots.js keeps the number as relicsCount; the relics themselves are inside runState.
  const relics = countRelics(entry.relicsCount ?? entry.relics ?? summary.relics ?? run?.relics ?? player?.relics);
  const savedAt = entry.savedAt ?? entry.updatedAt ?? entry.timestamp ?? entry.time ?? summary.savedAt ?? run?.savedAt ?? null;
  const checkpointOnly = Boolean(entry.checkpointOnly || summary.checkpointOnly || run?.checkpointOnly);
  return {
    slotIndex: index,
    occupied: true,
    raw: entry,
    difficulty: diffId,
    act,
    floor,
    hp: hpRaw != null ? Number(hpRaw) : null,
    maxHp: maxHpRaw != null ? Number(maxHpRaw) : null,
    gold: goldRaw != null ? Number(goldRaw) : null,
    relics,
    savedAt,
    checkpointOnly,
  };
}

function extractRunPayload(raw, fallbackDiff = 'medium') {
  if (!raw || typeof raw !== 'object' || isEmptySlot(raw)) return null;
  const inner = (raw.run && typeof raw.run === 'object')
    ? raw.run
    : (raw.savedRun && typeof raw.savedRun === 'object')
      ? raw.savedRun
      : (raw.data && typeof raw.data === 'object')
        ? (raw.data.run && typeof raw.data.run === 'object' ? raw.data.run : raw.data)
        : raw;
  const difficulty = normalizeDiffId(inner.difficulty ?? raw.difficulty ?? raw.summary?.difficulty ?? fallbackDiff);
  const checkpointOnly = Boolean(raw.checkpointOnly || inner.checkpointOnly);
  return {
    difficulty,
    savedRun: checkpointOnly ? null : inner,
    checkpointOnly,
  };
}

function unwrapForSave(raw) {
  if (!raw || typeof raw !== 'object' || isEmptySlot(raw)) return null;
  if (raw.run && typeof raw.run === 'object' && !('floor' in raw) && !('hp' in raw) && !('map' in raw)) {
    return raw.run;
  }
  return raw;
}

function formatTimestamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function createPsMenu(host) {
  const existing = document.getElementById('ps-menu');
  if (existing) {
    existing._psCleanup?.();
    existing.remove();
  }

  const slotCount = Math.max(1, Number(SLOT_COUNT) || 3);
  const tiers = normalizeTiers();
  const tierById = id => tiers.find(t => t.id === normalizeDiffId(id)) || tiers[1];

  const root = el(`<div id="ps-menu" class="ps-menu" role="region" aria-label="Voyage of Vocabulary Title Screen" hidden>
    <div class="ps-bg" aria-hidden="true">
      <img class="ps-bg-img" src="art/reunion-beacon.jpg" alt="" decoding="async">
      <div class="ps-bg-vignette"></div>
      ${STARS_SVG}
    </div>
    <div class="ps-shell">
      <header class="ps-brand">
        ${CREST_SVG}
        <h1 class="ps-title">Voyage of Vocabulary</h1>
        <p class="ps-subtitle">IELTS Dungeon Roguelike · Sunken Archipelago</p>
        <div class="ps-brand-meta">
          <span class="ps-diff-badge" data-diff-badge data-tier="medium">Medium</span>
        </div>
      </header>
      <nav class="ps-list" role="menu" aria-label="Main Menu">
        ${MENU_ITEMS.map((item, idx) => `<button type="button" class="ps-item${item.isDlc ? ' is-dlc' : ''}" role="menuitem" data-action="${item.id}" data-index="${idx}">
          <span class="ps-cursor" aria-hidden="true">▸</span>
          <span class="ps-item-label">${item.label}</span>
          ${item.id === 'continue' ? '<small class="ps-item-hint" data-continue-hint></small>' : ''}
          ${item.id === 'dlc' ? '<span class="ps-dlc-right"><span class="ps-dlc-badge">EXPANSION</span><small class="ps-item-meta" data-dlc-meta></small></span>' : ''}
        </button>`).join('')}
      </nav>
      <p class="ps-hint" aria-hidden="true">↑↓ Navigate · Enter Select · Esc Back</p>
    </div>
    <section class="ps-subpanel" hidden role="dialog" aria-modal="true" aria-label="Menu overlay"></section>
  </div>`);

  const stage = document.getElementById('stage');
  if (stage && stage.parentNode) stage.parentNode.insertBefore(root, stage);
  else document.body.append(root);

  const items = [...root.querySelectorAll('.ps-list > .ps-item')];
  const continueBtn = items[0];
  const continueHint = root.querySelector('[data-continue-hint]');
  const dlcMeta = root.querySelector('[data-dlc-meta]');
  const diffBadge = root.querySelector('[data-diff-badge]');
  const subpanel = root.querySelector('.ps-subpanel');

  let visible = false;
  let activeSub = null;
  let focusedIndex = 1;
  let hadSave = false;
  let pendingDeleteSlot = null;
  let saveFeedback = null; // { text, warn } under the heading of Save Game
  let restSaved = true;    // what the farewell screen may promise

  const playMove = () => {
    const s = host?.sound;
    if (!s) return;
    if (typeof s.menuMove === 'function') s.menuMove();
    else if (typeof s.tap === 'function') s.tap();
  };

  const playSelect = () => {
    const s = host?.sound;
    if (!s) return;
    if (typeof s.menuSelect === 'function') s.menuSelect();
    else if (typeof s.coin === 'function') s.coin(2);
    else if (typeof s.tap === 'function') s.tap();
  };

  const currentDiffId = () => normalizeDiffId(safeCall(readDifficulty));

  function readSlots() {
    const rawList = safeCall(listSlots);
    const out = [];
    for (let i = 0; i < slotCount; i++) {
      const entry = Array.isArray(rawList) ? rawList[i] : null;
      out.push(parseSlotEntry(entry, i));
    }
    return out;
  }

  function readAutoEntry() {
    const auto = safeCall(loadAuto);
    if (!auto || typeof auto !== 'object' || isEmptySlot(auto)) return null;
    return parseSlotEntry(auto, -1);
  }

  function findContinueTarget() {
    const diffFallback = currentDiffId();
    const autoRaw = safeCall(loadAuto);
    if (autoRaw && typeof autoRaw === 'object' && !isEmptySlot(autoRaw)) {
      const parsed = parseSlotEntry(autoRaw, -1);
      const payload = extractRunPayload(autoRaw, diffFallback);
      if (payload) {
        const tier = tierById(payload.difficulty);
        const hint = parsed.checkpointOnly
          ? `${tier.name} · Harbour Checkpoint`
          : `${tier.name} · Act ${parsed.act} · Floor ${parsed.floor}`;
        return { source: 'auto', slotIndex: null, hint, ...payload };
      }
    }
    const occupied = readSlots()
      .filter(s => s.occupied)
      .sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0) || a.slotIndex - b.slotIndex);
    if (occupied.length) {
      const latest = occupied[0];
      const loaded = safeCall(loadFromSlot, latest.slotIndex) || latest.raw;
      const payload = extractRunPayload(loaded, latest.difficulty || diffFallback);
      if (payload) {
        const tier = tierById(payload.difficulty);
        const hint = latest.checkpointOnly
          ? `Slot ${latest.slotIndex + 1} · ${tier.name} · Checkpoint`
          : `Slot ${latest.slotIndex + 1} · ${tier.name} · Act ${latest.act} · Floor ${latest.floor}`;
        return { source: 'slot', slotIndex: latest.slotIndex, hint, ...payload };
      }
    }
    return null;
  }

  function buildCheckpointSnapshot() {
    const diffId = currentDiffId();
    const tier = tierById(diffId);
    const lit = host?.save ? ITEMS.filter(i => isLit(host.save, i.id)).length : 0;
    const hp = Number(tier.hp) || 80;
    return {
      difficulty: diffId,
      act: 1,
      floor: 1,
      hp,
      maxHp: hp,
      gold: Number(tier.gold) || 0,
      relics: [],
      lanterns: lit,
      voyages: Number(host?.save?.voyages) || 0,
      checkpointOnly: true,
      savedAt: Date.now(),
    };
  }

  function quickSaveProgress() {
    restSaved = host?.keep?.() !== false;
    const auto = safeCall(loadAuto);
    if (auto && typeof auto === 'object' && !isEmptySlot(auto)) {
      const payload = unwrapForSave(auto);
      if (payload && safeCall(saveAuto, payload) === false) restSaved = false;
    }
  }

  function applyFocus(index, { focusEl = false } = {}) {
    const len = items.length;
    const next = ((index % len) + len) % len;
    focusedIndex = next;
    items.forEach((btn, idx) => {
      const active = idx === focusedIndex;
      btn.classList.toggle('is-focused', active);
      btn.setAttribute('aria-current', active ? 'true' : 'false');
    });
    if (focusEl && visible && !activeSub) {
      const target = items[focusedIndex];
      if (target && !target.disabled) target.focus({ preventScroll: true });
    }
  }

  function selectIndex(index) {
    const clamped = Math.max(0, Math.min(items.length - 1, Number(index) || 0));
    applyFocus(clamped, { focusEl: true });
    return focusedIndex;
  }

  function moveFocus(delta) {
    const len = items.length;
    let next = focusedIndex;
    for (let step = 0; step < len; step++) {
      next = (next + delta + len) % len;
      if (!items[next].disabled) break;
    }
    if (next !== focusedIndex) {
      applyFocus(next, { focusEl: true });
      playMove();
    }
  }

  function launchDungeon({ difficulty, savedRun = null, slotIndex = null } = {}) {
    const chosen = normalizeDiffId(difficulty || currentDiffId());
    safeCall(saveDifficulty, chosen);
    host?.closeSheets?.();
    hide();
    openDungeon(host, {
      difficulty: chosen,
      savedRun,
      slotIndex,
      onQuitToTitle: () => {
        host?.onReturnToTitle?.();
        show();
      },
    });
  }

  function refresh({ skipSub = false } = {}) {
    const diffId = currentDiffId();
    const tier = tierById(diffId);
    if (diffBadge) {
      diffBadge.textContent = tier.name;
      diffBadge.dataset.tier = tier.id;
      diffBadge.setAttribute('aria-label', `Current difficulty: ${tier.name} (${tier.band})`);
    }

    const target = findContinueTarget();
    const canContinue = Boolean(target || safeCall(hasAnySave));
    if (continueBtn) {
      continueBtn.disabled = !canContinue;
      continueBtn.classList.toggle('is-disabled', !canContinue);
      continueBtn.setAttribute('aria-disabled', String(!canContinue));
    }
    if (continueHint) {
      continueHint.textContent = canContinue
        ? (target?.hint || `${tier.name} · Resume voyage`)
        : 'No active voyage yet';
    }
    if (dlcMeta) {
      const dlcSummary = safeCall(getDlcSummary);
      dlcMeta.textContent = dlcSummary?.statusLabel || 'Included · Ready to Play';
    }

    if (!hadSave && canContinue) {
      focusedIndex = 0;
    } else if (!canContinue && focusedIndex === 0) {
      focusedIndex = 1;
    }
    hadSave = canContinue;
    applyFocus(focusedIndex, { focusEl: false });

    if (!skipSub && activeSub && visible) renderSub(activeSub, { preserveFocus: true });
  }

  function slotMetaHtml(slot) {
    if (!slot.occupied) {
      return `<div class="ps-slot-empty">Empty Slot</div>`;
    }
    const tier = tierById(slot.difficulty);
    const loc = slot.checkpointOnly ? 'Harbour Checkpoint' : `Act ${slot.act} · Floor ${slot.floor}`;
    const stats = [];
    if (slot.hp != null) stats.push(`HP ${slot.hp}${slot.maxHp != null ? `/${slot.maxHp}` : ''}`);
    if (slot.gold != null) stats.push(`${slot.gold} Gold`);
    stats.push(plural(slot.relics, 'Relic'));
    const when = formatTimestamp(slot.savedAt);
    return `
      <div class="ps-slot-meta">
        <span class="ps-slot-tier is-${esc(tier.tone)}">${esc(tier.name)} · ${esc(tier.band)}</span>
        <span class="ps-slot-loc">${esc(loc)}</span>
      </div>
      <div class="ps-slot-stats">${esc(stats.join(' · '))}</div>
      ${when ? `<div class="ps-slot-time">Saved ${esc(when)}</div>` : ''}
    `;
  }

  function renderNewGameSub() {
    const activeDiff = currentDiffId();
    const body = el(`<div class="ps-subpanel-inner">
      <header class="ps-sub-head">
        <div>
          <h2 class="ps-sub-title">Select Difficulty</h2>
          <p class="ps-sub-lede">Choose your IELTS tier to launch a new dungeon expedition.</p>
        </div>
        <button type="button" class="ps-sub-close" data-sub-close aria-label="Back to Title Menu">Back</button>
      </header>
      <div class="ps-diff-grid" role="list">
        ${tiers.map(t => {
          const isCurrent = t.id === activeDiff;
          const chips = [t.band, t.accent];
          if (t.hp != null) chips.push(`${t.hp} HP`);
          if (t.timer != null) chips.push(`${t.timer}s`);
          return `<button type="button" class="ps-diff-card is-${esc(t.tone)}${isCurrent ? ' is-selected' : ''}" data-difficulty="${esc(t.id)}"${isCurrent ? ' data-sub-first' : ''}>
            <span class="ps-diff-top">
              <strong class="ps-diff-name">${esc(t.name)}</strong>
              <span class="ps-diff-band">${esc(t.band)}</span>
            </span>
            <span class="ps-diff-accent">${esc(t.accent)}${isCurrent ? ' · Current' : ''}</span>
            <span class="ps-diff-desc">${esc(t.desc)}</span>
            ${chips.length > 2 ? `<span class="ps-diff-stats">${esc(chips.slice(2).join(' · '))}</span>` : ''}
          </button>`;
        }).join('')}
      </div>
    </div>`);

    body.querySelectorAll('[data-difficulty]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.difficulty;
        playSelect();
        safeCall(saveDifficulty, id);
        refresh({ skipSub: true });
        launchDungeon({ difficulty: id, savedRun: null, slotIndex: null });
      });
    });
    return body;
  }

  function renderSaveSub() {
    const slots = readSlots();
    const auto = readAutoEntry();
    const tier = tierById(auto?.difficulty || currentDiffId());
    const activeSummary = auto
      ? `Active voyage: ${tier.name} · Act ${auto.act} · Floor ${auto.floor}${auto.hp != null ? ` · HP ${auto.hp}${auto.maxHp != null ? `/${auto.maxHp}` : ''}` : ''}. Select a Memory Card slot to save.`
      : `No active dungeon floor yet — saving stores a ${tier.name} Harbour Checkpoint alongside your lantern progress.`;

    const body = el(`<div class="ps-subpanel-inner">
      <header class="ps-sub-head">
        <div>
          <h2 class="ps-sub-title">Save Game</h2>
          <p class="ps-sub-lede">${esc(activeSummary)}</p>
        </div>
        <button type="button" class="ps-sub-close" data-sub-close aria-label="Back to Title Menu">Back</button>
      </header>
      ${saveFeedback ? `<p class="ps-status${saveFeedback.warn ? ' is-warn' : ''}" role="status">${esc(saveFeedback.text)}</p>` : ''}
      <div class="ps-slots">
        ${slots.map((slot, idx) => `<button type="button" class="ps-slot${slot.occupied ? ' is-filled' : ' is-empty'}" data-save-slot="${idx}"${idx === 0 ? ' data-sub-first' : ''}>
          <div class="ps-slot-head">
            <strong class="ps-slot-title">Slot ${idx + 1}</strong>
            <span class="ps-slot-action">${slot.occupied ? 'Overwrite' : 'Save Here'}</span>
          </div>
          ${slotMetaHtml(slot)}
        </button>`).join('')}
      </div>
    </div>`);

    body.querySelectorAll('[data-save-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.saveSlot);
        const autoRaw = safeCall(loadAuto);
        const snapshot = unwrapForSave(autoRaw) || buildCheckpointSnapshot();
        host?.keep?.();
        // 29.12.2026 — saveToSlot gives back the stored card; false (refused), null and an error all mean nothing was written.
        if (!safeCall(saveToSlot, idx, snapshot)) {
          playMove();
          saveFeedback = { text: `Could not save to Slot ${idx + 1}: this device refused to store it.${slots[idx].occupied ? ' The older save is still there.' : ''}`, warn: true };
        } else {
          playSelect();
          saveFeedback = host?.stored === false
            ? { text: `Saved to Slot ${idx + 1}, but this browser forgets it when the page closes.`, warn: true }
            : { text: `Saved voyage snapshot to Memory Card Slot ${idx + 1}.`, warn: false };
        }
        refresh({ skipSub: true });
        renderSub('save');
      });
    });
    return body;
  }

  function renderLoadSub() {
    const slots = readSlots();
    const firstOccupied = slots.findIndex(s => s.occupied);

    const body = el(`<div class="ps-subpanel-inner">
      <header class="ps-sub-head">
        <div>
          <h2 class="ps-sub-title">Load Game</h2>
          <p class="ps-sub-lede">Choose a Memory Card slot to resume your expedition.</p>
        </div>
        <button type="button" class="ps-sub-close" data-sub-close aria-label="Back to Title Menu">Back</button>
      </header>
      <div class="ps-slots">
        ${slots.map((slot, idx) => {
          const confirming = pendingDeleteSlot === idx;
          return `<div class="ps-slot${slot.occupied ? ' is-filled' : ' is-empty'}">
            <button type="button" class="ps-slot-main" data-load-slot="${idx}" ${slot.occupied ? '' : 'disabled'}${pendingDeleteSlot === null && idx === firstOccupied ? ' data-sub-first' : ''}>
              <div class="ps-slot-head">
                <strong class="ps-slot-title">Slot ${idx + 1}</strong>
                <span class="ps-slot-action">${slot.occupied ? 'Load' : 'Empty'}</span>
              </div>
              ${slotMetaHtml(slot)}
            </button>
            ${slot.occupied ? (confirming
              ? `<div class="ps-slot-confirm">
                  <span>Erase Slot ${idx + 1}?</span>
                  <button type="button" class="ps-slot-del is-confirm" data-confirm-del="${idx}">Confirm Delete</button>
                  <button type="button" class="ps-slot-cancel" data-cancel-del data-sub-first>Cancel</button>
                </div>`
              : `<button type="button" class="ps-slot-del" data-ask-del="${idx}" aria-label="Delete Slot ${idx + 1}">Delete</button>`)
              : ''}
          </div>`;
        }).join('')}
      </div>
    </div>`);

    body.querySelectorAll('[data-load-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.loadSlot);
        const slot = slots[idx];
        if (!slot || !slot.occupied) return;
        playSelect();
        const loaded = safeCall(loadFromSlot, idx) || slot.raw;
        const payload = extractRunPayload(loaded, slot.difficulty || currentDiffId());
        if (!payload) {
          note(`Slot ${idx + 1} is empty.`, { time: 2500 });
          refresh();
          return;
        }
        launchDungeon({
          difficulty: payload.difficulty,
          savedRun: payload.savedRun,
          slotIndex: idx,
        });
      });
    });

    body.querySelectorAll('[data-ask-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        playMove();
        pendingDeleteSlot = Number(btn.dataset.askDel);
        renderSub('load');
      });
    });

    body.querySelectorAll('[data-cancel-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        playMove();
        pendingDeleteSlot = null;
        renderSub('load');
      });
    });

    body.querySelectorAll('[data-confirm-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.confirmDel);
        safeCall(deleteSlot, idx);
        pendingDeleteSlot = null;
        playMove();
        note(`Cleared Memory Card Slot ${idx + 1}.`, { time: 2600 });
        refresh({ skipSub: true });
        renderSub('load');
      });
    });

    return body;
  }

  function renderDlcSub() {
    const summary = safeCall(getDlcSummary) || {
      hasSave: false,
      activeRun: false,
      slotCount: 0,
      difficulty: currentDiffId(),
      act: null,
      floor: null,
      hp: null,
      maxHp: null,
      score: 0,
      relicsCount: 0,
      stars: 0,
      ascent: 0,
      summited: false,
      duelWins: 0,
      statusLabel: 'Included · Ready to Play',
    };
    const tier = tierById(summary.hasSave ? summary.difficulty : currentDiffId());
    const saveState = summary.hasSave && summary.act != null && summary.floor != null
      ? `Act ${summary.act} · Floor ${summary.floor}${summary.hp != null ? ` · HP ${summary.hp}${summary.maxHp != null ? `/${summary.maxHp}` : ''}` : ''}`
      : summary.summited
        ? 'Citadel Summited'
        : 'Fresh Campaign';

    const progressParts = [];
    if (summary.summited) progressParts.push('Summited');
    else if (summary.ascent > 0) progressParts.push(`${summary.ascent}% Ascent`);
    if (summary.stars > 0) progressParts.push(`★ ${summary.stars}`);
    if (summary.duelWins > 0) progressParts.push(plural(summary.duelWins, 'Duel'));

    const body = el(`<div class="ps-subpanel-inner ps-dlc-panel">
      <header class="ps-dlc-hero">
        <img src="${esc(DLC_INFO.cover)}" alt="" decoding="async">
        <div class="ps-dlc-hero-copy">
          <span class="ps-dlc-pill">${esc(DLC_INFO.badge)}</span>
          <h2 class="ps-sub-title">${esc(DLC_INFO.title)}</h2>
          <p class="ps-dlc-subtitle">${esc(DLC_INFO.subtitle)}</p>
        </div>
      </header>
      <div class="ps-dlc-body">
        <p class="ps-dlc-desc">${esc(DLC_INFO.desc)}</p>
        <div class="ps-dlc-stats" role="list" aria-label="Expansion status">
          <div class="ps-dlc-stat" role="listitem">
            <small>Campaign State</small>
            <strong>${esc(saveState)}</strong>
          </div>
          ${progressParts.length ? `<div class="ps-dlc-stat" role="listitem">
            <small>Citadel Ascent</small>
            <strong>${esc(progressParts.join(' · '))}</strong>
          </div>` : ''}
          <div class="ps-dlc-stat" role="listitem">
            <small>Synced Difficulty</small>
            <strong class="is-${esc(tier.tone)}">${esc(tier.name)} · ${esc(tier.band)}</strong>
          </div>
        </div>
        <div class="ps-dlc-tags" aria-label="Expansion features">
          ${DLC_INFO.features.map(f => `<span>${esc(f)}</span>`).join('')}
        </div>
        <div class="ps-dlc-actions">
          ${summary.hasSave
            ? `<button type="button" class="ps-btn is-primary" data-dlc-launch="continue" data-sub-first>Continue Expansion</button>
               <button type="button" class="ps-btn" data-dlc-launch="new">New Expansion Run</button>`
            : `<button type="button" class="ps-btn is-primary" data-dlc-launch="title" data-sub-first>Play Expansion</button>
               <button type="button" class="ps-btn" data-dlc-launch="new">New Expansion Run</button>`}
          <button type="button" class="ps-sub-close" data-sub-close aria-label="Back to Title Menu">Back</button>
        </div>
      </div>
    </div>`);

    const heroImg = body.querySelector('.ps-dlc-hero img');
    if (heroImg) {
      heroImg.addEventListener('error', () => { heroImg.hidden = true; }, { once: true });
    }

    body.querySelectorAll('[data-dlc-launch]').forEach(btn => {
      btn.addEventListener('click', () => {
        const launch = btn.dataset.dlcLaunch || 'title';
        playSelect();
        if (typeof host?.openDlc === 'function') {
          host.openDlc({ launch, onClose: () => show() });
        }
      });
    });

    return body;
  }

  function renderSettingsSub() {
    const activeDiff = currentDiffId();
    const s = host?.settings || { music: true, effects: true, voice: true };

    const body = el(`<div class="ps-subpanel-inner">
      <header class="ps-sub-head">
        <div>
          <h2 class="ps-sub-title">Settings</h2>
          <p class="ps-sub-lede">Audio controls, default dungeon tier and Classic Modes.</p>
        </div>
        <button type="button" class="ps-sub-close" data-sub-close aria-label="Back to Title Menu">Back</button>
      </header>
      <div class="ps-settings">
        <section class="ps-settings-group" aria-label="Audio settings">
          <h3 class="ps-settings-heading">Audio</h3>
          <div class="ps-toggles">
            ${AUDIO_TOGGLES.map((t, idx) => `<label class="ps-toggle">
              <span class="ps-toggle-copy">
                <strong>${esc(t.label)}</strong>
                <small>${esc(t.hint)}</small>
              </span>
              <input type="checkbox" data-audio="${esc(t.key)}" ${s[t.key] !== false ? 'checked' : ''}${idx === 0 ? ' data-sub-first' : ''}>
            </label>`).join('')}
          </div>
        </section>

        <section class="ps-settings-group" aria-label="Default Difficulty">
          <h3 class="ps-settings-heading">Default Difficulty</h3>
          <div class="ps-diff-pills" role="radiogroup" aria-label="Default difficulty">
            ${tiers.map(t => `<button type="button" class="ps-diff-pill is-${esc(t.tone)}${t.id === activeDiff ? ' is-selected' : ''}" role="radio" aria-checked="${t.id === activeDiff ? 'true' : 'false'}" data-set-diff="${esc(t.id)}">
              <strong>${esc(t.name)}</strong>
              <small>${esc(t.band)}</small>
            </button>`).join('')}
          </div>
        </section>

        <section class="ps-settings-group" aria-label="Classic Modes and World Map">
          <h3 class="ps-settings-heading">Classic Modes &amp; World Map</h3>
          <div class="ps-classic-grid">
            ${CLASSIC_MODES.map(m => `<button type="button" class="ps-classic-btn" data-classic="${esc(m.id)}">
              <strong>${esc(m.name)}</strong>
              <small>${esc(m.sub)}</small>
            </button>`).join('')}
          </div>
        </section>
      </div>
    </div>`);

    body.querySelectorAll('[data-audio]').forEach(input => {
      input.addEventListener('change', () => {
        const key = input.dataset.audio;
        host?.setSound?.(key, input.checked);
        playMove();
      });
    });

    body.querySelectorAll('[data-set-diff]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.setDiff;
        safeCall(saveDifficulty, id);
        playMove();
        body.querySelectorAll('[data-set-diff]').forEach(other => {
          const on = other.dataset.setDiff === id;
          other.classList.toggle('is-selected', on);
          other.setAttribute('aria-checked', String(on));
        });
        refresh({ skipSub: true });
      });
    });

    body.querySelectorAll('[data-classic]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.classic;
        playSelect();
        hide();
        host?.openClassic?.(mode);
      });
    });

    return body;
  }

  function renderQuitSub() {
    const card = el(`<div class="ps-quit-card">
      ${CREST_SVG}
      <h2 class="ps-sub-title">Leave the Archipelago?</h2>
      <p class="ps-sub-lede">Save your progress before leaving the archipelago?</p>
      <div class="ps-quit-actions">
        <button type="button" class="ps-quit-primary" data-quit-rest data-sub-first>Quick Save &amp; Rest</button>
        <a class="ps-quit-portal" href="//burckandereli.com/" rel="noopener" data-quit-portal>Quick Save &amp; Return to burckandereli.com</a>
        <button type="button" class="ps-quit-cancel" data-sub-close>Stay on Title Screen</button>
      </div>
    </div>`);

    card.querySelector('[data-quit-rest]')?.addEventListener('click', () => {
      quickSaveProgress();
      playSelect();
      host?.sound?.stop?.();
      openSub('farewell');
    });

    card.querySelector('[data-quit-portal]')?.addEventListener('click', () => {
      quickSaveProgress();
      playSelect();
      host?.sound?.stop?.();
    });

    return card;
  }

  function renderFarewellSub() {
    const card = el(`<div class="ps-quit-card is-farewell" data-wake-surface>
      ${CREST_SVG}
      <h2 class="ps-sub-title">Thank you for playing</h2>
      <p class="ps-sub-lede">${restSaved ? 'Progress saved.' : 'This device refused to store your progress.'} Press any key to wake Title Screen.</p>
      <div class="ps-quit-actions">
        <button type="button" class="ps-quit-primary" data-wake-btn data-sub-first>Wake Title Screen</button>
        <a class="ps-quit-portal" href="//burckandereli.com/" rel="noopener" data-farewell-portal>Return to burckandereli.com</a>
      </div>
    </div>`);

    card.querySelector('[data-wake-btn]')?.addEventListener('click', e => {
      e.stopPropagation();
      playSelect();
      closeSub(false);
    });
    card.querySelector('[data-farewell-portal]')?.addEventListener('click', e => {
      e.stopPropagation();
    });
    card.addEventListener('click', () => {
      playSelect();
      closeSub(false);
    });

    return card;
  }

  function renderSub(name, { preserveFocus = false } = {}) {
    let content = null;
    if (name === 'new') content = renderNewGameSub();
    else if (name === 'save') content = renderSaveSub();
    else if (name === 'load') content = renderLoadSub();
    else if (name === 'dlc') content = renderDlcSub();
    else if (name === 'settings') content = renderSettingsSub();
    else if (name === 'quit') content = renderQuitSub();
    else if (name === 'farewell') content = renderFarewellSub();
    else return;

    content.querySelectorAll('[data-sub-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        playMove();
        closeSub(false);
      });
    });

    subpanel.replaceChildren(content);
    subpanel.dataset.panel = name;
    subpanel.hidden = false;
    root.classList.add('has-sub');

    if (!preserveFocus) {
      const first = subpanel.querySelector('[data-sub-first]:not([disabled]), button:not([disabled]), input:not([disabled]), a[href]');
      first?.focus({ preventScroll: true });
    }
  }

  function openSub(name) {
    const valid = ['new', 'save', 'load', 'dlc', 'settings', 'quit', 'farewell'];
    if (!valid.includes(name)) return;
    if (!visible) show();
    pendingDeleteSlot = null;
    if (name !== 'save') saveFeedback = null;
    activeSub = name;
    renderSub(name);
  }

  function closeSub(withSound = false) {
    if (!activeSub && subpanel.hidden) return;
    activeSub = null;
    pendingDeleteSlot = null;
    saveFeedback = null;
    subpanel.hidden = true;
    delete subpanel.dataset.panel;
    subpanel.replaceChildren();
    root.classList.remove('has-sub');
    if (withSound) playMove();
    if (visible) applyFocus(focusedIndex, { focusEl: true });
  }

  function activateAction(action) {
    if (action === 'continue') {
      if (continueBtn?.disabled) return;
      const target = findContinueTarget();
      if (!target) {
        refresh();
        note('No active voyage to continue yet.', { time: 2600 });
        return;
      }
      playSelect();
      launchDungeon({
        difficulty: target.difficulty,
        savedRun: target.savedRun,
        slotIndex: target.slotIndex,
      });
      return;
    }
    playSelect();
    openSub(action);
  }

  function show() {
    host?.closeSheets?.();
    visible = true;
    root.hidden = false;
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('ps-menu-open');
    const home = document.getElementById('home');
    if (home) home.inert = true;
    closeSub(false);
    refresh();
    applyFocus(focusedIndex, { focusEl: true });
  }

  function hide() {
    if (!visible && root.hidden) return;
    closeSub(false);
    visible = false;
    root.hidden = true;
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('ps-menu-open');
    cover();
  }

  function isVisible() {
    return visible && !root.hidden;
  }

  items.forEach((btn, idx) => {
    btn.addEventListener('pointerenter', () => {
      if (btn.disabled || activeSub) return;
      if (focusedIndex !== idx) {
        applyFocus(idx, { focusEl: false });
        playMove();
      }
    });
    btn.addEventListener('focus', () => {
      if (btn.disabled || activeSub) return;
      if (focusedIndex !== idx) applyFocus(idx, { focusEl: false });
    });
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      applyFocus(idx, { focusEl: false });
      activateAction(btn.dataset.action);
    });
  });

  subpanel.addEventListener('click', e => {
    if (e.target !== subpanel) return;
    if (activeSub === 'farewell') {
      playSelect();
      closeSub(false);
    } else {
      playMove();
      closeSub(false);
    }
  });

  const onKeyDown = e => {
    if (!isVisible()) return;
    if (document.querySelector('.veil')) return;

    if (activeSub === 'farewell') {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      playSelect();
      closeSub(false);
      return;
    }

    if (activeSub) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (activeSub === 'load' && pendingDeleteSlot !== null) {
          pendingDeleteSlot = null;
          playMove();
          renderSub('load');
          return;
        }
        playMove();
        closeSub(false);
      }
      return;
    }

    const key = e.key;
    if (key === 'ArrowDown' || key === 's' || key === 'S') {
      e.preventDefault();
      moveFocus(1);
    } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
      e.preventDefault();
      moveFocus(-1);
    } else if (key === 'Home') {
      e.preventDefault();
      const first = items.findIndex(b => !b.disabled);
      if (first >= 0 && first !== focusedIndex) {
        applyFocus(first, { focusEl: true });
        playMove();
      }
    } else if (key === 'End') {
      e.preventDefault();
      const last = items.length - 1;
      if (last !== focusedIndex) {
        applyFocus(last, { focusEl: true });
        playMove();
      }
    } else if (key === 'Enter' || key === ' ') {
      const btn = items[focusedIndex];
      if (!btn || btn.disabled) return;
      e.preventDefault();
      activateAction(btn.dataset.action);
    }
  };
  window.addEventListener('keydown', onKeyDown);
  root._psCleanup = () => window.removeEventListener('keydown', onKeyDown);

  const api = { show, hide, openSub, closeSub, isVisible, refresh };
  window.__psMenu = { show, hide, openSub, closeSub, selectIndex, refresh, isVisible };
  return api;
}
