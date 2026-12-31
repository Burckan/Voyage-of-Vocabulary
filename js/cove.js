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
const COZY_WINDOWS = [
  { x: 214, y: 408, r: 44, color: '255,196,92' },
  { x: 248, y: 408, r: 40, color: '255,212,118' },
  { x: 706, y: 420, r: 48, color: '255,178,78' },
  { x: 738, y: 422, r: 42, color: '255,216,112' },
  { x: 226, y: 122, r: 46, color: '255,216,112' },
];
const ATMOSPHERES = [
  { id: 'auto',   name: 'Auto',          mood: '' },
  { id: 'sunset', name: 'Golden Sunset', mood: 'Golden sunset' },
  { id: 'rain',   name: 'Rainy Harbour', mood: 'Rainy harbour' },
  { id: 'night',  name: 'Starry Night',  mood: 'Starry night' },
];
const ATMO_ICON = id => {
  if (id === 'sunset') return '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 11.5h12M4.5 11.5a3.5 3.5 0 0 1 7 0M8 4v2M3.8 6.2l1.2 1.2M12.2 6.2L11 7.4"/></svg>';
  if (id === 'rain') return '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 9.5h7.2a2.3 2.3 0 0 0 .3-4.6A3.4 3.4 0 0 0 5.5 4a2.6 2.6 0 0 0-1 5.5z"/><path d="M5.5 12l-1 2M8.5 12l-1 2M11.5 12l-1 2"/></svg>';
  if (id === 'night') return '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.8 10.6A4.8 4.8 0 0 1 6.4 3.2a4.8 4.8 0 1 0 5.4 7.4z"/><path d="M11.5 3.2v2.2M10.4 4.3h2.2"/></svg>';
  return '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5"/><path d="M8 3a5 5 0 0 1 0 10z" fill="currentColor" stroke="none"/></svg>';
};
const RAIN_PUDDLES = [
  { x: 118, y: 44, rx: 82, ry: 20 }, { x: 480, y: 32, rx: 220, ry: 16 }, { x: 842, y: 50, rx: 78, ry: 22 },
  { x: 44, y: 204, rx: 22, ry: 82 }, { x: 40, y: 422, rx: 20, ry: 90 },
  { x: 916, y: 212, rx: 22, ry: 90 }, { x: 918, y: 448, rx: 20, ry: 86 },
  { x: 212, y: 604, rx: 116, ry: 16 }, { x: 520, y: 610, rx: 155, ry: 15 }, { x: 800, y: 598, rx: 96, ry: 16 },
  { x: 158, y: 126, rx: 36, ry: 20 }, { x: 318, y: 186, rx: 22, ry: 12 },
  { x: 636, y: 186, rx: 22, ry: 12 }, { x: 318, y: 460, rx: 22, ry: 12 },
  { x: 642, y: 462, rx: 22, ry: 12 },
];
const HARBOUR_PUDDLES = [
  { x: 318, y: 186, rx: 24, ry: 11 },
  { x: 636, y: 186, rx: 23, ry: 10 },
  { x: 318, y: 460, rx: 25, ry: 11 },
  { x: 642, y: 462, rx: 24, ry: 10 },
];
const NIGHT_STARS = Array.from({ length: 42 }, (_, i) => ({
  x: 16 + ((i * 139 + 29) % (W - 32)),
  y: i < 24 ? 10 + ((i * 31) % 72) : H - 62 + ((i * 23) % 52),
  r: i % 5 === 0 ? 2.1 : i % 2 === 0 ? 1.5 : 1.1,
  phase: i * 0.85,
}));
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
const SHORELINE_FOAM = [
  { x: 322, y: 84, len: 24, angle: -0.28, nx: -0.27, ny: -0.96, phase: 0.2 },
  { x: 416, y: 66, len: 26, angle: 0.08, nx: 0.08, ny: -1.0, phase: 1.3 },
  { x: 516, y: 84, len: 24, angle: 0.14, nx: 0.14, ny: -0.99, phase: 2.4 },
  { x: 608, y: 84, len: 22, angle: -0.18, nx: -0.18, ny: -0.98, phase: 3.5 },
  { x: 826, y: 128, len: 22, angle: 0.85, nx: 0.75, ny: -0.66, phase: 0.9 },
  { x: 864, y: 236, len: 22, angle: 1.52, nx: 1.0, ny: 0.05, phase: 2.1 },
  { x: 860, y: 326, len: 24, angle: 1.48, nx: 0.99, ny: 0.09, phase: 3.2 },
  { x: 896, y: 422, len: 24, angle: 1.65, nx: 0.99, ny: 0.08, phase: 4.3 },
  { x: 862, y: 518, len: 24, angle: 2.28, nx: 0.76, ny: 0.65, phase: 5.1 },
  { x: 758, y: 578, len: 26, angle: 2.86, nx: 0.28, ny: 0.96, phase: 0.6 },
  { x: 638, y: 568, len: 24, angle: 3.1, nx: 0.04, ny: 1.0, phase: 1.8 },
  { x: 522, y: 594, len: 26, angle: 3.16, nx: -0.02, ny: 1.0, phase: 2.9 },
  { x: 386, y: 562, len: 24, angle: 3.05, nx: 0.09, ny: 0.99, phase: 4.0 },
  { x: 256, y: 588, len: 26, angle: 3.24, nx: -0.1, ny: 0.99, phase: 5.2 },
  { x: 132, y: 544, len: 24, angle: 3.85, nx: -0.65, ny: 0.76, phase: 1.1 },
  { x: 74, y: 444, len: 24, angle: -1.62, nx: -0.99, ny: 0.05, phase: 2.3 },
  { x: 106, y: 346, len: 22, angle: -1.52, nx: -1.0, ny: -0.05, phase: 3.6 },
  { x: 88, y: 252, len: 24, angle: -1.35, nx: -0.97, ny: -0.22, phase: 4.7 },
  { x: 136, y: 180, len: 20, angle: -0.95, nx: -0.81, ny: -0.58, phase: 5.8 },
];
const MOORED_BOAT = { x: 158, y: 122, bollardX: 188, bollardY: 114 };
const CONSTELLATION_EDGES = [
  [10, 0], [0, 1], [1, 8], [8, 2], [2, 3], [3, 11],
  [11, 7], [7, 6], [6, 9], [9, 5], [5, 4], [4, 10],
  [1, 2], [5, 6], [0, 4], [3, 7],
];
const CONSTELLATION_RING = [10, 0, 1, 8, 2, 3, 11, 7, 6, 9, 5, 4];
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

// ---------- Stefan 2.5D visual craft data (pre-allocated, zero per-frame allocations) ----------
// Painted island shoreline contour (protects pier deck & lighthouse dome while keeping surrounding harbour open for planar water).
const COVE_COAST_POLY = [
  [168, 108], [206, 72], [286, 134], [314, 96], [368, 76], [430, 68], [508, 86], [596, 84], [666, 94],
  [702, 66], [774, 66], [828, 118], [860, 174], [866, 232], [854, 294], [864, 344], [896, 412], [886, 474],
  [856, 524], [804, 560], [754, 578], [686, 572], [632, 566], [572, 584], [516, 594], [444, 574], [384, 562],
  [322, 578], [252, 588], [182, 568], [128, 540], [92, 492], [74, 438], [94, 386], [108, 342], [86, 286],
  [88, 242], [136, 186], [194, 166], [248, 158],
];

// Layered animated planar harbour ripple bands (3 depth tiers across all 4 coastal water zones).
const WATER_RIPPLE_BANDS = [
  // North harbour bay & pier pocket
  { x: 56,  y: 26,  w: 54, tier: 0, speed: 0.72, phase: 0.2 }, { x: 158, y: 18,  w: 62, tier: 0, speed: 0.64, phase: 1.1 },
  { x: 266, y: 34,  w: 56, tier: 1, speed: 0.85, phase: 2.0 }, { x: 378, y: 24,  w: 68, tier: 0, speed: 0.68, phase: 2.9 },
  { x: 492, y: 38,  w: 74, tier: 1, speed: 0.82, phase: 3.7 }, { x: 616, y: 26,  w: 64, tier: 0, speed: 0.70, phase: 4.5 },
  { x: 742, y: 32,  w: 58, tier: 1, speed: 0.88, phase: 5.2 }, { x: 868, y: 36,  w: 62, tier: 0, speed: 0.66, phase: 0.8 },
  { x: 96,  y: 78,  w: 48, tier: 1, speed: 0.90, phase: 1.7 }, { x: 146, y: 146, w: 46, tier: 2, speed: 1.05, phase: 2.6 },
  { x: 204, y: 148, w: 38, tier: 2, speed: 1.10, phase: 3.4 }, { x: 846, y: 84,  w: 48, tier: 1, speed: 0.86, phase: 4.1 },
  // West & east cove channels
  { x: 36,  y: 162, w: 44, tier: 1, speed: 0.78, phase: 1.4 }, { x: 34,  y: 256, w: 40, tier: 2, speed: 0.95, phase: 2.3 },
  { x: 42,  y: 348, w: 44, tier: 1, speed: 0.84, phase: 3.2 }, { x: 36,  y: 444, w: 42, tier: 2, speed: 0.92, phase: 4.6 },
  { x: 46,  y: 536, w: 50, tier: 1, speed: 0.80, phase: 5.5 },
  { x: 916, y: 144, w: 46, tier: 1, speed: 0.82, phase: 0.5 }, { x: 912, y: 238, w: 44, tier: 2, speed: 0.96, phase: 1.9 },
  { x: 918, y: 332, w: 42, tier: 1, speed: 0.86, phase: 2.8 }, { x: 924, y: 432, w: 40, tier: 2, speed: 0.98, phase: 3.9 },
  { x: 906, y: 528, w: 52, tier: 1, speed: 0.79, phase: 4.8 },
  // South foreground harbour bay
  { x: 118, y: 586, w: 66, tier: 1, speed: 0.84, phase: 0.6 }, { x: 226, y: 614, w: 74, tier: 2, speed: 0.96, phase: 1.5 },
  { x: 334, y: 598, w: 68, tier: 1, speed: 0.88, phase: 2.4 }, { x: 448, y: 618, w: 82, tier: 2, speed: 1.02, phase: 3.3 },
  { x: 562, y: 604, w: 72, tier: 1, speed: 0.86, phase: 4.2 }, { x: 676, y: 616, w: 76, tier: 2, speed: 0.98, phase: 5.1 },
  { x: 790, y: 596, w: 64, tier: 1, speed: 0.83, phase: 5.9 }, { x: 882, y: 618, w: 58, tier: 2, speed: 0.94, phase: 1.0 },
  { x: 174, y: 572, w: 48, tier: 0, speed: 0.74, phase: 3.6 }, { x: 486, y: 588, w: 56, tier: 0, speed: 0.72, phase: 0.3 },
  { x: 726, y: 584, w: 52, tier: 0, speed: 0.76, phase: 2.1 }, { x: 394, y: 576, w: 44, tier: 0, speed: 0.78, phase: 4.9 },
];

// Shimmering vertical water light reflection pillars (lanterns, lighthouse, celestial sky path).
const WATER_LIGHT_PILLARS = [
  { x: 742, y: 8,   h: 58, w: 32, slices: 8,  phase: 0.4, kind: 'lighthouse' },
  { x: 888, y: 126, h: 92, w: 28, slices: 10, phase: 1.7, kind: 'lighthouse' },
  { x: 158, y: 124, h: 52, w: 22, slices: 7,  phase: 2.3, kind: 'lantern' },
  { x: 146, y: 48,  h: 56, w: 24, slices: 7,  phase: 3.1, kind: 'lantern' },
  { x: 242, y: 574, h: 58, w: 34, slices: 8,  phase: 4.0, kind: 'lantern' },
  { x: 726, y: 572, h: 60, w: 36, slices: 8,  phase: 5.2, kind: 'lantern' },
  { x: 472, y: 4,   h: 64, w: 72, slices: 9,  phase: 0.9, kind: 'sky' },
  { x: 492, y: 580, h: 56, w: 66, slices: 8,  phase: 2.8, kind: 'sky' },
];

// Soft angled diagonal volumetric light shafts (sunbeams / moonbeams) sweeping across the cove.
const VOLUMETRIC_RAYS = [
  { x: 148, y: 215, rx: 56, ry: 270, angle: 0.46, speed: 0.14, phase: 0.3, weight: 0.85 },
  { x: 302, y: 238, rx: 74, ry: 310, angle: 0.48, speed: 0.17, phase: 1.6, weight: 1.00 },
  { x: 458, y: 220, rx: 64, ry: 295, angle: 0.47, speed: 0.15, phase: 2.9, weight: 0.92 },
  { x: 618, y: 246, rx: 82, ry: 325, angle: 0.49, speed: 0.13, phase: 4.1, weight: 1.05 },
  { x: 774, y: 210, rx: 62, ry: 280, angle: 0.46, speed: 0.18, phase: 5.3, weight: 0.88 },
  { x: 882, y: 268, rx: 48, ry: 240, angle: 0.50, speed: 0.16, phase: 0.9, weight: 0.72 },
];

