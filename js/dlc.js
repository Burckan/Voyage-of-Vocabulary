// Built-in seamless Story Expansion DLC stage & live save summary for Tower of Cohesion.
import { readDifficulty } from './dungeon-rules.js';
import { el, esc, cover } from './dom.js';

export const DLC_INFO = {
  id: 'tower-of-cohesion',
  title: 'Tower of Cohesion',
  badge: 'Story Expansion DLC',
  subtitle: 'IELTS Writing & Cohesion Labyrinth',
  desc: 'Ascend the Gothic Citadel through a 12-floor 3D Cohesion Labyrinth, battle three multi-phase Examiner bosses, sprint Tower Run 3D, and drill 40 Band 9 academic upgrades with 1,204 recorded British audio lines.',
  cover: 'dlc/tower/art/reunion-citadel.jpg',
  entry: 'dlc/tower/index.html',
  features: [
    '3D Gothic Dungeon',
    '3 Multi-Phase Bosses',
    'Tower Run 3D',
    '3D Citadel Observatory',
    '1,204 British Audio Lines',
  ],
};

const AUTO_KEY = 'ielts_tower_auto_v1';
const SLOT_KEYS = [
  'ielts_tower_slot_v1_0', 'ielts_tower_slot_v1_1', 'ielts_tower_slot_v1_2',
  'ielts_tower_slot_0', 'ielts_tower_slot_1', 'ielts_tower_slot_2',
];
const DIFF_KEY = 'ielts_tower_difficulty_v1';
const CAMP_KEY = 'ielts_tower_camp_v1';
const VALID_DIFFS = ['easy', 'medium', 'hard', 'extreme'];
const DIFF_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard', extreme: 'Extreme' };

let sessionStatus = null;

function readStorageStr(key) {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
      ? localStorage.getItem(key)
      : null;
  } catch (_) {
    return null;
  }
}

