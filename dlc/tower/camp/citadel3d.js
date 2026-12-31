// Citadel 3D Observatory & Scholar Relic Forge:
// Interactive 3D Spire turntable diorama, live 3D Scholar pedestal customizer,
// and 40 examiner-grade Band 6 -> Band 9 IELTS Cohesion Masterclass upgrade drills.
import * as T from '../run/three.js';
import {
  SCHOLAR_OUTFITS,
  RELIC_STAVES,
  DEFAULT_SCHOLAR,
  readScholarSpec,
  saveScholarSpec,
  buildScholarHero,
  buildSpireDiorama,
} from '../run/models3d.js';
import {
  COHESION_CATEGORIES,
  COHESION_MASTERCLASS,
  masterclassByCategory,
} from './content-extra.js';

const CAMP_SAVE_KEY = 'ielts_tower_camp_v1';
const RUN_SAVE_KEY = 'ielts_tower_run_v1';
const MASTERCLASS_SAVE_KEY = 'ielts_tower_masterclass_v1';
const EXTRA_STYLE_ID = 'obs3d-extra-css';

const DEFAULT_CHAPTERS = [
  { id: 1, numeral: 'I', name: 'Foundation Courtyard', sub: 'Band 6.0 · Core Cohesion' },
  { id: 2, numeral: 'II', name: 'Scholar’s Gallery', sub: 'Band 6.5 · Clause & Phrase Control' },
  { id: 3, numeral: 'III', name: 'Rhetoric Spire', sub: 'Band 7.0 · Register & Precision' },
  { id: 4, numeral: 'IV', name: 'Grand Observatory', sub: 'Band 7.5–8.0 · Multi-Clause Flow' },
  { id: 5, numeral: 'V', name: 'Band 9 Citadel', sub: 'Band 8.5–9.0 · Advanced Syntax' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const prefersReduced = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (_) { return false; }
};

function defaultEsc(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

// Zero-specificity supplements for small layout helpers not directly targeted in camp/camp.css.
function ensureExtraStyles() {
  if (typeof document === 'undefined' || document.getElementById(EXTRA_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = EXTRA_STYLE_ID;
  style.textContent = `
    :where(#tower-obs3d .obs3d-panel){display:grid;gap:12px;}
    :where(#tower-obs3d .obs3d-stage-tag){position:absolute;z-index:2;top:10px;left:12px;padding:4px 11px;border-radius:999px;background:rgba(7,12,32,.78);border:1px solid rgba(255,209,102,.38);color:#ffd166;font-size:12px;font-weight:700;pointer-events:none;}
    :where(#tower-obs3d .obs3d-reset){position:absolute;z-index:2;top:10px;right:12px;padding:4px 11px;border-radius:999px;background:rgba(7,12,32,.8);border:1px solid rgba(76,201,255,.42);color:#9ee7ff;font-size:11.5px;font-weight:700;}
    :where(#tower-obs3d .obs3d-fallback){position:absolute;z-index:3;inset:0;display:grid;place-content:center;gap:6px;padding:20px;text-align:center;background:radial-gradient(circle at 50% 25%,rgba(76,201,255,.16),rgba(7,12,30,.96) 72%);}
    :where(#tower-obs3d .obs3d-fallback strong){color:#ffd166;font-size:16px;}
    :where(#tower-obs3d .obs3d-fallback p){margin:0;color:#b9c4dd;font-size:13.5px;max-width:44ch;}
    :where(#tower-obs3d .obs3d-stats){display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;}
    :where(#tower-obs3d .obs3d-stat){padding:8px 11px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(190,208,245,.2);display:grid;gap:2px;}
    :where(#tower-obs3d .obs3d-stat span){font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#b9c4dd;font-weight:700;}
    :where(#tower-obs3d .obs3d-stat strong){font-size:17px;color:#ffd166;font-variant-numeric:tabular-nums;}
    :where(#tower-obs3d .obs3d-sec){margin:0;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:#4cc9ff;font-weight:800;}
    :where(#tower-obs3d .obs3d-swatch-row){display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;}
    :where(#tower-obs3d .obs3d-swatches){display:inline-flex;gap:4px;flex:none;}
    :where(#tower-obs3d .obs3d-status){padding:9px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,209,102,.32);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13px;}
    :where(#tower-obs3d .obs3d-mc-bar-row){display:flex;align-items:center;gap:12px;padding:9px 13px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(190,208,245,.2);font-size:13px;font-weight:700;}
    :where(#tower-obs3d .obs3d-mc-bar){flex:1;height:9px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;}
    :where(#tower-obs3d .obs3d-mc-bar i){display:block;height:100%;background:linear-gradient(90deg,#4cc9ff,#ffd166);}
    :where(#tower-obs3d .obs3d-mc-list){display:grid;gap:12px;}
    :where(#tower-obs3d .obs3d-drill-head){display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;}
    :where(#tower-obs3d .obs3d-drill-prompt){font-size:14.5px;line-height:1.5;color:#f6f3ea;padding-top:2px;}
    :where(#tower-obs3d .obs3d-gap){display:inline-block;padding:0 7px;border-bottom:2.5px solid #ffd166;color:#ffd166;font-weight:800;}
    :where(#tower-obs3d .obs3d-gap.is-filled){border-color:#5ee6a8;color:#5ee6a8;}
    :where(#tower-obs3d .obs3d-fb){font-size:13px;font-weight:600;color:#b9c4dd;line-height:1.45;}
    :where(#tower-obs3d .obs3d-fb.is-good){color:#5ee6a8;}
    :where(#tower-obs3d .obs3d-fb.is-bad){color:#ff8596;}
    :where(#tower-obs3d .obs3d-cta-group){display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
    :where(#tower-obs3d .obs3d-tier.is-selected){box-shadow:0 0 0 2px #4cc9ff;}
  `;
  document.head.appendChild(style);
}

// Measure world-space bounding box & radius using only exported Vector3.
function measureObjectBounds(obj, fallback = { minY: 0, maxY: 3, centerY: 1.5, radius: 1.8 }) {
  try {
    obj.updateMatrixWorld(true);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    const corner = new T.Vector3();
    obj.traverse(child => {
      if (!child.isMesh || !child.geometry) return;
      const geo = child.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (!bb) return;
      for (const x of [bb.min.x, bb.max.x]) {
        for (const y of [bb.min.y, bb.max.y]) {
          for (const z of [bb.min.z, bb.max.z]) {
            corner.set(x, y, z).applyMatrix4(child.matrixWorld);
            if (corner.x < minX) minX = corner.x;
            if (corner.y < minY) minY = corner.y;
            if (corner.z < minZ) minZ = corner.z;
            if (corner.x > maxX) maxX = corner.x;
            if (corner.y > maxY) maxY = corner.y;
            if (corner.z > maxZ) maxZ = corner.z;
          }
        }
      }
    });
    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return fallback;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const radius = Math.max(0.9, Math.hypot((maxX - minX) * 0.5, (maxY - minY) * 0.5, (maxZ - minZ) * 0.5));
    return { minY, maxY, centerX: cx, centerY: cy, centerZ: cz, radius };
  } catch (_) {
    return fallback;
  }
}

function disposeObjectTree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  root.traverse(node => {
    if (node.geometry) geos.add(node.geometry);
    if (node.material) {
      if (Array.isArray(node.material)) node.material.forEach(m => mats.add(m));
      else mats.add(node.material);
    }
  });
  for (const g of geos) { try { g.dispose(); } catch (_) {} }
  for (const m of mats) { try { m.dispose(); } catch (_) {} }
}

function buildSculptedPedestal() {
  const group = new T.Group();
  const slateDark = new T.MeshLambertMaterial({ color: '#172144' });
  const slateMid = new T.MeshLambertMaterial({ color: '#243261' });
  const trimGold = new T.MeshLambertMaterial({ color: '#f3c356', emissive: '#6e4a08', emissiveIntensity: 0.45 });
  const runeCyan = new T.MeshBasicMaterial({ color: '#4cc9ff', transparent: true, opacity: 0.72 });
  const runeGold = new T.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.82 });

  const baseWide = new T.Mesh(new T.CylinderGeometry(1.52, 1.8, 0.28, 12), slateDark);
  baseWide.position.y = -0.34;
  group.add(baseWide);

  const plinthMid = new T.Mesh(new T.CylinderGeometry(1.2, 1.42, 0.24, 12), slateMid);
  plinthMid.position.y = -0.12;
  group.add(plinthMid);

  const topDisc = new T.Mesh(new T.CylinderGeometry(1.14, 1.18, 0.08, 24), slateDark);
  topDisc.position.y = 0.02;
  group.add(topDisc);

  const brassRim = new T.Mesh(new T.TorusGeometry(1.16, 0.032, 8, 36), trimGold);
  brassRim.rotation.x = Math.PI / 2;
  brassRim.position.y = 0.055;
  group.add(brassRim);

  const outerRing = new T.Mesh(new T.TorusGeometry(1.66, 0.018, 6, 48), runeCyan);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -0.18;
  group.add(outerRing);

  const haloRing = new T.Mesh(new T.TorusGeometry(1.36, 0.016, 6, 40), runeGold);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.y = -0.02;
  group.add(haloRing);

  const embers = [];
  const emberGeo = new T.IcosahedronGeometry(0.032, 0);
  const emberGoldMat = new T.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85 });
  const emberCyanMat = new T.MeshBasicMaterial({ color: '#4cc9ff', transparent: true, opacity: 0.8 });
  for (let i = 0; i < 16; i++) {
    const m = new T.Mesh(emberGeo, i % 2 === 0 ? emberGoldMat : emberCyanMat);
    const a = (i / 16) * Math.PI * 2;
    const r = 1.06 + (i % 3) * 0.24;
    m.position.set(Math.cos(a) * r, 0.2 + (i % 6) * 0.38, Math.sin(a) * r);
    group.add(m);
    embers.push({ mesh: m, a, r, y0: (i % 6) * 0.42, sp: 0.24 + (i % 4) * 0.06, ph: i * 0.9 });
  }

  let pulse = 0;
  return {
    group,
    topY: 0.06,
    triggerPulse() { pulse = 1; },
    update(t, dt, motionOn) {
      if (pulse > 0) pulse = Math.max(0, pulse - dt * 2.2);
      const s = 1 + pulse * 0.14;
      haloRing.scale.set(s, s, 1);
      runeGold.opacity = 0.65 + pulse * 0.35;
      if (!motionOn) return;
      outerRing.rotation.z = t * 0.28;
      haloRing.rotation.z = -t * 0.42;
      for (const e of embers) {
        const y = ((e.y0 + t * e.sp) % 2.65) + 0.14;
        const ang = e.a + t * 0.22;
        e.mesh.position.set(Math.cos(ang) * e.r, y, Math.sin(ang) * e.r);
        e.mesh.rotation.y = t * 1.4 + e.ph;
      }
    },
    dispose() {
      disposeObjectTree(group);
    },
  };
}