// Deterministic coastal grass tufts & shore reeds framing cove margins (strictly clear of garden, roads, doors).
const COASTAL_GRASS = [
  // North meadow & shore edge
  { x: 344, y: 146, blades: 4, h: 11, spread: 8, reed: false, speed: 1.90, tint: 0 },
  { x: 392, y: 116, blades: 4, h: 12, spread: 9, reed: true,  speed: 1.70, tint: 1 },
  { x: 438, y: 108, blades: 3, h: 10, spread: 7, reed: false, speed: 2.10, tint: 0 },
  { x: 516, y: 112, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.80, tint: 2 },
  { x: 568, y: 118, blades: 3, h: 10, spread: 7, reed: false, speed: 2.00, tint: 1 },
  { x: 612, y: 114, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.65, tint: 0 },
  { x: 468, y: 186, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.20, tint: 1 },
  { x: 534, y: 192, blades: 3, h: 9,  spread: 7, reed: false, speed: 1.95, tint: 0 },
  // West coast & meadow margin
  { x: 138, y: 214, blades: 4, h: 12, spread: 9, reed: true,  speed: 1.75, tint: 1 },
  { x: 126, y: 266, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.65, tint: 2 },
  { x: 148, y: 318, blades: 3, h: 10, spread: 8, reed: false, speed: 2.05, tint: 0 },
  { x: 136, y: 368, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.80, tint: 1 },
  { x: 112, y: 422, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.60, tint: 2 },
  { x: 142, y: 478, blades: 4, h: 11, spread: 8, reed: false, speed: 1.90, tint: 0 },
  { x: 174, y: 526, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.70, tint: 1 },
  { x: 264, y: 268, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.15, tint: 0 },
  { x: 222, y: 326, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.00, tint: 1 },
  // East coast & cliff margin
  { x: 668, y: 174, blades: 3, h: 10, spread: 7, reed: false, speed: 2.05, tint: 1 },
  { x: 822, y: 238, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.70, tint: 2 },
  { x: 828, y: 294, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.85, tint: 0 },
  { x: 834, y: 356, blades: 3, h: 11, spread: 8, reed: false, speed: 2.00, tint: 1 },
  { x: 858, y: 416, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.65, tint: 2 },
  { x: 834, y: 478, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.80, tint: 0 },
  { x: 786, y: 522, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.75, tint: 1 },
  { x: 706, y: 282, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.10, tint: 0 },
  { x: 734, y: 332, blades: 3, h: 9,  spread: 7, reed: false, speed: 1.95, tint: 1 },
  // South coastal grass & beach reeds
  { x: 266, y: 544, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.70, tint: 2 },
  { x: 322, y: 522, blades: 3, h: 10, spread: 8, reed: false, speed: 2.00, tint: 0 },
  { x: 386, y: 534, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.80, tint: 1 },
  { x: 444, y: 542, blades: 3, h: 11, spread: 8, reed: false, speed: 2.10, tint: 0 },
  { x: 514, y: 552, blades: 4, h: 13, spread: 9, reed: true,  speed: 1.68, tint: 2 },
  { x: 562, y: 536, blades: 3, h: 10, spread: 7, reed: false, speed: 1.95, tint: 1 },
  { x: 642, y: 536, blades: 4, h: 12, spread: 9, reed: true,  speed: 1.78, tint: 0 },
  { x: 696, y: 544, blades: 4, h: 12, spread: 8, reed: true,  speed: 1.72, tint: 1 },
  { x: 432, y: 472, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.15, tint: 0 },
  { x: 538, y: 474, blades: 3, h: 9,  spread: 7, reed: false, speed: 2.05, tint: 1 },
];

// Ground contact AO footprint offsets for interactive stations & painted lantern posts.
const ZONE_AO = {
  pier:       { dx: -6, dy: 24, rx: 56, ry: 20, alpha: 0.48 },
  lighthouse: { dx: 6,  dy: 34, rx: 58, ry: 23, alpha: 0.58 },
  kettle:     { dx: 0,  dy: 32, rx: 54, ry: 20, alpha: 0.54 },
  workshop:   { dx: 4,  dy: 34, rx: 58, ry: 22, alpha: 0.56 },
};
const POST_AO = [
  { x: 348, y: 240, rx: 12, ry: 4.8, a: 0.52 },
  { x: 612, y: 240, rx: 12, ry: 4.8, a: 0.52 },
  { x: 348, y: 414, rx: 12, ry: 4.8, a: 0.52 },
  { x: 612, y: 414, rx: 12, ry: 4.8, a: 0.52 },
  { x: 300, y: 424, rx: 13, ry: 5.0, a: 0.44 },
  { x: 672, y: 426, rx: 13, ry: 5.0, a: 0.44 },
  { x: 744, y: 460, rx: 14, ry: 5.2, a: 0.44 },
];
const ATMO_POOL_SIZE = 30;

