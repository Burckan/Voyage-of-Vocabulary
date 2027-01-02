// 31.12.2026: one visual workshop for the three 3D stages (Tower Run, the Labyrinth and the Observatory).
// Surface maps, baked occlusion, contact shadows, wet stone, cloth, light shafts, halos, motes and a camera rig.
//
// House rules for everything here:
//   - The caller passes in the local Three bundle as T. Only the names that run/three.js exports are used.
//   - Everything is allocated when it is built. Per frame, change only the values inside material.uniforms.
//   - A builder's mesh owns its geometry and material: free both with .dispose(). The textures belong to
//     createGothicTextures and are freed once, by its own dispose().
//   - Transparent layers are sorted by renderOrder: floor 0 (or lower), contact shadow 1, shaft 2, halo and motes 3.
import { Float32BufferAttribute, Vector3 } from './three.js';

const PI = Math.PI, TAU = PI * 2;
const REPEAT = 1000; // WebGL REPEAT in Three's numbering; the bundle does not export the constant by name.
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// Small seeded generator: the same stones and the same motes on every device and every visit.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==================== PROCEDURAL NOISE ====================
function hash2i(ix, iy) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic 2D smooth value noise in [0, 1] with C2 quintic interpolation.
 */
export function noise2(x, y) {
  const sx = Number.isFinite(x) ? x : 0, sy = Number.isFinite(y) ? y : 0;
  const ix = Math.floor(sx), iy = Math.floor(sy);
  const fx = sx - ix, fy = sy - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const h00 = hash2i(ix, iy), h10 = hash2i(ix + 1, iy);
  const h01 = hash2i(ix, iy + 1), h11 = hash2i(ix + 1, iy + 1);
  return mix(mix(h00, h10, ux), mix(h01, h11, ux), uy);
}

/**
 * Deterministic multi-octave 2D Fractal Brownian Motion returning [0, 1].
 */
export function fbm2(x, y, octaves = 4) {
  const sx = Number.isFinite(x) ? x : 0, sy = Number.isFinite(y) ? y : 0;
  const count = Math.max(1, Math.floor(octaves) || 1);
  let sum = 0, amp = 0.5, freq = 1, total = 0;
  for (let i = 0; i < count; i++, freq *= 2, amp *= 0.5) {
    sum += noise2(sx * freq + i * 19.31, sy * freq + i * 7.17) * amp;
    total += amp;
  }
  return sum / total;
}
// Copies a Vector3-like object or an [x, y, z] array into a vector that already exists.
function take(vector, from) {
  if (!from) return vector;
  return Array.isArray(from) ? vector.set(from[0], from[1], from[2]) : vector.set(from.x, from.y, from.z);
}

/**
 * Filmic output: ACES tone curve, sRGB canvas and, by default, soft shadow maps.
 * `shadows: false` leaves renderer.shadowMap as it is.
 * Three r188 has a single PCF filter: it swaps PCFSoftShadowMap for PCFShadowMap at the first shadow pass and
 * says so once in the console. Call this once per renderer, not every frame.
 */
export function applyFilmicRenderer(T, renderer, { exposure = 1.08, shadows = true } = {}) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = T.SRGBColorSpace;
  if (shadows && renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  }
  return renderer;
}

// ==================== SURFACE MAPS ====================
// Every map is a function of (u, v), v pointing up as on the mesh, that fills px with 0-255 red, green, blue, alpha.
// The noise repeats after exactly one tile, so the tileable maps join without a seam.
const LATTICE = 128;
function periodicNoise(seed) {
  const random = seeded(seed), lattice = new Float32Array(LATTICE * LATTICE);
  for (let i = 0; i < lattice.length; i++) lattice[i] = random();
  const wrap = (i, n) => ((i % n) + n) % n;
  // fx and fy: whole numbers of cells across the tile, 128 at most.
  function noise(u, v, fx, fy = fx, layer = 0) {
    const x = u * fx, y = v * fy, ix = Math.floor(x), iy = Math.floor(y);
    let kx = x - ix, ky = y - iy;
    kx *= kx * (3 - 2 * kx); ky *= ky * (3 - 2 * ky);
    const shift = layer * 37;
    const x0 = (wrap(ix, fx) + shift) % LATTICE, x1 = (wrap(ix + 1, fx) + shift) % LATTICE;
    const y0 = ((wrap(iy, fy) + shift) % LATTICE) * LATTICE, y1 = ((wrap(iy + 1, fy) + shift) % LATTICE) * LATTICE;
    return mix(mix(lattice[y0 + x0], lattice[y0 + x1], kx), mix(lattice[y1 + x0], lattice[y1 + x1], kx), ky);
  }
  function fbm(u, v, f, octaves, layer = 0) {
    let sum = 0, weight = 0.5, total = 0;
    for (let i = 0; i < octaves; i++, f *= 2, weight *= 0.5) { sum += noise(u, v, f, f, layer + i) * weight; total += weight; }
    return sum / total;
  }
  return { noise, fbm, pick: i => lattice[wrap(i * 1031 + 17, lattice.length)] };
}

// Four courses of unequal blocks in running bond, no joint above another one.
const COURSES = [
  { h: 0.27, joints: [0.06, 0.41, 0.71] },
  { h: 0.21, joints: [0.24, 0.56, 0.9] },
  { h: 0.28, joints: [0.02, 0.38, 0.77] },
  { h: 0.24, joints: [0.19, 0.53, 0.86] },
];
const ashlarStone = ({ noise, fbm, pick }) => (u, v, px) => {
  let row = 0, foot = 0;
  while (row < COURSES.length - 1 && v >= foot + COURSES[row].h) foot += COURSES[row++].h;
  const { h, joints } = COURSES[row], n = joints.length;
  let k = n - 1;
  while (k >= 0 && u < joints[k]) k--;
  const left = k < 0 ? joints[n - 1] - 1 : joints[k], right = k === n - 1 ? joints[0] + 1 : joints[k + 1];
  const block = row * 8 + (k + n) % n;
  const below = v - foot, above = h - below, dx = Math.min(u - left, right - u), dy = Math.min(below, above);
  // Distance to the joint, with worn corners and a slightly broken arris.
  const worn = 0.022, cx = worn - dx, cy = worn - dy;
  const d = (cx > 0 && cy > 0 ? worn - Math.sqrt(cx * cx + cy * cy) : Math.min(dx, dy)) + (fbm(u, v, 20, 3, 5) - 0.5) * 0.012;
  const face = smooth(0.004, 0.0105, d), open = smooth(0.003, 0.05, d);
  let tone = 0.87 + 0.16 * pick(block) + (fbm(u, v, 5, 5) - 0.5) * 0.4 + (noise(u, v, 128, 128, 2) - 0.5) * 0.13;
  tone += 0.014 * Math.sin(TAU * (22 * u + 46 * v + 1.5 * noise(u, v, 9, 9, 7))); // the mason's chisel
  tone -= 0.17 * smooth(0.66, 0.8, 0.5 * noise(u, v, 46, 46, 3) + 0.3 * noise(u, v, 91, 91, 8) + 0.2 * noise(u, v, 23, 23, 9)); // pits
  tone += 0.13 * (1 - smooth(0.008, 0.024, above)) - 0.15 * (1 - smooth(0.008, 0.034, below)); // lit from above
  tone *= 0.56 + 0.44 * open;
  const cool = pick(block + 40) * 0.75, joint = 0.42 + 0.34 * noise(u, v, 64, 64, 4);
  px[0] = mix(116 * joint, mix(219, 194, cool) * tone, face);
  px[1] = mix(108 * joint, mix(209, 196, cool) * tone, face);
  px[2] = mix(102 * joint, mix(190, 203, cool) * tone, face);
};

// Four polished slabs. Each is cut from another part of the rock, so the veins stop at the joints.
const obsidianMarble = ({ noise, fbm, pick }) => (u, v, px) => {
  const tx = u * 2, ty = v * 2, ix = Math.floor(tx), iy = Math.floor(ty), x = tx - ix, y = ty - iy, tile = ix + iy * 2;
  const d = Math.min(x, 1 - x, y, 1 - y), face = smooth(0.007, 0.013, d);
  const su = u + pick(tile + 3), sv = v + pick(tile + 9), warp = fbm(su, sv, 4, 5) - 0.5;
  const line = (f, layer, bend, thin) => {
    const s = 1 - Math.abs(2 * noise(su + warp * bend, sv - warp * bend * 0.8, f, f, layer) - 1);
    return smooth(1 - thin, 1, s);
  };
  const body = fbm(su, sv, 3, 5, 6), breakup = smooth(0.34, 0.66, fbm(su, sv, 6, 3, 9));
  const gold = line(4, 11, 0.42, 0.06) * breakup, cyan = line(5, 15, 0.5, 0.045) * (1 - breakup) + 0.22 * line(11, 19, 0.3, 0.09);
  // Polish: a broad diagonal reflection on every slab and a fine bright arris.
  const across = (x + y - 0.72 - 0.4 * pick(tile + 21)) * 2.7, sheen = Math.exp(-across * across);
  const arris = smooth(0.012, 0.016, d) * (1 - smooth(0.018, 0.03, d));
  const tone = (0.62 + 0.8 * body + 0.13 * pick(tile + 30)) * (0.7 + 0.3 * smooth(0.01, 0.09, d));
  px[0] = face * (19 * tone + 150 * gold + 30 * cyan + 19 * sheen + 30 * arris) + (1 - face) * 7;
  px[1] = face * (24 * tone + 110 * gold + 104 * cyan + 26 * sheen + 34 * arris) + (1 - face) * 7;
  px[2] = face * (48 * tone + 48 * gold + 124 * cyan + 42 * sheen + 47 * arris) + (1 - face) * 12;
};

