// Tower Camp: cozy interactive 2D courtyard for IELTS Tower of Cohesion — stateful Cohesion Garden, Bridge Forge,
// Scribe's Desk, Base Kettle, roaming mentors Beatrice & Bram, and the Band 9 Citadel Sky Ascent finale.
import {
  SEEDS, GRID_COLS, GRID_ROWS, MAX_ASCENT, SCRIBE_SPARK_COST,
  WORLD_BOUNDS, CAMP_STARS, DAILY_QUESTS, unlockedGallery, stepWalker,
  CampState, BridgeCatchGame, ScribeGame, SkyAscent, playableContext,
} from './rules.js';
import { MENTORS, MentorChat } from './npc.js';
import { openCitadelObservatory } from './citadel3d.js';

const SAVE_KEY = 'ielts_tower_camp_v1';
const W = 960, H = 640;
let campBgImg = null, campBgReady = false;
function ensureCampBg() {
  if (campBgImg) return;
  campBgImg = new Image();
  campBgImg.decoding = 'async';
  campBgImg.onload = () => { campBgReady = true; };
  campBgImg.src = 'art/camp-bg.jpg';
}
const PAINTED_TORCHES = [
  { x: 350, y: 222, r: 52, color: '255,209,102' },
  { x: 610, y: 222, r: 52, color: '255,209,102' },
  { x: 350, y: 396, r: 52, color: '255,209,102' },
  { x: 610, y: 396, r: 52, color: '255,209,102' },
  { x: 156, y: 156, r: 74, color: '76,201,255' },
  { x: 804, y: 164, r: 66, color: '255,209,102' },
  { x: 806, y: 476, r: 58, color: '255,209,102' },
  { x: 156, y: 474, r: 54, color: '94,230,168' },
];
const CHAPTER_AURAS = [
  { tint: 'rgba(76,201,255,.06)',  mote: '#ffd166', label: 'Band 6 Foundation' },
  { tint: 'rgba(56,189,248,.09)',  mote: '#7dd3fc', label: 'Band 7 Contrast' },
  { tint: 'rgba(94,230,168,.09)',  mote: '#6ee7b7', label: 'Band 7.5 Consequence' },
  { tint: 'rgba(192,132,252,.10)', mote: '#e9d5ff', label: 'Band 8 Synthesis' },
  { tint: 'rgba(255,209,102,.10)', mote: '#fde047', label: 'Band 9 Citadel' },
];
const VINE_CORNERS = [
  { x: 344, y: 242, c: '#5ee6a8' }, { x: 616, y: 242, c: '#4cc9ff' },
  { x: 344, y: 398, c: '#ffd166' }, { x: 616, y: 398, c: '#5ee6a8' },
  { x: 420, y: 218, c: '#ffd166' }, { x: 540, y: 218, c: '#4cc9ff' },
  { x: 420, y: 424, c: '#5ee6a8' }, { x: 540, y: 424, c: '#ffd166' },
];
const AMBIENT_QUIPS = {
  beatrice: [
    '“Despite of” is strictly banned on this terrace.',
    'Follow “However” with a crisp comma.',
    'Use “; however,” — never a comma splice between clauses.',
    '“Although” loves a clause — never pair it with “but”!',
  ],
  bram: [
    'Need sharp contrast? “Whereas” links two clauses!',
    'Fresh Band 9 Orchids yield triple Cohesion Sparks!',
    'Semicolons: the VIP pass from Band 7 to Band 8.5!',
    'Try the IELTS Duel Arena — I rarely lose!',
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

const BRAZIERS = [
  { x: 280, y: 235 }, { x: 680, y: 235 },
  { x: 280, y: 415 }, { x: 680, y: 415 },
  { x: 480, y: 175 }, { x: 480, y: 468 },
];

const CONSTELLATION_EDGES = [
  [10, 0], [0, 1], [1, 8], [8, 2], [2, 3], [3, 11],
  [11, 7], [7, 6], [6, 9], [9, 5], [5, 4], [4, 10],
  [1, 2], [5, 6], [0, 4], [3, 7],
];
const CONSTELLATION_RING = [10, 0, 1, 8, 2, 3, 11, 7, 6, 9, 5, 4];

const CLOUD_WISPS = [
  { x: 90,  y: 22,     rx: 118, ry: 14, vx: 7.2,  vy: 0,    alpha: 0.16, phase: 0.4, edge: 'top' },
  { x: 420, y: 16,     rx: 146, ry: 16, vx: 5.4,  vy: 0,    alpha: 0.14, phase: 1.8, edge: 'top' },
  { x: 780, y: 28,     rx: 128, ry: 13, vx: 8.6,  vy: 0,    alpha: 0.15, phase: 3.1, edge: 'top' },
  { x: 140, y: H - 24, rx: 150, ry: 17, vx: -6.2, vy: 0,    alpha: 0.17, phase: 0.9, edge: 'bottom' },
  { x: 520, y: H - 18, rx: 168, ry: 19, vx: -4.8, vy: 0,    alpha: 0.15, phase: 2.5, edge: 'bottom' },
  { x: 860, y: H - 30, rx: 132, ry: 15, vx: -7.5, vy: 0,    alpha: 0.16, phase: 4.2, edge: 'bottom' },
  { x: 18,     y: 168, rx: 42,  ry: 22, vx: 0,    vy: -4.2, alpha: 0.15, phase: 1.1, edge: 'left' },
  { x: 24,     y: 448, rx: 46,  ry: 24, vx: 0,    vy: -3.4, alpha: 0.14, phase: 3.7, edge: 'left' },
  { x: W - 18, y: 210, rx: 44,  ry: 22, vx: 0,    vy: -3.9, alpha: 0.15, phase: 2.2, edge: 'right' },
  { x: W - 24, y: 468, rx: 42,  ry: 23, vx: 0,    vy: -3.1, alpha: 0.14, phase: 5.0, edge: 'right' },
];
const MAX_SPARKS = 120;
const MAX_RAIN_DROPS = 68;
const MAX_RAIN_RIPPLES = 22;
const FIREFLY_POOL_SIZE = 34;

// Grounded stone lanterns, pedestal braziers & table lamps aligned to art/camp-bg.jpg (960x640)
const COURTYARD_LANTERNS = [
  // 4 central garden corner torch-braziers
  { x: 350, y: 222, aoY: 238, aoRx: 18, aoRy: 8.5, bloomR: 62, coreR: 18, rgb: '255,204,102', weight: 1.0, phase: 0.2 },
  { x: 610, y: 222, aoY: 238, aoRx: 18, aoRy: 8.5, bloomR: 62, coreR: 18, rgb: '255,204,102', weight: 1.0, phase: 1.4 },
  { x: 350, y: 396, aoY: 412, aoRx: 18, aoRy: 8.5, bloomR: 64, coreR: 19, rgb: '255,204,102', weight: 1.05, phase: 2.7 },
  { x: 610, y: 396, aoY: 412, aoRx: 18, aoRy: 8.5, bloomR: 64, coreR: 19, rgb: '255,204,102', weight: 1.05, phase: 3.9 },
  // Top & bottom balustrade stone lanterns
  { x: 413, y: 94,  aoY: 103, aoRx: 13, aoRy: 6.5, bloomR: 40, coreR: 12, rgb: '255,212,118', weight: 0.72, phase: 0.8 },
  { x: 547, y: 94,  aoY: 103, aoRx: 13, aoRy: 6.5, bloomR: 40, coreR: 12, rgb: '255,212,118', weight: 0.72, phase: 2.1 },
  { x: 413, y: 548, aoY: 556, aoRx: 13, aoRy: 6.5, bloomR: 42, coreR: 12, rgb: '255,212,118', weight: 0.76, phase: 3.4 },
  { x: 547, y: 548, aoY: 556, aoRx: 13, aoRy: 6.5, bloomR: 42, coreR: 12, rgb: '255,212,118', weight: 0.76, phase: 4.6 },
  // West & east balustrade stone lanterns
  { x: 100, y: 280, aoY: 289, aoRx: 13, aoRy: 6.5, bloomR: 38, coreR: 11, rgb: '255,210,114', weight: 0.68, phase: 1.1 },
  { x: 100, y: 360, aoY: 369, aoRx: 13, aoRy: 6.5, bloomR: 38, coreR: 11, rgb: '255,210,114', weight: 0.68, phase: 2.6 },
  { x: 860, y: 280, aoY: 289, aoRx: 13, aoRy: 6.5, bloomR: 38, coreR: 11, rgb: '255,210,114', weight: 0.68, phase: 4.1 },
  { x: 860, y: 360, aoY: 369, aoRx: 13, aoRy: 6.5, bloomR: 38, coreR: 11, rgb: '255,210,114', weight: 0.68, phase: 5.3 },
  // Quadrant curved-wall pedestal lanterns
  { x: 715, y: 186, aoY: 195, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,210,110', weight: 0.78, phase: 0.5 },
  { x: 765, y: 260, aoY: 269, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,210,110', weight: 0.78, phase: 1.9 },
  { x: 171, y: 375, aoY: 384, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,208,112', weight: 0.78, phase: 3.1 },
  { x: 245, y: 452, aoY: 461, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,208,112', weight: 0.78, phase: 4.4 },
  { x: 791, y: 383, aoY: 392, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,208,112', weight: 0.78, phase: 5.6 },
  { x: 706, y: 468, aoY: 477, aoRx: 15, aoRy: 7.5, bloomR: 44, coreR: 13, rgb: '255,208,112', weight: 0.78, phase: 1.3 },
];

// Landmark hearth embers (Bridge Forge cyan hearth, Base Kettle warm stove, Scribe Desk candles, Sky Lift burner)
const COURTYARD_HEARTHS = [
  { x: 136, y: 152, bloomR: 72, coreR: 22, rgb: '76,214,255',  weight: 0.96, phase: 0.4 },
  { x: 156, y: 474, bloomR: 62, coreR: 18, rgb: '255,186,92',  weight: 0.74, phase: 1.8 },
  { x: 834, y: 443, bloomR: 42, coreR: 13, rgb: '255,208,108', weight: 0.82, phase: 2.9 },
  { x: 782, y: 488, bloomR: 40, coreR: 12, rgb: '255,204,104', weight: 0.76, phase: 4.2 },
  { x: 804, y: 164, bloomR: 68, coreR: 20, rgb: '255,214,112', weight: 0.82, phase: 5.1 },
];

// Cypresses & potted courtyard planters grounded with dark-violet Contact-AO
const COURTYARD_PLANTERS = [
  { x: 272, y: 102, rx: 19, ry: 8.5, alpha: 0.44 },
  { x: 382, y: 102, rx: 19, ry: 8.5, alpha: 0.44 },
  { x: 578, y: 102, rx: 19, ry: 8.5, alpha: 0.44 },
  { x: 686, y: 102, rx: 19, ry: 8.5, alpha: 0.44 },
  { x: 270, y: 143, rx: 17, ry: 8.0, alpha: 0.40 },
  { x: 276, y: 516, rx: 17, ry: 8.0, alpha: 0.40 },
  { x: 276, y: 553, rx: 18, ry: 8.2, alpha: 0.42 },
  { x: 382, y: 553, rx: 18, ry: 8.2, alpha: 0.42 },
  { x: 578, y: 553, rx: 18, ry: 8.2, alpha: 0.42 },
  { x: 686, y: 516, rx: 17, ry: 8.0, alpha: 0.40 },
  { x: 686, y: 553, rx: 18, ry: 8.2, alpha: 0.42 },
  { x: 74,  y: 289, rx: 16, ry: 8.0, alpha: 0.40 },
  { x: 74,  y: 369, rx: 16, ry: 8.0, alpha: 0.40 },
  { x: 886, y: 289, rx: 16, ry: 8.0, alpha: 0.40 },
  { x: 886, y: 369, rx: 16, ry: 8.0, alpha: 0.40 },
];

const SEED_BLOOM_RGB = {
  add: '104,218,255',
  con: '94,238,176',
  b9:  '255,212,104',
};

// Volumetric diagonal Gothic cathedral sunbeams / moonbeams from upper spire arches
const GOTHIC_BEAMS = [
  { x: 145, w: 68,  len: 460, weight: 0.72, phase: 0.3, landX: 252, landY: 365, landRx: 64, landRy: 22 },
  { x: 298, w: 92,  len: 540, weight: 1.00, phase: 1.6, landX: 427, landY: 446, landRx: 86, landRy: 26 },
  { x: 472, w: 104, len: 560, weight: 0.94, phase: 2.9, landX: 605, landY: 462, landRx: 90, landRy: 28 },
  { x: 642, w: 78,  len: 470, weight: 0.76, phase: 4.1, landX: 752, landY: 378, landRx: 68, landRy: 22 },
  { x: 786, w: 62,  len: 390, weight: 0.58, phase: 5.2, landX: 877, landY: 312, landRx: 54, landRy: 18 },
];

// Foreground reflective fountain-basin / rain-sheen wet stone zones & Forge quench troughs
const PLANAR_SHEEN_POOLS = [
  { x: 480, y: 476, rx: 126, ry: 33, weight: 1.0, primary: true },
  { x: 480, y: 162, rx: 98,  ry: 23, weight: 0.68, primary: false },
  { x: 228, y: 320, rx: 56,  ry: 22, weight: 0.54, primary: false },
  { x: 732, y: 320, rx: 56,  ry: 22, weight: 0.54, primary: false },
];
const FORGE_TROUGHS = [
  { x: 218, y: 146, w: 15, h: 34 },
  { x: 126, y: 226, w: 34, h: 13 },
];
const TORCH_REFLECTIONS = [
  { x: 350, y: 408, len: 46, w: 22, rgb: '255,208,116', weight: 1.0, phase: 0.4 },
  { x: 610, y: 408, len: 46, w: 22, rgb: '255,208,116', weight: 1.0, phase: 1.9 },
  { x: 350, y: 236, len: 34, w: 18, rgb: '255,208,116', weight: 0.72, phase: 2.7 },
  { x: 610, y: 236, len: 34, w: 18, rgb: '255,208,116', weight: 0.72, phase: 3.5 },
  { x: 413, y: 540, len: 28, w: 16, rgb: '255,214,128', weight: 0.78, phase: 4.3, up: true },
  { x: 547, y: 540, len: 28, w: 16, rgb: '255,214,128', weight: 0.78, phase: 5.1, up: true },
  { x: 136, y: 166, len: 36, w: 24, rgb: '88,214,255',  weight: 0.78, phase: 0.9 },
  { x: 806, y: 486, len: 32, w: 20, rgb: '255,204,112', weight: 0.65, phase: 2.3 },
];

// Deterministic clusters of wind-swaying courtyard ivy & grass blades along stone borders
const IVY_PALETTES = {
  dusk:  ['#2a5a4b', '#3a755d', '#4f946d', '#75b57e'],
  rain:  ['#1d494c', '#2a6664', '#3c857a', '#64b5a2'],
  night: ['#173847', '#235161', '#35707d', '#5aa0a6'],
  auto:  ['#245049', '#346d5f', '#488d72', '#6eb08b'],
};

function buildIvyClusters() {
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const anchors = [
    // Top parapet stone borders
    { x: 244, y: 103, n: 6, ivy: true },  { x: 300, y: 101, n: 5, ivy: false },
    { x: 356, y: 102, n: 6, ivy: true },  { x: 440, y: 92,  n: 5, ivy: true },
    { x: 520, y: 92,  n: 5, ivy: true },  { x: 604, y: 102, n: 6, ivy: true },
    { x: 660, y: 101, n: 5, ivy: false }, { x: 716, y: 103, n: 6, ivy: true },
    // Bottom parapet stone borders
    { x: 246, y: 551, n: 6, ivy: true },  { x: 304, y: 554, n: 5, ivy: false },
    { x: 356, y: 553, n: 6, ivy: true },  { x: 444, y: 559, n: 5, ivy: true },
    { x: 516, y: 559, n: 5, ivy: true },  { x: 604, y: 553, n: 6, ivy: true },
    { x: 656, y: 554, n: 5, ivy: false }, { x: 714, y: 551, n: 6, ivy: true },
    // West & east stone borders
    { x: 76,  y: 254, n: 6, ivy: true },  { x: 76,  y: 314, n: 5, ivy: false },
    { x: 76,  y: 392, n: 6, ivy: true },  { x: 884, y: 254, n: 6, ivy: true },
    { x: 884, y: 314, n: 5, ivy: false }, { x: 884, y: 392, n: 6, ivy: true },
    // Central Cohesion Garden outer stone wall seams
    { x: 336, y: 258, n: 6, ivy: true },  { x: 336, y: 382, n: 6, ivy: true },
    { x: 624, y: 258, n: 6, ivy: true },  { x: 624, y: 382, n: 6, ivy: true },
    { x: 374, y: 423, n: 5, ivy: false }, { x: 586, y: 423, n: 5, ivy: false },
  ];
  return anchors.map((a, ci) => {
    const blades = [];
    for (let i = 0; i < a.n; i++) {
      const spread = a.n > 1 ? (i / (a.n - 1) - 0.5) : 0;
      blades.push({
        ox: spread * (14 + rand() * 5) + (rand() - 0.5) * 3,
        oy: (rand() - 0.5) * 3.5,
        len: 8.5 + rand() * 8.5,
        lean: spread * 6.5 + (rand() - 0.5) * 3.5,
        width: 1.35 + rand() * 0.75,
        phase: ci * 0.67 + i * 0.92 + rand() * 1.4,
        freq: 1.65 + rand() * 1.1,
        amp: 2.2 + rand() * 2.4,
        hueIdx: Math.min(3, Math.floor(rand() * 4)),
        hasLeaf: a.ivy && i % 2 === 0,
        leafT: 0.48 + rand() * 0.34,
        leafSide: i % 4 === 0 ? 1 : -1,
      });
    }
    return { x: a.x, y: a.y, blades };
  });
}
const IVY_CLUSTERS = buildIvyClusters();

// Reusable tone buffer so volumetric beam color grading allocates zero heap objects per frame
const _beamTone = { r: 255, g: 224, b: 158, r2: 248, g2: 172, b2: 132, alpha: 0.1 };
function fillBeamTone(atmosphere, nf) {
  if (atmosphere === 'dusk') {
    _beamTone.r = 255; _beamTone.g = 210; _beamTone.b = 132;
    _beamTone.r2 = 248; _beamTone.g2 = 148; _beamTone.b2 = 128;
    _beamTone.alpha = 0.115;
  } else if (atmosphere === 'rain') {
    _beamTone.r = 176; _beamTone.g = 212; _beamTone.b = 248;
    _beamTone.r2 = 124; _beamTone.g2 = 166; _beamTone.b2 = 224;
    _beamTone.alpha = 0.068;
  } else if (atmosphere === 'night') {
    _beamTone.r = 186; _beamTone.g = 218; _beamTone.b = 255;
    _beamTone.r2 = 164; _beamTone.g2 = 156; _beamTone.b2 = 246;
    _beamTone.alpha = 0.095;
  } else if (nf < 0.28) {
    // Dawn -> Warm Day sunbeams
    const t = nf / 0.28;
    _beamTone.r = mix(255, 255, t); _beamTone.g = mix(206, 236, t); _beamTone.b = mix(146, 178, t);
    _beamTone.r2 = mix(255, 248, t); _beamTone.g2 = mix(168, 212, t); _beamTone.b2 = mix(132, 148, t);
    _beamTone.alpha = 0.102 + t * 0.008;
  } else if (nf < 0.64) {
    // Warm Day -> Golden Sunset shafts
    const t = (nf - 0.28) / 0.36;
    _beamTone.r = mix(255, 255, t); _beamTone.g = mix(236, 184, t); _beamTone.b = mix(178, 126, t);
    _beamTone.r2 = mix(248, 240, t); _beamTone.g2 = mix(212, 136, t); _beamTone.b2 = mix(148, 168, t);
    _beamTone.alpha = 0.11;
  } else {
    // Sunset -> Starlight Moonbeams
    const t = (nf - 0.64) / 0.36;
    _beamTone.r = mix(255, 186, t); _beamTone.g = mix(184, 218, t); _beamTone.b = mix(126, 255, t);
    _beamTone.r2 = mix(240, 164, t); _beamTone.g2 = mix(136, 156, t); _beamTone.b2 = mix(168, 246, t);
    _beamTone.alpha = 0.11 - t * 0.015;
  }
  return _beamTone;
}

// Pillar 1 helper: soft dark-violet/slate radial Contact-AO shadow grounded beneath characters & props
function drawContactAO(ctx, x, y, rx, ry, alpha = 0.44) {
  if (rx <= 0 || ry <= 0 || alpha <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
  g.addColorStop(0, `rgba(11,9,30,${clamp(alpha, 0, 0.85).toFixed(3)})`);
  g.addColorStop(0.54, `rgba(19,16,46,${clamp(alpha * 0.56, 0, 0.65).toFixed(3)})`);
  g.addColorStop(0.84, `rgba(26,22,58,${clamp(alpha * 0.17, 0, 0.35).toFixed(3)})`);
  g.addColorStop(1, 'rgba(26,22,58,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Pillar 4 helper: layered inverse-square additive optical bloom halo (invoke under 'lighter')
function drawBloomHalo(ctx, x, y, innerR, outerR, rgb, intensity = 0.5) {
  if (intensity <= 0.005 || outerR <= 0) return;
  const gOuter = ctx.createRadialGradient(x, y, 0, x, y, outerR);
  gOuter.addColorStop(0, `rgba(${rgb},${clamp(intensity * 0.48, 0, 0.68).toFixed(3)})`);
  gOuter.addColorStop(0.36, `rgba(${rgb},${clamp(intensity * 0.21, 0, 0.38).toFixed(3)})`);
  gOuter.addColorStop(0.72, `rgba(${rgb},${clamp(intensity * 0.06, 0, 0.16).toFixed(3)})`);
  gOuter.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gOuter;
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.fill();
  if (innerR > 0) {
    const gCore = ctx.createRadialGradient(x, y, 0, x, y, innerR);
    gCore.addColorStop(0, `rgba(255,248,224,${clamp(intensity * 0.56, 0, 0.72).toFixed(3)})`);
    gCore.addColorStop(0.5, `rgba(${rgb},${clamp(intensity * 0.30, 0, 0.46).toFixed(3)})`);
    gCore.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gCore;
    ctx.beginPath();
    ctx.arc(x, y, innerR, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Pre-allocated firefly & illuminated pollen bokeh pool (zero per-frame heap allocations)
function createFireflyPool() {
  const pool = new Array(FIREFLY_POOL_SIZE);
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < FIREFLY_POOL_SIZE; i++) {
    const isFirefly = i < 20;
    pool[i] = {
      x: 68 + rand() * (W - 136),
      y: 72 + rand() * (H - 144),
      vx: isFirefly ? (rand() - 0.5) * 14 : (rand() - 0.5) * 8 + 4,
      vy: isFirefly ? -3.5 - rand() * 6 : -5.5 - rand() * 7.5,
      r: isFirefly ? 1.8 + rand() * 1.4 : 1.3 + rand() * 1.2,
      bokehR: isFirefly ? 10 + rand() * 8 : 7.5 + rand() * 8.5,
      phase: rand() * Math.PI * 2,
      blinkFreq: isFirefly ? 1.8 + rand() * 2.1 : 0.9 + rand() * 1.1,
      driftPhase: rand() * Math.PI * 2,
      driftFreq: 0.7 + rand() * 0.95,
      swayX: isFirefly ? 11 + rand() * 12 : 6 + rand() * 7,
      swayY: isFirefly ? 6 + rand() * 7 : 3 + rand() * 4,
      baseAlpha: isFirefly ? 0.54 + rand() * 0.34 : 0.30 + rand() * 0.24,
      kind: isFirefly ? 0 : 1,
      warmth: i % 3,
    };
  }
  return pool;
}

// Pre-rendered optical bokeh sprites built once at Camp launch (zero per-frame canvas allocations)
function makeBokehSprite(size, innerHex, midRgba, rimRgba, outerRgba) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const sctx = c.getContext && c.getContext('2d');
  if (!sctx) return null;
  const half = size / 2;
  const g = sctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.28, midRgba);
  g.addColorStop(0.68, rimRgba);
  g.addColorStop(0.84, outerRgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = g;
  sctx.fillRect(0, 0, size, size);
  return c;
}

function createBokehSprites() {
  return {
    gold:  makeBokehSprite(48, 'rgba(255,250,220,.94)', 'rgba(255,209,102,.52)', 'rgba(255,196,74,.20)', 'rgba(255,222,134,.11)'),
    amber: makeBokehSprite(48, 'rgba(255,244,210,.72)', 'rgba(255,214,132,.34)', 'rgba(255,192,102,.15)', 'rgba(255,226,158,.12)'),
    cool:  makeBokehSprite(48, 'rgba(232,250,255,.78)', 'rgba(136,226,245,.36)', 'rgba(116,196,255,.16)', 'rgba(186,232,255,.11)'),
    core:  makeBokehSprite(24, 'rgba(255,254,240,1)',   'rgba(255,232,146,.78)', 'rgba(255,209,102,.22)', 'rgba(255,209,102,0)'),
  };
}

const ATMOSPHERES = [
  { id: 'auto',  label: 'Auto',            mood: '' },
  { id: 'dusk',  label: 'Golden Dusk',     mood: 'Golden dusk' },
  { id: 'rain',  label: 'Rainy Courtyard', mood: 'Rainy courtyard' },
  { id: 'night', label: 'Starlight Night', mood: 'Starlight night' },
];
const ATMO_ICON = id => {
  if (id === 'dusk') return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="3.4" fill="currentColor"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
  if (id === 'rain') return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.5 9.2h7.2a2.6 2.6 0 0 0 .3-5.2A3.7 3.7 0 0 0 4.9 3.6a2.8 2.8 0 0 0-.4 5.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.4 11.4l-1 2.4M8.5 11.4l-1 2.4M11.6 11.4l-1 2.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
  if (id === 'night') return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M11.8 10.6A4.9 4.9 0 0 1 6.4 2.4a5.2 5.2 0 1 0 7.2 7.2c-.6.5-1.2.8-1.8 1z" fill="currentColor"/><circle cx="12.2" cy="4.2" r="1" fill="currentColor"/></svg>';
  return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.6l1.5 4.4 4.4 1.5-4.4 1.5L8 13.4l-1.5-4.4-4.4-1.5 4.4-1.5z" fill="currentColor"/></svg>';
};

const GALLERY_SVG_ART = {
  'svg:folio': (lit, label) => `<svg viewBox="0 0 320 200" width="320" height="200" role="img" aria-label="${label}">
    <defs>
      <radialGradient id="tc-folio-bg" cx="50%" cy="38%" r="65%">
        <stop offset="0%" stop-color="${lit ? '#2d3b7c' : '#1b2242'}"/>
        <stop offset="100%" stop-color="#0b1029"/>
      </radialGradient>
      <linearGradient id="tc-folio-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff0b3"/>
        <stop offset="50%" stop-color="#ffd166"/>
        <stop offset="100%" stop-color="#b8862a"/>
      </linearGradient>
    </defs>
    <rect width="320" height="200" fill="url(#tc-folio-bg)"/>
    <path d="M74 176V84c0-46 38-68 86-68s86 22 86 68v92" fill="none" stroke="rgba(255,209,102,.32)" stroke-width="2.5"/>
    <path d="M90 176V88c0-36 30-54 70-54s70 18 70 54v88" fill="rgba(16,24,58,.58)" stroke="rgba(94,230,168,.38)" stroke-width="1.4"/>
    <circle cx="160" cy="70" r="32" fill="${lit ? 'rgba(94,230,168,.16)' : 'rgba(180,200,240,.08)'}"/>
    <path d="M62 152c26-10 64-10 98 4 34-14 72-14 98-4l-8-58c-24-8-58-8-90 5-32-13-66-13-90-5z" fill="#f3ebd6" stroke="url(#tc-folio-gold)" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M160 99v57" stroke="#b8862a" stroke-width="2"/>
    <path d="M84 109h54M86 121h50M88 133h44" stroke="#6f7a9e" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M180 109h52M180 121h46M180 133h50" stroke="#475480" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M84 121l24-3M180 109h32" stroke="#ff5d73" stroke-width="2.4" stroke-linecap="round" opacity=".78"/>
    <path d="M180 121h38" stroke="#188c5e" stroke-width="3" stroke-linecap="round"/>
    <path d="M214 134c14-26 32-48 54-60-12 24-22 44-42 64l-12 6z" fill="#5ee6a8" stroke="#0d1536" stroke-width="1.6"/>
    <path d="M214 134l48-56" stroke="#fff3c4" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="160" cy="162" r="9" fill="#ffd166" stroke="#0d1536" stroke-width="1.6"/>
    <path d="M156 170l-4 14 8-5 8 5-4-14" fill="#ff5d73"/>
    <circle cx="122" cy="56" r="2.2" fill="#ffd166"/><circle cx="204" cy="52" r="2.6" fill="#5ee6a8"/><circle cx="160" cy="40" r="3" fill="#fff0b3"/>
  </svg>`,
  'svg:constellation': (lit, label) => `<svg viewBox="0 0 320 200" width="320" height="200" role="img" aria-label="${label}">
    <defs>
      <radialGradient id="tc-const-bg" cx="50%" cy="42%" r="68%">
        <stop offset="0%" stop-color="${lit ? '#243578' : '#182042'}"/>
        <stop offset="100%" stop-color="#090e26"/>
      </radialGradient>
    </defs>
    <rect width="320" height="200" fill="url(#tc-const-bg)"/>
    <circle cx="160" cy="88" r="66" fill="none" stroke="rgba(255,209,102,.28)" stroke-width="1.4" stroke-dasharray="4 5"/>
    <circle cx="160" cy="88" r="46" fill="none" stroke="rgba(76,201,255,.32)" stroke-width="1.2"/>
    <path d="M98 96L122 60L160 36L198 60L222 96L194 128L160 138L126 128Z" fill="none" stroke="#ffd166" stroke-width="1.8" opacity=".82"/>
    <path d="M122 60L198 60M126 128L194 128M160 36L160 138" fill="none" stroke="rgba(255,240,180,.42)" stroke-width="1.1"/>
    <path d="M160 22l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fff4c2"/>
    <g fill="#ffd166">
      <circle cx="98" cy="96" r="4"/><circle cx="122" cy="60" r="4.2"/><circle cx="198" cy="60" r="4.2"/>
      <circle cx="222" cy="96" r="4"/><circle cx="194" cy="128" r="3.6"/><circle cx="126" cy="128" r="3.6"/>
      <circle cx="160" cy="138" r="3.8"/><circle cx="72" cy="54" r="2.2"/><circle cx="250" cy="52" r="2.4"/>
      <circle cx="64" cy="126" r="2"/><circle cx="256" cy="124" r="2.2"/><circle cx="160" cy="88" r="3.2" fill="#4cc9ff"/>
    </g>
    <path d="M0 176h58v-22l14-12 14 12v22h48v-28l26-22 26 22v28h48v-22l14-12 14 12v22h58v24H0z" fill="#11193d" stroke="rgba(255,209,102,.42)" stroke-width="1.4"/>
    <circle cx="160" cy="158" r="4.5" fill="#ffd166" opacity=".85"/>
  </svg>`,
};

const TREES = [
  { x: 102, y: 256, s: 1.0 }, { x: 96, y: 388, s: 0.9 }, { x: 862, y: 262, s: 1.05 },
  { x: 866, y: 392, s: 0.92 }, { x: 318, y: 112, s: 0.85 }, { x: 642, y: 112, s: 0.88 },
  { x: 322, y: 534, s: 0.9 }, { x: 644, y: 534, s: 0.85 },
];

const SCHOLAR_FACE = mood => {
  const eyes = mood === 'excited'
    ? `<path d="M16 24l2-3 2 3-3-2h4zM28 24l2-3 2 3-3-2h4z" fill="#ffd166" stroke="#141a45" stroke-width=".7"/>`
    : mood === 'proud'
      ? `<path d="M16.5 24q2.5-3 5 0M26.5 24q2.5-3 5 0" fill="none" stroke="#141a45" stroke-width="2" stroke-linecap="round"/>`
      : mood === 'oops'
        ? `<circle cx="19" cy="24" r="2.3" fill="#141a45"/><circle cx="29" cy="24" r="2.3" fill="#141a45"/><path d="M16 20l4 1.5M32 20l-4 1.5" stroke="#141a45" stroke-width="1.4" stroke-linecap="round"/>`
        : `<circle cx="19" cy="24" r="1.9" fill="#141a45"/><circle cx="29" cy="24" r="1.9" fill="#141a45"/>`;
  const mouth = mood === 'excited' || mood === 'proud'
    ? `<path d="M18 29q6 6.5 12 0z" fill="#ff5d73"/>`
    : mood === 'happy'
      ? `<path d="M19 29.5q5 4.5 10 0" fill="none" stroke="#141a45" stroke-width="2" stroke-linecap="round"/>`
      : mood === 'oops'
        ? `<circle cx="24" cy="31.5" r="2.4" fill="#141a45"/>`
        : mood === 'thinking'
          ? `<path d="M20 31h7" stroke="#141a45" stroke-width="2" stroke-linecap="round"/>`
          : `<path d="M20 30.5q4 2.2 8 0" fill="none" stroke="#141a45" stroke-width="1.8" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#243370"/><circle cx="24" cy="26" r="11.5" fill="#f6d5b4"/><path d="M10 17h28l-3-6H13z" fill="#141a45"/><rect x="31" y="16" width="3" height="9" rx="1" fill="#ffd166"/>${eyes}${mouth}</svg>`;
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
  { id: 'bridge', name: 'Bridge Forge', action: 'Linker Catch', x: 162, y: 162, r: 96 },
  { id: 'skylift', name: 'Citadel Sky Lift', action: 'Sky Ascent', x: 804, y: 164, r: 98 },
  { id: 'kettle', name: 'Base Kettle', action: 'Rest & Review', x: 156, y: 474, r: 94 },
  { id: 'scribe', name: 'Scribe’s Desk', action: 'Essay Surgery', x: 806, y: 476, r: 96 },
];

const GARDEN = { x: 360, y: 242, w: 240, h: 156, pad: 7 };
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

const PORTRAIT = id => `<img class="tc-face" src="art/npc-${id === 'beatrice' ? 'beatrice' : 'bram'}.jpg" alt="" width="56" height="56" decoding="async">`;

let active = null;

export function openTowerCamp(host) {
  if (active) return active;
  ensureCampBg();
  const esc = host.esc;
  const saved = (() => { try { return JSON.parse(host.load(SAVE_KEY)) || {}; } catch (_) { return {}; } })();
  const state = new CampState(saved);
  const allItems = host.items();
  const dueIds = host.due ? host.due() : [];
  const careerSummits = host.summits ? host.summits() : 0;
  if (careerSummits > 0) state.addAscent(MAX_ASCENT);

  const persist = (extra = {}) => {
    const out = state.exportTo(saved);
    for (const [k, v] of Object.entries(extra)) out[k] = (out[k] || 0) + v;
    Object.assign(saved, out);
    host.save(SAVE_KEY, JSON.stringify(out));
  };
  persist();

  const backTo = document.activeElement;
  const root = document.createElement('div');
  root.id = 'tower-camp';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Tower Camp');
  root.innerHTML = `
    <div class="tc-clouds" aria-hidden="true"><i class="tc-cl"></i><i class="tc-cr"></i></div>
    <canvas class="tc-world" aria-label="Tower Camp courtyard"></canvas>
    <div class="tc-hud">
      <button type="button" class="tc-icon" data-leave aria-label="Back to lobby"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <div class="tc-title"><b>Tower Camp</b><span>Base Courtyard · ${dueIds.length ? `${dueIds.length} due for review` : 'Band 6 → 9'}</span></div>
      <div class="tc-bars" aria-label="Camp status">
        <div class="tc-bar"><span>Stamina</span><i><b data-bar="stamina"></b></i><em data-val="stamina"></em></div>
        <div class="tc-bar"><span>Ascent</span><i><b data-bar="ascent"></b></i><em data-val="ascent"></em></div>
        <div class="tc-bar"><span>Sparks</span><strong data-val="sparks"></strong><span>Tea</span><strong data-val="leaves"></strong><span class="tc-star-ic" aria-label="Golden stars">★</span><strong data-val="stars"></strong></div>
        <button type="button" class="tc-bar is-quest" data-quests aria-label="Daily quests">Quests <strong data-val="quests">0/3</strong></button>
        <button type="button" class="tc-bar is-quest is-gallery" data-gallery aria-label="Citadel Gallery">Gallery <strong data-val="gallery">0/6</strong></button>
        <button type="button" class="tc-bar is-quest tc-obs-btn" data-observatory aria-label="3D Citadel Spire Observatory (O)">3D Spire</button>
        <button type="button" class="tc-bar is-quest tc-atmo" data-atmo aria-label="Switch courtyard atmosphere (V)"><span data-atmo-icon aria-hidden="true">${ATMO_ICON('auto')}</span><strong data-val="atmo">Auto</strong></button>
      </div>
      <button type="button" class="tc-run-btn" data-run>Tower Run 3D</button>
    </div>
    <div class="tc-toast" role="status" aria-live="polite" hidden></div>
    <div class="tc-mood" aria-live="polite"><span data-face>${SCHOLAR_FACE('neutral')}</span><small data-mood-text>Golden dusk</small></div>
    <button type="button" class="tc-radar" data-radar aria-label="Courtyard minimap showing landmarks and stars"><canvas width="112" height="112"></canvas></button>
    <div class="tc-dock">
      <div class="tc-seeds" role="group" aria-label="Cohesion seeds">
        ${SEEDS.map((s, i) => `<button type="button" data-seed="${i}" aria-pressed="${i === 0}"><kbd>${s.key}</kbd><i style="background:${s.bloom}"></i><span>${esc(s.name)}</span></button>`).join('')}
      </div>
      <div class="tc-actions">
        <button type="button" class="tc-act is-primary" data-do="primary" hidden></button>
        <button type="button" class="tc-act is-talk" data-do="talk" hidden></button>
      </div>
      <p class="tc-keys">Move: WASD / Arrows or tap courtyard · Garden: Space · Zone: E · Talk: T · Quests: Q · Gallery: G · Spire: O · Sky: V</p>
    </div>
    <div class="tc-modal-wrap" hidden></div>
  `;

  const $ = q => root.querySelector(q);
  const canvas = $('canvas.tc-world'), ctx = canvas.getContext('2d'), modalWrap = $('.tc-modal-wrap');
  const radarCanvas = $('[data-radar] canvas'), rctx = radarCanvas.getContext('2d');
  document.body.appendChild(root);
  document.body.classList.add('run-open');
  const app = document.getElementById('app-root');
  if (app) app.inert = true;

  if (!reduced()) setTimeout(() => root.querySelector('.tc-clouds')?.classList.add('is-open'), 40);
  else root.querySelector('.tc-clouds')?.remove();

  const player = { x: 480, y: 458, vx: 0, vy: 0, face: 1, step: 0, target: null, pending: null };
  const mentors = [
    { id: 'beatrice', x: 645, y: 215, homeX: 650, homeY: 215, t: 0 },
    { id: 'bram', x: 295, y: 315, homeX: 285, homeY: 325, t: 1.9 },
  ];
  const stars = Array.from({ length: 34 }, (_, i) => ({
    x: 24 + ((i * 197) % (W - 48)),
    y: 20 + ((i * 89) % (H - 40)),
    phase: i * 0.65,
    r: 1.5 + (i % 3) * 0.7,
  }));
  const sparks = [];
  const footDust = [];
  const tapRings = [];
  const floaters = [];
  let stepDustDist = 0;
  let atmosphere = ATMOSPHERES.some(a => a.id === saved.atmosphere) ? saved.atmosphere : 'auto';
  const rainDrops = Array.from({ length: MAX_RAIN_DROPS }, (_, i) => ({
    x: (i * 151) % (W + 160),
    y: (i * 89) % H,
    len: 16 + (i % 4) * 5,
    sp: 390 + (i % 5) * 46,
    a: 0.22 + (i % 4) * 0.08,
  }));
  const rainRipples = [];
  let rainRippleTimer = 0;
  const addRainRipple = (x = 96 + Math.random() * (W - 192), y = 100 + Math.random() * (H - 196)) => {
    if (rainRipples.length >= MAX_RAIN_RIPPLES) rainRipples.shift();
    const life = 0.72 + Math.random() * 0.45;
    rainRipples.push({ x, y, life, max: life, maxR: 12 + Math.random() * 14 });
  };
  if (atmosphere === 'rain') {
    for (let i = 0; i < 6; i++) addRainRipple();
  }
  const gallerySnapshot = () => state.exportTo(saved);
  let litGalleryIds = new Set(unlockedGallery(gallerySnapshot()).filter(f => f.unlocked).map(f => f.id));
  const targetNightFactor = () => {
    if (atmosphere === 'dusk') return 0.08;
    if (atmosphere === 'rain') return 0.72;
    if (atmosphere === 'night') return 1;
    return state.nightFactor;
  };
  const motes = Array.from({ length: 18 }, (_, i) => ({
    x: 84 + (i * 167) % (W - 168), y: 84 + (i * 91) % (H - 168),
    vy: -6 - (i % 4) * 2.5, phase: i * 1.15, r: 1.8 + (i % 3) * 0.9,
  }));
  const skyLanterns = Array.from({ length: 6 }, (_, i) => ({
    x: i < 3 ? 22 + i * 16 : W - 54 + (i - 3) * 16,
    y: (i * 117) % H, sp: 11 + (i % 3) * 4, phase: i * 1.4,
  }));
  const fireflyPool = createFireflyPool();
  const bokehSprites = createBokehSprites();
  const addSparks = (x, y, color, n = 14) => {
    const count = Math.min(n, 40);
    if (sparks.length + count > MAX_SPARKS) sparks.splice(0, sparks.length + count - MAX_SPARKS);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 28 + Math.random() * 68;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24, life: 0.75, max: 0.75, color });
    }
  };
  const addFootDust = (x, y, dx, dy) => {
    if (footDust.length > 36) footDust.splice(0, 2);
    const bx = x - dx * 6 + (Math.random() - 0.5) * 6;
    const by = y + 18 + (Math.random() - 0.5) * 3;
    footDust.push({
      x: bx, y: by,
      vx: -dx * (10 + Math.random() * 14) + (Math.random() - 0.5) * 14,
      vy: -dy * 6 - (8 + Math.random() * 12),
      r: 2.2 + Math.random() * 1.4,
      grow: 5.2,
      life: 0.44, max: 0.44,
      spark: false,
    });
    if (Math.random() < 0.72) {
      footDust.push({
        x: bx + (Math.random() - 0.5) * 5, y: by - 1,
        vx: -dx * (18 + Math.random() * 24) + (Math.random() - 0.5) * 20,
        vy: -(16 + Math.random() * 22),
        r: 1.4 + Math.random() * 0.9,
        grow: -0.6,
        life: 0.34, max: 0.34,
        spark: true,
      });
    }
  };
  const addTapRing = (x, y) => {
    if (tapRings.length > 8) tapRings.shift();
    tapRings.push({ x, y, life: 0.72, max: 0.72 });
  };
  const addFloater = (x, y, text, color = '#ffd166', delay = 0) => {
    if (floaters.length > 24) floaters.shift();
    floaters.push({
      x: clamp(x, 64, W - 64),
      y: clamp(y, 34, H - 28),
      text, color, delay,
      life: 1.55, max: 1.55,
      vy: -30,
    });
  };

  let toastTimer = 0;
  function toast(msg) {
    const box = $('.tc-toast');
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 3400);
  }

  let modalTick = null, modalKey = null, observatory = null, done = false, raf = 0, last = 0, time = 0, visualNight = targetNightFactor();
  let moodName = 'neutral', moodHold = 0;
  const held = new Set();
  const tone = (k, n) => host.tone && host.tone(k, n);
  function playBell() {
    if (!host.config || !host.config.sound || !host.audio) return;
    const ac = host.audio();
    if (!ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    [[293.7, 0.08], [587.3, 0.055], [880, 0.032], [1174.7, 0.018]].forEach(([f, v]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 0.998, now + 1.8);
      g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(v, now + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);
      o.connect(g); g.connect(ac.destination); o.start(now); o.stop(now + 1.9);
    });
  }
  function setMood(next, caption = '', hold = 2.6) {
    moodName = next;
    moodHold = hold;
    $('[data-face]').innerHTML = SCHOLAR_FACE(next);
    if (caption) $('[data-mood-text]').textContent = caption;
  }

  function setAtmosphere(mode, { silent = false } = {}) {
    let next = mode;
    if (next == null) {
      const idx = ATMOSPHERES.findIndex(a => a.id === atmosphere);
      next = ATMOSPHERES[(idx + 1) % ATMOSPHERES.length].id;
    }
    const def = ATMOSPHERES.find(a => a.id === next);
    if (!def) return atmosphere;
    atmosphere = def.id;
    saved.atmosphere = atmosphere;
    visualNight = targetNightFactor();
    if (atmosphere === 'rain') {
      rainRipples.length = 0;
      for (let i = 0; i < 6; i++) addRainRipple();
    } else {
      rainRipples.length = 0;
    }
    persist();
    updateHud();
    if (!done) drawWorld();
    if (!silent) {
      tone('tick');
      toast(`Atmosphere: ${def.label}`);
    }
    return atmosphere;
  }

  function updateHud() {
    $('[data-bar="stamina"]').style.width = `${state.stamina}%`;
    $('[data-val="stamina"]').textContent = `${state.stamina}%`;
    $('[data-bar="ascent"]').style.width = `${state.ascent}%`;
    $('[data-val="ascent"]').textContent = state.summited ? 'Citadel' : `${state.ascent}%`;
    $('[data-val="sparks"]').textContent = state.sparks;
    $('[data-val="leaves"]').textContent = state.leaves;
    $('[data-val="stars"]').textContent = `${state.starCount}/${CAMP_STARS.length}`;
    const qBtn = $('[data-quests]');
    if (qBtn) {
      $('[data-val="quests"]').textContent = `${state.questsDone}/${DAILY_QUESTS.length}`;
      qBtn.classList.toggle('is-done', state.daily.claimed);
    }
    const gFrames = unlockedGallery(gallerySnapshot());
    const gLit = gFrames.filter(f => f.unlocked);
    const gBtn = $('[data-gallery]');
    if (gBtn) {
      $('[data-val="gallery"]').textContent = `${gLit.length}/${gFrames.length}`;
      gBtn.classList.toggle('is-done', gLit.length === gFrames.length);
    }
    for (const f of gLit) {
      if (!litGalleryIds.has(f.id)) {
        litGalleryIds.add(f.id);
        addFloater(player.x, player.y - 54, `✦ Framed: ${f.title}`, '#ffd166', 0.34);
      }
    }
    const atmoDef = ATMOSPHERES.find(a => a.id === atmosphere) || ATMOSPHERES[0];
    const aBtn = $('[data-atmo]');
    root.dataset.atmo = atmoDef.id;
    if (aBtn) {
      aBtn.dataset.atmoMode = atmoDef.id;
      aBtn.setAttribute('aria-label', `Courtyard atmosphere: ${atmoDef.label}. Activate to cycle.`);
      $('[data-atmo-icon]').innerHTML = ATMO_ICON(atmoDef.id);
      $('[data-val="atmo"]').textContent = atmoDef.label;
      aBtn.classList.toggle('is-done', atmoDef.id !== 'auto');
    }
    if (moodHold <= 0) {
      const skyLabel = atmoDef.mood || (state.starCollector ? '★ Star Collector' : state.nightFactor >= 0.72 ? 'Citadel night' : state.nightFactor >= 0.35 ? 'Twilight glow' : 'Golden dusk');
      const baseMood = state.stamina < 20 ? 'oops' : state.canAscend ? 'proud' : 'neutral';
      if (baseMood !== moodName) { moodName = baseMood; $('[data-face]').innerHTML = SCHOLAR_FACE(baseMood); }
      $('[data-mood-text]').textContent = state.stamina < 20 ? 'Need tea!' : skyLabel;
    }
    root.querySelectorAll('[data-seed]').forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.selectedSeed)));
  }

  function nearby() {
    const nearZone = ZONES.find(z => dist(player.x, player.y, z.x, z.y) < z.r);
    const nearMentor = mentors.find(m => dist(player.x, player.y, m.x, m.y) < 88);
    let nearTile = tileAt(player.x, player.y);
    if (nearTile < 0) {
      let best = -1, bestD = 58;
      for (let i = 0; i < GRID_COLS * GRID_ROWS; i++) {
        const r = tileRect(i), d = dist(player.x, player.y, r.x + r.w / 2, r.y + r.h / 2);
        if (d < bestD) { bestD = d; best = i; }
      }
      nearTile = best;
    }
    return { nearZone, nearMentor, nearTile };
  }

  function updateActionButtons() {
    const { nearZone, nearMentor, nearTile } = nearby();
    const pri = $('[data-do="primary"]'), talk = $('[data-do="talk"]');
    if (nearZone) {
      const locked = nearZone.id === 'skylift' && !state.canAscend;
      pri.hidden = false;
      pri.textContent = locked ? `Sky Lift (${state.ascent}% ready)` : `${nearZone.action} (E)`;
      pri.dataset.kind = 'zone';
      pri.dataset.id = nearZone.id;
    } else if (nearTile >= 0) {
      const t = state.tiles[nearTile];
      pri.hidden = false;
      pri.textContent = t.stage === 'empty'
        ? `Plant ${SEEDS[state.selectedSeed].name} (Space)`
        : t.stage === 'ready' ? 'Harvest bloom (Space)' : 'Growing…';
      pri.dataset.kind = 'tile';
      pri.dataset.id = String(nearTile);
    } else {
      pri.hidden = true;
    }
    if (nearMentor) {
      talk.hidden = false;
      talk.textContent = `Talk to ${MENTORS[nearMentor.id].name} (T)`;
      talk.dataset.mentor = nearMentor.id;
    } else {
      talk.hidden = true;
    }
  }

  function openModal(html, { tick = null, onKey = null, className = '' } = {}) {
    held.clear();
    player.target = null;
    modalTick = tick;
    modalKey = onKey;
    const cls = className ? `tc-modal ${className}` : 'tc-modal';
    modalWrap.innerHTML = `<div class="${cls}" role="dialog" aria-modal="true"><button type="button" class="tc-close" data-close-modal aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>${html}</div>`;
    modalWrap.hidden = false;
    modalWrap.querySelector('[data-close-modal]').addEventListener('click', closeModal);
    const first = modalWrap.querySelector('[data-first]') || modalWrap.querySelector('[data-close-modal]');
    if (first) first.focus({ preventScroll: true });
    return modalWrap.firstElementChild;
  }

  function closeModal() {
    modalWrap.hidden = true;
    modalWrap.innerHTML = '';
    modalTick = null;
    modalKey = null;
    if (host.hush) host.hush();
    updateHud();
  }

  modalWrap.addEventListener('click', e => { if (e.target === modalWrap) closeModal(); });

  function noteQuest(kind) {
    const q = state.recordQuest(kind);
    if (q.completedAll) {
      playBell();
      setMood('proud', `★ Daily Seal (${q.streak}d)!`, 3.8);
      addFloater(player.x, player.y - 46, '★ Daily Seal! +3 Sparks', '#ffd166', 0.32);
      toast(`★ All 3 Daily Quests complete! +3 Sparks, +25% Ascent · Streak: ${q.streak}`);
    }
  }

  function openQuestBoard() {
    const box = openModal(`
      <h2>Daily Camp Quests</h2>
      <p class="tc-prompt">Complete all 3 tasks today for a <b>Golden Seal</b> (+3 Cohesion Sparks, +25% Citadel Ascent).${state.dailyStreak ? ` Current streak: <b>${state.dailyStreak} day${state.dailyStreak === 1 ? '' : 's'}</b>.` : ''}</p>
      <ul class="tc-qlist">${DAILY_QUESTS.map(q => {
        const cur = state.daily.progress[q.id] || 0, doneQ = cur >= q.goal;
        return `<li class="${doneQ ? 'is-done' : ''}"><span>${doneQ ? '✓' : '○'} ${esc(q.label)}</span><b>${cur}/${q.goal}</b></li>`;
      }).join('')}</ul>
      ${state.daily.claimed ? '<p class="tc-star-badge">★ Today’s Golden Seal claimed!</p>' : ''}
      <div class="tc-row"><button type="button" class="tc-go" data-first data-done>Back to courtyard</button></div>
    `);
    box.querySelector('[data-done]').addEventListener('click', closeModal);
  }

  function renderGalleryArt(frame) {
    const label = esc(frame.unlocked ? `${frame.title} — ${frame.band}` : `${frame.title} (locked)`);
    if (GALLERY_SVG_ART[frame.art]) return GALLERY_SVG_ART[frame.art](frame.unlocked, label);
    return `<img src="${esc(frame.art)}" alt="${label}" width="320" height="200" decoding="async">`;
  }

  function openGallery() {
    const frames = unlockedGallery(gallerySnapshot());
    const litCount = frames.filter(f => f.unlocked).length;
    const box = openModal(`
      <div class="tc-mhead"><h2>Citadel Gallery</h2><span class="tc-mstat">${litCount}/${frames.length} Illuminated</span></div>
      <p class="tc-prompt">Framed Band 6 → Band 9 milestones earned across Tower Camp. Unlock each painting to light its brass gallery lamp.</p>
      <div class="tc-gallery-grid" role="list">
        ${frames.map(f => `
          <figure class="tc-gframe ${f.unlocked ? 'is-lit' : 'is-locked'}" role="listitem" data-frame="${esc(f.id)}" style="--g-accent:${esc(f.accent)}">
            <div class="tc-glamp" aria-hidden="true"></div>
            <div class="tc-gart">
              ${renderGalleryArt(f)}
              ${f.unlocked ? '<span class="tc-gsheen" aria-hidden="true"></span>' : ''}
            </div>
            <figcaption class="tc-gplaque">
              <strong>${esc(f.title)}</strong>
              <span>${esc(f.band)} · ${f.unlocked ? '★ Framed' : 'Locked'}</span>
              <small>${esc(f.unlocked ? f.subtitle : `Goal: ${f.subtitle}`)}</small>
            </figcaption>
          </figure>
        `).join('')}
      </div>
      <div class="tc-row"><button type="button" class="tc-go" data-first data-done>Back to courtyard</button></div>
    `, { className: 'tc-gallery-wall' });
    box.querySelector('[data-done]').addEventListener('click', closeModal);
  }

  function openObservatory(initialTab = 'spire') {
    if (done || observatory) return observatory;
    held.clear();
    player.target = null;
    persist();
    tone('tick');
    observatory = openCitadelObservatory(host, {
      initialTab,
      onBack: next => {
        observatory = null;
        if (next === 'run') {
          close('run');
        } else if (!done) {
          updateHud();
        }
      },
    });
    return observatory;
  }

  // ---------- Garden (SPACE) ----------
  function doGarden(tileIndex = nearby().nearTile) {
    if (tileIndex < 0) { toast('Walk to the central Cohesion Garden to plant or harvest.'); return; }
    const res = state.interactTile(tileIndex);
    const r = tileRect(tileIndex), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (!res.ok) {
      if (res.reason === 'tired') toast('Low stamina — visit the Base Kettle (bottom-left) to brew tea.');
      else if (res.reason === 'growing') toast(`Still growing… ready in ${Math.ceil(res.left)}s.`);
      return;
    }
    if (res.action === 'plant') {
      tone('tick');
      setMood('thinking', 'Growing…', 1.6);
      addSparks(cx, cy, res.seed.color, 10);
      toast(`Planted ${res.seed.name}.`);
    } else {
      tone('correct', 1);
      setMood('happy', 'Golden bloom!', 2.4);
      addSparks(cx, cy, res.seed.bloom, 20);
      addFloater(cx, cy - 16, `+${res.sparks} Spark${res.sparks === 1 ? '' : 's'}`, '#ffd166');
      addFloater(cx, cy - 34, '+6% Ascent', '#5ee6a8', 0.16);
      toast(`Harvested ${res.seed.name}: +${res.sparks} sparks, +1 tea leaf, +6% ascent!`);
      noteQuest('harvest');
    }
    persist();
    updateHud();
  }

  // ---------- Zone 1: Bridge Forge (Linker Catch) ----------
  function openBridgeCatch() {
    if (!state.spendStamina(14)) { toast('Need 14% stamina for Bridge Forge. Rest at the Base Kettle first.'); return; }
    persist(); updateHud();
    const game = new BridgeCatchGame(allItems, { rounds: 5 });
    const box = openModal(`
      <div class="tc-mhead"><h2>Bridge Forge</h2><span class="tc-mstat" data-stat>Wave 1/5 · 0 pts</span></div>
      <p class="tc-prompt" data-prompt></p>
      <div class="tc-mcanvas-wrap"><canvas class="tc-mcanvas" width="540" height="260"></canvas></div>
      <div class="tc-lanes" role="group" aria-label="Cart lane">${[0, 1, 2].map(i => `<button type="button" data-lane="${i}"></button>`).join('')}</div>
      <p class="tc-fb" data-fb role="status">Steer with ← → or tap a lane to catch the linker stone that bridges the gap.</p>
    `);
    const mc = box.querySelector('canvas'), mctx = mc.getContext('2d');
    const promptEl = box.querySelector('[data-prompt]'), statEl = box.querySelector('[data-stat]'), fbEl = box.querySelector('[data-fb]');
    const laneBtns = [...box.querySelectorAll('[data-lane]')];
    let pauseTimer = 0, lastRes = null, finished = false, forgeTime = 0, catchFlash = 0, catchLane = 1, catchGolden = false;
    const forgeSparks = [];
    const forgeWaves = [];
    const forgeCallouts = [];
    const MAX_FORGE_SPARKS = 72;
    const MAX_FORGE_WAVES = 6;
    const MAX_FORGE_CALLOUTS = 8;

    function addForgeFx(x, y, ok, golden) {
      if (reduced()) return;
      if (ok) {
        if (forgeWaves.length >= MAX_FORGE_WAVES) forgeWaves.shift();
        forgeWaves.push({ x, y, r: 10, maxR: golden ? 124 : 70, life: golden ? 0.65 : 0.42, max: golden ? 0.65 : 0.42, color: golden ? '#ffd166' : '#5ee6a8', width: golden ? 4 : 2.5 });
        if (golden) {
          if (forgeWaves.length >= MAX_FORGE_WAVES) forgeWaves.shift();
          forgeWaves.push({ x, y, r: 4, maxR: 86, life: 0.5, max: 0.5, color: '#fff4c2', width: 2.5 });
        }
      }
      const n = ok ? (golden ? 30 : 18) : 14;
      if (forgeSparks.length + n > MAX_FORGE_SPARKS) forgeSparks.splice(0, forgeSparks.length + n - MAX_FORGE_SPARKS);
      const cols = ok
        ? (golden ? ['#ffd166', '#fff4c2', '#4cc9ff', '#ffdf80'] : ['#5ee6a8', '#ffd166', '#b9d6ff', '#d6dde8'])
        : ['#ff8596', '#9aa6c9', '#5a668d'];
      for (let i = 0; i < n; i++) {
        const a = ok ? (-Math.PI * 0.92 + Math.random() * Math.PI * 0.84) : (Math.random() * Math.PI * 2);
        const sp = (ok ? (golden ? 70 : 52) : 34) + Math.random() * (golden ? 140 : 92);
        const chip = i % 3 === 0;
        const life = 0.42 + Math.random() * (golden ? 0.42 : 0.28);
        forgeSparks.push({
          x: x + (Math.random() - 0.5) * 34,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - (ok ? 36 : 10),
          life,
          max: life,
          size: chip ? (2.6 + Math.random() * 2.4) : (2 + Math.random() * 2.2),
          chip,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 10,
          color: cols[i % cols.length],
        });
      }
    }

    function addForgeCallout(x, y, text, color, scale = 1) {
      if (forgeCallouts.length >= MAX_FORGE_CALLOUTS) forgeCallouts.shift();
      forgeCallouts.push({
        x: clamp(x, 86, mc.width - 86),
        y,
        text,
        color,
        scale,
        life: 1.05,
        max: 1.05,
      });
    }

    function syncWave() {
      const w = game.wave;
      if (!w) return finishBridge();
      const streakTxt = game.streak >= 2 ? ` · ${game.streak}× streak` : '';
      const goldTxt = w.golden ? ' · ★ BAND-9 RUNE' : '';
      statEl.textContent = `Wave ${w.round}/${w.total}${goldTxt} · ${game.score} pts${streakTxt}`;
      promptEl.innerHTML = esc(w.q.q).replace('________', '<span class="tc-gap">___</span>');
      laneBtns.forEach((b, i) => {
        b.textContent = w.stones[i].text;
        b.classList.toggle('is-active', game.lane === i);
      });
    }

    function finishBridge() {
      if (finished || !box.isConnected) return;
      finished = true;
      const gainAscent = 12 + (game.caught + game.goldenCaught) * 4;
      const gainSparks = (game.caught >= 3 ? 2 : 1) + game.goldenCaught;
      state.addAscent(gainAscent);
      state.sparks += gainSparks;
      addSparks(162, 162, game.goldenCaught ? '#ffd166' : '#4cc9ff', game.goldenCaught ? 26 : 20);
      addFloater(162, 134, `+${gainSparks} Spark${gainSparks === 1 ? '' : 's'}`, '#ffd166');
      addFloater(162, 114, `+${gainAscent}% Ascent`, '#4cc9ff', 0.18);
      noteQuest('zone');
      persist({ bridges: 1, bridgeStones: game.caught });
      tone('chapter');
      const extras = [
        game.bestStreak >= 2 ? `Best streak: <b>${game.bestStreak}×</b>` : '',
        game.goldenCaught > 0 ? `★ ${game.goldenCaught} Golden Band-9 Rune${game.goldenCaught === 1 ? '' : 's'} (+${game.goldenCaught} bonus spark)` : '',
      ].filter(Boolean).join(' · ');
      box.innerHTML = `<button type="button" class="tc-close" data-close-modal aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
        <h2>Bridge forged</h2>
        <p class="tc-prompt">Caught <b>${game.caught} of ${game.pool.length}</b> linker stones · ${game.score} points.${extras ? `<br>${extras}` : ''}</p>
        <p class="tc-reward">+${gainSparks} Cohesion Sparks · +${gainAscent}% Citadel Ascent</p>
        <div class="tc-row"><button type="button" class="tc-go" data-first data-done>Back to courtyard</button></div>`;
      box.querySelector('[data-close-modal]').addEventListener('click', closeModal);
      box.querySelector('[data-done]').addEventListener('click', closeModal);
    }

    function onResolve(res) {
      lastRes = res;
      pauseTimer = 1.25;
      catchLane = game.lane;
      catchGolden = !!(res.ok && res.golden);
      catchFlash = res.ok ? (res.golden ? 0.72 : 0.45) : 0.35;
      const lx = game.lane * 180 + 90;
      addForgeFx(lx, 206, res.ok, res.golden);
      if (res.ok) {
        tone('correct', res.golden ? Math.max(4, game.streak) : game.streak);
        if (res.golden) playBell();
        if (res.golden) {
          addForgeCallout(lx, 168, '★ BAND-9 RUNE · 2×!', '#ffd166', 1.12);
          if (game.streak >= 2) addForgeCallout(lx, 140, `${game.streak}× STREAK!`, '#5ee6a8', 1.05);
        } else if (game.streak >= 2) {
          addForgeCallout(lx, 162, `${game.streak}× STREAK!`, '#ffd166', 1.08);
          addForgeCallout(lx, 188, `+${res.points} pts`, '#5ee6a8', 0.92);
        } else {
          addForgeCallout(lx, 172, `+${res.points} pts`, '#5ee6a8', 0.96);
        }
        const streakNote = game.streak >= 2 ? ` · ${game.streak}× streak!` : '';
        fbEl.className = 'tc-fb is-good';
        fbEl.textContent = res.golden
          ? `★ Golden Band-9 Rune bridged “${res.right}”! (+${res.points} pts${streakNote})`
          : `Bridged with “${res.right}”! (+${res.points} pts${streakNote})`;
        statEl.textContent = `Wave ${game.wave.round}/${game.wave.total}${res.golden ? ' · ★ BAND-9 RUNE' : ''} · ${game.score} pts${game.streak >= 2 ? ` · ${game.streak}× streak` : ''}`;
        if (host.speak && host.label) host.speak(`${host.label(res.right)}.`);
      } else {
        tone('wrong', 0);
        addForgeCallout(lx, 174, 'Crumbled!', '#ff8596', 0.95);
        fbEl.className = 'tc-fb is-bad';
        fbEl.textContent = `Crumbled — caught “${res.chosen}”, wanted “${res.right}”.`;
        statEl.textContent = `Wave ${game.wave.round}/${game.wave.total}${res.golden ? ' · ★ BAND-9 RUNE' : ''} · ${game.score} pts`;
      }
      if (game.over) setTimeout(finishBridge, 1150);
    }

    laneBtns.forEach((b, i) => b.addEventListener('click', () => {
      if (pauseTimer > 0 || finished) return;
      game.setLane(i); tone('tick');
      laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === i));
    }));

    function drawBridge(dt) {
      if (finished) return;
      forgeTime += dt;
      if (catchFlash > 0) catchFlash = Math.max(0, catchFlash - dt);
      if (pauseTimer > 0) {
        pauseTimer -= dt;
        if (pauseTimer <= 0 && !game.over) {
          game.nextWave(); lastRes = null;
          fbEl.className = 'tc-fb';
          fbEl.textContent = game.wave && game.wave.golden
            ? '★ Golden Band-9 Rune Wave — worth 2× points! Catch the right linker!'
            : 'Steer to catch the matching linker stone.';
          syncWave();
        }
      } else {
        const res = game.step(dt);
        if (res) onResolve(res);
      }
      for (let i = forgeSparks.length - 1; i >= 0; i--) {
        const p = forgeSparks[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.rot += p.vrot * dt; p.life -= dt;
        if (p.life <= 0) forgeSparks.splice(i, 1);
      }
      for (let i = forgeWaves.length - 1; i >= 0; i--) {
        const wv = forgeWaves[i];
        wv.life -= dt;
        if (wv.life <= 0) forgeWaves.splice(i, 1);
      }
      for (let i = forgeCallouts.length - 1; i >= 0; i--) {
        const c = forgeCallouts[i];
        if (!reduced()) c.y -= 30 * dt;
        c.life -= dt;
        if (c.life <= 0) forgeCallouts.splice(i, 1);
      }

      mctx.clearRect(0, 0, mc.width, mc.height);
      const isGoldenWave = !!(game.wave && game.wave.golden);
      const grad = mctx.createLinearGradient(0, 0, 0, mc.height);
      grad.addColorStop(0, isGoldenWave ? '#231b3d' : '#141a45');
      grad.addColorStop(1, isGoldenWave ? '#3b2e5e' : '#24306b');
      mctx.fillStyle = grad; mctx.fillRect(0, 0, mc.width, mc.height);
      if (isGoldenWave) {
        const pulse = reduced() ? 0.14 : 0.1 + 0.06 * Math.sin(forgeTime * 4.5);
        const wg = mctx.createRadialGradient(mc.width / 2, mc.height * 0.45, 20, mc.width / 2, mc.height * 0.45, 280);
        wg.addColorStop(0, `rgba(255,209,102,${pulse.toFixed(3)})`);
        wg.addColorStop(1, 'rgba(255,209,102,0)');
        mctx.fillStyle = wg; mctx.fillRect(0, 0, mc.width, mc.height);
      }
      for (let i = 1; i < 3; i++) {
        mctx.strokeStyle = isGoldenWave ? 'rgba(255,209,102,.24)' : 'rgba(255,255,255,.16)';
        mctx.setLineDash([6, 6]);
        mctx.beginPath(); mctx.moveTo(i * 180, 0); mctx.lineTo(i * 180, mc.height); mctx.stroke();
      }
      mctx.setLineDash([]);
      if (isGoldenWave) {
        mctx.fillStyle = 'rgba(20,14,42,.82)';
        mctx.strokeStyle = 'rgba(255,209,102,.78)';
        mctx.lineWidth = 1.4;
        mctx.beginPath(); mctx.roundRect(mc.width / 2 - 122, 6, 244, 20, 10); mctx.fill(); mctx.stroke();
        mctx.fillStyle = '#ffd166';
        mctx.font = '800 10.5px -apple-system, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
        mctx.fillText('★ GOLDEN BAND-9 RUNE WAVE · 2× POINTS ★', mc.width / 2, 16);
      }
      if (game.wave) {
        const cy = 28 + game.wave.y * 166;
        for (const s of game.wave.stones) {
          const cx = s.lane * 180 + 90;
          if (s.golden && !lastRes) {
            const auraR = 84 + (reduced() ? 0 : Math.sin(forgeTime * 6 + s.lane) * 6);
            const ag = mctx.createRadialGradient(cx, cy, 12, cx, cy, auraR);
            ag.addColorStop(0, 'rgba(255,224,120,.46)');
            ag.addColorStop(0.6, 'rgba(255,190,64,.16)');
            ag.addColorStop(1, 'rgba(255,209,102,0)');
            mctx.fillStyle = ag;
            mctx.beginPath(); mctx.arc(cx, cy, auraR, 0, Math.PI * 2); mctx.fill();
          }
          if (lastRes) {
            mctx.fillStyle = s.right ? (s.golden ? '#ffd166' : '#5ee6a8') : s.lane === game.lane ? '#ff8596' : '#2a3775';
          } else if (s.golden) {
            const sg = mctx.createLinearGradient(cx - 78, cy - 22, cx + 78, cy + 22);
            sg.addColorStop(0, '#6a4b10'); sg.addColorStop(0.5, '#9d721c'); sg.addColorStop(1, '#5c3f0d');
            mctx.fillStyle = sg;
          } else {
            mctx.fillStyle = '#2a3775';
          }
          mctx.strokeStyle = s.golden ? '#fff0a8' : '#ffd166';
          mctx.lineWidth = s.golden ? 2.6 : 2;
          mctx.beginPath(); mctx.roundRect(cx - 78, cy - 22, 156, 44, 10); mctx.fill(); mctx.stroke();
          if (s.golden && !lastRes) {
            mctx.fillStyle = '#fff6cc';
            drawStarShape(mctx, cx - 64, cy, 5.2, 2.3, reduced() ? 0 : forgeTime * 2); mctx.fill();
            drawStarShape(mctx, cx + 64, cy, 5.2, 2.3, reduced() ? 0 : -forgeTime * 2); mctx.fill();
          }
          mctx.fillStyle = lastRes && (s.right || s.lane === game.lane) ? '#0b1230' : (s.golden ? '#fff9e6' : '#f6f3ea');
          mctx.font = '700 13px -apple-system, sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
          const label = s.text.length > 22 ? s.text.slice(0, 21) + '…' : s.text;
          mctx.fillText(label, cx, cy);
        }
      }
      const bx = game.lane * 180 + 90;
      const bounce = (!reduced() && catchFlash > 0 && catchLane === game.lane) ? Math.sin(catchFlash * 16) * 3 : 0;
      const by = 228 + bounce;
      if (catchFlash > 0 && catchLane === game.lane) {
        mctx.fillStyle = catchGolden
          ? `rgba(255,209,102,${(catchFlash * 0.6).toFixed(2)})`
          : `rgba(94,230,168,${(catchFlash * 0.45).toFixed(2)})`;
        mctx.beginPath(); mctx.arc(bx, by, 38, 0, Math.PI * 2); mctx.fill();
      }
      mctx.fillStyle = '#ffd166'; mctx.beginPath(); mctx.roundRect(bx - 34, by - 8, 68, 20, 8); mctx.fill();
      mctx.fillStyle = '#141a45'; mctx.beginPath(); mctx.arc(bx - 18, by + 13, 6, 0, Math.PI * 2); mctx.arc(bx + 18, by + 13, 6, 0, Math.PI * 2); mctx.fill();
      // Shockwave rings
      for (const wv of forgeWaves) {
        const p = 1 - clamp(wv.life / wv.max, 0, 1);
        const rad = wv.r + (wv.maxR - wv.r) * (1 - (1 - p) * (1 - p));
        mctx.save();
        mctx.globalAlpha = (1 - p) * 0.85;
        mctx.strokeStyle = wv.color;
        mctx.lineWidth = Math.max(1, wv.width * (1 - p * 0.6));
        mctx.beginPath(); mctx.arc(wv.x, wv.y, rad, 0, Math.PI * 2); mctx.stroke();
        mctx.restore();
      }
      // Stone-spark debris
      for (const p of forgeSparks) {
        mctx.save();
        mctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        mctx.fillStyle = p.color;
        if (p.chip) {
          mctx.translate(p.x, p.y);
          mctx.rotate(p.rot);
          mctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
        } else {
          mctx.beginPath(); mctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); mctx.fill();
        }
        mctx.restore();
      }
      // Floating 2x / 3x STREAK! & Band-9 callouts
      for (const c of forgeCallouts) {
        const p = 1 - clamp(c.life / c.max, 0, 1);
        const pop = (!reduced() && p < 0.16) ? 0.82 + (p / 0.16) * 0.24 : 1;
        const a = p > 0.62 ? clamp((1 - p) / 0.38, 0, 1) : 1;
        mctx.save();
        mctx.translate(c.x, c.y);
        mctx.scale(c.scale * pop, c.scale * pop);
        mctx.globalAlpha = a;
        mctx.font = '800 14px -apple-system, sans-serif';
        mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
        mctx.lineJoin = 'round';
        mctx.strokeStyle = 'rgba(10,15,44,.95)'; mctx.lineWidth = 4;
        mctx.strokeText(c.text, 0, 0);
        mctx.fillStyle = c.color;
        mctx.fillText(c.text, 0, 0);
        mctx.restore();
      }
    }

    syncWave();
    modalTick = drawBridge;
    modalKey = e => {
      if (pauseTimer > 0 || finished) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); game.steer(-1); tone('tick'); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); game.steer(1); tone('tick'); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
      else if (/^[1-3]$/.test(e.key)) { e.preventDefault(); game.setLane(Number(e.key) - 1); tone('tick'); laneBtns.forEach((x, k) => x.classList.toggle('is-active', k === game.lane)); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const res = game.resolve(game.lane); if (res) onResolve(res); }
    };
  }

  // ---------- Zone 2: Scribe's Desk (Deep Work Rhythm) ----------
  function openScribeDesk() {
    if (state.sparks < SCRIBE_SPARK_COST) { toast(`Need ${SCRIBE_SPARK_COST} Cohesion Sparks. Harvest the garden or play Bridge Forge.`); return; }
    if (!state.spendStamina(16)) { toast('Low stamina — rest at the Base Kettle first.'); return; }
    state.spendSparks(SCRIBE_SPARK_COST);
    persist(); updateHud();
    const game = new ScribeGame(allItems, { rounds: 4 });
    const box = openModal(`
      <div class="tc-mhead"><h2>Scribe’s Desk</h2><span class="tc-mstat" data-stat></span></div>
      <div data-scribe-toast role="status" aria-live="polite" hidden style="margin-top:10px;padding:8px 13px;border-radius:12px;border:1.5px solid #5ee6a8;background:linear-gradient(95deg,rgba(94,230,168,.18),rgba(255,209,102,.24),rgba(94,230,168,.18));color:#f4fff9;font-size:13.5px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px;box-shadow:0 0 18px -4px rgba(94,230,168,.45)"></div>
      <p class="tc-prompt" data-prompt></p>
      <div data-stage></div>
      <p class="tc-fb" data-fb role="status"></p>
    `);
    const statEl = box.querySelector('[data-stat]'), promptEl = box.querySelector('[data-prompt]'), stageEl = box.querySelector('[data-stage]'), fbEl = box.querySelector('[data-fb]'), scribeToast = box.querySelector('[data-scribe-toast]');

    function flashScribe(message, badge = '') {
      scribeToast.hidden = false;
      scribeToast.innerHTML = `<span>${esc(message)}</span>${badge ? `<strong style="color:#ffd166;white-space:nowrap">${esc(badge)}</strong>` : ''}`;
      if (!reduced() && scribeToast.animate) {
        scribeToast.animate([
          { transform: 'scale(.98)', filter: 'brightness(1.32)', boxShadow: '0 0 26px rgba(255,209,102,.65), inset 0 0 16px rgba(94,230,168,.38)' },
          { transform: 'scale(1.015)', filter: 'brightness(1.12)', boxShadow: '0 0 22px rgba(94,230,168,.55), inset 0 0 10px rgba(255,209,102,.25)' },
          { transform: 'scale(1)', filter: 'brightness(1)', boxShadow: '0 0 16px -4px rgba(94,230,168,.42)' },
        ], { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      }
    }

    function shimmerStage() {
      const target = stageEl.querySelector('.tc-anvil') || stageEl.querySelector('.tc-pbar');
      if (!target || reduced() || !target.animate) return;
      target.animate([
        { borderColor: '#ffd166', boxShadow: '0 0 22px rgba(255,209,102,.5), inset 0 0 14px rgba(94,230,168,.28)' },
        { borderColor: 'rgba(94,230,168,.65)', boxShadow: '0 0 14px rgba(94,230,168,.35)' },
        { borderColor: 'rgba(190,208,245,.24)', boxShadow: '0 0 0 rgba(94,230,168,0)' },
      ], { duration: 380, easing: 'ease-out' });
    }

    function renderScribe() {
      const t = game.task;
      if (!t || game.over) {
        const gainAscent = 16 + game.perfect * 4;
        state.addAscent(gainAscent);
        addSparks(806, 476, '#ffd166', 20);
        addFloater(806, 448, 'Draft Polished!', '#ffd166');
        addFloater(806, 428, `+${gainAscent}% Ascent`, '#5ee6a8', 0.18);
        noteQuest('zone');
        persist({ drafts: 1 });
        tone('chapter');
        const streakLine = game.bestStreak >= 2 ? ` · Best clean streak: <b>${game.bestStreak}×</b>` : '';
        box.innerHTML = `<button type="button" class="tc-close" data-close-modal aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
          <h2>Draft polished</h2>
          <p class="tc-prompt">Repaired ${game.pool.length} academic sentences (${game.perfect} flawless) · ${game.score} points${streakLine}.</p>
          <p class="tc-reward">+${gainAscent}% Citadel Ascent</p>
          <div class="tc-row"><button type="button" class="tc-go" data-first data-done>Back to courtyard</button></div>`;
        box.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        box.querySelector('[data-done]').addEventListener('click', closeModal);
        return;
      }
      statEl.textContent = `Draft ${t.round}/${t.total} · ${game.score} pts${game.streak >= 2 ? ` · ${game.streak}× streak` : ''}`;
      const sentenceHtml = esc(t.q.q).replace('________', '<span class="tc-gap">___</span>');
      if (t.step === 'diagnose') {
        promptEl.innerHTML = `<b>Step 1 — Spot the weak linker (Q / 1 / 2):</b> cross out the option that does <u>not</u> fit:<br>${sentenceHtml}`;
        stageEl.innerHTML = `<div class="tc-pair">${t.pair.map((o, i) => `<button type="button" class="tc-pick" data-pick="${i}"><kbd>${i + 1}</kbd><span>${esc(o.text)}</span></button>`).join('')}</div>`;
        stageEl.querySelectorAll('[data-pick]').forEach((b, i) => b.addEventListener('click', () => doDiagnose(i)));
      } else {
        const left = t.needStrokes - t.strokes;
        promptEl.innerHTML = `<b>Step 2 — Inscribe (R / tap):</b> write <b>${esc(t.q.o[0])}</b> cleanly (${left} stroke${left === 1 ? '' : 's'} left).`;
        const pct = Math.round((t.strokes / t.needStrokes) * 100);
        stageEl.innerHTML = `<div class="tc-anvil">
          <div class="tc-pbar"><i style="width:${pct}%"></i></div>
          <button type="button" class="tc-go" data-stroke>Inscribe “${esc(t.q.o[0])}” (${t.strokes}/${t.needStrokes})</button>
        </div>`;
        stageEl.querySelector('[data-stroke]').addEventListener('click', doStroke);
      }
    }

    function doDiagnose(idx) {
      const r = game.diagnose(idx);
      if (!r) return;
      if (r.ok) {
        tone('tick');
        fbEl.className = 'tc-fb is-good';
        fbEl.textContent = `Crossed out “${r.wrong}”! Now press R (or tap Inscribe) 3 times.`;
        flashScribe(`✓ Diagnosed! Crossed out “${r.wrong}”`, r.clean ? 'Clean cut' : 'Ready');
        renderScribe();
        shimmerStage();
      } else {
        tone('wrong', 0);
        scribeToast.hidden = true;
        fbEl.className = 'tc-fb is-bad';
        fbEl.textContent = r.message;
        statEl.textContent = `Draft ${game.task.round}/${game.task.total} · ${game.score} pts`;
      }
    }

    function doStroke() {
      const currentLinker = game.task ? game.task.q.o[0] : '';
      const r = game.inscribe();
      if (!r) return;
      tone('correct', r.done ? Math.max(2, r.streak) : r.strokes);
      if (r.done) {
        const streakTag = r.streak >= 2 ? `${r.streak}× Streak!` : r.clean ? 'Flawless!' : 'Polished';
        fbEl.className = 'tc-fb is-good';
        fbEl.textContent = `Inscribed “${r.q.o[0]}” (+${r.points} pts${r.streak >= 2 ? ` · ${r.streak}× streak!` : ''})!`;
        flashScribe(`★ Inscribed “${r.q.o[0]}” (+${r.points} pts)`, streakTag);
        if (host.speak && host.spoken) host.speak(host.spoken(r.q, true));
        if (!r.finished) game.nextTask();
      } else {
        flashScribe(`✦ Gold ink stroke ${r.strokes}/${r.need} — “${currentLinker}”`, 'Inscribing');
      }
      renderScribe();
      shimmerStage();
    }

    renderScribe();
    modalKey = e => {
      if (game.over || !game.task) return;
      if (game.task.step === 'diagnose') {
        if (e.key === '1' || e.key === 'q' || e.key === 'Q') { e.preventDefault(); doDiagnose(0); }
        else if (e.key === '2' || e.key === 'w' || e.key === 'W') { e.preventDefault(); doDiagnose(1); }
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'e' || e.key === 'E') {
        if (!e.repeat) { e.preventDefault(); doStroke(); }
      }
    };
  }

  // ---------- Zone 3: Base Kettle (Rest + Spoken Review) ----------
  function openKettle() {
    const res = state.rest();
    addSparks(156, 454, '#5ee6a8', 16);
    addFloater(156, 434, res.brewed ? 'Tea Brewed!' : '+35% Stamina', '#5ee6a8');
    if (res.brewed) addFloater(156, 414, '100% Stamina', '#ffd166', 0.18);
    persist(); updateHud();
    tone('correct', 1);
    const pool = playableContext(allItems);
    const q = (dueIds.length && pool.find(x => dueIds.includes(x.id))) || pool[Math.floor(Math.random() * pool.length)];
    const full = q.q.replace('________', q.o[0]);
    const box = openModal(`
      <h2>Base Kettle</h2>
      <p class="tc-prompt">${res.brewed ? 'Brewed golden garden tea — Stamina restored to 100%.' : 'A calm breather by the kettle (+35% stamina). Harvest garden blooms for tea leaves.'}</p>
      <div class="tc-kettle">
        <b>${esc(q.o[0])}</b>
        <p>${esc(full)}</p>
        <p style="color:var(--soft);font-size:14px;margin-top:6px">${esc(String(q.g || '').replace(/`([^`]+)`/g, '“$1”'))}</p>
      </div>
      <div class="tc-row">
        <button type="button" class="tc-alt" data-hear>Listen</button>
        <button type="button" class="tc-go" data-first data-done>Back to courtyard</button>
      </div>
    `);
    box.querySelector('[data-hear]').addEventListener('click', () => host.speak && host.speak(host.spoken ? host.spoken(q, true) : full, true));
    box.querySelector('[data-done]').addEventListener('click', closeModal);
  }

  // ---------- Zone 4: Band 9 Citadel Sky Ascent Finale ----------
  function openSkyAscent() {
    if (!state.canAscend) {
      toast(`Sky Lift needs 100% Ascent (now ${state.ascent}%). Tend the garden, forge bridges, polish drafts, or chat with mentors!`);
      return;
    }
    const flight = new SkyAscent();
    const box = openModal(`
      <div class="tc-mhead"><h2>Band 9 Sky Ascent</h2><span class="tc-mstat" data-stat>0% to Citadel</span></div>
      <p class="tc-prompt">Tap or press <b>Space</b> to ride the golden thermals up to the Band 9.0 Citadel Terrace!</p>
      <div class="tc-mcanvas-wrap"><canvas class="tc-mcanvas" width="540" height="260"></canvas></div>
      <div class="tc-row"><button type="button" class="tc-go" data-flap data-first>Lift balloon (Space)</button></div>
    `);
    const fc = box.querySelector('canvas'), fctx = fc.getContext('2d'), statEl = box.querySelector('[data-stat]'), flapBtn = box.querySelector('[data-flap]');
    let ended = false, celebrating = false, summitCredited = false, celebrateT = 0, celebrateElapsed = 0, fwCooldown = 0, trailEmit = 0, lastRings = 0, balloonX = 120;
    const windLines = Array.from({ length: 16 }, (_, i) => ({
      side: i < 8 ? 0 : 1,
      x: i < 8 ? 8 + (i % 4) * 9 : fc.width - 36 + (i % 4) * 9,
      y: (i * 37) % fc.height,
      len: 20 + (i % 4) * 11,
      speed: 155 + (i % 5) * 34,
      alpha: 0.16 + (i % 3) * 0.08,
      warm: i % 3 === 0,
    }));
    const trail = [];
    const fireworks = [];
    const fwRings = [];
    const MAX_TRAIL = 48;
    const MAX_FIREWORKS = 96;
    const MAX_FW_RINGS = 8;

    function creditSummit() {
      if (summitCredited) return;
      summitCredited = true;
      state.completeAscent();
      addSparks(804, 164, '#ffd166', 32);
      addSparks(804, 146, '#fff4c2', 18);
      addFloater(804, 132, 'Band 9 Citadel!', '#ffd166');
      addFloater(804, 112, '+3 Sparks', '#4cc9ff', 0.2);
      persist();
      tone('victory');
      playBell();
      setMood('proud', 'Band 9 Citadel!', 4);
    }

    function addTrail(x, y, n = 1, burst = false) {
      if (reduced()) return;
      if (trail.length + n > MAX_TRAIL) trail.splice(0, trail.length + n - MAX_TRAIL);
      const cols = burst ? ['#fff4c2', '#ffd166', '#5ee6a8', '#4cc9ff'] : ['#ffd166', '#ffdf8c', '#ff9f43', '#fff4c2'];
      for (let i = 0; i < n; i++) {
        const life = (burst ? 0.52 : 0.42) + Math.random() * 0.24;
        trail.push({
          x: x - 6 + (Math.random() - 0.5) * (burst ? 12 : 6),
          y: y + (Math.random() - 0.5) * (burst ? 12 : 8),
          vx: -(burst ? 65 : 46) - Math.random() * (burst ? 70 : 42),
          vy: (Math.random() - 0.5) * (burst ? 64 : 26) + (burst ? 12 : 8),
          r: (burst ? 3.2 : 2.3) + Math.random() * 1.9,
          life,
          max: life,
          color: cols[i % cols.length],
        });
      }
    }

    function spawnFirework(x, y) {
      if (fwRings.length >= MAX_FW_RINGS) fwRings.shift();
      fwRings.push({ x, y, r: 6, maxR: 54 + Math.random() * 24, life: 0.62, max: 0.62, color: '#ffd166' });
      const n = reduced() ? 10 : 22;
      if (fireworks.length + n > MAX_FIREWORKS) fireworks.splice(0, fireworks.length + n - MAX_FIREWORKS);
      const cols = ['#ffd166', '#fff4c2', '#ffdf78', '#4cc9ff', '#5ee6a8'];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const sp = 38 + Math.random() * 88;
        const life = 0.65 + Math.random() * 0.45;
        fireworks.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 18,
          r: 2 + Math.random() * 2.2,
          life,
          max: life,
          color: cols[i % cols.length],
        });
      }
    }

    const lift = () => {
      if (ended) return;
      if (celebrating) {
        if (celebrateElapsed > 0.35) showCitadelReunion();
        return;
      }
      flight.lift();
      tone('tick');
      addTrail(balloonX, flight.y * fc.height + 10, 6, true);
    };
    flapBtn.addEventListener('click', lift);
    fc.addEventListener('pointerdown', lift);

    function showCitadelReunion() {
      if (ended || !box.isConnected) return;
      ended = true;
      creditSummit();
      const starBadge = state.starCollector
        ? '<p class="tc-star-badge">★ Gold Star Collector — All 12 courtyard stars found!</p>'
        : `<p style="color:var(--soft);font-size:14px;margin:8px 0 0">Courtyard stars found: ★ ${state.starCount}/${CAMP_STARS.length} (collect all 12 for the Gold Star Collector badge)</p>`;
      box.innerHTML = `<button type="button" class="tc-close" data-close-modal aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
        <figure class="tc-reunion-art"><img src="art/reunion-citadel.jpg" alt="Hot-air balloon arriving at the Band 9 Citadel terrace" width="800" height="450" decoding="async"></figure>
        <h2>Welcome to the Band 9 Citadel!</h2>
        ${starBadge}
        <p class="tc-star-badge">✦ Your Band 9 Citadel Reunion painting is now framed in the Citadel Gallery!</p>
        <div class="tc-cast">${PORTRAIT('beatrice')}${PORTRAIT('bram')}</div>
        <p class="tc-prompt"><b>Beatrice:</b> “Not a single comma splice between Base Camp and the clouds. Truly Band 9 composure.”</p>
        <p class="tc-prompt"><b>Bram:</b> “GRAND ARRIVAL!! ${flight.ringsCaught} golden thermals caught! You’ve unlocked +3 Cohesion Sparks and LIFETIME VIP STAIR ACCESS!!”</p>
        <div class="tc-row">
          <button type="button" class="tc-go" data-first data-run-now>Play Tower Run 3D</button>
          <button type="button" class="tc-alt" data-open-gallery>Open Gallery</button>
          <button type="button" class="tc-alt" data-done>Stay in Camp</button>
        </div>`;
      box.querySelector('[data-close-modal]').addEventListener('click', closeModal);
      box.querySelector('[data-done]').addEventListener('click', closeModal);
      box.querySelector('[data-open-gallery]').addEventListener('click', () => { closeModal(); openGallery(); });
      box.querySelector('[data-run-now]').addEventListener('click', () => { closeModal(); close('run'); });
    }

    modalTick = dt => {
      if (ended) return;
      if (!celebrating) {
        const reached = flight.step(dt);
        if (flight.ringsCaught > lastRings) {
          lastRings = flight.ringsCaught;
          tone('correct', flight.ringsCaught);
          addTrail(balloonX + 4, flight.y * fc.height, 12, true);
        }
        trailEmit += dt;
        if (trailEmit >= 0.045) {
          trailEmit = 0;
          addTrail(balloonX - 6, flight.y * fc.height + 6, 2, false);
        }
        statEl.textContent = `${Math.round(flight.progress)}% to Citadel · ${flight.ringsCaught} thermals`;
        if (reached) {
          celebrating = true;
          celebrateT = reduced() ? 0.65 : 1.75;
          celebrateElapsed = 0;
          fwCooldown = 0.34;
          creditSummit();
          statEl.textContent = `★ Citadel Reached! · ${flight.ringsCaught} thermals`;
          flapBtn.textContent = 'Enter Citadel Terrace (Space)';
          spawnFirework(446, 56);
          spawnFirework(506, 72);
        }
      } else {
        celebrateT -= dt;
        celebrateElapsed += dt;
        fwCooldown -= dt;
        if (!reduced()) {
          balloonX = Math.min(392, balloonX + 160 * dt);
          flight.y += (0.36 - flight.y) * Math.min(1, dt * 3);
        }
        trailEmit += dt;
        if (trailEmit >= 0.05) {
          trailEmit = 0;
          addTrail(balloonX - 6, flight.y * fc.height + 6, 2, false);
        }
        if (fwCooldown <= 0 && celebrateT > 0.25) {
          fwCooldown = 0.34;
          spawnFirework(340 + Math.random() * 168, 34 + Math.random() * 76);
        }
        if (celebrateT <= 0) { showCitadelReunion(); return; }
      }

      // Update upward shaft wind speed-lines, balloon trail & Citadel fireworks
      const liftBoost = 1 + Math.max(0, -flight.vy) * 0.9;
      if (!reduced()) {
        for (const wl of windLines) {
          wl.y -= wl.speed * liftBoost * dt;
          if (wl.y + wl.len < 0) wl.y = fc.height + 10 + Math.random() * 24;
        }
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        const p = trail[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) trail.splice(i, 1);
      }
      for (let i = fireworks.length - 1; i >= 0; i--) {
        const f = fireworks[i];
        f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= Math.max(0, 1 - 1.4 * dt); f.vy += 86 * dt; f.life -= dt;
        if (f.life <= 0) fireworks.splice(i, 1);
      }
      for (let i = fwRings.length - 1; i >= 0; i--) {
        fwRings[i].life -= dt;
        if (fwRings[i].life <= 0) fwRings.splice(i, 1);
      }

      const grad = fctx.createLinearGradient(0, 0, 0, fc.height);
      grad.addColorStop(0, '#0a0f2c'); grad.addColorStop(0.65, '#1e2c64'); grad.addColorStop(1, '#584c82');
      fctx.fillStyle = grad; fctx.fillRect(0, 0, fc.width, fc.height);
      fctx.fillStyle = 'rgba(255,244,210,.78)';
      for (let i = 0; i < 20; i++) fctx.fillRect(((i * 97 - flight.progress * 2) % fc.width + fc.width) % fc.width, 14 + (i * 29) % 130, 2, 2);

      // Stone shaft side-wall shading + upward wind speed-lines
      const lw = fctx.createLinearGradient(0, 0, 48, 0);
      lw.addColorStop(0, 'rgba(8,12,34,.68)'); lw.addColorStop(1, 'rgba(8,12,34,0)');
      fctx.fillStyle = lw; fctx.fillRect(0, 0, 48, fc.height);
      const rw = fctx.createLinearGradient(fc.width, 0, fc.width - 48, 0);
      rw.addColorStop(0, 'rgba(8,12,34,.68)'); rw.addColorStop(1, 'rgba(8,12,34,0)');
      fctx.fillStyle = rw; fctx.fillRect(fc.width - 48, 0, 48, fc.height);
      fctx.save();
      fctx.lineCap = 'round';
      for (const wl of windLines) {
        const lg = fctx.createLinearGradient(wl.x, wl.y, wl.x, wl.y + wl.len);
        const rgb = wl.warm ? '255,224,148' : '180,225,255';
        lg.addColorStop(0, `rgba(${rgb},${(wl.alpha * 1.45).toFixed(3)})`);
        lg.addColorStop(1, `rgba(${rgb},0)`);
        fctx.strokeStyle = lg;
        fctx.lineWidth = wl.warm ? 2 : 1.5;
        fctx.beginPath(); fctx.moveTo(wl.x, wl.y); fctx.lineTo(wl.x, wl.y + wl.len); fctx.stroke();
      }
      fctx.restore();

      // Cloud floor
      fctx.fillStyle = 'rgba(210,224,255,.28)';
      fctx.fillRect(0, fc.height - 24, fc.width, 24);
      // Citadel silhouette ahead
      const cx = 480 + (100 - flight.progress) * 3.6;
      if (cx < fc.width + 60) {
        if (celebrating || flight.progress >= 80) {
          const cg = fctx.createRadialGradient(cx, 58, 6, cx, 58, celebrating ? 98 : 60);
          cg.addColorStop(0, celebrating ? 'rgba(255,224,132,.55)' : 'rgba(255,209,102,.28)');
          cg.addColorStop(1, 'rgba(255,209,102,0)');
          fctx.fillStyle = cg; fctx.beginPath(); fctx.arc(cx, 58, celebrating ? 98 : 60, 0, Math.PI * 2); fctx.fill();
        }
        fctx.fillStyle = '#263472'; fctx.fillRect(cx - 26, 78, 52, 160);
        fctx.fillStyle = '#ffd166'; fctx.beginPath(); fctx.moveTo(cx - 32, 78); fctx.lineTo(cx, 38); fctx.lineTo(cx + 32, 78); fctx.closePath(); fctx.fill();
      }
      // Thermal rings
      for (const r of flight.rings) {
        const rx = 120 + (r.at - flight.progress) * 5.2, ry = r.y * fc.height;
        if (rx < -20 || rx > fc.width + 20) continue;
        fctx.strokeStyle = r.taken ? 'rgba(94,230,168,.45)' : '#ffd166'; fctx.lineWidth = 4;
        fctx.beginPath(); fctx.ellipse(rx, ry, 10, 26, 0, 0, Math.PI * 2); fctx.stroke();
      }
      // Glowing balloon trail particles
      const by = flight.y * fc.height;
      const bg = fctx.createRadialGradient(balloonX - 10, by + 4, 2, balloonX - 10, by + 4, 28);
      bg.addColorStop(0, 'rgba(255,209,102,.38)'); bg.addColorStop(1, 'rgba(255,209,102,0)');
      fctx.fillStyle = bg; fctx.beginPath(); fctx.arc(balloonX - 10, by + 4, 28, 0, Math.PI * 2); fctx.fill();
      for (const p of trail) {
        const a = clamp(p.life / p.max, 0, 1);
        fctx.save();
        fctx.globalAlpha = a * 0.88;
        fctx.fillStyle = p.color;
        fctx.beginPath(); fctx.arc(p.x, p.y, Math.max(0.8, p.r * a), 0, Math.PI * 2); fctx.fill();
        fctx.restore();
      }
      // Scholar hot-air balloon
      fctx.fillStyle = '#ffd166'; fctx.beginPath(); fctx.arc(balloonX, by - 10, 16, 0, Math.PI * 2); fctx.fill();
      fctx.fillStyle = '#ff5d73'; fctx.fillRect(balloonX - 6, by - 25, 12, 30);
      fctx.strokeStyle = '#dbe6ff'; fctx.lineWidth = 1.5;
      fctx.beginPath(); fctx.moveTo(balloonX - 6, by + 5); fctx.lineTo(balloonX - 5, by + 15); fctx.moveTo(balloonX + 6, by + 5); fctx.lineTo(balloonX + 5, by + 15); fctx.stroke();
      fctx.fillStyle = '#8d5b32'; fctx.fillRect(balloonX - 8, by + 15, 16, 10);

      // Celebratory golden Citadel fireworks bursts & shimmer rings
      for (const r of fwRings) {
        const p = 1 - clamp(r.life / r.max, 0, 1);
        fctx.save();
        fctx.globalAlpha = (1 - p) * 0.72;
        fctx.strokeStyle = r.color;
        fctx.lineWidth = Math.max(1, 2.8 * (1 - p * 0.6));
        fctx.beginPath(); fctx.arc(r.x, r.y, r.r + (r.maxR - r.r) * (1 - (1 - p) * (1 - p)), 0, Math.PI * 2); fctx.stroke();
        fctx.restore();
      }
      for (const f of fireworks) {
        const a = clamp(f.life / f.max, 0, 1);
        fctx.save();
        fctx.globalAlpha = a;
        fctx.fillStyle = f.color;
        fctx.beginPath(); fctx.arc(f.x, f.y, Math.max(0.8, f.r * (0.45 + a * 0.55)), 0, Math.PI * 2); fctx.fill();
        fctx.restore();
      }
      if (celebrating) {
        fctx.save();
        fctx.font = '800 15px -apple-system, sans-serif';
        fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
        fctx.strokeStyle = 'rgba(10,15,44,.94)'; fctx.lineWidth = 4;
        fctx.strokeText('★ BAND 9 CITADEL REACHED! ★', fc.width / 2, 26);
        fctx.fillStyle = '#ffd166';
        fctx.fillText('★ BAND 9 CITADEL REACHED! ★', fc.width / 2, 26);
        fctx.restore();
      }
    };
    modalKey = e => { if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'f' || e.key === 'F') && !e.repeat) { e.preventDefault(); lift(); } };
  }

  // ---------- Mentor Chat (T) ----------
  function openMentorChat(mentorId) {
    const chat = new MentorChat(mentorId, { items: allItems, due: dueIds });
    const m = chat.mentor;
    const box = openModal(`
      <div class="tc-nhead">${PORTRAIT(m.id)}<div><h2>${esc(m.name)}</h2><p>${esc(m.role)} · Live Cohesion Practice</p></div></div>
      <div class="tc-nlog" role="log" aria-live="polite"></div>
      <form class="tc-nform">
        <input id="tc-chat-input" type="text" autocomplete="off" placeholder="Write a sentence using “${esc(chat.linker)}”…" aria-label="Reply to ${esc(m.name)}">
        <button type="submit" class="tc-go">Send</button>
      </form>
      <div class="tc-row">
        <button type="button" class="tc-alt" data-hint>Show example</button>
        <button type="button" class="tc-alt" data-skip>Different linker</button>
      </div>
    `);
    const logEl = box.querySelector('.tc-nlog'), input = box.querySelector('#tc-chat-input');

    function renderLog() {
      logEl.innerHTML = chat.messages.map(msg => `<div class="tc-nmsg is-${msg.who}${msg.good ? ' is-good' : ''}"><p>${esc(msg.text)}</p></div>`).join('');
      logEl.scrollTop = logEl.scrollHeight;
      input.placeholder = `Write a sentence using “${chat.linker}”…`;
    }

    box.querySelector('.tc-nform').addEventListener('submit', async e => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      const res = await chat.send(val);
      if (res && res.rewarded) {
        state.sparks += 2;
        state.addAscent(18);
        const mp = mentors.find(x => x.id === m.id);
        if (mp) {
          addSparks(mp.x, mp.y - 12, '#ffd166', 18);
          addFloater(mp.x, mp.y - 40, '+2 Sparks', '#ffd166');
          addFloater(mp.x, mp.y - 58, '+18% Ascent', '#5ee6a8', 0.18);
        }
        noteQuest('chat');
        persist({ chats: 1 });
        tone('correct', 2);
        if (res.model && host.speak) host.speak(res.model);
      } else if (res) {
        tone('tick');
      }
      renderLog();
      input.focus({ preventScroll: true });
    });
    box.querySelector('[data-hint]').addEventListener('click', () => { chat.hint(); tone('tick'); renderLog(); input.focus({ preventScroll: true }); });
    box.querySelector('[data-skip]').addEventListener('click', () => { chat.nextChallenge(); tone('tick'); renderLog(); input.focus({ preventScroll: true }); });
    renderLog();
    setTimeout(() => input.focus({ preventScroll: true }), 40);
  }

  function enterZone(id) {
    if (id === 'bridge') openBridgeCatch();
    else if (id === 'scribe') openScribeDesk();
    else if (id === 'kettle') openKettle();
    else if (id === 'skylift') openSkyAscent();
  }

  // ---------- Courtyard renderer ----------
  function worldLayout() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    const hudRect = $('.tc-hud').getBoundingClientRect();
    const dockRect = $('.tc-dock').getBoundingClientRect();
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nf = visualNight; // 0 = golden twilight dusk, 1 = starry midnight Citadel
    const isDusk = atmosphere === 'dusk';
    const isRain = atmosphere === 'rain';
    const isNight = atmosphere === 'night';
    const outerBg = isDusk
      ? '#321f42'
      : isRain
        ? '#0d152e'
        : isNight
          ? '#070b1f'
          : (campBgReady ? lerpHex('#1d274a', '#0c122d', nf) : lerpHex('#2b244e', '#0c122d', nf));
    const innerBg = lerpHex('#382b5e', '#11183b', nf);
    const terraceOuter = lerpHex('#473b73', '#232f5e', nf);
    const terraceInner = lerpHex('#564982', '#2c3a6e', nf);
    const pathCol = lerpHex('#776399', '#3f4f8e', nf);

    ctx.fillStyle = outerBg; ctx.fillRect(0, 0, cw, ch);
    const motionOn = !reduced();
    const cloudT = motionOn ? time : 0;
    if (isNight) {
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 197 + 41) % 997) / 997 * cw;
        const sy = ((i * 313 + 73) % 991) / 991 * ch;
        const tw = motionOn ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.8 + i * 0.9)) : 0.7;
        ctx.globalAlpha = tw * 0.82;
        ctx.fillStyle = i % 3 === 0 ? '#ffd166' : '#fff6dc';
        ctx.beginPath(); ctx.arc(sx, sy, 1.2 + (i % 3) * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    const cloudRgb = isDusk
      ? '255,192,162'
      : isRain
        ? '138,166,214'
        : isNight
          ? '128,160,224'
          : `${mix(244, 152, nf)},${mix(204, 178, nf)},${mix(184, 230, nf)}`;
    // Soft high-altitude dusk cloud bands drifting across the outer sky void
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const span = cw + 420;
      const dir = i % 2 === 0 ? 1 : -1;
      const wx = (((i * 290 + cloudT * (6 + i * 2.1) * dir) % span) + span) % span - 210;
      const wy = ch * (0.12 + i * 0.25) + Math.sin(cloudT * 0.35 + i * 1.6) * 8;
      const wrx = Math.max(130, cw * 0.19), wry = 28 + (i % 2) * 10;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.scale(1, wry / wrx);
      const cg = ctx.createRadialGradient(0, 0, 8, 0, 0, wrx);
      cg.addColorStop(0, `rgba(${cloudRgb},0.095)`);
      cg.addColorStop(0.6, `rgba(${cloudRgb},0.04)`);
      cg.addColorStop(1, `rgba(${cloudRgb},0)`);
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(0, 0, wrx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.translate(ox, oy); ctx.scale(scale, scale);

    if (campBgReady) {
      // Hand-painted illustrated Citadel Base Courtyard with live dusk-to-midnight lighting
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.drawImage(campBgImg, 0, 0, W, H);
      // Dynamic chapter-tier atmospheric wash (evolves from Band 6 Foundation -> Band 9 Citadel)
      const chIdx = careerSummits > 0 || state.summited ? 4 : Math.min(4, Math.floor(state.ascent / 20));
      const aura = CHAPTER_AURAS[chIdx];
      ctx.fillStyle = aura.tint;
      ctx.fillRect(0, 0, W, H);
      if (nf < 0.45) {
        ctx.fillStyle = `rgba(255,194,112,${((1 - nf / 0.45) * 0.12).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (nf > 0.01) {
        ctx.fillStyle = `rgba(8,14,38,${(nf * 0.36).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (isDusk) {
        const dg = ctx.createLinearGradient(0, 0, 0, H);
        dg.addColorStop(0, 'rgba(244,114,152,.20)');
        dg.addColorStop(0.55, 'rgba(255,176,92,.18)');
        dg.addColorStop(1, 'rgba(255,209,102,.15)');
        ctx.fillStyle = dg;
        ctx.fillRect(0, 0, W, H);
        const sg = ctx.createRadialGradient(180, 90, 20, 180, 90, 420);
        sg.addColorStop(0, 'rgba(255,214,132,.22)');
        sg.addColorStop(1, 'rgba(255,168,96,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, W, H);
      } else if (isRain) {
        const rg = ctx.createLinearGradient(0, 0, 0, H);
        rg.addColorStop(0, 'rgba(18,30,68,.34)');
        rg.addColorStop(1, 'rgba(28,48,92,.24)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);
      } else if (isNight) {
        ctx.fillStyle = 'rgba(6,10,32,.26)';
        ctx.fillRect(0, 0, W, H);
      }
      // Expanding golden aurora pulse around Sky Lift at 75%+ Ascent
      const diorama = Math.max(state.ascent, careerSummits > 0 ? 100 : 0);
      if (diorama >= 75) {
        const p = (time * 0.45) % 1;
        ctx.strokeStyle = `rgba(255,209,102,${((1 - p) * 0.5).toFixed(2)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(804, 164, 34 + p * 74, 0, Math.PI * 2); ctx.stroke();
      }
      // Subtle twinkling night stars in the outer sky border
      for (const s of stars) {
        if (!isNight && s.x > 64 && s.x < W - 64 && s.y > 58 && s.y < H - 58) continue;
        if (isNight && s.x > 110 && s.x < W - 110 && s.y > 96 && s.y < H - 96) continue;
        const tw = motionOn ? Math.sin(time * (isNight ? 3.2 : 2.5) + s.phase) : 0.4;
        ctx.globalAlpha = clamp((isNight ? 0.52 : 0.28 + nf * 0.42) + 0.34 * tw, 0.15, 1);
        ctx.fillStyle = '#fff4d2'; ctx.beginPath(); ctx.arc(s.x, s.y, isNight ? s.r * 1.15 : s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Live pulsing amber torches, cyan rune forge & golden sky-lift radiance
      const glowAmt = (0.32 + nf * 0.68) * (isRain ? 1.38 : isNight ? 1.28 : 1);
      for (const br of PAINTED_TORCHES) {
        const rad = br.r + nf * 18 + (isRain ? 22 : isNight ? 16 : 0) + (motionOn ? Math.sin(time * 5.2 + br.x) * 3.5 : 0);
        const g = ctx.createRadialGradient(br.x, br.y, 4, br.x, br.y, rad);
        g.addColorStop(0, `rgba(${br.color},${clamp(0.42 * glowAmt, 0.12, 0.82).toFixed(2)})`);
        g.addColorStop(1, `rgba(${br.color},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(br.x, br.y, rad, 0, Math.PI * 2); ctx.fill();
      }
      if (isRain) {
        const kRad = 114 + (motionOn ? Math.sin(time * 4.2) * 5 : 0);
        const kg = ctx.createRadialGradient(156, 474, 8, 156, 474, kRad);
        kg.addColorStop(0, 'rgba(255,198,104,.50)');
        kg.addColorStop(0.55, 'rgba(255,154,72,.22)');
        kg.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(156, 474, kRad, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,209,102,.32)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, 18); ctx.stroke();
    } else {
      // Twilight-to-midnight sky with twinkling stars (procedural fallback while map decodes)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, innerBg);
      skyGrad.addColorStop(1, lerpHex('#66456c', '#182452', nf));
      ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, W, H);
      for (const s of stars) {
        ctx.globalAlpha = (0.28 + nf * 0.35) + 0.4 * Math.sin(time * 2.5 + s.phase);
        ctx.fillStyle = '#fff4d2'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = terraceOuter; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(52, 56, W - 104, H - 112, 68); ctx.fill(); ctx.stroke();
      ctx.fillStyle = terraceInner;
      ctx.beginPath(); ctx.roundRect(78, 82, W - 156, H - 164, 48); ctx.fill();
      ctx.strokeStyle = pathCol; ctx.lineWidth = 34; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(165, 165); ctx.lineTo(480, 325);
      ctx.moveTo(795, 165); ctx.lineTo(480, 325);
      ctx.moveTo(165, 485); ctx.lineTo(480, 325);
      ctx.moveTo(795, 485); ctx.lineTo(480, 325);
      ctx.stroke();
      for (const tr of TREES) {
        const sway = motionOn ? Math.sin(time * 1.8 + tr.x) * 1.3 : 0;
        ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(tr.s, tr.s);
        drawContactAO(ctx, 1, 16, 17, 6.8, 0.42);
        ctx.fillStyle = '#5c4230'; ctx.fillRect(-3, 6, 6, 10);
        ctx.fillStyle = lerpHex('#335c5c', '#1a3846', nf); ctx.strokeStyle = '#0d1430'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(sway, -22); ctx.lineTo(14, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      const glowAmt = (0.35 + nf * 0.65) * (isRain ? 1.35 : isNight ? 1.25 : 1);
      for (const br of BRAZIERS) {
        drawContactAO(ctx, br.x, br.y + 5, 16, 7.2, 0.46);
        const g = ctx.createRadialGradient(br.x, br.y - 6, 4, br.x, br.y - 6, 48 + nf * 26 + (isRain ? 18 : isNight ? 12 : 0));
        g.addColorStop(0, `rgba(255,209,102,${clamp(0.45 * glowAmt, 0.14, 0.82).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(br.x, br.y - 6, 48 + nf * 26 + (isRain ? 18 : isNight ? 12 : 0), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0e1534'; ctx.fillRect(br.x - 3, br.y - 10, 6, 14);
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(br.x, br.y - 13, 5.5 + (motionOn ? Math.sin(time * 7 + br.x) * 0.8 : 0), 0, Math.PI * 2); ctx.fill();
      }
      if (isDusk) {
        const dg = ctx.createLinearGradient(0, 0, 0, H);
        dg.addColorStop(0, 'rgba(244,114,152,.18)');
        dg.addColorStop(1, 'rgba(255,190,104,.16)');
        ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
      } else if (isRain) {
        ctx.fillStyle = 'rgba(18,32,72,.28)'; ctx.fillRect(0, 0, W, H);
        const kg = ctx.createRadialGradient(156, 474, 8, 156, 474, 110);
        kg.addColorStop(0, 'rgba(255,198,104,.48)'); kg.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(156, 474, 110, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Rainy Courtyard: translucent expanding puddle ripples across courtyard stone
    if (isRain) {
      ctx.save();
      const ripplesToDraw = motionOn
        ? rainRipples
        : [
          { x: 248, y: 278, life: 0.45, max: 1, maxR: 18 },
          { x: 424, y: 468, life: 0.55, max: 1, maxR: 16 },
          { x: 696, y: 312, life: 0.4, max: 1, maxR: 20 },
          { x: 548, y: 176, life: 0.5, max: 1, maxR: 17 },
          { x: 296, y: 506, life: 0.6, max: 1, maxR: 15 },
          { x: 742, y: 422, life: 0.48, max: 1, maxR: 18 },
        ];
      for (const rp of ripplesToDraw) {
        const p = 1 - clamp(rp.life / rp.max, 0, 1);
        const ease = 1 - (1 - p) * (1 - p);
        const rx = 3 + ease * rp.maxR;
        const ry = rx * 0.46;
        const a = (1 - p) * (motionOn ? 0.44 : 0.24);
        ctx.strokeStyle = `rgba(196,228,255,${a.toFixed(3)})`;
        ctx.lineWidth = 1.35 - p * 0.55;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        if (p > 0.22) {
          ctx.strokeStyle = `rgba(225,242,255,${(a * 0.48).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rx * 0.56, ry * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Drifting translucent high-altitude dusk cloud wisps gliding beyond the stone parapet edges
    ctx.save();
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
    for (const w of CLOUD_WISPS) {
      let cx = w.x, cy = w.y;
      if (w.edge === 'top' || w.edge === 'bottom') {
        const span = W + 340;
        cx = (((w.x + cloudT * w.vx + 170) % span) + span) % span - 170;
        cy = w.y + Math.sin(cloudT * 0.42 + w.phase) * 2.8;
      } else {
        const span = H - 100;
        cy = (((w.y - 50 + cloudT * w.vy) % span) + span) % span + 50;
        cx = w.x + Math.sin(cloudT * 0.48 + w.phase) * 5.5;
      }
      const a = w.alpha * (1 - nf * 0.18);
      for (const [oxW, oyW, sW] of [[0, 0, 1], [-w.rx * 0.46, 2.5, 0.68], [w.rx * 0.44, -2, 0.62]]) {
        const rx = w.rx * sW, ry = w.ry * sW;
        ctx.save();
        ctx.translate(cx + oxW, cy + oyW);
        ctx.scale(1, ry / rx);
        const wg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        wg.addColorStop(0, `rgba(${cloudRgb},${(a * sW).toFixed(3)})`);
        wg.addColorStop(0.58, `rgba(${cloudRgb},${(a * sW * 0.44).toFixed(3)})`);
        wg.addColorStop(1, `rgba(${cloudRgb},0)`);
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // Subtle warm torch-flicker stone reflections beneath the 4 courtyard garden braziers
    const gardenBraziers = campBgReady ? PAINTED_TORCHES.slice(0, 4) : BRAZIERS.slice(0, 4);
    ctx.save();
    for (let i = 0; i < gardenBraziers.length; i++) {
      const br = gardenBraziers[i];
      const flicker = motionOn
        ? Math.sin(time * 6.4 + i * 2.17) * 0.13 + Math.sin(time * 11.3 + i * 3.9) * 0.07
        : 0;
      const rx = (campBgReady ? 34 : 38) + nf * 10 + flicker * 14;
      const ry = rx * 0.54;
      const sx = br.x;
      const sy = br.y + (campBgReady ? 14 : 11);
      const baseA = (0.24 + nf * 0.22) * (isRain ? 1.32 : 1) * (1 + flicker);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0, `rgba(255,212,118,${clamp(baseA, 0.08, 0.55).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(255,158,68,${clamp(baseA * 0.52, 0.04, 0.3).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,232,168,${clamp(baseA * 0.42, 0.04, 0.24).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, rx * 0.46, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Pillar 2: Planar-style reflective courtyard wet-stone sheen & fountain/basin mirror bands
    {
      const rt = motionOn ? time : 0;
      const refStr = isRain ? 1.0 : isNight ? 0.66 : isDusk ? 0.58 : (0.48 + nf * 0.24);
      const skyTop = isDusk
        ? 'rgba(255,194,136,'
        : isRain
          ? 'rgba(136,192,248,'
          : isNight
            ? 'rgba(128,162,242,'
            : `rgba(${mix(252, 134, nf)},${mix(196, 168, nf)},${mix(154, 240, nf)},`;
      const skyBot = isDusk
        ? 'rgba(222,126,184,'
        : isRain
          ? 'rgba(72,126,196,'
          : isNight
            ? 'rgba(164,134,236,'
            : `rgba(${mix(178, 126, nf)},${mix(142, 138, nf)},${mix(226, 224, nf)},`;
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      for (const pool of PLANAR_SHEEN_POOLS) {
        const wStr = refStr * pool.weight;
        // Wet-stone physical darkening + specular mirror glaze
        ctx.save();
        ctx.translate(pool.x, pool.y);
        ctx.scale(1, pool.ry / pool.rx);
        const wetBase = ctx.createRadialGradient(0, 0, pool.rx * 0.1, 0, 0, pool.rx);
        wetBase.addColorStop(0, `rgba(10,16,38,${(0.18 * wStr).toFixed(3)})`);
        wetBase.addColorStop(0.66, `rgba(16,24,52,${(0.09 * wStr).toFixed(3)})`);
        wetBase.addColorStop(1, 'rgba(16,24,52,0)');
        ctx.fillStyle = wetBase;
        ctx.beginPath(); ctx.arc(0, 0, pool.rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Stained-glass sky tone planar reflection clipped softly inside the wet stone ellipse
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(pool.x, pool.y, pool.rx * 0.92, pool.ry * 0.9, 0, 0, Math.PI * 2);
        ctx.clip();
        const sg = ctx.createLinearGradient(pool.x, pool.y - pool.ry, pool.x, pool.y + pool.ry);
        sg.addColorStop(0, `${skyTop}${(0.15 * wStr).toFixed(3)})`);
        sg.addColorStop(0.48, `${skyBot}${(0.12 * wStr).toFixed(3)})`);
        sg.addColorStop(1, `${skyTop}${(0.06 * wStr).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.fillRect(pool.x - pool.rx, pool.y - pool.ry, pool.rx * 2, pool.ry * 2);

        // Sinusoidal horizontal planar reflection shimmer bands mirroring sky & warm torchlight
        const bandCount = pool.primary ? 8 : 5;
        ctx.lineCap = 'round';
        for (let i = 0; i < bandCount; i++) {
          const u = (i + 0.5) / bandCount;
          const by = pool.y + (u - 0.5) * pool.ry * 1.56;
          const chord = Math.sqrt(Math.max(0.04, 1 - Math.pow((u - 0.5) * 1.75, 2)));
          const drift = motionOn ? Math.sin(rt * (1.3 + (i % 3) * 0.45) + i * 1.7 + pool.x * 0.01) * 9 : 0;
          const halfW = pool.rx * chord * (0.46 + (i % 3) * 0.14);
          const warmBand = i % 2 === 0;
          const ba = (warmBand ? 0.16 : 0.13) * wStr * chord * (motionOn ? (0.76 + 0.24 * Math.sin(rt * 2.4 + i * 1.3)) : 0.85);
          ctx.strokeStyle = warmBand
            ? `rgba(255,220,148,${ba.toFixed(3)})`
            : `${skyTop}${(ba * 1.1).toFixed(3)})`;
          ctx.lineWidth = pool.primary ? (1.45 - Math.abs(u - 0.5) * 0.7) : 1.1;
          ctx.beginPath();
          ctx.moveTo(pool.x - halfW + drift, by);
          ctx.lineTo(pool.x + halfW + drift, by);
          ctx.stroke();
        }
        ctx.restore();

        // Delicate glazed wet-stone rim catchlight on primary courtyard foreground pool
        if (pool.primary) {
          ctx.strokeStyle = `rgba(202,226,255,${(0.11 * wStr).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.ellipse(pool.x, pool.y, pool.rx * 0.88, pool.ry * 0.86, 0, Math.PI * 0.08, Math.PI * 0.92);
          ctx.stroke();
        }
      }

      // Planar vertical torchlight reflection shimmer columns on damp courtyard stones
      ctx.lineCap = 'round';
      for (const tr of TORCH_REFLECTIONS) {
        const dir = tr.up ? -1 : 1;
        const flick = motionOn ? (0.82 + 0.18 * Math.sin(rt * 6.1 + tr.phase)) : 0.9;
        const colStr = refStr * tr.weight * flick;
        for (let s = 0; s < 5; s++) {
          const u = s / 4;
          const ry = tr.y + dir * (4 + u * tr.len);
          const wave = motionOn ? Math.sin(rt * 3.1 + tr.phase + s * 1.25) * (2.6 + u * 3.2) : 0;
          const rw = tr.w * (0.48 + u * 0.52);
          const ra = (1 - u * 0.76) * 0.22 * colStr;
          ctx.strokeStyle = `rgba(${tr.rgb},${clamp(ra, 0.02, 0.36).toFixed(3)})`;
          ctx.lineWidth = 2.1 - u * 0.85;
          ctx.beginPath();
          ctx.moveTo(tr.x - rw * 0.5 + wave, ry);
          ctx.lineTo(tr.x + rw * 0.5 + wave, ry);
          ctx.stroke();
        }
      }

      // Bridge Forge cooling water basins: crisp cyan-gold planar water shimmer
      if (campBgReady) {
        for (let ti = 0; ti < FORGE_TROUGHS.length; ti++) {
          const tf = FORGE_TROUGHS[ti];
          ctx.fillStyle = `rgba(88,214,255,${(0.14 + 0.1 * refStr).toFixed(3)})`;
          ctx.fillRect(tf.x - tf.w / 2, tf.y - tf.h / 2, tf.w, tf.h);
          for (let k = 0; k < 3; k++) {
            const u = (k + 0.5) / 3;
            const sy = tf.y - tf.h * 0.4 + u * tf.h * 0.8;
            const shift = motionOn ? Math.sin(rt * 2.8 + ti * 2 + k * 1.7) * 2.2 : 0;
            ctx.strokeStyle = `rgba(186,244,255,${(0.32 * refStr).toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(tf.x - tf.w * 0.36 + shift, sy);
            ctx.lineTo(tf.x + tf.w * 0.36 + shift, sy);
            ctx.stroke();
          }
        }
      }

      // Subtle wet-stone reflection of the Scholar's brass lantern on the damp foreground stones
      if (isRain || player.y > 410) {
        const prox = isRain ? 1 : clamp((player.y - 410) / 56, 0, 1);
        const rx = player.x + player.face * 12;
        const ry = player.y + 27;
        for (let s = 0; s < 3; s++) {
          const u = s / 2;
          const wave = motionOn ? Math.sin(rt * 4.2 + s * 1.8) * 2.4 : 0;
          const half = 7 + u * 5;
          ctx.strokeStyle = `rgba(255,214,122,${((0.20 - u * 0.06) * refStr * prox).toFixed(3)})`;
          ctx.lineWidth = 1.7 - u * 0.4;
          ctx.beginPath();
          ctx.moveTo(rx - half + wave, ry + s * 4.2);
          ctx.lineTo(rx + half + wave, ry + s * 4.2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Pillar 1: Grounded dark-violet/slate Contact-AO shadows beneath stone lanterns, planters & garden rim
    ctx.save();
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
    if (campBgReady) {
      for (const l of COURTYARD_LANTERNS) drawContactAO(ctx, l.x, l.aoY, l.aoRx, l.aoRy, 0.46);
      for (const pl of COURTYARD_PLANTERS) drawContactAO(ctx, pl.x, pl.y, pl.rx, pl.ry, pl.alpha);
    }
    // Central Cohesion Garden raised stone planter border Contact-AO grounding skirt
    {
      const gao = ctx.createLinearGradient(GARDEN.x, GARDEN.y + GARDEN.h + 8, GARDEN.x, GARDEN.y + GARDEN.h + 28);
      gao.addColorStop(0, 'rgba(11,9,30,.44)');
      gao.addColorStop(0.55, 'rgba(18,15,44,.18)');
      gao.addColorStop(1, 'rgba(24,20,56,0)');
      ctx.fillStyle = gao;
      ctx.beginPath();
      ctx.roundRect(GARDEN.x - 22, GARDEN.y + GARDEN.h + 8, GARDEN.w + 44, 20, 10);
      ctx.fill();
      const lAo = ctx.createLinearGradient(GARDEN.x - 32, GARDEN.y, GARDEN.x - 16, GARDEN.y);
      lAo.addColorStop(0, 'rgba(22,18,52,0)');
      lAo.addColorStop(1, 'rgba(11,9,30,.32)');
      ctx.fillStyle = lAo;
      ctx.fillRect(GARDEN.x - 32, GARDEN.y - 6, 16, GARDEN.h + 22);
      const rAo = ctx.createLinearGradient(GARDEN.x + GARDEN.w + 16, GARDEN.y, GARDEN.x + GARDEN.w + 32, GARDEN.y);
      rAo.addColorStop(0, 'rgba(11,9,30,.32)');
      rAo.addColorStop(1, 'rgba(22,18,52,0)');
      ctx.fillStyle = rAo;
      ctx.fillRect(GARDEN.x + GARDEN.w + 16, GARDEN.y - 6, 16, GARDEN.h + 22);
    }

    // Pillar 5 (Flora): Deterministic wind-swaying courtyard ivy & grass clusters along stone borders
    {
      const wt = motionOn ? time : 0;
      const pal = isDusk ? IVY_PALETTES.dusk : isRain ? IVY_PALETTES.rain : isNight ? IVY_PALETTES.night : (nf > 0.65 ? IVY_PALETTES.night : IVY_PALETTES.auto);
      const gust = motionOn ? (Math.sin(wt * 0.95) * 0.55 + Math.sin(wt * 2.15) * 0.25) : 0;
      const gustMult = isRain ? 1.45 : 1.0;
      ctx.lineCap = 'round';
      for (let ci = 0; ci < IVY_CLUSTERS.length; ci++) {
        const cl = IVY_CLUSTERS[ci];
        drawContactAO(ctx, cl.x, cl.y + 1.5, 11, 4.2, 0.34);
        const blades = cl.blades;
        for (let bi = 0; bi < blades.length; bi++) {
          const b = blades[bi];
          const bx = cl.x + b.ox;
          const by = cl.y + b.oy;
          const sway = motionOn ? (Math.sin(wt * b.freq + b.phase + bx * 0.015) * b.amp + gust * 2.1) * gustMult : 0;
          const tipX = bx + b.lean + sway;
          const tipY = by - b.len;
          const ctrlX = bx + b.lean * 0.45 + sway * 0.42;
          const ctrlY = by - b.len * 0.56;
          ctx.strokeStyle = pal[b.hueIdx];
          ctx.lineWidth = b.width;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
          ctx.stroke();
          if (b.hasLeaf) {
            const lt = b.leafT, omt = 1 - lt;
            const lx = omt * omt * bx + 2 * omt * lt * ctrlX + lt * lt * tipX;
            const ly = omt * omt * by + 2 * omt * lt * ctrlY + lt * lt * tipY;
            ctx.fillStyle = pal[Math.min(3, b.hueIdx + 1)];
            ctx.beginPath();
            ctx.ellipse(lx + b.leafSide * 2.1, ly - 0.5, 2.6, 1.35, b.leafSide * 0.55 + sway * 0.04, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Pillar 3 (Ground Catch-Pools): Soft cobblestone light pools where Gothic cathedral beams touch stone
    {
      const bt = motionOn ? time : 0;
      const bTone = fillBeamTone(atmosphere, nf);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < GOTHIC_BEAMS.length; i++) {
        const b = GOTHIC_BEAMS[i];
        const drift = motionOn ? Math.sin(bt * 0.34 + b.phase) * 9 : 0;
        const shim = motionOn ? (0.86 + 0.14 * Math.sin(bt * 0.68 + b.phase)) : 0.94;
        const px = b.landX + drift, py = b.landY;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(0.14);
        ctx.scale(1, b.landRy / b.landRx);
        const pg = ctx.createRadialGradient(0, 0, 2, 0, 0, b.landRx);
        const pa = bTone.alpha * b.weight * shim * 0.72;
        pg.addColorStop(0, `rgba(${bTone.r},${bTone.g},${bTone.b},${pa.toFixed(3)})`);
        pg.addColorStop(0.58, `rgba(${bTone.r2},${bTone.g2},${bTone.b2},${(pa * 0.36).toFixed(3)})`);
        pg.addColorStop(1, `rgba(${bTone.r2},${bTone.g2},${bTone.b2},0)`);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, b.landRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();

    // Five Chapter Constellation Beacons along the top balustrade
    for (let i = 0; i < 5; i++) {
      const bx = 300 + i * 90, by = 68, lit = state.ascent >= (i + 1) * 20;
      if (lit) {
        ctx.fillStyle = 'rgba(255,209,102,.42)';
        ctx.beginPath(); ctx.arc(bx, by, 14 + Math.sin(time * 3 + i) * 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lit ? '#ffd166' : '#4a5a99'; ctx.strokeStyle = '#0e1534'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Central Cohesion Garden
    if (!campBgReady) {
      ctx.fillStyle = '#1b2652'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(GARDEN.x - 8, GARDEN.y - 8, GARDEN.w + 16, GARDEN.h + 16, 14); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(10,15,44,.86)';
    ctx.beginPath(); ctx.roundRect(GARDEN.x + GARDEN.w / 2 - 98, GARDEN.y - 30, 196, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.font = '700 11px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('COHESION GARDEN (SPACE)', GARDEN.x + GARDEN.w / 2, GARDEN.y - 20);

    const { nearZone, nearMentor, nearTile } = nearby();
    for (const t of state.tiles) {
      const r = tileRect(t.index), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      ctx.fillStyle = campBgReady
        ? (t.stage === 'empty' ? 'rgba(14,21,52,.32)' : 'rgba(14,21,52,.52)')
        : (t.stage === 'empty' ? '#2c3a6e' : '#1f2b57');
      ctx.strokeStyle = nearTile === t.index ? '#ffd166' : campBgReady ? 'rgba(255,209,102,.32)' : '#4b5c9b';
      ctx.lineWidth = nearTile === t.index ? 3 : 1.5;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.fill(); ctx.stroke();
      const s = SEEDS.find(x => x.id === t.seed);
      if (t.stage === 'planted' && s) {
        drawContactAO(ctx, cx, cy + 7.5, 9, 3.6, 0.44);
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(cx, cy + 4, 5, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'growing' && s) {
        const p = clamp(t.age / t.grow, 0.2, 1);
        drawContactAO(ctx, cx, cy + 13, 11.5, 4.4, 0.46);
        ctx.strokeStyle = '#5ee6a8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 12 - 18 * p); ctx.stroke();
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(cx, cy + 10 - 18 * p, 5 + 3 * p, 0, Math.PI * 2); ctx.fill();
      } else if (t.stage === 'ready' && s) {
        const glow = 13 + (motionOn ? Math.sin(time * 5 + t.index) * 2.5 : 0);
        drawContactAO(ctx, cx, cy + 14.5, 13.5, 5, 0.50);
        ctx.fillStyle = 'rgba(255,209,102,.38)'; ctx.beginPath(); ctx.arc(cx, cy - 2, glow, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5ee6a8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy + 14); ctx.lineTo(cx, cy - 4); ctx.stroke();
        ctx.fillStyle = s.bloom; ctx.strokeStyle = '#0e1534'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy - 6, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Orbiting golden wisp over ready cohesion bloom
        const wT = motionOn ? time : 0;
        const wx = cx + Math.cos(wT * 3.4 + t.index * 1.9) * 14, wy = cy - 10 + Math.sin(wT * 5.2 + t.index) * 4;
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(wx, wy, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Progressive "Cloud Gardens" diorama growth tied to real Camp Ascent & Summits
    const diorama = Math.max(state.ascent, careerSummits > 0 ? 100 : 0);
    if (diorama >= 25) {
      for (const gy of [GARDEN.y - 4, GARDEN.y + GARDEN.h + 4]) {
        ctx.strokeStyle = 'rgba(255,209,102,.48)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(GARDEN.x - 4, gy);
        ctx.quadraticCurveTo(GARDEN.x + GARDEN.w / 2, gy + 7, GARDEN.x + GARDEN.w + 4, gy);
        ctx.stroke();
        for (let i = 1; i <= 7; i++) {
          const u = i / 8, lx = GARDEN.x - 4 + (GARDEN.w + 8) * u, ly = gy + Math.sin(u * Math.PI) * 5.5;
          ctx.fillStyle = i % 2 ? '#ffd166' : '#4cc9ff';
          ctx.beginPath(); ctx.arc(lx, ly, 3.1 + Math.sin(time * 4 + i) * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    if (diorama >= 50) {
      for (let i = 0; i < VINE_CORNERS.length; i++) {
        const v = VINE_CORNERS[i], sway = Math.sin(time * 2.3 + i) * 1.3;
        ctx.fillStyle = 'rgba(94,230,168,.28)';
        ctx.beginPath(); ctx.arc(v.x, v.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = v.c;
        ctx.beginPath(); ctx.arc(v.x - 3 + sway, v.y - 1, 3.2, 0, Math.PI * 2); ctx.arc(v.x + 3 + sway, v.y + 1, 2.9, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Glowing golden constellation threads softly connecting adjacent collected stars (>= 4 stars)
    if (state.starCount >= 4) {
      const collected = CAMP_STARS.filter(s => state.stars.has(s.id));
      const activeEdges = [];
      for (const [a, b] of CONSTELLATION_EDGES) {
        if (state.stars.has(a) && state.stars.has(b)) activeEdges.push([CAMP_STARS[a], CAMP_STARS[b]]);
      }
      if (activeEdges.length < 2) {
        const seen = new Set(activeEdges.map(([u, v]) => `${Math.min(u.id, v.id)}-${Math.max(u.id, v.id)}`));
        for (const u of collected) {
          let best = null, bestD = 420;
          for (const v of collected) {
            if (v.id === u.id) continue;
            const d = dist(u.x, u.y, v.x, v.y);
            if (d < bestD) { bestD = d; best = v; }
          }
          if (best) {
            const key = `${Math.min(u.id, best.id)}-${Math.max(u.id, best.id)}`;
            if (!seen.has(key)) { seen.add(key); activeEdges.push([u, best]); }
          }
        }
      }
      const crown = state.starCollector;
      const strength = crown ? 1 : clamp((state.starCount - 3) / 9, 0.3, 0.88);
      const pulse = motionOn ? 0.5 + 0.5 * Math.sin(time * (crown ? 3.2 : 2.1)) : 0.65;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < activeEdges.length; i++) {
        const [u, v] = activeEdges[i];
        const edgePulse = motionOn ? 0.55 + 0.45 * Math.sin(time * (crown ? 3.6 : 2.2) + i * 0.75) : 0.7;
        ctx.strokeStyle = `rgba(255,209,102,${((crown ? 0.28 : 0.14) * strength * (0.7 + 0.3 * edgePulse)).toFixed(3)})`;
        ctx.lineWidth = crown ? 6.5 : 4.2;
        ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(v.x, v.y); ctx.stroke();
        ctx.strokeStyle = crown
          ? `rgba(255,244,196,${(0.55 + 0.3 * edgePulse).toFixed(3)})`
          : `rgba(255,219,122,${(0.28 + 0.24 * strength * edgePulse).toFixed(3)})`;
        ctx.lineWidth = crown ? 1.85 : 1.3;
        ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(v.x, v.y); ctx.stroke();
      }
      for (const s of collected) {
        const nodeGlow = crown ? (9 + pulse * 4) : (5.5 + strength * 2.5);
        ctx.fillStyle = `rgba(255,209,102,${((crown ? 0.36 : 0.18) * strength).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, nodeGlow, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = crown ? '#fff6cf' : 'rgba(255,224,138,.78)';
        ctx.beginPath(); ctx.arc(s.x, s.y, crown ? 2.6 : 1.9, 0, Math.PI * 2); ctx.fill();
      }
      if (crown) {
        if (motionOn) {
          for (let k = 0; k < 3; k++) {
            const prog = (time * 0.95 + k * 4) % CONSTELLATION_RING.length;
            const idx = Math.floor(prog), frac = prog - idx;
            const a = CAMP_STARS[CONSTELLATION_RING[idx]];
            const b = CAMP_STARS[CONSTELLATION_RING[(idx + 1) % CONSTELLATION_RING.length]];
            const sx = a.x + (b.x - a.x) * frac, sy = a.y + (b.y - a.y) * frac;
            ctx.fillStyle = 'rgba(255,209,102,.52)';
            ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fffbe6';
            ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.fill();
          }
        }
        const apex = CAMP_STARS[8];
        const crownRad = 22 + pulse * 8;
        const cg = ctx.createRadialGradient(apex.x, apex.y, 2, apex.x, apex.y, crownRad);
        cg.addColorStop(0, `rgba(255,248,205,${(0.55 + pulse * 0.22).toFixed(3)})`);
        cg.addColorStop(0.55, `rgba(255,209,102,${(0.26 + pulse * 0.12).toFixed(3)})`);
        cg.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(apex.x, apex.y, crownRad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(255,232,148,${(0.52 + pulse * 0.34).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        drawStarShape(ctx, apex.x, apex.y, 12 + pulse * 2.5, 5.5 + pulse, motionOn ? time * 0.65 : 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 12 Optional Collectible Golden Stars
    for (const s of CAMP_STARS) {
      if (state.stars.has(s.id)) continue;
      const bob = motionOn ? Math.sin(time * 3.2 + s.id) * 3 : 0;
      const aura = 15 + (motionOn ? Math.sin(time * 4.5 + s.id) * 3 : 0);
      drawContactAO(ctx, s.x, s.y + 15.5, 11.5 - bob * 0.45, 4.4 - bob * 0.16, 0.36 - bob * 0.02);
      ctx.fillStyle = 'rgba(255,209,102,.38)';
      ctx.beginPath(); ctx.arc(s.x, s.y + bob, aura, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#0e1534'; ctx.lineWidth = 1.6;
      drawStarShape(ctx, s.x, s.y + bob, 11, 5, motionOn ? Math.sin(time * 1.4 + s.id) * 0.25 : 0);
      ctx.fill(); ctx.stroke();
    }

    const activeGoal = state.canAscend ? 'skylift' : state.stamina < 22 ? 'kettle' : state.sparks >= SCRIBE_SPARK_COST ? 'scribe' : 'bridge';

    // 4 Landmarks (with vertical beacon pillar and illuminated windows)
    for (const z of ZONES) {
      const activeZ = nearZone && nearZone.id === z.id;
      ctx.save(); ctx.translate(z.x, z.y);
      if (z.id === activeGoal) {
        const beam = ctx.createLinearGradient(0, -110, 0, 12);
        beam.addColorStop(0, 'rgba(255,209,102,0)');
        beam.addColorStop(1, z.id === 'skylift' ? 'rgba(255,209,102,.38)' : 'rgba(76,201,255,.3)');
        ctx.fillStyle = beam;
        ctx.fillRect(-16, -110, 32, 122);
      }
      if (activeZ) {
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5; ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      if (!campBgReady) {
        if (z.id === 'bridge') {
          ctx.fillStyle = '#364685'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(-48, -26, 96, 54, 10); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#4cc9ff'; ctx.fillRect(-30, -10, 60, 14);
          ctx.fillStyle = '#ffd166'; ctx.fillRect(-12, 8, 24, 14);
        } else if (z.id === 'skylift') {
          if (state.canAscend || nf > 0.4) {
            ctx.fillStyle = `rgba(255,209,102,${(0.2 + (state.canAscend ? 0.22 : 0)).toFixed(2)})`;
            ctx.beginPath(); ctx.arc(0, -18, 36 + Math.sin(time * 4) * 5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#0e1534'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, -24, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff5d73'; ctx.fillRect(-8, -45, 16, 42);
          ctx.fillStyle = '#8d5b32'; ctx.fillRect(-12, 10, 24, 16); ctx.strokeRect(-12, 10, 24, 16);
        } else if (z.id === 'kettle') {
          ctx.fillStyle = '#2d4769'; ctx.strokeStyle = '#5ee6a8'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(-42, -20, 84, 50, 10); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#5ee6a8'; ctx.beginPath(); ctx.moveTo(-48, -18); ctx.lineTo(0, -46); ctx.lineTo(48, -18); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(-26, -3, 14, 14); ctx.fillRect(12, -3, 14, 14);
          ctx.strokeStyle = 'rgba(255,255,255,.78)'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(16, -36); ctx.quadraticCurveTo(22 + Math.sin(time * 3) * 4, -50, 16, -62); ctx.stroke();
        } else {
          ctx.fillStyle = '#3a2d66'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(-44, -22, 88, 52, 10); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd166'; ctx.fillRect(-35, -8, 10, 14); ctx.fillRect(25, -8, 10, 14);
          ctx.fillStyle = '#f6f3ea'; ctx.fillRect(-18, -8, 36, 24);
          ctx.fillStyle = '#ff5d73'; ctx.fillRect(-12, 0, 24, 3); ctx.fillRect(-12, 7, 18, 3);
        }
      } else if (z.id === 'skylift' && state.canAscend) {
        ctx.fillStyle = 'rgba(255,209,102,.32)';
        ctx.beginPath(); ctx.arc(0, -10, 44 + Math.sin(time * 4) * 7, 0, Math.PI * 2); ctx.fill();
      }
      if (z.id === 'bridge') {
        // Subtle slowly rotating cyan rune circle inside the Bridge Forge (156, 156)
        ctx.save();
        ctx.translate(156 - z.x, 156 - z.y);
        const runeAlpha = 0.26 + nf * 0.18 + Math.sin(time * 2.1) * 0.05;
        ctx.save();
        ctx.rotate(time * 0.26);
        ctx.strokeStyle = `rgba(76,201,255,${runeAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.arc(0, 0, 35, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const rx = Math.cos(a) * 29, ry = Math.sin(a) * 29;
          ctx.fillStyle = `rgba(148,232,255,${(runeAlpha * 1.15).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx + Math.cos(a) * 3.2, ry + Math.sin(a) * 3.2);
          ctx.lineTo(rx - Math.sin(a) * 2.1, ry + Math.cos(a) * 2.1);
          ctx.lineTo(rx - Math.cos(a) * 3.2, ry - Math.sin(a) * 3.2);
          ctx.lineTo(rx + Math.sin(a) * 2.1, ry - Math.cos(a) * 2.1);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.save();
        ctx.rotate(-time * 0.42);
        ctx.strokeStyle = `rgba(155,238,255,${(runeAlpha * 0.82).toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          const px = Math.cos(a) * 14, py = Math.sin(a) * 14;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = `rgba(165,243,255,${(runeAlpha * 0.95).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(0, 0, 2.4 + Math.sin(time * 3.2) * 0.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = activeZ ? '#ffd166' : 'rgba(10,15,44,.9)';
      ctx.beginPath(); ctx.roundRect(-66, 48, 132, 22, 11); ctx.fill();
      ctx.strokeStyle = activeZ ? '#fff' : 'rgba(255,209,102,.42)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = activeZ ? '#141a45' : '#ffd166'; ctx.font = '700 11.5px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(z.name, 0, 59);
      ctx.restore();
    }

    // Gentle rising warm tea-steam curls above the Base Kettle pagoda (156, 430)
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.25 + i * 0.333) % 1;
      const fade = Math.sin(p * Math.PI);
      const alpha = fade * (0.36 + (1 - nf) * 0.1);
      const sx = 156 + (i - 1) * 9 + Math.sin(time * 1.45 + i * 2.1) * 3.5;
      const sy = 432 - p * 38;
      const sway = Math.sin(time * 1.9 + i * 1.7 + p * 4.2) * 5.5;
      ctx.strokeStyle = `rgba(255,241,208,${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.4 - p * 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx - 5 + sway * 0.5, sy - 8, sx + 6 - sway * 0.5, sy - 16, sx + sway * 0.7, sy - 25);
      ctx.stroke();
    }
    ctx.restore();

    // Smooth fading golden target rings when tapping the courtyard to walk
    for (const r of tapRings) {
      const p = 1 - clamp(r.life / r.max, 0, 1);
      const ease = 1 - (1 - p) * (1 - p);
      const a = (1 - p) * 0.82;
      ctx.strokeStyle = `rgba(255,209,102,${a.toFixed(3)})`;
      ctx.lineWidth = 2.6 - ease * 1.4;
      ctx.beginPath(); ctx.arc(r.x, r.y, 7 + ease * 21, 0, Math.PI * 2); ctx.stroke();
      if (p < 0.72) {
        const ia = (1 - p / 0.72) * 0.55;
        ctx.strokeStyle = `rgba(255,244,205,${ia.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4 + ease * 11, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (player.target) {
      const d = dist(player.x, player.y, player.target.x, player.target.y);
      const fade = clamp(d / 38, 0, 1);
      const pulse = Math.sin(time * 6.5) * 2.2;
      ctx.fillStyle = `rgba(255,209,102,${(0.14 * fade).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(player.target.x, player.target.y, 11 + pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,209,102,${(0.68 * fade).toFixed(3)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(player.target.x, player.target.y, 10 + pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255,235,168,${(0.8 * fade).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(player.target.x, player.target.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // Roaming Mentors (hand-crafted silhouettes, spectacles/scrolls, warm rune aura & ambient IELTS quips)
    for (const m of mentors) {
      const def = MENTORS[m.id], walkSwing = Math.sin(time * 5 + m.t), bob = Math.abs(walkSwing) * 2.8;
      const isNear = nearMentor && nearMentor.id === m.id;
      const closeEnough = dist(player.x, player.y, m.x, m.y) < 165;
      ctx.save(); ctx.translate(m.x, m.y - bob);
      const lg = ctx.createRadialGradient(13, 3, 2, 13, 3, 28 + nf * 22);
      lg.addColorStop(0, m.id === 'beatrice' ? 'rgba(76,201,255,.36)' : 'rgba(255,209,102,.42)'); lg.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(13, 3, 28 + nf * 22, 0, Math.PI * 2); ctx.fill();
      // Pillar 1: Layered dark-violet/slate Contact-AO shadow grounding Lady Beatrice & Master Bram
      drawContactAO(ctx, 0, 20.5 + bob, 20.5 - bob * 0.55, 8.2 - bob * 0.2, 0.36);
      drawContactAO(ctx, 0, 20.5 + bob, 12.8 - bob * 0.35, 4.7 - bob * 0.14, 0.58);
      // Animated stride legs
      ctx.fillStyle = '#0e1534';
      ctx.fillRect(-6, 13, 4.5, 6 + walkSwing * 2); ctx.fillRect(1.5, 13, 4.5, 6 - walkSwing * 2);
      // Embroidered scholar cloak
      ctx.fillStyle = def.robe; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.roundRect(-12, -5, 24, 21, 7); ctx.fill(); ctx.stroke();
      // Signature prop: crimson fountain pen (Beatrice) or glowing scroll bundle (Bram)
      if (m.id === 'beatrice') {
        ctx.strokeStyle = '#ff5d73'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(17, -4); ctx.stroke();
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(17, -5, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#f6e7c1'; ctx.strokeStyle = '#8d5b32'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(8, -2, 8, 12, 3); ctx.fill(); ctx.stroke();
      }
      // Head, spectacles / cap
      ctx.fillStyle = '#f4cfa8'; ctx.beginPath(); ctx.arc(0, -14, 10.5, 0, Math.PI * 2); ctx.fill();
      if (m.id === 'beatrice') {
        ctx.fillStyle = '#2d213d'; ctx.beginPath(); ctx.arc(0, -17, 10.5, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(-3.8, -14, 3.1, 0, Math.PI * 2); ctx.arc(3.8, -14, 3.1, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = '#1b2038'; ctx.beginPath(); ctx.roundRect(-12, -25, 24, 7.5, 4); ctx.fill();
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(7, -21, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#141a45'; ctx.beginPath(); ctx.arc(-3.8, -14, 1.4, 0, Math.PI * 2); ctx.arc(3.8, -14, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isNear ? '#ffd166' : 'rgba(10,15,44,.94)';
      ctx.beginPath(); ctx.roundRect(-40, -47, 80, 18, 9); ctx.fill();
      ctx.fillStyle = isNear ? '#141a45' : '#f6f3ea'; ctx.font = '700 10.5px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(isNear ? `${def.name} (T)` : def.name, 0, -38);
      if (closeEnough && modalWrap.hidden) {
        const list = AMBIENT_QUIPS[m.id] || [];
        const line = list[Math.floor(time / 6.5) % list.length];
        if (line) {
          ctx.font = '600 10.5px -apple-system, sans-serif';
          const tw = Math.min(242, ctx.measureText(line).width + 18);
          const bx = clamp(0, 14 + tw / 2 - m.x, W - 14 - tw / 2 - m.x);
          ctx.fillStyle = 'rgba(12,19,45,.96)'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.roundRect(bx - tw / 2, -74, tw, 22, 9); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f6f3ea'; ctx.fillText(line, bx, -63, tw - 12);
        }
      }
      ctx.restore();
    }

    // Subtle footstep stone-spark dust puffs behind the walking scholar
    for (const d of footDust) {
      const p = 1 - clamp(d.life / d.max, 0, 1);
      const rad = Math.max(0.6, d.r + d.grow * p);
      ctx.globalAlpha = d.spark ? (1 - p) * 0.78 : (1 - p) * 0.42;
      ctx.fillStyle = d.spark ? '#ffd166' : '#e5dcc8';
      ctx.beginPath(); ctx.arc(d.x, d.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Player Scholar (animated stride, gold-trimmed cloak, mortarboard + personal glowing brass lantern)
    const moving = Math.abs(player.vx) + Math.abs(player.vy) > 5;
    const stride = moving ? Math.sin(player.step * 12) : 0;
    const pbob = moving ? Math.abs(stride) * 3.5 : 0;
    ctx.save(); ctx.translate(player.x, player.y - pbob);
    const plx = player.face * 15, ply = 5 + stride * 1.5;
    const pg = ctx.createRadialGradient(plx, ply, 4, plx, ply, 48 + nf * 40);
    pg.addColorStop(0, `rgba(255,209,102,${(0.32 + nf * 0.44).toFixed(2)})`); pg.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(plx, ply, 48 + nf * 40, 0, Math.PI * 2); ctx.fill();
    if (state.starCollector) {
      ctx.strokeStyle = 'rgba(255,209,102,.76)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -4, 25 + Math.sin(time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
      drawStarShape(ctx, 0, -35, 6.5, 3, time * 1.4);
      ctx.fillStyle = '#ffd166'; ctx.fill();
    }
    // Pillar 1: Layered dark-violet/slate Contact-AO shadow grounding the Scholar
    drawContactAO(ctx, 0, 21.5 + pbob, 22 - pbob * 0.65, 8.8 - pbob * 0.24, 0.38);
    drawContactAO(ctx, 0, 21.5 + pbob, 13.8 - pbob * 0.42, 5.0 - pbob * 0.16, 0.60);
    ctx.fillStyle = '#0e1534';
    ctx.fillRect(-6.5, 14, 5, 6.5 + stride * 3); ctx.fillRect(1.5, 14, 5, 6.5 - stride * 3);
    ctx.fillStyle = '#3b9be0'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-13, -5, 26, 22, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(-2, -4, 4, 20);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(player.face * 12, -1); ctx.lineTo(plx, ply - 2); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(plx, ply + 1, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6d5b4'; ctx.beginPath(); ctx.arc(0, -14, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#141a45'; ctx.beginPath(); ctx.roundRect(-13, -26, 26, 7, 3); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(9, -22, 3, 10 + stride * 1.5);
    ctx.fillStyle = '#141a45'; ctx.beginPath(); ctx.arc(-3.5 + player.face * 1.5, -14, 1.7, 0, Math.PI * 2); ctx.arc(3.5 + player.face * 1.5, -14, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (const s of sparks) {
      ctx.globalAlpha = clamp(s.life / s.max, 0, 1);
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Ambient chapter-colored starlight wisps (tinted by active atmosphere)
    const moteCol = isDusk
      ? '#ffd166'
      : isRain
        ? '#b9dcff'
        : isNight
          ? '#fff2b2'
          : CHAPTER_AURAS[careerSummits > 0 || state.summited ? 4 : Math.min(4, Math.floor(state.ascent / 20))].mote;
    for (const m of motes) {
      const mt = motionOn ? time : 0;
      const mx = m.x + Math.sin(mt * 1.3 + m.phase) * 14;
      const my = ((m.y + mt * m.vy) % (H - 120) + (H - 120)) % (H - 120) + 60;
      ctx.globalAlpha = (isDusk ? 0.42 : isNight ? 0.44 : 0.28) + (isDusk ? 0.48 : 0.45) * (0.5 + 0.5 * Math.sin(mt * 3.1 + m.phase));
      ctx.fillStyle = moteCol;
      ctx.beginPath(); ctx.arc(mx, my, isDusk ? m.r * 1.15 : m.r, 0, Math.PI * 2); ctx.fill();
    }
    // Starlight Night: crisp four-point starlight glints around courtyard rim
    if (isNight) {
      ctx.save();
      for (let i = 0; i < 12; i++) {
        const st = stars[i * 2];
        const tw = motionOn ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3.6 + st.phase * 1.3)) : 0.65;
        const sr = 3.2 + tw * 2.8;
        ctx.globalAlpha = tw * 0.85;
        ctx.fillStyle = '#fff8dc';
        ctx.beginPath();
        ctx.moveTo(st.x, st.y - sr); ctx.lineTo(st.x + sr * 0.26, st.y - sr * 0.26);
        ctx.lineTo(st.x + sr, st.y); ctx.lineTo(st.x + sr * 0.26, st.y + sr * 0.26);
        ctx.lineTo(st.x, st.y + sr); ctx.lineTo(st.x - sr * 0.26, st.y + sr * 0.26);
        ctx.lineTo(st.x - sr, st.y); ctx.lineTo(st.x - sr * 0.26, st.y - sr * 0.26);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Rainy Courtyard: animated diagonal silver rain streaks over the courtyard
    if (isRain) {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.lineCap = 'round';
      for (const rd of rainDrops) {
        const a = motionOn ? rd.a : rd.a * 0.45;
        ctx.strokeStyle = `rgba(206,230,255,${a.toFixed(3)})`;
        ctx.lineWidth = rd.len > 22 ? 1.35 : 1.0;
        ctx.beginPath();
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - rd.len * 0.27, rd.y + rd.len);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Rising golden sky lanterns in the outer clouds (brighter in Starlight Night)
    for (const l of skyLanterns) {
      const lt = motionOn ? time : 0;
      const lx = l.x + Math.sin(lt * 0.9 + l.phase) * 7;
      const ly = ((l.y - lt * l.sp) % H + H) % H;
      ctx.globalAlpha = isNight ? 0.94 : 0.72;
      ctx.fillStyle = isNight ? 'rgba(255,220,122,.46)' : 'rgba(255,209,102,.32)';
      ctx.beginPath(); ctx.arc(lx, ly, isNight ? 15 : 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isNight ? '#ffe38f' : '#ffd166';
      ctx.beginPath(); ctx.roundRect(lx - 3.5, ly - 5, 7, 9, 2.5); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pillar 4 (Bloom): Soft layered additive bloom halos for lanterns, hearth embers, stars & blossomed plants
    {
      const bt = motionOn ? time : 0;
      const bloomBoost = (0.58 + nf * 0.48) * (isRain ? 1.18 : isNight ? 1.22 : isDusk ? 1.06 : 1.0);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';

      // 1. Courtyard stone lanterns & garden braziers
      if (campBgReady) {
        for (let i = 0; i < COURTYARD_LANTERNS.length; i++) {
          const l = COURTYARD_LANTERNS[i];
          const flick = motionOn ? (1 + Math.sin(bt * 5.8 + l.phase) * 0.08 + Math.sin(bt * 10.7 + l.phase * 1.9) * 0.04) : 1;
          drawBloomHalo(ctx, l.x, l.y, l.coreR * flick, l.bloomR * (0.94 + nf * 0.14) * flick, l.rgb, clamp(0.32 * l.weight * bloomBoost * flick, 0.10, 0.56));
        }
        // Hearth embers (Bridge Forge furnace, Base Kettle hearth, Scribe Desk candles, Sky Lift burner)
        for (let i = 0; i < COURTYARD_HEARTHS.length; i++) {
          const h = COURTYARD_HEARTHS[i];
          const pulse = motionOn ? (1 + Math.sin(bt * 4.4 + h.phase) * 0.09) : 1;
          drawBloomHalo(ctx, h.x, h.y, h.coreR * pulse, h.bloomR * pulse, h.rgb, clamp(0.34 * h.weight * bloomBoost * pulse, 0.10, 0.54));
        }
      } else {
        for (let i = 0; i < BRAZIERS.length; i++) {
          const br = BRAZIERS[i];
          const flick = motionOn ? (1 + Math.sin(bt * 6.2 + i * 1.7) * 0.09) : 1;
          drawBloomHalo(ctx, br.x, br.y - 12, 16 * flick, 58 * flick, '255,208,108', clamp(0.34 * bloomBoost * flick, 0.12, 0.56));
        }
      }

      // 2. Lit Chapter Constellation Beacons along top balustrade
      for (let i = 0; i < 5; i++) {
        if (state.ascent < (i + 1) * 20) continue;
        const bx = 300 + i * 90, by = 68;
        const bp = motionOn ? (1 + Math.sin(bt * 3.1 + i) * 0.1) : 1;
        drawBloomHalo(ctx, bx, by, 10 * bp, 32 * bp, '255,214,112', clamp(0.36 * bloomBoost, 0.14, 0.54));
      }

      // 3. Blossomed cohesion plants (and soft budding bloom on growing tiles)
      for (const t of state.tiles) {
        if (t.stage !== 'ready' && t.stage !== 'growing') continue;
        const s = SEEDS.find(x => x.id === t.seed);
        if (!s) continue;
        const r = tileRect(t.index), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        const rgb = SEED_BLOOM_RGB[s.id] || '255,212,104';
        if (t.stage === 'ready') {
          const bp = motionOn ? (1 + Math.sin(bt * 4.2 + t.index * 1.3) * 0.12) : 1;
          drawBloomHalo(ctx, cx, cy - 6, 13 * bp, 36 * bp, rgb, clamp(0.42 * bloomBoost, 0.18, 0.62));
        } else {
          drawBloomHalo(ctx, cx, cy - 2, 7, 20, rgb, clamp(0.16 * bloomBoost, 0.06, 0.28));
        }
      }

      // 4. Glowing uncollected golden stars + crisp optical star-glint + collector apex
      for (const s of CAMP_STARS) {
        if (state.stars.has(s.id)) continue;
        const bob = motionOn ? Math.sin(bt * 3.2 + s.id) * 3 : 0;
        const sp = motionOn ? (1 + Math.sin(bt * 4.8 + s.id * 1.1) * 0.12) : 1;
        const sy = s.y + bob;
        drawBloomHalo(ctx, s.x, sy, 13 * sp, 38 * sp, '255,214,104', clamp(0.46 * bloomBoost, 0.20, 0.66));
        const fl = (11 + (motionOn ? Math.sin(bt * 5.2 + s.id) * 3 : 0));
        ctx.strokeStyle = `rgba(255,248,210,${clamp(0.32 * bloomBoost, 0.14, 0.50).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(s.x - fl, sy); ctx.lineTo(s.x + fl, sy);
        ctx.moveTo(s.x, sy - fl * 0.85); ctx.lineTo(s.x, sy + fl * 0.85);
        ctx.stroke();
      }
      if (state.starCollector) {
        const apex = CAMP_STARS[8];
        const ap = motionOn ? (1 + Math.sin(bt * 3.2) * 0.14) : 1;
        drawBloomHalo(ctx, apex.x, apex.y, 16 * ap, 48 * ap, '255,222,126', 0.44);
      }

      // 5. Scholar's handheld brass lantern & mentor rune blooms
      drawBloomHalo(ctx, player.x + plx, player.y - pbob + ply, 14, 44 + nf * 14, '255,212,110', clamp(0.34 * bloomBoost, 0.14, 0.52));
      for (const m of mentors) {
        const mRgb = m.id === 'beatrice' ? '88,208,255' : '255,210,108';
        drawBloomHalo(ctx, m.x + 12, m.y - 2, 10, 30 + nf * 10, mRgb, clamp(0.22 * bloomBoost, 0.08, 0.36));
      }
      ctx.restore();
    }

    // Pillar 3: Volumetric Gothic sunbeams / moonbeams pouring diagonally from upper spire arches
    {
      const bt = motionOn ? time : 0;
      const bTone = fillBeamTone(atmosphere, nf);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      const slant = 0.27;
      for (let i = 0; i < GOTHIC_BEAMS.length; i++) {
        const b = GOTHIC_BEAMS[i];
        const drift = motionOn ? Math.sin(bt * 0.34 + b.phase) * 9 : 0;
        const shim = motionOn ? (0.88 + 0.12 * Math.sin(bt * 0.68 + b.phase)) : 0.94;
        const baseAlpha = bTone.alpha * b.weight * shim;
        ctx.save();
        ctx.translate(b.x + drift, -18);
        ctx.rotate(-slant);
        const lg = ctx.createLinearGradient(0, 0, 0, b.len);
        lg.addColorStop(0, `rgba(${bTone.r},${bTone.g},${bTone.b},0)`);
        lg.addColorStop(0.14, `rgba(${bTone.r},${bTone.g},${bTone.b},${(baseAlpha * 0.92).toFixed(3)})`);
        lg.addColorStop(0.56, `rgba(${bTone.r2},${bTone.g2},${bTone.b2},${(baseAlpha * 0.48).toFixed(3)})`);
        lg.addColorStop(1, `rgba(${bTone.r2},${bTone.g2},${bTone.b2},0)`);
        ctx.fillStyle = lg;
        // Three feathered nested tapers eliminate hard polygon edges on both sides and along length
        for (let layer = 0; layer < 3; layer++) {
          const wScale = layer === 0 ? 1.0 : layer === 1 ? 0.64 : 0.32;
          const topHalf = b.w * 0.38 * wScale;
          const botHalf = b.w * 0.92 * wScale;
          ctx.globalAlpha = layer === 0 ? 0.34 : layer === 1 ? 0.46 : 0.52;
          ctx.beginPath();
          ctx.moveTo(-topHalf, 0);
          ctx.lineTo(topHalf, 0);
          ctx.lineTo(botHalf, b.len);
          ctx.lineTo(-botHalf, b.len);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // Pillar 5 (Fireflies & Bokeh Pollen): Pre-allocated pool with smooth bokeh glow (zero heap allocations)
    {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const fBoost = isDusk ? 1.12 : isNight ? 1.24 : isRain ? 0.72 : (0.94 + nf * 0.26);
      for (let i = 0; i < fireflyPool.length; i++) {
        const f = fireflyPool[i];
        const pulse = motionOn ? (0.40 + 0.60 * (0.5 + 0.5 * Math.sin(f.phase))) : 0.74;
        const alpha = clamp(f.baseAlpha * pulse * fBoost, 0.08, 0.90);
        const bokehRad = f.bokehR * (0.88 + 0.22 * pulse);
        const sprite = f.kind === 0
          ? bokehSprites.gold
          : ((isRain || isNight) && f.warmth === 2 ? bokehSprites.cool : bokehSprites.amber);
        if (sprite) {
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprite, f.x - bokehRad, f.y - bokehRad, bokehRad * 2, bokehRad * 2);
          if (f.kind === 0 && bokehSprites.core) {
            const coreSpan = f.r * (2.6 + 0.8 * pulse);
            ctx.globalAlpha = clamp(alpha * 1.1, 0, 1);
            ctx.drawImage(bokehSprites.core, f.x - coreSpan, f.y - coreSpan, coreSpan * 2, coreSpan * 2);
          }
        } else {
          ctx.globalAlpha = alpha * 0.55;
          ctx.fillStyle = f.kind === 0 ? '#ffd166' : '#fff0b8';
          ctx.beginPath(); ctx.arc(f.x, f.y, bokehRad * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    // Pillar 4 (Filmic Vignette & Warm-Key / Cool-Shadow Grading): deepens courtyard mood without dimming labels
    {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.clip();
      // Subtle warm-key upper-left cathedral wash
      ctx.globalCompositeOperation = 'screen';
      const keyRgb = isNight ? '164,196,255' : isRain ? '156,196,238' : isDusk ? '255,198,128' : `${mix(255, 174, nf)},${mix(204, 198, nf)},${mix(138, 250, nf)}`;
      const keyAlpha = isDusk ? 0.085 : isRain ? 0.045 : isNight ? 0.062 : (0.072 - nf * 0.012);
      const wg = ctx.createRadialGradient(W * 0.24, H * 0.16, 20, W * 0.24, H * 0.16, W * 0.62);
      wg.addColorStop(0, `rgba(${keyRgb},${keyAlpha.toFixed(3)})`);
      wg.addColorStop(0.55, `rgba(${keyRgb},${(keyAlpha * 0.35).toFixed(3)})`);
      wg.addColorStop(1, `rgba(${keyRgb},0)`);
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, W, H);

      // Subtle cool-shadow lower-right indigo depth lift
      ctx.globalCompositeOperation = 'multiply';
      const cs = ctx.createLinearGradient(W * 0.18, H * 0.12, W * 0.96, H * 0.96);
      const csAlpha = isRain ? 0.17 : isNight ? 0.16 : isDusk ? 0.11 : (0.10 + nf * 0.06);
      cs.addColorStop(0, 'rgba(255,255,255,0)');
      cs.addColorStop(0.62, `rgba(182,194,236,${(csAlpha * 0.45).toFixed(3)})`);
      cs.addColorStop(1, `rgba(126,142,208,${csAlpha.toFixed(3)})`);
      ctx.fillStyle = cs;
      ctx.fillRect(0, 0, W, H);

      // Gentle elliptical filmic edge vignette (100% clear across central terrace & legible across corner pills)
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(W * 0.5, H * 0.49);
      ctx.scale(1, H / W);
      const vr = W * 0.64;
      const vg = ctx.createRadialGradient(0, 0, vr * 0.56, 0, 0, vr);
      const vigEdge = isNight ? 0.42 : isRain ? 0.40 : isDusk ? 0.34 : (0.32 + nf * 0.09);
      const vigRgb = isDusk ? '16,8,30' : '6,9,26';
      vg.addColorStop(0, `rgba(${vigRgb},0)`);
      vg.addColorStop(0.60, `rgba(${vigRgb},${(vigEdge * 0.14).toFixed(3)})`);
      vg.addColorStop(0.84, `rgba(${vigRgb},${(vigEdge * 0.52).toFixed(3)})`);
      vg.addColorStop(1, `rgba(${vigRgb},${vigEdge.toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.beginPath(); ctx.arc(0, 0, vr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Rising world-space floating reward popups
    if (floaters.length) {
      ctx.save();
      ctx.font = '800 13px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const f of floaters) {
        if (f.delay > 0) continue;
        const p = 1 - clamp(f.life / f.max, 0, 1);
        const pop = p < 0.14 ? 0.82 + (p / 0.14) * 0.18 : 1;
        const alpha = p > 0.65 ? clamp((1 - p) / 0.35, 0, 1) : clamp(p / 0.1, 0, 1);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(pop, pop);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = 'rgba(10,15,44,.94)';
        ctx.lineWidth = 3.6;
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
    drawRadar();
  }

  function drawRadar() {
    const rw = radarCanvas.width, rh = radarCanvas.height;
    rctx.clearRect(0, 0, rw, rh);
    rctx.fillStyle = '#121a40';
    rctx.beginPath(); rctx.arc(rw / 2, rh / 2, rw / 2 - 2, 0, Math.PI * 2); rctx.fill();
    const sx = (rw - 20) / W, sy = (rh - 20) / H, ox = 10, oy = 10;
    rctx.fillStyle = '#2d3b72';
    rctx.beginPath(); rctx.roundRect(ox + 52 * sx, oy + 56 * sy, (W - 104) * sx, (H - 112) * sy, 10); rctx.fill();
    for (const z of ZONES) {
      rctx.fillStyle = z.id === 'skylift' ? '#ffd166' : z.id === 'kettle' ? '#5ee6a8' : '#4cc9ff';
      rctx.fillRect(ox + z.x * sx - 3.5, oy + z.y * sy - 3.5, 7, 7);
    }
    const blink = 0.65 + 0.35 * Math.sin(time * 6);
    rctx.fillStyle = `rgba(255,209,102,${blink.toFixed(2)})`;
    for (const s of CAMP_STARS) {
      if (state.stars.has(s.id)) continue;
      rctx.beginPath(); rctx.arc(ox + s.x * sx, oy + s.y * sy, 2.8, 0, Math.PI * 2); rctx.fill();
    }
    rctx.fillStyle = '#ff8596';
    for (const m of mentors) {
      rctx.beginPath(); rctx.arc(ox + m.x * sx, oy + m.y * sy, 2.5, 0, Math.PI * 2); rctx.fill();
    }
    rctx.fillStyle = '#4cc9ff'; rctx.strokeStyle = '#fff'; rctx.lineWidth = 1.6;
    rctx.beginPath(); rctx.arc(ox + player.x * sx, oy + player.y * sy, 4.2, 0, Math.PI * 2); rctx.fill(); rctx.stroke();
  }

  function step(dt) {
    time += dt;
    state.tick(dt);
    visualNight += (targetNightFactor() - visualNight) * Math.min(1, dt * 2.2);
    if (atmosphere === 'rain' && !reduced()) {
      for (const rd of rainDrops) {
        rd.x -= rd.sp * 0.27 * dt;
        rd.y += rd.sp * dt;
        if (rd.y > H + 24 || rd.x < -30) {
          rd.y = -18 - Math.random() * 40;
          rd.x = Math.random() * (W + 180);
        }
      }
      rainRippleTimer -= dt;
      if (rainRippleTimer <= 0) {
        rainRippleTimer = 0.14 + Math.random() * 0.14;
        addRainRipple();
      }
      for (let i = rainRipples.length - 1; i >= 0; i--) {
        rainRipples[i].life -= dt;
        if (rainRipples[i].life <= 0) rainRipples.splice(i, 1);
      }
    }
    // Pre-allocated firefly & illuminated pollen pool update (zero per-frame heap allocations, frozen under reduced motion)
    if (!reduced()) {
      for (let i = 0; i < fireflyPool.length; i++) {
        const f = fireflyPool[i];
        f.phase += dt * f.blinkFreq;
        f.driftPhase += dt * f.driftFreq;
        f.x += (f.vx + Math.sin(f.driftPhase) * f.swayX) * dt;
        f.y += (f.vy + Math.cos(f.driftPhase * 0.85) * f.swayY) * dt;
        if (f.x < 56) f.x = W - 56;
        else if (f.x > W - 56) f.x = 56;
        if (f.y < 58) f.y = H - 58;
        else if (f.y > H - 58) f.y = 58;
      }
    }
    if (moodHold > 0) {
      moodHold -= dt;
      if (moodHold <= 0) updateHud();
    }
    if (!modalWrap.hidden) {
      if (modalTick) modalTick(dt);
      return;
    }

    let dx = 0, dy = 0;
    if (held.has('ArrowLeft') || held.has('KeyA')) dx -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) dx += 1;
    if (held.has('ArrowUp') || held.has('KeyW')) dy -= 1;
    if (held.has('ArrowDown') || held.has('KeyS')) dy += 1;
    const speed = 215;
    const prevX = player.x, prevY = player.y;
    if (dx || dy) {
      player.target = null; player.pending = null;
      const len = Math.hypot(dx, dy);
      player.vx = (dx / len) * speed; player.vy = (dy / len) * speed;
      if (dx) player.face = dx > 0 ? 1 : -1;
      player.x = clamp(player.x + player.vx * dt, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
      player.y = clamp(player.y + player.vy * dt, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
      player.step += dt;
    } else if (player.target) {
      const beforeX = player.x, beforeY = player.y;
      const arrived = stepWalker(player, player.target, speed, dt);
      const invDt = dt > 0.001 ? 1 / dt : 0;
      player.vx = (player.x - beforeX) * invDt;
      player.vy = (player.y - beforeY) * invDt;
      if (Math.abs(player.x - beforeX) > 0.2) player.face = player.x > beforeX ? 1 : -1;
      player.step += dt;
      if (arrived) {
        player.vx = 0; player.vy = 0;
        player.target = null;
        const act = player.pending; player.pending = null;
        if (act) act();
      }
    } else {
      player.vx = 0; player.vy = 0;
    }
    const moved = Math.hypot(player.x - prevX, player.y - prevY);
    if (moved > 0.4) {
      stepDustDist += moved;
      if (stepDustDist >= 26) {
        stepDustDist = 0;
        addFootDust(player.x, player.y, (player.x - prevX) / moved, (player.y - prevY) / moved);
      }
    } else {
      stepDustDist = Math.min(stepDustDist, 18);
    }

    const hitStar = state.collectStarAt(player.x, player.y);
    if (hitStar) {
      addSparks(hitStar.star.x, hitStar.star.y, '#ffd166', hitStar.allDone ? 36 : 18);
      addFloater(hitStar.star.x, hitStar.star.y - 14, hitStar.allDone ? '★ All 12 Stars!' : '★ Star!', '#ffd166');
      if (hitStar.allDone || hitStar.bonusSparks) {
        const sp = hitStar.allDone ? 2 : hitStar.bonusSparks;
        addFloater(hitStar.star.x, hitStar.star.y - 32, `+${sp} Spark${sp === 1 ? '' : 's'}`, '#4cc9ff', 0.18);
      }
      if (hitStar.allDone) {
        playBell();
        setMood('excited', '★ All 12 stars!', 4.2);
        toast('★ Star Collector! All 12 courtyard stars found (+2 sparks)!');
      } else {
        tone('correct', hitStar.count % 5);
        if (hitStar.bonusSparks) playBell();
        setMood('excited', `★ ${hitStar.count}/${hitStar.total}!`, 2.2);
        toast(hitStar.bonusSparks
          ? `★ Golden star ${hitStar.count}/${hitStar.total}! Milestone bonus: +${hitStar.bonusSparks} spark!`
          : `★ Golden star ${hitStar.count}/${hitStar.total}!`);
      }
      persist();
      updateHud();
    }

    for (const m of mentors) {
      m.t += dt;
      m.x = m.homeX + Math.sin(m.t * 0.55) * 44;
      m.y = m.homeY + Math.cos(m.t * 0.4) * 18;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 90 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = footDust.length - 1; i >= 0; i--) {
      const d = footDust[i];
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= Math.max(0, 1 - 3.2 * dt);
      d.vy += (d.spark ? 46 : -4) * dt;
      d.life -= dt;
      if (d.life <= 0) footDust.splice(i, 1);
    }
    for (let i = tapRings.length - 1; i >= 0; i--) {
      tapRings[i].life -= dt;
      if (tapRings[i].life <= 0) tapRings.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.y += f.vy * dt;
      f.vy *= Math.max(0, 1 - 0.85 * dt);
      f.life -= dt;
      if (f.life <= 0) floaters.splice(i, 1);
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

  function worldPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const { scale, ox, oy } = worldLayout();
    return {
      x: clamp((e.clientX - rect.left - ox) / scale, 78, W - 78),
      y: clamp((e.clientY - rect.top - oy) / scale, 88, H - 78),
    };
  }

  canvas.addEventListener('pointerdown', e => {
    if (!modalWrap.hidden) return;
    const p = worldPoint(e);
    const hitMentor = mentors.find(m => dist(p.x, p.y, m.x, m.y) < 38);
    if (hitMentor) {
      if (dist(player.x, player.y, hitMentor.x, hitMentor.y) < 96) openMentorChat(hitMentor.id);
      else { player.target = { x: hitMentor.x, y: hitMentor.y + 30 }; player.pending = () => openMentorChat(hitMentor.id); addTapRing(player.target.x, player.target.y); }
      return;
    }
    const hitZone = ZONES.find(z => dist(p.x, p.y, z.x, z.y) < 62);
    if (hitZone) {
      if (dist(player.x, player.y, hitZone.x, hitZone.y) < hitZone.r) enterZone(hitZone.id);
      else { player.target = { x: hitZone.x, y: hitZone.y + 38 }; player.pending = () => enterZone(hitZone.id); addTapRing(player.target.x, player.target.y); }
      return;
    }
    const hitTile = tileAt(p.x, p.y);
    if (hitTile >= 0) {
      const r = tileRect(hitTile);
      if (dist(player.x, player.y, r.x + r.w / 2, r.y + r.h / 2) < 64) doGarden(hitTile);
      else { player.target = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; player.pending = () => doGarden(hitTile); addTapRing(player.target.x, player.target.y); }
      return;
    }
    player.target = p;
    player.pending = null;
    addTapRing(p.x, p.y);
  });

  root.querySelectorAll('[data-seed]').forEach((b, i) => b.addEventListener('click', () => {
    state.selectSeed(i); tone('tick'); updateHud(); updateActionButtons();
  }));
  $('[data-do="primary"]').addEventListener('click', e => {
    const b = e.currentTarget;
    if (b.dataset.kind === 'zone') enterZone(b.dataset.id);
    else if (b.dataset.kind === 'tile') doGarden(Number(b.dataset.id));
  });
  $('[data-radar]').addEventListener('click', e => {
    if (!modalWrap.hidden) return;
    const rect = radarCanvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width, ry = (e.clientY - rect.top) / rect.height;
    player.target = { x: clamp(rx * W, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX), y: clamp(ry * H, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY) };
    player.pending = null;
    addTapRing(player.target.x, player.target.y);
  });
  $('[data-do="talk"]').addEventListener('click', e => openMentorChat(e.currentTarget.dataset.mentor));
  $('[data-quests]').addEventListener('click', openQuestBoard);
  $('[data-gallery]').addEventListener('click', openGallery);
  $('[data-observatory]').addEventListener('click', () => openObservatory('spire'));
  $('[data-atmo]').addEventListener('click', () => setAtmosphere());
  $('[data-leave]').addEventListener('click', () => close('lobby'));
  $('[data-run]').addEventListener('click', () => close('run'));

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (observatory) return;
    e.stopPropagation();
    if (!modalWrap.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (modalKey && !(e.target && e.target.matches && e.target.matches('input,textarea'))) modalKey(e);
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); return close('lobby'); }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
      e.preventDefault(); held.add(e.code); return;
    }
    if (e.repeat) return;
    if (/^[1-3]$/.test(e.key)) { e.preventDefault(); state.selectSeed(Number(e.key) - 1); tone('tick'); updateHud(); updateActionButtons(); }
    else if (e.key === ' ') { e.preventDefault(); doGarden(); }
    else if (e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      const { nearZone } = nearby();
      if (nearZone) enterZone(nearZone.id);
      else toast('Walk near a landmark (Bridge Forge, Scribe’s Desk, Base Kettle, or Sky Lift) and press E.');
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      const { nearMentor } = nearby();
      openMentorChat(nearMentor ? nearMentor.id : 'beatrice');
    } else if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      openQuestBoard();
    } else if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      openGallery();
    } else if (e.key === 'o' || e.key === 'O') {
      e.preventDefault();
      openObservatory('spire');
    } else if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      setAtmosphere();
    }
  }
  function onKeyUp(e) { held.delete(e.code); }
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);

  function close(next = 'lobby') {
    if (done) return;
    if (observatory) {
      const obs = observatory;
      observatory = null;
      obs.close('back');
    }
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    if (host.hush) host.hush();
    persist();
    root.remove();
    document.body.classList.remove('run-open');
    if (app) app.inert = false;
    active = null;
    delete window.__camp;
    if (host.closed) host.closed();
    if (next === 'run' && host.openRun) host.openRun();
    else if (backTo && backTo.focus) backTo.focus({ preventScroll: true });
  }

  updateHud();
  drawWorld();
  updateActionButtons();
  last = performance.now();
  raf = requestAnimationFrame(loop);

  active = { state, updateHud, openBridgeCatch, openScribeDesk, openKettle, openSkyAscent, openMentorChat, openQuestBoard, openGallery, openObservatory, setAtmosphere, doGarden, close };
  window.__camp = active;
  return active;
}