function readStorageJson(key) {
  const raw = readStorageStr(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function normalizeDiff(raw) {
  if (!raw) return null;
  let id = typeof raw === 'object' ? String(raw.id || '') : String(raw);
  id = id.trim().replace(/^["']|["']$/g, '').toLowerCase();
  return VALID_DIFFS.includes(id) ? id : null;
}

function countCollection(val) {
  if (Array.isArray(val)) return val.length;
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (val && typeof val === 'object') {
    return Object.values(val).reduce((sum, entry) => {
      if (Array.isArray(entry)) return sum + entry.length;
      if (typeof entry === 'number' && Number.isFinite(entry)) return sum + entry;
      return sum + (entry ? 1 : 0);
    }, 0);
  }
  return 0;
}

function parseTowerRun(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.empty === true || raw.occupied === false) return null;
  const inner = (raw.payload && typeof raw.payload === 'object') ? raw.payload
    : (raw.runState && typeof raw.runState === 'object') ? raw.runState
    : (raw.run && typeof raw.run === 'object') ? raw.run
    : (raw.savedRun && typeof raw.savedRun === 'object') ? raw.savedRun
    : (raw.data && typeof raw.data === 'object') ? raw.data
    : raw;
  const meta = (raw.meta && typeof raw.meta === 'object') ? raw.meta
    : (raw.summary && typeof raw.summary === 'object') ? raw.summary : {};
  const player = (inner.player && typeof inner.player === 'object') ? inner.player : {};
  const difficulty = normalizeDiff(inner.difficulty ?? meta.difficulty ?? raw.difficulty);
  const actRaw = inner.act ?? meta.act ?? raw.act;
  const floorRaw = inner.floor ?? meta.floor ?? raw.floor;
  const hpRaw = inner.hp ?? player.hp ?? meta.hp ?? raw.hp;
  const maxHpRaw = inner.maxHp ?? player.maxHp ?? meta.maxHp ?? raw.maxHp;
  const scoreRaw = inner.score ?? meta.score ?? raw.score;
  const relicsRaw = raw.relicsCount ?? inner.relicsCount ?? inner.relics ?? player.relics ?? meta.relics ?? raw.relics;
  const savedAt = Number(raw.savedAt ?? raw.updatedAt ?? raw.timestamp ?? inner.savedAt ?? 0) || 0;
  const over = Boolean(inner.over || inner.won || inner.state === 'victory' || inner.state === 'defeat' || raw.over);

  const hasData = Boolean(
    actRaw != null || floorRaw != null || hpRaw != null || difficulty || savedAt || raw.payload || raw.runState || raw.run
  );
  if (!hasData) return null;

  const act = Number.isFinite(Number(actRaw)) && Number(actRaw) > 0 ? Math.round(Number(actRaw)) : 1;
  const floor = Number.isFinite(Number(floorRaw)) && Number(floorRaw) > 0 ? Math.round(Number(floorRaw)) : 1;
  const hp = hpRaw != null && Number.isFinite(Number(hpRaw)) ? Math.round(Number(hpRaw)) : null;
  const maxHp = maxHpRaw != null && Number.isFinite(Number(maxHpRaw)) ? Math.round(Number(maxHpRaw)) : null;
  const score = scoreRaw != null && Number.isFinite(Number(scoreRaw)) ? Math.round(Number(scoreRaw)) : 0;
  const relicsCount = countCollection(relicsRaw);

  return { difficulty, act, floor, hp, maxHp, score, relicsCount, savedAt, over };
}

function parseCamp(camp) {
  if (!camp || typeof camp !== 'object') {
    return { stars: 0, ascent: 0, summited: false, duelWins: 0 };
  }
  const stars = countCollection(camp.stars ?? camp.courtyardStars ?? camp.hallStars);
  const ascentRaw = camp.ascent ?? camp.ascentPct ?? camp.progress ?? camp.percent;
  const ascent = ascentRaw != null && Number.isFinite(Number(ascentRaw))
    ? Math.max(0, Math.min(100, Math.round(Number(ascentRaw))))
    : 0;
  const summited = Boolean(
    camp.summited || camp.citadelSummited || camp.won || Number(camp.clears) > 0 || Number(camp.victories) > 0 || ascent >= 100
  );
  const duelWins = Number.isFinite(Number(camp.duelWins ?? camp.duelsWon))
    ? Math.max(0, Math.round(Number(camp.duelWins ?? camp.duelsWon)))
    : 0;
  return { stars, ascent, summited, duelWins };
}

export function getDlcSummary() {
  const auto = parseTowerRun(readStorageJson(AUTO_KEY));
  const activeRun = Boolean(auto && !auto.over);
  const slots = SLOT_KEYS.map(k => parseTowerRun(readStorageJson(k))).filter(Boolean);
  const slotCount = slots.length;
  const latestSlot = slots.slice().sort((a, b) => (b.savedAt - a.savedAt))[0] || null;
  const primary = activeRun ? auto : latestSlot;
  const camp = parseCamp(readStorageJson(CAMP_KEY));
  const storedDiff = normalizeDiff(readStorageStr(DIFF_KEY));
  const baseDiff = normalizeDiff(readDifficulty()) || 'medium';

  let hasSave = Boolean(activeRun || slotCount > 0);
  let difficulty = primary?.difficulty || storedDiff || baseDiff;
  let act = primary ? primary.act : null;
  let floor = primary ? primary.floor : null;
  let hp = primary ? primary.hp : null;
  let maxHp = primary ? primary.maxHp : null;
  let score = primary ? primary.score : 0;
  let relicsCount = primary ? primary.relicsCount : 0;
  let ascent = camp.ascent;
  let summited = camp.summited;
  let duelWins = camp.duelWins;
  let stars = camp.stars;

  if (!hasSave && sessionStatus) {
    if (sessionStatus.hasSave) {
      hasSave = true;
      act = sessionStatus.act ?? act;
      floor = sessionStatus.floor ?? floor;
      hp = sessionStatus.hp ?? hp;
      maxHp = sessionStatus.maxHp ?? maxHp;
      score = sessionStatus.score ?? score;
      relicsCount = sessionStatus.relicsCount ?? relicsCount;
    }
    if (sessionStatus.difficulty) difficulty = sessionStatus.difficulty;
    if (sessionStatus.ascent != null) ascent = Math.max(ascent, sessionStatus.ascent);
    if (sessionStatus.summited) summited = true;
    if (sessionStatus.duelWins != null) duelWins = Math.max(duelWins, sessionStatus.duelWins);
    if (sessionStatus.stars != null) stars = Math.max(stars, sessionStatus.stars);
  }

  const labelDiff = DIFF_LABELS[difficulty] || 'Medium';
  const statusLabel = hasSave && act != null && floor != null
    ? `Act ${act} · Floor ${floor} · ${labelDiff}`
    : summited
      ? 'Citadel Summited'
      : 'Included · Ready to Play';

  return {
    hasSave,
    activeRun,
    slotCount,
    difficulty,
    act,
    floor,
    hp,
    maxHp,
    score,
    relicsCount,
    stars,
    ascent,
    summited,
    duelWins,
    statusLabel,
  };
}

function recordSessionStatus(data) {
  if (!data || typeof data !== 'object') return;
  const src = (data.summary && typeof data.summary === 'object') ? data.summary : data;
  const diff = normalizeDiff(src.difficulty);
  const act = src.act != null && Number.isFinite(Number(src.act)) ? Math.round(Number(src.act)) : null;
  const floor = src.floor != null && Number.isFinite(Number(src.floor)) ? Math.round(Number(src.floor)) : null;
  const hp = src.hp != null && Number.isFinite(Number(src.hp)) ? Math.round(Number(src.hp)) : null;
  const maxHp = src.maxHp != null && Number.isFinite(Number(src.maxHp)) ? Math.round(Number(src.maxHp)) : null;
  const score = src.score != null && Number.isFinite(Number(src.score)) ? Math.round(Number(src.score)) : null;
  const relicsCount = src.relicsCount != null ? countCollection(src.relicsCount) : null;
  const ascent = src.ascent != null && Number.isFinite(Number(src.ascent)) ? Math.round(Number(src.ascent)) : null;
  const duelWins = src.duelWins != null && Number.isFinite(Number(src.duelWins)) ? Math.round(Number(src.duelWins)) : null;
  const stars = src.stars != null ? countCollection(src.stars) : null;
  const hasSave = Boolean(src.hasSave || src.activeRun || (act != null && floor != null));
  sessionStatus = {
    ...(sessionStatus || {}),
    hasSave,
    ...(diff ? { difficulty: diff } : {}),
    ...(act != null ? { act } : {}),
    ...(floor != null ? { floor } : {}),
    ...(hp != null ? { hp } : {}),
    ...(maxHp != null ? { maxHp } : {}),
    ...(score != null ? { score } : {}),
    ...(relicsCount != null ? { relicsCount } : {}),
    ...(ascent != null ? { ascent } : {}),
    ...(duelWins != null ? { duelWins } : {}),
    ...(stars != null ? { stars } : {}),
    ...(src.summited ? { summited: true } : {}),
  };
}

export function createDlcManager(host) {
  let stage = null;
  let frame = null;
  let veil = null;
  let backBtn = null;
  let openState = false;
  let ready = false;
  let readyTimer = 0;
  let veilRemoveTimer = 0;
  let onCloseCb = null;
  let syncedKey = '';

  const targetOrigin = () => (location.origin && location.origin !== 'null' ? location.origin : '*');

  function buildSyncPayload() {
    const difficulty = normalizeDiff(readDifficulty()) || 'medium';
    return {
      type: 'dlc-sync',
      difficulty,
      sound: {
        music: Boolean(host?.settings?.music ?? true),
        effects: Boolean(host?.settings?.effects ?? true),
        voice: Boolean(host?.settings?.voice ?? true),
      },
    };
  }

  function postSync(force = false) {
    if (!openState || !frame?.contentWindow) return;
    const payload = buildSyncPayload();
    const key = JSON.stringify(payload);
    if (!force && syncedKey === key) return;
    syncedKey = key;
    try {
      frame.contentWindow.postMessage(payload, targetOrigin());
    } catch (_) { /* ignore cross-frame race */ }
  }

  function markReady() {
    if (!openState || ready) return;
    ready = true;
    if (readyTimer) {
      clearTimeout(readyTimer);
      readyTimer = 0;
    }
    host?.hideTitleMenu?.();
    if (veil) {
      veil.classList.add('is-ready');
      veilRemoveTimer = setTimeout(() => {
        veil?.remove();
        veil = null;
      }, 380);
    }
    if (backBtn) {
      backBtn.classList.add('is-ready');
      backBtn.remove();
      backBtn = null;
    }
    try { frame?.focus?.(); } catch (_) {}
  }

  function onMessage(e) {
    if (!openState || !frame) return;
    if (location.origin && location.origin !== 'null' && e.origin !== location.origin) return;
    if (e.source !== frame.contentWindow) return;
    const data = e.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'dlc-ready' || data.type === 'dlc-status') {
      recordSessionStatus(data);
      markReady();
      postSync(data.type === 'dlc-ready');
      host?.refreshTitleMenu?.();
    } else if (data.type === 'dlc-exit') {
      close({ returnToTitle: true });
    }
  }

  function onKeyDown(e) {
    if (!openState || ready) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close({ returnToTitle: true });
    }
  }

  function close(opts) {
    const { returnToTitle = true, silent = false } = opts || {};
    if (!openState && !stage) return;
    openState = false;
    ready = false;
    syncedKey = '';
    if (readyTimer) { clearTimeout(readyTimer); readyTimer = 0; }
    if (veilRemoveTimer) { clearTimeout(veilRemoveTimer); veilRemoveTimer = 0; }

    window.removeEventListener('message', onMessage);
    window.removeEventListener('keydown', onKeyDown, true);

    if (frame) {
      try { frame.src = 'about:blank'; } catch (_) {}
      frame = null;
    }
    if (stage) {
      stage.remove();
      stage = null;
    }
    veil = null;
    backBtn = null;

    document.body.classList.remove('dlc-open');
    cover();
    host?.refreshTitleMenu?.();

    const cb = onCloseCb;
    onCloseCb = null;
    if (silent) return;
    if (typeof cb === 'function') cb();
    else if (returnToTitle) host?.openTitleMenu?.();
  }

  function open(opts) {
    const { launch = 'title', onClose = null } = opts || {};
    if (openState || stage) close({ returnToTitle: false, silent: true });

    host?.sound?.stop?.();
    host?.voice?.hush?.();
    host?.closeSheets?.();

    const baseDiff = normalizeDiff(readDifficulty()) || 'medium';
    const pre = getDlcSummary();
    if (!pre.activeRun || launch === 'new') {
      try {
        if (typeof localStorage?.setItem === 'function') {
          localStorage.setItem(DIFF_KEY, baseDiff);
        }
      } catch (_) { /* storage blocked */ }
    }

    const query = launch && launch !== 'title'
      ? `?dlc=1&launch=${encodeURIComponent(launch)}`
      : '?dlc=1';
    const src = `./${DLC_INFO.entry}${query}`;

    stage = el(`<div id="dlc-stage" class="dlc-stage" role="region" aria-label="DLC: ${esc(DLC_INFO.title)}">
      <div class="dlc-veil" aria-live="polite">
        <span class="ps-dlc-pill">${esc(DLC_INFO.badge)}</span>
        <strong class="dlc-veil-title">Loading Expansion · ${esc(DLC_INFO.title)}…</strong>
        <span class="dlc-veil-sub">${esc(DLC_INFO.subtitle)}</span>
        <span class="dlc-veil-bar" aria-hidden="true"><i></i></span>
      </div>
      <button type="button" class="dlc-fallback-back" aria-label="Return to Voyage Title Menu">← Voyage Title</button>
      <iframe class="dlc-frame" title="DLC: ${esc(DLC_INFO.title)}" allow="autoplay" src="${esc(src)}"></iframe>
    </div>`);

    veil = stage.querySelector('.dlc-veil');
    backBtn = stage.querySelector('.dlc-fallback-back');
    frame = stage.querySelector('.dlc-frame');

    backBtn.addEventListener('click', () => close({ returnToTitle: true }));
    frame.addEventListener('load', () => {
      if (!openState) return;
      host?.hideTitleMenu?.();
      postSync(true);
      if (!ready && !readyTimer) {
        readyTimer = setTimeout(() => markReady(), 1200);
      }
    });

    openState = true;
    ready = false;
    syncedKey = '';
    onCloseCb = typeof onClose === 'function' ? onClose : null;

    host?.hideTitleMenu?.();
    document.body.classList.add('dlc-open');
    const home = document.getElementById('home');
    if (home) home.inert = true;

    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKeyDown, true);
    document.body.append(stage);

    return api;
  }

  function isOpen() {
    return openState;
  }

  const api = { open, close, isOpen, getSummary: getDlcSummary };
  if (typeof window !== 'undefined') window.__dlc = api;
  return api;
}
