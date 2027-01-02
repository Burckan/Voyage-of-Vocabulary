// Tower Run: the 3D world. Everything is drawn from code (no model or picture files), in one low-poly night style.
// The road is a staircase that winds round a giant tower. `s` is the distance along it, `lat` the distance to the
// right of its middle, `h` the height above it. Because the staircase is a perfect helix, one segment can be reused
// for ever: only its angle and height change.
import * as T from './three.js';
import { buildScholarHero, readScholarSpec, buildCohesionSentinel, buildUpdraftPad } from './models3d.js';
import {
  applyFilmicRenderer, createGothicTextures, createPbrMaterial, createHdriSky, createPostPipeline,
  bakeVertexAO, createContactShadow, createReflectiveFloorShader,
  createVolumetricShaft, createBloomHalo, createWindBannerShader, createFireflyField, createDampedCameraRig,
} from './visuals3d.js';

export const LANES = [-3.3, 0, 3.3];
export const GAP = 12;                     // length of the missing piece of stairs after each gate
export const LANE_COLORS = ['#4cc9ff', '#ffd166', '#c79bff'];
const R = 90, SEG = 12, STEPS = 10, STEP = SEG / STEPS, SLOPE = 0.16, RISE = STEP * SLOPE, HALF = 5.3;
const VISIBLE = 12, TAU = Math.PI * 2;

export const groundY = s => s * SLOPE + RISE * 0.6;
const at = (s, lat, y) => { const a = s / R, r = R + lat; return [r * Math.cos(a), y, -r * Math.sin(a)]; };
function position(target, s, lat, y) {
  const a = s / R, r = R + lat;
  return target.set(r * Math.cos(a), y, -r * Math.sin(a));
}
export function place(obj, s, lat = 0, h = 0) {
  position(obj.position, s, lat, s * SLOPE + h);
  obj.rotation.y = s / R;
}
const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rgb = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---------- the sky and light of the five chapters: dusk, night, aurora, deep space, sunrise ----------
const MOODS = [
  { top: '#141a45', mid: '#5a3d7c', low: '#f0916a', fog: '#5b4577', sky: '#b9a6e8', ground: '#4a3550', sun: '#ffc09a', power: 1.9, stars: 0.35, aurora: 0, cloth: '#e4574c' },
  { top: '#040a1f', mid: '#143063', low: '#4389c4', fog: '#1b3a68', sky: '#9cc4ff', ground: '#22304f', sun: '#cfe2ff', power: 1.8, stars: 0.9, aurora: 0, cloth: '#2f8fd8' },
  { top: '#03131d', mid: '#0b4150', low: '#5fd3ac', fog: '#145058', sky: '#a8f0dc', ground: '#173a3f', sun: '#d6fff0', power: 1.8, stars: 0.8, aurora: 1, cloth: '#1fa98a' },
  { top: '#0a0524', mid: '#37206e', low: '#b277ea', fog: '#3a2768', sky: '#d0b5ff', ground: '#2c1d4c', sun: '#ecdcff', power: 1.8, stars: 1, aurora: 0.35, cloth: '#8b5cf6' },
  { top: '#2b4d94', mid: '#e79a78', low: '#ffe3a3', fog: '#d99b80', sky: '#ffe6c4', ground: '#7d5560', sun: '#fff0c8', power: 2.6, stars: 0.05, aurora: 0, cloth: '#e0a21c' },
];

// ---------- small geometry kit: coloured quads, plus a glow colour for windows and lamplight ----------
class Shape {
  constructor() { this.p = []; this.c = []; this.g = []; }
  quad(a, b, c, d, color, glow = [0, 0, 0]) {
    const per = Array.isArray(glow[0]);
    [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]].forEach(([v, i]) => { this.p.push(...v); this.c.push(...color); this.g.push(...(per ? glow[i] : glow)); });
  }
  // A bar that follows the staircase: from s0 to s1, lat0 to lat1; heights are above the slope, or fixed when `flat`.
  bar(s0, s1, l0, l1, h0, h1, color, { glow, light, flat = false, faces = 'tfblr' } = {}) {
    const y = (s, h) => (flat ? s0 : s) * SLOPE + h;
    const v = (s, l, h) => at(s, l, y(s, h));
    const lit = (s, l, h) => light ? mul3(color, light(s, l, y(s, h) - s * SLOPE)) : (glow || [0, 0, 0]);
    const face = (list, k) => this.quad(...list.map(q => v(...q)), mul(color, k), list.map(q => lit(...q)));
    if (faces.includes('t')) face([[s0, l0, h1], [s0, l1, h1], [s1, l1, h1], [s1, l0, h1]], 1);
    if (faces.includes('f')) face([[s0, l0, h0], [s0, l1, h0], [s0, l1, h1], [s0, l0, h1]], 0.92);
    if (faces.includes('b')) face([[s1, l1, h0], [s1, l0, h0], [s1, l0, h1], [s1, l1, h1]], 0.9);
    if (faces.includes('r')) face([[s0, l1, h0], [s1, l1, h0], [s1, l1, h1], [s0, l1, h1]], 0.95);
    if (faces.includes('l')) face([[s1, l0, h0], [s0, l0, h0], [s0, l0, h1], [s1, l0, h1]], 0.95);
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('glow', new T.Float32BufferAttribute(this.g, 3));
    g.computeVertexNormals();
    return g;
  }
}
const mul3 = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

// Lamplight is painted into the stones once, so a phone never has to calculate dozens of lamps.
const WARM = rgb('#ffb15c');
const LAMPS = [[6, HALF + 0.25, 3.0], [0, -HALF - 0.1, 4.1], [12, -HALF - 0.1, 4.1], [-6, HALF + 0.25, 3.0], [18, HALF + 0.25, 3.0]];
function lampLight(s, l, h) {
  let k = 0;
  for (const [ls, ll, lh] of LAMPS) { const d = (s - ls) ** 2 + (l - ll) ** 2 + (h - lh) ** 2; k += 1 / (1 + d * 0.13); }
  return mul(WARM, Math.min(1.5, k * k * 3));
}

function stoneMaterial(textures, kind = 'ashlar', extra = {}) {
  const m = createPbrMaterial(T, textures, kind, { vertexColors: true, ...extra });
  m.customProgramCacheKey = () => 'world-pbr-glow-v1';
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  return m;
}

function gateMasonry(geometry) {
  const { position: p, normal: n } = geometry.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getY(i)) > 0.7) { uv[i * 2] = x / 3; uv[i * 2 + 1] = z / 3; }
    else if (Math.abs(n.getX(i)) > 0.7) { uv[i * 2] = z / 3; uv[i * 2 + 1] = y / 3; }
    else { uv[i * 2] = x / 3; uv[i * 2 + 1] = y / 3; }
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  return bakeVertexAO(geometry);
}

const STONE = rgb('#93a0c4'), STONE_DARK = rgb('#5d6b95'), WALL = rgb('#7887b2'), TRIM = rgb('#c3cce6'), WOOD = rgb('#5a4338'), GOLD = rgb('#e6b54a');

// 31.12.2026: unwrap the helix before instancing. Each obsidian block spans
// one tread and one paving stone, while the wall courses run up the tower.
function masonry(geometry, paving = false) {
  const { position: p, normal: n } = geometry.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), across = Math.hypot(x, z) - R, along = Math.atan2(-z, x) * R;
    if (paving) {
      uv[i * 2] = (across + HALF) * 1.5 / HALF;
      uv[i * 2 + 1] = along / (STEP * 2);
    } else {
      uv[i * 2] = (Math.abs(n.getX(i)) > 0.7 ? along : across) / 6;
      uv[i * 2 + 1] = (Math.abs(n.getY(i)) > 0.7 ? along : p.getY(i)) / 4;
    }
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  return bakeVertexAO(geometry, { min: paving ? 0.83 : 0.62, floorY: -0.6, height: paving ? 3 : 8 });
}

