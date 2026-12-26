// Island Cove: a cozy interactive 2D village for each IELTS island — stateful garden, zone mini-games, roaming NPCs and a Lighthouse finale.
import { fill, isLit, litOn } from './rules.js';
import {
  CROPS, GRID_COLS, GRID_ROWS, MAX_ENERGY, MAX_READINESS, FORGE_OIL_COST,
  WORLD_BOUNDS, COVE_STARS, DAILY_QUESTS, stepWalker,
  CoveState, CargoGame, ForgeGame, BeaconFlight,
} from './cove-rules.js';
import { NPCS, NpcConversation } from './npc.js';
import { hasVoice } from './voice.js';
import { el, esc, openSheet, cover, SPEAKER, LANTERN } from './dom.js';

const W = 960, H = 640;
let coveBgImg = null, coveBgReady = false;
function ensureCoveBg() {
  if (coveBgImg) return;
  coveBgImg = new Image();
  coveBgImg.decoding = 'async';
  coveBgImg.onload = () => { coveBgReady = true; };
  coveBgImg.src = 'art/cove-bg.jpg';
}
const PAINTED_LAMPS = [
  { x: 728, y: 112, r: 72, color: '255,216,107' },
  { x: 300, y: 404, r: 52, color: '255,209,102' },
  { x: 672, y: 406, r: 50, color: '255,209,102' },
  { x: 744, y: 444, r: 46, color: '255,209,102' },
  { x: 348, y: 236, r: 44, color: '255,216,107' },
  { x: 612, y: 236, r: 44, color: '255,216,107' },
  { x: 348, y: 410, r: 44, color: '255,216,107' },
  { x: 612, y: 410, r: 44, color: '255,216,107' },
];
const ISLAND_THEMES = {
  education:   { tint: 'rgba(255,216,130,.08)', mote: '#ffe38f', leaf: false, tag: 'Library breeze' },
  environment: { tint: 'rgba(84,196,120,.11)',  mote: '#86efac', leaf: true,  tag: 'Emerald grove' },
  technology:  { tint: 'rgba(76,201,255,.11)',  mote: '#7dd3fc', leaf: false, tag: 'Signal glow' },
  work:        { tint: 'rgba(245,168,66,.10)',  mote: '#fbbf24', leaf: false, tag: 'Harbour foundry' },
  health:      { tint: 'rgba(94,230,168,.10)',  mote: '#a7f3d0', leaf: true,  tag: 'Sea mist' },
  cities:      { tint: 'rgba(167,139,250,.10)', mote: '#fde68a', leaf: false, tag: 'Skyline dusk' },
  travel:      { tint: 'rgba(251,146,114,.12)', mote: '#fed7aa', leaf: false, tag: 'Tradewind sunset' },
  media:       { tint: 'rgba(250,204,21,.09)',  mote: '#f9a8d4', leaf: false, tag: 'Broadcast twilight' },
};
const BLOSSOM_CLUSTERS = [
  { x: 332, y: 256, c: '#ffd86b' }, { x: 628, y: 256, c: '#f79aa1' },
  { x: 332, y: 392, c: '#9be7c4' }, { x: 628, y: 392, c: '#ffd86b' },
  { x: 422, y: 212, c: '#ffffff' }, { x: 538, y: 212, c: '#f79aa1' },
  { x: 416, y: 432, c: '#ffd86b' }, { x: 544, y: 432, c: '#9be7c4' },
];
const AMBIENT_QUIPS = {
  barnaby: [
    '“Conduct research”, never “make a research”.',
    'Light 20 lanterns and this beacon shines forever.',
    'Keep an eye on prepositions — “apply for”, not “to”!',
  ],
  pip: [
    'Trade secret: “pose a threat”, never “do a threat”!',
    'Fresh Band 9 Orchids fetch triple lantern oil!',
    'Fancy a Duel? Try the Arena on the chart!',
  ],
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => Math.round(a + (b - a) * clamp(t, 0, 1));
const lerpHex = (c1, c2, t) => {
  const a = [parseInt(c1.slice(1, 3), 16), parseInt(c1.slice(3, 5), 16), parseInt(c1.slice(5, 7), 16)];
  const b = [parseInt(c2.slice(1, 3), 16), parseInt(c2.slice(3, 5), 16), parseInt(c2.slice(5, 7), 16)];
  return `rgb(${mix(a[0], b[0], t)},${mix(a[1], b[1], t)},${mix(a[2], b[2], t)})`;
};

const LAMP_POSTS = [
  { x: 280, y: 235 }, { x: 680, y: 235 },
  { x: 280, y: 415 }, { x: 680, y: 415 },
  { x: 480, y: 175 }, { x: 480, y: 468 },
];

const TREES = [
  { x: 102, y: 256, s: 1.0 }, { x: 96, y: 388, s: 0.9 }, { x: 862, y: 262, s: 1.05 },
  { x: 866, y: 392, s: 0.92 }, { x: 318, y: 112, s: 0.85 }, { x: 642, y: 112, s: 0.88 },
  { x: 322, y: 534, s: 0.9 }, { x: 644, y: 534, s: 0.85 },
];

const MOOD_FACE = mood => {
  const eyes = mood === 'excited'
    ? `<path d="M16 24l2-3 2 3-3-2h4zM28 24l2-3 2 3-3-2h4z" fill="#ffd86b" stroke="#142238" stroke-width=".7"/>`
    : mood === 'proud'
      ? `<path d="M16.5 24q2.5-3 5 0M26.5 24q2.5-3 5 0" fill="none" stroke="#142238" stroke-width="2" stroke-linecap="round"/>`
      : mood === 'oops'
        ? `<circle cx="19" cy="24" r="2.3" fill="#142238"/><circle cx="29" cy="24" r="2.3" fill="#142238"/><path d="M16 20l4 1.5M32 20l-4 1.5" stroke="#142238" stroke-width="1.4" stroke-linecap="round"/>`
        : `<circle cx="19" cy="24" r="1.9" fill="#142238"/><circle cx="29" cy="24" r="1.9" fill="#142238"/>`;
  const mouth = mood === 'excited' || mood === 'proud'
    ? `<path d="M18 29q6 6.5 12 0z" fill="#bc2130"/>`
    : mood === 'happy'
      ? `<path d="M19 29.5q5 4.5 10 0" fill="none" stroke="#142238" stroke-width="2" stroke-linecap="round"/>`
      : mood === 'oops'
        ? `<circle cx="24" cy="31.5" r="2.4" fill="#142238"/>`
        : mood === 'thinking'
          ? `<path d="M20 31h7" stroke="#142238" stroke-width="2" stroke-linecap="round"/>`
          : `<path d="M20 30.5q4 2.2 8 0" fill="none" stroke="#142238" stroke-width="1.8" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#142238"/><circle cx="24" cy="26" r="11.5" fill="#f6d5b4"/><path d="M12 18h24l-2-6H14z" fill="#fff"/><rect x="11" y="16" width="26" height="3.2" rx="1.5" fill="#bc2130"/>${eyes}${mouth}</svg>`;
};

function drawStarShape(ctx, x, y, outer, inner, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

const ZONES = [
  { id: 'pier', name: 'Pier Dock', action: 'Cargo Catch', x: 226, y: 120, r: 96, color: '#2b6b84', badge: 'E' },
  { id: 'lighthouse', name: 'Grand Lighthouse', action: 'Beacon Flight', x: 728, y: 146, r: 98, color: '#bc2130', badge: 'E' },
  { id: 'kettle', name: 'Harbour Kettle', action: 'Rest & Listen', x: 232, y: 412, r: 94, color: '#28734a', badge: 'E' },
  { id: 'workshop', name: 'Lantern Workshop', action: 'Lantern Forge', x: 718, y: 424, r: 96, color: '#b87414', badge: 'E' },
];

const GARDEN = { x: 362, y: 244, w: 236, h: 160, pad: 7 };
function tileRect(index) {
  const col = index % GRID_COLS, row = Math.floor(index / GRID_COLS);
  const cw = (GARDEN.w - GARDEN.pad * (GRID_COLS + 1)) / GRID_COLS;
  const ch = (GARDEN.h - GARDEN.pad * (GRID_ROWS + 1)) / GRID_ROWS;
  return {
    x: GARDEN.x + GARDEN.pad + col * (cw + GARDEN.pad),
    y: GARDEN.y + GARDEN.pad + row * (ch + GARDEN.pad),
    w: cw, h: ch,
  };
}
function tileAt(x, y) {
  for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
    const r = tileRect(i);
    if (x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4) return i;
  }
  return -1;
}

const PORTRAIT = id => `<img class="npc-face" src="art/npc-${id === 'barnaby' ? 'barnaby' : 'pip'}.jpg" alt="" width="56" height="56" decoding="async">`;

export function openCove(host, island) {
  ensureCoveBg();
  const { save, sound, voice } = host;
  const state = new CoveState(island.id, save.cove);
  const islandLit = litOn(save, island);
  const theme = ISLAND_THEMES[island.id] || ISLAND_THEMES.education;
  if (islandLit === 20) state.addReadiness(MAX_READINESS);

  const root = el(`<div class="cove" lang="en">
    <div class="cloud-veil" aria-hidden="true"><i class="cloud-l"></i><i class="cloud-r"></i></div>
    <canvas aria-label="${esc(island.name)} Cove map"></canvas>
    <div class="cove-hud">
      <button type="button" class="round" data-leave aria-label="Back to the chart"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="cove-title"><b>${esc(island.name)} Cove</b><span>${islandLit}/20 lanterns · ${esc(theme.tag)}</span></div>
      <div class="cove-bars" aria-label="Cove status">
        <div class="cbar"><span>Energy</span><i><b data-bar="energy"></b></i><em data-val="energy"></em></div>
        <div class="cbar"><span>Readiness</span><i><b data-bar="ready"></b></i><em data-val="ready"></em></div>
        <div class="cbar is-pill"><span>Oil</span><strong data-val="oil"></strong><span>Blooms</span><strong data-val="blooms"></strong><span class="cbar-star" aria-label="Golden stars">★</span><strong data-val="stars"></strong></div>
        <button type="button" class="cbar is-quest" data-quests aria-label="Daily quests">Quests <strong data-val="quests">0/3</strong></button>
      </div>
      <button type="button" class="cove-sail-btn" data-sail>Set sail</button>
    </div>
    <div class="cove-toast" role="status" aria-live="polite" hidden></div>
    <div class="cove-mood" aria-live="polite"><span data-face>${MOOD_FACE('neutral')}</span><small data-mood-text>Golden dusk</small></div>
    <button type="button" class="cove-radar" data-radar aria-label="Cove minimap showing landmarks and stars"><canvas width="112" height="112"></canvas></button>
    <div class="cove-dock">
      <div class="cove-seeds" role="group" aria-label="Garden seeds">
        ${CROPS.map((c, i) => `<button type="button" data-crop="${i}" aria-pressed="${i === 0}"><kbd>${c.key}</kbd><i style="background:${c.bloom}"></i><span>${esc(c.name)}</span></button>`).join('')}
      </div>
      <div class="cove-actions">
        <button type="button" class="cove-act is-primary" data-do="primary" hidden></button>
        <button type="button" class="cove-act is-talk" data-do="talk" hidden></button>
      </div>
      <p class="cove-keys">Move: WASD / Arrows or tap map · Garden: Space · Zone: E · Talk: T · Quests: Q</p>
    </div>
  </div>`);

  const $ = q => root.querySelector(q);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const radarCanvas = $('[data-radar] canvas'), rctx = radarCanvas.getContext('2d');
  const stage = document.getElementById('stage');
  stage.hidden = false;
  stage.append(root);
  document.body.classList.add('at-sea');
  cover();

  const persist = (extra = {}) => {
    save.cove = state.exportTo(save.cove);
    for (const [k, v] of Object.entries(extra)) save.cove[k] = (save.cove[k] || 0) + v;
    save.here = island.id;
    host.keep();
  };
  persist();

  if (sound && sound.start) { sound.start(); sound.energy(0.24); }
  if (!reduced()) setTimeout(() => root.querySelector('.cloud-veil')?.classList.add('is-open'), 40);
  else root.querySelector('.cloud-veil')?.remove();

  // ---------- world actors ----------
  const player = { x: 480, y: 455, vx: 0, vy: 0, face: 1, step: 0, dustDist: 0, target: null, pending: null };
  const npcs = [
    { id: 'barnaby', x: 644, y: 274, homeX: 644, homeY: 274, dir: 1, t: 0, bubble: 2.5, line: 0 },
    { id: 'pip', x: 295, y: 315, homeX: 285, homeY: 325, dir: -1, t: 1.8, bubble: 4.5, line: 0 },
  ];
  const flowers = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.39996, rad = 190 + (i % 4) * 58;
    const x = clamp(480 + Math.cos(a) * rad * 1.45, 76, W - 76);
    const y = clamp(320 + Math.sin(a) * rad * 0.92, 95, H - 76);
    return { x, y, phase: i * 0.7, color: ['#ffd86b', '#f79aa1', '#ffffff', '#9be7c4'][i % 4] };
  }).filter(f => tileAt(f.x, f.y) < 0 && !ZONES.some(z => dist(f.x, f.y, z.x, z.y) < 76));

  const sparks = [];
  const MAX_DUST = 24, dustPuffs = [];
  const MAX_RIPPLES = 8, tapRipples = [];
  const MAX_FLOATERS = 20, floaters = [];
  const motes = Array.from({ length: 18 }, (_, i) => ({
    x: 90 + (i * 173) % (W - 180), y: 90 + (i * 97) % (H - 180),
    vx: 7 + (i % 4) * 3.5, phase: i * 1.1, r: 2 + (i % 3) * 0.9,
  }));
  const gulls = [
    { x: 140, y: 82, sp: 24, phase: 0 },
    { x: 520, y: 54, sp: 19, phase: 2.1 },
    { x: 780, y: 572, sp: 22, phase: 4.2 },
  ];
  const addSparks = (x, y, color, count = 14) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 28 + Math.random() * 68;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24, life: 0.75, max: 0.75, color });
    }
  };
  const addDust = (x, y, vx, vy, onGrass) => {
    if (dustPuffs.length >= MAX_DUST) dustPuffs.shift();
    dustPuffs.push({ x, y, vx, vy, r: 2.2 + Math.random() * 1.5, life: 0.46, max: 0.46, onGrass });
  };
  const addTapRipple = (x, y) => {
    if (tapRipples.length >= MAX_RIPPLES) tapRipples.shift();
    tapRipples.push({ x, y, life: 0.72, max: 0.72 });
  };
  const addFloater = (x, y, text, { color = '#ffd86b', delay = 0, dy = 0 } = {}) => {
    if (floaters.length >= MAX_FLOATERS) floaters.shift();
    floaters.push({
      x: clamp(x, 82, W - 82),
      y: clamp(y + dy, 58, H - 46),
      text,
      color,
      life: 1.38,
      max: 1.38,
      delay,
      vy: -32,
    });
  };

  let toastTimer = 0;
  function toast(msg) {
    const box = $('.cove-toast');
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 3400);
  }

  let moodName = 'neutral', moodHold = 0;
  function setMood(next, caption = '', hold = 2.6) {
    moodName = next;
    moodHold = hold;
    $('[data-face]').innerHTML = MOOD_FACE(next);
    if (caption) $('[data-mood-text]').textContent = caption;
  }

  let modal = null, modalTick = null, modalKey = null;
  let done = false, raf = 0, last = 0, time = 0, visualNight = state.nightFactor;
  const held = new Set();

  function updateHud() {
    $('[data-bar="energy"]').style.width = `${state.energy}%`;
    $('[data-val="energy"]').textContent = `${state.energy}%`;
    $('[data-bar="ready"]').style.width = `${state.readiness}%`;
    $('[data-val="ready"]').textContent = state.beaconLit ? 'Lit' : `${state.readiness}%`;
    $('[data-val="oil"]').textContent = state.oil;
    $('[data-val="blooms"]').textContent = state.blooms;
    $('[data-val="stars"]').textContent = `${state.starCount}/${COVE_STARS.length}`;
    const qBtn = $('[data-quests]');
    if (qBtn) {
      $('[data-val="quests"]').textContent = `${state.questsDone}/${DAILY_QUESTS.length}`;
      qBtn.classList.toggle('is-done', state.daily.claimed);
    }
    if (moodHold <= 0) {
      const skyLabel = state.starCollector ? '★ Star Collector' : state.nightFactor >= 0.72 ? 'Lantern night' : state.nightFactor >= 0.35 ? 'Twilight glow' : 'Golden dusk';
      const baseMood = state.energy < 20 ? 'oops' : state.canFlyBeacon ? 'proud' : 'neutral';
      if (baseMood !== moodName) { moodName = baseMood; $('[data-face]').innerHTML = MOOD_FACE(baseMood); }
      $('[data-mood-text]').textContent = state.energy < 20 ? 'Need tea!' : skyLabel;
    }
    if (sound && sound.energy && !modal) sound.energy(0.22 + state.nightFactor * 0.28);
    root.querySelectorAll('[data-crop]').forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.selectedCrop)));
  }

  function nearby() {
    const nearZone = ZONES.find(z => dist(player.x, player.y, z.x, z.y) < z.r);
    const nearNpc = npcs.find(n => dist(player.x, player.y, n.x, n.y) < 88);
    let nearTile = tileAt(player.x, player.y);
    if (nearTile < 0) {
      let best = -1, bestD = 58;
      for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
        const r = tileRect(i), d = dist(player.x, player.y, r.x + r.w / 2, r.y + r.h / 2);
        if (d < bestD) { bestD = d; best = i; }
      }
      nearTile = best;
    }
    return { nearZone, nearNpc, nearTile };
  }

  function updateActionButtons() {
    const { nearZone, nearNpc, nearTile } = nearby();
    const pri = $('[data-do="primary"]'), talk = $('[data-do="talk"]');
    if (nearZone) {
      const locked = nearZone.id === 'lighthouse' && !state.canFlyBeacon;
      pri.hidden = false;
      pri.textContent = locked
        ? `Lighthouse (${state.readiness}% ready)`
        : `${nearZone.action} (E)`;
      pri.dataset.kind = 'zone';
      pri.dataset.id = nearZone.id;
    } else if (nearTile >= 0) {
      const t = state.tiles[nearTile];
      pri.hidden = false;
      pri.textContent = t.stage === 'empty'
        ? `Plant ${CROPS[state.selectedCrop].name} (Space)`
        : t.stage === 'ready' ? 'Harvest bloom (Space)' : 'Growing…';
      pri.dataset.kind = 'tile';
      pri.dataset.id = String(nearTile);
    } else {
      pri.hidden = true;
    }
    if (nearNpc) {
      talk.hidden = false;
      talk.textContent = `Talk to ${NPCS[nearNpc.id].name} (T)`;
      talk.dataset.npc = nearNpc.id;
    } else {
      talk.hidden = true;
    }
  }

  function noteQuest(kind) {
    const q = state.recordQuest(kind);
    if (q.completedAll) {
      if (sound.bell) sound.bell();
      setMood('proud', `★ Daily Seal (${q.streak}d)!`, 3.8);
      addFloater(player.x, player.y - 34, '★ Daily seal!', { color: '#ffd86b' });
      addFloater(player.x, player.y - 34, '+3 oil · +25% ready', { color: '#86efac', delay: 0.18, dy: -18 });
      toast(`★ All 3 Daily Quests complete! +3 Oil, +25% Readiness · Streak: ${q.streak}`);
    }
  }

  function openQuestBoard() {
    const box = el(`<div class="quest-sheet">
      <h2>Daily Cove Quests</h2>
      <p class="means">Complete all 3 tasks today for a <b>Golden Seal</b> (+3 lantern oil, +25% readiness).${state.dailyStreak ? ` Current streak: <b>${state.dailyStreak} day${state.dailyStreak === 1 ? '' : 's'}</b>.` : ''}</p>
      <ul class="quest-list">${DAILY_QUESTS.map(q => {
        const cur = state.daily.progress[q.id] || 0, doneQ = cur >= q.goal;
        return `<li class="${doneQ ? 'is-done' : ''}"><span>${doneQ ? '✓' : '○'} ${esc(q.label)}</span><b>${cur}/${q.goal}</b></li>`;
      }).join('')}</ul>
      ${state.daily.claimed ? '<p class="star-badge">★ Today’s Golden Seal claimed!</p>' : ''}
      <div class="row"><button type="button" class="main" data-first data-close>Back to the cove</button></div>
    </div>`);
    box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
    showModal(box, { label: 'Daily Cove Quests', wide: false });
  }

  // ---------- garden interaction (SPACE) ----------
  function doGarden(tileIndex = nearby().nearTile) {
    if (tileIndex < 0) { toast('Walk to the central Lantern Garden to plant or harvest.'); return; }
    const res = state.interactTile(tileIndex);
    const r = tileRect(tileIndex), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (!res.ok) {
      if (res.reason === 'tired') toast('Low energy — rest at the Harbour Kettle (bottom-left) to brew tea.');
      else if (res.reason === 'growing') toast(`Still growing… ready in ${Math.ceil(res.left)}s.`);
      return;
    }
    if (res.action === 'plant') {
      sound.tap();
      setMood('thinking', 'Growing…', 1.6);
      addSparks(cx, cy, res.crop.color, 10);
      addFloater(cx, cy - 10, 'Planted!', { color: '#fff3d1' });
      toast(`Planted ${res.crop.name}. Watch it bloom!`);
    } else {
      sound.coin(1);
      setMood('happy', 'Fresh bloom!', 2.4);
      addSparks(cx, cy, res.crop.bloom, 20);
      addFloater(cx, cy - 12, `+${res.oil} oil`, { color: '#ffd86b' });
      addFloater(cx, cy - 12, '+6% ready', { color: '#86efac', delay: 0.16, dy: -17 });
      toast(`Harvested ${res.crop.name}: +${res.oil} oil, +1 bloom, +6% readiness!`);
      noteQuest('harvest');
    }
    persist();
    updateHud();
  }

  // ---------- open a modal safely (clears movement keys so nothing sticks) ----------
  function showModal(node, { label, wide = true, tick = null, onKey = null, onClose = null } = {}) {
    held.clear();
    player.target = null;
    modalTick = tick;
    modalKey = onKey;
    modal = openSheet(node, {
      label,
      wide,
      onClose: () => {
        modal = null; modalTick = null; modalKey = null;
        voice.hush();
        updateHud();
        if (onClose) onClose();
      },
    });
  }

  // ---------- Zone 1: Pier Cargo Catch ----------
  function openCargo() {
    if (!state.spendEnergy(14)) { toast('You need 14% energy for Cargo Catch. Rest at the Harbour Kettle first.'); return; }
    persist(); updateHud();
    const game = new CargoGame(island.items, { rounds: 5 });
    const box = el(`<div class="mini-game">
      <div class="mini-head"><h2>Pier Cargo Catch</h2><span class="mini-stat" data-stat>Wave 1/5 · 0 pts</span></div>
      <p class="mini-prompt" data-prompt></p>
      <div class="mini-canvas-wrap"><canvas class="mini-canvas" width="540" height="270"></canvas></div>
      <div class="mini-lanes" role="group" aria-label="Boat lane">${[0, 1, 2].map(i => `<button type="button" data-lane="${i}">Lane ${i + 1}</button>`).join('')}</div>
      <p class="mini-feedback" data-fb role="status">Steer with ← → or tap a lane to catch the right crate.</p>
    </div>`);
    const mc = box.querySelector('canvas'), mctx = mc.getContext('2d');
    const promptEl = box.querySelector('[data-prompt]'), statEl = box.querySelector('[data-stat]'), fbEl = box.querySelector('[data-fb]');
    const laneBtns = [...box.querySelectorAll('[data-lane]')];
    let pauseTimer = 0, lastRes = null, finished = false, cargoReward = null;

    function syncWave() {
      const w = game.wave;
      if (!w) return finishCargo();
      statEl.textContent = `Wave ${w.round}/${w.total} · ${game.score} pts`;
      promptEl.innerHTML = w.kind === 'sentence'
        ? esc(w.prompt).replace('___', '<span class="mini-gap">___</span>')
        : `Catch the <b>correct form</b>: ${esc(w.prompt)}`;
      laneBtns.forEach((b, i) => {
        b.textContent = w.crates[i].text;
        b.classList.toggle('is-active', game.lane === i);
      });
    }

    function finishCargo() {
      if (finished) return;
      finished = true;
      const gainReady = 12 + game.caught * 4;
      const gainOil = game.caught >= 3 ? 2 : 1;
      cargoReward = { oil: gainOil, ready: gainReady };
      state.addReadiness(gainReady);
      state.oil += gainOil;
      noteQuest('zone');
      persist({ catches: 1 });
      sound.right(game.caught >= 4 ? 3 : 1);
      box.innerHTML = `<div class="mini-done"><h2>Cargo haul complete</h2>
        <p class="means">Caught <b>${game.caught} of ${game.pool.length}</b> IELTS crates · ${game.score} points.</p>
        <p class="mini-reward">+${gainOil} lantern oil · +${gainReady}% cove readiness</p>
        <button type="button" class="main" data-first data-close>Back to the cove</button></div>`;
      box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
    }

    function onResolve(res) {
      lastRes = res;
      pauseTimer = 1.25;
      if (res.ok) {
        sound.right(game.streak);
        fbEl.className = 'mini-feedback is-good';
        fbEl.textContent = `Caught “${res.right}”!`;
        const spoken = res.kind === 'sentence' ? fill(res.item.s, res.item.p) : res.item.p;
        if (hasVoice(spoken)) voice.say(spoken);
      } else {
        sound.miss();
        fbEl.className = 'mini-feedback is-bad';
        fbEl.textContent = `Missed — caught “${res.chosen}”, wanted “${res.right}”.`;
      }
      if (game.over) setTimeout(finishCargo, 1150);
    }

    laneBtns.forEach((b, i) => b.addEventListener('click', () => {
      if (pauseTimer > 0 || finished) return;
      game.setLane(i);
      sound.tap();
      laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === i));
    }));

    function drawCargo(dt) {
      if (finished) return;
      if (pauseTimer > 0) {
        pauseTimer -= dt;
        if (pauseTimer <= 0 && !game.over) {
          game.nextWave();
          lastRes = null;
          fbEl.className = 'mini-feedback';
          fbEl.textContent = 'Steer to catch the right IELTS crate.';
          syncWave();
        }
      } else {
        const res = game.step(dt);
        if (res) onResolve(res);
      }
      // Render water, 3 channels, drifting crates, boat
      mctx.clearRect(0, 0, mc.width, mc.height);
      const grad = mctx.createLinearGradient(0, 0, 0, mc.height);
      grad.addColorStop(0, '#a8d5e5'); grad.addColorStop(1, '#2b6b84');
      mctx.fillStyle = grad; mctx.fillRect(0, 0, mc.width, mc.height);
      for (let i = 1; i < 3; i++) {
        mctx.strokeStyle = 'rgba(255,255,255,.35)'; mctx.setLineDash([6, 6]);
        mctx.beginPath(); mctx.moveTo(i * 180, 0); mctx.lineTo(i * 180, mc.height); mctx.stroke();
      }
      mctx.setLineDash([]);
      if (game.wave) {
        const cy = 28 + game.wave.y * 172;
        for (const c of game.wave.crates) {
          const cx = c.lane * 180 + 90;
          mctx.fillStyle = lastRes ? (c.right ? '#28734a' : c.lane === game.lane ? '#bc2130' : '#f0dfb0') : '#f0dfb0';
          mctx.strokeStyle = '#142238'; mctx.lineWidth = 2;
          mctx.beginPath(); mctx.roundRect(cx - 76, cy - 22, 152, 44, 8); mctx.fill(); mctx.stroke();
          mctx.fillStyle = lastRes && (c.right || c.lane === game.lane) ? '#fff' : '#142238';
          mctx.font = '600 13px -apple-system, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
          const label = c.text.length > 21 ? c.text.slice(0, 20) + '…' : c.text;
          mctx.fillText(label, cx, cy);
        }
      }
      // Player boat at bottom
      const bx = game.lane * 180 + 90, by = 232;
      mctx.fillStyle = '#bc2130'; mctx.beginPath(); mctx.moveTo(bx - 30, by); mctx.lineTo(bx + 30, by); mctx.lineTo(bx + 20, by + 16); mctx.lineTo(bx - 20, by + 16); mctx.closePath(); mctx.fill();
      mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(bx, by - 22); mctx.lineTo(bx + 18, by - 2); mctx.lineTo(bx, by - 2); mctx.closePath(); mctx.fill();
    }

    syncWave();
    showModal(box, {
      label: 'Pier Cargo Catch',
      tick: drawCargo,
      onClose: () => {
        if (!cargoReward) return;
        addSparks(226, 120, '#ffd86b', 18);
        addFloater(226, 86, `+${cargoReward.oil} oil`, { color: '#ffd86b' });
        addFloater(226, 86, `+${cargoReward.ready}% ready`, { color: '#86efac', delay: 0.16, dy: -17 });
      },
      onKey: e => {
        if (pauseTimer > 0 || finished) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); game.steer(-1); sound.tap(); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); game.steer(1); sound.tap(); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
        else if (/^[1-3]$/.test(e.key)) { e.preventDefault(); game.setLane(Number(e.key) - 1); sound.tap(); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const res = game.resolve(game.lane); if (res) onResolve(res); }
      },
    });
  }

  // ---------- Zone 2: Harbour Lantern Forge (Deep Work Rhythm) ----------
  function openForge() {
    if (state.oil < FORGE_OIL_COST) { toast(`Need ${FORGE_OIL_COST} lantern oil. Harvest blooms in the garden or win Cargo Catch.`); return; }
    if (!state.spendEnergy(16)) { toast('Low energy — rest at the Harbour Kettle first.'); return; }
    state.spendOil(FORGE_OIL_COST);
    persist(); updateHud();
    const game = new ForgeGame(island.items, { rounds: 4 });
    const box = el(`<div class="mini-game">
      <div class="mini-head"><h2>Lantern Workshop</h2><span class="mini-stat" data-stat></span></div>
      <p class="mini-prompt" data-prompt></p>
      <div class="forge-stage" data-stage></div>
      <p class="mini-feedback" data-fb role="status"></p>
    </div>`);
    const statEl = box.querySelector('[data-stat]'), promptEl = box.querySelector('[data-prompt]'), stageEl = box.querySelector('[data-stage]'), fbEl = box.querySelector('[data-fb]');
    let forgeReward = null;

    function renderForge() {
      const t = game.task;
      if (!t || game.over) {
        const gainReady = 16 + game.perfect * 4;
        forgeReward = { ready: gainReady };
        state.addReadiness(gainReady);
        noteQuest('zone');
        persist({ forges: 1 });
        sound.lantern(2);
        box.innerHTML = `<div class="mini-done"><h2>Lanterns forged</h2>
          <p class="means">Forged ${game.pool.length} clean IELTS forms (${game.perfect} flawless) · ${game.score} points.</p>
          <p class="mini-reward">+${gainReady}% cove readiness</p>
          <button type="button" class="main" data-first data-close>Back to the cove</button></div>`;
        box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
        return;
      }
      statEl.textContent = `Lantern ${t.round}/${t.total} · ${game.score} pts`;
      if (t.step === 'inspect') {
        promptEl.innerHTML = `<b>Step 1 — Inspect (Q / 1 / 2):</b> tap the <u>broken form</u> to strip it away.<br><span class="means">${esc(t.item.def[0].toUpperCase() + t.item.def.slice(1))}.</span>`;
        stageEl.innerHTML = `<div class="forge-pair">${t.pair.map((o, i) => `<button type="button" class="forge-card" data-pick="${i}"><kbd>${i + 1}</kbd><span>${esc(o.text)}</span></button>`).join('')}</div>`;
        stageEl.querySelectorAll('[data-pick]').forEach((b, i) => b.addEventListener('click', () => doInspect(i)));
      } else {
        promptEl.innerHTML = `<b>Step 2 — Forge (R / tap):</b> strike ${t.needStrikes - t.strikes} more time${t.needStrikes - t.strikes === 1 ? '' : 's'} to seal <b>${esc(t.item.p)}</b> into the lantern.`;
        const pct = Math.round((t.strikes / t.needStrikes) * 100);
        stageEl.innerHTML = `<div class="forge-anvil">
          <div class="forge-bar"><i style="width:${pct}%"></i></div>
          <button type="button" class="main forge-strike" data-strike>${LANTERN(t.strikes > 0)} Forge “${esc(t.item.p)}” (${t.strikes}/${t.needStrikes})</button>
        </div>`;
        stageEl.querySelector('[data-strike]').addEventListener('click', doStrike);
      }
    }

    function doInspect(idx) {
      const r = game.inspect(idx);
      if (!r) return;
      if (r.ok) {
        sound.tap();
        fbEl.className = 'mini-feedback is-good';
        fbEl.textContent = `Stripped flawed “${r.flaw}”! Now hammer R (or tap Forge) 3 times.`;
        renderForge();
      } else {
        sound.miss();
        fbEl.className = 'mini-feedback is-bad';
        fbEl.textContent = r.message;
      }
    }

    function doStrike() {
      const r = game.strike();
      if (!r) return;
      sound.coin(r.strikes || 3);
      if (r.done) {
        fbEl.className = 'mini-feedback is-good';
        fbEl.textContent = `Sealed “${r.item.p}” (+${r.points} pts)!`;
        if (hasVoice(r.item.p)) voice.say(r.item.p);
        if (!r.finished) game.nextTask();
      }
      renderForge();
    }

    renderForge();
    showModal(box, {
      label: 'Lantern Workshop',
      onClose: () => {
        if (!forgeReward) return;
        addSparks(718, 424, '#ffd86b', 18);
        addFloater(718, 388, `+${forgeReward.ready}% ready`, { color: '#ffd86b' });
        addFloater(718, 388, 'Lanterns forged!', { color: '#fff3d1', delay: 0.16, dy: -17 });
      },
      onKey: e => {
        if (game.over || !game.task) return;
        if (game.task.step === 'inspect') {
          if (e.key === '1' || e.key === 'q' || e.key === 'Q') { e.preventDefault(); doInspect(0); }
          else if (e.key === '2' || e.key === 'w' || e.key === 'W') { e.preventDefault(); doInspect(1); }
        } else if (e.key === 'r' || e.key === 'R' || e.key === 'e' || e.key === 'E') {
          if (!e.repeat) { e.preventDefault(); doStrike(); }
        }
      },
    });
  }

  // ---------- Zone 3: Harbour Kettle (Rest + Listen) ----------
  function openKettle() {
    const res = state.rest();
    persist(); updateHud();
    sound.right(1);
    const sample = island.items.find(i => !isLit(save, i.id)) || island.items[Math.floor(Math.random() * island.items.length)];
    const fullSentence = fill(sample.s, sample.p);
    const box = el(`<div class="mini-done">
      <h2>Harbour Kettle</h2>
      <p class="means">${res.brewed ? 'You brewed warm lantern-bloom tea. Energy is back at 100%.' : 'You took a quiet breather by the harbour kettle (+35% energy). Harvest blooms in the garden for a full tea brew.'}</p>
      <div class="kettle-card">
        <p class="ask">Phrase over tea</p>
        <p class="kettle-phrase">${esc(sample.p)}</p>
        <p class="means">${esc(sample.def[0].toUpperCase() + sample.def.slice(1))}.</p>
        <p class="eg">${esc(fullSentence)}</p>
        <div class="aids">
          ${hasVoice(fullSentence) ? `<button type="button" class="quiet" data-say>${SPEAKER}Listen</button>` : ''}
          <button type="button" class="quiet" data-tr aria-expanded="false">Turkish</button>
          <p class="tr" lang="tr" hidden>${esc(sample.tr)}</p>
        </div>
      </div>
      <button type="button" class="main" data-first data-close>Back to the cove</button>
    </div>`);
    box.querySelector('[data-say]')?.addEventListener('click', () => voice.say(fullSentence, true));
    box.querySelector('[data-tr]').addEventListener('click', e => {
      const p = box.querySelector('.tr'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden));
    });
    box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
    showModal(box, {
      label: 'Harbour Kettle',
      wide: false,
      onClose: () => {
        addSparks(232, 412, '#9be7c4', 14);
        if (res.brewed) {
          addFloater(232, 376, 'Brewed tea!', { color: '#86efac' });
          addFloater(232, 376, '100% energy', { color: '#ffd86b', delay: 0.16, dy: -17 });
        } else {
          addFloater(232, 376, '+35% energy', { color: '#86efac' });
        }
      },
    });
  }

  // ---------- Zone 4: Grand Lighthouse Beacon Flight Finale ----------
  function openBeaconFinale() {
    if (!state.canFlyBeacon) {
      toast(`Lighthouse needs 100% Cove Readiness (now ${state.readiness}%). Tend the garden, catch cargo, forge lanterns, or talk to islanders!`);
      return;
    }
    const flight = new BeaconFlight();
    const box = el(`<div class="mini-game">
      <div class="mini-head"><h2>Grand Beacon Flight</h2><span class="mini-stat" data-stat>0% to Crown</span></div>
      <p class="mini-prompt">Tap or press <b>Space</b> to lift your lantern gull through the golden thermals to the Lighthouse Crown!</p>
      <div class="mini-canvas-wrap"><canvas class="mini-canvas is-flight" width="540" height="270"></canvas></div>
      <div class="row"><button type="button" class="main" data-flap data-first>Soar up (Space)</button></div>
    </div>`);
    const fc = box.querySelector('canvas'), fctx = fc.getContext('2d'), statEl = box.querySelector('[data-stat]');
    let ended = false, beaconLitNow = false;
    const flap = () => { if (!ended) { flight.flap(); sound.tap(); } };
    box.querySelector('[data-flap]').addEventListener('click', flap);
    fc.addEventListener('pointerdown', flap);

    function showReunion() {
      ended = true;
      beaconLitNow = true;
      state.completeBeacon();
      persist();
      sound.horn();
      if (sound.bell) sound.bell();
      sound.energy(0.85);
      setMood('proud', 'Beacon lit!', 4);
      const starBadge = state.starCollector
        ? '<p class="star-badge">★ Gold Star Collector — All 12 cove stars found!</p>'
        : `<p class="count">Cove stars found: ★ ${state.starCount}/${COVE_STARS.length} (collect all 12 for the Gold Star Collector badge)</p>`;
      box.innerHTML = `<div class="mini-done is-reunion">
        <figure class="reunion-art"><img src="art/reunion-beacon.jpg" alt="The island lighthouse shining over the harbour" width="800" height="450" decoding="async"></figure>
        <h2>The ${esc(island.name)} Beacon shines!</h2>
        ${starBadge}
        <div class="reunion-cast">${PORTRAIT('barnaby')}${PORTRAIT('pip')}</div>
        <p class="means"><b>Barnaby:</b> “Not a single gull dared interrupt that flight. The beam reaches all the way to the next island.”</p>
        <p class="means"><b>Captain Pip:</b> “MAGNIFICENT LANDING!! ${flight.sparks} golden thermals caught! You’ve earned +3 free lantern oil and lifelong VIP pier status!”</p>
        <div class="row">
          <button type="button" class="main" data-first data-sail>Sail a voyage now</button>
          <button type="button" class="plain" data-close>Stay in the cove</button>
        </div>
      </div>`;
      box.querySelector('[data-sail]').addEventListener('click', () => { modal && modal.close(); leave('sail'); });
      box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
    }

    function drawFlight(dt) {
      if (ended) return;
      const reached = flight.step(dt);
      statEl.textContent = `${Math.round(flight.progress)}% to Crown · ${flight.sparks} thermals`;
      const grad = fctx.createLinearGradient(0, 0, 0, fc.height);
      grad.addColorStop(0, '#142238'); grad.addColorStop(0.68, '#38577a'); grad.addColorStop(1, '#d98a5f');
      fctx.fillStyle = grad; fctx.fillRect(0, 0, fc.width, fc.height);
      // Stars
      fctx.fillStyle = 'rgba(255,244,210,.75)';
      for (let i = 0; i < 18; i++) fctx.fillRect(((i * 97 - flight.progress * 2) % fc.width + fc.width) % fc.width, 14 + (i * 29) % 100, 2, 2);
      // Sea strip
      fctx.fillStyle = '#0d4363'; fctx.fillRect(0, fc.height - 26, fc.width, 26);
      // Lighthouse ahead
      const lhX = 480 + (100 - flight.progress) * 3.6;
      if (lhX < fc.width + 60) {
        fctx.fillStyle = '#fff'; fctx.fillRect(lhX - 14, 72, 28, 172);
        fctx.fillStyle = '#bc2130'; fctx.fillRect(lhX - 14, 112, 28, 28); fctx.fillRect(lhX - 14, 172, 28, 28);
        fctx.fillStyle = '#ffd86b'; fctx.beginPath(); fctx.arc(lhX, 66, 18, 0, Math.PI * 2); fctx.fill();
      }
      // Thermal rings
      for (const r of flight.rings) {
        const rx = 120 + (r.at - flight.progress) * 5.2, ry = r.y * fc.height;
        if (rx < -20 || rx > fc.width + 20) continue;
        fctx.strokeStyle = r.taken ? 'rgba(110,231,183,.4)' : '#ffd86b'; fctx.lineWidth = 4;
        fctx.beginPath(); fctx.ellipse(rx, ry, 10, 26, 0, 0, Math.PI * 2); fctx.stroke();
      }
      // Lantern gull
      const gy = flight.y * fc.height;
      fctx.fillStyle = '#fff';
      fctx.beginPath(); fctx.ellipse(120, gy, 16, 8, flight.vy * 0.4, 0, Math.PI * 2); fctx.fill();
      fctx.strokeStyle = '#142238'; fctx.lineWidth = 2;
      fctx.beginPath(); fctx.moveTo(108, gy - 2); fctx.quadraticCurveTo(118, gy - 16 - Math.sin(time * 14) * 6, 130, gy - 2); fctx.stroke();
      fctx.fillStyle = '#ffd86b'; fctx.beginPath(); fctx.arc(138, gy + 5, 5.5, 0, Math.PI * 2); fctx.fill();
      if (reached) showReunion();
    }

    showModal(box, {
      label: 'Grand Beacon Flight',
      tick: drawFlight,
      onClose: () => {
        if (!beaconLitNow || done) return;
        addSparks(728, 112, '#ffd86b', 28);
        addFloater(728, 98, 'Beacon lit!', { color: '#ffd86b' });
        addFloater(728, 98, '+3 oil', { color: '#fff3d1', delay: 0.16, dy: -17 });
      },
      onKey: e => { if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'f' || e.key === 'F') && !e.repeat) { e.preventDefault(); flap(); } },
    });
  }

  // ---------- Interactive NPC Dialogue (T) ----------
  function openNpcChat(npcId) {
    const conv = new NpcConversation(npcId, island, save);
    const npc = conv.npc;
    const box = el(`<div class="npc-chat">
      <div class="npc-head">${PORTRAIT(npc.id)}<div><h2>${esc(npc.name)}</h2><p class="means">${esc(npc.role)} · ${esc(island.name)}</p></div></div>
      <div class="npc-log" role="log" aria-live="polite"></div>
      <form class="npc-form">
        <label class="sr" for="npc-input">Reply to ${esc(npc.name)}</label>
        <input id="npc-input" type="text" autocomplete="off" placeholder="Write a sentence using “${esc(conv.target.p)}”…">
        <button type="submit" class="main">Send</button>
      </form>
      <div class="aids">
        <button type="button" class="quiet" data-hint>Hint &amp; Turkish</button>
        <button type="button" class="quiet" data-skip>Different phrase</button>
      </div>
    </div>`);
    const logEl = box.querySelector('.npc-log'), input = box.querySelector('#npc-input');
    let chatOil = 0, chatReady = 0;

    function renderLog() {
      logEl.innerHTML = conv.messages.map(m => `<div class="npc-msg is-${m.who}${m.good ? ' is-good' : ''}">
        <p>${esc(m.text)}</p>
        ${m.model && hasVoice(m.model) ? `<button type="button" class="quiet" data-say="${esc(m.model)}">${SPEAKER}Model sentence</button>` : ''}
      </div>`).join('');
      logEl.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => voice.say(b.dataset.say, true)));
      logEl.scrollTop = logEl.scrollHeight;
      input.placeholder = `Write a sentence using “${conv.target.p}”…`;
    }

    box.querySelector('.npc-form').addEventListener('submit', async e => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      const res = await conv.send(val);
      if (res && res.rewarded) {
        chatOil += 2;
        chatReady += 18;
        state.oil += 2;
        state.addReadiness(18);
        noteQuest('chat');
        persist({ chats: 1 });
        sound.right(2);
        if (res.model && hasVoice(res.model)) voice.say(res.model);
      } else if (res) {
        sound.tap();
      }
      renderLog();
      input.focus({ preventScroll: true });
    });
    box.querySelector('[data-hint]').addEventListener('click', () => { conv.hint(); sound.tap(); renderLog(); input.focus({ preventScroll: true }); });
    box.querySelector('[data-skip]').addEventListener('click', () => { conv.nextChallenge(); sound.tap(); renderLog(); input.focus({ preventScroll: true }); });

    renderLog();
    showModal(box, {
      label: `Chat with ${npc.name}`,
      wide: false,
      onClose: () => {
        if (chatOil <= 0) return;
        const actor = npcs.find(n => n.id === npc.id) || player;
        addSparks(actor.x, actor.y - 8, '#ffd86b', 16);
        addFloater(actor.x, actor.y - 34, `+${chatOil} oil`, { color: '#ffd86b' });
        addFloater(actor.x, actor.y - 34, `+${chatReady}% ready`, { color: '#86efac', delay: 0.16, dy: -17 });
      },
    });
    setTimeout(() => input.focus({ preventScroll: true }), 40);
  }

  function enterZone(id) {
    if (id === 'pier') openCargo();
    else if (id === 'workshop') openForge();
    else if (id === 'kettle') openKettle();
    else if (id === 'lighthouse') openBeaconFinale();
  }

  // ---------- drawing the cozy village ----------
  function worldLayout() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    const hudRect = $('.cove-hud').getBoundingClientRect();
    const dockRect = $('.cove-dock').getBoundingClientRect();
    const topPad = Math.max(8, hudRect.bottom + 8);
    const botPad = Math.max(8, ch - dockRect.top + 8);
    const availW = Math.max(240, cw - 16);
    const availH = Math.max(200, ch - topPad - botPad);
    const scale = Math.min(availW / W, availH / H);
    const ox = (cw - W * scale) / 2;
    const oy = topPad + (availH - H * scale) / 2;
    return { cw, ch, scale, ox, oy };
  }

  function drawWorld() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const { cw, ch, scale, ox, oy } = worldLayout();
    const tw = Math.round(cw * dpr), th = Math.round(ch * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw; canvas.height = th;
    }
    // Reset transform explicitly every frame (resizing canvas clears the save stack).
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nf = visualNight; // 0 = golden dusk, 1 = starry lantern-lit midnight
    const outerSea = coveBgReady ? lerpHex('#5897a7', '#132844', nf) : lerpHex('#98c7d9', '#132844', nf);
    const innerSea = lerpHex('#a8d3e3', '#193558', nf);
    const shoalCol = lerpHex('#c4deea', '#244a72', nf);
    const sandCol = lerpHex('#f1dfb1', '#bfa77a', nf);
    const grassCol = lerpHex('#d8e4b6', '#425e57', nf);
    const pathCol = lerpHex('#e6cfa0', '#8d7a5c', nf);

    ctx.fillStyle = outerSea; ctx.fillRect(0, 0, cw, ch);
    ctx.translate(ox, oy); ctx.scale(scale, scale);

    if (coveBgReady) {
      // Hand-painted illustrated Island Cove map with live dusk-to-midnight lighting
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.drawImage(coveBgImg, 0, 0, W, H);
      // Distinct per-island atmospheric glaze
      ctx.fillStyle = theme.tint;
      ctx.fillRect(0, 0, W, H);
      if (nf < 0.35) {
        ctx.fillStyle = `rgba(255,214,132,${((1 - nf / 0.35) * 0.08).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (nf > 0.01) {
        ctx.fillStyle = `rgba(12,26,54,${(nf * 0.5).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      // Sweeping Lighthouse searchlight cone at 75%+ readiness/mastery!
      const diorama = Math.max(state.readiness, islandLit * 5);
      if (diorama >= 75) {
        ctx.save();
        ctx.translate(728, 108);
        ctx.rotate(Math.sin(time * 0.45) * 0.55 + 2.35);
        const beam = ctx.createLinearGradient(0, 0, 340, 0);
        beam.addColorStop(0, `rgba(255,226,130,${(0.28 + nf * 0.22).toFixed(2)})`);
        beam.addColorStop(1, 'rgba(255,226,130,0)');
        ctx.fillStyle = beam;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(340, -64); ctx.lineTo(340, 64); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // Subtle animated sea glints in the perimeter water
      ctx.strokeStyle = nf > 0.5 ? 'rgba(255,232,168,.24)' : 'rgba(255,255,255,.32)'; ctx.lineWidth = 1.8;
      for (let i = 0; i < 12; i++) {
        const wx = ((i * 137 + time * 12) % (W + 60)) - 30, wy = i < 6 ? 18 + (i * 19) % 44 : H - 56 + (i * 13) % 40;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 14, wy - 3, wx + 28, wy); ctx.stroke();
      }
      // Warm golden light pools on the painted lighthouse, cottage, workshop & garden corners
      const glowStrength = 0.3 + nf * 0.7;
      for (const lp of PAINTED_LAMPS) {
        const rad = lp.r + nf * 22 + Math.sin(time * 3.4 + lp.x) * 3;
        const g = ctx.createRadialGradient(lp.x, lp.y, 4, lp.x, lp.y, rad);
        g.addColorStop(0, `rgba(${lp.color},${(0.42 * glowStrength).toFixed(2)})`);
        g.addColorStop(1, `rgba(${lp.color},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lp.x, lp.y, rad, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = nf > 0.5 ? 'rgba(255,216,107,.28)' : 'rgba(20,34,56,.22)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, 18); ctx.stroke();
    } else {
      // Animated sea + reflections (procedural fallback while map decodes)
      ctx.fillStyle = innerSea; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = nf > 0.5 ? 'rgba(255,228,160,.28)' : 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const wx = ((i * 113 + time * 14) % (W + 80)) - 40, wy = 24 + (i * 37) % (H - 48);
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 16, wy - 4, wx + 32, wy); ctx.stroke();
      }
      if (nf > 0.15) {
        ctx.fillStyle = `rgba(255,244,210,${(nf * 0.7).toFixed(2)})`;
        for (let i = 0; i < 20; i++) {
          const sx = 18 + (i * 139) % (W - 36), sy = 16 + (i * 71) % (H - 32);
          if (sx > 60 && sx < W - 60 && sy > 60 && sy < H - 60) continue;
          ctx.fillRect(sx, sy, 2.2, 2.2);
        }
      }
      ctx.fillStyle = shoalCol;
      ctx.beginPath(); ctx.roundRect(36, 40, W - 72, H - 80, 96); ctx.fill();
      ctx.fillStyle = sandCol; ctx.strokeStyle = '#142238'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(54, 58, W - 108, H - 116, 76); ctx.fill(); ctx.stroke();
      ctx.fillStyle = grassCol;
      ctx.beginPath(); ctx.roundRect(84, 86, W - 168, H - 172, 56); ctx.fill();
      ctx.strokeStyle = pathCol; ctx.lineWidth = 34; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(165, 165); ctx.lineTo(480, 325);
      ctx.moveTo(795, 165); ctx.lineTo(480, 325);
      ctx.moveTo(165, 485); ctx.lineTo(480, 325);
      ctx.moveTo(795, 485); ctx.lineTo(480, 325);
      ctx.stroke();
      for (const tr of TREES) {
        const sway = Math.sin(time * 1.8 + tr.x) * 1.4;
        ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(tr.s, tr.s);
        ctx.fillStyle = 'rgba(20,34,56,.18)'; ctx.beginPath(); ctx.ellipse(2, 16, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6c4f33'; ctx.fillRect(-3, 5, 6, 11);
        ctx.fillStyle = lerpHex('#3d7a54', '#1d473d', nf); ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-16, 8); ctx.lineTo(sway, -18); ctx.lineTo(16, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = lerpHex('#4f9164', '#265c4f', nf);
        ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(sway * 1.3, -24); ctx.lineTo(12, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      const lampGlow = 0.25 + nf * 0.75;
      for (const lp of LAMP_POSTS) {
        const g = ctx.createRadialGradient(lp.x, lp.y - 6, 4, lp.x, lp.y - 6, 46 + nf * 26);
        g.addColorStop(0, `rgba(255,209,102,${(0.42 * lampGlow).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lp.x, lp.y - 6, 46 + nf * 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#142238'; ctx.fillRect(lp.x - 2, lp.y - 12, 4, 16);
        ctx.fillStyle = '#ffd86b'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(lp.x, lp.y - 14, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    // 20 Shoreline Lanterns mirroring real island mastery!
    for (let i = 0; i < 20; i++) {
      const lx = 290 + i * 19.5, ly = 58, lit = isLit(save, island.items[i].id);
      if (lit) {
        ctx.fillStyle = 'rgba(245,181,48,.48)';
        ctx.beginPath(); ctx.arc(lx, ly, 10 + Math.sin(time * 3 + i) * 1.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lit ? '#f5b530' : '#fff'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Sparkling wildflowers (only on procedural fallback; painted map already has lush meadow flora)
    if (!coveBgReady) {
      for (const f of flowers) {
        const pulse = 0.75 + Math.sin(time * 3 + f.phase) * 0.25;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(f.x, f.y, 4 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#142238'; ctx.fillRect(f.x - 1, f.y - 1, 2, 2);
      }
    }

    // Central stateful Lantern Garden
    if (!coveBgReady) {
      ctx.fillStyle = lerpHex('#c8aa74', '#866e48', nf); ctx.strokeStyle = '#5c4322'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(GARDEN.x - 8, GARDEN.y - 8, GARDEN.w + 16, GARDEN.h + 16, 14); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,34,56,.82)';
    ctx.beginPath(); ctx.roundRect(GARDEN.x + GARDEN.w / 2 - 96, GARDEN.y - 29, 192, 20, 10); ctx.fill();
    ctx.fillStyle = '#fff3d1'; ctx.font = '700 11px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('LANTERN GARDEN (SPACE)', GARDEN.x + GARDEN.w / 2, GARDEN.y - 19);
    const { nearZone, nearNpc, nearTile } = nearby();

    for (const t of state.tiles) {
      const r = tileRect(t.index), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      ctx.fillStyle = coveBgReady
        ? (t.stage === 'empty' ? 'rgba(64,42,20,.26)' : 'rgba(54,36,16,.44)')
        : (t.stage === 'empty' ? '#9e7c4d' : '#7b5d35');
      ctx.strokeStyle = nearTile === t.index ? '#ffd86b' : coveBgReady ? 'rgba(255,234,190,.42)' : '#5c4322';
      ctx.lineWidth = nearTile === t.index ? 3 : 1.5;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.fill(); ctx.stroke();
      if (nearTile === t.index) {
        ctx.fillStyle = `rgba(255,222,126,${(0.11 + 0.06 * Math.sin(time * 4)).toFixed(3)})`;
        ctx.beginPath(); ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 7); ctx.fill();
      }
      const crop = CROPS.find(c => c.id === t.crop);
      if (t.stage === 'planted' && crop) {
        ctx.fillStyle = crop.color; ctx.beginPath(); ctx.arc(cx, cy + 4, 5, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'growing' && crop) {
        const p = clamp(t.age / t.grow, 0.2, 1);
        ctx.strokeStyle = '#3b8c6e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 12 - 18 * p); ctx.stroke();
        ctx.fillStyle = crop.color; ctx.beginPath(); ctx.arc(cx, cy + 10 - 18 * p, 5 + 3 * p, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'ready' && crop) {
        const glow = 13 + Math.sin(time * 5 + t.index) * 2.5;
        ctx.fillStyle = 'rgba(255,216,107,.45)'; ctx.beginPath(); ctx.arc(cx, cy - 2, glow, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#28734a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy + 14); ctx.lineTo(cx, cy - 4); ctx.stroke();
        ctx.fillStyle = crop.bloom; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy - 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Fluttering garden butterfly hovering above ready blooms
        const bx = cx + Math.cos(time * 3.1 + t.index * 1.7) * 14, by = cy - 12 + Math.sin(time * 5.2 + t.index) * 4;
        const wing = 3 + Math.abs(Math.sin(time * 16 + t.index)) * 3;
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath(); ctx.ellipse(bx - 2.5, by, wing, 2.5, -0.3, 0, Math.PI * 2); ctx.ellipse(bx + 2.5, by, wing, 2.5, 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Progressive "Cloud Gardens" diorama growth tied to real cove readiness & mastery
    const diorama = Math.max(state.readiness, islandLit * 5);
    if (diorama >= 25) {
      // Glowing warm lantern garlands strung along top & bottom edges of the garden
      for (const gy of [GARDEN.y - 4, GARDEN.y + GARDEN.h + 4]) {
        ctx.strokeStyle = 'rgba(20,34,56,.55)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(GARDEN.x - 4, gy);
        ctx.quadraticCurveTo(GARDEN.x + GARDEN.w / 2, gy + 7, GARDEN.x + GARDEN.w + 4, gy);
        ctx.stroke();
        for (let i = 1; i <= 7; i++) {
          const u = i / 8, lx = GARDEN.x - 4 + (GARDEN.w + 8) * u, ly = gy + Math.sin(u * Math.PI) * 5.5;
          ctx.fillStyle = i % 2 ? '#ffd86b' : '#f79aa1';
          ctx.beginPath(); ctx.arc(lx, ly, 3.2 + Math.sin(time * 4 + i) * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    if (diorama >= 50) {
      // Dynamic coastal blossom clusters blooming around the garden perimeter
      for (let i = 0; i < BLOSSOM_CLUSTERS.length; i++) {
        const b = BLOSSOM_CLUSTERS[i], sway = Math.sin(time * 2.4 + i) * 1.4;
        ctx.fillStyle = '#2d7a4f';
        ctx.beginPath(); ctx.arc(b.x, b.y + 3, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x - 3 + sway, b.y - 1, 3.3, 0, Math.PI * 2); ctx.arc(b.x + 3 + sway, b.y + 1, 3.1, 0, Math.PI * 2); ctx.arc(b.x + sway, b.y - 4, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 12 Optional Collectible Golden Stars (pulsing rays & gentle bob)
    for (const s of COVE_STARS) {
      if (state.stars.has(s.id)) continue;
      const bob = Math.sin(time * 3.2 + s.id) * 3;
      const aura = 15 + Math.sin(time * 4.5 + s.id) * 3;
      ctx.fillStyle = 'rgba(255,216,107,.35)';
      ctx.beginPath(); ctx.arc(s.x, s.y + bob, aura, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd86b'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
      drawStarShape(ctx, s.x, s.y + bob, 11, 5, Math.sin(time * 1.4 + s.id) * 0.25);
      ctx.fill(); ctx.stroke();
    }

    // Determine recommended active landmark for a subtle vertical light-pillar cue
    const activeGoal = state.canFlyBeacon ? 'lighthouse' : state.energy < 22 ? 'kettle' : state.oil >= FORGE_OIL_COST ? 'workshop' : 'pier';

    // 4 Corner Landmark Buildings (with warm glowing windows as night falls)
    for (const z of ZONES) {
      const active = nearZone && nearZone.id === z.id;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.6 + z.x * 0.01);
      ctx.save(); ctx.translate(z.x, z.y);
      if (z.id === activeGoal) {
        const beam = ctx.createLinearGradient(0, -110, 0, 12);
        beam.addColorStop(0, 'rgba(255,216,107,0)');
        beam.addColorStop(1, z.id === 'lighthouse' ? 'rgba(255,216,107,.36)' : 'rgba(158,231,255,.28)');
        ctx.fillStyle = beam;
        ctx.fillRect(-16, -110, 32, 122);
        if (!active) {
          const cueR = 48 + pulse * 8;
          const cue = ctx.createRadialGradient(0, 0, 8, 0, 0, cueR);
          cue.addColorStop(0, z.id === 'lighthouse' ? `rgba(255,216,107,${(0.16 + pulse * 0.1).toFixed(3)})` : `rgba(158,231,255,${(0.12 + pulse * 0.08).toFixed(3)})`);
          cue.addColorStop(1, 'rgba(255,216,107,0)');
          ctx.fillStyle = cue;
          ctx.beginPath(); ctx.arc(0, 0, cueR, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (active) {
        const haloR = 64 + pulse * 14;
        const halo = ctx.createRadialGradient(0, -4, 14, 0, -4, haloR);
        halo.addColorStop(0, `rgba(255,224,132,${(0.24 + pulse * 0.14).toFixed(3)})`);
        halo.addColorStop(0.65, `rgba(255,216,107,${(0.1 + pulse * 0.07).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(255,216,107,0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(0, -4, haloR, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,216,107,${(0.62 + pulse * 0.34).toFixed(3)})`;
        ctx.lineWidth = 2.8 + pulse * 0.8;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -time * 14;
        ctx.beginPath(); ctx.arc(0, 0, 56 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
      if (!coveBgReady) {
        if (z.id === 'pier') {
          ctx.fillStyle = '#9c6f44'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-48, -32, 96, 60, 8); ctx.fill(); ctx.stroke();
          for (let i = -36; i <= 36; i += 18) { ctx.beginPath(); ctx.moveTo(i, -32); ctx.lineTo(i, 28); ctx.stroke(); }
          ctx.fillStyle = '#bc2130'; ctx.fillRect(-16, -14, 32, 22); ctx.strokeRect(-16, -14, 32, 22);
        } else if (z.id === 'lighthouse') {
          if (state.canFlyBeacon || nf > 0.4) {
            ctx.fillStyle = `rgba(255,216,107,${(0.24 + (state.canFlyBeacon ? 0.2 : 0)).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(0, -34, 34 + Math.sin(time * 4) * 5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#fff'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(-22, 30); ctx.lineTo(-14, -34); ctx.lineTo(14, -34); ctx.lineTo(22, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#bc2130'; ctx.fillRect(-18, -6, 36, 14);
          ctx.fillStyle = state.canFlyBeacon ? '#ffd86b' : '#c4deea'; ctx.beginPath(); ctx.arc(0, -38, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (z.id === 'kettle') {
          ctx.fillStyle = lerpHex('#fff7e8', '#dfd0b8', nf); ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-42, -20, 84, 50, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#28734a'; ctx.beginPath(); ctx.moveTo(-50, -18); ctx.lineTo(0, -48); ctx.lineTo(50, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = nf > 0.2 ? '#ffd86b' : '#9ed4e6';
          ctx.fillRect(-28, -4, 16, 16); ctx.strokeRect(-28, -4, 16, 16);
          ctx.fillRect(12, -4, 16, 16); ctx.strokeRect(12, -4, 16, 16);
          ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(18, -38); ctx.quadraticCurveTo(24 + Math.sin(time * 3) * 4, -52, 18, -64); ctx.stroke();
        } else {
          ctx.fillStyle = lerpHex('#f8efe0', '#d9c8ae', nf); ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(-44, -22, 88, 52, 8); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#b87414'; ctx.beginPath(); ctx.moveTo(-52, -20); ctx.lineTo(0, -48); ctx.lineTo(52, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd86b'; ctx.fillRect(-10, -4, 20, 22); ctx.strokeRect(-10, -4, 20, 22);
          ctx.fillRect(-32, -2, 13, 13); ctx.strokeRect(-32, -2, 13, 13);
          ctx.fillRect(19, -2, 13, 13); ctx.strokeRect(19, -2, 13, 13);
        }
      } else if (z.id === 'lighthouse' && state.canFlyBeacon) {
        ctx.fillStyle = 'rgba(255,216,107,.35)';
        ctx.beginPath(); ctx.arc(0, -34, 42 + Math.sin(time * 4) * 7, 0, Math.PI * 2); ctx.fill();
      }
      // Label pill
      ctx.fillStyle = active ? '#bc2130' : 'rgba(20,34,56,.9)';
      ctx.beginPath(); ctx.roundRect(-66, 48, 132, 22, 11); ctx.fill();
      ctx.strokeStyle = active ? '#ffd86b' : 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '700 11.5px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(z.name, 0, 59);
      ctx.restore();
    }

    // Gentle rising warm hearth smoke curls from the Harbour Kettle cottage chimney around (226, 368)
    ctx.save();
    const hearthGlow = ctx.createRadialGradient(226, 368, 1, 226, 368, 13 + nf * 4);
    hearthGlow.addColorStop(0, `rgba(255,204,128,${(0.24 + nf * 0.16).toFixed(3)})`);
    hearthGlow.addColorStop(1, 'rgba(255,204,128,0)');
    ctx.fillStyle = hearthGlow;
    ctx.beginPath(); ctx.arc(226, 368, 13 + nf * 4, 0, Math.PI * 2); ctx.fill();
    const smokeCol = lerpHex('#fff7ea', '#ffe2b8', nf);
    ctx.strokeStyle = smokeCol;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.28 + nf * 0.08;
    ctx.beginPath();
    ctx.moveTo(226, 368);
    ctx.bezierCurveTo(
      226 - 5 + Math.sin(time * 1.4) * 3, 355,
      226 + 9 + Math.cos(time * 1.2) * 4, 340,
      226 + 8 + Math.sin(time * 0.9) * 5, 324
    );
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const u = (time * 0.22 + i / 7) % 1;
      const sx = 226 + Math.sin(u * Math.PI * 2.1 + time * 0.9 + i * 0.6) * (2.5 + u * 7.5) + u * 11;
      const sy = 368 - u * 54;
      const sr = 3 + u * 8.2;
      const fadeIn = clamp(u / 0.16, 0, 1);
      const fadeOut = clamp((1 - u) / 0.48, 0, 1);
      ctx.globalAlpha = fadeIn * fadeOut * (0.34 + nf * 0.1);
      ctx.fillStyle = smokeCol;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Smooth fading golden tap-to-walk ripple rings + subtle active destination marker
    for (const r of tapRipples) {
      const u = 1 - clamp(r.life / r.max, 0, 1);
      const ease = 1 - (1 - u) * (1 - u);
      ctx.save();
      ctx.strokeStyle = `rgba(255,216,107,${((1 - u) * 0.88).toFixed(3)})`;
      ctx.lineWidth = 2.6 * (1 - u * 0.45);
      ctx.beginPath(); ctx.arc(r.x, r.y, 6 + ease * 25, 0, Math.PI * 2); ctx.stroke();
      if (u > 0.14) {
        const u2 = (u - 0.14) / 0.86;
        const ease2 = 1 - (1 - u2) * (1 - u2);
        ctx.strokeStyle = `rgba(255,244,204,${((1 - u2) * 0.52).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4 + ease2 * 16, 0, Math.PI * 2); ctx.stroke();
      }
      if (u < 0.42) {
        ctx.fillStyle = `rgba(255,232,148,${((1 - u / 0.42) * 0.65).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(r.x, r.y, 3.2 * (1 - u), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (player.target) {
      const tPulse = 0.5 + 0.5 * Math.sin(time * 6.5);
      ctx.strokeStyle = `rgba(255,216,107,${(0.42 + tPulse * 0.34).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(player.target.x, player.target.y, 8 + tPulse * 4.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,216,107,.55)';
      ctx.beginPath(); ctx.arc(player.target.x, player.target.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // Roaming NPCs (articulated storybook silhouettes, swinging lanterns & ambient IELTS quips)
    for (const n of npcs) {
      const def = NPCS[n.id], walkSwing = Math.sin(time * 5 + n.t), bob = Math.abs(walkSwing) * 2.8;
      const isNear = nearNpc && nearNpc.id === n.id;
      const closeEnough = dist(player.x, player.y, n.x, n.y) < 165;
      ctx.save(); ctx.translate(n.x, n.y - bob);
      if (isNear) {
        const np = 0.5 + 0.5 * Math.sin(time * 4.2);
        ctx.strokeStyle = `rgba(255,216,107,${(0.38 + np * 0.34).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 20 + bob, 20 + np * 3.5, 8 + np * 1.4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // Warm handheld lantern aura on NPCs as dusk falls
      const lg = ctx.createRadialGradient(13, 4, 2, 13, 4, 26 + nf * 24);
      lg.addColorStop(0, `rgba(255,216,107,${(0.32 + nf * 0.42).toFixed(2)})`); lg.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(13, 4, 26 + nf * 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,34,56,.26)'; ctx.beginPath(); ctx.ellipse(0, 20 + bob, 14, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      // Animated legs
      ctx.fillStyle = '#142238';
      ctx.fillRect(-6, 13, 4.5, 6 + walkSwing * 2); ctx.fillRect(1.5, 13, 4.5, 6 - walkSwing * 2);
      // Coat + gold anchor buttons
      ctx.fillStyle = def.color; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-12, -5, 24, 21, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(-4, 2, 1.8, 0, Math.PI * 2); ctx.arc(4, 2, 1.8, 0, Math.PI * 2); ctx.arc(-4, 9, 1.8, 0, Math.PI * 2); ctx.arc(4, 9, 1.8, 0, Math.PI * 2); ctx.fill();
      // Handheld brass lantern
      ctx.strokeStyle = '#142238'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(11, -1); ctx.lineTo(14, 4); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(14, 7, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Head & facial traits
      ctx.fillStyle = '#f4cfa8'; ctx.beginPath(); ctx.arc(0, -14, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (n.id === 'barnaby') {
        ctx.fillStyle = '#e7edf4'; ctx.beginPath(); ctx.arc(0, -8, 8.5, 0.1, Math.PI - 0.1); ctx.fill();
        ctx.fillStyle = '#1f3b5c'; ctx.beginPath(); ctx.roundRect(-13, -25, 26, 8, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd86b'; ctx.fillRect(-12, -19, 24, 2.5);
      } else {
        // Captain Pip tricorn hat
        ctx.fillStyle = '#142238';
        ctx.beginPath(); ctx.moveTo(-15, -19); ctx.lineTo(0, -30); ctx.lineTo(15, -19); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(0, -23, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#142238'; ctx.beginPath(); ctx.arc(-3.5, -15, 1.5, 0, Math.PI * 2); ctx.arc(3.5, -15, 1.5, 0, Math.PI * 2); ctx.fill();
      // Name + talk badge
      ctx.fillStyle = isNear ? '#bc2130' : 'rgba(20,34,56,.92)';
      ctx.beginPath(); ctx.roundRect(-40, -47, 80, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 10.5px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(isNear ? `${def.name} (T)` : def.name, 0, -38);
      // Ambient dry-British IELTS quip bubble when strolling nearby (clamped inside map frame)
      if (closeEnough && !modal) {
        const list = AMBIENT_QUIPS[n.id] || [];
        const line = list[Math.floor(time / 6.5) % list.length];
        if (line) {
          ctx.font = '600 10.5px -apple-system, sans-serif';
          const tw = Math.min(234, ctx.measureText(line).width + 18);
          const bx = clamp(0, 14 + tw / 2 - n.x, W - 14 - tw / 2 - n.x);
          ctx.fillStyle = 'rgba(255,253,246,.96)'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.roundRect(bx - tw / 2, -74, tw, 22, 9); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#142238'; ctx.fillText(line, bx, -63, tw - 12);
        }
      }
      ctx.restore();
    }

    // Subtle footstep sand/grass dust puffs behind the walking sailor
    for (const d of dustPuffs) {
      const p = clamp(d.life / d.max, 0, 1);
      const grow = 1 - p;
      ctx.globalAlpha = p * (0.42 - nf * 0.12);
      ctx.fillStyle = d.onGrass ? lerpHex('#dbe7bd', '#6a877a', nf) : lerpHex('#f3e3b8', '#a59274', nf);
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r + grow * 4.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Player Sailor (animated stride, peacoat, red neckerchief, personal dynamic brass lantern + Star Crown)
    const moving = Math.abs(player.vx) + Math.abs(player.vy) > 5;
    const stride = moving ? Math.sin(player.step * 12) : 0;
    const pbob = moving ? Math.abs(stride) * 3.5 : 0;
    ctx.save(); ctx.translate(player.x, player.y - pbob);
    // Live personal lantern light pool illuminating the painted map around the sailor!
    const plx = player.face * 15, ply = 5 + stride * 1.5;
    const pg = ctx.createRadialGradient(plx, ply, 4, plx, ply, 46 + nf * 42);
    pg.addColorStop(0, `rgba(255,216,107,${(0.28 + nf * 0.44).toFixed(2)})`); pg.addColorStop(1, 'rgba(255,216,107,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(plx, ply, 46 + nf * 42, 0, Math.PI * 2); ctx.fill();
    if (state.starCollector) {
      ctx.strokeStyle = 'rgba(255,216,107,.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -4, 25 + Math.sin(time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
      drawStarShape(ctx, 0, -35, 6.5, 3, time * 1.4);
      ctx.fillStyle = '#ffd86b'; ctx.fill();
    }
    ctx.fillStyle = 'rgba(20,34,56,.28)'; ctx.beginPath(); ctx.ellipse(0, 21 + pbob, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    // Animated walking legs
    ctx.fillStyle = '#142238';
    ctx.fillRect(-6.5, 14, 5, 6.5 + stride * 3); ctx.fillRect(1.5, 14, 5, 6.5 - stride * 3);
    // Peacoat & crimson scarf
    ctx.fillStyle = '#1d4f7a'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-13, -5, 26, 22, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bc2130'; ctx.beginPath(); ctx.roundRect(-9, -6, 18, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(-4, 4, 1.7, 0, Math.PI * 2); ctx.arc(4, 4, 1.7, 0, Math.PI * 2); ctx.fill();
    // Swinging handheld brass lantern
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(player.face * 12, -1); ctx.lineTo(plx, ply - 2); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(plx, ply + 1, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Head & sailor cap
    ctx.fillStyle = '#f6d5b4'; ctx.beginPath(); ctx.arc(0, -14, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(-11.5, -26, 23, 7.5, 3.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bc2130'; ctx.fillRect(-11.5, -20.5, 23, 3);
    ctx.fillStyle = '#142238'; ctx.beginPath(); ctx.arc(-3.5 + player.face * 1.5, -14, 1.7, 0, Math.PI * 2); ctx.arc(3.5 + player.face * 1.5, -14, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Sparks
    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life / s.max, 0, 1);
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Ambient per-island fireflies / drifting petals
    for (const m of motes) {
      const mx = ((m.x + time * m.vx) % (W - 80)) + 40;
      const my = m.y + Math.sin(time * 1.6 + m.phase) * 14;
      ctx.globalAlpha = 0.35 + (0.35 + nf * 0.25) * (0.5 + 0.5 * Math.sin(time * 3.4 + m.phase));
      ctx.fillStyle = theme.mote;
      if (theme.leaf) {
        ctx.save(); ctx.translate(mx, my); ctx.rotate(time * 1.2 + m.phase);
        ctx.beginPath(); ctx.ellipse(0, 0, m.r * 1.6, m.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Soaring coastal seagulls
    ctx.globalAlpha = 0.78 - nf * 0.28;
    ctx.strokeStyle = '#fffdf6'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    for (const g of gulls) {
      const gx = ((g.x + time * g.sp) % (W + 100)) - 50;
      const gy = g.y + Math.sin(time * 1.1 + g.phase) * 12;
      const flap = Math.sin(time * 6.5 + g.phase) * 4;
      ctx.beginPath();
      ctx.moveTo(gx - 9, gy - flap); ctx.quadraticCurveTo(gx - 4, gy - 4, gx, gy);
      ctx.quadraticCurveTo(gx + 4, gy - 4, gx + 9, gy - flap);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Rising world-space floating text popups (crisp arcade feedback)
    for (const f of floaters) {
      if (f.delay > 0) continue;
      const p = clamp(f.life / f.max, 0, 1);
      const elapsed = 1 - p;
      const pop = elapsed < 0.14 ? 0.74 + (elapsed / 0.14) * 0.34 : elapsed < 0.24 ? 1.08 - ((elapsed - 0.14) / 0.1) * 0.08 : 1;
      const alpha = p < 0.32 ? p / 0.32 : 1;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = 'rgba(14,24,42,.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawRadar();
  }

  function drawRadar() {
    const rw = radarCanvas.width, rh = radarCanvas.height;
    rctx.clearRect(0, 0, rw, rh);
    rctx.fillStyle = visualNight > 0.5 ? '#162f4f' : '#c6e2ec';
    rctx.beginPath(); rctx.arc(rw / 2, rh / 2, rw / 2 - 2, 0, Math.PI * 2); rctx.fill();
    const sx = (rw - 20) / W, sy = (rh - 20) / H, ox = 10, oy = 10;
    // Island silhouette
    rctx.fillStyle = visualNight > 0.5 ? '#48685c' : '#e5d9a8';
    rctx.beginPath(); rctx.roundRect(ox + 54 * sx, oy + 58 * sy, (W - 108) * sx, (H - 116) * sy, 10); rctx.fill();
    // Landmarks
    for (const z of ZONES) {
      rctx.fillStyle = z.color;
      rctx.fillRect(ox + z.x * sx - 3.5, oy + z.y * sy - 3.5, 7, 7);
    }
    // Remaining golden stars (blinking dots)
    const blink = 0.65 + 0.35 * Math.sin(time * 6);
    rctx.fillStyle = `rgba(255,205,45,${blink.toFixed(2)})`;
    for (const s of COVE_STARS) {
      if (state.stars.has(s.id)) continue;
      rctx.beginPath(); rctx.arc(ox + s.x * sx, oy + s.y * sy, 2.8, 0, Math.PI * 2); rctx.fill();
    }
    // Roaming NPCs
    rctx.fillStyle = '#142238';
    for (const n of npcs) {
      rctx.beginPath(); rctx.arc(ox + n.x * sx, oy + n.y * sy, 2.5, 0, Math.PI * 2); rctx.fill();
    }
    // Player marker
    rctx.fillStyle = '#bc2130'; rctx.strokeStyle = '#fff'; rctx.lineWidth = 1.6;
    rctx.beginPath(); rctx.arc(ox + player.x * sx, oy + player.y * sy, 4.2, 0, Math.PI * 2); rctx.fill(); rctx.stroke();
  }

  // ---------- main loop ----------
  function step(dt) {
    time += dt;
    state.tick(dt);
    visualNight += (state.nightFactor - visualNight) * Math.min(1, dt * 1.4);
    if (moodHold > 0) {
      moodHold -= dt;
      if (moodHold <= 0) updateHud();
    }
    if (modalTick) { modalTick(dt); return; }

    // Movement (shares WORLD_BOUNDS and stepWalker with the autopilot reachability test)
    const beforeX = player.x, beforeY = player.y;
    let dx = 0, dy = 0;
    if (held.has('ArrowLeft') || held.has('KeyA')) dx -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) dx += 1;
    if (held.has('ArrowUp') || held.has('KeyW')) dy -= 1;
    if (held.has('ArrowDown') || held.has('KeyS')) dy += 1;
    const speed = 215;
    if (dx || dy) {
      player.target = null; player.pending = null;
      const len = Math.hypot(dx, dy);
      player.vx = (dx / len) * speed; player.vy = (dy / len) * speed;
      if (dx) player.face = dx > 0 ? 1 : -1;
      player.x = clamp(player.x + player.vx * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
      player.y = clamp(player.y + player.vy * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
      player.step += dt;
    } else if (player.target) {
      const arrived = stepWalker(player, player.target, speed, dt);
      const stepDx = player.x - beforeX, stepDy = player.y - beforeY;
      player.vx = dt > 0 ? stepDx / dt : 0;
      player.vy = dt > 0 ? stepDy / dt : 0;
      if (Math.abs(stepDx) > 0.2) player.face = stepDx > 0 ? 1 : -1;
      player.step += dt;
      if (arrived) {
        player.target = null;
        player.vx = 0; player.vy = 0;
        const act = player.pending; player.pending = null;
        if (act) act();
      }
    } else {
      player.vx = 0; player.vy = 0;
    }

    // Spawn subtle footstep sand/grass dust puffs behind the walking sailor
    const moved = Math.hypot(player.x - beforeX, player.y - beforeY);
    if (moved > 0.4) {
      player.dustDist += moved;
      if (player.dustDist >= 20) {
        player.dustDist = 0;
        const bx = -(player.x - beforeX) / moved, by = -(player.y - beforeY) / moved;
        const inGarden = player.x > GARDEN.x - 16 && player.x < GARDEN.x + GARDEN.w + 16 && player.y > GARDEN.y - 16 && player.y < GARDEN.y + GARDEN.h + 16;
        const onPier = dist(player.x, player.y, 226, 120) < 68;
        const onGrass = !inGarden && !onPier && player.x > 104 && player.x < W - 104 && player.y > 106 && player.y < H - 106;
        addDust(
          player.x + bx * 7 + (Math.random() - 0.5) * 6,
          player.y + 18 + (Math.random() - 0.5) * 3,
          bx * 15 + (Math.random() - 0.5) * 8,
          by * 8 - 8,
          onGrass
        );
      }
    } else {
      player.dustDist = Math.min(player.dustDist, 12);
    }

    // Check optional Golden Star pickups
    const hitStar = state.collectStarAt(player.x, player.y);
    if (hitStar) {
      addSparks(hitStar.star.x, hitStar.star.y, '#ffd86b', hitStar.allDone ? 36 : 18);
      if (hitStar.allDone) {
        if (sound.bell) sound.bell();
        setMood('excited', '★ All 12 stars!', 4.2);
        addFloater(hitStar.star.x, hitStar.star.y - 12, '★ All 12 stars!', { color: '#ffd86b' });
        addFloater(hitStar.star.x, hitStar.star.y - 12, '+2 oil', { color: '#fff3d1', delay: 0.18, dy: -17 });
        toast('★ Star Collector! All 12 golden stars found (+2 oil)!');
      } else {
        sound.coin(hitStar.count % 6);
        if (hitStar.bonusOil && sound.bell) sound.bell();
        setMood('excited', `★ ${hitStar.count}/${hitStar.total}!`, 2.2);
        addFloater(hitStar.star.x, hitStar.star.y - 12, '★ Star!', { color: '#ffd86b' });
        if (hitStar.bonusOil) {
          addFloater(hitStar.star.x, hitStar.star.y - 12, `+${hitStar.bonusOil} oil`, { color: '#86efac', delay: 0.18, dy: -17 });
        }
        toast(hitStar.bonusOil
          ? `★ Golden star ${hitStar.count}/${hitStar.total}! Milestone bonus: +${hitStar.bonusOil} oil!`
          : `★ Golden star ${hitStar.count}/${hitStar.total}!`);
      }
      persist();
      updateHud();
    }

    // Gentle NPC roaming
    for (const n of npcs) {
      n.t += dt;
      n.x = n.homeX + Math.sin(n.t * 0.55) * 44;
      n.y = n.homeY + Math.cos(n.t * 0.4) * 18;
    }
    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 90 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    // Footstep dust puffs
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const d = dustPuffs[i];
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= 0.92; d.vy *= 0.92;
      d.life -= dt;
      if (d.life <= 0) dustPuffs.splice(i, 1);
    }
    // Tap-to-walk golden ripples
    for (let i = tapRipples.length - 1; i >= 0; i--) {
      tapRipples[i].life -= dt;
      if (tapRipples[i].life <= 0) tapRipples.splice(i, 1);
    }
    // Floating text popups (pause aging while a modal is covering the cove)
    if (!modal) {
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        if (f.delay > 0) { f.delay -= dt; continue; }
        f.y += f.vy * dt;
        f.vy *= 0.97;
        f.life -= dt;
        if (f.life <= 0) floaters.splice(i, 1);
      }
    }

    drawWorld();
    updateActionButtons();
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!last) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!done) step(dt);
  }

  // ---------- pointer & keyboard controls (strictly separated verbs) ----------
  function worldPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const { scale, ox, oy } = worldLayout();
    return {
      x: clamp((e.clientX - rect.left - ox) / scale, 78, W - 78),
      y: clamp((e.clientY - rect.top - oy) / scale, 88, H - 78),
    };
  }

  canvas.addEventListener('pointerdown', e => {
    if (modal) return;
    const p = worldPoint(e);
    const hitNpc = npcs.find(n => dist(p.x, p.y, n.x, n.y) < 38);
    if (hitNpc) {
      if (dist(player.x, player.y, hitNpc.x, hitNpc.y) < 96) openNpcChat(hitNpc.id);
      else { addTapRipple(hitNpc.x, hitNpc.y + 30); player.target = { x: hitNpc.x, y: hitNpc.y + 30 }; player.pending = () => openNpcChat(hitNpc.id); }
      return;
    }
    const hitZone = ZONES.find(z => dist(p.x, p.y, z.x, z.y) < 62);
    if (hitZone) {
      if (dist(player.x, player.y, hitZone.x, hitZone.y) < hitZone.r) enterZone(hitZone.id);
      else { addTapRipple(hitZone.x, hitZone.y + 38); player.target = { x: hitZone.x, y: hitZone.y + 38 }; player.pending = () => enterZone(hitZone.id); }
      return;
    }
    const hitTile = tileAt(p.x, p.y);
    if (hitTile >= 0) {
      const r = tileRect(hitTile);
      if (dist(player.x, player.y, r.x + r.w / 2, r.y + r.h / 2) < 64) doGarden(hitTile);
      else { addTapRipple(r.x + r.w / 2, r.y + r.h / 2); player.target = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; player.pending = () => doGarden(hitTile); }
      return;
    }
    addTapRipple(p.x, p.y);
    player.target = p;
    player.pending = null;
  });

  root.querySelectorAll('[data-crop]').forEach((b, i) => b.addEventListener('click', () => {
    state.selectCrop(i); sound.tap(); updateHud(); updateActionButtons();
  }));
  $('[data-do="primary"]').addEventListener('click', e => {
    const b = e.currentTarget;
    if (b.dataset.kind === 'zone') enterZone(b.dataset.id);
    else if (b.dataset.kind === 'tile') doGarden(Number(b.dataset.id));
  });
  $('[data-radar]').addEventListener('click', e => {
    if (modal) return;
    const rect = radarCanvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width, ry = (e.clientY - rect.top) / rect.height;
    const tx = clamp(rx * W, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    const ty = clamp(ry * H, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
    addTapRipple(tx, ty);
    player.target = { x: tx, y: ty };
    player.pending = null;
  });
  $('[data-do="talk"]').addEventListener('click', e => openNpcChat(e.currentTarget.dataset.npc));
  $('[data-quests]').addEventListener('click', openQuestBoard);
  $('[data-leave]').addEventListener('click', () => leave('home'));
  $('[data-sail]').addEventListener('click', () => leave('sail'));

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (modal) {
      if (modalKey && !(e.target && e.target.matches && e.target.matches('input,textarea'))) modalKey(e);
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); return leave('home'); }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
      e.preventDefault(); held.add(e.code); return;
    }
    if (e.repeat) return; // guard against key-repeat underflow/double-trigger
    if (/^[1-3]$/.test(e.key)) { e.preventDefault(); state.selectCrop(Number(e.key) - 1); sound.tap(); updateHud(); updateActionButtons(); }
    else if (e.key === ' ') { e.preventDefault(); doGarden(); }
    else if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      const { nearZone } = nearby();
      if (nearZone) enterZone(nearZone.id);
      else toast('Walk near a cove landmark (Pier, Workshop, Kettle, or Lighthouse) and press E.');
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      const { nearNpc } = nearby();
      openNpcChat(nearNpc ? nearNpc.id : 'barnaby');
    } else if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      openQuestBoard();
    }
  }
  function onKeyUp(e) { held.delete(e.code); }
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);

  function leave(next) {
    if (done) return;
    done = true;
    if (modal) { const m = modal; modal = null; m.close(); }
    cancelAnimationFrame(raf);
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    voice.hush();
    sound.stop();
    persist();
    root.remove();
    stage.hidden = true;
    document.body.classList.remove('at-sea');
    cover();
    delete window.__cove;
    host.closed(next === 'sail' ? 'again' : 'home', { island, review: false });
  }

  updateHud();
  drawWorld();
  updateActionButtons();
  last = performance.now();
  raf = requestAnimationFrame(loop);
  window.__cove = { state, updateHud, openCargo, openForge, openKettle, openBeaconFinale, openNpcChat, openQuestBoard, doGarden, close: () => leave('home') };
}
