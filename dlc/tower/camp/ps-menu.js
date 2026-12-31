// Tower of Cohesion — PlayStation RPG Title Screen & Save-Slot Shell.
// Zero-clutter 6-item console title menu over the Gothic Citadel backdrop,
// with Difficulty Selection, 3 Memory-Card Save Slots, Settings + Classic Modes, and Farewell Curtain.
import { DIFFICULTIES, TowerDungeonRun, getDifficulty, readDifficulty, saveDifficulty } from './dungeon-rules.js';
import {
  SLOT_COUNT, listSlots, hasAnySave, saveToSlot, loadFromSlot, deleteSlot, loadAuto, saveAuto,
} from './slots.js';

const EXTRA_STYLE_ID = 'ps-menu-extra-css';
const OTHER_OVERLAY_SELECTOR = '#tower-dungeon, .dg-root, #tower-camp, #tower-duel, #tower-obs3d, #tower-run';
const CAMP_SAVE_KEY = 'ielts_tower_camp_v1';

const DIFF_ORDER = ['easy', 'medium', 'hard', 'extreme'];
const DIFF_FALLBACKS = {
  easy:    { id: 'easy',    name: 'Easy',    band: 'Band 6.0', desc: 'Forgiving guardians, generous heals & steady cohesion trials.' },
  medium:  { id: 'medium',  name: 'Medium',  band: 'Band 7.0', desc: 'Balanced dungeon descent with tactical IELTS battles.' },
  hard:    { id: 'hard',    name: 'Hard',    band: 'Band 8.0', desc: 'Fierce sentinels, tight HP & sharper cohesion traps.' },
  extreme: { id: 'extreme', name: 'Extreme', band: 'Band 9.0', desc: 'Examiner gauntlet — lethal bosses & Band 9 mastery trials.' },
};

const MENU_ITEMS = [
  { id: 'continue', label: 'Continue' },
  { id: 'new',      label: 'New Game' },
  { id: 'save',     label: 'Save Game' },
  { id: 'load',     label: 'Load Game' },
  { id: 'settings', label: 'Settings' },
  { id: 'quit',     label: 'Quit' },
];

const SUB_ALIASES = {
  new: 'new', 'new-game': 'new', newgame: 'new', difficulty: 'new',
  save: 'save', 'save-game': 'save', savegame: 'save',
  load: 'load', 'load-game': 'load', loadgame: 'load',
  settings: 'settings', options: 'settings', classic: 'settings',
  quit: 'quit', exit: 'quit',
  curtain: 'curtain',
};

const CLASSIC_MODES = [
  { id: 'run',   title: 'Tower Run 3D',          sub: '3D bridge runner through cohesion gates', btnId: 'btn-tower-run' },
  { id: 'camp',  title: 'Tower Camp',            sub: 'Courtyard garden, mini-games & mentors',  btnId: 'btn-tower-camp' },
  { id: 'duel',  title: 'IELTS Duel Arena',      sub: 'Solo AI boss or 2P keyboard clash',       btnId: 'btn-tower-duel' },
  { id: 'obs',   title: '3D Citadel Observatory', sub: '3D Tower Spire, relics & Band 9 drills', btnId: 'btn-tower-obs' },
  { id: 'lobby', title: 'Classic Quiz Lobby',    sub: 'Full classic climb & classroom battles',  btnId: null },
];

function defaultEsc(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

function prefersReducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (_) { return false; }
}

function formatBandLabel(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `Band ${Number.isInteger(raw) ? `${raw}.0` : raw}`;
  }
  const str = String(raw).trim();
  return /band/i.test(str) ? str : `Band ${str}`;
}

function normalizeDifficulty(raw, fallbackId = 'medium') {
  const id = String(raw?.id || raw?.key || fallbackId || 'medium').toLowerCase();
  const fb = DIFF_FALLBACKS[id] || DIFF_FALLBACKS.medium;
  return {
    id,
    name: String(raw?.name || raw?.label || raw?.title || fb.name),
    band: formatBandLabel(raw?.band ?? raw?.bandLabel ?? raw?.targetBand, fb.band),
    desc: String(raw?.desc || raw?.description || raw?.summary || raw?.tagline || raw?.subtitle || fb.desc),
    hp: Number.isFinite(Number(raw?.startHp ?? raw?.maxHp ?? raw?.playerHp ?? raw?.hp))
      ? Number(raw?.startHp ?? raw?.maxHp ?? raw?.playerHp ?? raw?.hp)
      : null,
    gold: Number.isFinite(Number(raw?.startGold ?? raw?.gold))
      ? Number(raw?.startGold ?? raw?.gold)
      : null,
  };
}

function getAllDifficulties() {
  let list = [];
  if (Array.isArray(DIFFICULTIES)) {
    list = DIFFICULTIES.map(d => normalizeDifficulty(d, d?.id));
  } else if (DIFFICULTIES && typeof DIFFICULTIES === 'object') {
    const keys = Object.keys(DIFFICULTIES);
    const ordered = [
      ...DIFF_ORDER.filter(k => keys.includes(k)),
      ...keys.filter(k => !DIFF_ORDER.includes(k)),
    ];
    list = ordered.map(k => normalizeDifficulty(DIFFICULTIES[k], k));
  }
  if (!list.length) {
    list = DIFF_ORDER.map(k => normalizeDifficulty(DIFF_FALLBACKS[k], k));
  }
  return list;
}

function resolveDifficulty(id) {
  const cleanId = String(id || 'medium').toLowerCase();
  try {
    if (typeof getDifficulty === 'function') {
      const got = getDifficulty(cleanId);
      if (got && typeof got === 'object') return normalizeDifficulty(got, cleanId);
    }
  } catch (_) {}
  const found = getAllDifficulties().find(d => d.id === cleanId);
  return found || normalizeDifficulty(DIFF_FALLBACKS[cleanId] || DIFF_FALLBACKS.medium, cleanId);
}

function currentDifficultyId() {
  try {
    if (typeof readDifficulty === 'function') {
      const val = readDifficulty();
      if (typeof val === 'string' && val) return val.toLowerCase();
      if (val && typeof val === 'object' && val.id) return String(val.id).toLowerCase();
    }
  } catch (_) {}
  return 'medium';
}

function persistDifficulty(id) {
  const cleanId = String(id || 'medium').toLowerCase();
  try {
    if (typeof saveDifficulty === 'function') saveDifficulty(cleanId);
  } catch (_) {}
  return cleanId;
}

function detectSlotBase(rawSlots) {
  if (!Array.isArray(rawSlots) || !rawSlots.length) return 0;
  const first = rawSlots[0];
  if (first && typeof first === 'object') {
    const idx = first.slotIndex ?? first.index ?? first.slot;
    if (idx === 1) return 1;
    if (idx === 0) return 0;
  }
  return 0;
}

function unwrapRunPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.empty === true) return null;
  const nested = raw.run ?? raw.data ?? raw.snapshot ?? raw.payload ?? null;
  if (nested && typeof nested === 'object') return nested;
  if ('run' in raw || 'data' in raw || 'snapshot' in raw || 'payload' in raw) {
    if (!nested && raw.act === undefined && raw.floor === undefined && raw.hp === undefined) return null;
  }
  return raw;
}

function extractSaveMeta(raw) {
  if (!raw || typeof raw !== 'object' || raw.empty === true) return null;
  const payload = unwrapRunPayload(raw);
  const summary = (raw.summary && typeof raw.summary === 'object')
    ? raw.summary
    : (raw.meta && typeof raw.meta === 'object' ? raw.meta : null);
  const src = summary || payload || raw;
  if (!payload && !summary) return null;

  const p = (payload && typeof payload === 'object') ? payload : {};
  const hero = p.player || p.hero || src.player || src.hero || {};

  const diffRaw = src.difficulty ?? p.difficulty ?? raw.difficulty ?? src.diff ?? p.diff ?? 'medium';
  const diffId = typeof diffRaw === 'object' ? String(diffRaw?.id || 'medium').toLowerCase() : String(diffRaw || 'medium').toLowerCase();
  const act = Number(src.act ?? p.act ?? src.actIndex ?? p.actIndex ?? src.chapter ?? p.chapter ?? 1) || 1;
  const floor = Number(src.floor ?? p.floor ?? src.room ?? p.room ?? src.step ?? p.step ?? 1) || 1;
  const hpVal = src.hp ?? p.hp ?? hero.hp;
  const maxHpVal = src.maxHp ?? p.maxHp ?? hero.maxHp;
  const goldVal = src.gold ?? p.gold ?? hero.gold ?? src.coins ?? p.coins ?? 0;
  const scoreVal = src.score ?? p.score ?? hero.score ?? 0;

  let relics = 0;
  const relicSource = src.relics ?? p.relics ?? hero.relics ?? src.relicCount ?? p.relicCount;
  if (Array.isArray(relicSource)) relics = relicSource.length;
  else if (typeof relicSource === 'number' && Number.isFinite(relicSource)) relics = relicSource;

  const tsRaw = raw.savedAt ?? raw.timestamp ?? raw.updatedAt ?? src.savedAt ?? p.savedAt ?? src.timestamp ?? p.timestamp ?? null;
  const savedAt = typeof tsRaw === 'number'
    ? tsRaw
    : (typeof tsRaw === 'string' && !Number.isNaN(Date.parse(tsRaw)) ? Date.parse(tsRaw) : null);

  return {
    difficulty: diffId,
    act,
    floor,
    hp: Number.isFinite(Number(hpVal)) ? Number(hpVal) : null,
    maxHp: Number.isFinite(Number(maxHpVal)) ? Number(maxHpVal) : null,
    gold: Number.isFinite(Number(goldVal)) ? Number(goldVal) : 0,
    score: Number.isFinite(Number(scoreVal)) ? Number(scoreVal) : 0,
    relics,
    savedAt,
    payload: payload || src,
  };
}

function formatTimestamp(ts) {
  if (!ts) return 'Saved';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return 'Saved';
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch (_) {
    return 'Saved';
  }
}

function safeListSlots() {
  const count = Math.max(1, Number(SLOT_COUNT) || 3);
  let raw = [];
  try {
    const res = typeof listSlots === 'function' ? listSlots() : [];
    if (Array.isArray(res)) raw = res;
  } catch (_) {}
  const base = detectSlotBase(raw);
  const out = [];
  for (let i = 0; i < count; i++) {
    const entry = raw[i] ?? null;
    const explicitIdx = (entry && typeof entry === 'object')
      ? (entry.slotIndex ?? entry.index ?? entry.slot)
      : undefined;
    const slotId = typeof explicitIdx === 'number' ? explicitIdx : (base + i);
    const meta = extractSaveMeta(entry);
    out.push({
      pos: i,
      displayNum: i + 1,
      slotId,
      empty: !meta,
      meta,
      raw: entry,
    });
  }
  return out;
}

function safeLoadAuto() {
  try {
    if (typeof loadAuto !== 'function') return null;
    const raw = loadAuto();
    const meta = extractSaveMeta(raw);
    if (!meta) return null;
    return { raw, meta, payload: meta.payload };
  } catch (_) {
    return null;
  }
}

function safeLoadSlot(slotId) {
  try {
    if (typeof loadFromSlot !== 'function') return null;
    const raw = loadFromSlot(slotId);
    const meta = extractSaveMeta(raw);
    if (!meta) return null;
    return { raw, meta, payload: meta.payload };
  } catch (_) {
    return null;
  }
}

function safeHasAnySave() {
  try {
    if (typeof hasAnySave === 'function' && hasAnySave()) return true;
  } catch (_) {}
  if (safeLoadAuto()) return true;
  return safeListSlots().some(s => !s.empty);
}