function treadSheen() {
  const mat = createReflectiveFloorShader(T, { baseColor: '#192849', opacity: 0.32, reflectivity: 0.69 });
  // The kit's floor is a single mesh. Use the tread instances for both the
  // world transform and the seams so the reflection never spans a missing stair.
  mat.vertexShader = `
    varying vec3 vWorld, vLocal, vUp;
    #include <fog_pars_vertex>
    void main() {
      mat4 placement = modelMatrix * instanceMatrix;
      vec4 world = placement * vec4(position, 1.0);
      vWorld = world.xyz;
      vLocal = vec3(uv.x * 2.0 - 0.5, 0.0, uv.y * 2.0 - 0.5) * 1.25;
      vUp = mat3(placement) * normal;
      vec4 mvPosition = viewMatrix * world;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
  return mat;
}

function stepInto(g, treads, i, l0, l1, cuts) {
  const s0 = i * STEP, s1 = s0 + STEP, top = RISE * (i + 1) - s0 * SLOPE;
  const w = (l1 - l0) / cuts;
  for (let k = 0; k < cuts; k++) {
    const a = l0 + k * w, b = a + w;
    const c = mul(STONE, 0.86 + rand(i * 7 + k * 3.3) * 0.2);
    const o = { light: lampLight, flat: true };
    treads.bar(s0, s1, a, b, top - 0.5, top, c, { ...o, faces: 't' });
    g.bar(s0, s1, a, b, top - 0.5, top, mul(c, 0.55), { ...o, faces: 'f' });
    g.bar(s0 - 0.05, s0 + 0.09, a, b, top - 0.03, top + 0.025, TRIM, { ...o, faces: 'tf' });
  }
}

function roadGeometry() {
  const g = new Shape(), treads = new Shape();
  for (let i = 0; i < STEPS; i++) stepInto(g, treads, i, -HALF, HALF, 6);
  g.bar(0, SEG, HALF - 0.02, HALF, -1.6, 0.2, STONE_DARK, { faces: 'r' });
  // Outer wall: coping, balusters, and one lamp post per segment.
  for (let i = 0; i < 4; i++) {
    const s = i * 3;
    g.bar(s, s + 3, HALF, HALF + 0.5, 0.82, 1.06, TRIM, { light: lampLight });
    g.bar(s, s + 3, HALF, HALF + 0.5, 0, 0.24, STONE_DARK, { light: lampLight, faces: 'tlr' });
    for (let k = 0; k < 4; k++) g.bar(s + 0.2 + k * 0.75, s + 0.5 + k * 0.75, HALF + 0.12, HALF + 0.38, 0.2, 0.86, STONE, { light: lampLight, faces: 'flr' });
  }
  g.bar(5.6, 6.4, HALF - 0.12, HALF + 0.62, 0, 1.5, STONE, { light: lampLight });
  g.bar(5.9, 6.1, HALF + 0.15, HALF + 0.35, 1.5, 2.6, WOOD);
  g.bar(5.72, 6.28, HALF - 0.03, HALF + 0.53, 2.6, 3.3, [0, 0, 0], { glow: mul(WARM, 1.5) });
  g.bar(5.62, 6.38, HALF - 0.13, HALF + 0.63, 3.3, 3.45, GOLD);
  g.bar(5.62, 6.38, HALF - 0.13, HALF + 0.63, 2.5, 2.6, GOLD);
  return { stonework: masonry(g.build()), treads: masonry(treads.build(), true) };
}

function wallGeometry(seed) {
  const g = new Shape();
  const L = -HALF - 0.05;
  g.bar(-0.1, SEG + 0.1, L - 0.6, L - 0.3, -14, 46, mul(STONE_DARK, 0.6), { faces: 'r' });
  for (let row = 0; row < 27; row++) {
    const h0 = -13 + row * 2.2, off = row % 2 ? 1.5 : 0;
    for (let k = -1; k < 4; k++) {
      const s0 = Math.max(0, k * 3 + off), s1 = Math.min(SEG, k * 3 + 3 + off);
      if (s1 <= s0) continue;
      const n = rand(row * 13 + k * 5 + seed * 101), c = mul(WALL, 0.72 + n * 0.36), d = L - n * 0.16;
      const mid = (s0 + s1) / 2;
      [[s0 + 0.04, mid], [mid, s1 - 0.04]].forEach(([a, b]) => g.bar(a, b, d - 0.3, d, h0 + 0.05, h0 + 2.15, c, { light: lampLight, faces: 'r' }));
      g.bar(s0 + 0.04, s1 - 0.04, d - 0.3, d, h0 + 0.05, h0 + 2.15, mul(c, 0.8), { faces: 't' });
    }
  }
  // 29.12.2026: a recessed pair of lancets, leaded jewels and a rose window.
  // Bake the tracery into each instanced wall, including the stained glass glow.
  const glass = ['#ffa256', '#f45b67', '#fbc969', '#ce6691', '#65aede'].map(rgb);
  const pane = (base, k) => {
    const v = (x, y, depth) => at(6 + x, L + depth, 6 * SLOPE + base + y);
    const face = (a, b, c, d, depth, color, glow) => g.quad(v(...a, depth), v(...b, depth), v(...c, depth), v(...d, depth), color, glow);
    const dark = mul(STONE_DARK, 0.24), black = [0, 0, 0];
    const arch = (x, y, w, h, border, depth, color) => {
      for (const side of [-1, 1]) {
        const point = (i, size) => {
          const t = i / 8;
          return [x + side * (w + size) * (1 - t * t), y + (h + size) * t];
        };
        for (let i = 0; i < 8; i++) {
          const a = side === 1 ? i : i + 1, b = side === 1 ? i + 1 : i;
          const p0 = point(a, 0), p1 = point(b, 0), q0 = point(a, border), q1 = point(b, border);
          face(p0, q0, q1, p1, depth, mul(color, 1 - (i % 2) * 0.13));
          g.quad(v(...p0, depth), v(...p1, depth), v(...p1, 0.02), v(...p0, 0.02), mul(color, 0.55));
          face([x, p0[1]], p0, p1, [x, p1[1]], 0.057, dark);
        }
      }
    };
    arch(0, 3.28, 1.64, 2.14, 0.31, 0.33, TRIM);
    arch(0, 3.28, 1.56, 2.02, 0.079, 0.364, GOLD);
    face([-1.67, 0], [1.67, 0], [1.67, 3.29], [-1.67, 3.29], 0.055, dark);
    for (const side of [-1, 1]) {
      const x = side * 0.771;
      arch(x, 2.83, 0.62, 0.916, 0.11, 0.216, STONE);
      for (let j = 0; j < 5; j++) {
        const y = 0.116 + j * 0.542;
        for (let i = -1; i <= 1; i++) {
          const a = x + i * 0.395, tint = glass[(j + (i ? seed : 0) + (side + 1)) % glass.length];
          face([a - 0.176, y], [a + 0.176, y], [a + 0.176, y + 0.49], [a - 0.176, y + 0.49], 0.128, black, mul(i ? tint : WARM, k * (i ? 1.03 : 1.61)));
        }
        if (j % 2 === 1) face([x, y - 0.125], [x + 0.284, y + 0.245], [x, y + 0.615], [x - 0.284, y + 0.245], 0.152, black, mul(glass[1], k));
      }
      face([x - 0.562, 2.86], [x + 0.562, 2.86], [x, 3.65], [x, 3.65], 0.119, black, mul(WARM, k * 1.32));
      const s = 6 + side * 1.788;
      g.bar(s - 0.174, s + 0.174, L, L + 0.34, base - 0.15 - side * 0.286, base + 3.31 - side * 0.286, TRIM, { light: lampLight });
    }
    for (let i = 0; i < 10; i++) {
      const p = (j, r) => [Math.cos(j * Math.PI / 5) * r, 4.047 + Math.sin(j * Math.PI / 5) * r];
      face(p(i, 0.474), p(i, 0.577), p(i + 1, 0.577), p(i + 1, 0.474), 0.274, GOLD);
      face(p(i, 0.065), p(i + 0.09, 0.453), p(i + 0.91, 0.453), p(i + 1, 0.065), 0.175, black, mul(glass[i % 2 ? 1 : 2], k * 1.46));
    }
    g.bar(5.91, 6.09, L, L + 0.249, base, base + 3.01, STONE, { light: lampLight });
    g.bar(3.85, 8.15, L, L + 0.57, base - 0.45 + 2.15 * SLOPE, base + 2.15 * SLOPE, TRIM, { light: lampLight, flat: true });
  };
  pane(2.05, 1.05); pane(16.3, 0.74); pane(29, 0.55);
  // Buttress with a wall lamp at each joint.
  for (const [a, b, d] of [[-0.75, 0.75, 0.42], [-0.45, 0.45, 0.72]]) g.bar(a, b, L - 0.3, L + d, -14, d > 0.5 ? 13 : 46, mul(WALL, 1.05), { light: lampLight, faces: 'rfbt' });
  g.bar(-0.95, 0.95, L - 0.3, L + 0.9, 0, 0.9, TRIM, { light: lampLight });
  g.bar(-0.25, 0.25, L + 0.7, L + 1.2, 3.7, 4.5, [0, 0, 0], { glow: mul(WARM, 1.5) });
  g.bar(-0.33, 0.33, L + 0.62, L + 1.28, 4.5, 4.65, GOLD);
  g.bar(0, SEG, L - 0.2, L + 0.3, 14.2, 14.9, TRIM, { faces: 'rtf' });
  g.bar(0, SEG, L - 0.2, L + 0.3, 26.8, 27.4, TRIM, { faces: 'rtf' });
  g.bar(0, SEG, L - 0.1, L + 0.12, 0.1, 0.7, STONE_DARK, { light: lampLight, faces: 'rt' });
  return g.build();
}

// Sculpted flying buttresses. A pair of projecting ribs and a gold coping
// descend from the tower to each freestanding pinnacle beyond the parapet.
function ribGeometry() {
  const g = new Shape(), n = 16;
  const span = t => -HALF - 0.13 + (HALF * 2 + 1.59) * t;
  const arch = t => 8.36 + 5.86 * Math.sqrt(1 - t * t);
  const course = (half, offset, depth, color, glow) => {
    for (let i = 0; i < n; i++) {
      const v = (j, z, top) => at(z, span(j / n), arch(j / n) + offset + top * depth);
      const a = i, b = i + 1, c = mul(color, 1 - (i % 2) * 0.105);
      g.quad(v(a, -half, 0), v(b, -half, 0), v(b, -half, 1), v(a, -half, 1), c, glow);
      g.quad(v(b, half, 0), v(a, half, 0), v(a, half, 1), v(b, half, 1), c, glow);
      g.quad(v(a, half, 0), v(b, half, 0), v(b, -half, 0), v(a, -half, 0), mul(c, 0.6), glow);
      g.quad(v(a, -half, 1), v(b, -half, 1), v(b, half, 1), v(a, half, 1), c);
    }
  };
  course(0.56, 0, 1.03, STONE);
  course(0.76, -0.15, 0.24, TRIM, mul(WARM, 0.102));
  course(0.64, 0.19, 0.093, GOLD, mul(WARM, 0.35));
  course(0.74, 0.964, 0.221, TRIM);
  const pillar = (width, low, high, color, glow) => {
    const x = HALF + 1.24;
    g.bar(-width, width, x - width, x + width, low + width * SLOPE, high + width * SLOPE, color, { glow, flat: true });
  };
  pillar(0.94, -13, 1.25, STONE_DARK);
  pillar(0.677, 1.24, 9.82, WALL);
  pillar(0.834, 1.24, 1.72, TRIM);
  pillar(0.873, 8.13, 8.65, TRIM);
  pillar(0.816, 9.56, 9.81, GOLD);
  pillar(0.571, 9.81, 10.79, [0, 0, 0], mul(WARM, 1.31));
  pillar(0.731, 10.74, 10.91, GOLD);
  for (let i = 0; i < 4; i++) {
    const v = j => at(Math.sin(j * Math.PI / 2) * 1.14, HALF + 1.24 + Math.cos(j * Math.PI / 2) * 1.14, 10.91);
    const tip = at(0, HALF + 1.24, 13.87);
    g.quad(v(i + 1), v(i), tip, tip, i % 2 ? STONE_DARK : WALL);
  }
  return g.build();
}

function clothGeometry() {
  const g = new Shape(), L = -HALF + 0.35, white = [1, 1, 1];
  for (let j = 0; j < 6; j++) {
    const h1 = 12.4 - j * 1.05, h0 = h1 - 1.05, b1 = L + Math.sin(j * 0.9) * 0.12, b0 = L + Math.sin((j + 1) * 0.9) * 0.12;
    const v = (s, l, h) => at(s, l, s * SLOPE + h), k = 1 - j * 0.07;
    const [m0, m1] = [-0.62, 0.62];
    if (j < 5) g.quad(v(m0, b0, h0), v(m1, b0, h0), v(m1, b1, h1), v(m0, b1, h1), mul(white, k), mul(white, 0.05));
    else { g.quad(v(m0, b0, h0 - 0.2), v(0, b0, h0 + 0.7), v(0, b1, h1), v(m0, b1, h1), mul(white, k)); g.quad(v(0, b0, h0 + 0.7), v(m1, b0, h0 - 0.2), v(m1, b1, h1), v(0, b1, h1), mul(white, k)); }
  }
  return g.build();
}

function slabGeometry() {
  const g = new Shape(), w = (HALF * 2) / 3, cut = { light: () => mul(WARM, 0.55), flat: true };
  g.bar(0.03, STEP - 0.03, -w / 2 + 0.04, w / 2 - 0.04, -0.5, 0, STONE, { ...cut, faces: 'tfblr' });
  g.bar(-0.05, 0.09, -w / 2 + 0.04, w / 2 - 0.04, -0.03, 0.025, TRIM, { ...cut, faces: 'tf' });
  return g.build();
}

// ---------- gates ----------
function veilMaterial(color) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new T.Color(color) }, uPower: { value: 0.6 }, uAlpha: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uAlpha; uniform vec3 uColor;
      void main(){
        float edge = smoothstep(0.5, 0.12, abs(vUv.x - 0.5));
        float rim = 1.0 - smoothstep(0.0, 0.16, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y + 0.1, 1.0 - vUv.y)));
        float w = sin(vUv.y * 22.0 - uTime * 3.4 + sin(vUv.x * 9.0 + uTime) * 1.3) * 0.5 + 0.5;
        float body = (0.16 + 0.34 * pow(w, 3.0)) * mix(0.55, 1.0, 1.0 - vUv.y) * (0.5 + 0.5 * edge);
        gl_FragColor = vec4(uColor * (body + rim * 0.75) * uPower * uAlpha, 1.0);
      }`,
  });
}
function signTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 400;
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return { cv, tex };
}
function drawSign({ cv, tex }, text, color) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#0c1531'; c.strokeStyle = color; c.lineWidth = 16;
  c.beginPath(); c.roundRect(12, 12, W - 24, H - 24, 60); c.fill(); c.stroke();
  const font = px => `700 ${px}px Fraunces, "Iowan Old Style", Georgia, serif`;
  const words = text.split(' ');
  let lines = [text], px = 176;
  const widest = list => Math.max(...list.map(l => c.measureText(l).width));
  c.font = font(px);
  if (widest(lines) > W - 110 && words.length > 1) {
    let best = null;
    for (let i = 1; i < words.length; i++) { const l = [words.slice(0, i).join(' '), words.slice(i).join(' ')]; const w = widest(l); if (!best || w < best.w) best = { l, w }; }
    lines = best.l; px = 146;
  }
  c.font = font(px);
  while (widest(lines) > W - 110 && px > 60) { px -= 4; c.font = font(px); }
  c.fillStyle = '#fff8e6'; c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach((l, i) => c.fillText(l, W / 2, H / 2 + 6 + (i - (lines.length - 1) / 2) * px * 1.08));
  tex.needsUpdate = true;
}
function buildGates(renderer, textures) {
  const group = new T.Group(), frame = new Shape(), lanes = [];
  const box = (x0, x1, y0, y1, z0, z1, c, glow = [0, 0, 0]) => {
    const v = (x, y, z) => [x, y, z];
    frame.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), c, glow);
    frame.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), c, glow);
    frame.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), mul(c, 0.8), glow);
    frame.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), mul(c, 0.8), glow);
    frame.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), mul(c, 1.1), glow);
  };
  for (const x of [-4.95, -1.65, 1.65, 4.95]) {
    box(x - 0.27, x + 0.27, -1, 4.5, -0.3, 0.3, TRIM); box(x - 0.42, x + 0.42, -1, 0.75, -0.45, 0.45, STONE); box(x - 0.42, x + 0.42, 4.3, 4.65, -0.45, 0.45, GOLD);
    box(x - 0.13, x + 0.13, 6.5, 7.1, -0.13, 0.13, GOLD);
  }
  box(-5.35, 5.35, 4.65, 5.0, -0.4, 0.4, TRIM); box(-5.2, 5.2, 6.35, 6.55, -0.3, 0.3, TRIM);
  const stone = new T.Mesh(gateMasonry(frame.build()), stoneMaterial(textures, 'ashlar', { normalScale: 1.0, envMapIntensity: 0.82 }));
  stone.castShadow = stone.receiveShadow = true;
  group.add(stone);
  const archGeo = (() => {
    const pos = [], norm = [], uv = [], idx = [];
    const addBox = (x, y, z, w, h, d) => {
      const b = new T.BoxGeometry(w, h, d);
      b.translate(x, y, z);
      const base = pos.length / 3, pa = b.attributes.position, na = b.attributes.normal, ua = b.attributes.uv, ia = b.index;
      const uScale = Math.max(1, Math.round(Math.max(w, h, d) / 0.75));
      for (let i = 0; i < pa.count; i++) {
        pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
        norm.push(na.getX(i), na.getY(i), na.getZ(i));
        uv.push(ua.getX(i) * uScale, ua.getY(i));
      }
      for (let i = 0; i < ia.count; i++) idx.push(base + ia.getX(i));
      b.dispose();
    };
    // Inner glowing jambs, portal header, keystone, and threshold framing each lane opening cleanly.
    addBox(-1.34, 0.175, 0.02, 0.14, 3.55, 0.68);
    addBox(1.34, 0.175, 0.02, 0.14, 3.55, 0.68);
    addBox(0, 2.47, 0.04, 2.84, 0.3, 0.86);
    addBox(0, 2.52, 0.14, 0.54, 0.22, 0.72);
    addBox(0, -2.28, 0.02, 2.46, 0.1, 0.54);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  LANES.forEach((x, i) => {
    const veil = new T.Mesh(new T.PlaneGeometry(2.76, 4.4), veilMaterial(LANE_COLORS[i]));
    veil.position.set(x, 2.35, 0); group.add(veil);
    const arch = new T.Mesh(archGeo, createPbrMaterial(T, textures, 'goldTrim', {
      color: '#d8e2fa', emissive: LANE_COLORS[i], emissiveIntensity: 0.14,
      metalness: 0.56, roughness: 0.44, normalScale: 0.85, envMapIntensity: 1.35,
    }));
    arch.castShadow = arch.receiveShadow = true;
    arch.position.set(x, 2.35, 0); group.add(arch);
    const sign = signTexture();
    sign.tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const board = new T.Mesh(new T.PlaneGeometry(3.2, 1.25), new T.MeshBasicMaterial({ map: sign.tex, transparent: true, fog: false, toneMapped: false }));
    board.position.set(x, 5.68, 0.42); group.add(board);
    const halo = createBloomHalo(T, textures.bloomHalo, { color: LANE_COLORS[i], size: 4.8, opacity: 0.32 });
    halo.position.set(x, 5.68, 0); halo.scale.y = 0.63; group.add(halo);
    // Paint the lettering after the additive light so choices keep their contrast.
    board.renderOrder = 4;
    lanes.push({ veil, arch, archColor: new T.Color(LANE_COLORS[i]), board, halo, sign, pick: 0, wantPick: 0, warmMix: 1, x });
  });
  group.visible = false;
  return { group, lanes };
}

// ---------- particles, halos ----------
const DOT = `float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2);`;
class Sparks {
  constructor(max) {
    this.max = max; this.i = 0; this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.g = new Float32Array(max);
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.base = new Float32Array(max);
    const geo = new T.BufferGeometry();
    for (const [n, a, k] of [['position', this.pos, 3], ['color', this.col, 3], ['size', this.size, 1]]) geo.setAttribute(n, new T.BufferAttribute(a, k).setUsage(T.DynamicDrawUsage));
    this.uScale = { value: 400 };
    this.points = new T.Points(geo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uScale: this.uScale },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale; void main(){ vC = color; vec4 m = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(140.0, size * uScale / -m.z); }',
      fragmentShader: `varying vec3 vC; void main(){ ${DOT} gl_FragColor = vec4(vC * a, 1.0); }`,
    }));
    this.points.frustumCulled = false;
  }
  add(p, v, color, size, span, gravity = 0) {
    const i = this.i; this.i = (i + 1) % this.max;
    p.toArray(this.pos, i * 3); v.toArray(this.v, i * 3); color.toArray(this.col, i * 3);
    this.base[i] = size; this.life[i] = this.span[i] = span; this.g[i] = gravity;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt; this.v[i * 3 + 1] -= this.g[i] * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.v[i * 3 + k] * dt;
      this.size[i] = this.base[i] * Math.max(0, this.life[i] / this.span[i]);
    }
    const attrs = this.points.geometry.attributes;
    attrs.position.needsUpdate = attrs.color.needsUpdate = attrs.size.needsUpdate = true;
  }
}