// A running vine between two rules, cut into brushed bronze-gold.
function filigree(u, v) {
  const x = u * 2, wave = 0.5 + 0.145 * Math.sin(TAU * x), slope = 0.145 * TAU * 2 * Math.cos(TAU * x);
  let d = Math.min(Math.abs(v - 0.1), Math.abs(v - 0.9), Math.abs(v - 0.135) + 0.004, Math.abs(v - 0.865) + 0.004);
  d = Math.min(d, Math.abs(v - wave) / Math.sqrt(1 + slope * slope));
  for (let i = 0; i < 4; i++) { // a curl with a berry inside every bend of the vine
    const cx = (i + 0.5) / 4, cy = i % 2 ? 0.63 : 0.37;
    let ax = Math.abs(u - cx); ax = Math.min(ax, 1 - ax);
    const r = Math.sqrt(ax * ax + (v - cy) * (v - cy)), turn = Math.atan2(v - cy, u - cx) / TAU + 0.5;
    d = Math.min(d, Math.abs(r - 0.045 - 0.032 * turn), Math.max(0, r - 0.014));
  }
  return 1 - smooth(0.0045, 0.0115, d);
}
const brushedGold = ({ noise, fbm }) => (u, v, px) => {
  const brush = 0.5 * noise(u, v, 3, 128) + 0.32 * noise(u, v, 9, 128, 1) + 0.18 * noise(u, v, 40, 128, 2);
  const cut = filigree(u, v), relief = cut - filigree(u, v - 0.011); // the lower lip of each cut catches the light
  const patina = smooth(0.45, 0.8, fbm(u, v, 4, 4, 3)), band = Math.sin(PI * v);
  const tone = clamp01(0.24 + 0.52 * brush + 0.26 * band * band - 0.16 * patina - 0.44 * cut - 0.26 * relief);
  px[0] = mix(88, 250, tone); px[1] = mix(54, 208, tone); px[2] = mix(24, 126, tone * tone * 0.7 + tone * 0.3);
};

// Plain weave with uneven threads, and the faint gold lozenges of an illuminated page.
const wovenParchment = ({ noise, fbm }) => (u, v, px) => {
  const threads = 64, x = u * threads, y = v * threads, ix = Math.floor(x), iy = Math.floor(y);
  const across = Math.sin(PI * (x - ix)), along = Math.sin(PI * (y - iy)), over = (ix + iy) % 2 === 0;
  const height = over ? across * (0.62 + 0.38 * along) : along * (0.62 + 0.38 * across);
  const thread = over ? noise(u, v, 64, 5, 1) : noise(u, v, 5, 64, 2);
  const tone = 0.7 + 0.19 * height + 0.15 * thread + (fbm(u, v, 4, 4, 3) - 0.5) * 0.22;
  const a = Math.abs((((u + v) * 4) % 1) - 0.5), b = Math.abs(((((u - v) * 4) % 1) + 1) % 1 - 0.5);
  const lozenge = 1 - smooth(0.018, 0.045, Math.min(a, b)), knot = 1 - smooth(0.05, 0.085, Math.max(0.5 - a, 0.5 - b));
  const gilt = 0.34 * Math.max(lozenge, knot) * (over ? 1 : 0.6);
  px[0] = mix(236, 214, gilt) * tone; px[1] = mix(214, 160, gilt) * tone; px[2] = mix(176, 78, gilt) * tone;
};

// The rose window as the sun throws it on the floor: rose, amber and cobalt, soft leads, no hard border.
const ROSE = [255, 88, 122], AMBER = [255, 186, 84], COBALT = [78, 122, 255], OUTER = [COBALT, AMBER, ROSE];
const roseWindow = ({ fbm }) => (u, v, px) => {
  const wx = (fbm(u, v, 5, 3, 1) - 0.5) * 0.075, wy = (fbm(u, v, 5, 3, 8) - 0.5) * 0.075;
  const x = u * 2 - 1 + wx, y = v * 2 - 1 + wy, r = Math.sqrt(x * x + y * y), turn = Math.atan2(y, x) / TAU + 0.5;
  // Three rings of panes: eye, twelve petals, twenty-four outer lights.
  const ring = r < 0.2 ? 0 : r < 0.58 ? 1 : 2, count = ring === 0 ? 6 : ring === 1 ? 12 : 24, cell = turn * count, id = Math.floor(cell) % count;
  const side = Math.min(cell - Math.floor(cell), 1 - cell + Math.floor(cell)) / count * TAU * r;
  const hoop = Math.min(Math.abs(r - 0.2), Math.abs(r - 0.58));
  const lead = smooth(0.002, 0.05, side) * smooth(0.004, 0.055, hoop);
  const first = ring === 0 ? AMBER : ring === 1 ? (id % 2 ? ROSE : COBALT) : OUTER[id % 3];
  const edge = Math.sqrt((u * 2 - 1) ** 2 + (v * 2 - 1) ** 2);
  const light = (0.22 + 0.78 * lead) * (0.62 + 0.62 * (fbm(u, v, 7, 3, 4) - 0.2)) * (1 - smooth(0.52, 0.97, edge));
  for (let i = 0; i < 3; i++) px[i] = mix(first[i], 255, 0.16 * lead);
  px[3] = 255 * clamp01(light);
};

// Masks keep one flat colour and put the shape in alpha, so they work as a plain `map` and in the shaders below.
// Half a step of noise stops 8-bit rings on a big quad; it dies out with the shape, so the border is exactly zero.
const mask = (white, shape) => {
  const random = seeded(71);
  return (u, v, px) => {
    const a = clamp01(shape(u * 2 - 1, v * 2 - 1)) * 255;
    px[0] = px[1] = px[2] = white ? 255 : 0;
    px[3] = a + (random() - 0.5) * Math.min(1, a);
  };
};
const window2 = r2 => (r2 < 1 ? (1 - r2) * (1 - r2) : 0); // reaches zero with a zero slope: no visible rim
const contactMask = () => mask(false, (x, y) => window2(x * x + y * y));
const haloMask = () => mask(true, (x, y) => {
  const r2 = x * x + y * y;
  return (0.56 * Math.exp(-r2 * 24) + 0.44 * Math.exp(-r2 * 2.4)) * window2(r2);
});
const rayMask = () => mask(true, (x, y) => {
  const beams = 0.8 + 0.13 * Math.sin(x * 9.4 + 0.6) + 0.07 * Math.sin(x * 23 + 2);
  return window2(x * x) * beams * smooth(-1, 0.35, y) * (0.62 + 0.38 * y) * (1 - smooth(0.8, 0.98, y));
});

function paint(T, size, pixel, { albedo = false, tile = false } = {}) {
  let canvas = null, ctx = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    ctx = canvas.getContext('2d');
  } catch (_) { /* Node, or a browser that refuses another canvas. */ }
  if (!ctx) return null;
  const image = ctx.createImageData(size, size), { data } = image, px = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    px[3] = 255;
    pixel((x + 0.5) / size, 1 - (y + 0.5) / size, px);
    data[i] = px[0]; data[i + 1] = px[1]; data[i + 2] = px[2]; data[i + 3] = px[3]; // rounds and clamps by itself
  }
  ctx.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  if (albedo) tex.colorSpace = T.SRGBColorSpace;
  if (tile) { tex.wrapS = tex.wrapT = REPEAT; tex.anisotropy = 4; } // floors are seen at a low angle
  return tex;
}

// ==================== PROCEDURAL PBR NORMAL & ROUGHNESS MAPS ====================
// Pure Uint8Array DataTextures built lazily so normal and roughness maps work in WebGL2 and headless Node alike.
const ashlarPbr = ({ noise, fbm, pick }) => (u, v, out) => {
  let row = 0, foot = 0;
  while (row < COURSES.length - 1 && v >= foot + COURSES[row].h) foot += COURSES[row++].h;
  const { h, joints } = COURSES[row], n = joints.length;
  let k = n - 1;
  while (k >= 0 && u < joints[k]) k--;
  const left = k < 0 ? joints[n - 1] - 1 : joints[k], right = k === n - 1 ? joints[0] + 1 : joints[k + 1];
  const block = row * 8 + (k + n) % n;
  const below = v - foot, above = h - below, dx = Math.min(u - left, right - u), dy = Math.min(below, above);
  const worn = 0.022, cx = worn - dx, cy = worn - dy;
  const d = (cx > 0 && cy > 0 ? worn - Math.sqrt(cx * cx + cy * cy) : Math.min(dx, dy)) + (fbm(u, v, 20, 3, 5) - 0.5) * 0.012;
  const face = smooth(0.004, 0.011, d), bevel = smooth(0.003, 0.036, d);
  const grain = (fbm(u, v, 8, 4, 1) - 0.5) * 0.16 + (noise(u, v, 64, 64, 2) - 0.5) * 0.07;
  const chisel = 0.011 * Math.sin(TAU * (22 * u + 46 * v + 1.5 * noise(u, v, 9, 9, 7)));
  const pits = smooth(0.66, 0.8, 0.5 * noise(u, v, 46, 46, 3) + 0.3 * noise(u, v, 91, 91, 8) + 0.2 * noise(u, v, 23, 23, 9));
  const mortar = 0.1 + 0.08 * noise(u, v, 64, 64, 4);
  const stoneH = clamp01(0.66 + 0.16 * bevel + 0.07 * pick(block) + grain + chisel - 0.2 * pits);
  out[0] = mix(mortar, stoneH, face);
  out[1] = mix(0.95, clamp01(0.72 + 0.14 * pits + 0.1 * (1 - bevel) + (noise(u, v, 32, 32, 6) - 0.5) * 0.12), face);
};

const obsidianPbr = ({ noise, fbm, pick }) => (u, v, out) => {
  const tx = u * 2, ty = v * 2, ix = Math.floor(tx), iy = Math.floor(ty), x = tx - ix, y = ty - iy, tile = ix + iy * 2;
  const d = Math.min(x, 1 - x, y, 1 - y), face = smooth(0.007, 0.014, d);
  const su = u + pick(tile + 3), sv = v + pick(tile + 9), warp = fbm(su, sv, 4, 5) - 0.5;
  const line = (f, layer, bend, thin) => {
    const s = 1 - Math.abs(2 * noise(su + warp * bend, sv - warp * bend * 0.8, f, f, layer) - 1);
    return smooth(1 - thin, 1, s);
  };
  const breakup = smooth(0.34, 0.66, fbm(su, sv, 6, 3, 9));
  const gold = line(4, 11, 0.42, 0.06) * breakup;
  const cyan = line(5, 15, 0.5, 0.045) * (1 - breakup) + 0.22 * line(11, 19, 0.3, 0.09);
  const bevel = smooth(0.011, 0.028, d);
  const ripple = (fbm(su, sv, 6, 3, 12) - 0.5) * 0.06;
  const wet = fbm(su, sv, 4, 3, 14);
  out[0] = mix(0.1, clamp01(0.78 + 0.08 * bevel + 0.05 * pick(tile + 18) + ripple + 0.045 * (gold + cyan)), face);
  out[1] = mix(0.88, clamp01(0.13 + 0.14 * wet + 0.12 * gold + 0.08 * cyan + 0.06 * (1 - bevel)), face);
};