function buildStudioStarfield() {
  const count = 130;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cGold = new T.Color('#ffd984');
  const cSky = new T.Color('#7dd3fc');
  const cWhite = new T.Color('#eef4ff');
  for (let i = 0; i < count; i++) {
    const u = ((i * 73.13) % 100) / 100;
    const v = ((i * 41.77) % 100) / 100;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = 16 + (i % 7) * 1.6;
    pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = radius * Math.cos(phi) * 0.65 + 3;
    pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    const pick = i % 5 === 0 ? cGold : i % 3 === 0 ? cSky : cWhite;
    col[i * 3] = pick.r;
    col[i * 3 + 1] = pick.g;
    col[i * 3 + 2] = pick.b;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute vec3 color;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        vColor = color;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 1.8 + position.x * 1.7 + position.y * 2.3);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(24.0 / max(1.0, -mv.z), 1.5, 4.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.08, d) * 0.78 * vTwinkle;
        gl_FragColor = vec4(vColor, a);
      }
    `,
  });
  const points = new T.Points(geo, mat);
  return {
    points,
    update(t) { mat.uniforms.uTime.value = t; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

let active = null;

export function openCitadelObservatory(host, { initialTab = 'spire', onBack = null } = {}) {
  if (active) {
    active.selectTab(initialTab);
    return active;
  }

  ensureExtraStyles();

  const esc = (host && host.esc) || defaultEsc;
  const load = key => {
    try {
      if (host && typeof host.load === 'function') return host.load(key);
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch (_) { return null; }
  };
  const save = (key, value) => {
    try {
      if (host && typeof host.save === 'function') host.save(key, value);
      else if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch (_) {}
  };
  const tone = (kind, n) => { try { host && host.tone && host.tone(kind, n); } catch (_) {} };
  const chaptersMeta = (host && Array.isArray(host.chapters) && host.chapters.length === 5)
    ? host.chapters
    : DEFAULT_CHAPTERS;

  // ---------- Cross-Mode Progress ----------
  const campSave = (() => { try { return JSON.parse(load(CAMP_SAVE_KEY)) || {}; } catch (_) { return {}; } })();
  const runSave = (() => { try { return JSON.parse(load(RUN_SAVE_KEY)) || {}; } catch (_) { return {}; } })();
  const careerSummits = host && typeof host.summits === 'function' ? Math.max(0, Number(host.summits()) || 0) : 0;

  const mcRaw = (() => { try { return JSON.parse(load(MASTERCLASS_SAVE_KEY)) || {}; } catch (_) { return {}; } })();
  const validMcIds = new Set(COHESION_MASTERCLASS.map(item => item.id));
  const solvedIds = new Set(Array.isArray(mcRaw.solved) ? mcRaw.solved.filter(id => validMcIds.has(id)) : []);
  let activeCategory = COHESION_CATEGORIES.some(c => c.id === mcRaw.lastCategory) ? mcRaw.lastCategory : 'all';

  function persistMasterclass() {
    save(MASTERCLASS_SAVE_KEY, JSON.stringify({
      solved: [...solvedIds],
      lastCategory: activeCategory,
    }));
  }

  function computeProgress() {
    const rawAscent = clamp(Number(campSave.ascent) || 0, 0, 100);
    const summited = Boolean(campSave.summited || careerSummits > 0 || rawAscent >= 100);
    const ascent = summited ? 100 : rawAscent;
    const stars = Array.isArray(campSave.stars) ? clamp(campSave.stars.length, 0, 12) : 0;
    const runPassed = Math.max(0, Number(runSave.passed) || 0);
    const solved = solvedIds.size;
    const conquered = Math.min(5, Math.max(
      summited ? 5 : 0,
      Math.floor(ascent / 20),
      Math.floor(runPassed / 5),
      Math.floor(solved / 8),
    ));
    return {
      chapters: conquered,
      unlockedChapters: Math.max(1, conquered),
      ascent,
      summited,
      stars,
      masterclass: solved,
      totalMasterclass: COHESION_MASTERCLASS.length,
    };
  }

  let progress = computeProgress();
  let equippedSpec = readScholarSpec() || { ...DEFAULT_SCHOLAR };
  let previewSpec = { ...equippedSpec };
  let selectedChapter = Math.max(1, progress.chapters || 1);
  let currentTab = ['spire', 'relics', 'masterclass'].includes(initialTab) ? initialTab : 'spire';

  // Apprentice is always unlocked; Archivist stays easy to equip via early Ascent, Chapter I, ★ 2 stars, or 2 Masterclass drills.
  function isOutfitUnlocked(outfit) {
    if (!outfit || outfit.id === 'apprentice') return true;
    const reqC = Number(outfit.unlock && outfit.unlock.chapters) || 0;
    const reqS = Number(outfit.unlock && outfit.unlock.stars) || 0;
    if (reqC === 0 && reqS === 0) return true;
    if (progress.summited) return true;
    if (reqC > 0 && progress.chapters >= reqC) return true;
    if (reqS > 0 && progress.stars >= reqS) return true;
    if (outfit.id === 'archivist') {
      return progress.ascent >= 15 || progress.stars >= 2 || progress.chapters >= 1 || progress.masterclass >= 2;
    }
    if (outfit.id === 'astronomer') {
      return progress.ascent >= 60 || progress.masterclass >= 16;
    }
    if (outfit.id === 'sovereign') {
      return progress.ascent >= 100 || progress.masterclass >= 32;
    }
    return false;
  }

  function isStaffUnlocked(staff) {
    if (!staff || !staff.unlock) return true;
    const reqC = Number(staff.unlock.chapters) || 0;
    const reqS = Number(staff.unlock.stars) || 0;
    return progress.summited || (reqC > 0 && progress.chapters >= reqC) || (reqS > 0 && progress.stars >= reqS);
  }

  function outfitUnlockHint(outfit) {
    if (outfit.id === 'archivist') return 'Unlock: 15% Ascent, Ch. I, ★ 2, or 2 drills';
    const parts = [];
    if (outfit.unlock && outfit.unlock.chapters) parts.push(`Ch. ${outfit.unlock.chapters}`);
    if (outfit.unlock && outfit.unlock.stars) parts.push(`★ ${outfit.unlock.stars}`);
    return parts.length ? `Unlock: ${parts.join(' or ')}` : 'Unlocked';
  }

  // ---------- DOM Mounting (supports both Main Lobby & Tower Camp entry) ----------
  const backTo = document.activeElement;
  const app = document.getElementById('app-root');
  const hadRunOpen = document.body.classList.contains('run-open');
  const prevAppInert = app ? app.inert : false;

  const root = document.createElement('div');
  root.id = 'tower-obs3d';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Citadel 3D Spire Observatory');
  root.innerHTML = `
    <div class="obs3d-modal">
      <header class="obs3d-head">
        <div>
          <h2>Citadel 3D Observatory</h2>
          <p>Interactive 3D Spire · Scholar Relic Forge · Band 9 Cohesion Masterclass</p>
        </div>
        <button type="button" class="obs3d-close" data-close aria-label="Close Observatory">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
          </svg>
        </button>
      </header>

      <nav class="obs3d-tabs" role="tablist" aria-label="Observatory views">
        <button type="button" role="tab" data-tab="spire" aria-selected="false">3D Spire</button>
        <button type="button" role="tab" data-tab="relics" aria-selected="false">Scholar Relics</button>
        <button type="button" role="tab" data-tab="masterclass" aria-selected="false">Band 9 Masterclass (<span data-mc-badge>0/40</span>)</button>
      </nav>

      <div class="obs3d-canvas-wrap" data-stage-wrap>
        <canvas class="obs3d-canvas" aria-label="Interactive 3D Citadel preview — drag to orbit 360 degrees"></canvas>
        <div class="obs3d-stage-tag" data-stage-tag>3D Spire of Cohesion</div>
        <button type="button" class="obs3d-reset" data-reset-orbit>Reset View</button>
        <div class="obs3d-hint">Drag 360° to orbit</div>
        <div class="obs3d-fallback" data-fallback hidden>
          <strong>3D WebGL preview unavailable on this device</strong>
          <p>Your browser could not create a WebGL context. Chapter progress, Scholar Relic selection, and all 40 Band 9 Cohesion Masterclass drills remain fully playable below.</p>
        </div>
      </div>

      <section class="obs3d-panel" data-panel="spire" role="tabpanel" aria-label="3D Spire overview">
        <div class="obs3d-stats">
          <div class="obs3d-stat"><span>Ascent</span><strong data-stat="ascent">0%</strong></div>
          <div class="obs3d-stat"><span>Courtyard Stars</span><strong data-stat="stars">★ 0/12</strong></div>
          <div class="obs3d-stat"><span>Masterclass Solved</span><strong data-stat="masterclass">0/40</strong></div>
          <div class="obs3d-stat"><span>Chapters Conquered</span><strong data-stat="chapters">0/5</strong></div>
        </div>
        <div class="obs3d-tiers" data-chapters role="group" aria-label="Tower chapters"></div>
        <p class="obs3d-why" data-chapter-note></p>
        <div class="obs3d-foot">
          <span>Drag the 3D Spire above or tap a chapter tier to inspect it.</span>
          <div class="obs3d-cta-group">
            <button type="button" class="obs3d-alt" data-jump-tab="relics">Scholar Relics</button>
            <button type="button" class="obs3d-go" data-launch-run>Launch Tower Run 3D</button>
          </div>
        </div>
      </section>

      <section class="obs3d-panel" data-panel="relics" role="tabpanel" aria-label="Scholar Relics customizer" hidden>
        <div class="obs3d-status" data-relic-status></div>
        <p class="obs3d-sec">3D Scholar Outfits</p>
        <div class="obs3d-grid" data-outfits></div>
        <p class="obs3d-sec">3D Relic Staves</p>
        <div class="obs3d-grid" data-staves></div>
        <div class="obs3d-foot">
          <span>Equipped outfits &amp; staves carry straight into Tower Run 3D.</span>
          <div class="obs3d-cta-group">
            <button type="button" class="obs3d-alt" data-equip-default hidden>Restore Equipped</button>
            <button type="button" class="obs3d-go" data-launch-run>Launch Tower Run 3D</button>
          </div>
        </div>
      </section>

      <section class="obs3d-panel" data-panel="masterclass" role="tabpanel" aria-label="Band 9 Cohesion Masterclass" hidden>
        <div class="obs3d-mc-bar-row">
          <span data-mc-summary>0 / 40 Band 9 Upgrades Mastered</span>
          <div class="obs3d-mc-bar"><i data-mc-bar style="width:0%"></i></div>
        </div>
        <div class="obs3d-filters" data-mc-pills role="group" aria-label="Cohesion categories"></div>
        <p class="obs3d-why" data-mc-tip></p>
        <div class="obs3d-mc-list" data-mc-list></div>
      </section>
    </div>
  `;

  document.body.appendChild(root);
  document.body.classList.add('run-open');
  if (app) app.inert = true;

  const $ = q => root.querySelector(q);
  const stageWrap = $('[data-stage-wrap]');
  const canvas = $('.obs3d-canvas');
  const stageTag = $('[data-stage-tag]');
  const fallbackBox = $('[data-fallback]');

  // ---------- Three.js 3D Observatory Stage ----------
  let renderer = null;
  let scene = null;
  let camera = null;
  let spireStage = null;
  let spireDiorama = null;
  let spireBounds = { minY: 0, maxY: 6.6, centerY: 3.3, radius: 3.8 };
  let relicStage = null;
  let pedestal = null;
  let heroObj = null;
  let heroBounds = { minY: 0, maxY: 2.6, centerY: 1.3, radius: 1.6 };
  let starfield = null;
  let webglFailed = false;
  let resizeObs = null;

  const orbit = {
    azimuth: 0.48,
    elevation: 0.3,
    velAz: 0,
    targetAz: null,
    targetElev: null,
    targetYOffset: 0,
    curYOffset: 0,
    dragging: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
  };

  function resizeRenderer() {
    if (!renderer || !camera || !stageWrap) return;
    const rect = stageWrap.getBoundingClientRect();
    const w = Math.max(160, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function mountHeroModel(spec) {
    if (!relicStage) return;
    if (heroObj) {
      if (heroObj.root) relicStage.remove(heroObj.root);
      if (typeof heroObj.dispose === 'function') heroObj.dispose();
      else if (heroObj.root) disposeObjectTree(heroObj.root);
      heroObj = null;
    }
    try {
      heroObj = buildScholarHero(T, spec);
      if (heroObj && heroObj.root) {
        // Local -Z is forward in run/models3d.js; face +Z toward default camera.
        heroObj.root.rotation.y = Math.PI;
        relicStage.add(heroObj.root);
        heroBounds = measureObjectBounds(heroObj.root, { minY: 0, maxY: 2.6, centerY: 1.3, radius: 1.6 });
        const topY = pedestal ? pedestal.topY : 0.06;
        heroObj.root.position.y = topY - heroBounds.minY;
        heroBounds = measureObjectBounds(heroObj.root, { minY: topY, maxY: topY + 2.6, centerY: topY + 1.3, radius: 1.6 });
        if (pedestal) pedestal.triggerPulse();
      }
    } catch (_) {
      heroObj = null;
    }
  }

  function mountSpireModel() {
    if (!spireStage) return;
    if (spireDiorama) {
      if (spireDiorama.group) spireStage.remove(spireDiorama.group);
      if (typeof spireDiorama.dispose === 'function') spireDiorama.dispose();
      else if (spireDiorama.group) disposeObjectTree(spireDiorama.group);
      spireDiorama = null;
    }
    try {
      spireDiorama = buildSpireDiorama(T, progress);
      if (spireDiorama && spireDiorama.group) {
        spireStage.add(spireDiorama.group);
        spireBounds = measureObjectBounds(spireDiorama.group, { minY: 0, maxY: 6.6, centerY: 3.3, radius: 3.8 });
      }
    } catch (_) {
      spireDiorama = null;
    }
  }

  function init3D() {
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = false;
    } catch (_) {
      webglFailed = true;
      fallbackBox.hidden = false;
      canvas.hidden = true;
      return;
    }

    scene = new T.Scene();
    scene.background = new T.Color('#091028');
    scene.fog = new T.Fog('#091028', 22, 56);

    camera = new T.PerspectiveCamera(38, 16 / 9, 0.1, 100);

    // Dramatic warm-gold key + cool-cyan rim + sky-indigo bounce studio lighting
    const hemi = new T.HemisphereLight('#a6ceff', '#1b1636', 1.2);
    scene.add(hemi);

    const keyLight = new T.DirectionalLight('#ffd98c', 2.05);
    keyLight.position.set(7.5, 11, 8.5);
    scene.add(keyLight);

    const rimLight = new T.DirectionalLight('#4cc9ff', 1.28);
    rimLight.position.set(-7.5, 6.5, -7);
    scene.add(rimLight);

    const fillLight = new T.DirectionalLight('#ffae66', 0.55);
    fillLight.position.set(3, 2.5, -7);
    scene.add(fillLight);

    starfield = buildStudioStarfield();
    scene.add(starfield.points);

    spireStage = new T.Group();
    scene.add(spireStage);
    mountSpireModel();

    relicStage = new T.Group();
    relicStage.visible = false;
    scene.add(relicStage);
    pedestal = buildSculptedPedestal();
    relicStage.add(pedestal.group);
    mountHeroModel(previewSpec);

    resizeRenderer();
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => resizeRenderer());
      resizeObs.observe(stageWrap);
    }
    window.addEventListener('resize', resizeRenderer);
  }

  function resetOrbitForTab(tab) {
    orbit.velAz = 0;
    orbit.targetAz = null;
    orbit.targetElev = null;
    if (tab === 'relics') {
      orbit.azimuth = 0.28;
      orbit.elevation = 0.18;
      orbit.targetYOffset = 0;
      orbit.curYOffset = 0;
    } else {
      orbit.azimuth = 0.52;
      orbit.elevation = 0.28;
      orbit.targetYOffset = 0;
      orbit.curYOffset = 0;
    }
  }

  function focusChapterOnSpire(chapterId) {
    selectedChapter = clamp(Number(chapterId) || 1, 1, 5);
    const span = Math.max(2, spireBounds.maxY - spireBounds.minY);
    const frac = (selectedChapter - 1) / 4;
    orbit.targetYOffset = (frac - 0.5) * span * 0.45;
    orbit.targetAz = 0.35 + (selectedChapter - 1) * 0.95;
    orbit.targetElev = 0.16 + frac * 0.24;
    renderSpirePanel();
  }

  // ---------- 360° Drag-to-Orbit Pointer Handlers ----------
  stageWrap.addEventListener('pointerdown', e => {
    if (webglFailed || e.target.closest('button')) return;
    orbit.dragging = true;
    orbit.pointerId = e.pointerId;
    orbit.lastX = e.clientX;
    orbit.lastY = e.clientY;
    orbit.velAz = 0;
    orbit.targetAz = null;
    orbit.targetElev = null;
    try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
  });
  stageWrap.addEventListener('pointermove', e => {
    if (!orbit.dragging || e.pointerId !== orbit.pointerId) return;
    const dx = e.clientX - orbit.lastX;
    const dy = e.clientY - orbit.lastY;
    orbit.lastX = e.clientX;
    orbit.lastY = e.clientY;
    const dAz = -dx * 0.0115;
    orbit.azimuth += dAz;
    orbit.velAz = dAz * 24;
    const minEl = currentTab === 'relics' ? 0.04 : 0.08;
    const maxEl = currentTab === 'relics' ? 0.64 : 0.86;
    orbit.elevation = clamp(orbit.elevation + dy * 0.0075, minEl, maxEl);
  });
  function endDrag(e) {
    if (!orbit.dragging || (e && orbit.pointerId !== e.pointerId)) return;
    orbit.dragging = false;
    try { if (orbit.pointerId != null) stageWrap.releasePointerCapture(orbit.pointerId); } catch (_) {}
    orbit.pointerId = null;
  }
  stageWrap.addEventListener('pointerup', endDrag);
  stageWrap.addEventListener('pointercancel', endDrag);
  $('[data-reset-orbit]').addEventListener('click', () => {
    tone('tick');
    resetOrbitForTab(currentTab);
  });

  // ---------- Spire Tab Rendering ----------
  function renderSpirePanel() {
    progress = computeProgress();
    $('[data-stat="ascent"]').textContent = progress.summited ? '100% · Citadel' : `${progress.ascent}%`;
    $('[data-stat="stars"]').textContent = `★ ${progress.stars}/12`;
    $('[data-stat="masterclass"]').textContent = `${progress.masterclass}/${progress.totalMasterclass}`;
    $('[data-stat="chapters"]').textContent = `${progress.chapters}/5`;
    $('[data-mc-badge]').textContent = `${progress.masterclass}/${progress.totalMasterclass}`;

    const chapWrap = $('[data-chapters]');
    chapWrap.innerHTML = chaptersMeta.map((ch, idx) => {
      const id = ch.id || (idx + 1);
      const lit = id <= progress.chapters;
      const isSel = id === selectedChapter;
      return `<button type="button" class="obs3d-tier${lit ? ' is-lit' : ''}${isSel ? ' is-selected' : ''}" data-chapter="${id}" aria-pressed="${isSel}">
        <b>Ch. ${esc(ch.numeral)}</b>
        <span>${esc(ch.name)}</span>
        <small>${lit ? '★ Conquered' : 'Preview'}</small>
      </button>`;
    }).join('');
    chapWrap.querySelectorAll('[data-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        tone('tick');
        focusChapterOnSpire(Number(btn.dataset.chapter));
      });
    });

    const activeCh = chaptersMeta[selectedChapter - 1] || chaptersMeta[0];
    const lit = selectedChapter <= progress.chapters;
    $('[data-chapter-note]').innerHTML = lit
      ? `<b>Chapter ${esc(activeCh.numeral)} — ${esc(activeCh.name)}</b> (${esc(activeCh.sub)}): Illuminated in gold on your 3D Spire! Drag above to orbit every stone tier.`
      : `<b>Chapter ${esc(activeCh.numeral)} — ${esc(activeCh.name)}</b> (${esc(activeCh.sub)}): Previewing locked tier — climb Tower Run 3D, raise Camp Ascent, or master Band 9 drills to ignite its golden ring.`;
  }

  // ---------- Scholar Relics Tab Rendering ----------
  function renderRelicsPanel() {
    const outfitObj = SCHOLAR_OUTFITS.find(o => o.id === previewSpec.outfit) || SCHOLAR_OUTFITS[0];
    const staffObj = RELIC_STAVES.find(s => s.id === previewSpec.staff) || RELIC_STAVES[0];
    const outfitOpen = isOutfitUnlocked(outfitObj);
    const staffOpen = isStaffUnlocked(staffObj);
    const isEquipped = previewSpec.outfit === equippedSpec.outfit && previewSpec.staff === equippedSpec.staff;

    $('[data-relic-status]').innerHTML = `
      <div>
        <strong style="color:var(--gold)">${esc(outfitObj.name)}</strong> · ${esc(staffObj.name)}
        <span style="color:var(--soft);margin-left:6px">(${esc(outfitObj.band)})</span>
      </div>
      <span class="obs3d-badge">
        ${!outfitOpen ? esc(`3D Preview · ${outfitUnlockHint(outfitObj)}`)
          : !staffOpen ? '3D Preview · Locked'
            : isEquipped ? '★ Equipped for Tower Run 3D' : 'Saved'}
      </span>
    `;

    const outfitWrap = $('[data-outfits]');
    outfitWrap.innerHTML = SCHOLAR_OUTFITS.map(o => {
      const unlocked = isOutfitUnlocked(o);
      const eq = equippedSpec.outfit === o.id;
      const prev = previewSpec.outfit === o.id;
      const cls = ['obs3d-card'];
      if (eq || prev) cls.push('is-selected');
      if (!unlocked) cls.push('is-locked');
      return `<button type="button" class="${cls.join(' ')}" data-outfit="${esc(o.id)}" aria-pressed="${prev}">
        <div class="obs3d-swatch-row">
          <b>${esc(o.name)}</b>
          <span class="obs3d-swatches" aria-hidden="true">
            <i style="background:${esc(o.cloakColor)}"></i>
            <i style="background:${esc(o.trimColor)}"></i>
            <i style="background:${esc(o.scarfColor)}"></i>
          </span>
        </div>
        <small>${esc(o.band)} · ${esc(o.desc)}</small>
        <em>${eq ? '★ Equipped' : unlocked ? 'Equip' : esc(outfitUnlockHint(o))}</em>
      </button>`;
    }).join('');
    outfitWrap.querySelectorAll('[data-outfit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.outfit;
        const outfit = SCHOLAR_OUTFITS.find(o => o.id === id);
        if (!outfit) return;
        previewSpec = { ...previewSpec, outfit: id };
        if (isOutfitUnlocked(outfit)) {
          equippedSpec = saveScholarSpec({ ...equippedSpec, outfit: id });
          tone('correct', 1);
        } else {
          tone('tick');
        }
        mountHeroModel(previewSpec);
        updateStageTag();
        renderRelicsPanel();
      });
    });

    const staffWrap = $('[data-staves]');
    staffWrap.innerHTML = RELIC_STAVES.map(s => {
      const unlocked = isStaffUnlocked(s);
      const eq = equippedSpec.staff === s.id;
      const prev = previewSpec.staff === s.id;
      const cls = ['obs3d-card'];
      if (eq || prev) cls.push('is-selected');
      if (!unlocked) cls.push('is-locked');
      return `<button type="button" class="${cls.join(' ')}" data-staff="${esc(s.id)}" aria-pressed="${prev}">
        <div class="obs3d-swatch-row">
          <b>${esc(s.name)}</b>
          <span class="obs3d-swatches" aria-hidden="true"><i style="background:${esc(s.gemColor)}"></i></span>
        </div>
        <small>${esc(s.desc)}</small>
        <em>${eq ? '★ Equipped' : unlocked ? 'Equip' : 'Preview'}</em>
      </button>`;
    }).join('');
    staffWrap.querySelectorAll('[data-staff]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.staff;
        const staff = RELIC_STAVES.find(s => s.id === id);
        if (!staff) return;
        previewSpec = { ...previewSpec, staff: id };
        if (isStaffUnlocked(staff)) {
          equippedSpec = saveScholarSpec({ ...equippedSpec, staff: id });
          tone('correct', 2);
        } else {
          tone('tick');
        }
        mountHeroModel(previewSpec);
        updateStageTag();
        renderRelicsPanel();
      });
    });

    const restoreBtn = $('[data-equip-default]');
    if (restoreBtn) restoreBtn.hidden = isEquipped;
  }

  $('[data-equip-default]').addEventListener('click', () => {
    previewSpec = { ...equippedSpec };
    tone('tick');
    mountHeroModel(previewSpec);
    updateStageTag();
    renderRelicsPanel();
  });

  // ---------- Band 9 Masterclass Tab Rendering ----------
  const drillAnswers = new Map();

  function renderMasterclassPanel() {
    progress = computeProgress();
    const total = COHESION_MASTERCLASS.length;
    const solved = solvedIds.size;
    const pct = Math.round((solved / total) * 100);
    $('[data-mc-summary]').textContent = `${solved} / ${total} Band 9 Upgrades Mastered (${pct}%)`;
    $('[data-mc-bar]').style.width = `${pct}%`;
    $('[data-mc-badge]').textContent = `${solved}/${total}`;
    $('[data-stat="masterclass"]').textContent = `${solved}/${total}`;

    const pillsWrap = $('[data-mc-pills]');
    pillsWrap.innerHTML = [
      `<button type="button" data-cat="all" aria-pressed="${activeCategory === 'all'}" class="${activeCategory === 'all' ? 'is-active' : ''}">All Themes (${solved}/${total})</button>`,
      ...COHESION_CATEGORIES.map(cat => {
        const items = masterclassByCategory(cat.id);
        const catSolved = items.filter(i => solvedIds.has(i.id)).length;
        const on = activeCategory === cat.id;
        return `<button type="button" data-cat="${esc(cat.id)}" aria-pressed="${on}" class="${on ? 'is-active' : ''}">${esc(cat.name)} (${catSolved}/${items.length})</button>`;
      }),
    ].join('');
    pillsWrap.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat;
        persistMasterclass();
        tone('tick');
        renderMasterclassPanel();
      });
    });

    const catInfo = COHESION_CATEGORIES.find(c => c.id === activeCategory);
    $('[data-mc-tip]').innerHTML = catInfo
      ? `<b>${esc(catInfo.name)} (${esc(catInfo.band)}):</b> ${esc(catInfo.tip)}`
      : '<b>Examiner Overview (Band 6.0 → 9.0):</b> Study each Band 6 → Band 9 transformation and solve the 3-choice upgrade drill below to build permanent Coherence &amp; Cohesion mastery.';

    const items = masterclassByCategory(activeCategory);
    const listWrap = $('[data-mc-list]');
    listWrap.innerHTML = items.map(item => {
      const cat = COHESION_CATEGORIES.find(c => c.id === item.category);
      const mastered = solvedIds.has(item.id);
      const attempt = drillAnswers.get(item.id);
      const filledRight = mastered || (attempt && attempt.correct);
      const promptHtml = esc(item.drill.prompt).replace(
        '________',
        filledRight
          ? `<span class="obs3d-gap is-filled">${esc(item.drill.options[item.drill.right])}</span>`
          : '<span class="obs3d-gap">________</span>',
      );
      let fbClass = 'obs3d-fb';
      let fbText = 'Pick the Band 9 cohesive device that completes the academic sentence cleanly.';
      if (attempt) {
        fbClass += attempt.correct ? ' is-good' : ' is-bad';
        fbText = attempt.correct
          ? `★ Band 9 precision! ${item.drill.explain}`
          : `Not quite — Band 9 choice is “${item.drill.options[item.drill.right]}”. ${item.drill.explain}`;
      } else if (mastered) {
        fbClass += ' is-good';
        fbText = `★ Mastered: ${item.drill.explain}`;
      }

      return `<article class="obs3d-drill" data-drill="${esc(item.id)}">
        <div class="obs3d-drill-head">
          <h3>${esc(item.linker)}</h3>
          <span class="obs3d-badge">${mastered ? '★ Mastered' : esc(cat ? cat.name : 'Band 9 Drill')}</span>
        </div>
        <div class="obs3d-pair">
          <div class="obs3d-b6"><small>Band 6 Draft</small><span>${esc(item.band6)}</span></div>
          <div class="obs3d-b9"><small>Band 9 Upgrade</small><span>${esc(item.band9)}</span></div>
        </div>
        <p class="obs3d-why"><b>Examiner Note:</b> ${esc(item.why)}</p>
        <p class="obs3d-drill-prompt">${promptHtml}</p>
        <div class="obs3d-opts" role="group" aria-label="Drill choices for ${esc(item.linker)}">
          ${item.drill.options.map((opt, idx) => {
            let optCls = '';
            if (attempt) {
              if (idx === item.drill.right) optCls = 'is-yes';
              else if (idx === attempt.picked && !attempt.correct) optCls = 'is-no';
            } else if (mastered && idx === item.drill.right) {
              optCls = 'is-yes';
            }
            return `<button type="button" class="${optCls}" data-drill-id="${esc(item.id)}" data-opt="${idx}">${String.fromCharCode(65 + idx)}. ${esc(opt)}</button>`;
          }).join('')}
        </div>
        <p class="${fbClass}" role="status">${esc(fbText)}</p>
      </article>`;
    }).join('');

    listWrap.querySelectorAll('[data-drill-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.drillId;
        const picked = Number(btn.dataset.opt);
        const item = COHESION_MASTERCLASS.find(x => x.id === id);
        if (!item) return;
        const correct = picked === item.drill.right;
        drillAnswers.set(id, { picked, correct });
        const prevChapters = progress.chapters;
        if (correct) {
          solvedIds.add(id);
          persistMasterclass();
          tone('correct', Math.min(5, solvedIds.size));
        } else {
          tone('wrong', 0);
        }
        progress = computeProgress();
        if (progress.chapters !== prevChapters && !webglFailed) {
          mountSpireModel();
        }
        renderSpirePanel();
        renderRelicsPanel();
        renderMasterclassPanel();
        const refocus = root.querySelector(`[data-drill-id="${id}"][data-opt="${picked}"]`);
        if (refocus && typeof refocus.focus === 'function') refocus.focus({ preventScroll: true });
      });
    });
  }

  function updateStageTag() {
    if (currentTab === 'relics') {
      const o = SCHOLAR_OUTFITS.find(x => x.id === previewSpec.outfit) || SCHOLAR_OUTFITS[0];
      const s = RELIC_STAVES.find(x => x.id === previewSpec.staff) || RELIC_STAVES[0];
      stageTag.textContent = `Scholar Pedestal · ${o.name} + ${s.name}`;
    } else {
      stageTag.textContent = `3D Spire of Cohesion · ${progress.chapters}/5 Conquered`;
    }
  }

  // ---------- Tab Switching & Public QA Helpers ----------
  function selectTab(tabName) {
    const next = ['spire', 'relics', 'masterclass'].includes(tabName) ? tabName : 'spire';
    currentTab = next;

    root.querySelectorAll('[data-tab]').forEach(btn => {
      const on = btn.dataset.tab === next;
      btn.setAttribute('aria-selected', String(on));
      btn.classList.toggle('is-active', on);
    });
    root.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== next;
    });

    const show3d = next === 'spire' || next === 'relics';
    stageWrap.hidden = !show3d;
    if (spireStage) spireStage.visible = next === 'spire';
    if (relicStage) relicStage.visible = next === 'relics';

    if (show3d) {
      resetOrbitForTab(next);
      updateStageTag();
      resizeRenderer();
    }
    if (next === 'spire') renderSpirePanel();
    else if (next === 'relics') renderRelicsPanel();
    else renderMasterclassPanel();
    return currentTab;
  }

  function previewScholar(spec = {}) {
    const nextOutfit = SCHOLAR_OUTFITS.some(o => o.id === spec.outfit) ? spec.outfit : previewSpec.outfit;
    const nextStaff = RELIC_STAVES.some(s => s.id === spec.staff) ? spec.staff : previewSpec.staff;
    previewSpec = { outfit: nextOutfit, staff: nextStaff };
    const oObj = SCHOLAR_OUTFITS.find(o => o.id === nextOutfit);
    const sObj = RELIC_STAVES.find(s => s.id === nextStaff);
    if (oObj && isOutfitUnlocked(oObj) && sObj && isStaffUnlocked(sObj)) {
      equippedSpec = saveScholarSpec(previewSpec);
    }
    mountHeroModel(previewSpec);
    if (currentTab !== 'relics') selectTab('relics');
    else {
      updateStageTag();
      renderRelicsPanel();
    }
    return { preview: { ...previewSpec }, equipped: { ...equippedSpec } };
  }

  root.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      tone('tick');
      selectTab(btn.dataset.tab);
    });
  });
  root.querySelectorAll('[data-jump-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      tone('tick');
      selectTab(btn.dataset.jumpTab);
    });
  });
  root.querySelectorAll('[data-launch-run]').forEach(btn => {
    btn.addEventListener('click', () => close('run'));
  });
  $('[data-close]').addEventListener('click', () => close('back'));
  root.addEventListener('click', e => { if (e.target === root) close('back'); });

  // ---------- Keyboard Handling (Escape closes cleanly) ----------
  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close('back');
    }
  }
  window.addEventListener('keydown', onKeyDown, true);

  // ---------- 3D Render Loop ----------
  let done = false;
  let raf = 0;
  let lastTs = 0;
  let elapsed = 0;

  function tick3D(ts) {
    if (done) return;
    raf = requestAnimationFrame(tick3D);
    if (!lastTs) { lastTs = ts; return; }
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (webglFailed || !renderer || currentTab === 'masterclass' || document.hidden) return;

    const motionOn = !prefersReduced();
    elapsed += dt;

    if (!orbit.dragging) {
      if (orbit.targetAz !== null) {
        orbit.azimuth += (orbit.targetAz - orbit.azimuth) * Math.min(1, dt * 6);
        if (Math.abs(orbit.targetAz - orbit.azimuth) < 0.008) orbit.targetAz = null;
      } else if (Math.abs(orbit.velAz) > 0.01) {
        orbit.azimuth += orbit.velAz * dt;
        orbit.velAz *= Math.max(0, 1 - 4.8 * dt);
      } else if (motionOn) {
        orbit.azimuth += (currentTab === 'relics' ? 0.34 : 0.24) * dt;
      }
      if (orbit.targetElev !== null) {
        orbit.elevation += (orbit.targetElev - orbit.elevation) * Math.min(1, dt * 6);
        if (Math.abs(orbit.targetElev - orbit.elevation) < 0.005) orbit.targetElev = null;
      }
    }
    orbit.curYOffset += (orbit.targetYOffset - orbit.curYOffset) * Math.min(1, dt * 5.5);

    if (starfield) starfield.update(motionOn ? elapsed : 0);

    if (currentTab === 'spire') {
      if (spireDiorama && typeof spireDiorama.update === 'function') {
        try { spireDiorama.update(motionOn ? elapsed : 0); } catch (_) {}
      }
      const fovRad = (camera.fov * Math.PI) / 180;
      const halfH = Math.max(2.2, (spireBounds.maxY - spireBounds.minY) * 0.5);
      const dist = Math.max(7.2, (halfH / Math.tan(fovRad * 0.5)) * 1.32);
      const lookY = spireBounds.centerY + orbit.curYOffset;
      const cosE = Math.cos(orbit.elevation);
      camera.position.set(
        Math.sin(orbit.azimuth) * dist * cosE,
        lookY + Math.sin(orbit.elevation) * dist * 0.72,
        Math.cos(orbit.azimuth) * dist * cosE,
      );
      camera.lookAt(0, lookY, 0);
    } else if (currentTab === 'relics') {
      if (pedestal) pedestal.update(elapsed, dt, motionOn);
      if (heroObj && typeof heroObj.pose === 'function') {
        try {
          heroObj.pose(motionOn ? elapsed : 0, {
            mode: 'idle',
            time: elapsed,
            dt,
            speed: 0,
            reducedMotion: !motionOn,
          });
        } catch (_) {}
      }
      const fovRad = (camera.fov * Math.PI) / 180;
      const halfH = Math.max(1.25, (heroBounds.maxY + 0.42) * 0.5);
      const dist = Math.max(4.6, (halfH / Math.tan(fovRad * 0.5)) * 1.28);
      const lookY = (heroBounds.maxY - 0.36) * 0.5;
      const cosE = Math.cos(orbit.elevation);
      camera.position.set(
        Math.sin(orbit.azimuth) * dist * cosE,
        lookY + Math.sin(orbit.elevation) * dist * 0.65,
        Math.cos(orbit.azimuth) * dist * cosE,
      );
      camera.lookAt(0, lookY, 0);
    }

    renderer.render(scene, camera);
  }

  // ---------- Clean Disposal & Close ----------
  function close(reason = 'back') {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', resizeRenderer);
    if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }

    if (spireDiorama) {
      if (typeof spireDiorama.dispose === 'function') spireDiorama.dispose();
      else if (spireDiorama.group) disposeObjectTree(spireDiorama.group);
      spireDiorama = null;
    }
    if (heroObj) {
      if (typeof heroObj.dispose === 'function') heroObj.dispose();
      else if (heroObj.root) disposeObjectTree(heroObj.root);
      heroObj = null;
    }
    if (pedestal) { pedestal.dispose(); pedestal = null; }
    if (starfield) { starfield.dispose(); starfield = null; }
    if (renderer) {
      try { renderer.dispose(); } catch (_) {}
      renderer = null;
    }

    root.remove();
    if (!hadRunOpen) document.body.classList.remove('run-open');
    if (app && !prevAppInert) app.inert = false;

    active = null;
    delete window.__observatory;

    if (typeof onBack === 'function') {
      onBack(reason);
    } else {
      if (host && typeof host.closed === 'function') host.closed();
      if (reason === 'run' && host && typeof host.openRun === 'function') host.openRun();
      else if (backTo && typeof backTo.focus === 'function') backTo.focus({ preventScroll: true });
    }
  }

  // ---------- Startup ----------
  init3D();
  renderSpirePanel();
  renderRelicsPanel();
  renderMasterclassPanel();
  selectTab(currentTab);
  lastTs = performance.now();
  raf = requestAnimationFrame(tick3D);

  const closeBtn = $('[data-close]');
  if (closeBtn) closeBtn.focus({ preventScroll: true });

  active = { selectTab, previewScholar, close };
  window.__observatory = active;
  return active;
}