function skyMaterial() {
  const u = {}; ['uTop', 'uMid', 'uLow', 'uSun'].forEach(k => { u[k] = { value: new T.Color() }; });
  Object.assign(u, { uStars: { value: 0 }, uAurora: { value: 0 }, uTime: { value: 0 }, uMoon: { value: new T.Vector3(0.42, 0.3, -0.85).normalize() } });
  return new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop,uMid,uLow,uSun,uMoon; uniform float uStars,uAurora,uTime;
      float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1,0.7,0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vD); float h = d.y;
        vec3 c = mix(uLow, uMid, smoothstep(-0.12, 0.26, h)); c = mix(c, uTop, smoothstep(0.16, 0.72, h));
        vec3 g = floor(d * 95.0); float r = hash(g); vec3 f = fract(d * 95.0) - 0.5;
        float tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
        c += vec3(0.95,0.97,1.0) * step(0.985, r) * smoothstep(0.34, 0.0, length(f)) * uStars * tw * smoothstep(0.02, 0.35, h) * 1.6;
        float m = dot(d, uMoon);
        c += uSun * (smoothstep(0.9968, 0.9976, m) * 1.05 + pow(max(m, 0.0), 220.0) * 0.4 + pow(max(m, 0.0), 14.0) * 0.16);
        float a = atan(d.x, -d.z), band = sin(a * 5.0 + sin(a * 11.0 + uTime * 0.25) * 0.7 + uTime * 0.12);
        float cur = exp(-pow((h - 0.34 - band * 0.07) * 7.0, 2.0)) * (0.6 + 0.4 * sin(a * 46.0 + uTime));
        c += (vec3(0.18,0.95,0.62) * cur + vec3(0.45,0.3,0.95) * exp(-pow((h - 0.5 - band * 0.08) * 6.0, 2.0)) * 0.5) * uAurora * 0.55;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// ==================== THE WORLD ====================