const goldTrimPbr = ({ noise, fbm }) => (u, v, out) => {
  const brush = 0.5 * noise(u, v, 3, 128) + 0.32 * noise(u, v, 9, 128, 1) + 0.18 * noise(u, v, 40, 128, 2);
  const cut = filigree(u, v);
  const patina = smooth(0.45, 0.8, fbm(u, v, 4, 4, 3));
  const band = Math.sin(PI * v);
  out[0] = clamp01(0.72 + 0.12 * band * band + 0.06 * (brush - 0.5) - 0.52 * cut - 0.05 * patina);
  out[1] = clamp01(0.2 + 0.12 * (1 - brush) + 0.28 * patina + 0.34 * cut);
};

const parchmentPbr = ({ noise, fbm }) => (u, v, out) => {
  const threads = 64, x = u * threads, y = v * threads, ix = Math.floor(x), iy = Math.floor(y);
  const across = Math.sin(PI * (x - ix)), along = Math.sin(PI * (y - iy)), over = (ix + iy) % 2 === 0;
  const weave = over ? across * (0.62 + 0.38 * along) : along * (0.62 + 0.38 * across);
  const a = Math.abs((((u + v) * 4) % 1) - 0.5), b = Math.abs(((((u - v) * 4) % 1) + 1) % 1 - 0.5);
  const lozenge = 1 - smooth(0.018, 0.045, Math.min(a, b)), knot = 1 - smooth(0.05, 0.085, Math.max(0.5 - a, 0.5 - b));
  const gilt = 0.34 * Math.max(lozenge, knot) * (over ? 1 : 0.6);
  const crease = (fbm(u, v, 5, 4, 3) - 0.5) * 0.22;
  out[0] = clamp01(0.44 + 0.22 * weave + crease + 0.08 * gilt);
  out[1] = mix(clamp01(0.8 + 0.1 * (1 - weave) + (noise(u, v, 16, 16, 5) - 0.5) * 0.08), 0.44, gilt);
};

function buildPbrPair(T, size, sample, strength) {
  const count = size * size, height = new Float32Array(count);
  const roughData = new Uint8Array(count * 4), normData = new Uint8Array(count * 4);
  const out = [0, 0];
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size; // DataTexture defaults to flipY = false, so row y matches +v directly.
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      sample((x + 0.5) / size, v, out);
      height[idx] = out[0];
      const rb = Math.round(clamp01(out[1]) * 255), o = idx * 4;
      roughData[o] = roughData[o + 1] = roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }
  const maskBits = size - 1;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & maskBits, yp = (y + 1) & maskBits;
    const rowM = ym * size, rowC = y * size, rowP = yp * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & maskBits, xp = (x + 1) & maskBits;
      const dhdu = (height[rowM + xp] + 2 * height[rowC + xp] + height[rowP + xp])
        - (height[rowM + xm] + 2 * height[rowC + xm] + height[rowP + xm]);
      const dhdv = (height[rowP + xm] + 2 * height[rowP + x] + height[rowP + xp])
        - (height[rowM + xm] + 2 * height[rowM + x] + height[rowM + xp]);
      let nx = -dhdu * strength, ny = -dhdv * strength, nz = 1;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv; ny *= inv; nz *= inv;
      const o = (rowC + x) * 4;
      normData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      normData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normData[o + 3] = 255;
    }
  }
  const makeTex = data => {
    const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType);
    tex.colorSpace = T.LinearSRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return { normal: makeTex(normData), rough: makeTex(roughData) };
}

const PBR_BUILDERS = {
  ashlar: { fn: ashlarPbr, size: 256, strength: 2.5 },
  obsidian: { fn: obsidianPbr, size: 256, strength: 2.2 },
  goldTrim: { fn: goldTrimPbr, size: 256, strength: 3.0 },
  parchment: { fn: parchmentPbr, size: 256, strength: 1.15 },
};

const PBR_PRESETS = {
  ashlar: { roughness: 1.0, fallbackRoughness: 0.84, metalness: 0.04, normalScale: 1.05, envMapIntensity: 0.72 },
  obsidian: { roughness: 1.0, fallbackRoughness: 0.22, metalness: 0.1, normalScale: 0.65, envMapIntensity: 1.25 },
  goldTrim: { roughness: 1.0, fallbackRoughness: 0.3, metalness: 0.86, normalScale: 0.95, envMapIntensity: 1.45 },
  parchment: { roughness: 1.0, fallbackRoughness: 0.86, metalness: 0.02, normalScale: 0.55, envMapIntensity: 0.55 },
};

/**
 * The surface maps, painted once per stage. Without a 2D canvas (Node) every CanvasTexture map is null, and every
 * builder below accepts null. Paired Sobel normal maps and grayscale roughness maps (ashlarNormal/ashlarRough,
 * obsidianNormal/obsidianRough, goldTrimNormal/goldTrimRough, parchmentNormal/parchmentRough) are pure DataTextures
 * built lazily on first access so they work with or without a DOM canvas and are freed once by dispose().
 *   ashlar, obsidian, goldTrim, parchment: tileable sRGB colour maps. Set tex.repeat for the size of the stones.
 *     ashlar and parchment are pale on purpose, so material.color or vertex colours can tint them.
 *   stainedCaustic: sRGB colour with the light in alpha. Lay it on a floor with AdditiveBlending, transparent.
 *   contactShadow (black), godRay and bloomHalo (white): the shape is in alpha.
 */
export function createGothicTextures(T) {
  const grain = periodicNoise(1163), surface = { albedo: true, tile: true };
  const maps = {
    ashlar: paint(T, 512, ashlarStone(grain), surface),
    obsidian: paint(T, 512, obsidianMarble(grain), surface),
    goldTrim: paint(T, 256, brushedGold(grain), surface),
    parchment: paint(T, 256, wovenParchment(grain), surface),
    stainedCaustic: paint(T, 256, roseWindow(grain), { albedo: true }),
    contactShadow: paint(T, 128, contactMask()),
    godRay: paint(T, 128, rayMask()),
    bloomHalo: paint(T, 128, haloMask()),
  };
  const made = Object.values(maps).filter(Boolean);
  const pbrCache = {};
  let disposed = false;
  function getPbr(kind, slot) {
    if (disposed) return null;
    if (!pbrCache[kind]) {
      const spec = PBR_BUILDERS[kind];
      const pair = buildPbrPair(T, spec.size, spec.fn(grain), spec.strength);
      pbrCache[kind] = pair;
      made.push(pair.normal, pair.rough);
    }
    return pbrCache[kind][slot];
  }
  return {
    ...maps,
    get ashlarNormal() { return getPbr('ashlar', 'normal'); },
    get ashlarRough() { return getPbr('ashlar', 'rough'); },
    get obsidianNormal() { return getPbr('obsidian', 'normal'); },
    get obsidianRough() { return getPbr('obsidian', 'rough'); },
    get goldTrimNormal() { return getPbr('goldTrim', 'normal'); },
    get goldTrimRough() { return getPbr('goldTrim', 'rough'); },
    get parchmentNormal() { return getPbr('parchment', 'normal'); },
    get parchmentRough() { return getPbr('parchment', 'rough'); },
    dispose() {
      disposed = true;
      for (const tex of made) tex.dispose();
      made.length = 0;
    },
  };
}

/**
 * Physically-based MeshStandardMaterial pre-wired to createGothicTextures(T) albedo, Sobel normal and roughness maps.
 *   kind: 'ashlar' | 'obsidian' | 'goldTrim' | 'parchment'
 *   opts: optional overrides (color, roughness, metalness, normalScale as scalar/Vector2/[x,y], envMapIntensity, etc.).
 */
export function createPbrMaterial(T, textures, kind = 'ashlar', opts = {}) {
  const key = PBR_PRESETS[kind] ? kind : 'ashlar';
  const preset = PBR_PRESETS[key];
  const map = opts.map !== undefined ? opts.map : (textures?.[key] || null);
  const normalMap = opts.normalMap !== undefined ? opts.normalMap : (textures?.[`${key}Normal`] || null);
  const roughnessMap = opts.roughnessMap !== undefined ? opts.roughnessMap : (textures?.[`${key}Rough`] || null);
  const nsOpt = opts.normalScale;
  const normalScale = nsOpt == null
    ? new T.Vector2(preset.normalScale, preset.normalScale)
    : typeof nsOpt === 'number'
      ? new T.Vector2(nsOpt, nsOpt)
      : Array.isArray(nsOpt)
        ? new T.Vector2(nsOpt[0], nsOpt[1])
        : new T.Vector2(nsOpt.x, nsOpt.y);
  const params = {
    ...opts,
    map,
    normalMap,
    normalScale,
    roughnessMap,
    roughness: opts.roughness !== undefined ? opts.roughness : (roughnessMap ? preset.roughness : preset.fallbackRoughness),
    metalness: opts.metalness !== undefined ? opts.metalness : preset.metalness,
    envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : preset.envMapIntensity,
  };
  return new T.MeshStandardMaterial(params);
}

// ==================== OCCLUSION ====================
/**
 * Bakes soft occlusion into the vertex colours: dark at the foot, on undersides and near the vertical axis, where
 * parts meet. The material needs vertexColors: true.
 *   floorY, height: where the gradient starts and how far up it reaches; by default the geometry's own extent.
 *   radialWeight: how much the inner vertices darken. Faces that look up at the sky are spared.
 * Existing colours are multiplied, so bake a geometry once: a second call darkens it again.
 */