// Zero-specificity helper styles supplementing camp/camp.css for the starlight canvas,
// modal backdrop scrim, quit curtain, and slot inner layout without overriding camp.css.
function ensureExtraStyles() {
  if (typeof document === 'undefined' || document.getElementById(EXTRA_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = EXTRA_STYLE_ID;
  style.textContent = `
    :where(#ps-menu .ps-stars){position:absolute;inset:0;z-index:1;width:100%;height:100%;display:block;pointer-events:none;}
    :where(#ps-menu .ps-crest){width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:radial-gradient(circle at 50% 25%,rgba(255,212,112,.22),rgba(12,20,48,.88));border:1px solid rgba(255,212,112,.45);box-shadow:0 10px 26px rgba(0,0,0,.55),0 0 24px rgba(255,212,112,.16);color:#ffd470;}
    :where(#ps-menu.has-sub .ps-shell){opacity:.18;filter:blur(2px);pointer-events:none;transition:opacity .2s ease;}
    :where(#ps-menu .ps-sub-wrap){position:fixed;inset:0;z-index:6;display:grid;place-items:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));background:rgba(4,7,18,.68);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);overflow-y:auto;}
    :where(#ps-menu .ps-subpanel.is-quit){padding:0;background:none;border:0;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;width:auto;}
    :where(#ps-menu .ps-status){padding:9px 13px;border-radius:11px;font-size:.85rem;font-weight:700;background:rgba(94,230,168,.13);border:1px solid rgba(94,230,168,.44);color:#b7f9d9;}
    :where(#ps-menu .ps-status.is-warn){background:rgba(255,98,120,.14);border-color:rgba(255,98,120,.48);color:#ffc2cb;}
    :where(#ps-menu .ps-slot-main){display:grid;gap:6px;width:100%;padding:0;border:0;background:none;text-align:left;}
    :where(#ps-menu .ps-slot-main:disabled){cursor:not-allowed;}
    :where(#ps-menu .ps-slot-row){display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;}
    :where(#ps-menu .ps-slot-empty-text){font-size:.84rem;color:#9eb0cf;font-style:italic;}
    :where(#ps-menu .ps-sec-group){display:grid;gap:8px;margin-top:6px;}
    :where(#ps-menu .ps-sec-label){margin:0;font-size:.73rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#8ccdff;}
    :where(#ps-menu .ps-diff-pills){display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
    :where(#ps-menu .ps-diff-opt){display:grid;gap:2px;justify-items:center;padding:8px 6px;border-radius:10px;border:1.5px solid rgba(206,220,248,.22);background:rgba(255,255,255,.045);font-size:.82rem;font-weight:750;color:#e6eefc;}
    :where(#ps-menu .ps-diff-opt small){font-size:.69rem;font-weight:700;color:#9eb0cf;}
    :where(#ps-menu .ps-diff-opt.is-selected){border-color:#ffd470;background:rgba(255,212,112,.18);color:#fff6dc;}
    :where(#ps-menu .ps-diff-opt.is-selected small){color:#ffd470;}
    :where(#ps-menu .ps-curtain){position:fixed;inset:0;z-index:12;display:grid;place-content:center;justify-items:center;gap:14px;padding:28px;text-align:center;background:radial-gradient(circle at 50% 42%,rgba(19,27,66,.94) 0%,rgba(5,8,20,.99) 74%);cursor:pointer;}
    :where(#ps-menu .ps-curtain h2){margin:0;font-family:var(--font-display,Georgia,serif);font-size:clamp(1.65rem,4vw,2.4rem);color:#fff6dc;letter-spacing:.03em;}
    :where(#ps-menu .ps-curtain p){margin:0;font-size:.86rem;letter-spacing:.14em;text-transform:uppercase;color:#c2cde8;}
    :where(#ps-menu .ps-portal-link){display:inline-flex;align-items:center;justify-content:center;margin-top:8px;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,212,112,.48);background:rgba(255,212,112,.12);color:#ffd470;font-size:.82rem;font-weight:700;text-decoration:none;}
    :where(#ps-menu .ps-portal-link:hover){background:rgba(255,212,112,.24);color:#fff6dc;}
    @media (max-width:600px){
      :where(#ps-menu .ps-diff-pills){grid-template-columns:repeat(2,minmax(0,1fr));}
    }
  `;
  document.head.appendChild(style);
}

function createFallbackTone(host) {
  let localCtx = null;
  return (type, level = 1) => {
    if (host?.config && host.config.sound === false) return;
    if (typeof host?.tone === 'function') {
      try { host.tone(type, level); return; } catch (_) {}
    }
    try {
      const ctx = (typeof host?.audio === 'function' ? host.audio() : null) || localCtx || (() => {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        localCtx = new AC();
        return localCtx;
      })();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const play = (freq, start, dur, peak) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.01);
      };
      if (type === 'correct') {
        play(523.25, now, 0.16, 0.05);
        play(659.25, now + 0.05, 0.22, 0.055);
      } else {
        play(720, now, 0.055, 0.035);
      }
    } catch (_) {}
  };
}

let activeInstance = null;