// Soft elliptical dark-indigo radial ambient occlusion contact shadow (zero allocations).
function drawContactAO(ctx, x, y, rx, ry, intensity = 1) {
  if (rx <= 0.5 || ry <= 0.5 || intensity <= 0.01) return;
  const k = clamp(intensity, 0, 1.35);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(10,18,38,${(0.44 * k).toFixed(3)})`);
  g.addColorStop(0.42, `rgba(12,22,46,${(0.27 * k).toFixed(3)})`);
  g.addColorStop(0.76, `rgba(16,28,54,${(0.10 * k).toFixed(3)})`);
  g.addColorStop(1, 'rgba(16,28,54,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Multi-stop additive emissive bloom halo (invoke within globalCompositeOperation = 'lighter').
function drawEmissiveBloom(ctx, x, y, r, innerRgb, outerRgb, alpha) {
  if (r <= 1 || alpha <= 0.005) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,252,232,${clamp(alpha * 0.85, 0, 0.95).toFixed(3)})`);
  g.addColorStop(0.24, `rgba(${innerRgb},${clamp(alpha * 0.54, 0, 0.85).toFixed(3)})`);
  g.addColorStop(0.58, `rgba(${outerRgb},${clamp(alpha * 0.21, 0, 0.65).toFixed(3)})`);
  g.addColorStop(1, `rgba(${outerRgb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Trace outer-sea-minus-island path for evenodd planar harbour water clipping.
function traceWaterMask(ctx, usePainted) {
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  if (usePainted) {
    const pts = COVE_COAST_POLY, n = pts.length;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  } else {
    ctx.roundRect(56, 60, W - 112, H - 120, 74);
  }
}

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
        <button type="button" class="cove-atmo is-auto" data-atmo data-mode="auto" aria-label="Atmosphere: Auto. Press V to switch" title="Switch atmosphere (V)"><span data-atmo-icon aria-hidden="true">${ATMO_ICON('auto')}</span><strong data-atmo-label>Auto</strong></button>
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
      <p class="cove-keys">Move: WASD / Arrows or tap map · Garden: Space · Zone: E · Talk: T · Quests: Q · Sky: V</p>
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

  const MAX_SPARKS = 90, sparks = [];
  const MAX_DUST = 24, dustPuffs = [];
  const MAX_RIPPLES = 8, tapRipples = [];
  const MAX_FLOATERS = 20, floaters = [];
  const MAX_RAIN = 84;
  const rainDrops = Array.from({ length: MAX_RAIN }, (_, i) => ({
    x: ((i * 113) % (W + 140)) - 40,
    y: (i * 89) % H,
    len: 14 + (i % 5) * 4.2,
    speed: 370 + (i % 6) * 42,
    alpha: 0.22 + (i % 4) * 0.08,
    width: i % 3 === 0 ? 1.55 : 1.05,
  }));
  const MAX_RAIN_RIPPLES = 28;
  const rainRipples = Array.from({ length: MAX_RAIN_RIPPLES }, (_, i) => {
    const z = RAIN_PUDDLES[i % RAIN_PUDDLES.length];
    return {
      x: z.x + (((i * 37) % 100) / 100 - 0.5) * 2 * z.rx,
      y: z.y + (((i * 53) % 100) / 100 - 0.5) * 2 * z.ry,
      age: (i / MAX_RAIN_RIPPLES) * 1.15,
      max: 0.95 + (i % 4) * 0.18,
      maxR: 11 + (i % 5) * 3.5,
      zoneIdx: i % RAIN_PUDDLES.length,
    };
  });
  // Pre-allocated particle pool: drifting golden fireflies (Night/Golden) & sunlit sea-spray motes (Dawn/Day/Rain).
  const atmoPool = Array.from({ length: ATMO_POOL_SIZE }, (_, i) => {
    const coast = i % 2 === 0;
    let hx, hy;
    if (coast) {
      const band = i % 4;
      if (band === 0) { hx = 44 + ((i * 109) % (W - 88)); hy = 28 + ((i * 19) % 56); }
      else if (band === 2) { hx = 52 + ((i * 127) % (W - 104)); hy = H - 72 + ((i * 23) % 50); }
      else if (i % 8 < 4) { hx = 28 + ((i * 17) % 72); hy = 128 + ((i * 67) % (H - 256)); }
      else { hx = W - 98 + ((i * 19) % 70); hy = 128 + ((i * 73) % (H - 256)); }
    } else {
      hx = 84 + ((i * 151) % (W - 168));
      hy = 92 + ((i * 107) % (H - 184));
    }
    return {
      x: hx,
      y: hy,
      homeY: hy,
      vx: 8 + (i % 5) * 3.1,
      r: coast ? 1.7 + (i % 3) * 0.7 : 2.1 + (i % 3) * 0.85,
      phase: i * 1.29,
      twinkleSpd: 2.3 + (i % 5) * 0.55,
      bobAmp: coast ? 7 + (i % 3) * 3.2 : 12 + (i % 4) * 3.5,
      coast,
    };
  });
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
      if (sparks.length >= MAX_SPARKS) sparks.shift();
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
  let done = false, raf = 0, last = 0, time = 0, atmosphere = 'auto', visualNight = state.nightFactor;
  const held = new Set();
  root.dataset.atmo = atmosphere;

  const targetNight = () => (
    atmosphere === 'sunset' ? 0.18
      : atmosphere === 'rain' ? 0.58
        : atmosphere === 'night' ? 0.98
          : state.nightFactor
  );

  function setAtmosphere(mode, { announce = true } = {}) {
    const nextId = mode === undefined
      ? ATMOSPHERES[(ATMOSPHERES.findIndex(a => a.id === atmosphere) + 1) % ATMOSPHERES.length].id
      : mode;
    const spec = ATMOSPHERES.find(a => a.id === nextId);
    if (!spec) return atmosphere;
    atmosphere = spec.id;
    visualNight = targetNight();
    root.dataset.atmo = atmosphere;
    const btn = $('[data-atmo]');
    if (btn) {
      btn.dataset.mode = atmosphere;
      const toneClass = atmosphere === 'sunset' ? 'is-sunset is-golden' : `is-${atmosphere}`;
      btn.className = `cove-atmo ${toneClass}`;
      btn.setAttribute('aria-label', `Atmosphere: ${spec.name}. Press V to switch`);
      const iconEl = btn.querySelector('[data-atmo-icon]');
      const labelEl = btn.querySelector('[data-atmo-label]');
      if (iconEl) iconEl.innerHTML = ATMO_ICON(atmosphere);
      if (labelEl) labelEl.textContent = spec.name;
    }
    if (announce) {
      sound.tap();
      toast(`Atmosphere: ${spec.name}`);
    }
    updateHud();
    if (!done && !modal) drawWorld();
    return atmosphere;
  }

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
      const atmoSpec = ATMOSPHERES.find(a => a.id === atmosphere);
      const skyLabel = (atmoSpec && atmoSpec.mood)
        || (state.starCollector ? '★ Star Collector' : state.nightFactor >= 0.72 ? 'Lantern night' : state.nightFactor >= 0.35 ? 'Twilight glow' : 'Golden dusk');
      const baseMood = state.energy < 20 ? 'oops' : state.canFlyBeacon ? 'proud' : 'neutral';
      if (baseMood !== moodName) { moodName = baseMood; $('[data-face]').innerHTML = MOOD_FACE(baseMood); }
      $('[data-mood-text]').textContent = state.energy < 20 ? 'Need tea!' : skyLabel;
    }
    if (sound && sound.energy && !modal) sound.energy(0.22 + visualNight * 0.28);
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
    let pauseTimer = 0, lastRes = null, finished = false, cargoReward = null, finishTimer = 0, cargoTime = 0;
    const MAX_CARGO_SPLASH = 48, splashes = [];
    const MAX_CARGO_SPARKS = 44, cargoSparks = [];
    const MAX_CARGO_POPUPS = 10, popups = [];

    const addSplash = (x, y, count = 14, color = '#e6f7ff') => {
      for (let i = 0; i < count; i++) {
        if (splashes.length >= MAX_CARGO_SPLASH) splashes.shift();
        const a = -Math.PI * (0.14 + Math.random() * 0.72);
        const sp = 52 + Math.random() * 98;
        splashes.push({ x: x + (Math.random() - 0.5) * 28, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24, r: 2 + Math.random() * 2.4, life: 0.58 + Math.random() * 0.2, max: 0.78, color });
      }
    };
    const addCargoSparks = (x, y, count = 26) => {
      const palette = ['#ffd86b', '#fff5cc', '#f5b530', '#ffe38f'];
      for (let i = 0; i < count; i++) {
        if (cargoSparks.length >= MAX_CARGO_SPARKS) cargoSparks.shift();
        const a = Math.random() * Math.PI * 2, sp = 42 + Math.random() * 116;
        cargoSparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 36, r: 2.4 + Math.random() * 2.6, life: 0.72 + Math.random() * 0.25, max: 0.97, color: palette[i % palette.length], star: i % 3 === 0 });
      }
    };
    const addCargoPopup = (x, y, text, { color = '#ffd86b', scale = 1, delay = 0 } = {}) => {
      if (popups.length >= MAX_CARGO_POPUPS) popups.shift();
      popups.push({ x: clamp(x, 74, mc.width - 74), y: clamp(y, 34, mc.height - 46), text, color, scale, delay, life: 1.05, max: 1.05, vy: -38 });
    };

    function updateCargoStat() {
      const w = game.wave;
      const round = w ? w.round : game.pool.length;
      const parts = [`Wave ${round}/${game.pool.length}`, `${game.score} pts`];
      if (game.streak >= 2) parts.push(`${game.streak}× streak`);
      if (w && w.golden) parts.push('★ 2× Golden');
      statEl.textContent = parts.join(' · ');
    }

    function syncWave() {
      const w = game.wave;
      if (!w) return finishCargo();
      updateCargoStat();
      const body = w.kind === 'sentence'
        ? esc(w.prompt).replace('___', '<span class="mini-gap">___</span>')
        : `Catch the <b>correct form</b>: ${esc(w.prompt)}`;
      promptEl.innerHTML = w.golden
        ? `<span style="color:#b87414;font-weight:750">★ Golden Bonus (2× pts):</span> ${body}`
        : body;
      laneBtns.forEach((b, i) => {
        b.textContent = w.crates[i].text;
        b.classList.toggle('is-active', game.lane === i);
      });
    }

    function finishCargo() {
      if (finished) return;
      finished = true;
      clearTimeout(finishTimer);
      finishTimer = 0;
      const gainReady = 12 + game.caught * 4 + game.goldenCaught * 4;
      const gainOil = (game.caught >= 3 ? 2 : 1) + game.goldenCaught;
      cargoReward = { oil: gainOil, ready: gainReady };
      state.addReadiness(gainReady);
      state.oil += gainOil;
      noteQuest('zone');
      persist({ catches: 1 });
      sound.right(game.caught >= 4 ? 3 : 1);
      const extras = [];
      if (game.bestStreak >= 2) extras.push(`best streak ${game.bestStreak}×`);
      if (game.goldenCaught > 0) extras.push(`${game.goldenCaught} golden bonus`);
      box.innerHTML = `<div class="mini-done"><h2>Cargo haul complete</h2>
        <p class="means">Caught <b>${game.caught} of ${game.pool.length}</b> IELTS crates · ${game.score} points${extras.length ? ` (${extras.join(' · ')})` : ''}.</p>
        <p class="mini-reward">+${gainOil} lantern oil · +${gainReady}% cove readiness</p>
        <button type="button" class="main" data-first data-close>Back to the cove</button></div>`;
      box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
    }

    function onResolve(res) {
      lastRes = res;
      pauseTimer = 1.25;
      updateCargoStat();
      const bx = game.lane * 180 + 90, by = 224;
      if (res.ok) {
        addSplash(bx, by, res.golden ? 20 : 14);
        if (res.golden) {
          addCargoSparks(bx, by - 16, 28);
          if (sound.bell) sound.bell();
          sound.right(Math.min(4, Math.max(2, game.streak)));
          addCargoPopup(bx, by - 46, '★ x2 GOLDEN!', { color: '#ffd86b', scale: 1.15 });
          if (res.streak >= 2) addCargoPopup(bx, by - 22, `${res.streak}× STREAK!`, { color: '#fff4c2', scale: 1.0, delay: 0.1 });
          else addCargoPopup(bx, by - 22, `+${res.points}`, { color: '#fff4c2', scale: 0.95, delay: 0.1 });
          fbEl.className = 'mini-feedback is-good';
          fbEl.textContent = `Golden bonus catch “${res.right}” (2× pts, +${res.points})!`;
        } else {
          sound.right(game.streak);
          if (res.streak >= 2) {
            addCargoPopup(bx, by - 42, `${res.streak}× STREAK!`, { color: '#ffd86b', scale: 1.08 });
            addCargoPopup(bx, by - 18, `+${res.points}`, { color: '#a7f3d0', scale: 0.92, delay: 0.09 });
          } else {
            addCargoPopup(bx, by - 32, `+${res.points}`, { color: '#fff4c2', scale: 0.96 });
          }
          fbEl.className = 'mini-feedback is-good';
          fbEl.textContent = `Caught “${res.right}” (+${res.points} pts)!`;
        }
        const spoken = res.kind === 'sentence' ? fill(res.item.s, res.item.p) : res.item.p;
        if (hasVoice(spoken)) voice.say(spoken);
      } else {
        addSplash(bx, by + 2, 10, '#ffd4d9');
        addCargoPopup(bx, by - 28, 'MISS', { color: '#ff9aa6', scale: 0.96 });
        sound.miss();
        fbEl.className = 'mini-feedback is-bad';
        fbEl.textContent = `Missed — caught “${res.chosen}”, wanted “${res.right}”.`;
      }
      if (game.over) finishTimer = setTimeout(finishCargo, 1150);
    }

    laneBtns.forEach((b, i) => b.addEventListener('click', () => {
      if (pauseTimer > 0 || finished) return;
      game.setLane(i);
      sound.tap();
      laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === i));
    }));

    function drawCargo(dt) {
      if (finished) return;
      cargoTime += dt;
      const calm = reduced();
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
      // Step water splash droplets, golden burst sparks, and floating popups
      for (let i = splashes.length - 1; i >= 0; i--) {
        const p = splashes[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
        if (p.life <= 0) splashes.splice(i, 1);
      }
      for (let i = cargoSparks.length - 1; i >= 0; i--) {
        const s = cargoSparks[i];
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 120 * dt; s.vx *= 0.97; s.life -= dt;
        if (s.life <= 0) cargoSparks.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const f = popups[i];
        if (f.delay > 0) { f.delay -= dt; continue; }
        f.y += f.vy * dt; f.vy *= 0.96; f.life -= dt;
        if (f.life <= 0) popups.splice(i, 1);
      }
      // Render water, subtle tide ripples, 3 channels, drifting crates, boat
      mctx.clearRect(0, 0, mc.width, mc.height);
      const grad = mctx.createLinearGradient(0, 0, 0, mc.height);
      grad.addColorStop(0, '#a8d5e5'); grad.addColorStop(1, '#2b6b84');
      mctx.fillStyle = grad; mctx.fillRect(0, 0, mc.width, mc.height);
      mctx.strokeStyle = 'rgba(255,255,255,.22)'; mctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const ry = ((i * 38 + (calm ? 0 : cargoTime * 28)) % (mc.height + 24)) - 12;
        const rx = 24 + (i * 73) % (mc.width - 76);
        mctx.beginPath(); mctx.moveTo(rx, ry); mctx.quadraticCurveTo(rx + 18, ry - 3, rx + 36, ry); mctx.stroke();
      }
      for (let i = 1; i < 3; i++) {
        mctx.strokeStyle = 'rgba(255,255,255,.35)'; mctx.setLineDash([6, 6]);
        mctx.beginPath(); mctx.moveTo(i * 180, 0); mctx.lineTo(i * 180, mc.height); mctx.stroke();
      }
      mctx.setLineDash([]);
      if (game.wave) {
        const cy = 28 + game.wave.y * 172;
        const glowPulse = calm ? 0.65 : 0.55 + 0.45 * Math.sin(cargoTime * 7);
        for (const c of game.wave.crates) {
          const cx = c.lane * 180 + 90;
          const isGoldenGlow = lastRes ? !!c.golden : !!game.wave.golden;
          if (isGoldenGlow) {
            const rg = mctx.createRadialGradient(cx, cy, 12, cx, cy, 90);
            rg.addColorStop(0, `rgba(255,216,107,${(0.45 + glowPulse * 0.25).toFixed(2)})`);
            rg.addColorStop(1, 'rgba(255,216,107,0)');
            mctx.fillStyle = rg;
            mctx.beginPath(); mctx.ellipse(cx, cy, 94, 40, 0, 0, Math.PI * 2); mctx.fill();
          }
          if (lastRes) {
            mctx.fillStyle = c.right ? (c.golden ? '#c98a00' : '#28734a') : c.lane === game.lane ? '#bc2130' : '#f0dfb0';
          } else if (isGoldenGlow) {
            const cg = mctx.createLinearGradient(cx, cy - 22, cx, cy + 22);
            cg.addColorStop(0, '#fff7cf'); cg.addColorStop(1, '#f5c242');
            mctx.fillStyle = cg;
          } else {
            mctx.fillStyle = '#f0dfb0';
          }
          mctx.strokeStyle = isGoldenGlow ? '#b87414' : '#142238';
          mctx.lineWidth = isGoldenGlow ? 2.6 : 2;
          mctx.beginPath(); mctx.roundRect(cx - 76, cy - 22, 152, 44, 8); mctx.fill(); mctx.stroke();
          if (isGoldenGlow && (!lastRes || c.golden)) {
            mctx.fillStyle = '#142238';
            mctx.beginPath(); mctx.roundRect(cx - 24, cy - 31, 48, 15, 7); mctx.fill();
            mctx.fillStyle = '#ffd86b';
            mctx.font = '800 9.5px -apple-system, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
            mctx.fillText('★ 2×', cx, cy - 23.5);
          }
          mctx.fillStyle = lastRes && (c.right || c.lane === game.lane) ? '#fff' : '#142238';
          mctx.font = '600 13px -apple-system, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
          const label = c.text.length > 21 ? c.text.slice(0, 20) + '…' : c.text;
          mctx.fillText(label, cx, cy);
        }
      }
      // Player boat + water wake at bottom
      const bx = game.lane * 180 + 90, by = 232;
      mctx.strokeStyle = 'rgba(255,255,255,.42)'; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.ellipse(bx, by + 16, 32 + (calm ? 0 : Math.sin(cargoTime * 5) * 3), 5, 0, 0, Math.PI * 2); mctx.stroke();
      mctx.fillStyle = '#bc2130'; mctx.beginPath(); mctx.moveTo(bx - 30, by); mctx.lineTo(bx + 30, by); mctx.lineTo(bx + 20, by + 16); mctx.lineTo(bx - 20, by + 16); mctx.closePath(); mctx.fill();
      mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(bx, by - 22); mctx.lineTo(bx + 18, by - 2); mctx.lineTo(bx, by - 2); mctx.closePath(); mctx.fill();
      // Water splash droplets
      for (const p of splashes) {
        mctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        mctx.fillStyle = p.color;
        mctx.beginPath(); mctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); mctx.fill();
      }
      // Golden burst sparks
      for (const s of cargoSparks) {
        mctx.globalAlpha = clamp(s.life / s.max, 0, 1);
        mctx.fillStyle = s.color;
        if (s.star) {
          drawStarShape(mctx, s.x, s.y, s.r * 2.1, s.r * 0.9, cargoTime * 4);
          mctx.fill();
        } else {
          mctx.beginPath(); mctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); mctx.fill();
        }
      }
      // Floating combo / x2 popups inside the mini-game canvas
      for (const f of popups) {
        if (f.delay > 0) continue;
        const p = clamp(f.life / f.max, 0, 1);
        const elapsed = 1 - p;
        const pop = elapsed < 0.16 ? 0.72 + (elapsed / 0.16) * 0.38 : 1;
        mctx.save();
        mctx.translate(f.x, f.y);
        mctx.scale(pop * f.scale, pop * f.scale);
        mctx.globalAlpha = p < 0.3 ? p / 0.3 : 1;
        mctx.font = '800 15px -apple-system, BlinkMacSystemFont, sans-serif';
        mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
        mctx.lineJoin = 'round'; mctx.lineWidth = 4; mctx.strokeStyle = 'rgba(14,24,42,.92)';
        mctx.strokeText(f.text, 0, 0);
        mctx.fillStyle = f.color;
        mctx.fillText(f.text, 0, 0);
        mctx.restore();
      }
      mctx.globalAlpha = 1;
    }

    syncWave();
    showModal(box, {
      label: 'Pier Cargo Catch',
      tick: drawCargo,
      onClose: () => {
        clearTimeout(finishTimer);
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
      <div class="mini-canvas-wrap" style="background:#162235"><canvas class="mini-canvas" width="540" height="118"></canvas></div>
      <div class="forge-stage" data-stage></div>
      <p class="mini-feedback" data-fb role="status"></p>
    </div>`);
    const statEl = box.querySelector('[data-stat]'), promptEl = box.querySelector('[data-prompt]'), stageEl = box.querySelector('[data-stage]'), fbEl = box.querySelector('[data-fb]');
    const fc = box.querySelector('canvas'), fctx = fc.getContext('2d');
    let forgeReward = null, forgeTime = 0, hammerGlow = 0, hammerSwing = 0, anvilShake = 0, inspectFlash = 0, inspectFlashCol = '#ffd86b';
    const MAX_FORGE_SPARKS = 56, forgeSparks = [];
    const MAX_FORGE_POPUPS = 8, forgePopups = [];

    const addForgeSparks = (x, y, count = 20, hot = true) => {
      const palette = hot ? ['#fff7cc', '#ffd86b', '#f59e0b', '#fb7185'] : ['#bae6fd', '#86efac', '#fff5cc'];
      for (let i = 0; i < count; i++) {
        if (forgeSparks.length >= MAX_FORGE_SPARKS) forgeSparks.shift();
        const a = -Math.PI * (0.08 + Math.random() * 0.84) + (Math.random() - 0.5) * 0.5;
        const sp = 75 + Math.random() * 175;
        const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 25;
        forgeSparks.push({ x, y, px: x, py: y, vx, vy, r: 1.8 + Math.random() * 2.2, life: 0.42 + Math.random() * 0.28, max: 0.7, color: palette[i % palette.length] });
      }
    };
    const addForgePopup = (x, y, text, { color = '#ffd86b', scale = 1 } = {}) => {
      if (forgePopups.length >= MAX_FORGE_POPUPS) forgePopups.shift();
      forgePopups.push({ x, y, text, color, scale, life: 0.9, max: 0.9, vy: -30 });
    };

    function drawForge(dt) {
      if (game.over) return;
      forgeTime += dt;
      const calm = reduced();
      hammerGlow = Math.max(0, hammerGlow - dt * 2.1);
      hammerSwing = Math.max(0, hammerSwing - dt * 4.2);
      anvilShake = Math.max(0, anvilShake - dt * 6.5);
      inspectFlash = Math.max(0, inspectFlash - dt * 2.8);
      for (let i = forgeSparks.length - 1; i >= 0; i--) {
        const s = forgeSparks[i];
        s.px = s.x; s.py = s.y;
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 310 * dt; s.vx *= 0.96; s.life -= dt;
        if (s.life <= 0) forgeSparks.splice(i, 1);
      }
      for (let i = forgePopups.length - 1; i >= 0; i--) {
        const f = forgePopups[i];
        f.y += f.vy * dt; f.vy *= 0.95; f.life -= dt;
        if (f.life <= 0) forgePopups.splice(i, 1);
      }
      const w = fc.width, h = fc.height, t = game.task;
      const heat = t && t.step === 'forge' ? (t.strikes / t.needStrikes) : 0;
      const sx = calm ? 0 : (Math.random() - 0.5) * anvilShake * 4.5;
      const sy = calm ? 0 : (Math.random() - 0.5) * anvilShake * 3.5;

      fctx.clearRect(0, 0, w, h);
      const bg = fctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#162235'); bg.addColorStop(1, '#2d1e22');
      fctx.fillStyle = bg; fctx.fillRect(0, 0, w, h);
      // Warm hearth & hammer glow bloom
      const glowR = 62 + heat * 46 + hammerGlow * 68;
      const hg = fctx.createRadialGradient(270, 62, 6, 270, 62, glowR);
      hg.addColorStop(0, `rgba(255,216,107,${(0.2 + heat * 0.24 + hammerGlow * 0.42).toFixed(3)})`);
      hg.addColorStop(0.55, `rgba(245,148,48,${(0.1 + heat * 0.14 + hammerGlow * 0.24).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(245,148,48,0)');
      fctx.fillStyle = hg; fctx.fillRect(0, 0, w, h);
      if (inspectFlash > 0.01) {
        fctx.fillStyle = inspectFlashCol;
        fctx.globalAlpha = inspectFlash * 0.16;
        fctx.fillRect(0, 0, w, h);
        fctx.globalAlpha = 1;
      }

      fctx.save();
      fctx.translate(sx, sy);
      // Iron workshop anvil
      fctx.fillStyle = '#364152'; fctx.strokeStyle = '#0e1726'; fctx.lineWidth = 2;
      fctx.beginPath();
      fctx.moveTo(205, 86); fctx.lineTo(335, 86); fctx.lineTo(352, 92); fctx.lineTo(328, 102);
      fctx.lineTo(318, 114); fctx.lineTo(222, 114); fctx.lineTo(214, 102); fctx.lineTo(188, 92);
      fctx.closePath(); fctx.fill(); fctx.stroke();
      fctx.fillStyle = 'rgba(255,220,160,.24)'; fctx.fillRect(216, 88, 108, 3);

      // Brass & glass lantern resting on the anvil
      const lx = 270, ly = 60;
      const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(forgeTime * 5.2);
      fctx.fillStyle = `rgba(255,216,107,${(0.22 + heat * 0.62 + hammerGlow * 0.2).toFixed(2)})`;
      fctx.strokeStyle = '#142238'; fctx.lineWidth = 2;
      fctx.beginPath(); fctx.roundRect(lx - 18, ly - 16, 36, 34, 7); fctx.fill(); fctx.stroke();
      // Glowing filament core inside glass
      fctx.fillStyle = heat > 0 || hammerGlow > 0 ? '#fff6cf' : '#c8d6e5';
      fctx.beginPath(); fctx.arc(lx, ly + 1, 5.5 + heat * 4 + pulse * 1.4 + hammerGlow * 3, 0, Math.PI * 2); fctx.fill();
      // Lantern brass cap & base
      fctx.fillStyle = '#c8892b';
      fctx.beginPath(); fctx.roundRect(lx - 22, ly - 22, 44, 8, 3); fctx.fill(); fctx.stroke();
      fctx.beginPath(); fctx.roundRect(lx - 21, ly + 16, 42, 8, 3); fctx.fill(); fctx.stroke();

      // Blacksmith hammer (swings crisply into the lantern cap on strike!)
      fctx.save();
      fctx.translate(332, 74);
      const restAngle = t && t.step === 'forge' ? -0.32 : -0.62;
      const swingAngle = calm ? restAngle : restAngle - Math.sin(hammerSwing * Math.PI) * 0.78;
      fctx.rotate(swingAngle);
      fctx.fillStyle = '#8b5a2b'; fctx.strokeStyle = '#0e1726'; fctx.lineWidth = 1.8;
      fctx.beginPath(); fctx.roundRect(-4, -52, 8, 56, 3); fctx.fill(); fctx.stroke();
      fctx.fillStyle = hammerGlow > 0.15 ? '#ffd86b' : '#b0bac9';
      fctx.beginPath(); fctx.roundRect(-18, -58, 34, 16, 4); fctx.fill(); fctx.stroke();
      fctx.restore();
      fctx.restore();

      // Strike streak badge in top-right of forge canvas
      if (game.streak >= 1) {
        fctx.fillStyle = 'rgba(20,34,56,.82)';
        fctx.beginPath(); fctx.roundRect(w - 122, 10, 110, 24, 12); fctx.fill();
        fctx.strokeStyle = game.streak >= 3 ? '#ffd86b' : 'rgba(255,216,107,.45)'; fctx.lineWidth = 1.4; fctx.stroke();
        fctx.fillStyle = '#ffd86b'; fctx.font = '800 11.5px -apple-system, sans-serif';
        fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
        fctx.fillText(`★ ${game.streak}× STREAK`, w - 67, 22);
      }
      // Forge spark-burst trails
      for (const s of forgeSparks) {
        const a = clamp(s.life / s.max, 0, 1);
        fctx.globalAlpha = a;
        fctx.strokeStyle = s.color; fctx.lineWidth = s.r; fctx.lineCap = 'round';
        fctx.beginPath(); fctx.moveTo(s.px, s.py); fctx.lineTo(s.x, s.y); fctx.stroke();
      }
      // Floating strike popups
      for (const f of forgePopups) {
        const p = clamp(f.life / f.max, 0, 1);
        fctx.save();
        fctx.translate(f.x, f.y);
        fctx.scale(f.scale, f.scale);
        fctx.globalAlpha = p < 0.35 ? p / 0.35 : 1;
        fctx.font = '800 14px -apple-system, BlinkMacSystemFont, sans-serif';
        fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
        fctx.lineJoin = 'round'; fctx.lineWidth = 3.8; fctx.strokeStyle = 'rgba(14,24,42,.92)';
        fctx.strokeText(f.text, 0, 0);
        fctx.fillStyle = f.color;
        fctx.fillText(f.text, 0, 0);
        fctx.restore();
      }
      fctx.globalAlpha = 1;
    }

    function renderForge() {
      const t = game.task;
      if (!t || game.over) {
        const gainReady = 16 + game.perfect * 4;
        forgeReward = { ready: gainReady };
        state.addReadiness(gainReady);
        noteQuest('zone');
        persist({ forges: 1 });
        sound.lantern(2);
        const streakNote = game.bestStreak >= 2 ? ` · best streak ${game.bestStreak}×` : '';
        box.innerHTML = `<div class="mini-done"><h2>Lanterns forged</h2>
          <p class="means">Forged ${game.pool.length} clean IELTS forms (${game.perfect} flawless${streakNote}) · ${game.score} points.</p>
          <p class="mini-reward">+${gainReady}% cove readiness</p>
          <button type="button" class="main" data-first data-close>Back to the cove</button></div>`;
        box.querySelector('[data-close]').addEventListener('click', () => modal && modal.close());
        return;
      }
      statEl.textContent = `Lantern ${t.round}/${t.total} · ${game.score} pts${game.streak >= 2 ? ` · ${game.streak}× streak` : ''}`;
      if (t.step === 'inspect') {
        promptEl.innerHTML = `<b>Step 1 — Inspect (Q / 1 / 2):</b> tap the <u>broken form</u> to strip it away.<br><span class="means">${esc(t.item.def[0].toUpperCase() + t.item.def.slice(1))}.</span>`;
        stageEl.innerHTML = `<div class="forge-pair">${t.pair.map((o, i) => `<button type="button" class="forge-card" data-pick="${i}"><kbd>${i + 1}</kbd><span>${esc(o.text)}</span></button>`).join('')}</div>`;
        stageEl.querySelectorAll('[data-pick]').forEach((b, i) => b.addEventListener('click', () => doInspect(i)));
      } else {
        promptEl.innerHTML = `<b>Step 2 — Forge (R / tap):</b> strike ${t.needStrikes - t.strikes} more time${t.needStrikes - t.strikes === 1 ? '' : 's'} to seal <b>${esc(t.item.p)}</b> into the lantern.`;
        const pct = Math.round((t.strikes / t.needStrikes) * 100);
        const glowStyle = t.strikes > 0 ? ` style="box-shadow:0 0 ${10 + t.strikes * 6}px rgba(245,181,48,.58)"` : '';
        stageEl.innerHTML = `<div class="forge-anvil">
          <div class="forge-bar"><i style="width:${pct}%"></i></div>
          <button type="button" class="main forge-strike" data-strike${glowStyle}>${LANTERN(t.strikes > 0)} Forge “${esc(t.item.p)}” (${t.strikes}/${t.needStrikes})</button>
        </div>`;
        stageEl.querySelector('[data-strike]').addEventListener('click', doStrike);
      }
    }

    function doInspect(idx) {
      const r = game.inspect(idx);
      if (!r) return;
      if (r.ok) {
        sound.tap();
        inspectFlash = 1; inspectFlashCol = '#7dd3fc';
        addForgeSparks(270, 56, 12, false);
        addForgePopup(270, 34, 'FLAW STRIPPED!', { color: '#86efac', scale: 0.94 });
        fbEl.className = 'mini-feedback is-good';
        fbEl.textContent = `Stripped flawed “${r.flaw}”! Now hammer R (or tap Forge) 3 times.`;
        renderForge();
      } else {
        sound.miss();
        inspectFlash = 1; inspectFlashCol = '#f87171';
        addForgePopup(270, 34, 'STREAK RESET', { color: '#fca5a5', scale: 0.92 });
        fbEl.className = 'mini-feedback is-bad';
        fbEl.textContent = r.message;
        renderForge();
      }
    }

    function doStrike() {
      const r = game.strike();
      if (!r) return;
      hammerGlow = 1;
      hammerSwing = 1;
      anvilShake = 1;
      addForgeSparks(270, 58, r.done ? 30 : 18, true);
      sound.coin(r.strikes || 3);
      if (r.done) {
        addForgePopup(270, 30, r.streak >= 3 ? `★ SEALED! ${r.streak}×` : '★ SEALED!', { color: '#ffd86b', scale: 1.12 });
        fbEl.className = 'mini-feedback is-good';
        fbEl.textContent = `Sealed “${r.item.p}” (+${r.points} pts · ${r.streak}× strike streak)!`;
        if (hasVoice(r.item.p)) voice.say(r.item.p);
        if (!r.finished) game.nextTask();
      } else {
        addForgePopup(270, 34, r.streak >= 2 ? `${r.streak}× STRIKE!` : 'CLANG!', { color: '#ffe38f', scale: 1.0 });
      }
      renderForge();
    }

    renderForge();
    showModal(box, {
      label: 'Lantern Workshop',
      tick: drawForge,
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
    let ended = false, beaconLitNow = false, beaconAwarded = false, celebrating = false, celebrateTimer = 0, flarePulse = 0, trailAccum = 0, prevSparks = 0, flightTime = 0;
    const MAX_FLIGHT_TRAIL = 32, trail = [];
    const MAX_FLIGHT_SPARKS = 64, flightSparks = [];

    const addTrailNode = (x, y, star = false) => {
      if (trail.length >= MAX_FLIGHT_TRAIL) trail.shift();
      trail.push({ x, y, life: 0.72, max: 0.72, r: star ? 4.4 : 2.8, star });
    };
    const addFlightSparks = (x, y, count = 12, palette = ['#ffd86b', '#fff5cc', '#f5b530']) => {
      for (let i = 0; i < count; i++) {
        if (flightSparks.length >= MAX_FLIGHT_SPARKS) flightSparks.shift();
        const a = Math.random() * Math.PI * 2, sp = 42 + Math.random() * 145;
        flightSparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 28, r: 2 + Math.random() * 2.4, life: 0.55 + Math.random() * 0.42, max: 0.97, color: palette[i % palette.length], star: i % 3 === 0 });
      }
    };
    const awardBeaconOnce = () => {
      if (beaconAwarded) return;
      beaconAwarded = true;
      beaconLitNow = true;
      state.completeBeacon();
      persist();
    };
    const flap = () => {
      if (ended || celebrating) return;
      flight.flap();
      sound.tap();
      addFlightSparks(112, flight.y * fc.height + 6, 4, ['#ffd86b', '#fff5cc']);
    };
    box.querySelector('[data-flap]').addEventListener('click', flap);
    fc.addEventListener('pointerdown', flap);

    function showReunion() {
      if (ended) return;
      ended = true;
      awardBeaconOnce();
      sound.horn();
      if (sound.bell) sound.bell();
      sound.energy(0.85);
      setMood('proud', 'Beacon lit!', 4);
      const starBadge = state.starCollector
        ? '<p class="star-badge">★ Gold Star Collector — All 12 cove stars found!</p>'
        : `<p class="count">Cove stars found: ★ ${state.starCount}/${COVE_STARS.length} (collect all 12 for the Gold Star Collector badge)</p>`;
      box.innerHTML = `<div class="mini-done is-reunion">
        <div class="gallery-wall" style="margin-top:0;margin-bottom:.95rem">
          <div class="gallery-frame is-lit is-grand">
            <span class="gallery-lamp" aria-hidden="true"></span>
            <span class="gallery-art">
              <img src="art/reunion-beacon.jpg" alt="The island lighthouse shining over the harbour" width="800" height="450" decoding="async">
              <span class="gallery-sheen" aria-hidden="true"></span>
            </span>
            <span class="gallery-plaque">
              <b>New Painting Mounted in Your Voyage Gallery!</b>
              <span>${esc(island.name)} Cove Beacon · Illuminated in your Trophy Gallery</span>
            </span>
          </div>
        </div>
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
      flightTime += dt;
      const calm = reduced();
      const reached = celebrating ? false : flight.step(dt);
      if (flight.sparks > prevSparks) {
        prevSparks = flight.sparks;
        sound.coin(flight.sparks);
        addFlightSparks(126, flight.y * fc.height, 14, ['#6ee7b7', '#ffd86b', '#fff5cc']);
      }
      if (!celebrating) {
        trailAccum += dt;
        if (trailAccum >= 0.036) {
          trailAccum = 0;
          addTrailNode(108, flight.y * fc.height + 3, trail.length % 3 === 0);
        }
      }
      if (reached && !celebrating) {
        celebrating = true;
        celebrateTimer = calm ? 0.14 : 0.88;
        flarePulse = 1;
        awardBeaconOnce();
        sound.right(3);
        addFlightSparks(480, 66, 42, ['#ffd86b', '#fff6d6', '#ff9b71', '#f5b530', '#bc2130']);
      }
      if (celebrating) {
        celebrateTimer -= dt;
        flarePulse = Math.max(0, flarePulse - dt * 1.15);
        if (!calm && Math.random() < dt * 11) {
          addFlightSparks(480 + (Math.random() - 0.5) * 18, 66 + (Math.random() - 0.5) * 14, 3, ['#ffd86b', '#fff6d6', '#f5b530']);
        }
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        const tNode = trail[i];
        tNode.x -= 132 * dt;
        tNode.life -= dt;
        if (tNode.life <= 0) trail.splice(i, 1);
      }
      for (let i = flightSparks.length - 1; i >= 0; i--) {
        const s = flightSparks[i];
        s.px = s.x; s.py = s.y;
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 115 * dt; s.vx *= 0.97; s.life -= dt;
        if (s.life <= 0) flightSparks.splice(i, 1);
      }

      statEl.textContent = celebrating
        ? `Crown reached! · ${flight.sparks} thermals`
        : `${Math.round(flight.progress)}% to Crown · ${flight.sparks} thermals`;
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
        if (celebrating) {
          const haloR = 44 + (1 - flarePulse) * 90;
          const flareG = fctx.createRadialGradient(lhX, 66, 6, lhX, 66, haloR);
          flareG.addColorStop(0, 'rgba(255,248,214,.92)');
          flareG.addColorStop(0.45, 'rgba(255,216,107,.45)');
          flareG.addColorStop(1, 'rgba(255,216,107,0)');
          fctx.fillStyle = flareG;
          fctx.beginPath(); fctx.arc(lhX, 66, haloR, 0, Math.PI * 2); fctx.fill();
          fctx.strokeStyle = `rgba(255,232,148,${(flarePulse * 0.8).toFixed(2)})`; fctx.lineWidth = 2.5;
          fctx.beginPath(); fctx.arc(lhX, 66, 22 + (1 - flarePulse) * 68, 0, Math.PI * 2); fctx.stroke();
        }
        fctx.fillStyle = '#fff'; fctx.fillRect(lhX - 14, 72, 28, 172);
        fctx.fillStyle = '#bc2130'; fctx.fillRect(lhX - 14, 112, 28, 28); fctx.fillRect(lhX - 14, 172, 28, 28);
        fctx.fillStyle = '#ffd86b'; fctx.beginPath(); fctx.arc(lhX, 66, celebrating ? 22 : 18, 0, Math.PI * 2); fctx.fill();
      }
      // Thermal rings
      for (const r of flight.rings) {
        const rx = 120 + (r.at - flight.progress) * 5.2, ry = r.y * fc.height;
        if (rx < -20 || rx > fc.width + 20) continue;
        fctx.strokeStyle = r.taken ? 'rgba(110,231,183,.4)' : '#ffd86b'; fctx.lineWidth = 4;
        fctx.beginPath(); fctx.ellipse(rx, ry, 10, 26, 0, 0, Math.PI * 2); fctx.stroke();
      }
      // Golden star-trail behind the lantern gull
      if (trail.length > 1) {
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1], b = trail[i], p = clamp(b.life / b.max, 0, 1);
          fctx.strokeStyle = `rgba(255,216,107,${(p * 0.45).toFixed(2)})`;
          fctx.lineWidth = 1.5 + p * 3.5; fctx.lineCap = 'round';
          fctx.beginPath(); fctx.moveTo(a.x, a.y); fctx.lineTo(b.x, b.y); fctx.stroke();
        }
      }
      for (const tNode of trail) {
        const p = clamp(tNode.life / tNode.max, 0, 1);
        fctx.globalAlpha = p * 0.92;
        fctx.fillStyle = p > 0.5 ? '#fff6cf' : '#ffd86b';
        if (tNode.star) {
          drawStarShape(fctx, tNode.x, tNode.y, tNode.r * p + 1.4, (tNode.r * p + 1.4) * 0.45, flightTime * 3);
          fctx.fill();
        } else {
          fctx.beginPath(); fctx.arc(tNode.x, tNode.y, tNode.r * p, 0, Math.PI * 2); fctx.fill();
        }
      }
      fctx.globalAlpha = 1;
      // Lantern gull + warm lantern glow
      const gy = flight.y * fc.height;
      const lg = fctx.createRadialGradient(138, gy + 5, 2, 138, gy + 5, 24);
      lg.addColorStop(0, 'rgba(255,224,132,.55)'); lg.addColorStop(1, 'rgba(255,224,132,0)');
      fctx.fillStyle = lg; fctx.beginPath(); fctx.arc(138, gy + 5, 24, 0, Math.PI * 2); fctx.fill();
      fctx.fillStyle = '#fff';
      fctx.beginPath(); fctx.ellipse(120, gy, 16, 8, flight.vy * 0.4, 0, Math.PI * 2); fctx.fill();
      fctx.strokeStyle = '#142238'; fctx.lineWidth = 2;
      fctx.beginPath(); fctx.moveTo(108, gy - 2); fctx.quadraticCurveTo(118, gy - 16 - (calm ? 0 : Math.sin(time * 14) * 6), 130, gy - 2); fctx.stroke();
      fctx.fillStyle = '#ffd86b'; fctx.beginPath(); fctx.arc(138, gy + 5, 5.5, 0, Math.PI * 2); fctx.fill();
      // Celebration flare sparks & thermal bursts
      for (const s of flightSparks) {
        const p = clamp(s.life / s.max, 0, 1);
        fctx.globalAlpha = p;
        fctx.strokeStyle = s.color; fctx.lineWidth = Math.max(1.2, s.r * p); fctx.lineCap = 'round';
        fctx.beginPath(); fctx.moveTo(s.px, s.py); fctx.lineTo(s.x, s.y); fctx.stroke();
        if (s.star) {
          fctx.fillStyle = s.color;
          drawStarShape(fctx, s.x, s.y, s.r * 1.9 * p + 1, s.r * 0.8 * p + 0.5, flightTime * 4);
          fctx.fill();
        }
      }
      fctx.globalAlpha = 1;
      if (celebrating && celebrateTimer <= 0) showReunion();
    }

    showModal(box, {
      label: 'Grand Beacon Flight',
      tick: drawFlight,
      onClose: () => {
        if (!beaconLitNow || done) return;
        addSparks(728, 112, '#ffd86b', 28);
        addSparks(728, 112, '#fff5cc', 14);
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
    const calm = reduced();
    const isSunset = atmosphere === 'sunset', isRain = atmosphere === 'rain', isNight = atmosphere === 'night';
    const outerSea = isRain ? '#24465c'
      : isSunset ? '#537287'
        : isNight ? '#0d1e38'
          : (coveBgReady ? lerpHex('#5897a7', '#132844', nf) : lerpHex('#98c7d9', '#132844', nf));
    const innerSea = isRain ? '#2a5268' : isSunset ? '#6d99ad' : lerpHex('#a8d3e3', '#193558', nf);
    const shoalCol = isRain ? '#38687f' : isSunset ? '#9dc2d2' : lerpHex('#c4deea', '#244a72', nf);
    const sandCol = isRain ? '#b7a98a' : isSunset ? '#f5cf96' : lerpHex('#f1dfb1', '#bfa77a', nf);
    const grassCol = isRain ? '#56746c' : isSunset ? '#d5c78e' : lerpHex('#d8e4b6', '#425e57', nf);
    const pathCol = isRain ? '#8d826e' : isSunset ? '#e5be86' : lerpHex('#e6cfa0', '#8d7a5c', nf);

    ctx.fillStyle = outerSea; ctx.fillRect(0, 0, cw, ch);
    ctx.translate(ox, oy); ctx.scale(scale, scale);

    if (coveBgReady) {
      // Hand-painted illustrated Island Cove map with live dusk-to-midnight & cozy atmosphere lighting
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.drawImage(coveBgImg, 0, 0, W, H);
      // Distinct per-island atmospheric glaze
      ctx.fillStyle = theme.tint;
      ctx.fillRect(0, 0, W, H);
      if (isSunset) {
        const sg = ctx.createLinearGradient(0, 0, 0, H);
        sg.addColorStop(0, 'rgba(244,106,82,.27)');
        sg.addColorStop(0.52, 'rgba(255,176,84,.2)');
        sg.addColorStop(1, 'rgba(255,214,132,.12)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, W, H);
        // Warm low-sun coastal sheen across the upper bay
        const sunPool = ctx.createRadialGradient(480, 26, 12, 480, 26, 260);
        sunPool.addColorStop(0, 'rgba(255,232,160,.36)');
        sunPool.addColorStop(1, 'rgba(255,168,94,0)');
        ctx.fillStyle = sunPool;
        ctx.fillRect(0, 0, W, 240);
      } else if (isRain) {
        const rg = ctx.createLinearGradient(0, 0, 0, H);
        rg.addColorStop(0, 'rgba(18,40,68,.42)');
        rg.addColorStop(0.55, 'rgba(28,56,84,.34)');
        rg.addColorStop(1, 'rgba(20,44,68,.4)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      } else if (isNight) {
        const ng = ctx.createLinearGradient(0, 0, 0, H);
        ng.addColorStop(0, 'rgba(8,18,46,.62)');
        ng.addColorStop(1, 'rgba(14,28,60,.52)');
        ctx.fillStyle = ng;
        ctx.fillRect(0, 0, W, H);
      } else {
        if (nf < 0.35) {
          ctx.fillStyle = `rgba(255,214,132,${((1 - nf / 0.35) * 0.08).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }
        if (nf > 0.01) {
          ctx.fillStyle = `rgba(12,26,54,${(nf * 0.5).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
      // Twinkling starfield around the outer night sea
      if (isNight) {
        for (const st of NIGHT_STARS) {
          const tw = calm ? 0.72 : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * 2.6 + st.phase));
          ctx.fillStyle = `rgba(255,248,220,${tw.toFixed(2)})`;
          ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Sweeping Lighthouse searchlight cone at 75%+ readiness/mastery or in Starry Night / Rainy Harbour!
      const diorama = Math.max(state.readiness, islandLit * 5);
      if (diorama >= 75 || isNight || isRain) {
        ctx.save();
        ctx.translate(728, 108);
        ctx.rotate((calm ? 0.15 : Math.sin(time * 0.45) * 0.55) + 2.35);
        const beam = ctx.createLinearGradient(0, 0, 340, 0);
        const beamA = isNight ? 0.48 : isRain ? 0.32 : 0.28 + nf * 0.22;
        beam.addColorStop(0, `rgba(255,226,130,${beamA.toFixed(2)})`);
        beam.addColorStop(1, 'rgba(255,226,130,0)');
        ctx.fillStyle = beam;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(340, -64); ctx.lineTo(340, 64); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // Subtle animated sea glints in the perimeter water
      ctx.strokeStyle = isSunset ? 'rgba(255,224,158,.42)' : isRain ? 'rgba(196,226,248,.22)' : nf > 0.5 ? 'rgba(255,232,168,.24)' : 'rgba(255,255,255,.32)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 12; i++) {
        const wx = ((i * 137 + (calm ? 0 : time * 12)) % (W + 60)) - 30, wy = i < 6 ? 18 + (i * 19) % 44 : H - 56 + (i * 13) % 40;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 14, wy - 3, wx + 28, wy); ctx.stroke();
      }
      // Warm golden light pools on the painted lighthouse, cottage, workshop & garden corners
      const glowStrength = isNight ? 1.24 : isRain ? 1.15 : isSunset ? 0.56 : 0.3 + nf * 0.7;
      for (const lp of PAINTED_LAMPS) {
        const pulse = calm ? 0 : Math.sin(time * (isNight ? 4.2 : 3.4) + lp.x) * (isNight ? 5 : 3);
        const rad = lp.r + nf * 22 + (isRain ? 12 : 0) + pulse;
        const g = ctx.createRadialGradient(lp.x, lp.y, 4, lp.x, lp.y, rad);
        g.addColorStop(0, `rgba(${lp.color},${Math.min(0.68, 0.42 * glowStrength).toFixed(2)})`);
        g.addColorStop(1, `rgba(${lp.color},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lp.x, lp.y, rad, 0, Math.PI * 2); ctx.fill();
      }
      // Extra cozy warm windows & lantern pools during Rainy Harbour & Starry Night
      if (isRain || isNight) {
        for (const cwLamp of COZY_WINDOWS) {
          const pulse = calm ? 0 : Math.sin(time * 3.8 + cwLamp.x * 0.1) * 3.5;
          const rad = cwLamp.r + (isNight ? 10 : 6) + pulse;
          const g = ctx.createRadialGradient(cwLamp.x, cwLamp.y, 2, cwLamp.x, cwLamp.y, rad);
          g.addColorStop(0, `rgba(${cwLamp.color},${isRain ? '0.54' : '0.46'})`);
          g.addColorStop(0.55, `rgba(${cwLamp.color},${isRain ? '0.2' : '0.16'})`);
          g.addColorStop(1, `rgba(${cwLamp.color},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cwLamp.x, cwLamp.y, rad, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      ctx.strokeStyle = isNight || nf > 0.5 ? 'rgba(255,216,107,.28)' : isSunset ? 'rgba(255,190,120,.38)' : 'rgba(20,34,56,.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, 18); ctx.stroke();
    } else {
      // Animated sea + reflections (procedural fallback while map decodes)
      ctx.fillStyle = innerSea; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = isSunset ? 'rgba(255,226,164,.46)' : nf > 0.5 ? 'rgba(255,228,160,.28)' : 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const wx = ((i * 113 + (calm ? 0 : time * 14)) % (W + 80)) - 40, wy = 24 + (i * 37) % (H - 48);
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 16, wy - 4, wx + 32, wy); ctx.stroke();
      }
      if (nf > 0.15 || isNight) {
        ctx.fillStyle = `rgba(255,244,210,${(isNight ? 0.85 : nf * 0.7).toFixed(2)})`;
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
        const sway = calm ? 0 : Math.sin(time * 1.8 + tr.x) * 1.4;
        ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(tr.s, tr.s);
        drawContactAO(ctx, 2, 16, 18, 7.2, 0.82);
        ctx.fillStyle = '#6c4f33'; ctx.fillRect(-3, 5, 6, 11);
        ctx.fillStyle = lerpHex('#3d7a54', '#1d473d', nf); ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-16, 8); ctx.lineTo(sway, -18); ctx.lineTo(16, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = lerpHex('#4f9164', '#265c4f', nf);
        ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(sway * 1.3, -24); ctx.lineTo(12, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      const lampGlow = isNight ? 1.2 : isRain ? 1.12 : 0.25 + nf * 0.75;
      for (const lp of LAMP_POSTS) {
        drawContactAO(ctx, lp.x, lp.y + 4, 12, 4.8, 0.88);
        const g = ctx.createRadialGradient(lp.x, lp.y - 6, 4, lp.x, lp.y - 6, 46 + nf * 26);
        g.addColorStop(0, `rgba(255,209,102,${Math.min(0.68, 0.42 * lampGlow).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lp.x, lp.y - 6, 46 + nf * 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#142238'; ctx.fillRect(lp.x - 2, lp.y - 12, 4, 16);
        ctx.fillStyle = '#ffd86b'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(lp.x, lp.y - 14, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    // Pillar 2: Planar-style reflective harbour water, Fresnel sky reflections & shimmering light pillars
    const tAnim = calm ? 0 : time;
    const dioramaLevel = Math.max(state.readiness, islandLit * 5);
    const aoStrength = isNight ? 0.84 : isRain ? 0.80 : isSunset ? 1.04 : 1.0 - nf * 0.16;
    {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      traceWaterMask(ctx, coveBgReady);
      ctx.clip('evenodd');

      // Fresnel-tinted sky reflection gradient matched to active atmosphere (Dawn/Day, Golden, Rain, Night)
      const fresnel = ctx.createLinearGradient(0, 0, 0, H);
      if (isSunset) {
        fresnel.addColorStop(0, 'rgba(255,196,124,.26)');
        fresnel.addColorStop(0.24, 'rgba(232,146,112,.11)');
        fresnel.addColorStop(0.55, 'rgba(72,98,136,.08)');
        fresnel.addColorStop(0.82, 'rgba(218,144,108,.12)');
        fresnel.addColorStop(1, 'rgba(255,182,110,.22)');
      } else if (isNight) {
        fresnel.addColorStop(0, 'rgba(128,182,244,.22)');
        fresnel.addColorStop(0.26, 'rgba(30,62,112,.16)');
        fresnel.addColorStop(0.62, 'rgba(12,28,62,.18)');
        fresnel.addColorStop(1, 'rgba(142,192,248,.16)');
      } else if (isRain) {
        fresnel.addColorStop(0, 'rgba(154,196,224,.20)');
        fresnel.addColorStop(0.35, 'rgba(36,72,102,.15)');
        fresnel.addColorStop(0.75, 'rgba(24,52,78,.16)');
        fresnel.addColorStop(1, 'rgba(148,190,218,.18)');
      } else {
        // Auto mode transitions smoothly from sunlit Dawn/Day -> Golden twilight -> Starry night
        const topR = mix(186, 132, nf), topG = mix(236, 184, nf), topB = mix(255, 242, nf);
        const botR = mix(255, 140, nf), botG = mix(232, 188, nf), botB = mix(184, 244, nf);
        fresnel.addColorStop(0, `rgba(${topR},${topG},${topB},${(0.20 + (1 - nf) * 0.05).toFixed(3)})`);
        fresnel.addColorStop(0.32, `rgba(${mix(118, 28, nf)},${mix(196, 58, nf)},${mix(220, 108, nf)},.08)`);
        fresnel.addColorStop(0.72, `rgba(${mix(98, 22, nf)},${mix(176, 46, nf)},${mix(204, 92, nf)},.10)`);
        fresnel.addColorStop(1, `rgba(${botR},${botG},${botB},${(0.16 + nf * 0.03).toFixed(3)})`);
      }
      ctx.fillStyle = fresnel;
      ctx.fillRect(0, 0, W, H);

      // Layered animated planar ripple bands (3 depth tiers)
      const ripRgb = isSunset ? '255,224,168'
        : isNight ? '186,224,255'
          : isRain ? '194,226,246'
            : nf > 0.55 ? '204,230,255' : '242,252,255';
      ctx.lineCap = 'round';
      for (let i = 0; i < WATER_RIPPLE_BANDS.length; i++) {
        const rb = WATER_RIPPLE_BANDS[i];
        const drift = calm ? 0 : Math.sin(tAnim * rb.speed + rb.phase) * (5 + rb.tier * 2.5);
        const breath = calm ? 0.68 : 0.45 + 0.55 * Math.sin(tAnim * (rb.speed * 1.45) + rb.phase * 1.3);
        const alpha = (rb.tier === 0 ? 0.10 : rb.tier === 1 ? 0.15 : 0.21) * breath * (isRain ? 0.82 : 1);
        const halfW = rb.w * (0.44 + breath * 0.14);
        const rx = rb.x + drift, ry = rb.y;
        ctx.strokeStyle = `rgba(${ripRgb},${alpha.toFixed(3)})`;
        ctx.lineWidth = rb.tier === 0 ? 1.15 : rb.tier === 1 ? 1.65 : 2.15;
        ctx.beginPath();
        ctx.moveTo(rx - halfW, ry);
        ctx.quadraticCurveTo(rx, ry - (1.8 + rb.tier * 0.7), rx + halfW, ry);
        ctx.stroke();
        // Subtle Fresnel trough echo beneath near/mid crests
        if (rb.tier > 0) {
          ctx.strokeStyle = `rgba(12,34,62,${(alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(rx - halfW * 0.72, ry + 2.8);
          ctx.quadraticCurveTo(rx, ry + 1.4, rx + halfW * 0.72, ry + 2.8);
          ctx.stroke();
        }
      }

      // Warm vertical shimmering lantern, lighthouse & celestial reflection pillars on water
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lanternRefl = isNight ? 1.18 : isRain ? 1.02 : isSunset ? 0.86 : 0.34 + nf * 0.78;
      const lighthouseRefl = (state.canFlyBeacon || dioramaLevel >= 50 ? 1.15 : 0.72) * (isNight ? 1.2 : isSunset ? 0.96 : isRain ? 1.0 : 0.45 + nf * 0.7);
      const skyPillarRgb = isSunset ? '255,204,118'
        : isNight ? '168,220,255'
          : isRain ? '176,214,238'
            : nf >= 0.62 ? '174,222,255' : nf >= 0.3 ? '255,214,132' : '255,244,202';
      const skyPillarStr = isSunset ? 0.96 : isNight ? 0.74 : isRain ? 0.44 : 0.62;

      for (let i = 0; i < WATER_LIGHT_PILLARS.length; i++) {
        const p = WATER_LIGHT_PILLARS[i];
        const strength = p.kind === 'lighthouse' ? lighthouseRefl : p.kind === 'sky' ? skyPillarStr : lanternRefl;
        if (strength <= 0.05) continue;
        const colRgb = p.kind === 'sky' ? skyPillarRgb : '255,212,110';
        const baseA = (p.kind === 'sky' ? 0.14 : 0.18) * strength;
        // Soft specular reflection bloom envelope
        ctx.save();
        ctx.translate(p.x, p.y + p.h * 0.46);
        ctx.scale(1, (p.h * 0.56) / Math.max(1, p.w));
        const pg = ctx.createRadialGradient(0, 0, 1, 0, 0, p.w);
        pg.addColorStop(0, `rgba(${colRgb},${clamp(baseA, 0, 0.34).toFixed(3)})`);
        pg.addColorStop(0.55, `rgba(${colRgb},${clamp(baseA * 0.42, 0, 0.2).toFixed(3)})`);
        pg.addColorStop(1, `rgba(${colRgb},0)`);
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(0, 0, p.w, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Horizontal wave-sliced shimmering reflection bars
        const n = p.slices;
        for (let k = 0; k < n; k++) {
          const u = k / Math.max(1, n - 1);
          const sy = p.y + u * p.h;
          const shimmer = calm ? 0.72 : 0.42 + 0.58 * Math.sin(tAnim * 3.1 + k * 1.15 + p.phase);
          const wobble = calm ? Math.sin(k * 1.4 + p.phase) * 2.2 : Math.sin(tAnim * 2.5 + k * 0.92 + p.phase) * (2.6 + u * 4.2);
          const sw = p.w * (0.34 + Math.sin(u * Math.PI) * 0.52) * (0.76 + shimmer * 0.34);
          const sa = clamp((0.10 + shimmer * 0.16) * strength * (1 - u * 0.35), 0, 0.42);
          ctx.strokeStyle = `rgba(${colRgb},${sa.toFixed(3)})`;
          ctx.lineWidth = 1.4 + (1 - u) * 1.25;
          ctx.beginPath();
          ctx.moveTo(p.x + wobble - sw * 0.5, sy);
          ctx.lineTo(p.x + wobble + sw * 0.5, sy);
          ctx.stroke();
        }
      }

      // Shimmering water reflection streaks for each lit Shoreline Mastery Lantern
      for (let i = 0; i < 20; i++) {
        if (!isLit(save, island.items[i].id)) continue;
        const lx = 290 + i * 19.5;
        for (let k = 0; k < 4; k++) {
          const sy = 44 + k * 7.2;
          const sh = calm ? 0.7 : 0.45 + 0.55 * Math.sin(tAnim * 3.6 + i * 0.8 + k * 1.4);
          const dx = calm ? 0 : Math.sin(tAnim * 2.4 + i + k * 1.1) * (1.8 + k * 0.6);
          const hw = 5.4 - k * 0.85;
          ctx.strokeStyle = `rgba(255,216,107,${clamp((0.14 + sh * 0.2) * lanternRefl, 0, 0.42).toFixed(3)})`;
          ctx.lineWidth = 1.5 - k * 0.2;
          ctx.beginPath();
          ctx.moveTo(lx + dx - hw, sy);
          ctx.lineTo(lx + dx + hw, sy);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.restore();
    }

    // Rainy Harbour puddles & expanding translucent water ripples on sea & harbour stone
    if (isRain) {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      for (const pd of HARBOUR_PUDDLES) {
        const pg = ctx.createRadialGradient(pd.x, pd.y, 2, pd.x, pd.y, pd.rx);
        pg.addColorStop(0, 'rgba(130,188,224,.28)');
        pg.addColorStop(0.7, 'rgba(72,126,162,.2)');
        pg.addColorStop(1, 'rgba(72,126,162,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2); ctx.fill();
        // Subtle warm lantern shimmer inside the wet puddle
        ctx.fillStyle = 'rgba(255,214,120,.14)';
        ctx.beginPath(); ctx.ellipse(pd.x + 3, pd.y - 1, pd.rx * 0.42, pd.ry * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      }
      for (const r of rainRipples) {
        const u = calm ? 0.45 : clamp(r.age / r.max, 0, 1);
        const rad = 2.2 + u * r.maxR;
        const alpha = (calm ? 0.24 : Math.sin(u * Math.PI) * 0.48);
        ctx.strokeStyle = `rgba(218,242,255,${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.35 - u * 0.65;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        if (u > 0.25) {
          const u2 = (u - 0.25) / 0.75;
          ctx.strokeStyle = `rgba(218,242,255,${(Math.sin(u2 * Math.PI) * 0.26).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.ellipse(r.x, r.y, 1.8 + u2 * r.maxR * 0.62, (1.8 + u2 * r.maxR * 0.62) * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Gentle animated shoreline foam ripples hugging the outer island coast (respects reduced motion)
    ctx.save();
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
    ctx.lineCap = 'round';
    const foamRgb = nf > 0.45 ? '218,238,255' : '255,253,246';
    const foamOff = coveBgReady ? 0 : 22;
    for (const f of SHORELINE_FOAM) {
      const wave = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.45 + f.phase);
      const shift = (calm ? 0 : (wave - 0.5) * 6) + foamOff;
      const alpha = (0.14 + wave * 0.28) * (1 - nf * 0.25);
      ctx.save();
      ctx.translate(f.x + f.nx * shift, f.y + f.ny * shift);
      ctx.rotate(f.angle);
      ctx.strokeStyle = `rgba(${foamRgb},${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-f.len, 0);
      ctx.quadraticCurveTo(0, -4.5, f.len, 0);
      ctx.stroke();
      // Delicate secondary outer foam echo
      const wave2 = calm ? 0.35 : 0.5 + 0.5 * Math.sin(time * 1.45 + f.phase - 1.1);
      ctx.strokeStyle = `rgba(${foamRgb},${((0.08 + wave2 * 0.16) * (1 - nf * 0.25)).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-f.len * 0.72, 4.8);
      ctx.quadraticCurveTo(0, 1.4, f.len * 0.72, 4.8);
      ctx.stroke();
      ctx.restore();
    }

    // Bobbing moored wooden rowboat gently rocking beside Pier Dock (x: 158, y: 122) with soft water reflection rings
    const boatBob = calm ? 0 : Math.sin(time * 2.1) * 2.2;
    const boatTilt = -0.56 + (calm ? 0 : Math.sin(time * 1.55 + 0.6) * 0.065);
    const boatX = MOORED_BOAT.x, boatY = MOORED_BOAT.y + boatBob;
    const ringRgb = nf > 0.45 ? '216,238,255' : '255,253,246';
    for (let k = 0; k < 2; k++) {
      const rp = calm ? 0.35 + k * 0.4 : (time * 0.34 + k * 0.5) % 1;
      const rAlpha = Math.sin(rp * Math.PI) * (0.34 - nf * 0.08);
      ctx.strokeStyle = `rgba(${ringRgb},${Math.max(0, rAlpha).toFixed(3)})`;
      ctx.lineWidth = 1.5 - rp * 0.5;
      ctx.beginPath();
      ctx.ellipse(MOORED_BOAT.x, MOORED_BOAT.y + 4, 17 + rp * 18, 9 + rp * 9, -0.56, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Mooring rope from bow to Pier Dock bollard
    const bowX = boatX + Math.cos(boatTilt) * 16, bowY = boatY + Math.sin(boatTilt) * 16;
    ctx.strokeStyle = 'rgba(235,214,174,.86)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bowX, bowY);
    ctx.quadraticCurveTo((bowX + MOORED_BOAT.bollardX) * 0.5 - 2, (bowY + MOORED_BOAT.bollardY) * 0.5 + 6, MOORED_BOAT.bollardX, MOORED_BOAT.bollardY);
    ctx.stroke();
    ctx.fillStyle = '#5c3a1e'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(MOORED_BOAT.bollardX, MOORED_BOAT.bollardY, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Wooden rowboat craft & soft radial contact shadow on water
    ctx.save();
    ctx.translate(boatX, boatY);
    ctx.rotate(boatTilt);
    drawContactAO(ctx, -1, 6, 19, 8.2, 0.78 * aoStrength);
    // Outer cedar hull
    ctx.fillStyle = lerpHex('#9c5e34', '#6d442a', nf);
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.quadraticCurveTo(9, -9.5, -13, -7.2);
    ctx.quadraticCurveTo(-17, 0, -13, 7.2);
    ctx.quadraticCurveTo(9, 9.5, 18, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Recessed hull interior
    ctx.fillStyle = lerpHex('#5c3318', '#3c2313', nf);
    ctx.beginPath();
    ctx.moveTo(12.5, 0);
    ctx.quadraticCurveTo(6, -6, -10.5, -4.5);
    ctx.quadraticCurveTo(-13, 0, -10.5, 4.5);
    ctx.quadraticCurveTo(6, 6, 12.5, 0);
    ctx.closePath(); ctx.fill();
    // Two wooden thwarts (benches) + stowed oar
    ctx.fillStyle = lerpHex('#c98c56', '#8f6540', nf);
    ctx.fillRect(-7.5, -5.2, 3.2, 10.4);
    ctx.fillRect(1.8, -5.8, 3.2, 11.6);
    ctx.strokeStyle = '#e5bd87'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(7, -1.5); ctx.stroke();
    // Tiny brass bow lantern catching twilight
    if (nf > 0.2) {
      const bg = ctx.createRadialGradient(14, 0, 1, 14, 0, 14 + nf * 10);
      bg.addColorStop(0, `rgba(255,216,107,${(0.28 + nf * 0.35).toFixed(2)})`);
      bg.addColorStop(1, 'rgba(255,216,107,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(14, 0, 14 + nf * 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(13.5, 0, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();

    // 20 Shoreline Lanterns mirroring real island mastery (with additive emissive bloom on lit lanterns)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shoreBloomA = isNight ? 0.62 : isRain ? 0.56 : isSunset ? 0.48 : 0.34 + nf * 0.28;
    for (let i = 0; i < 20; i++) {
      if (!isLit(save, island.items[i].id)) continue;
      const lx = 290 + i * 19.5, ly = 58;
      const pulse = calm ? 0 : Math.sin(tAnim * 3 + i) * 2.2;
      drawEmissiveBloom(ctx, lx, ly, 16 + nf * 5 + pulse, '255,216,107', '245,168,48', shoreBloomA);
    }
    ctx.restore();
    for (let i = 0; i < 20; i++) {
      const lx = 290 + i * 19.5, ly = 58, lit = isLit(save, island.items[i].id);
      if (lit) {
        ctx.fillStyle = 'rgba(245,181,48,.48)';
        ctx.beginPath(); ctx.arc(lx, ly, 9.5 + (calm ? 0 : Math.sin(tAnim * 3 + i) * 1.4), 0, Math.PI * 2); ctx.fill();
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
        drawContactAO(ctx, cx, cy + 7, 7, 3.0, 0.55 * aoStrength);
        ctx.fillStyle = crop.color; ctx.beginPath(); ctx.arc(cx, cy + 4, 5, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'growing' && crop) {
        const p = clamp(t.age / t.grow, 0.2, 1);
        drawContactAO(ctx, cx, cy + 13, 8, 3.4, 0.6 * aoStrength);
        ctx.strokeStyle = '#3b8c6e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 12 - 18 * p); ctx.stroke();
        ctx.fillStyle = crop.color; ctx.beginPath(); ctx.arc(cx, cy + 10 - 18 * p, 5 + 3 * p, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'ready' && crop) {
        const bloomPulse = calm ? 0 : Math.sin(tAnim * 4.8 + t.index) * 3.2;
        drawContactAO(ctx, cx, cy + 14, 9.5, 3.8, 0.65 * aoStrength);
        // Multi-stop additive emissive bloom halo around ready-to-harvest golden blooms
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const innerRgb = crop.id === 'bulb' ? '148,244,202' : crop.id === 'orchid' ? '255,176,184' : '255,222,122';
        drawEmissiveBloom(ctx, cx, cy - 5, 24 + bloomPulse + nf * 6, innerRgb, '255,196,82', isNight ? 0.62 : isSunset ? 0.52 : 0.44 + nf * 0.16);
        ctx.restore();
        const glow = 13 + (calm ? 0 : Math.sin(tAnim * 5 + t.index) * 2.5);
        ctx.fillStyle = 'rgba(255,216,107,.42)'; ctx.beginPath(); ctx.arc(cx, cy - 2, glow, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#28734a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy + 14); ctx.lineTo(cx, cy - 4); ctx.stroke();
        ctx.fillStyle = crop.bloom; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy - 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Fluttering garden butterfly hovering above ready blooms
        const bx = cx + Math.cos(tAnim * 3.1 + t.index * 1.7) * 14, by = cy - 12 + Math.sin(tAnim * 5.2 + t.index) * 4;
        const wing = 3 + Math.abs(Math.sin(tAnim * 16 + t.index)) * 3;
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath(); ctx.ellipse(bx - 2.5, by, wing, 2.5, -0.3, 0, Math.PI * 2); ctx.ellipse(bx + 2.5, by, wing, 2.5, 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Progressive "Cloud Gardens" diorama growth tied to real cove readiness & mastery
    const diorama = dioramaLevel;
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
          ctx.beginPath(); ctx.arc(lx, ly, 3.2 + (calm ? 0 : Math.sin(tAnim * 4 + i) * 0.5), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    if (diorama >= 50) {
      // Dynamic coastal blossom clusters blooming around the garden perimeter
      for (let i = 0; i < BLOSSOM_CLUSTERS.length; i++) {
        const b = BLOSSOM_CLUSTERS[i], sway = calm ? 0 : Math.sin(tAnim * 2.4 + i) * 1.4;
        ctx.fillStyle = '#2d7a4f';
        ctx.beginPath(); ctx.arc(b.x, b.y + 3, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x - 3 + sway, b.y - 1, 3.3, 0, Math.PI * 2); ctx.arc(b.x + 3 + sway, b.y + 1, 3.1, 0, Math.PI * 2); ctx.arc(b.x + sway, b.y - 4, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Pillar 5A: Wind-swaying deterministic coastal grass tufts & shore reeds along cove margins
    {
      const windAmp = isRain ? 4.2 : isSunset ? 3.0 : isNight ? 2.1 : 2.6;
      const grassBase0 = isNight ? '#214742' : isRain ? '#335950' : isSunset ? '#738544' : lerpHex('#47844d', '#224943', nf);
      const grassBase1 = isNight ? '#2b5850' : isRain ? '#3f6b5e' : isSunset ? '#8b994e' : lerpHex('#5d9d58', '#2c5a50', nf);
      const grassBase2 = isNight ? '#35665c' : isRain ? '#4c7b6c' : isSunset ? '#a8aa5c' : lerpHex('#79ae62', '#35695b', nf);
      const reedPlume = isNight ? '#7c8b86' : isRain ? '#958f74' : isSunset ? '#e6c072' : lerpHex('#d5b774', '#867f6a', nf);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < COASTAL_GRASS.length; i++) {
        const g = COASTAL_GRASS[i];
        const wind = calm ? 0
          : Math.sin(tAnim * g.speed + g.x * 0.04) * windAmp
            + Math.sin(tAnim * (g.speed * 1.85) + g.y * 0.03) * (windAmp * 0.28);
        // Ground contact root occlusion
        ctx.fillStyle = `rgba(12,24,42,${(0.18 * aoStrength).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(g.x, g.y + 1.2, g.spread * 0.72, 2.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = g.tint === 0 ? grassBase0 : g.tint === 1 ? grassBase1 : grassBase2;
        ctx.lineWidth = g.reed ? 1.7 : 1.55;
        const mid = (g.blades - 1) * 0.5;
        for (let b = 0; b < g.blades; b++) {
          const offset = b - mid;
          const bx = g.x + offset * (g.spread / Math.max(1, g.blades - 1));
          const bh = g.h * (1 - Math.abs(offset) * 0.14);
          const fan = offset * (g.reed ? 2.4 : 2.9);
          const tipX = bx + fan + wind * (0.85 + (bh / 13) * 0.35);
          const tipY = g.y - bh;
          ctx.beginPath();
          ctx.moveTo(bx, g.y);
          ctx.quadraticCurveTo(bx + fan * 0.38 + wind * 0.35, g.y - bh * 0.54, tipX, tipY);
          ctx.stroke();
          // Seed plume on tallest shore reed blade
          if (g.reed && b === Math.floor(mid)) {
            ctx.fillStyle = reedPlume;
            ctx.beginPath();
            ctx.ellipse(tipX, tipY + 0.8, 1.5, 2.7, (fan + wind) * 0.06, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Subtle glowing constellation lines connecting adjacent collected golden stars (>= 4 collected; warm shimmer at 12/12)
    if (state.starCount >= 4) {
      const all12 = state.starCollector;
      const activeEdges = CONSTELLATION_EDGES.filter(([a, b]) => state.stars.has(a) && state.stars.has(b));
      if (activeEdges.length < 2) {
        const ids = [...state.stars], seen = new Set(activeEdges.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
        for (const id of ids) {
          const sA = COVE_STARS[id];
          let best = -1, bestD = 340;
          for (const other of ids) {
            if (other === id) continue;
            const d = dist(sA.x, sA.y, COVE_STARS[other].x, COVE_STARS[other].y);
            if (d < bestD) { bestD = d; best = other; }
          }
          if (best >= 0) {
            const key = `${Math.min(id, best)}-${Math.max(id, best)}`;
            if (!seen.has(key)) { seen.add(key); activeEdges.push([id, best]); }
          }
        }
      }
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < activeEdges.length; i++) {
        const a = COVE_STARS[activeEdges[i][0]], b = COVE_STARS[activeEdges[i][1]];
        const wave = calm ? 0.65 : 0.5 + 0.5 * Math.sin(time * (all12 ? 2.8 : 1.7) + i * 0.55);
        const haloAlpha = (all12 ? 0.24 + wave * 0.24 : 0.14 + wave * 0.1) + nf * 0.16;
        const coreAlpha = (all12 ? 0.54 + wave * 0.34 : 0.34 + wave * 0.16) + nf * 0.18;
        ctx.strokeStyle = `rgba(255,216,107,${clamp(haloAlpha, 0, 0.85).toFixed(3)})`;
        ctx.lineWidth = all12 ? 5.6 : 3.6;
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = `rgba(255,248,220,${clamp(coreAlpha, 0, 0.95).toFixed(3)})`;
        ctx.lineWidth = all12 ? 1.7 : 1.25;
        if (!all12) ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.setLineDash([]);
      // Soft glowing anchor pinpoints on collected stars
      for (const id of state.stars) {
        const s = COVE_STARS[id];
        const tw = calm ? 0.7 : 0.55 + 0.45 * Math.sin(time * (all12 ? 3.8 : 2.2) + id * 0.9);
        const r = all12 ? 10 + tw * 5 : 6.5;
        const ng = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, r);
        ng.addColorStop(0, `rgba(255,244,196,${(all12 ? 0.58 + tw * 0.25 : 0.38).toFixed(2)})`);
        ng.addColorStop(1, 'rgba(255,216,107,0)');
        ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = all12 ? '#fff6d1' : '#ffd86b';
        if (all12) {
          drawStarShape(ctx, s.x, s.y, 4.4 + tw * 1.4, 1.9 + tw * 0.5, calm ? 0 : time * 0.8 + id);
          ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Warm traveling starlight shimmer glints along the completed 12-star ring
      if (all12 && !calm) {
        const ringN = CONSTELLATION_RING.length;
        for (let k = 0; k < 3; k++) {
          const pos = ((time * 1.35 + (k * ringN) / 3) % ringN + ringN) % ringN;
          const idx = Math.floor(pos), frac = pos - idx;
          const a = COVE_STARS[CONSTELLATION_RING[idx]], b = COVE_STARS[CONSTELLATION_RING[(idx + 1) % ringN]];
          const gx = a.x + (b.x - a.x) * frac, gy = a.y + (b.y - a.y) * frac;
          const sg = ctx.createRadialGradient(gx, gy, 1, gx, gy, 14);
          sg.addColorStop(0, 'rgba(255,250,224,.95)'); sg.addColorStop(1, 'rgba(255,216,107,0)');
          ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(gx, gy, 14, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    // 12 Optional Collectible Golden Stars (hovering contact AO, additive bloom & gentle bob)
    for (const s of COVE_STARS) {
      if (state.stars.has(s.id)) continue;
      const bob = calm ? 0 : Math.sin(tAnim * 3.2 + s.id) * 3;
      const aura = 15 + (calm ? 0 : Math.sin(tAnim * 4.5 + s.id) * 3);
      drawContactAO(ctx, s.x, s.y + 14, 10 - bob * 0.35, 3.8 - bob * 0.12, 0.48 * aoStrength);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawEmissiveBloom(ctx, s.x, s.y + bob, 20 + (calm ? 0 : Math.sin(tAnim * 4.5 + s.id) * 3), '255,222,120', '245,176,56', isNight ? 0.56 : 0.38);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,216,107,.35)';
      ctx.beginPath(); ctx.arc(s.x, s.y + bob, aura, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd86b'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 1.6;
      drawStarShape(ctx, s.x, s.y + bob, 11, 5, calm ? 0 : Math.sin(tAnim * 1.4 + s.id) * 0.25);
      ctx.fill(); ctx.stroke();
    }

    // Pillar 1: Contact AO Shadows beneath painted lantern posts & garden corners
    if (coveBgReady) {
      for (let i = 0; i < POST_AO.length; i++) {
        const pa = POST_AO[i];
        drawContactAO(ctx, pa.x, pa.y, pa.rx, pa.ry, pa.a * aoStrength);
      }
    }

    // Determine recommended active landmark for a subtle vertical light-pillar cue
    const activeGoal = state.canFlyBeacon ? 'lighthouse' : state.energy < 22 ? 'kettle' : state.oil >= FORGE_OIL_COST ? 'workshop' : 'pier';

    // 4 Corner Landmark Buildings (grounded with Contact AO + glowing windows & beacons)
    for (const z of ZONES) {
      const active = nearZone && nearZone.id === z.id;
      const pulse = calm ? 0.55 : 0.5 + 0.5 * Math.sin(tAnim * 3.6 + z.x * 0.01);
      ctx.save(); ctx.translate(z.x, z.y);
      // Grounding Contact AO beneath each interactive station footprint
      const zao = ZONE_AO[z.id];
      if (zao) {
        const stIntensity = (coveBgReady ? zao.alpha : 0.88) * aoStrength;
        drawContactAO(ctx, zao.dx, zao.dy, zao.rx, zao.ry, stIntensity);
      }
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

    // Pillar 4A: Multi-stop additive emissive bloom halos on Lighthouse Crown & Harbour Lanterns
    {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bloomScale = isNight ? 1.05 : isRain ? 0.92 : isSunset ? 0.78 : 0.36 + nf * 0.68;
      // Grand Lighthouse crown emissive bloom + incandescent star flare when beacon is ready/lit
      const lhPulse = calm ? 0 : Math.sin(tAnim * 3.8) * 5.5;
      const lhReady = state.canFlyBeacon || state.beaconLit;
      const lhR = (lhReady ? 84 : 62) + nf * 18 + lhPulse;
      const lhA = clamp((lhReady ? 0.72 : 0.44) * bloomScale + (lhReady ? 0.16 : 0), 0.18, 0.88);
      drawEmissiveBloom(ctx, 728, 112, lhR, '255,226,126', '255,168,68', lhA);
      if (lhReady || isNight) {
        // Subtle crisp optical cross-glint on the lighthouse lens
        const glintW = (lhReady ? 34 : 22) + (calm ? 0 : Math.sin(tAnim * 4.4) * 4);
        const glintA = clamp((lhReady ? 0.34 : 0.20) * bloomScale, 0.08, 0.42);
        const hg = ctx.createLinearGradient(728 - glintW, 112, 728 + glintW, 112);
        hg.addColorStop(0, 'rgba(255,248,214,0)');
        hg.addColorStop(0.5, `rgba(255,248,214,${glintA.toFixed(3)})`);
        hg.addColorStop(1, 'rgba(255,248,214,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(728 - glintW, 110.5, glintW * 2, 3);
      }
      // Harbour hanging lanterns & garden corner lantern posts
      if (coveBgReady) {
        for (let i = 1; i < PAINTED_LAMPS.length; i++) {
          const lp = PAINTED_LAMPS[i];
          const p = calm ? 0 : Math.sin(tAnim * 3.4 + lp.x * 0.05) * 3;
          drawEmissiveBloom(ctx, lp.x, lp.y, lp.r * 0.78 + nf * 14 + p, lp.color, '245,164,58', 0.44 * bloomScale);
        }
      } else {
        for (let i = 0; i < LAMP_POSTS.length; i++) {
          const lp = LAMP_POSTS[i];
          const p = calm ? 0 : Math.sin(tAnim * 3.4 + lp.x * 0.05) * 3;
          drawEmissiveBloom(ctx, lp.x, lp.y - 14, 34 + nf * 16 + p, '255,220,116', '245,166,54', 0.48 * bloomScale);
        }
      }
      // Moored rowboat bow brass lantern pinpoint bloom
      const boatBowX = boatX + Math.cos(boatTilt) * 13.5, boatBowY = boatY + Math.sin(boatTilt) * 13.5;
      drawEmissiveBloom(ctx, boatBowX, boatBowY, 16 + nf * 8, '255,224,124', '245,170,56', 0.36 * bloomScale);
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
      // Grounded two-stage dark-indigo radial Contact AO shadow beneath Barnaby & Pip
      drawContactAO(ctx, 0, 20 + bob, 17.5 - bob * 0.45, 6.8 - bob * 0.16, 0.94 * aoStrength);
      drawContactAO(ctx, 0, 20 + bob, 9.5 - bob * 0.25, 3.6 - bob * 0.1, 0.62 * aoStrength);
      // Animated legs
      ctx.fillStyle = '#142238';
      ctx.fillRect(-6, 13, 4.5, 6 + walkSwing * 2); ctx.fillRect(1.5, 13, 4.5, 6 - walkSwing * 2);
      // Coat + gold anchor buttons
      ctx.fillStyle = def.color; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-12, -5, 24, 21, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(-4, 2, 1.8, 0, Math.PI * 2); ctx.arc(4, 2, 1.8, 0, Math.PI * 2); ctx.arc(-4, 9, 1.8, 0, Math.PI * 2); ctx.arc(4, 9, 1.8, 0, Math.PI * 2); ctx.fill();
      // Handheld brass lantern + additive emissive bloom halo
      ctx.strokeStyle = '#142238'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(11, -1); ctx.lineTo(14, 4); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(14, 7, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawEmissiveBloom(ctx, 14, 7, 16 + nf * 10, '255,224,124', '245,168,54', isNight ? 0.56 : isRain ? 0.48 : 0.24 + nf * 0.34);
      ctx.restore();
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
    // Grounded two-stage dark-indigo radial Contact AO shadow beneath the walking Sailor
    drawContactAO(ctx, 0, 21 + pbob, 19.5 - pbob * 0.5, 7.4 - pbob * 0.18, 0.98 * aoStrength);
    drawContactAO(ctx, 0, 21 + pbob, 10.5 - pbob * 0.28, 3.9 - pbob * 0.1, 0.68 * aoStrength);
    // Animated walking legs
    ctx.fillStyle = '#142238';
    ctx.fillRect(-6.5, 14, 5, 6.5 + stride * 3); ctx.fillRect(1.5, 14, 5, 6.5 - stride * 3);
    // Peacoat & crimson scarf
    ctx.fillStyle = '#1d4f7a'; ctx.strokeStyle = '#142238'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-13, -5, 26, 22, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bc2130'; ctx.beginPath(); ctx.roundRect(-9, -6, 18, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(-4, 4, 1.7, 0, Math.PI * 2); ctx.arc(4, 4, 1.7, 0, Math.PI * 2); ctx.fill();
    // Swinging handheld brass lantern + additive emissive bloom halo
    ctx.strokeStyle = '#142238'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(player.face * 12, -1); ctx.lineTo(plx, ply - 2); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(plx, ply + 1, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawEmissiveBloom(ctx, plx, ply + 1, 20 + nf * 14, '255,226,128', '248,172,56', isNight ? 0.62 : isRain ? 0.52 : 0.26 + nf * 0.36);
    ctx.restore();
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
      const mx = ((m.x + (calm ? 0 : time * m.vx)) % (W - 80)) + 40;
      const my = m.y + (calm ? 0 : Math.sin(time * 1.6 + m.phase) * 14);
      ctx.globalAlpha = 0.35 + (0.35 + nf * 0.25) * (calm ? 0.65 : 0.5 + 0.5 * Math.sin(time * 3.4 + m.phase));
      ctx.fillStyle = isSunset ? '#ffd88a' : theme.mote;
      if (theme.leaf && !isNight) {
        ctx.save(); ctx.translate(mx, my); ctx.rotate(calm ? m.phase : time * 1.2 + m.phase);
        ctx.beginPath(); ctx.ellipse(0, 0, m.r * 1.6, m.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Pillar 5B: Pre-allocated pool of drifting golden fireflies (Night/Golden) & sunlit sea-spray motes (Dawn/Day/Rain)
    {
      const fireflyMix = isNight || isSunset ? 1 : isRain ? 0 : clamp((nf - 0.26) / 0.28, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ATMO_POOL_SIZE; i++) {
        const p = atmoPool[i];
        const wave = calm ? 0.72 : 0.5 + 0.5 * Math.sin(tAnim * p.twinkleSpd + p.phase);
        const tw = calm ? 0.66 : 0.16 + 0.84 * wave * wave;
        if (fireflyMix >= 0.5 || (fireflyMix > 0.08 && !p.coast)) {
          // Twinkling golden fireflies (Night / Golden Sunset / twilight)
          const fAlpha = tw * (isNight ? 0.92 : isSunset ? 0.78 : clamp(fireflyMix * 0.95, 0.22, 0.88));
          const haloR = p.r * (isNight ? 5.2 : 4.3);
          const fg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, haloR);
          if (isNight || nf > 0.68) {
            fg.addColorStop(0, `rgba(255,248,180,${fAlpha.toFixed(3)})`);
            fg.addColorStop(0.45, `rgba(196,248,162,${(fAlpha * 0.42).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(196,248,162,0)');
          } else {
            fg.addColorStop(0, `rgba(255,238,168,${fAlpha.toFixed(3)})`);
            fg.addColorStop(0.5, `rgba(255,178,96,${(fAlpha * 0.36).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(255,178,96,0)');
          }
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255,252,216,${clamp(fAlpha * 1.05, 0, 1).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.64, 0, Math.PI * 2); ctx.fill();
        } else {
          // Sunlit sea-spray motes (Dawn / Day / Rainy Harbour)
          const sprayRgb = isRain ? '206,234,252' : nf < 0.16 ? '255,246,222' : '232,250,255';
          const sAlpha = tw * (isRain ? 0.44 : p.coast ? 0.62 : 0.42) * (1 - fireflyMix * 0.5);
          const haloR = p.r * 3.4;
          const sg = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, haloR);
          sg.addColorStop(0, `rgba(${sprayRgb},${sAlpha.toFixed(3)})`);
          sg.addColorStop(0.55, `rgba(182,232,248,${(sAlpha * 0.32).toFixed(3)})`);
          sg.addColorStop(1, 'rgba(182,232,248,0)');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255,255,255,${clamp(sAlpha * 0.9, 0, 0.85).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.52, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    // Soaring coastal seagulls (quietly tucked away during heavy rain or night)
    ctx.globalAlpha = isRain ? 0.16 : isNight ? 0.24 : 0.78 - nf * 0.28;
    ctx.strokeStyle = '#fffdf6'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    for (const g of gulls) {
      const gx = ((g.x + (calm ? 0 : time * g.sp)) % (W + 100)) - 50;
      const gy = g.y + (calm ? 0 : Math.sin(time * 1.1 + g.phase) * 12);
      const flap = calm ? 1.5 : Math.sin(time * 6.5 + g.phase) * 4;
      ctx.beginPath();
      ctx.moveTo(gx - 9, gy - flap); ctx.quadraticCurveTo(gx - 4, gy - 4, gx, gy);
      ctx.quadraticCurveTo(gx + 4, gy - 4, gx + 9, gy - flap);
      ctx.stroke();
    }
    // Animated diagonal silver rain streaks & misty twilight sheen in Rainy Harbour mode
    if (isRain) {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      if (calm) {
        const mist = ctx.createLinearGradient(0, 0, 0, H);
        mist.addColorStop(0, 'rgba(196,222,246,.12)');
        mist.addColorStop(1, 'rgba(140,182,214,.05)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.lineCap = 'round';
        for (const d of rainDrops) {
          ctx.strokeStyle = `rgba(218,238,255,${d.alpha.toFixed(2)})`;
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Pillar 3: Volumetric Sunbeam / Moonbeam God Rays (diagonal feathered shafts, frozen under reduced motion)
    {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      let rayCoreRgb, rayEdgeRgb, rayBaseA;
      if (isSunset) {
        rayCoreRgb = '255,218,136'; rayEdgeRgb = '255,164,84'; rayBaseA = 0.092;
      } else if (isNight) {
        rayCoreRgb = '166,220,255'; rayEdgeRgb = '112,170,242'; rayBaseA = 0.072;
      } else if (isRain) {
        rayCoreRgb = '186,218,242'; rayEdgeRgb = '136,178,214'; rayBaseA = 0.036;
      } else if (nf >= 0.68) {
        rayCoreRgb = '168,220,255'; rayEdgeRgb = '118,174,244'; rayBaseA = 0.068;
      } else if (nf >= 0.32) {
        rayCoreRgb = '255,216,134'; rayEdgeRgb = '255,174,98'; rayBaseA = 0.080;
      } else if (nf >= 0.15) {
        // Gentle sunlit Day sky shafts
        rayCoreRgb = '238,248,255'; rayEdgeRgb = '210,236,255'; rayBaseA = 0.062;
      } else {
        // Warm golden Dawn shafts
        rayCoreRgb = '255,228,162'; rayEdgeRgb = '255,192,126'; rayBaseA = 0.074;
      }
      for (let i = 0; i < VOLUMETRIC_RAYS.length; i++) {
        const ray = VOLUMETRIC_RAYS[i];
        const drift = calm ? 0 : Math.sin(tAnim * ray.speed + ray.phase) * 18;
        const breath = calm ? 0.78 : 0.64 + 0.36 * Math.sin(tAnim * (ray.speed * 1.35) + ray.phase * 1.6);
        const a = rayBaseA * ray.weight * breath;
        ctx.save();
        ctx.translate(ray.x + drift, ray.y);
        ctx.rotate(ray.angle);
        ctx.scale(ray.rx, ray.ry);
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        rg.addColorStop(0, `rgba(${rayCoreRgb},${a.toFixed(4)})`);
        rg.addColorStop(0.36, `rgba(${rayCoreRgb},${(a * 0.62).toFixed(4)})`);
        rg.addColorStop(0.72, `rgba(${rayEdgeRgb},${(a * 0.22).toFixed(4)})`);
        rg.addColorStop(1, `rgba(${rayEdgeRgb},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Pillar 4B: Filmic warm-key / cool-shadow edge vignette & cohesive atmosphere color-grading pass
    {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      // Subtle warm-key / lunar-key directional wash (keeps central gameplay & labels crisp)
      const keyGrad = ctx.createLinearGradient(0, 0, W * 0.78, H * 0.82);
      if (isSunset) {
        keyGrad.addColorStop(0, 'rgba(255,188,104,.10)');
        keyGrad.addColorStop(0.55, 'rgba(255,156,96,.02)');
        keyGrad.addColorStop(1, 'rgba(42,28,74,.10)');
      } else if (isNight) {
        keyGrad.addColorStop(0, 'rgba(132,190,250,.07)');
        keyGrad.addColorStop(0.5, 'rgba(22,42,84,.01)');
        keyGrad.addColorStop(1, 'rgba(8,14,38,.12)');
      } else if (isRain) {
        keyGrad.addColorStop(0, 'rgba(156,196,226,.06)');
        keyGrad.addColorStop(0.55, 'rgba(26,52,78,.01)');
        keyGrad.addColorStop(1, 'rgba(10,22,42,.11)');
      } else {
        keyGrad.addColorStop(0, `rgba(${mix(255, 138, nf)},${mix(232, 188, nf)},${mix(176, 246, nf)},.07)`);
        keyGrad.addColorStop(0.55, 'rgba(255,220,164,0)');
        keyGrad.addColorStop(1, `rgba(${mix(18, 10, nf)},${mix(42, 20, nf)},${mix(68, 48, nf)},${(0.06 + nf * 0.05).toFixed(3)})`);
      }
      ctx.fillStyle = keyGrad;
      ctx.fillRect(0, 0, W, H);

      // Cool-shadow filmic edge vignette (clear center r < 0.56 so text & actors retain high contrast)
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(1, H / W);
      const vigR = W * 0.62;
      const vig = ctx.createRadialGradient(0, 0, vigR * 0.56, 0, 0, vigR);
      const vigRgb = isSunset ? '24,20,52' : isNight ? '6,13,34' : isRain ? '10,24,44' : `${mix(14, 8, nf)},${mix(32, 16, nf)},${mix(56, 40, nf)}`;
      const vigMax = isNight ? 0.32 : isRain ? 0.27 : isSunset ? 0.25 : 0.17 + nf * 0.13;
      vig.addColorStop(0, `rgba(${vigRgb},0)`);
      vig.addColorStop(0.68, `rgba(${vigRgb},${(vigMax * 0.34).toFixed(3)})`);
      vig.addColorStop(1, `rgba(${vigRgb},${vigMax.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(-W * 0.55, -W * 0.55, W * 1.1, W * 1.1);
      ctx.restore();
      ctx.restore();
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
    rctx.fillStyle = atmosphere === 'rain' ? '#24455d' : atmosphere === 'sunset' ? '#6c8d9f' : visualNight > 0.5 ? '#162f4f' : '#c6e2ec';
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
    visualNight += (targetNight() - visualNight) * Math.min(1, dt * (atmosphere === 'auto' ? 1.4 : 4.5));
    if (moodHold > 0) {
      moodHold -= dt;
      if (moodHold <= 0) updateHud();
    }
    if (modalTick) { modalTick(dt); return; }

    // Step pre-allocated Rainy Harbour streaks & ripples in-place (zero GC spikes, respects reduced motion)
    const isCalm = reduced();
    if (atmosphere === 'rain' && !isCalm) {
      for (let i = 0; i < MAX_RAIN; i++) {
        const d = rainDrops[i];
        d.x -= d.speed * 0.24 * dt;
        d.y += d.speed * dt;
        if (d.y > H + 24) {
          d.y = -18 - ((i * 19) % 28);
          d.x = ((d.x + 73 + (i * 29) % 80) % (W + 140)) - 20;
        } else if (d.x < -30) {
          d.x += W + 140;
        }
      }
      for (let i = 0; i < MAX_RAIN_RIPPLES; i++) {
        const r = rainRipples[i];
        r.age += dt;
        if (r.age >= r.max) {
          r.age = 0;
          r.zoneIdx = (r.zoneIdx + 1) % RAIN_PUDDLES.length;
          const z = RAIN_PUDDLES[r.zoneIdx];
          r.x = z.x + (Math.random() * 2 - 1) * z.rx;
          r.y = z.y + (Math.random() * 2 - 1) * z.ry;
        }
      }
    }

    // Step pre-allocated firefly / sunlit sea-spray pool in-place (zero allocations, zero motion under reduced motion)
    if (!isCalm) {
      const fireflyMode = atmosphere === 'night' || atmosphere === 'sunset' || (atmosphere === 'auto' && visualNight >= 0.35);
      const driftMul = atmosphere === 'rain' ? 1.45 : fireflyMode ? 0.62 : 1.05;
      for (let i = 0; i < ATMO_POOL_SIZE; i++) {
        const p = atmoPool[i];
        p.x += p.vx * driftMul * dt;
        if (p.x > W - 26) p.x = 26 + ((p.x - (W - 26)) % 40);
        const freq = fireflyMode ? 1.45 : 2.05;
        const amp = fireflyMode ? p.bobAmp : p.bobAmp * 0.62;
        p.y = clamp(p.homeY + Math.sin(time * freq + p.phase) * amp, 18, H - 18);
      }
    }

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
  $('[data-atmo]').addEventListener('click', () => setAtmosphere());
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
    } else if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      setAtmosphere();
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
  window.__cove = { state, updateHud, setAtmosphere, openCargo, openForge, openKettle, openBeaconFinale, openNpcChat, openQuestBoard, doGarden, close: () => leave('home') };
}