export function bakeVertexAO(geometry, { min = 0.54, max = 1.0, floorY = null, height = null, radialWeight = 0.24 } = {}) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, old = geometry.attributes.color;
  if (!p || !p.count) return geometry;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, foot = floorY ?? y0, span = height ?? y1 - foot;
  let reach = 0;
  for (let i = 0; i < p.count; i++) reach = Math.max(reach, (p.getX(i) - cx) ** 2 + (p.getZ(i) - cz) ** 2);
  reach = Math.sqrt(reach);

  // Bytes and shared buffers are copied into floats first; a float colour attribute is reused as it is.
  const reuse = old && old.array instanceof Float32Array && !old.isInterleavedBufferAttribute;
  const size = old ? old.itemSize : 3, color = reuse ? old : new Float32BufferAttribute(p.count * size, size);
  for (let i = 0; i < p.count; i++) {
    const up = n ? n.getY(i) : 0;
    const rise = span > 1e-6 ? clamp01((p.getY(i) - foot) / span) : 1; // a flat sheet has no foot
    const inner = reach > 1e-6 ? 1 - Math.sqrt((p.getX(i) - cx) ** 2 + (p.getZ(i) - cz) ** 2) / reach : 0;
    let open = 1 - (1 - rise) * (1 - rise);
    open *= 1 - radialWeight * inner * (1 - Math.max(0, up));
    open *= 1 - 0.42 * Math.max(0, -up);
    const ao = mix(min, max, clamp01(open));
    color.setXYZ(i, clamp01((old ? old.getX(i) : 1) * ao), clamp01((old ? old.getY(i) : 1) * ao), clamp01((old ? old.getZ(i) : 1) * ao));
    if (!reuse && size === 4) color.setW(i, old.getW(i));
  }
  if (reuse) color.needsUpdate = true; else geometry.setAttribute('color', color);
  return geometry;
}

/**
 * A soft dark disc under a figure. Pass textures.contactShadow. Move it with the figure but keep it on the floor;
 * for a jump, shrink mesh.scale and material.opacity.
 * Without a texture the quad would be a black square, so the mesh starts hidden.
 */
export function createContactShadow(T, tex, { radius = 1.0, opacity = 0.54, y = 0.015 } = {}) {
  const mesh = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2), new T.MeshBasicMaterial({
    map: tex || null, color: 0x000000, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  mesh.rotation.x = -PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 1;
  mesh.visible = !!tex;
  return mesh;
}

// ==================== SHADERS ====================
// Every pow() base below is held above zero: a negative or zero base is undefined in GLSL and shows up as black
// or flashing pixels on some phones. No smoothstep() has its edges reversed, for the same reason.
const fogUniforms = T => ({ fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 } });

/**
 * Polished, slightly wet cathedral stone: grazing-angle sheen, slabs that each tilt a little, and two brazier
 * flames mirrored in them. Works on any floor-like geometry that faces up and follows scene.fog.
 *   warmPos1, warmPos2: world positions of the flames. radius > 0 fades the edge out, in world units from the mesh origin.
 *   Per frame: material.uniforms.uTime.value = elapsed (leave it alone for reduced motion).
 * With opacity below 1 or a radius the floor joins the transparent pass: give its mesh renderOrder = -1, so that
 * glows and shadows lying on it are drawn after it.
 */