export function createTowerPsMenu(host = {}) {
  if (activeInstance && document.getElementById('ps-menu')) {
    activeInstance.refresh();
    return activeInstance;
  }
  ensureExtraStyles();

  const esc = typeof host?.esc === 'function' ? host.esc : defaultEsc;
  const playTone = createFallbackTone(host);
  const IS_DLC = Boolean(window.__isDlcMode) || new URLSearchParams(location.search).has('dlc') || (window.self !== window.top);
  document.body.classList.toggle('is-dlc-mode', IS_DLC);

  const stale = document.getElementById('ps-menu');
  if (stale) stale.remove();

  const root = document.createElement('div');
  root.id = 'ps-menu';
  root.className = IS_DLC ? 'ps-menu is-dlc-mode' : 'ps-menu';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Tower of Cohesion Title Screen');
  root.hidden = true;

  root.innerHTML = `
    <div class="ps-bg" aria-hidden="true">
      <img src="art/reunion-citadel.jpg" alt="" decoding="async">
      <canvas class="ps-stars" aria-hidden="true"></canvas>
    </div>
    ${IS_DLC ? '<button type="button" class="ps-back-base" data-dlc-exit>← Base Game · Voyage</button>' : ''}
    <div class="ps-shell">
      <header class="ps-brand">
        <div class="ps-crest" aria-hidden="true">
          <svg viewBox="0 0 36 36" width="26" height="26" fill="none">
            <path d="M11 31V10.5M25 31V10.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M11 26H25M11 20.5H25M11 15H25" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
            <path d="M18 3.5L22.2 8.6L18 7.2L13.8 8.6L18 3.5Z" fill="#ffd470"/>
          </svg>
        </div>
        ${IS_DLC ? '<span class="ps-dlc-pill">STORY EXPANSION DLC</span>' : ''}
        <h1 class="ps-title">Tower of Cohesion</h1>
        <p class="ps-subtitle">IELTS Dungeon Roguelike · Cohesion Labyrinth</p>
        <div class="ps-brand-meta">
          <span class="ps-diff-pill" data-ps-diff-badge data-diff="medium"></span>
        </div>
      </header>
      <div class="ps-list" role="menu" aria-label="Title Menu">
        ${MENU_ITEMS.map((item, idx) => {
          const itemLabel = (item.id === 'quit' && IS_DLC) ? 'Return to Voyage' : item.label;
          return `
          <button type="button" class="ps-item" role="menuitem" data-ps-action="${item.id}" data-ps-index="${idx}">
            <span>${esc(itemLabel)}</span>
          </button>
        `;
        }).join('')}
      </div>
      <div class="ps-hint" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> / <kbd>W</kbd><kbd>S</kbd> Navigate · <kbd>Enter</kbd> Select · <kbd>Esc</kbd> Back</div>
    </div>
    <div class="ps-sub-wrap" hidden>
      <div class="ps-subpanel" hidden role="dialog" aria-modal="true" aria-labelledby="ps-sub-title"></div>
    </div>
    <div class="ps-curtain" hidden role="dialog" aria-modal="true" aria-label="Farewell Rest Screen">
      <div class="ps-crest" aria-hidden="true">
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none">
          <path d="M11 31V10.5M25 31V10.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M11 26H25M11 20.5H25M11 15H25" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M18 3.5L22.2 8.6L18 7.2L13.8 8.6L18 3.5Z" fill="#ffd470"/>
        </svg>
      </div>
      <h2>Thank you for playing</h2>
      <p>Press any key to return to Title</p>
      <a class="ps-portal-link" href="//burckandereli.com/" rel="noopener">burckandereli.com</a>
    </div>
  `;

  document.body.appendChild(root);

  const diffBadgeEl = root.querySelector('[data-ps-diff-badge]');
  const dlcExitBtn = root.querySelector('[data-dlc-exit]');
  const itemBtns = Array.from(root.querySelectorAll('.ps-list > .ps-item'));
  const subWrap = root.querySelector('.ps-sub-wrap');
  const subpanel = root.querySelector('.ps-subpanel');
  const curtain = root.querySelector('.ps-curtain');
  const starCanvas = root.querySelector('canvas.ps-stars');
  const starCtx = starCanvas && starCanvas.getContext ? starCanvas.getContext('2d') : null;

  let focusedIndex = 1;
  let activeSub = null;
  let curtainOpen = false;
  let curtainOpenedAt = 0;
  let statusMsg = null;
  let launching = false;
  let mounted = false;
  let starRaf = 0;
  let starLast = 0;

  // Subtle floating starlight over the Gothic Citadel artwork
  const starMotes = Array.from({ length: 44 }, (_, i) => ({
    x: ((i * 173 + 37) % 1000) / 1000,
    y: ((i * 293 + 91) % 1000) / 1000,
    r: 0.9 + (i % 4) * 0.55,
    sp: 0.006 + (i % 5) * 0.0032,
    phase: i * 0.85,
    hue: i % 3 === 0 ? '255,224,142' : i % 3 === 1 ? '176,222,255' : '244,240,255',
  }));

  function resizeStars() {
    if (!starCanvas || !starCtx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(window.innerWidth));
    const h = Math.max(1, Math.round(window.innerHeight));
    if (starCanvas.width !== w * dpr || starCanvas.height !== h * dpr) {
      starCanvas.width = w * dpr;
      starCanvas.height = h * dpr;
      starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function drawStars(ts, dt) {
    if (!starCanvas || !starCtx) return;
    resizeStars();
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    starCtx.clearRect(0, 0, w, h);
    const t = ts * 0.001;
    for (const m of starMotes) {
      if (dt > 0) {
        m.y -= m.sp * dt;
        if (m.y < -0.02) m.y = 1.02;
      }
      const alpha = 0.24 + 0.42 * (0.5 + 0.5 * Math.sin(t * 1.4 + m.phase));
      starCtx.beginPath();
      starCtx.fillStyle = `rgba(${m.hue},${alpha.toFixed(3)})`;
      starCtx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      starCtx.fill();
    }
  }

  function startStars() {
    if (!starCtx) return;
    stopStars();
    drawStars(performance.now(), 0);
    if (prefersReducedMotion()) return;
    starLast = performance.now();
    const tick = (now) => {
      if (!isVisible()) { starRaf = 0; return; }
      const dt = Math.min(0.05, Math.max(0, (now - starLast) / 1000));
      starLast = now;
      drawStars(now, dt);
      starRaf = requestAnimationFrame(tick);
    };
    starRaf = requestAnimationFrame(tick);
  }

  function stopStars() {
    if (starRaf) {
      cancelAnimationFrame(starRaf);
      starRaf = 0;
    }
  }

  function otherOverlayActive() {
    return document.body.classList.contains('dungeon-open') || !!document.querySelector(OTHER_OVERLAY_SELECTOR);
  }

  function syncReturnButton(showBtn) {
    const btn = document.querySelector('.ps-return-btn');
    if (!btn) return;
    btn.hidden = !showBtn;
    btn.classList.toggle('hidden', !showBtn);
  }

  function isVisible() {
    return !root.hidden && root.isConnected;
  }

  function getContinueTarget() {
    const auto = safeLoadAuto();
    if (auto) {
      return {
        difficulty: auto.meta.difficulty,
        savedRun: auto.payload,
        slotIndex: typeof auto.raw?.slotIndex === 'number' ? auto.raw.slotIndex : null,
        meta: auto.meta,
        source: 'auto',
      };
    }
    const populated = safeListSlots()
      .filter(s => !s.empty && s.meta)
      .sort((a, b) => (b.meta.savedAt || 0) - (a.meta.savedAt || 0));
    if (!populated.length) return null;
    const latest = populated[0];
    const loaded = safeLoadSlot(latest.slotId);
    const payload = loaded ? loaded.payload : latest.meta.payload;
    return {
      difficulty: latest.meta.difficulty,
      savedRun: payload,
      slotIndex: latest.slotId,
      meta: loaded ? loaded.meta : latest.meta,
      source: 'slot',
    };
  }

  const bankItems = () => { try { return host?.items?.() || []; } catch (_) { return []; } };

  // 29.12.2026 — The open dungeon is window.__towerDungeon (camp/dungeon.js); __dungeon is the older name.
  // A finished run is left out: there is nothing in it to continue.
  function liveSnapshot() {
    for (const game of [window.__towerDungeon, window.__dungeon]) {
      try {
        const run = game?.run;
        const data = run && !run.over ? run.toJSON() : null;
        if (data) return data;
      } catch (_) { /* a half-closed dungeon has nothing to save */ }
    }
    return null;
  }

  // The run on screen, else the auto-save, else a new run at the first floor.
  // Only data the dungeon can open again may go on a card, so each one is loaded once as a test. null = nothing to save.
  function buildActiveSnapshot() {
    const items = bankItems();
    const starter = () => new TowerDungeonRun(items, { difficulty: currentDifficultyId() }).toJSON();
    for (const source of [liveSnapshot, () => safeLoadAuto()?.payload, starter]) {
      try {
        const data = source();
        if (data && TowerDungeonRun.fromJSON(data, items)) return data;
      } catch (_) { /* try the next source */ }
    }
    return null;
  }

  function isItemDisabled(index) {
    const btn = itemBtns[index];
    return !btn || btn.disabled || btn.classList.contains('is-disabled');
  }

  function applyFocusState(focusDom = false) {
    itemBtns.forEach((btn, idx) => {
      const active = idx === focusedIndex;
      btn.classList.toggle('is-focused', active);
      btn.setAttribute('tabindex', active ? '0' : '-1');
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    if (focusDom && isVisible() && !activeSub && !curtainOpen) {
      const target = itemBtns[focusedIndex];
      if (target && !target.disabled && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }
  }

  function selectIndex(index, { focusDom = true, silent = true } = {}) {
    const n = itemBtns.length;
    if (!n) return 0;
    const next = ((Number(index) % n) + n) % n;
    const changed = next !== focusedIndex;
    focusedIndex = next;
    applyFocusState(focusDom);
    if (changed && !silent) playTone('tick');
    return focusedIndex;
  }

  function moveFocus(delta) {
    const n = itemBtns.length;
    let idx = focusedIndex;
    for (let step = 0; step < n; step++) {
      idx = (idx + delta + n) % n;
      if (!isItemDisabled(idx)) {
        selectIndex(idx, { focusDom: true, silent: false });
        return;
      }
    }
  }

  function setStatus(text, tone = 'ok') {
    statusMsg = text ? { text, tone } : null;
    if (activeSub) renderSubpanel();
  }

  function readCampStats() {
    let raw = null;
    try {
      raw = typeof host?.load === 'function'
        ? host.load(CAMP_SAVE_KEY)
        : (typeof localStorage !== 'undefined' ? localStorage.getItem(CAMP_SAVE_KEY) : null);
    } catch (_) {}
    try {
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        ascent: Math.max(0, Number(parsed?.ascent) || 0),
        summited: Boolean(parsed?.summited),
        duelWins: Math.max(0, Number(parsed?.duelWins) || 0),
      };
    } catch (_) {
      return { ascent: 0, summited: false, duelWins: 0 };
    }
  }

  function emitDlcStatus(type = 'dlc-status') {
    if (!IS_DLC) return;
    try {
      const live = liveSnapshot();
      const target = live ? { meta: extractSaveMeta(live) } : getContinueTarget();
      const meta = target?.meta || null;
      const camp = readCampStats();
      const status = {
        hasSave: safeHasAnySave(),
        difficulty: currentDifficultyId(),
        act: meta?.act ?? 0,
        floor: meta?.floor ?? 0,
        hp: meta?.hp ?? 0,
        maxHp: meta?.maxHp ?? 0,
        score: meta?.score ?? 0,
        relicsCount: meta?.relics ?? 0,
        ascent: camp.ascent,
        summited: camp.summited,
        duelWins: camp.duelWins,
      };
      window.parent?.postMessage?.({ type, status }, location.origin);
    } catch (_) {}
  }

  function exitToBaseGame() {
    try {
      const progress = liveSnapshot() || safeLoadAuto()?.payload;
      if (progress) saveAuto(progress);
      persistDifficulty(currentDifficultyId());
    } catch (_) {}
    try { host?.hush?.(); } catch (_) {}
    try {
      document.querySelectorAll('audio').forEach((a) => { a.pause(); a.currentTime = 0; });
    } catch (_) {}
    emitDlcStatus('dlc-status');
    try { window.parent?.postMessage?.({ type: 'dlc-exit' }, location.origin); } catch (_) {}
  }

  function refresh() {
    const diff = resolveDifficulty(currentDifficultyId());
    if (diffBadgeEl) {
      diffBadgeEl.textContent = `${diff.name} · ${diff.band}`;
      diffBadgeEl.dataset.diff = diff.id;
      diffBadgeEl.className = `ps-diff-pill is-${diff.id}`;
    }

    const canContinue = safeHasAnySave();
    const contBtn = itemBtns[0];
    if (contBtn) {
      contBtn.disabled = !canContinue;
      contBtn.classList.toggle('is-disabled', !canContinue);
      contBtn.setAttribute('aria-disabled', String(!canContinue));
    }

    if (!canContinue && focusedIndex === 0) {
      focusedIndex = 1;
    }
    applyFocusState(false);

    if (activeSub && !curtainOpen) {
      renderSubpanel();
    }
    if (mounted) emitDlcStatus('dlc-status');
  }

  async function launchDungeon({ difficulty, savedRun = null, slotIndex = null } = {}) {
    if (launching) return;
    launching = true;
    const diffId = persistDifficulty(difficulty || currentDifficultyId());
    try {
      host?.audio?.();
      const mod = await import('./dungeon.js');
      if (typeof mod?.openTowerDungeon !== 'function') {
        throw new Error('openTowerDungeon unavailable');
      }
      hide({ keepRunOpen: true });
      const opts = {
        difficulty: diffId,
        onQuitToTitle: () => {
          refresh();
          show();
        },
      };
      if (savedRun) opts.savedRun = savedRun;
      if (slotIndex !== null && slotIndex !== undefined) opts.slotIndex = slotIndex;
      mod.openTowerDungeon(host, opts);
    } catch (_) {
      show();
      openSub('new', { silent: true });
      setStatus('Tower Dungeon could not load right now. Please try again.', 'warn');
    } finally {
      launching = false;
    }
  }

  function renderSlotMetaHtml(slot, mode) {
    if (slot.empty || !slot.meta) {
      const hint = mode === 'save' ? 'Click to save active progress snapshot' : 'No saved expedition on this card';
      return `
        <div class="ps-slot-head">
          <strong>Slot ${slot.displayNum}</strong>
          <span class="ps-slot-empty-text">Empty Slot</span>
        </div>
        <div class="ps-slot-stats"><span class="ps-slot-empty-text">${esc(hint)}</span></div>
      `;
    }
    const m = slot.meta;
    const diff = resolveDifficulty(m.difficulty);
    const hpText = m.hp !== null
      ? (m.maxHp !== null ? `HP ${m.hp}/${m.maxHp}` : `HP ${m.hp}`)
      : 'HP --';
    return `
      <div class="ps-slot-head">
        <strong>Slot ${slot.displayNum}</strong>
        <span class="ps-diff-pill is-${esc(diff.id)}" data-diff="${esc(diff.id)}">${esc(diff.name)} · ${esc(diff.band)}</span>
        <span class="ps-slot-time">${esc(formatTimestamp(m.savedAt))}</span>
      </div>
      <div class="ps-slot-stats">
        <span>Act ${m.act} · Floor ${m.floor}</span>
        <span>${esc(hpText)}</span>
        <span>Gold ${m.gold}</span>
        <span>Relics ${m.relics}</span>
      </div>
    `;
  }

  function renderSubpanel() {
    if (!activeSub) return;
    subpanel.classList.toggle('is-quit', activeSub === 'quit');
    const statusHtml = statusMsg
      ? `<div class="ps-status${statusMsg.tone === 'warn' ? ' is-warn' : ''}" role="status">${esc(statusMsg.text)}</div>`
      : '';

    if (activeSub === 'new') {
      const diffs = getAllDifficulties();
      const curId = currentDifficultyId();
      subpanel.innerHTML = `
        <div class="ps-sub-head">
          <div>
            <h2 id="ps-sub-title">Select Difficulty</h2>
            <p class="ps-sub-desc">Choose your IELTS Band challenge to descend into the Cohesion Labyrinth.</p>
          </div>
          <button type="button" class="ps-back" data-ps-sub-close="1">Back</button>
        </div>
        ${statusHtml}
        <div class="ps-diff-grid" role="group" aria-label="Difficulty Selection">
          ${diffs.map(d => `
            <button type="button" class="ps-diff-card is-${esc(d.id)}${d.id === curId ? ' is-selected' : ''}" data-ps-start-diff="${esc(d.id)}" aria-pressed="${d.id === curId}">
              <strong>${esc(d.name)}</strong>
              <em class="ps-diff-tier">${esc(d.band)}</em>
              <small>${esc(d.desc)}</small>
            </button>
          `).join('')}
        </div>
      `;
      return;
    }

    if (activeSub === 'save') {
      const slots = safeListSlots();
      subpanel.innerHTML = `
        <div class="ps-sub-head">
          <div>
            <h2 id="ps-sub-title">Save Game</h2>
            <p class="ps-sub-desc">Memory Card — Select a slot to record your active expedition snapshot.</p>
          </div>
          <button type="button" class="ps-back" data-ps-sub-close="1">Back</button>
        </div>
        ${statusHtml}
        <div class="ps-slots" role="group" aria-label="Save Memory Card Slots">
          ${slots.map(s => `
            <button type="button" class="ps-slot${s.empty ? ' is-empty' : ''}" data-ps-save-slot="${s.slotId}" data-ps-slot-num="${s.displayNum}">
              ${renderSlotMetaHtml(s, 'save')}
            </button>
          `).join('')}
        </div>
      `;
      return;
    }

    if (activeSub === 'load') {
      const slots = safeListSlots();
      subpanel.innerHTML = `
        <div class="ps-sub-head">
          <div>
            <h2 id="ps-sub-title">Load Game</h2>
            <p class="ps-sub-desc">Memory Card — Resume any recorded dungeon run directly from its floor.</p>
          </div>
          <button type="button" class="ps-back" data-ps-sub-close="1">Back</button>
        </div>
        ${statusHtml}
        <div class="ps-slots" role="group" aria-label="Load Memory Card Slots">
          ${slots.map(s => `
            <div class="ps-slot${s.empty ? ' is-empty' : ''}" data-ps-load-card="${s.slotId}" data-ps-slot-num="${s.displayNum}">
              <div class="ps-slot-row">
                <button type="button" class="ps-slot-main" data-ps-load-slot="${s.slotId}" ${s.empty ? 'disabled aria-disabled="true"' : ''}>
                  ${renderSlotMetaHtml(s, 'load')}
                </button>
                ${s.empty ? '' : `<div class="ps-slot-actions"><button type="button" class="ps-btn is-danger" data-ps-delete-slot="${s.slotId}" data-ps-slot-num="${s.displayNum}" aria-label="Delete Slot ${s.displayNum}">Delete</button></div>`}
              </div>
            </div>
          `).join('')}
        </div>
      `;
      return;
    }

    if (activeSub === 'settings') {
      const soundOn = host?.config ? !!host.config.sound : true;
      const voiceOn = host?.config ? !!host.config.voice : true;
      const diffs = getAllDifficulties();
      const curId = currentDifficultyId();
      subpanel.innerHTML = `
        <div class="ps-sub-head">
          <div>
            <h2 id="ps-sub-title">Settings</h2>
            <p class="ps-sub-desc">Audio preferences, default Band difficulty, and Classic Modes.</p>
          </div>
          <button type="button" class="ps-back" data-ps-sub-close="1">Back</button>
        </div>
        ${statusHtml}
        <div class="ps-settings">
          <div class="ps-setting-row">
            <span>Sound FX</span>
            <button type="button" data-ps-toggle="sound" aria-pressed="${soundOn}">${soundOn ? 'ON' : 'OFF'}</button>
          </div>
          <div class="ps-setting-row">
            <span>Voice Coach</span>
            <button type="button" data-ps-toggle="voice" aria-pressed="${voiceOn}">${voiceOn ? 'ON' : 'OFF'}</button>
          </div>

          <div class="ps-sec-group">
            <h3 class="ps-sec-label">Default Difficulty</h3>
            <div class="ps-diff-pills" role="group" aria-label="Default Difficulty">
              ${diffs.map(d => `
                <button type="button" class="ps-diff-opt${d.id === curId ? ' is-selected' : ''}" data-ps-default-diff="${esc(d.id)}">
                  <span>${esc(d.name)}</span>
                  <small>${esc(d.band)}</small>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="ps-sec-group">
            <h3 class="ps-sec-label">Classic Modes &amp; Lobby</h3>
            <div class="ps-classic-grid">
              ${CLASSIC_MODES.map(m => `
                <button type="button" class="ps-classic-btn" data-ps-classic="${m.id}">
                  <span>${esc(m.title)}</span>
                  <small>${esc(m.sub)}</small>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (activeSub === 'quit') {
      subpanel.innerHTML = `
        <div class="ps-quit-card">
          <h2 id="ps-sub-title">Rest at the Citadel Gate?</h2>
          <p>Quick Save your active progress and dim the lantern, or cancel to stay on the Title Screen.</p>
          <div class="ps-quit-actions">
            <button type="button" class="ps-btn is-primary" data-ps-quit-confirm="1">Quick Save &amp; Rest</button>
            <button type="button" class="ps-btn" data-ps-sub-close="1">Cancel</button>
          </div>
        </div>
      `;
    }
  }

  function openCurtain() {
    try {
      const progress = liveSnapshot() || safeLoadAuto()?.payload;
      if (progress) saveAuto(progress);
      persistDifficulty(currentDifficultyId());
    } catch (_) {}
    activeSub = null;
    statusMsg = null;
    subpanel.hidden = true;
    subWrap.hidden = true;
    subpanel.classList.remove('is-quit');
    root.classList.remove('has-sub');
    curtainOpen = true;
    curtainOpenedAt = Date.now();
    curtain.hidden = false;
    playTone('tick');
  }

  function closeCurtain() {
    if (!curtainOpen) return;
    curtainOpen = false;
    curtain.hidden = true;
    refresh();
    applyFocusState(true);
    playTone('tick');
  }

  function openSub(name, { silent = false } = {}) {
    const key = SUB_ALIASES[String(name || '').toLowerCase()];
    if (!key) return;
    if (!isVisible()) show();
    if (key === 'curtain') {
      openCurtain();
      return;
    }
    curtainOpen = false;
    curtain.hidden = true;
    activeSub = key;
    statusMsg = null;
    renderSubpanel();
    subWrap.hidden = false;
    subpanel.hidden = false;
    root.classList.add('has-sub');
    if (!silent) playTone('tick');
    const firstFocusable = subpanel.querySelector('button:not(:disabled)');
    if (firstFocusable && typeof firstFocusable.focus === 'function') {
      firstFocusable.focus({ preventScroll: true });
    }
  }

  function closeSub({ silent = false } = {}) {
    if (curtainOpen) {
      closeCurtain();
      return;
    }
    if (!activeSub) return;
    activeSub = null;
    statusMsg = null;
    subpanel.hidden = true;
    subWrap.hidden = true;
    subpanel.classList.remove('is-quit');
    subpanel.textContent = '';
    root.classList.remove('has-sub');
    if (!silent) playTone('tick');
    applyFocusState(true);
  }

  function activateClassicMode(modeId) {
    playTone('correct', 1);
    host?.audio?.();
    const spec = CLASSIC_MODES.find(m => m.id === modeId);
    hide();
    if (!spec || modeId === 'lobby') return;
    if (modeId === 'run' && typeof host?.openRun === 'function') { host.openRun(); return; }
    if (modeId === 'camp' && typeof host?.openCamp === 'function') { host.openCamp(); return; }
    if (spec.btnId) {
      const btn = document.getElementById(spec.btnId);
      if (btn) btn.click();
    }
  }

  function activateMenuItem(actionId) {
    if (actionId === 'continue') {
      const target = getContinueTarget();
      if (!target) return;
      playTone('correct', 1);
      launchDungeon(target);
      return;
    }
    if (actionId === 'new') { playTone('correct', 1); openSub('new', { silent: true }); return; }
    if (actionId === 'save') { playTone('correct', 1); openSub('save', { silent: true }); return; }
    if (actionId === 'load') { playTone('correct', 1); openSub('load', { silent: true }); return; }
    if (actionId === 'settings') { playTone('correct', 1); openSub('settings', { silent: true }); return; }
    if (actionId === 'quit') {
      if (IS_DLC) { exitToBaseGame(); return; }
      playTone('correct', 1);
      openSub('quit', { silent: true });
    }
  }

  function show() {
    curtainOpen = false;
    curtain.hidden = true;
    activeSub = null;
    statusMsg = null;
    subpanel.hidden = true;
    subWrap.hidden = true;
    subpanel.classList.remove('is-quit');
    root.classList.remove('has-sub');

    root.hidden = false;
    document.body.classList.add('run-open', 'ps-menu-open');
    const app = document.getElementById('app-root');
    if (app) {
      app.inert = true;
      app.setAttribute('aria-hidden', 'true');
    }
    syncReturnButton(false);

    const canContinue = safeHasAnySave();
    focusedIndex = canContinue ? 0 : 1;
    refresh();
    applyFocusState(true);
    startStars();
  }

  function hide({ keepRunOpen = false } = {}) {
    curtainOpen = false;
    curtain.hidden = true;
    activeSub = null;
    statusMsg = null;
    subpanel.hidden = true;
    subWrap.hidden = true;
    subpanel.classList.remove('is-quit');
    root.classList.remove('has-sub');
    root.hidden = true;
    stopStars();
    document.body.classList.remove('ps-menu-open');

    const keepOverlay = keepRunOpen || otherOverlayActive();
    if (!keepOverlay) {
      document.body.classList.remove('run-open');
      const app = document.getElementById('app-root');
      if (app) {
        app.inert = false;
        app.removeAttribute('aria-hidden');
      }
    }
    syncReturnButton(true);
  }

  if (dlcExitBtn) {
    dlcExitBtn.addEventListener('click', () => exitToBaseGame());
  }

  // Mouse hover & click on the 6 main menu items
  itemBtns.forEach((btn, idx) => {
    btn.addEventListener('pointerenter', () => {
      if (!isVisible() || activeSub || curtainOpen) return;
      if (focusedIndex !== idx) {
        selectIndex(idx, { focusDom: false, silent: isItemDisabled(idx) });
      }
    });
    btn.addEventListener('focus', () => {
      if (!isVisible() || activeSub || curtainOpen) return;
      if (focusedIndex !== idx) {
        focusedIndex = idx;
        applyFocusState(false);
      }
    });
    btn.addEventListener('click', () => {
      if (isItemDisabled(idx)) return;
      if (!(IS_DLC && btn.dataset.psAction === 'quit')) host?.audio?.();
      selectIndex(idx, { focusDom: false, silent: true });
      activateMenuItem(btn.dataset.psAction);
    });
  });

  // Backdrop click closes open subpanel
  subWrap.addEventListener('click', (e) => {
    if (e.target === subWrap) closeSub();
  });

  // Delegated click handler inside .ps-subpanel
  subpanel.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-ps-sub-close]');
    if (closeBtn) { closeSub(); return; }

    const diffStart = e.target.closest('[data-ps-start-diff]');
    if (diffStart) {
      const id = diffStart.dataset.psStartDiff;
      persistDifficulty(id);
      playTone('correct', 1);
      refresh();
      launchDungeon({ difficulty: id });
      return;
    }

    const saveBtn = e.target.closest('[data-ps-save-slot]');
    if (saveBtn) {
      const slotId = Number(saveBtn.dataset.psSaveSlot);
      const slotNum = saveBtn.dataset.psSlotNum || (slotId + 1);
      const snapshot = buildActiveSnapshot();
      let stored = false;
      try { stored = !!snapshot && saveToSlot(slotId, snapshot) === true; } catch (_) { /* counts as not stored */ }
      // 29.12.2026 — false from saveToSlot means the browser refused: slots.js then holds the card only while the page is open.
      if (stored) statusMsg = { text: `Saved expedition to Memory Card Slot ${slotNum}.`, tone: 'ok' };
      else if (snapshot && safeLoadSlot(slotId)) statusMsg = { text: `This browser refused to store Slot ${slotNum}. It lasts only until you close this page.`, tone: 'warn' };
      else statusMsg = { text: `Could not save to Slot ${slotNum}.`, tone: 'warn' };
      playTone(stored ? 'correct' : 'tick', 1);
      refresh();
      return;
    }

    const delBtn = e.target.closest('[data-ps-delete-slot]');
    if (delBtn) {
      e.stopPropagation();
      const slotId = Number(delBtn.dataset.psDeleteSlot);
      const slotNum = delBtn.dataset.psSlotNum || (slotId + 1);
      try {
        if (typeof deleteSlot === 'function') deleteSlot(slotId);
        playTone('tick');
        statusMsg = { text: `Cleared Memory Card Slot ${slotNum}.`, tone: 'ok' };
        refresh();
      } catch (_) {
        statusMsg = { text: `Could not clear Slot ${slotNum}.`, tone: 'warn' };
        renderSubpanel();
      }
      return;
    }

    const loadCard = e.target.closest('[data-ps-load-slot], [data-ps-load-card]');
    if (loadCard && activeSub === 'load') {
      const rawId = loadCard.dataset.psLoadSlot ?? loadCard.dataset.psLoadCard;
      const slotId = Number(rawId);
      const loaded = safeLoadSlot(slotId);
      if (!loaded) return;
      playTone('correct', 1);
      persistDifficulty(loaded.meta.difficulty);
      emitDlcStatus('dlc-status');
      launchDungeon({
        difficulty: loaded.meta.difficulty,
        savedRun: loaded.payload,
        slotIndex: slotId,
      });
      return;
    }

    const toggleBtn = e.target.closest('[data-ps-toggle]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.psToggle;
      let nextVal = false;
      if (typeof host?.toggle === 'function') {
        nextVal = !!host.toggle(key);
      } else if (host?.config) {
        host.config[key] = !host.config[key];
        nextVal = !!host.config[key];
        if (key === 'voice' && !nextVal) host?.hush?.();
      }
      if (key === 'sound' && nextVal) playTone('tick');
      else if (key !== 'sound') playTone('tick');
      renderSubpanel();
      return;
    }

    const defaultDiffBtn = e.target.closest('[data-ps-default-diff]');
    if (defaultDiffBtn) {
      const id = defaultDiffBtn.dataset.psDefaultDiff;
      persistDifficulty(id);
      playTone('tick');
      refresh();
      return;
    }

    const classicBtn = e.target.closest('[data-ps-classic]');
    if (classicBtn) {
      activateClassicMode(classicBtn.dataset.psClassic);
      return;
    }

    const quitConfirm = e.target.closest('[data-ps-quit-confirm]');
    if (quitConfirm) {
      openCurtain();
    }
  });

  // Farewell curtain interactions (stop propagation on portal link so it navigates cleanly)
  const portalLink = curtain.querySelector('.ps-portal-link');
  if (portalLink) {
    portalLink.addEventListener('click', (e) => e.stopPropagation());
  }
  curtain.addEventListener('click', () => {
    if (Date.now() - curtainOpenedAt < 180) return;
    closeCurtain();
  });

  // Capture-phase console keyboard navigation
  function onKeyDown(e) {
    if (!isVisible()) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;

    if (curtainOpen) {
      if (Date.now() - curtainOpenedAt < 180) return;
      e.preventDefault();
      e.stopPropagation();
      closeCurtain();
      return;
    }

    const k = e.key;
    const low = k.toLowerCase();

    if (activeSub) {
      if (k === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeSub();
        return;
      }
      if (k === 'ArrowDown' || k === 'ArrowRight' || low === 's' || low === 'd' || k === 'ArrowUp' || k === 'ArrowLeft' || low === 'w' || low === 'a') {
        const focusables = Array.from(subpanel.querySelectorAll('button:not(:disabled)'));
        if (focusables.length) {
          e.preventDefault();
          e.stopPropagation();
          const curIdx = focusables.indexOf(document.activeElement);
          const dir = (k === 'ArrowDown' || k === 'ArrowRight' || low === 's' || low === 'd') ? 1 : -1;
          const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + focusables.length) % focusables.length;
          focusables[nextIdx].focus({ preventScroll: true });
          playTone('tick');
        }
        return;
      }
      if (k !== 'Tab') e.stopPropagation();
      return;
    }

    // Main Title Screen keyboard controls
    if (k === 'ArrowDown' || low === 's') {
      e.preventDefault();
      e.stopPropagation();
      moveFocus(1);
      return;
    }
    if (k === 'ArrowUp' || low === 'w') {
      e.preventDefault();
      e.stopPropagation();
      moveFocus(-1);
      return;
    }
    if (k === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      const first = isItemDisabled(0) ? 1 : 0;
      selectIndex(first, { focusDom: true, silent: false });
      return;
    }
    if (k === 'End') {
      e.preventDefault();
      e.stopPropagation();
      selectIndex(itemBtns.length - 1, { focusDom: true, silent: false });
      return;
    }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (!isItemDisabled(focusedIndex)) {
        const chosenId = MENU_ITEMS[focusedIndex].id;
        if (!(IS_DLC && chosenId === 'quit')) host?.audio?.();
        activateMenuItem(chosenId);
      }
      return;
    }
    if (k === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Shield Classic Lobby shortcuts (like '?') while the Title Screen is active
    if (k !== 'Tab') {
      e.stopPropagation();
    }
  }

  function applyDlcSync(data) {
    if (!data || typeof data !== 'object') return;
    if (typeof data.difficulty === 'string' && data.difficulty) {
      persistDifficulty(data.difficulty);
    }
    const sound = data.sound;
    if (sound && typeof sound === 'object' && host?.config) {
      if (typeof sound.effects === 'boolean' && Boolean(host.config.sound) !== sound.effects) {
        if (typeof host.toggle === 'function') host.toggle('sound');
        else host.config.sound = sound.effects;
      }
      if (typeof sound.voice === 'boolean' && Boolean(host.config.voice) !== sound.voice) {
        if (typeof host.toggle === 'function') host.toggle('voice');
        else {
          host.config.voice = sound.voice;
          if (!sound.voice) host?.hush?.();
        }
      }
    }
    refresh();
  }

  function handleDlcCommand(action) {
    const act = String(action || '').toLowerCase();
    if (act === 'continue') {
      if (window.__towerDungeon) return;
      const target = getContinueTarget();
      if (target) launchDungeon(target);
      else show();
      return;
    }
    if (act === 'new') {
      if (window.__towerDungeon) {
        try { window.__towerDungeon.close(); } catch (_) {}
      }
      if (!isVisible()) show();
      openSub('new', { silent: true });
      return;
    }
    if (act === 'title') {
      if (window.__towerDungeon) {
        try { window.__towerDungeon.close(); } catch (_) {}
      }
      show();
      closeSub({ silent: true });
    }
  }

  if (IS_DLC) {
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'dlc-sync') {
        applyDlcSync(e.data);
      } else if (e.data.type === 'dlc-command') {
        handleDlcCommand(e.data.action);
      }
    });
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', () => { if (isVisible()) drawStars(performance.now(), 0); });

  const api = { show, hide, openSub, closeSub, isVisible, refresh, emitDlcStatus, exitDlc: exitToBaseGame };
  activeInstance = api;
  window.__psMenu = { show, hide, openSub, closeSub, selectIndex, refresh, isVisible, emitDlcStatus, exitDlc: exitToBaseGame };

  show();
  mounted = true;
  emitDlcStatus('dlc-ready');

  const launchParam = new URLSearchParams(location.search).get('launch');
  if (launchParam) {
    handleDlcCommand(launchParam);
  }
  return api;
}