export function createWorld(canvas, { reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  applyFilmicRenderer(T, renderer, { exposure: 1.1, shadows: true });
  const textures = createGothicTextures(T);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, 0.1, 700);
  const hdri = createHdriSky(T, renderer, { preset: 'dawn', scene, applyBackground: false });
  const post = createPostPipeline(T, renderer, scene, camera, {
    preset: 'dawn', bloomStrength: 0.24, bloomThreshold: 0.78,
    vignette: 0.22, saturation: 1.08, contrast: 1.04, reducedMotion,
  });
  const rig = createDampedCameraRig(camera, { stiffness: 15, swayX: 0.049, swayY: 0.028, swaySpeed: 1.35, reducedMotion });
  scene.fog = new T.Fog('#000', 34, 128);
  const hemi = new T.HemisphereLight('#fff', '#444', 1.5), sun = new T.DirectionalLight('#fff', 1.8);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 19, bottom: -13, near: 0.5, far: 64 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(hemi, sun, sun.target);

  const sky = new T.Mesh(new T.SphereGeometry(500, 32, 20), skyMaterial());
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

  // Mountains sink and clouds stay below: both show how high the climber is.
  const hills = (() => {
    const g = new Shape(), n = 46;
    for (const [rad, top, k, seed] of [[330, 74, 0.55, 1], [270, 46, 0.38, 9]]) for (let i = 0; i < n; i++) {
      const a = i => (i / n) * Math.PI * 2, p = (i, y) => [Math.cos(a(i)) * rad, y, Math.sin(a(i)) * rad];
      const y = i => top * (0.35 + 0.65 * rand((i % n) * 3.7 + seed)) * (i % 2 ? 1 : 0.45);
      g.quad(p(i, -160), p(i + 1, -160), p(i + 1, y(i + 1)), p(i, y(i)), [k, k, k + 0.04]);
    }
    const m = new T.Mesh(g.build(), new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = -9; scene.add(m);
    return m;
  })();
  const CLOUDS = 130, puff = (() => {
    const g = new Shape();
    for (const [x, y, z, r] of [[0, 0, 0, 1], [0.85, -0.18, 0.2, 0.68], [-0.88, -0.14, -0.12, 0.74], [0.25, 0.3, -0.5, 0.62], [-0.3, 0.1, 0.62, 0.6]]) {
      const sphere = new T.IcosahedronGeometry(r, 1), ball = sphere.attributes.position;
      for (let i = 0; i < ball.count; i++) { const v = Math.max(-0.42 * r, ball.getY(i)); g.p.push(ball.getX(i) + x, v + y, ball.getZ(i) + z); g.c.push(1, 1, 1); g.g.push(0, 0, 0); }
      sphere.dispose();
    }
    return g.build();
  })();
  const clouds = new T.InstancedMesh(puff, new T.MeshLambertMaterial({ flatShading: true, fog: false }), CLOUDS);
  clouds.frustumCulled = false; scene.add(clouds);
  const cloudData = Array.from({ length: CLOUDS }, (_, i) => ({ a: rand(i) * Math.PI * 2, r: R + 24 + rand(i + 50) ** 1.4 * 190, d: 17 + rand(i + 99) * 15, w: 4 + rand(i + 7) * 11, t: rand(i + 3) * 9 }));

  const stone = stoneMaterial(textures, 'ashlar', { normalScale: 1.05, envMapIntensity: 0.82 });
  const inst = (geo, n, mat = stone, shadow = true) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.receiveShadow = shadow; m.count = 0; scene.add(m); return m; };
  const { stonework, treads } = roadGeometry();
  const road = inst(stonework, VISIBLE);
  const deck = inst(treads, VISIBLE, stoneMaterial(textures, 'obsidian', {
    color: new T.Color().multiplyScalar(textures.obsidian ? 3.4 : 1), normalScale: 0.65, envMapIntensity: 1.35,
  }));
  const sheen = inst(treads, VISIBLE, treadSheen(), false);
  sheen.renderOrder = -1;
  const walls = [inst(masonry(wallGeometry(1)), VISIBLE), inst(masonry(wallGeometry(2)), VISIBLE)];
  const ribs = inst(masonry(ribGeometry()), VISIBLE);
  road.castShadow = ribs.castShadow = true;
  for (const wall of walls) wall.castShadow = true;
  const clothMat = stoneMaterial(textures, 'parchment', {
    color: '#e4574c', side: T.DoubleSide, map: null, normalMap: null, roughnessMap: null,
    roughness: 0.86, metalness: 0.04, envMapIntensity: 0.55,
  });
  const cloth = inst(clothGeometry(), VISIBLE, clothMat);
  const slabs = inst(masonry(slabGeometry()), STEPS * 3); slabs.castShadow = true;
  for (let i = 0; i < STEPS * 3; i++) slabs.setColorAt(i, new T.Color(1, 1, 1));

  // Swallowtails fixed under the outer lantern caps, all in one draw.
  const bannerGeo = new T.PlaneGeometry(0.78, 1.55, 8, 12);
  const { position: hem, uv: weave } = bannerGeo.attributes;
  for (let i = 0; i < hem.count; i++) {
    const notch = 1 - Math.abs(weave.getX(i) * 2 - 1);
    hem.setY(i, hem.getY(i) + 0.36 * notch * (1 - weave.getY(i)) ** 4);
  }
  const banners = inst(bannerGeo, VISIBLE, createWindBannerShader(T, {
    anchor: 'top', tipColor: '#ffcc64', sway: reducedMotion ? 0 : 0.19, speed: 2.1,
  }), false);
  const shafts = Array.from({ length: 4 }, (_, i) => {
    const shaft = createVolumetricShaft(T, textures.godRay, { height: 27, radiusTop: 0.82, radiusBottom: 3.6 + i * 0.34 });
    scene.add(shaft);
    return shaft;
  });
  const fireflies = createFireflyField(T, { count: 76, bounds: [14, 8, 34], center: [2, 4.5, 0], size: 5 });
  scene.add(fireflies.points);

  // Soft halos round the lamps, sparks, and floating golden-cyan arcane runes beside the high-altitude stairs.
  const halos = new Sparks(VISIBLE * 2 + 8), HALO = new T.Color('#ff9d3f').multiplyScalar(0.55);
  scene.add(halos.points);
  const sparks = new Sparks(520); scene.add(sparks.points);
  const MOTES = 48, MOTE_SPAN = 88;
  const moteGeo = new T.IcosahedronGeometry(0.16, 0);
  const moteMat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.82, blending: T.AdditiveBlending, depthWrite: false });
  const motes = new T.InstancedMesh(moteGeo, moteMat, MOTES);
  motes.frustumCulled = false; scene.add(motes);
  const moteGold = new T.Color('#ffd970'), moteCyan = new T.Color('#5ce1ff'), moteHot = new T.Color('#fff1a6'), moteCol = new T.Color(), moteScale = new T.Vector3();
  const warmGateGold = new T.Color('#ffd87a');
  const moteData = Array.from({ length: MOTES }, (_, i) => {
    const outer = i % 3 !== 0, baseCol = i % 2 === 0 ? moteGold : moteCyan;
    motes.setColorAt(i, baseCol);
    return {
      offset: (i / MOTES) * MOTE_SPAN,
      lat: outer ? HALF + 1.0 + rand(i * 11 + 3) * 6.5 : -HALF + 0.55 + rand(i * 13 + 7) * 1.9,
      h: outer ? 1.2 + rand(i * 17 + 5) * 6.4 : 4.2 + rand(i * 19 + 9) * 5.6,
      phase: rand(i * 23 + 1) * 6.283,
      spin: (0.7 + rand(i * 29 + 2) * 1.4) * (i % 2 ? 1 : -1),
      size: 0.65 + rand(i * 31 + 4) * 0.85,
      r: baseCol.r, g: baseCol.g, b: baseCol.b,
    };
  });

  const gates = buildGates(renderer, textures); scene.add(gates.group);
  const climber = buildScholarHero(T, readScholarSpec()); scene.add(climber.root);
  const sentinel = buildCohesionSentinel(T);
  sentinel.group.visible = false; scene.add(sentinel.group);
  for (const root of [climber.root, sentinel.group]) root.traverse(o => {
    if (o.isMesh && !o.material.transparent) o.castShadow = true;
  });
  // The models own their original parts. Keep the extra lights and decals
  // separate for disposal, even when hidden inside a pooled pad.
  const attachments = [];
  function mount(parent, mesh) {
    parent.add(mesh); attachments.push(mesh);
    return mesh;
  }
  const slopeAngle = Math.atan(SLOPE);
  const footShadow = createContactShadow(T, textures.contactShadow, { radius: 1.18 });
  scene.add(footShadow);
  const feverHalo = mount(climber.root, createBloomHalo(T, textures.bloomHalo, { size: 4.6, color: '#ffbe40', opacity: 0 }));
  feverHalo.position.set(0, 1.18, -0.42);
  feverHalo.material.uniforms.uLift.value = 0;
  const guardianHeight = 8.87;
  const guardianShadow = mount(sentinel.group, createContactShadow(T, textures.contactShadow, {
    radius: 2.92, opacity: 0.36, y: RISE + 0.035 - guardianHeight,
  }));
  guardianShadow.rotation.x += slopeAngle;
  const core = sentinel.group.getObjectByProperty('material', sentinel.coreMat);
  const coreHalo = mount(core, createBloomHalo(T, textures.bloomHalo, { size: 4.2, color: '#ff963d' }));
  coreHalo.material.uniforms.uLift.value = 0;
  function makePad() {
    const pad = buildUpdraftPad(T);
    mount(pad.group, createContactShadow(T, textures.contactShadow, { radius: 2.04, opacity: 0.68, y: 0.03 }));
    const lights = pad.rings.map(ring => {
      const band = ring.children[0].material;
      const halo = mount(ring, createBloomHalo(T, textures.bloomHalo, { color: band.color, size: 3.7 }));
      return { band, opacity: halo.material.uniforms.uOpacity };
    });
    pad.group.visible = false; scene.add(pad.group);
    return { ...pad, update(t) {
      pad.update(t);
      for (const light of lights) light.opacity.value = 0.32 * light.band.opacity;
    } };
  }
  const padPool = [makePad()], pose = { reducedMotion };
  let pads = [], cast = -1, guardianS = 0;
  const BEAM_STEPS = 18, SHARDS = 54;
  const beam = inst(new T.CylinderGeometry(1, 1, 1, 5), BEAM_STEPS * 2,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }), false);
  const shards = inst(new T.IcosahedronGeometry(1), SHARDS,
    new T.MeshLambertMaterial({ emissive: '#c6751e', emissiveIntensity: 0.55, flatShading: true }), false);
  const fragments = Array.from({ length: SHARDS }, (_, i) => {
    shards.setColorAt(i, i % 6 ? moteGold : moteHot);
    const a = TAU * i / SHARDS;
    return { x: Math.cos(a), y: Math.sin(a), speed: 3 + rand(i + 18) * 6, spin: rand(i) * 11, depth: 4 + rand(i + 71) * 15 };
  });
  for (let i = 0; i < BEAM_STEPS * 2; i++) beam.setColorAt(i, i < BEAM_STEPS ? moteGold : moteCyan);
  const source = new T.Vector3(), previous = new T.Vector3(), point = new T.Vector3(), delta = new T.Vector3(), effectScale = new T.Vector3();
  const brass = createPbrMaterial(T, textures, 'goldTrim', { color: '#ecaa43', emissive: '#bc7325', emissiveIntensity: 0.35, metalness: 0.88, envMapIntensity: 1.5 });
  const armillaries = inst(new T.TorusGeometry(1, 0.025, 6, 48), 6, brass, false);
  const studs = inst(new T.IcosahedronGeometry(1), 6 * 12, new T.MeshBasicMaterial({ color: '#ffdb82' }), false);
  const rim = new T.Matrix4(), orbitCenter = new T.Vector3();
  const glow = new T.Mesh(new T.PlaneGeometry(9, 9), new T.ShaderMaterial({ // the climber's own pool of light on the stairs
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uFever: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float uFever; void main(){ float d = length(vUv - 0.5) * 2.0; vec3 col = mix(vec3(1.0,0.72,0.38), vec3(1.0,0.88,0.48), uFever); gl_FragColor = vec4(col * pow(max(0.0, 1.0 - d), mix(2.0, 1.65, uFever)) * mix(0.32, 0.58, uFever), 1.0); }',
  }));
  const glowHold = new T.Group(); glow.rotation.x = -Math.PI / 2 + Math.atan(SLOPE); glowHold.add(glow); scene.add(glowHold);

  // Glowing ground landing guide ring: shrinks and brightens cleanly as the climber descends toward touchdown.
  const landingGuide = new T.Group();
  const landingTilt = new T.Group();
  landingTilt.rotation.x = Math.atan(SLOPE);
  const landingRingGeo = new T.TorusGeometry(0.62, 0.045, 8, 28);
  const landingRingMat = new T.MeshBasicMaterial({ color: '#5ce1ff', transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
  const landingRing = new T.Mesh(landingRingGeo, landingRingMat);
  landingRing.rotation.x = Math.PI / 2;
  const landingDiscGeo = new T.CylinderGeometry(0.56, 0.56, 0.02, 20);
  const landingDiscMat = new T.MeshBasicMaterial({ color: '#ffd87a', transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false });
  const landingDisc = new T.Mesh(landingDiscGeo, landingDiscMat);
  landingTilt.add(landingRing, landingDisc);
  landingGuide.add(landingTilt);
  landingGuide.visible = false;
  scene.add(landingGuide);
  const guideCyan = new T.Color('#5ce1ff'), guideGold = new T.Color('#ffe07a');

  // Preallocated 3D rain streaks around the climber + cool storm fog / distant lightning colors.
  const RAIN_COUNT = 92;
  const rainGeo = new T.BoxGeometry(0.022, 0.75, 0.022);
  const rainMat = new T.MeshBasicMaterial({ color: '#c0e0ff', transparent: true, opacity: 0.44, blending: T.AdditiveBlending, depthWrite: false });
  const rainMesh = new T.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainMesh.frustumCulled = false; rainMesh.visible = false; rainMesh.count = RAIN_COUNT;
  scene.add(rainMesh);
  const rainData = Array.from({ length: RAIN_COUNT }, (_, i) => ({
    ds: -6 + rand(i * 13 + 1) * 40,
    lat: -8.5 + rand(i * 17 + 3) * 17,
    h: rand(i * 19 + 5) * 16,
    speed: 19 + rand(i * 23 + 7) * 10,
    len: 0.75 + rand(i * 29 + 11) * 0.55,
  }));
  const rainScale = new T.Vector3();
  const stormTop = new T.Color('#091126'), stormMid = new T.Color('#1c2d4d'), stormLow = new T.Color('#425a7a');
  const stormFog = new T.Color('#1a2946'), stormSky = new T.Color('#7898c8'), lightningCol = new T.Color('#d8eeff');
  const CAM_VIEWS = {
    chase: { back: [7.6, 8.6], high: [4.2, 4.9], ahead: 8.0, lookY: [0.9, 0.4], lat: [0.55, 0.72], fov: 0 },
    close: { back: [4.9, 5.7], high: [2.6, 3.1], ahead: 10.5, lookY: [1.7, 1.4], lat: [0.78, 0.86], fov: 6 },
    high:  { back: [10.4, 11.4], high: [7.4, 8.4], ahead: 12.5, lookY: [0.1, -0.2], lat: [0.36, 0.5], fov: -4 },
  };

  // Coins and things to jump over.
  const coinGeo = new T.CylinderGeometry(0.42, 0.42, 0.12, 14); coinGeo.rotateX(Math.PI / 2);
  const coinMesh = new T.InstancedMesh(coinGeo, createPbrMaterial(T, textures, 'goldTrim', {
    color: '#ffd25a', emissive: '#a86400', emissiveIntensity: 0.28, metalness: 0.88, envMapIntensity: 1.45,
  }), 60);
  coinMesh.frustumCulled = false; coinMesh.castShadow = true; coinMesh.count = 0; scene.add(coinMesh);
  let coins = [], books = [], arches = [];
  const bookGeo = new T.BoxGeometry(1, 1, 1), pageMat = new T.MeshLambertMaterial({ color: '#f3e8cf' });
  const covers = ['#c2453d', '#2f6db5', '#2f8f6b', '#d99a2b', '#7a54b8'].map(c => new T.MeshLambertMaterial({ color: c }));
  const archPostMat = createPbrMaterial(T, textures, 'ashlar', { color: '#5c6794', normalScale: 0.9, envMapIntensity: 0.8 });
  const archBeamMat = createPbrMaterial(T, textures, 'obsidian', { color: '#c43c4f', emissive: '#380b12', emissiveIntensity: 0.35, roughness: 0.45, envMapIntensity: 1.1 });
  const archTrimMat = createPbrMaterial(T, textures, 'goldTrim', { color: '#ffd166', emissive: '#6e4a00', emissiveIntensity: 0.3, metalness: 0.86, envMapIntensity: 1.45 });
  const archChevronGeo = (() => {
    const pos = [], norm = [], uv = [], idx = [];
    const tm = new T.Matrix4(), tq = new T.Quaternion(), ts = new T.Vector3(1, 1, 1), tp = new T.Vector3(), zAxis = new T.Vector3(0, 0, 1);
    const addStrip = (x, y, z, w, h, d, rz) => {
      const box = new T.BoxGeometry(w, h, d);
      tm.compose(tp.set(x, y, z), tq.setFromAxisAngle(zAxis, rz), ts);
      box.applyMatrix4(tm);
      const base = pos.length / 3, pa = box.attributes.position, na = box.attributes.normal, ua = box.attributes.uv, ia = box.index;
      for (let i = 0; i < pa.count; i++) {
        pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
        norm.push(na.getX(i), na.getY(i), na.getZ(i));
        uv.push(ua.getX(i), ua.getY(i));
      }
      for (let i = 0; i < ia.count; i++) idx.push(base + ia.getX(i));
      box.dispose();
    };
    const addV = (x, y, L, t, ang) => {
      const cx = (L * 0.5) * Math.cos(ang) - (t * 0.5) * Math.sin(ang);
      addStrip(x - cx, y, 0.21, L, t, 0.05, -ang);
      addStrip(x + cx, y, 0.21, L, t, 0.05, ang);
    };
    addV(0, 0.13, 0.44, 0.095, 0.62);
    addV(0, -0.13, 0.44, 0.095, 0.62);
    addV(-0.82, 0, 0.4, 0.1, 0.65);
    addV(0.82, 0, 0.4, 0.1, 0.65);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  function bookStack(s, lane, seed, double = false) {
    const g = new T.Group();
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const w = 2.5 - rand(seed + i) * 0.5, h = 0.3 + rand(seed + i * 5) * 0.08, one = new T.Group();
      const cover = new T.Mesh(bookGeo, covers[Math.floor(rand(seed * 3 + i * 7) * 5)]); cover.scale.set(w, h, 1.25);
      const pages = new T.Mesh(bookGeo, pageMat); pages.scale.set(w - 0.1, h - 0.12, 1.3);
      cover.castShadow = true; one.add(cover, pages);
      one.position.y = y + h / 2; one.rotation.y = (rand(seed + i * 11) - 0.5) * 0.3; y += h; g.add(one);
    }
    if (double) {
      // One collision and one clean-jump reward cover the two adjacent piles.
      const rear = g.clone();
      for (const book of g.children) { book.position.z -= 0.91; book.position.y += 0.91 * SLOPE; }
      rear.position.set(0, -0.91 * SLOPE, 0.91);
      rear.rotation.y = -0.12; g.add(rear);
    }
    place(g, s, LANES[lane], RISE);
    scene.add(g);
    return { s, lane, g, double, hit: false, cleared: false };
  }
  function archBeam(s, lane) {
    const g = new T.Group();
    for (const sx of [-1.32, 1.32]) {
      const post = new T.Mesh(bookGeo, archPostMat);
      post.scale.set(0.22, 2.45, 0.24);
      post.position.set(sx, 1.225, 0);
      post.castShadow = true;
      g.add(post);
    }
    const bar = new T.Group();
    const beam = new T.Mesh(bookGeo, archBeamMat);
    beam.scale.set(2.84, 0.78, 0.38);
    beam.castShadow = true;
    const trimTop = new T.Mesh(bookGeo, archTrimMat);
    trimTop.scale.set(2.94, 0.13, 0.44);
    trimTop.position.y = 0.42;
    const trimBot = new T.Mesh(bookGeo, archTrimMat);
    trimBot.scale.set(2.94, 0.13, 0.44);
    trimBot.position.y = -0.42;
    const chevron = new T.Mesh(archChevronGeo, archTrimMat);
    bar.add(beam, trimTop, trimBot, chevron);
    bar.position.y = 1.9;
    g.add(bar);
    place(g, s, LANES[lane], RISE);
    scene.add(g);
    return { s, lane, g, bar, hit: false, cleared: false };
  }

  // ---------- state ----------
  const cur = {}, want = {}, C = k => [k, new T.Color()];
  for (const k of ['top', 'mid', 'low', 'fog', 'sky', 'ground', 'sun', 'cloth']) { cur[k] = C(k)[1]; want[k] = C(k)[1]; }
  let weatherMode = 'clear', chapterMood = 1, activeSkyPreset = 'dawn';
  function syncSkyPreset() {
    const next = weatherMode === 'rain' ? 'storm'
      : (chapterMood === 2 || chapterMood === 3) ? 'citadel'
      : chapterMood === 4 ? 'twilight'
      : 'dawn';
    if (next === activeSkyPreset) return;
    activeSkyPreset = next;
    hdri.setPreset(next);
    post.setPreset(next);
  }
  function setMood(n, now = false) {
    chapterMood = Math.max(1, Math.min(5, n));
    const m = MOODS[chapterMood - 1];
    for (const k in want) if (want[k].isColor) want[k].set(m[k]);
    for (const k of ['power', 'stars', 'aurora']) want[k] = m[k];
    if (now) for (const k in want) { if (want[k].isColor) cur[k].copy(want[k]); else cur[k] = want[k]; }
    syncSkyPreset();
  }
  setMood(1, true);

  const gaps = new Map();                 // segment number -> { build: null | time, fall: null | time }
  let time = 0, previousS = 0, bank = 0, shake = 0, fov = 60, feverGlow = 0, moteDrift = 0, lastSeg = null, dirty = true, inset = { top: 0, bottom: 0 }, W = 1, H = 1, ratio = 1, orbit = 0, gateAt = 0;
  let rainMix = 0, lightning = 0, lightningTimer = 4.5, justLanded = false, blurLevel = 0;
  const postBlurDir = [0, 0];
  const postOpts = { motionBlur: 0, blurDir: postBlurDir, bloomStrength: 0.24 };
  let cameraView = 'chase', camReady = false, camBack = 7.6, camHigh = 4.2, camAhead = 8, camLookY = 0.9, camLatMix = 0.55, camFovOff = 0;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), one = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0), e3 = new T.Euler(), cloudScale = new T.Vector3();
  const turn = new T.Quaternion(), origin = new T.Vector3(), velocity = new T.Vector3(), sparkColor = new T.Color();
  const segMatrix = k => m4.compose(v3.set(0, k * SEG * SLOPE, 0), q4.setFromAxisAngle(up, (k * SEG) / R), one);

  function moveAtmosphere(s, dt, t) {
    const wind = banners.material.uniforms, wet = sheen.material.uniforms;
    wind.uTime.value = wet.uTime.value = t;
    wind.uBaseColor.value.copy(cur.cloth);
    wet.uSheenColor.value.copy(hemi.color);
    wet.uReflectivity.value = 0.69 + rainMix * 0.49;
    wet.uOpacity.value = 0.32 + rainMix * 0.12;
    const inner = Math.ceil((s - 4) / SEG) * SEG, outer = Math.ceil((s - 10) / SEG) * SEG + 6;
    position(wet.uWarmPos1.value, inner, -HALF + 0.9, inner * SLOPE + 4.1);
    position(wet.uWarmPos2.value, outer, HALF + 0.25, outer * SLOPE + 2.95);
    wet.uWarmColor.value.copy(moteGold).multiplyScalar(gaps.has(Math.floor(outer / SEG)) ? 0.35 : 1);

    // Anchor each beam to a fixed station. Cross the wrap point only at zero
    // opacity, behind the high camera and again at the far end of the climb.
    const span = shafts.length * SEG * 2;
    for (let i = 0; i < shafts.length; i++) {
      const shaft = shafts[i], u = shaft.material.uniforms, start = SEG * (1 + 2 * i);
      const station = start + Math.ceil((s - 16 - start) / span) * span;
      const distance = station - s;
      const fade = Math.max(0, Math.min(1, (distance + 16) / 12, (span - 16 - distance) / 28));
      place(shaft, station, 4.1, 9);
      shaft.rotation.set(0.18, station / R, -0.54, 'YXZ');
      u.uColor.value.copy(sun.color).lerp(hemi.color, 0.24 + rainMix * 0.46);
      u.uTime.value = t;
      u.uOpacity.value = fade * (0.19 - rainMix * 0.088);
    }
    place(fireflies.points, s + 15);
    fireflies.points.rotation.set(slopeAngle, (s + 15) / R, 0, 'YXZ');
    fireflies.update(dt, t, reducedMotion);
  }

  // Two armillary spheres, three independently turning circles each. Recycle
  // one only after it has passed the camera, with its successor hidden by fog.
  function moveArmillaries(s, t) {
    const first = Math.floor(s / 72);
    let n = 0, j = 0;
    for (let slot = 0; slot < 2; slot++) {
      const station = (first + slot) * 72 + 58;
      position(orbitCenter, station, HALF + 10.4, station * SLOPE + 6.6 + 0.52 * Math.sin(t * 0.43 + station));
      for (let i = 0; i < 3; i++) {
        const r = 5.21 - i * 0.57;
        q4.setFromEuler(e3.set(0.42 + i * 0.92, station / R + Math.sin(t * 0.26 + i) * 0.59, t * (i % 2 ? -0.32 : 0.27), 'XYZ'));
        rim.compose(orbitCenter, q4, effectScale.setScalar(r));
        armillaries.setMatrixAt(n++, rim);
        for (let k = 0; k < 12; k++) {
          const a = k * TAU / 12;
          v3.set(Math.sin(a), Math.cos(a), 0).applyMatrix4(rim);
          const size = k % 3 ? 0.119 : 0.249;
          studs.setMatrixAt(j++, m4.compose(v3, q4, effectScale.set(size, size, size * 1.82)));
        }
      }
    }
    brass.emissiveIntensity = 0.35 + 0.18 * Math.sin(t * 1.43);
    armillaries.count = n; studs.count = j;
    armillaries.instanceMatrix.needsUpdate = studs.instanceMatrix.needsUpdate = true;
  }

  function moveGuardian(dt, t) {
    if (cast < 0) {
      if (sentinel.group.visible) sentinel.update(t, 1, 0);
      return;
    }
    const before = cast;
    cast += dt;
    const target = sentinel.group.position, yaw = guardianS / R, x = Math.cos(yaw), z = Math.sin(yaw);
    if (cast < 0.34) {
      const reach = Math.min(1, cast / 0.117), pulse = Math.max(0, (cast - 0.117) / 0.223);
      sentinel.update(t, 1 - pulse, pulse);
      climber.staffGroup.getWorldPosition(source);
      let n = 0;
      for (let strand = 0; strand < 2; strand++) {
        previous.copy(source);
        const width = strand ? 0.061 : 0.095;
        for (let j = 1; j <= BEAM_STEPS; j++) {
          const u = j / BEAM_STEPS * reach, arc = Math.sin(Math.PI * u);
          const twist = (strand ? 1 : -1) * Math.sin(u * TAU * 1.7 + t * 15) * 0.28 * arc;
          point.lerpVectors(source, target, u);
          point.x += x * twist - z * arc * 2.3;
          point.z -= z * twist + x * arc * 2.3;
          point.y += arc * 0.71;
          delta.subVectors(point, previous);
          const length = delta.length();
          q4.setFromUnitVectors(up, delta.normalize());
          v3.lerpVectors(previous, point, 0.5);
          beam.setMatrixAt(n++, m4.compose(v3, q4, effectScale.set(width, length + 0.043, width)));
          previous.copy(point);
        }
      }
      beam.material.opacity = 1 - pulse * pulse;
      beam.count = n; beam.instanceMatrix.needsUpdate = true;
    } else { beam.count = 0; sentinel.group.visible = false; }
    if (cast < 0.185) return;
    if (before < 0.185 && !reducedMotion) rig.impulse(z * 0.28, 0.13, x * 0.28);
    const age = cast - 0.185;
    if (age >= 1.04) { cast = -1; shards.count = 0; return; }
    for (let i = 0; i < SHARDS; i++) {
      const f = fragments[i], radius = 1.33 + age * f.speed, dx = f.x * radius, forward = age * f.depth;
      v3.set(target.x + x * dx - z * forward, target.y + f.y * radius + age * (1.3 - age * 10), target.z - z * dx - x * forward);
      q4.setFromEuler(e3.set(age * f.spin, i + age * 5, i * 0.7 + age * 9));
      const size = (1.04 - age) * (0.11 + f.spin * 0.008);
      shards.setMatrixAt(i, m4.compose(v3, q4, effectScale.set(size, size * 2.73, size * 0.72)));
    }
    shards.count = SHARDS; shards.instanceMatrix.needsUpdate = true;
  }

  const wallCounts = [0, 0];
  function lamp(i, s, lat, h) {
    position(v3, s, lat, s * SLOPE + h).toArray(halos.pos, i * 3);
    HALO.toArray(halos.col, i * 3);
    halos.size[i] = 3.4;
  }
  function countInstances(mesh, count) {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
  function layRoad(s) {
    const k0 = Math.floor((s - 13) / SEG);
    if (k0 === lastSeg && !dirty) return;
    lastSeg = k0; dirty = false;
    let r = 0, rib = 0, cl = 0, halo = 0;
    wallCounts.fill(0);
    for (let k = k0; k < k0 + VISIBLE; k++) {
      segMatrix(k);
      if (!gaps.has(k)) {
        road.setMatrixAt(r, m4); deck.setMatrixAt(r, m4); sheen.setMatrixAt(r, m4);
        const station = k * SEG + 5.73;
        position(v3, station, HALF + 0.25, (k * SEG + 6) * SLOPE + 1.75);
        banners.setMatrixAt(r++, rim.compose(v3, q4.setFromAxisAngle(up, station / R), one));
      }
      const v = ((k % 2) + 2) % 2; walls[v].setMatrixAt(wallCounts[v]++, m4);
      if (((k % 3) + 3) % 3 === 0 && !gaps.has(k) && !gaps.has(k - 1)) ribs.setMatrixAt(rib++, m4);
      if (((k % 2) + 2) % 2 === 0) cloth.setMatrixAt(cl++, m4);
      if (!gaps.has(k)) lamp(halo++, k * SEG + 6, HALF + 0.25, 2.95);
      lamp(halo++, k * SEG, -HALF + 0.9, 4.1);
    }
    for (; halo < halos.max; halo++) halos.size[halo] = 0;
    const attrs = halos.points.geometry.attributes;
    attrs.position.needsUpdate = attrs.color.needsUpdate = attrs.size.needsUpdate = true;
    countInstances(road, r); countInstances(deck, r); countInstances(sheen, r); countInstances(banners, r);
    countInstances(ribs, rib); countInstances(cloth, cl);
    countInstances(walls[0], wallCounts[0]); countInstances(walls[1], wallCounts[1]);
  }

  // The missing stairs: 30 stones that fly in (right linker) or rise a little and drop (wrong linker).
  const ease = t => 1 - (1 - t) ** 3, tint = new T.Color();
  function moveSlabs() {
    let n = 0;
    for (const gap of gaps.values()) {
      if (!gap.build && !gap.fall) continue;
      const k = gap.segment;
      for (let i = 0; i < STEPS; i++) for (let j = 0; j < 3; j++) {
        const id = i * 3 + j, a = rand(id + k), b = rand(id * 2.3 + k), late = i * 0.055 + a * 0.12;
        let t, dy, dx, tilt, hot = 0;
        if (gap.build) {
          // Every stone is in place just before the climber's foot needs it (15 to 19 units a second from the gate).
          const lands = 0.13 + i * 0.066 + a * 0.03, leaves = Math.max(0, lands - 0.5);
          t = Math.max(0, Math.min(1, (time - gap.build - leaves) / (lands - leaves)));
          if (t <= 0) continue;
          const o = 1 - ease(t);
          dy = -o * (3 + a * 6) + Math.sin(t * Math.PI) * 2.4 * b; dx = o * ((b > 0.5 ? 5 : -5) + (b - 0.5) * 12); tilt = o * (a - 0.5) * 7; hot = o;
        } else {
          if (i > 4) continue;
          t = time - gap.fall - late;
          if (t <= 0 || t > 2.2) continue;
          const rise = ease(Math.min(1, t / 0.35)), drop = Math.max(0, t - 0.5);
          dy = -(1 - rise) * 7 - drop * drop * 16; dx = (b - 0.5) * (1 - rise) * 6; tilt = (a - 0.5) * (drop * 5 + (1 - rise) * 3);
        }
        const s = k * SEG + i * STEP;
        position(v3, s, (j - 1) * ((HALF * 2) / 3) + dx, k * SEG * SLOPE + (i + 1) * RISE + dy);
        // Slab geometry is built at the road's zero angle, so take that offset out before turning it.
        q4.setFromAxisAngle(up, s / R).multiply(turn.setFromEuler(e3.set(tilt, 0, tilt * 0.6)));
        v3.sub(origin.set(R, 0, 0).applyQuaternion(q4));
        m4.compose(v3, q4, one);
        slabs.setColorAt(n, tint.setRGB(1 + hot * 2.2, 1 + hot * 1.1, 1 - hot * 0.4)); // golden while it flies, plain stone once it lies still
        slabs.setMatrixAt(n++, m4);
      }
    }
    slabs.count = n; slabs.instanceMatrix.needsUpdate = true;
    if (slabs.instanceColor) slabs.instanceColor.needsUpdate = true;
  }

  // A phone needs a moment to prepare each kind of material the first time it is drawn. Bridge stones, coins and books
  // are drawn once, invisibly small, behind the title, so the first right answer does not freeze the run.
  let warm = false, disposed = false;
  function prepare(s) {
    warm = true;
    const had = [slabs.count, coinMesh.count], b = bookStack(s + 8, 1, 1), a = archBeam(s + 11, 1);
    m4.makeScale(0, 0, 0); slabs.setMatrixAt(0, m4); coinMesh.setMatrixAt(0, m4);
    slabs.count = Math.max(1, had[0]); coinMesh.count = Math.max(1, had[1]);
    slabs.instanceMatrix.needsUpdate = coinMesh.instanceMatrix.needsUpdate = true;
    post.render(0);
    [slabs.count, coinMesh.count] = had; scene.remove(b.g); scene.remove(a.g);
  }

  const world = {
    renderer, camera, LANES,
    get time() { return time; },
    // Gates always stand just before a segment that is taken out.
    gateSpot: s => (Math.floor(s / SEG) + 1) * SEG - 3,
    setMood,
    setSentinel(active, s = gateAt) {
      cast = -1; beam.count = shards.count = 0;
      sentinel.group.visible = !!active;
      if (!active) return;
      guardianS = s;
      place(sentinel.group, s, 0, guardianHeight);
      sentinel.update(reducedMotion ? 0 : time, 1, 0);
    },
    shatterSentinel() {
      if (!sentinel.group.visible || cast >= 0) return;
      if (reducedMotion) { sentinel.group.visible = false; return; }
      cast = 0;
    },
    setPads(list) {
      while (padPool.length < list.length) padPool.push(makePad());
      for (const model of padPool) model.group.visible = false;
      pads = list.map((pad, i) => {
        const g = padPool[i].group, lat = pad.lat ?? LANES[pad.lane ?? 1];
        g.visible = true;
        place(g, pad.s, lat, RISE);
        g.rotation.set(Math.atan(SLOPE), pad.s / R, 0, 'YXZ');
        return { ...pad, lat, hit: false, g };
      });
    },
    get pads() { return pads; },
    setGates(s, texts) {
      gateAt = s;
      place(gates.group, s, 0, RISE * 0.6);
      gates.group.visible = true;
      gates.lanes.forEach((l, i) => {
        drawSign(l.sign, texts[i], LANE_COLORS[i]);
        l.veil.material.uniforms.uColor.value.set(LANE_COLORS[i]);
        l.archColor.set(LANE_COLORS[i]);
        l.arch.material.emissive.set(LANE_COLORS[i]);
        l.arch.material.emissiveIntensity = 0.12;
        l.arch.scale.set(1, 1, 1);
        l.power = 0.6; l.want = 0.6; l.pick = 0; l.wantPick = 0; l.warmMix = 1; l.faded = false;
      });
    },
    hideGates() { gates.group.visible = false; },
    pickGate(i) {
      gates.lanes.forEach((l, k) => {
        l.want = i < 0 ? 0.6 : k === i ? 1.75 : 0.3;
        l.wantPick = i < 0 ? 0 : k === i ? 1 : 0;
      });
    },
    openGap(s) { const segment = Math.floor(s / SEG) + 1; gaps.set(segment, { segment, build: null, fall: null }); dirty = true; },
    bridge(s) { const g = gaps.get(Math.floor(s / SEG) + 1); if (g) { g.build = time; g.fall = null; } },
    crumble(s) { const g = gaps.get(Math.floor(s / SEG) + 1); if (g) g.fall = time; },
    // Once the climber is well past, the loose stones become ordinary stairs again.
    closeGaps(s) { for (const k of gaps.keys()) if ((k + 1) * SEG < s - 1) { gaps.delete(k); dirty = true; } },
    verdict(lane, right) {
      gates.lanes.forEach((l, i) => {
        l.warmMix = 0;
        if (i === right) {
          l.want = 1.9; l.wantPick = 1;
          l.veil.material.uniforms.uColor.value.set('#ffd76a');
          l.archColor.set('#ffd76a');
        } else {
          l.want = i === lane ? 1.3 : 0;
          l.wantPick = i === lane ? 0.65 : 0;
          if (i === lane) { l.veil.material.uniforms.uColor.value.set('#ff3d4f'); l.archColor.set('#ff3d4f'); }
          else l.faded = true;
        }
      });
    },
    setCoins(list) { coins = list.map(c => ({ ...c, taken: false })); },
    setBooks(list) { books.forEach(b => scene.remove(b.g)); books = list.map((b, i) => bookStack(b.s, b.lane, b.s + i, b.double)); },
    setArches(list) { arches.forEach(a => scene.remove(a.g)); arches = list.map(a => archBeam(a.s, a.lane)); },
    get coins() { return coins; }, get books() { return books; }, get arches() { return arches; },
    kick(b) { b.hit = true; b.v = [(rand(b.s) - 0.5) * 5, 6, 0]; b.t = 0; },
    knockArch(a) { a.hit = true; a.t = 0; },
    jump() { justLanded = false; },
    land() { justLanded = true; },
    setWeather(mode) { weatherMode = mode === 'rain' ? 'rain' : 'clear'; syncSkyPreset(); },
    get weather() { return weatherMode; },
    setCameraView(mode) { cameraView = mode === 'close' || mode === 'high' ? mode : 'chase'; },
    get cameraView() { return cameraView; },
    burst(s, lat, h, color, n, power = 5, size = 0.7, gravity = 7) {
      const c = sparkColor.set(color), p = position(origin, s, lat, s * SLOPE + h), v = velocity;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z), k = power * (0.35 + Math.random() * 0.8);
        sparks.add(p, v.set(Math.cos(a) * r * k, z * k + power * 0.4, Math.sin(a) * r * k), c, size * (0.5 + Math.random()), 0.5 + Math.random() * 0.6, gravity);
      }
    },
    shake(k) { if (!reducedMotion) shake = Math.max(shake, k); },
    setInset(top, bottom) { inset.top = top; inset.bottom = bottom; },
    resize(w, h, dpr) {
      W = w; H = h; ratio = dpr;
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.aspect = w / h;
      post.resize(w, h, dpr);
    },
    lowerQuality() {
      if (ratio > 1) { ratio = Math.max(1, ratio - 0.35); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); post.resize(W, H, ratio); return true; }
      if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); return true; }
      return false;
    },
    // view: { s, lat, h, vy, speed, pull, mode, title, sprint, fever }
    update(dt, view) {
      time += dt;
      for (const k in want) { if (want[k].isColor) cur[k].lerp(want[k], Math.min(1, dt * 0.9)); else cur[k] += (want[k] - cur[k]) * Math.min(1, dt * 0.9); }
      rainMix += ((weatherMode === 'rain' ? 1 : 0) - rainMix) * Math.min(1, dt * (reducedMotion ? 8 : 2.4));
      if (weatherMode === 'rain' && !reducedMotion) {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          lightning = 0.25 + rand(Math.floor(time * 13) + 19) * 0.14;
          lightningTimer = 7.5 + rand(Math.floor(time * 7) + 41) * 7.5;
        }
      }
      lightning = Math.max(0, lightning - dt * 1.15);
      const gleam = lightning * rainMix;

      const su = sky.material.uniforms;
      su.uTop.value.copy(cur.top); su.uMid.value.copy(cur.mid); su.uLow.value.copy(cur.low); su.uSun.value.copy(cur.sun);
      su.uStars.value = cur.stars; su.uAurora.value = cur.aurora; su.uTime.value = time;
      scene.fog.color.copy(cur.fog); hemi.color.copy(cur.sky); hemi.intensity = 2.1; hemi.groundColor.copy(cur.ground); sun.color.copy(cur.sun); sun.intensity = cur.power;
      if (rainMix > 0.001) {
        su.uTop.value.lerp(stormTop, rainMix * 0.58);
        su.uMid.value.lerp(stormMid, rainMix * 0.55);
        su.uLow.value.lerp(stormLow, rainMix * 0.48);
        su.uStars.value *= 1 - rainMix * 0.72;
        scene.fog.color.lerp(stormFog, rainMix * 0.58);
        hemi.color.lerp(stormSky, rainMix * 0.42);
        sun.intensity = cur.power * (1 - rainMix * 0.26);
        if (gleam > 0.001) {
          su.uMid.value.lerp(lightningCol, gleam * 0.52);
          su.uLow.value.lerp(lightningCol, gleam * 0.45);
          scene.fog.color.lerp(lightningCol, gleam * 0.35);
          hemi.intensity += gleam * 0.9;
        }
      }
      scene.fog.near = 34 - rainMix * 8;
      scene.fog.far = 128 - rainMix * 26;
      clothMat.color.copy(cur.cloth);
      hills.material.color.copy(su.uMid.value).lerp(su.uLow.value, 0.45);
      clouds.material.color.copy(hemi.color).lerp(su.uLow.value, 0.3); clouds.material.emissive.copy(su.uMid.value).multiplyScalar(0.35);

      const { s, lat } = view;
      layRoad(s); moveSlabs();
      feverGlow += ((view.fever ? 1 : 0) - feverGlow) * Math.min(1, dt * 4);
      const feverPulse = feverGlow * (reducedMotion ? 1 : 0.92 + Math.sin(time * 6) * 0.08);
      place(climber.root, s, lat, RISE * 0.6 + view.h);
      pose.speed = view.speed; pose.pull = view.pull; pose.air = view.h; pose.vy = view.vy;
      pose.slide = view.slide; pose.fever = feverPulse; pose.mode = view.mode; pose.dt = dt; pose.landed = justLanded;
      climber.pose(time, pose);
      const motionTime = reducedMotion ? 0 : time;
      moveAtmosphere(s, dt, motionTime);
      moveArmillaries(s, motionTime);
      moveGuardian(dt, motionTime);
      coreHalo.material.uniforms.uOpacity.value = Math.min(1, 0.24 + sentinel.coreMat.emissiveIntensity * 0.54);
      guardianShadow.material.opacity = cast < 0 ? 0.36 : 0.36 * Math.max(0, 1 - cast / 0.34);
      feverHalo.visible = feverPulse > 0.005;
      feverHalo.material.uniforms.uOpacity.value = feverPulse * 0.82;
      feverHalo.position.y = 1.18 - (view.slide || 0) * 0.55;
      const lift = Math.min(1, Math.max(0, view.h / 3.2));
      footShadow.visible = !!textures.contactShadow && view.mode !== 'teeter';
      place(footShadow, s, lat, RISE + 0.032);
      footShadow.rotation.set(slopeAngle - Math.PI / 2, s / R, 0, 'YXZ');
      footShadow.scale.setScalar(1 - lift * 0.42);
      footShadow.material.opacity = 0.74 - lift * 0.65;
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        pad.g.visible = !pad.hit && pad.s > s - 6;
        if (pad.g.visible) padPool[i].update(motionTime);
      }
      if (justLanded) {
        justLanded = false;
        if (!reducedMotion) this.burst(s, lat, 0.18, view.fever ? '#ffe07a' : '#d6e4ff', 6, 2.2, 0.42, 4);
      }
      place(glowHold, s + 0.6, lat, RISE + 0.12); glow.visible = view.mode !== 'teeter';
      glow.material.uniforms.uFever.value = feverPulse; glow.scale.setScalar(1 + feverPulse * 0.22);

      // Glowing ground landing guide ring whenever airborne
      if (view.h > 0.06 && !view.title && view.mode !== 'teeter') {
        landingGuide.visible = true;
        place(landingGuide, s, lat, RISE + 0.06);
        const hNorm = Math.min(1, view.h / 1.75), near = 1 - hNorm;
        const ringScale = 0.72 + hNorm * 0.64;
        landingTilt.scale.set(ringScale, 1, ringScale);
        landingRingMat.opacity = 0.38 + near * 0.57;
        landingDiscMat.opacity = 0.11 + near * 0.27;
        landingRingMat.color.copy(guideCyan).lerp(guideGold, Math.min(1, near * 0.65 + feverGlow * 0.5));
        landingDiscMat.color.copy(guideCyan).lerp(guideGold, Math.min(1, 0.35 + near * 0.55 + feverGlow * 0.5));
      } else {
        landingGuide.visible = false;
      }

      // Sleek 3D diagonal raindrop streaks around the climber
      if (rainMix > 0.01) {
        rainMesh.visible = true;
        rainMat.opacity = 0.46 * rainMix * (reducedMotion ? 0.6 : 1);
        const rainStep = reducedMotion ? dt * 0.08 : dt;
        const driftS = 3.2 + view.speed * 0.22;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const d = rainData[i];
          if (rainStep > 0) {
            d.h -= d.speed * rainStep;
            d.ds -= driftS * rainStep;
            d.lat -= 1.8 * rainStep;
            if (d.h < 0) d.h += 16;
            if (d.ds < -6) d.ds += 40;
            if (d.lat < -8.5) d.lat += 17;
          }
          const rs = s + d.ds, ang = rs / R, rad = R + d.lat;
          v3.set(rad * Math.cos(ang), rs * SLOPE + d.h, -rad * Math.sin(ang));
          e3.set(-0.14, ang, -0.16);
          q4.setFromEuler(e3);
          rainScale.set(1, d.len * (0.5 + 0.5 * rainMix), 1);
          m4.compose(v3, q4, rainScale);
          rainMesh.setMatrixAt(i, m4);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      } else {
        rainMesh.visible = false;
      }
      if (view.speed > 6 && view.h === 0 && Math.random() < dt * (view.slide > 0.1 || view.fever ? 28 : 14)) this.burst(s - 0.3, lat, 0.25, view.slide > 0.1 || view.fever ? '#ffd76a' : '#8f7f6a', 1, 0.9, 0.5, 1);
      if ((view.sprint || view.fever || view.speed > 17) && !reducedMotion && Math.random() < dt * (view.fever ? 26 : 18)) this.burst(s + 9, lat + (Math.random() - 0.5) * 5.2, 0.7 + Math.random() * 2.6, view.fever ? '#ffea80' : '#ffd76a', 1, 2.0, 0.48, 0);
      if (Math.random() < dt * 3) this.burst(s + 8 + Math.random() * 26, (Math.random() - 0.5) * 12, 1 + Math.random() * 5, '#ffb45a', 1, 0.5, 0.35, -0.4);

      // gates (gone before a pillar can fill the picture)
      if (s > gateAt + 5.2 && !view.title) gates.group.visible = false;
      if (gates.group.visible) for (const l of gates.lanes) {
        l.power += (l.want - l.power) * Math.min(1, dt * 9);
        l.pick += (l.wantPick - l.pick) * Math.min(1, dt * 10);
        const u = l.veil.material.uniforms; u.uTime.value = motionTime; u.uPower.value = l.power;
        const breath = reducedMotion ? 0 : Math.sin(time * 5.2) * 0.022 * l.pick;
        const big = 1 + Math.max(0, l.power - 0.6) * 0.12 + breath * 0.7; l.board.scale.setScalar(big);
        l.arch.material.emissive.copy(l.archColor).lerp(warmGateGold, l.warmMix * l.pick * 0.42);
        l.arch.material.emissiveIntensity = (l.faded ? 0.03 : 0.12) + l.pick * (1.18 + (reducedMotion ? 0 : Math.sin(time * 5.2) * 0.18));
        l.arch.scale.set(1 + l.pick * 0.035 + breath, 1 + l.pick * 0.02 + breath * 0.5, 1 + l.pick * 0.14 + breath * 1.4);
        const near = Math.max(0, Math.min(1, (gateAt - s - 5) / 7));
        l.board.material.opacity = view.title ? 1 : near * (l.faded ? 0.35 : 1); l.board.visible = view.title || near > 0.01;
        l.halo.visible = l.board.visible;
        l.halo.material.uniforms.uColor.value.copy(l.arch.material.emissive);
        l.halo.material.uniforms.uOpacity.value = l.board.material.opacity * (0.19 + 0.36 * l.power);
        if (s > gateAt + 0.4 && view.mode !== 'teeter') { l.want = 0; l.wantPick = 0; l.power *= Math.max(0, 1 - dt * 9); }
      }
      // floating golden-cyan arcane runes / star motes beside the staircase (accelerate into golden speed-sparks in Fever)
      moteDrift += reducedMotion ? 0 : dt * (1.1 + feverGlow * 14.5);
      for (let i = 0; i < MOTES; i++) {
        const m = moteData[i];
        const rel = (((m.offset - moteDrift - (s - 10)) % MOTE_SPAN) + MOTE_SPAN) % MOTE_SPAN;
        const ms = s - 10 + rel;
        const edge = Math.min(1, rel / 6, (MOTE_SPAN - rel) / 10);
        const bob = reducedMotion ? 0 : Math.sin(time * 1.45 + m.phase) * 0.45 * (1 - feverGlow * 0.55);
        const sway = reducedMotion ? 0 : Math.cos(time * 0.95 + m.phase) * 0.35 * (1 - feverGlow * 0.65);
        const ang = ms / R, rad = R + m.lat + sway;
        v3.set(rad * Math.cos(ang), ms * SLOPE + m.h + bob, -rad * Math.sin(ang));
        const spinX = reducedMotion ? m.phase : time * m.spin * 0.6 + m.phase;
        const spinY = reducedMotion ? 0 : time * m.spin * 0.7;
        const spinZ = reducedMotion ? m.phase : time * m.spin * 0.8 + m.phase;
        e3.set((1 - feverGlow) * spinX, ang + (1 - feverGlow) * spinY, spinZ);
        q4.setFromEuler(e3);
        const sz = m.size * edge;
        moteScale.set(sz * (1 - feverGlow * 0.35), sz * (1.35 - feverGlow * 0.68), sz * (1 + (reducedMotion ? feverGlow * 0.6 : feverGlow * 5.2)));
        m4.compose(v3, q4, moteScale);
        motes.setMatrixAt(i, m4);
        const tw = reducedMotion ? 0.92 : 0.74 + 0.26 * Math.sin(time * 2.8 + m.phase);
        moteCol.setRGB(m.r, m.g, m.b).lerp(moteHot, feverGlow * 0.88).multiplyScalar(tw * (1 + feverGlow * 0.45));
        motes.setColorAt(i, moteCol);
      }
      motes.instanceMatrix.needsUpdate = true;
      if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
      // coins and books
      let n = 0;
      for (const c of coins) {
        if (c.taken || c.s < s - 8 || c.s > s + 110) continue;
        position(v3, c.s, c.lat, c.s * SLOPE + RISE + 1.05 + (c.h || 0) + Math.sin(time * 3 + c.s) * 0.1);
        m4.compose(v3, q4.setFromAxisAngle(up, time * 3.2 + c.s * 0.3), one);
        if (n < 60) coinMesh.setMatrixAt(n++, m4);
      }
      coinMesh.count = n; coinMesh.instanceMatrix.needsUpdate = true;
      for (const b of books) if (b.hit) { b.t += dt; b.g.position.y += (6 - b.t * 20) * dt; b.g.rotation.x += dt * 5; b.g.rotation.z += dt * 3 * (b.v[0] > 0 ? 1 : -1); b.g.visible = b.t < 1.2; }
      for (const a of arches) if (a.hit) { a.t += dt; a.bar.position.y += (7 - a.t * 14) * dt; a.bar.rotation.x -= dt * 6; a.bar.visible = a.t < 1.1; }
      sparks.update(dt);

      // clouds and hills
      const y = s * SLOPE;
      for (let i = 0; i < cloudData.length; i++) {
        const c = cloudData[i];
        const a = c.a + time * 0.004;
        m4.compose(v3.set(Math.cos(a) * c.r, y - c.d + Math.sin(time * 0.3 + c.t) * 0.6, -Math.sin(a) * c.r), q4.setFromAxisAngle(up, c.t), cloudScale.set(c.w, c.w * 0.62, c.w * 0.85));
        clouds.setMatrixAt(i, m4);
      }
      clouds.instanceMatrix.needsUpdate = true;

      // camera: behind and above the climber (chase / close / high views); on the title screen it drifts round in front of the gates
      const tall = camera.aspect < 0.8, ti = tall ? 1 : 0;
      const snap = !camReady || Math.abs(s - previousS) > 6;
      previousS = s;
      orbit += dt;
      const preset = CAM_VIEWS[cameraView] || CAM_VIEWS.chase;
      // Frame the crown as well as the runner while the beam crosses the arch.
      const focus = reducedMotion ? 0 : cast >= 0 ? Math.min(1, Math.max(0, (0.76 - cast) * 2.5)) :
        sentinel.group.visible ? Math.min(1, Math.max(0, (38 - guardianS + s) / 25)) : 0;
      const wantBack = view.title ? (tall ? 8.2 : 7.4) : preset.back[ti] + (13 - preset.back[ti]) * focus;
      const wantHigh = view.title ? 2.5 : preset.high[ti] + (6.83 - preset.high[ti]) * focus;
      const wantAhead = view.title ? 8 : preset.ahead;
      const wantLookY = view.title ? 3.0 : preset.lookY[ti] + (3.21 - preset.lookY[ti]) * focus;
      const wantLatMix = view.title ? (tall ? 0.72 : 0.55) : preset.lat[ti];
      const wantFovOff = view.title ? 0 : preset.fov;
      const cl = snap || reducedMotion ? 1 : Math.min(1, dt * 5.5);
      camReady = true;
      camBack += (wantBack - camBack) * cl;
      camHigh += (wantHigh - camHigh) * cl;
      camAhead += (wantAhead - camAhead) * cl;
      camLookY += (wantLookY - camLookY) * cl;
      camLatMix += (wantLatMix - camLatMix) * cl;
      camFovOff += (wantFovOff - camFovOff) * cl;

      const back = camBack, high = camHigh - (view.slide || 0) * 0.45;
      const side = view.title && !reducedMotion ? Math.sin(orbit * 0.22) * 1.6 + 1.3 : 0;
      // A vault rises well above a normal jump. Lift the aim with it while
      // keeping the landing ring in frame, and reset the rig on a new run.
      const vault = reducedMotion ? 0 : Math.max(0, view.h - 1.35);
      const eye = position(v3, s - back, lat * camLatMix + side, (s - back) * SLOPE + high + view.h * 0.25 + vault * 0.31);
      const look = position(origin, s + camAhead, lat * 0.45 + (view.title ? -0.6 : 0), (s + camAhead) * SLOPE + camLookY + vault * 0.47);
      rig.setTarget(eye, look);
      if (snap || reducedMotion) { rig.snap(); bank = 0; }
      else {
        rig.update(dt, time);
        const lean = view.title ? 0 : -(view.pull || 0) * 0.046;
        bank += (lean - bank) * (1 - Math.exp(-8 * dt));
        camera.rotateZ(bank);
      }
      shake = Math.max(0, shake - dt * 1.6);
      const j = shake * shake * 0.5;
      if (j > 0) camera.position.add(v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(j));
      const wantFov = (tall ? 72 : 56) + camFovOff + (reducedMotion ? 0 : view.sprint ? 16 : (view.fever ? 5 : 0) + Math.max(0, view.speed - 11) * 0.85);
      fov += (wantFov - fov) * Math.min(1, dt * 5);
      camera.fov = fov;
      // Shift the picture so the climber stays in the free space between the sentence and the buttons.
      camera.setViewOffset(W, H, 0, -(inset.top - inset.bottom) * 0.5, W, H);
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position); sky.rotation.y = (s / R) * 0.985;
      hills.position.set(camera.position.x, camera.position.y - 34 - Math.min(70, y * 0.22), camera.position.z);
      sparks.uScale.value = halos.uScale.value = (H * ratio) / (2 * Math.tan((fov * Math.PI) / 360));
      // Track the Scholar along the helix, keeping light direction steady
      // through lane changes and vaults so the arch shadows stay on the stone.
      const a = s / R, target = position(sun.target.position, s + 3, lat * 0.5, (s + 3) * SLOPE);
      sun.position.set(target.x + Math.cos(a) * 9 + Math.sin(a) * 13, target.y + 19, target.z - Math.sin(a) * 9 + Math.cos(a) * 13);
      const shock = cast >= 0.185 && cast < 0.75 ? Math.exp(-(cast - 0.185) * 7.2) * 0.8 : (cast >= 0 && cast < 0.185 ? (cast / 0.185) * 0.24 : 0);
      if (reducedMotion || view.title) {
        blurLevel = 0;
        postOpts.motionBlur = 0;
        postBlurDir[0] = 0;
        postBlurDir[1] = 0;
      } else {
        const sprintBlur = (view.sprint ? 0.44 : 0) + feverGlow * 0.34 + Math.max(0, (view.speed || 0) - 16) * 0.04;
        const h = view.h || 0, vy = view.vy || 0;
        const vaultBlur = h > 0.35 ? Math.min(1, (h - 0.35) / 1.9) * (0.3 + Math.min(1, Math.abs(vy) / 13) * 0.48) : 0;
        const gateApproach = gates.group.visible && gateAt - s > 1.5 && gateAt - s < 24 ? 0.65 : 1;
        const sprintCapped = Math.min(0.56, sprintBlur) * gateApproach;
        const targetBlur = Math.min(0.84, Math.max(sprintCapped, vaultBlur, shock));
        blurLevel += (targetBlur - blurLevel) * Math.min(1, dt * 14);
        let bx = -(view.pull || 0) * (0.42 + sprintCapped * 0.75);
        let by = sprintCapped * 0.55;
        if (vaultBlur > 0.001) by += (vy >= 0 ? 1 : -0.85) * vaultBlur * 1.6;
        if (shock > 0.001) {
          bx += Math.cos(time * 36) * shock * 0.6;
          by += (0.8 + Math.sin(time * 29) * 0.3) * shock;
        }
        const bLen = Math.hypot(bx, by);
        if (bLen > 1e-4) { postBlurDir[0] = bx / bLen; postBlurDir[1] = by / bLen; }
        else { postBlurDir[0] = 0; postBlurDir[1] = 1; }
        postOpts.motionBlur = blurLevel;
      }
      postOpts.bloomStrength = 0.24 + feverGlow * 0.1 + shock * 0.22 + gleam * 0.14;
      if (!warm) prepare(s);
      post.render(dt, postOpts);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      post.dispose();
      hdri.dispose();
      fireflies.dispose();
      for (const mesh of attachments) {
        mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose();
      }
      scene.remove(climber.root, sentinel.group);
      climber.dispose(); sentinel.dispose();
      for (const pad of padPool) { scene.remove(pad.group); pad.dispose(); }
      // Obstacle meshes may already have left the scene. Their library and all
      // instanced buffers need one release, including unused cover colours.
      const resources = new Set([bookGeo, archChevronGeo, pageMat, archPostMat, archBeamMat, archTrimMat, ...covers]);
      scene.traverse(o => {
        if (o.isInstancedMesh) resources.add(o);
        if (o.geometry) resources.add(o.geometry);
        if (o.material) resources.add(o.material);
      });
      for (const resource of resources) resource.dispose();
      for (const lane of gates.lanes) lane.sign.tex.dispose();
      textures.dispose();
      sun.shadow.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
  return world;
}