export function createReflectiveFloorShader(T, {
  baseColor = 0x101830, sheenColor = 0x6288c8, warmColor = 0xffb85c, warmPos1 = [-4.2, 1.8, -1.5], warmPos2 = [4.2, 1.8, -1.5],
  reflectivity = 0.42, opacity = 0.94, radius = 0,
} = {}) {
  const layered = opacity < 1 || radius > 0;
  return new T.ShaderMaterial({
    transparent: layered, depthWrite: !layered, fog: true,
    uniforms: {
      ...fogUniforms(T),
      uTime: { value: 0 },
      uBaseColor: { value: new T.Color(baseColor) }, uSheenColor: { value: new T.Color(sheenColor) }, uWarmColor: { value: new T.Color(warmColor) },
      uWarmPos1: { value: take(new T.Vector3(), warmPos1) }, uWarmPos2: { value: take(new T.Vector3(), warmPos2) },
      uReflectivity: { value: reflectivity }, uOpacity: { value: opacity }, uRadius: { value: radius },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vUp;
      #include <fog_pars_vertex>
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vLocal = world.xyz - modelMatrix[3].xyz;
        vUp = mat3(modelMatrix) * normal;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vUp;
      uniform vec3 uBaseColor, uSheenColor, uWarmColor, uWarmPos1, uWarmPos2;
      uniform float uTime, uReflectivity, uOpacity, uRadius;
      #include <fog_pars_fragment>
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
      }
      // The half vector stretches the mirrored flame towards the viewer, as real wet stone does.
      float flame(vec3 lamp, vec3 N, vec3 V, float gloss, float seed) {
        vec3 path = lamp - vWorld;
        float reach = max(length(path), 0.001);
        float facing = max(dot(N, normalize(path / reach + V)), 0.0001);
        float mirror = pow(max(facing, 0.0001), mix(70.0, 420.0, gloss)) * (0.5 + gloss);
        float spill = pow(max(facing, 0.0001), 20.0) * 0.2;
        float flicker = 0.86 + 0.09 * sin(uTime * 8.3 + seed) + 0.05 * sin(uTime * 13.7 + seed * 2.1);
        return (mirror + spill) * flicker / (1.0 + reach * reach * 0.035);
      }
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        vec2 cell = vLocal.xz / 1.25 + 0.5, slab = floor(cell), inside = abs(fract(cell) - 0.5), blur = fwidth(cell);
        float pixel = max(blur.x, blur.y), lot = hash(slab + 7.0);
        float seam = 1.0 - smoothstep(0.007, 0.015 + pixel, 0.5 - max(inside.x, inside.y));
        seam *= 1.0 - smoothstep(0.1, 0.4, pixel); // far joints fade instead of shimmering
        float grain = 0.65 * noise(vLocal.xz * 2.3) + 0.35 * noise(vLocal.xz * 8.9 + 4.0);
        float gloss = clamp(1.02 - 0.75 * grain + 0.3 * (lot - 0.5) - seam, 0.0, 1.0);

        vec3 tilt = vec3(hash(slab) - 0.5, 0.0, hash(slab + 3.0) - 0.5) * 0.02;
        tilt.xz += (vec2(noise(vLocal.xz * 3.4 + 11.0), noise(vLocal.xz * 3.4 + 29.0)) - 0.5) * 0.045;
        vec3 N = normalize(normalize(vUp) + tilt);
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.0);

        float crack = 1.0 - abs(2.0 * noise(vLocal.xz * 0.9 + grain * 1.6 + lot * 19.0) - 1.0);
        vec3 color = uBaseColor * (0.74 + 0.4 * grain + 0.16 * lot);
        color += uSheenColor * pow(max(crack, 0.0001), 34.0) * 0.07;
        color *= 1.0 - 0.6 * seam;
        color += uSheenColor * fresnel * uReflectivity * (0.35 + 0.65 * gloss);
        float fire = flame(uWarmPos1, N, V, gloss, 0.0) + flame(uWarmPos2, N, V, gloss, 2.4);
        color += uWarmColor * fire * uReflectivity * (0.9 + 2.2 * fresnel) * (1.0 - 0.75 * seam);

        float alpha = uOpacity;
        if (uRadius > 0.0) alpha *= 1.0 - smoothstep(uRadius * 0.8, uRadius, length(vLocal.xz));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Cloth and ivy in the wind, on a Mesh or an InstancedMesh (instanceColor tints it when present). Each banner sways
 * out of step, by its place in the world. The geometry needs uv and enough segments along the free direction,
 * for example PlaneGeometry(1, 2.4, 6, 14).
 *   anchor: the edge that never moves. 'top' for hanging banners and ivy, 'left' for pennants on a pole, 'bottom' for tufts.
 *   Per frame: material.uniforms.uTime.value = elapsed. For reduced motion leave it alone or set uSway to 0.
 */
export function createWindBannerShader(T, { baseColor = 0x3b1d5e, tipColor = 0xd9a84e, sway = 0.14, speed = 1.8, anchor = 'top' } = {}) {
  const free = { left: 'uv.x', bottom: 'uv.y' }[anchor] || '1.0 - uv.y';
  return new T.ShaderMaterial({
    side: T.DoubleSide, fog: true,
    uniforms: {
      ...fogUniforms(T),
      uTime: { value: 0 }, uSway: { value: sway }, uSpeed: { value: speed },
      uBaseColor: { value: new T.Color(baseColor) }, uTipColor: { value: new T.Color(tipColor) },
    },
    vertexShader: `
      uniform float uTime, uSway, uSpeed;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vFree;
      varying float vFold;
      #include <fog_pars_vertex>
      float wind(float t, float free, float across) {
        return sin(t - free * 4.6 + across * 1.1) + 0.38 * sin(t * 2.3 - free * 8.7 + across * 2.9);
      }
      void main() {
        mat4 place = modelMatrix;
        vTint = vec3(1.0);
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        vUv = uv;
        vFree = clamp(${free}, 0.0, 1.0);
        float hold = vFree * vFree * (1.6 - 0.6 * vFree); // zero, and flat, at the fixed edge
        float t = uTime * uSpeed + dot(place[3].xyz, vec3(1.7, 0.9, 2.3));
        float across = ${anchor === 'left' ? 'uv.y' : 'uv.x'} * 2.0 - 1.0;
        float push = wind(t, vFree, across);
        vFold = (push - wind(t, vFree - 0.12, across)) * min(1.0, vFree * 2.5) * min(1.0, uSway * 7.0);
        vec3 moved = position;
        moved.z += push * hold * uSway;
        moved.${anchor === 'left' ? 'y' : 'x'} += sin(t * 0.7 + 1.3) * hold * uSway * 0.35;
        vec4 mvPosition = viewMatrix * place * vec4(moved, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uBaseColor, uTipColor;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vFree;
      varying float vFold;
      #include <fog_pars_fragment>
      void main() {
        vec3 color = mix(uBaseColor, uTipColor, smoothstep(0.62, 1.0, vFree) * 0.85);
        float side = abs(${anchor === 'left' ? 'vUv.y' : 'vUv.x'} - 0.5) * 2.0;
        color = mix(color, uTipColor, smoothstep(0.86, 0.9, side) * 0.7); // the woven border
        float light = 0.82 + 0.42 * clamp(gl_FrontFacing ? vFold : -vFold, -1.0, 1.0);
        light *= 0.74 + 0.26 * smoothstep(0.0, 0.22, vFree); // shaded under the rail
        gl_FragColor = vec4(color * vTint * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// The lights below are added to the picture that is already there, so they skip the tone curve and the fog. Colour
// goes in RGB and the strength in alpha.
const glow = (T, extra) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, ...extra });

/**
 * A cone of dusty light, open at both ends, centred on its own origin. Pass textures.godRay (or null).
 * The edge melts away because the wall is brightest where it faces the viewer. It also fades close to the camera.
 *   Per frame, if wanted: material.uniforms.uTime.value = elapsed makes the beams drift. uOpacity sets the strength.
 */
export function createVolumetricShaft(T, tex, { color = 0xffe0a3, opacity = 0.16, radiusTop = 0.6, radiusBottom = 2.8, height = 10.0 } = {}) {
  const mesh = new T.Mesh(new T.CylinderGeometry(radiusTop, radiusBottom, height, 48, 1, true), glow(T, {
    side: T.DoubleSide,
    defines: tex ? { USE_RAY_MAP: '' } : {},
    uniforms: { uMap: { value: tex || null }, uColor: { value: new T.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWall;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vWall = normalMatrix * normal;
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWall;
      varying vec3 vView;
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity, uTime;
      void main() {
        float facing = abs(dot(normalize(vWall), normalize(vView)));
        float edge = pow(max(facing, 0.0001), 1.7);
        // Mirrored steps around the cone: the beams never show a seam.
        float turn = vUv.x + uTime * 0.006, beam = abs(fract(turn * 5.0) * 2.0 - 1.0);
        #ifdef USE_RAY_MAP
          float body = texture2D(uMap, vec2(0.24 + 0.52 * beam, vUv.y)).a;
        #else
          float body = (0.7 + 0.3 * beam) * smoothstep(0.0, 0.68, vUv.y) * (0.24 + 0.76 * vUv.y) * (1.0 - smoothstep(0.93, 1.0, vUv.y));
        #endif
        float slow = abs(fract(turn * 2.0 + 0.3) * 2.0 - 1.0);
        float near = smoothstep(0.4, 2.6, length(vView));
        gl_FragColor = vec4(uColor, uOpacity * edge * body * (0.72 + 0.56 * slow) * near);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * A glow that always faces the camera; the GPU turns it, so there is nothing to update. Pass textures.bloomHalo (or null).
 * size is the full width in world units. mesh.scale and the uniforms uColor and uOpacity can pulse it.
 * It is drawn as if it stood a little nearer, so the lamp in its middle does not cut a hard line through it.
 */
export function createBloomHalo(T, tex, { color = 0xffd166, size = 1.4, opacity = 0.68 } = {}) {
  const mesh = new T.Mesh(new T.PlaneGeometry(size, size), glow(T, {
    defines: tex ? { USE_HALO_MAP: '' } : {},
    uniforms: { uMap: { value: tex || null }, uColor: { value: new T.Color(color) }, uOpacity: { value: opacity }, uLift: { value: size * 0.35 } },
    vertexShader: `
      uniform float uLift;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec2 grow = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy * grow;
        gl_Position = projectionMatrix * mv;
        float lift = clamp(uLift * grow.x, 0.0, max(-mv.z * 0.5, 0.0));
        vec4 nearer = projectionMatrix * vec4(mv.xy, mv.z + lift, 1.0);
        gl_Position.z = nearer.z / nearer.w * gl_Position.w; // depth only: size and place stay the same
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        #ifdef USE_HALO_MAP
          float a = texture2D(uMap, vUv).a;
        #else
          vec2 p = vUv * 2.0 - 1.0;
          float r2 = dot(p, p), rim = max(1.0 - r2, 0.0);
          float a = (0.56 * exp(-r2 * 24.0) + 0.44 * exp(-r2 * 2.4)) * rim * rim;
        #endif
        gl_FragColor = vec4(mix(uColor, vec3(1.0), a * a * 0.45), a * uOpacity);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 3;
  return mesh;
}

/**
 * Drifting motes in a box: soft discs that rise slowly, wander and breathe. One draw, moved entirely by the GPU.
 *   bounds: full width, height and depth. size: pixels across the bright part at ten units from the camera, before
 *   the pixel ratio; the faint disc around it is twice as wide.
 *   update(dt, elapsed, reducedMotion): elapsed is the stage's own clock; with reducedMotion every mote holds still.
 *   dispose() also takes the points out of the scene.
 */
export function createFireflyField(T, {
  count = 52, bounds = [14, 6, 12], center = [0, 2.6, 0], color = 0xffe08a, altColor = 0x8ad8ff, size = 5.5,
} = {}) {
  const random = seeded(947), pos = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = center[k] + (random() - 0.5) * bounds[k];
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = random(); // phase, pace, size, colour
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  const uniforms = {
    uTime: { value: 0 }, uSize: { value: size }, uPixelRatio: { value: 1 },
    uFloor: { value: center[1] - bounds[1] / 2 }, uHeight: { value: Math.max(bounds[1], 0.001) },
    uColor: { value: new T.Color(color) }, uAltColor: { value: new T.Color(altColor) },
  };
  const material = glow(T, {
    uniforms,
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime, uSize, uPixelRatio, uFloor, uHeight;
      uniform vec3 uColor, uAltColor;
      varying vec3 vTint;
      varying float vLight;
      void main() {
        float rise = fract((position.y - uFloor) / uHeight + uTime * (0.005 + 0.013 * aSeed.y));
        float t = uTime * (0.22 + 0.4 * aSeed.y) + aSeed.x * 6.2831853;
        vec3 p = vec3(position.x + 0.5 * sin(t) + 0.13 * sin(t * 2.7), uFloor + rise * uHeight + 0.12 * sin(t * 1.7), position.z + 0.5 * cos(t * 0.83));
        float breath = 0.6 + 0.4 * sin(uTime * (0.9 + 1.6 * aSeed.y) + aSeed.x * 41.0);
        vLight = breath * smoothstep(0.0, 0.14, rise) * (1.0 - smoothstep(0.84, 1.0, rise)); // no pop when it starts again
        vTint = mix(uColor, uAltColor, step(0.62, aSeed.w));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPixelRatio * clamp(uSize * (0.9 + 2.0 * aSeed.z) * 10.0 / max(-mv.z, 0.5), 2.0, 72.0);
      }`,
    fragmentShader: `
      varying vec3 vTint;
      varying float vLight;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float core = pow(max(1.0 - r, 0.0001), 2.4), disc = 1.0 - smoothstep(0.5, 1.0, r);
        gl_FragColor = vec4(vTint, vLight * (0.74 * core + 0.17 * disc));
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false; // the motes wander outside the box that was measured
  points.renderOrder = 3;
  points.onBeforeRender = renderer => { uniforms.uPixelRatio.value = renderer.getPixelRatio(); };
  return {
    points,
    update(dt, elapsed, reducedMotion = false) {
      if (!reducedMotion) uniforms.uTime.value = Number.isFinite(elapsed) ? elapsed : uniforms.uTime.value + dt;
    },
    setColors(c1, c2) {
      if (c1 != null) uniforms.uColor.value.set(c1);
      if (c2 != null) uniforms.uAltColor.value.set(c2);
    },
    dispose() { points.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}

// ==================== CAMERA ====================
/**
 * A camera with weight: it glides to its target at the same speed on every frame rate, and breathes a little.
 *   setTarget(pos, lookAt): Vector3 or [x, y, z]; copied, so the caller can reuse its own. Leave one out to keep it.
 *   impulse(dx, dy, dz): a knock in world units that dies away in about half a second.
 *   snap(): go to the target at once, for a scene change.
 * With reducedMotion there is no breathing and no knock. The rig owns camera.position and the view direction.
 */
export function createDampedCameraRig(camera, { stiffness = 5.5, swayX = 0.14, swayY = 0.08, swaySpeed = 0.45, reducedMotion = false } = {}) {
  const at = new Vector3().copy(camera.position), look = new Vector3(0, 0, -10).applyQuaternion(camera.quaternion).add(at);
  const goalAt = new Vector3().copy(at), goalLook = new Vector3().copy(look), knock = new Vector3();
  let clock = 0;
  function pose() {
    camera.position.copy(at).add(knock);
    if (!reducedMotion) {
      const fx = look.x - at.x, fz = look.z - at.z, flat = Math.sqrt(fx * fx + fz * fz) || 1;
      const side = Math.sin(clock * swaySpeed) * swayX / flat; // along the camera's own right, whatever way it faces
      camera.position.x -= fz * side;
      camera.position.z += fx * side;
      camera.position.y += Math.sin(clock * swaySpeed * 1.7 + 0.8) * swayY;
    }
    camera.lookAt(look);
  }
  return {
    setTarget(pos, lookAt) { take(goalAt, pos); take(goalLook, lookAt); },
    impulse(dx = 0, dy = 0, dz = 0) {
      if (reducedMotion) return;
      knock.x += dx; knock.y += dy; knock.z += dz;
    },
    update(dt, elapsed) {
      const step = dt > 0 ? dt : 0, k = 1 - Math.exp(-stiffness * step);
      clock = Number.isFinite(elapsed) ? elapsed : clock + step;
      at.lerp(goalAt, k);
      look.lerp(goalLook, k);
      knock.multiplyScalar(Math.exp(-9 * step));
      pose();
    },
    snap() { at.copy(goalAt); look.copy(goalLook); knock.set(0, 0, 0); pose(); },
  };
}

// ==================== PROCEDURAL HDRI SKY + PMREM ====================
const HDRI_PRESETS = {
  twilight: {
    zenith: [0.05, 0.08, 0.2], mid: [0.16, 0.22, 0.44], horizon: [0.88, 0.56, 0.42],
    ground: [0.07, 0.06, 0.11], bounce: [0.46, 0.25, 0.14],
    sunDir: [0.42, 0.26, -0.87], sunColor: [1.0, 0.84, 0.66], sunStrength: 1.15,
    cloudColor: [0.76, 0.56, 0.62], cloudAmount: 0.52, stars: 0.65,
  },
  dawn: {
    zenith: [0.11, 0.24, 0.48], mid: [0.42, 0.49, 0.68], horizon: [1.0, 0.74, 0.47],
    ground: [0.14, 0.11, 0.1], bounce: [0.54, 0.37, 0.23],
    sunDir: [-0.52, 0.22, -0.82], sunColor: [1.0, 0.91, 0.72], sunStrength: 1.35,
    cloudColor: [0.98, 0.79, 0.6], cloudAmount: 0.46, stars: 0.0,
  },
  storm: {
    zenith: [0.05, 0.07, 0.12], mid: [0.12, 0.18, 0.28], horizon: [0.44, 0.58, 0.72],
    ground: [0.05, 0.07, 0.1], bounce: [0.16, 0.24, 0.34],
    sunDir: [0.22, 0.44, -0.87], sunColor: [0.72, 0.88, 1.0], sunStrength: 0.85,
    cloudColor: [0.36, 0.46, 0.58], cloudAmount: 0.82, stars: 0.0,
  },
  citadel: {
    zenith: [0.03, 0.06, 0.16], mid: [0.12, 0.17, 0.38], horizon: [0.48, 0.66, 0.92],
    ground: [0.06, 0.06, 0.12], bounce: [0.44, 0.3, 0.16],
    sunDir: [0.3, 0.52, -0.8], sunColor: [0.94, 0.9, 1.0], sunStrength: 1.25,
    cloudColor: [0.48, 0.58, 0.86], cloudAmount: 0.38, stars: 0.9,
  },
  cathedral: {
    zenith: [0.05, 0.09, 0.2], mid: [0.15, 0.21, 0.39], horizon: [0.85, 0.54, 0.3],
    ground: [0.08, 0.05, 0.07], bounce: [0.6, 0.32, 0.14],
    sunDir: [0.12, 0.46, -0.88], sunColor: [1.0, 0.82, 0.55], sunStrength: 1.2,
    cloudColor: [0.68, 0.5, 0.42], cloudAmount: 0.42, stars: 0.35,
  },
  boss: {
    zenith: [0.07, 0.02, 0.11], mid: [0.28, 0.06, 0.18], horizon: [0.84, 0.24, 0.16],
    ground: [0.07, 0.02, 0.04], bounce: [0.58, 0.15, 0.09],
    sunDir: [0.0, 0.28, -0.96], sunColor: [1.0, 0.48, 0.24], sunStrength: 1.25,
    cloudColor: [0.46, 0.12, 0.22], cloudAmount: 0.78, stars: 0.25,
  },
};

function paintHdriPixels(data, width, height, presetName) {
  const p = HDRI_PRESETS[presetName] || HDRI_PRESETS.twilight;
  const sl = Math.hypot(p.sunDir[0], p.sunDir[1], p.sunDir[2]) || 1;
  const sx = p.sunDir[0] / sl, sy = p.sunDir[1] / sl, sz = p.sunDir[2] / sl;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height; // flipY = false: y = 0 is nadir (-1), y = height-1 is zenith (+1).
    const elev = (v - 0.5) * PI;
    const sinE = Math.sin(elev), cosE = Math.cos(elev);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const az = (u - 0.5) * TAU;
      const dx = cosE * Math.cos(az), dy = sinE, dz = cosE * Math.sin(az);

      let r, g, b;
      if (dy >= 0) {
        const low = smooth(0, 0.34, dy), high = smooth(0.18, 0.92, dy);
        r = mix(mix(p.horizon[0], p.mid[0], low), p.zenith[0], high);
        g = mix(mix(p.horizon[1], p.mid[1], low), p.zenith[1], high);
        b = mix(mix(p.horizon[2], p.mid[2], low), p.zenith[2], high);

        // Seamless cloud strata evaluated from 3D direction projected onto a gentle sky plane.
        const inv = 1 / (dy + 0.22);
        const cx = dx * inv * 1.15, cz = dz * inv * 1.15;
        const cloudField = fbm2(cx + 3.1, cz - 2.4, 4);
        const cloudMask = smooth(0.46, 0.78, cloudField) * smooth(0.02, 0.2, dy) * (1 - smooth(0.75, 0.98, dy)) * p.cloudAmount;
        const sunSide = 0.5 + 0.5 * clamp01(dx * sx + dy * sy + dz * sz);
        r = mix(r, p.cloudColor[0] * (0.75 + 0.45 * sunSide), cloudMask);
        g = mix(g, p.cloudColor[1] * (0.75 + 0.45 * sunSide), cloudMask);
        b = mix(b, p.cloudColor[2] * (0.75 + 0.45 * sunSide), cloudMask);

        // Subtle starlight near zenith for night / twilight / citadel skies.
        if (p.stars > 0 && dy > 0.14) {
          const star = noise2(dx * 54 + 17.3, dz * 54 - 11.7) * noise2(dy * 54 + 5.1, (dx - dz) * 38 + 3.7);
          const twinkle = smooth(0.72, 0.92, star) * smooth(0.14, 0.5, dy) * p.stars * (1 - cloudMask * 0.8);
          r += twinkle * 0.92; g += twinkle * 0.96; b += twinkle;
        }
      } else {
        // Below horizon: warm cathedral amber bounce fading into deep floor shadow.
        const down = smooth(0, 0.55, -dy);
        const arch = 0.7 + 0.3 * fbm2(dx * 3.5 + 8.2, dz * 3.5 + 1.9, 3);
        const bounceBand = (1 - smooth(0, 0.42, -dy)) * arch;
        r = mix(p.horizon[0] * 0.52, p.ground[0], down) + p.bounce[0] * bounceBand * 0.78;
        g = mix(p.horizon[1] * 0.48, p.ground[1], down) + p.bounce[1] * bounceBand * 0.78;
        b = mix(p.horizon[2] * 0.46, p.ground[2], down) + p.bounce[2] * bounceBand * 0.78;
      }

      // Celestial sun / moon / rose-window aureole and soft atmospheric Rayleigh scatter.
      const align = clamp01(dx * sx + dy * sy + dz * sz);
      const disc = Math.pow(align, 96) * 1.4;
      const halo = Math.pow(align, 10) * 0.52 + Math.pow(align, 3) * 0.16;
      const skyGate = smooth(-0.18, 0.08, dy);
      const glowAmt = (disc + halo) * p.sunStrength * skyGate;
      r += p.sunColor[0] * glowAmt;
      g += p.sunColor[1] * glowAmt;
      b += p.sunColor[2] * glowAmt;

      // Soft shoulder into sRGB 8-bit so specular hotspots stay bright without harsh clipping.
      const idx = (y * width + x) * 4;
      data[idx] = Math.round(clamp01(r / (1 + r * 0.22)) * 255);
      data[idx + 1] = Math.round(clamp01(g / (1 + g * 0.22)) * 255);
      data[idx + 2] = Math.round(clamp01(b / (1 + b * 0.22)) * 255);
      data[idx + 3] = 255;
    }
  }
}

/**
 * Procedural equirectangular HDRI sky + PMREM prefiltered IBL environment map.
 *   preset: 'twilight' | 'dawn' | 'storm' | 'citadel' | 'cathedral' | 'boss'
 *   scene: optional Scene; receives scene.environment = envMap (and scene.background = skyTexture if applyBackground).
 * Falls back cleanly to skyTexture when renderer has no WebGL context (e.g., Node tests).
 */
export function createHdriSky(T, renderer, { preset = 'twilight', scene = null, applyBackground = false } = {}) {
  const width = 256, height = 128;
  const data = new Uint8Array(width * height * 4);
  let activePreset = HDRI_PRESETS[preset] ? preset : 'twilight';
  paintHdriPixels(data, width, height, activePreset);

  function makeSkyTexture() {
    const tex = new T.DataTexture(data, width, height, T.RGBAFormat, T.UnsignedByteType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  let skyTexture = makeSkyTexture();

  let pmrem = null, pmremTarget = null, envMap = skyTexture, disposed = false;
  if (renderer && typeof renderer.getRenderTarget === 'function' && typeof renderer.render === 'function') {
    try {
      pmrem = new T.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      pmremTarget = pmrem.fromEquirectangular(skyTexture);
      envMap = pmremTarget.texture;
    } catch (_) {
      pmrem?.dispose?.();
      pmrem = null;
      pmremTarget = null;
      envMap = skyTexture;
    }
  }
  if (scene) {
    scene.environment = envMap;
    if (applyBackground) scene.background = skyTexture;
  }

  return {
    get envMap() { return envMap; },
    get skyTexture() { return skyTexture; },
    setPreset(nextPreset) {
      if (disposed) return activePreset;
      activePreset = HDRI_PRESETS[nextPreset] ? nextPreset : 'twilight';
      paintHdriPixels(data, width, height, activePreset);
      // Three's WebGLCubeMaps caches equirectangular backgrounds by texture identity; replace + dispose to refresh cleanly.
      const prevSky = skyTexture;
      skyTexture = makeSkyTexture();
      if (pmrem && pmremTarget) {
        try {
          pmrem.fromEquirectangular(skyTexture, pmremTarget);
          envMap = pmremTarget.texture;
        } catch (_) { /* keep existing envMap */ }
      } else {
        envMap = skyTexture;
      }
      if (scene) {
        scene.environment = envMap;
        if (applyBackground) scene.background = skyTexture;
      }
      prevSky.dispose();
      return activePreset;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene) {
        if (scene.environment === envMap) scene.environment = null;
        if (applyBackground && scene.background === skyTexture) scene.background = null;
      }
      pmremTarget?.dispose();
      pmrem?.dispose();
      skyTexture.dispose();
    },
  };
}

// ==================== SUBSURFACE SCATTERING ====================
/**
 * MeshStandardMaterial enhanced with view-dependent backlit subsurface scattering for cloaks, scarves, wax votive
 * candles, banners and glowing crystal staves. Mutate mat.userData.sssUniforms per frame with zero reallocations.
 */
export function createSubsurfaceMaterial(T, {
  color = 0xfff0d4, sssColor = 0xffbd66, map = null, normalMap = null, roughnessMap = null,
  roughness = 0.72, metalness = 0.04, thickness = 0.58, power = 3.2, lightDir = [0.35, 0.72, -0.55],
  side = null, vertexColors = false, transparent = false, opacity = 1, envMapIntensity = 0.75,
} = {}) {
  const dir = take(new T.Vector3(0.35, 0.72, -0.55), lightDir);
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  else dir.normalize();

  const params = {
    color, map, normalMap, roughnessMap, roughness, metalness,
    vertexColors, transparent, opacity, envMapIntensity,
  };
  if (side != null) params.side = side;

  const mat = new T.MeshStandardMaterial(params);
  const sssUniforms = {
    uSssColor: { value: new T.Color(sssColor) },
    uSssLightDir: { value: dir },
    uSssThickness: { value: thickness },
    uSssPower: { value: power },
  };
  mat.userData.sssUniforms = sssUniforms;
  mat.customProgramCacheKey = () => 'visuals3d-sss-v1';
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, sssUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSssColor;
        uniform vec3 uSssLightDir;
        uniform float uSssThickness;
        uniform float uSssPower;`)
      .replace('#include <opaque_fragment>', `
        vec3 sssL = normalize((viewMatrix * vec4(uSssLightDir, 0.0)).xyz);
        vec3 sssV = normalize(vViewPosition);
        vec3 sssH = normalize(sssL + normal * 0.38);
        float sssDot = clamp(dot(sssV, -sssH), 0.0, 1.0);
        float sssBack = pow(max(sssDot, 0.0001), max(uSssPower, 0.25)) * step(0.0005, sssDot);
        float sssThrough = clamp(dot(sssV, -sssL), 0.0, 1.0);
        float sssNoV = max(dot(normal, sssV), 0.0);
        float sssRim = pow(max(1.0 - sssNoV, 0.0001), 2.2) * (0.35 + 0.65 * sssThrough);
        float sssWrap = smoothstep(-0.65, 0.75, dot(normal, sssL)) * 0.2;
        vec3 sssTint = uSssColor * mix(vec3(1.0), diffuseColor.rgb, 0.3);
        outgoingLight += sssTint * uSssThickness * (sssBack * 1.25 + sssRim * 0.58 + sssWrap);
        #include <opaque_fragment>`);
  };
  return mat;
}

// ==================== PLANAR REFLECTION MIRROR ====================
/**
 * Real planar mirror using an offscreen WebGLRenderTarget, mirrored PerspectiveCamera with Lengyel oblique near-plane
 * clipping, wet-stone ripple distortion, Schlick Fresnel grazing boost and optional circular radius mask.
 *   render(renderer, scene, mainCamera, { hide = [] }): mirrors across y = mesh.position.y (initially planeY).
 *   update(elapsed, reducedMotion): drifts wet-stone ripple; holds still when reducedMotion is true.
 */
export function createPlanarReflection(T, {
  size = 24, segments = 1, resolution = 512, planeY = 0, tint = 0x8698dc,
  reflectivity = 0.44, ripple = 0.004, opacity = 0.72, radius = 0,
} = {}) {
  const res = Math.max(32, Math.round(resolution) || 512);
  const renderTarget = new T.WebGLRenderTarget(res, res, {
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: T.UnsignedByteType,
  });
  const mirrorCamera = new T.PerspectiveCamera();
  const biasMatrix = new T.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1,
  );
  const textureMatrix = new T.Matrix4();
  const mainPos = new T.Vector3(), fwd = new T.Vector3(), target = new T.Vector3(), up = new T.Vector3();
  const worldPlane = new T.Plane(), viewPlane = new T.Plane(), planeNormal = new T.Vector3(0, 1, 0);
  const hiddenObjs = [], hiddenPrev = [];
  let disposed = false;

  const uniforms = {
    ...fogUniforms(T),
    uReflectionMap: { value: renderTarget.texture },
    uTextureMatrix: { value: textureMatrix },
    uTint: { value: new T.Color(tint) },
    uReflectivity: { value: reflectivity },
    uRipple: { value: ripple },
    uOpacity: { value: opacity },
    uRadius: { value: radius },
    uTime: { value: 0 },
  };
  const geometry = new T.PlaneGeometry(size, size, segments, segments);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms,
    vertexShader: `
      uniform mat4 uTextureMatrix;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec4 vReflectUv;
      #include <fog_pars_vertex>
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorld = worldPos.xyz;
        vLocal = worldPos.xyz - modelMatrix[3].xyz;
        vReflectUv = uTextureMatrix * worldPos;
        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D uReflectionMap;
      uniform vec3 uTint;
      uniform float uReflectivity, uRipple, uOpacity, uRadius, uTime;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec4 vReflectUv;
      #include <fog_pars_fragment>
      float hash2(vec2 p) {
        vec3 q = fract(p.xyx * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0)), f.x), f.y);
      }
      void main() {
        vec2 projUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
        float rx = vnoise(vWorld.xz * 2.2 + vec2(uTime * 0.35, -uTime * 0.22)) - 0.5;
        float rz = vnoise(vWorld.xz * 3.7 + vec2(-uTime * 0.28, uTime * 0.31) + 13.7) - 0.5;
        vec2 uv = clamp(projUv + vec2(rx, rz) * uRipple, vec2(0.002), vec2(0.998));
        vec3 refl = texture2D(uReflectionMap, uv).rgb;
        vec3 N = normalize(vec3(rx * uRipple * 18.0, 1.0, rz * uRipple * 18.0));
        vec3 V = normalize(cameraPosition - vWorld);
        float NoV = max(dot(N, V), 0.0);
        float fresnel = 0.06 + 0.94 * pow(max(1.0 - NoV, 0.0001), 4.0);
        float strength = clamp(uReflectivity * (0.45 + 1.35 * fresnel), 0.0, 1.0);
        vec3 color = mix(refl, refl * uTint, 0.32) * (0.82 + 0.38 * fresnel);
        float alpha = uOpacity * clamp(0.28 + 0.72 * strength, 0.0, 1.0);
        if (uRadius > 0.0) alpha *= 1.0 - smoothstep(uRadius * 0.82, uRadius, length(vLocal.xz));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.rotation.x = -PI / 2;
  mesh.position.y = planeY;
  mesh.renderOrder = -1;

  function render(renderer, scene, mainCamera, opts) {
    if (disposed || !renderer || !scene || !mainCamera) return;
    mainCamera.updateMatrixWorld();
    mainPos.setFromMatrixPosition(mainCamera.matrixWorld);
    const py = mesh.position.y;
    if (mainPos.y <= py + 0.01) return;

    mirrorCamera.fov = mainCamera.fov || 50;
    mirrorCamera.aspect = mainCamera.aspect || 1;
    mirrorCamera.near = mainCamera.near || 0.1;
    mirrorCamera.far = mainCamera.far || 1000;
    mirrorCamera.zoom = mainCamera.zoom || 1;
    mirrorCamera.updateProjectionMatrix();

    fwd.set(0, 0, -1).transformDirection(mainCamera.matrixWorld);
    target.copy(mainPos).add(fwd);
    up.set(0, 1, 0).transformDirection(mainCamera.matrixWorld);

    mirrorCamera.position.set(mainPos.x, 2 * py - mainPos.y, mainPos.z);
    mirrorCamera.up.set(-up.x, up.y, -up.z);
    mirrorCamera.lookAt(target.x, 2 * py - target.y, target.z);
    mirrorCamera.updateMatrixWorld();

    // Oblique near-plane clipping keeps geometry below y = py from occluding the mirror.
    worldPlane.set(planeNormal, -py);
    viewPlane.copy(worldPlane).applyMatrix4(mirrorCamera.matrixWorldInverse);
    const cx = viewPlane.normal.x, cy = viewPlane.normal.y, cz = viewPlane.normal.z, cw = viewPlane.constant - 0.002;
    const proj = mirrorCamera.projectionMatrix.elements;
    const qx = ((cx > 0 ? 1 : cx < 0 ? -1 : 0) + proj[8]) / proj[0];
    const qy = ((cy > 0 ? 1 : cy < 0 ? -1 : 0) + proj[9]) / proj[5];
    const qz = -1, qw = (1 + proj[10]) / proj[14];
    const denom = cx * qx + cy * qy + cz * qz + cw * qw;
    if (Math.abs(denom) > 1e-5) {
      const s = 2 / denom;
      proj[2] = cx * s;
      proj[6] = cy * s;
      proj[10] = cz * s + 1;
      proj[14] = cw * s;
    }

    textureMatrix.copy(biasMatrix).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);

    const prevMeshVis = mesh.visible;
    mesh.visible = false;
    hiddenObjs.length = 0;
    hiddenPrev.length = 0;
    const hide = opts && opts.hide;
    if (hide && hide.length) {
      for (let i = 0; i < hide.length; i++) {
        const obj = hide[i];
        if (!obj) continue;
        hiddenObjs.push(obj);
        hiddenPrev.push(obj.visible);
        obj.visible = false;
      }
    }

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr ? renderer.xr.enabled : false;
    const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;
    try {
      if (renderer.xr) renderer.xr.enabled = false;
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(renderTarget);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, mirrorCamera);
    } finally {
      renderer.setRenderTarget(prevTarget);
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
      if (renderer.xr) renderer.xr.enabled = prevXr;
      mesh.visible = prevMeshVis;
      for (let i = 0; i < hiddenObjs.length; i++) hiddenObjs[i].visible = hiddenPrev[i];
      hiddenObjs.length = 0;
      hiddenPrev.length = 0;
    }
  }

  return {
    mesh,
    renderTarget,
    render,
    setTint(c) { uniforms.uTint.value.set(c); },
    setReflectivity(v) { uniforms.uReflectivity.value = v; },
    setRipple(v) { uniforms.uRipple.value = v; },
    update(elapsed, reducedMotion = false) {
      if (!reducedMotion && Number.isFinite(elapsed)) uniforms.uTime.value = elapsed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      renderTarget.dispose();
    },
  };
}

// ==================== POST-PROCESSING PIPELINE ====================
const GRADE_PRESETS = {
  cathedral: { shadow: [0.84, 0.91, 1.14], highlight: [1.12, 1.03, 0.88] },
  twilight: { shadow: [0.84, 0.86, 1.18], highlight: [1.14, 0.98, 0.92] },
  dawn: { shadow: [0.9, 0.94, 1.1], highlight: [1.15, 1.05, 0.86] },
  storm: { shadow: [0.8, 0.95, 1.15], highlight: [0.96, 1.04, 1.12] },
  citadel: { shadow: [0.82, 0.89, 1.18], highlight: [1.06, 1.05, 1.02] },
  boss: { shadow: [1.06, 0.82, 1.04], highlight: [1.18, 0.96, 0.82] },
};

/**
 * Single-pass WebGL post-processing pipeline: linear offscreen scene pass followed by 7-tap velocity motion blur
 * (strictly 0 when reducedMotion is true), 9-tap soft-knee emissive bloom, split-toned color grading, single ACES
 * Filmic tone curve (no double tone-mapping) and subtle optical vignette.
 */
export function createPostPipeline(T, renderer, scene, camera, {
  preset = 'cathedral', bloomStrength = 0.25, bloomThreshold = 0.78, vignette = 0.28,
  saturation = 1.08, contrast = 1.04, reducedMotion = false,
} = {}) {
  const bufSize = new T.Vector2(512, 512);
  if (renderer && typeof renderer.getDrawingBufferSize === 'function') {
    renderer.getDrawingBufferSize(bufSize);
  } else if (renderer && renderer.domElement) {
    bufSize.set(renderer.domElement.width || 512, renderer.domElement.height || 512);
  }
  const initW = Math.max(1, Math.round(bufSize.x) || 512);
  const initH = Math.max(1, Math.round(bufSize.y) || 512);
  const hasHalfFloat = !!(renderer && renderer.extensions && typeof renderer.extensions.has === 'function'
    && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')));

  const renderTarget = new T.WebGLRenderTarget(initW, initH, {
    minFilter: T.LinearFilter, magFilter: T.LinearFilter,
    format: T.RGBAFormat, type: hasHalfFloat ? T.HalfFloatType : T.UnsignedByteType,
  });

  const postCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postScene = new T.Scene();
  const postGeo = new T.PlaneGeometry(2, 2);
  const startPreset = GRADE_PRESETS[preset] ? preset : 'cathedral';
  const grade = GRADE_PRESETS[startPreset];

  const uniforms = {
    uScene: { value: renderTarget.texture },
    uTexelSize: { value: new T.Vector2(1 / initW, 1 / initH) },
    uBloomStrength: { value: bloomStrength },
    uBloomThreshold: { value: bloomThreshold },
    uMotionBlur: { value: 0 },
    uBlurDir: { value: new T.Vector2(0, 0) },
    uVignette: { value: vignette },
    uSaturation: { value: saturation },
    uContrast: { value: contrast },
    uExposure: { value: Number.isFinite(renderer?.toneMappingExposure) ? renderer.toneMappingExposure : 1.08 },
    uShadowTint: { value: new T.Color().setRGB(grade.shadow[0], grade.shadow[1], grade.shadow[2]) },
    uHighlightTint: { value: new T.Color().setRGB(grade.highlight[0], grade.highlight[1], grade.highlight[2]) },
  };

  const postMat = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uScene;
      uniform vec2 uTexelSize, uBlurDir;
      uniform float uBloomStrength, uBloomThreshold, uMotionBlur, uVignette, uSaturation, uContrast, uExposure;
      uniform vec3 uShadowTint, uHighlightTint;
      varying vec2 vUv;

      vec3 softExtract(vec3 c, float thresh) {
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float knee = max(thresh * 0.35, 0.001);
        float soft = clamp(lum - thresh + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee);
        float contrib = max(lum - thresh, soft) / max(lum, 0.0001);
        return c * max(contrib, 0.0);
      }

      vec3 rrtOdtFit(vec3 v) {
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return a / b;
      }

      vec3 acesFilmic(vec3 col) {
        mat3 inMat = mat3(
          0.59719, 0.07600, 0.02840,
          0.35458, 0.90834, 0.13383,
          0.04823, 0.01566, 0.83777
        );
        mat3 outMat = mat3(
           1.60475, -0.10208, -0.00327,
          -0.53108,  1.10813, -0.07276,
          -0.07367, -0.00605,  1.07602
        );
        return clamp(outMat * rrtOdtFit(inMat * col), 0.0, 1.0);
      }

      void main() {
        // 7-tap velocity motion blur with interleaved gradient jitter for smooth cinematic streaks (0 when idle/reducedMotion).
        vec3 col;
        if (uMotionBlur > 0.0005) {
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec2 stepUv = uBlurDir * uMotionBlur * 0.0085;
          vec2 baseUv = vUv + stepUv * jitter * 0.7;
          col = texture2D(uScene, clamp(baseUv - stepUv * 3.0, vec2(0.001), vec2(0.999))).rgb * 0.06
              + texture2D(uScene, clamp(baseUv - stepUv * 2.0, vec2(0.001), vec2(0.999))).rgb * 0.11
              + texture2D(uScene, clamp(baseUv - stepUv,       vec2(0.001), vec2(0.999))).rgb * 0.18
              + texture2D(uScene, clamp(baseUv,                vec2(0.001), vec2(0.999))).rgb * 0.30
              + texture2D(uScene, clamp(baseUv + stepUv,       vec2(0.001), vec2(0.999))).rgb * 0.18
              + texture2D(uScene, clamp(baseUv + stepUv * 2.0, vec2(0.001), vec2(0.999))).rgb * 0.11
              + texture2D(uScene, clamp(baseUv + stepUv * 3.0, vec2(0.001), vec2(0.999))).rgb * 0.06;
        } else {
          col = texture2D(uScene, vUv).rgb;
        }

        // 9-tap soft emissive bloom extract.
        if (uBloomStrength > 0.0005) {
          vec2 t1 = uTexelSize * 2.35;
          vec2 t2 = uTexelSize * 5.0;
          vec3 bloom = softExtract(col, uBloomThreshold) * 0.24
            + softExtract(texture2D(uScene, clamp(vUv + vec2( t1.x,  t1.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.11
            + softExtract(texture2D(uScene, clamp(vUv + vec2(-t1.x,  t1.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.11
            + softExtract(texture2D(uScene, clamp(vUv + vec2( t1.x, -t1.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.11
            + softExtract(texture2D(uScene, clamp(vUv + vec2(-t1.x, -t1.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.11
            + softExtract(texture2D(uScene, clamp(vUv + vec2( t2.x,  0.0 ), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.08
            + softExtract(texture2D(uScene, clamp(vUv + vec2(-t2.x,  0.0 ), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.08
            + softExtract(texture2D(uScene, clamp(vUv + vec2( 0.0,   t2.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.08
            + softExtract(texture2D(uScene, clamp(vUv + vec2( 0.0,  -t2.y), vec2(0.001), vec2(0.999))).rgb, uBloomThreshold) * 0.08;
          col += bloom * uBloomStrength;
        }

        // Single ACES Filmic tone mapping pass (scene renderTarget stays linear, postMat.toneMapped is false).
        col = acesFilmic(max(col, vec3(0.0)) * (uExposure / 0.6));

        // Split-toned color grade, saturation lift, filmic contrast and subtle optical vignette.
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col *= mix(vec3(1.0), uShadowTint, (1.0 - smoothstep(0.0, 0.58, lum)) * 0.42);
        col *= mix(vec3(1.0), uHighlightTint, smoothstep(0.42, 1.0, lum) * 0.36);
        float gLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(gLum), col, uSaturation);
        col = clamp((col - 0.214) * uContrast + 0.214, 0.0, 1.0);

        vec2 vc = vUv * 2.0 - 1.0;
        float vig = 1.0 - uVignette * smoothstep(0.35, 1.85, dot(vc, vc));
        col *= clamp(vig, 0.15, 1.0);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const postQuad = new T.Mesh(postGeo, postMat);
  postQuad.frustumCulled = false;
  postScene.add(postQuad);

  let isReduced = !!reducedMotion, baseBloomStrength = bloomStrength, disposed = false;

  return {
    render(dt, opts) {
      if (disposed || !renderer || !scene || !camera) return;
      uniforms.uMotionBlur.value = isReduced ? 0 : clamp01(opts && Number.isFinite(opts.motionBlur) ? opts.motionBlur : 0);
      const dir = opts && opts.blurDir;
      if (dir) {
        if (Array.isArray(dir)) uniforms.uBlurDir.value.set(dir[0] || 0, dir[1] || 0);
        else uniforms.uBlurDir.value.set(dir.x || 0, dir.y || 0);
      } else {
        uniforms.uBlurDir.value.set(0, 0);
      }
      uniforms.uBloomStrength.value = opts && Number.isFinite(opts.bloomStrength) ? Math.max(0, opts.bloomStrength) : baseBloomStrength;
      uniforms.uExposure.value = Number.isFinite(renderer.toneMappingExposure) ? renderer.toneMappingExposure : 1.08;
      const prevTarget = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(renderTarget);
        if (renderer.autoClear === false) renderer.clear();
        renderer.render(scene, camera);
        renderer.setRenderTarget(prevTarget);
        renderer.render(postScene, postCamera);
      } finally {
        renderer.setRenderTarget(prevTarget);
      }
    },
    setPreset(name) {
      const key = GRADE_PRESETS[name] ? name : 'cathedral';
      const next = GRADE_PRESETS[key];
      uniforms.uShadowTint.value.setRGB(next.shadow[0], next.shadow[1], next.shadow[2]);
      uniforms.uHighlightTint.value.setRGB(next.highlight[0], next.highlight[1], next.highlight[2]);
      return key;
    },
    resize(w, h, dpr) {
      if (disposed) return;
      const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : (renderer && typeof renderer.getPixelRatio === 'function' ? renderer.getPixelRatio() : 1);
      const pw = Math.max(1, Math.round((w || 1) * scale));
      const ph = Math.max(1, Math.round((h || 1) * scale));
      const spread = Math.max(1, Math.min(3, ph / 480));
      renderTarget.setSize(pw, ph);
      uniforms.uTexelSize.value.set(spread / pw, spread / ph);
    },
    setReducedMotion(v) {
      isReduced = !!v;
      if (isReduced) uniforms.uMotionBlur.value = 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      postQuad.removeFromParent();
      postGeo.dispose();
      postMat.dispose();
      renderTarget.dispose();
    },
  };
}
