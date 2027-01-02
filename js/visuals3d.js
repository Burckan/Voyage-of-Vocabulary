// 31.12.2026 — One place for the light, water, wind and surface maps of the 3D scenes, so the dungeon, the sea
// and the shipyard look like the same world. Rules that hold for everything below:
//   - T is the namespace of js/three.js. Only the names exported there may be used.
//   - Nothing here allocates per frame. Move a material by writing to its uniforms (uTime, uNight ...).
//   - A material that includes the fog chunk follows scene.fog by itself; without fog it costs nothing.
//   - Textures belong to whoever made them. The dispose() of a mesh frees its geometry and material only.
import { Float32BufferAttribute } from './three.js';

const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2;
const GLOW = 2; // light is added after the water has been drawn, or a large sea would paint over it
const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- 0. procedural noise ----------

function hash2(ix, iy) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Deterministic C2-smooth 2D value noise in [0, 1] for any real (x, y). */
export function noise2(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0.5;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}

/** Multi-octave rotated FBM built on noise2, normalized into [0, 1]. */
export function fbm2(x, y, octaves = 4) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0.5;
  const count = Math.max(1, Math.min(8, Math.floor(octaves) || 1));
  let px = x, py = y, sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < count; i++) {
    sum += amp * noise2(px, py);
    norm += amp;
    const rx = (px * 0.8 - py * 0.6) * 2.02 + 13.7;
    py = (px * 0.6 + py * 0.8) * 2.02 + 29.3;
    px = rx;
    amp *= 0.5;
  }
  return norm > 0 ? clamp(sum / norm) : 0.5;
}

// The same seed gives the same picture on every device and every visit.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fogUniforms = T => ({
  fogColor: { value: new T.Color(0xffffff) }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogDensity: { value: 0.00025 },
});

// Frees what a mesh owns. The texture it was given is shared, so it stays.
function owns(mesh) {
  mesh.dispose = () => { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); };
  return mesh;
}

// ---------- 1. renderer ----------

/**
 * Filmic tone curve, sRGB output and soft shadows. Returns the renderer.
 * Three r188 has only one soft filter left: it accepts PCFSoftShadowMap, says so once in the console and uses PCFShadowMap.
 */
export function applyFilmicRenderer(T, renderer, { exposure = 1.08, shadows = true } = {}) {
  if (!renderer) return renderer;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = T.SRGBColorSpace;
  if (shadows && renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  }
  return renderer;
}

// ---------- 2. surface maps ----------

// A 256 x 256 cloud that meets itself on all four sides. Every tileable map is carved out of this one table,
// which is far cheaper than fresh noise for each pixel.
const CLOUD = 256;
let cloud = null;
function cloudTable() {
  if (cloud) return cloud;
  const rand = seeded(1912), out = new Float32Array(CLOUD * CLOUD);
  let lo = Infinity, hi = -Infinity;
  for (let cells = 4, power = 0.5; cells <= 64; cells *= 2, power *= 0.5) {
    const grid = Float32Array.from({ length: cells * cells }, rand), step = CLOUD / cells;
    for (let y = 0; y < CLOUD; y++) {
      const gy = Math.floor(y / step), fy = smooth(0, 1, y / step - gy), a = gy * cells, b = ((gy + 1) % cells) * cells;
      for (let x = 0; x < CLOUD; x++) {
        const gx = Math.floor(x / step), fx = smooth(0, 1, x / step - gx), nx = (gx + 1) % cells;
        out[y * CLOUD + x] += power * mix(mix(grid[a + gx], grid[a + nx], fx), mix(grid[b + gx], grid[b + nx], fx), fy);
      }
    }
  }
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return (cloud = out);
}
// u and v run from 0 to 1 across the map. Multiply them by whole numbers only, so the map still tiles.
function noise(u, v) {
  const t = cloudTable(), x = u * CLOUD, y = v * CLOUD, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, m = CLOUD - 1;
  const a = (iy & m) * CLOUD, b = ((iy + 1) & m) * CLOUD, l = ix & m, r = (ix + 1) & m;
  return mix(mix(t[a + l], t[a + r], fx), mix(t[b + l], t[b + r], fx), fy);
}

// Calls shade(x, y, px) for every pixel; px is [r, g, b, a], colours 0-255 and alpha 0-1.
// Null without a screen (Node tests, a blocked canvas): every material works without its map.
function paint(T, width, height, shade, { tile = false, albedo = false } = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  if (!canvas) return null;
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext?.('2d'), image = c?.createImageData?.(width, height), data = image?.data;
  if (!data) return null;
  const px = [0, 0, 0, 1];
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    px[3] = 1;
    shade(x, y, px);
    data[i] = clamp(px[0], 0, 255); data[i + 1] = clamp(px[1], 0, 255); data[i + 2] = clamp(px[2], 0, 255); data[i + 3] = clamp(px[3]) * 255;
  }
  c.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  if (albedo) tex.colorSpace = T.SRGBColorSpace;
  if (tile) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.anisotropy = 4; }
  tex.needsUpdate = true;
  return tex;
}

const SIZE = 512;
const wrapped = (a, b, span) => { const d = Math.abs(a - b) % span; return Math.min(d, span - d); };
const tone = (px, r, g, b, k) => { px[0] = r * k; px[1] = g * k; px[2] = b * k; };
const toward = (px, r, g, b, t) => { px[0] = mix(px[0], r, t); px[1] = mix(px[1], g, t); px[2] = mix(px[2], b, t); };

// Limestone ashlar: four courses, two blocks each, half a block out of step. Light falls from the upper left.
function stoneShader() {
  const rand = seeded(71), course = 128, joints = [], shades = [];
  for (let row = 0; row < 4; row++) {
    const first = (row % 2) * 128 + Math.round((rand() - 0.5) * 44);
    joints.push([(first + SIZE) % SIZE, (first + 256 + Math.round((rand() - 0.5) * 52) + SIZE) % SIZE].sort((a, b) => a - b));
    shades.push([0.93 + rand() * 0.12, 0.93 + rand() * 0.12]);
  }
  return (x, y, px) => {
    const u = x / SIZE, v = y / SIZE, row = Math.floor(y / course), [a, b] = joints[row], block = x >= a && x < b ? 0 : 1;
    const wobble = (noise(u * 3, v * 3) - 0.5) * 3.4;
    const left = block ? (x - b + SIZE) % SIZE : x - a, right = block ? (a - x + SIZE) % SIZE : b - x;
    const up = y - row * course, down = course - up;
    const edge = Math.min(left, right, up, down) + wobble;
    const cloudy = noise(u * 2 + row * 0.31, v * 2 + block * 0.47), grit = (noise(u * 5, v * 5) + noise(u * 7 + 0.3, v * 7 + 0.6)) / 2, dust = rand() - 0.5;
    let k = shades[row][block] * (0.9 + 0.16 * cloudy + 0.08 * (grit - 0.5) + 0.045 * dust);
    k *= 1 - 0.13 * smooth(0.66, 0.8, grit);                    // pits
    k *= 1 - 0.34 * Math.exp(-Math.max(edge, 0) / 11);          // occlusion along the joints
    const lit = Math.min(left, up) + wobble, shy = Math.min(right, down) + wobble;
    k *= 1 + 0.11 * Math.exp(-((lit - 7) ** 2) / 9) - 0.08 * Math.exp(-((shy - 7) ** 2) / 9); // chiselled edge
    tone(px, mix(188, 206, cloudy), mix(184, 197, cloudy), mix(174, 176, cloudy), k);
    toward(px, 78, 78, 80, 0.86 * (1 - smooth(1.2, 4.2, edge))); // mortar
  };
}

// Ship timber: four planks along u, one butt joint in each, two brass nails on both sides of the joint.
function woodShader() {
  const rand = seeded(1805), plank = 128, planks = Array.from({ length: 4 }, (_, i) => ({
    joint: Math.round((i * 0.37 % 1) * SIZE + rand() * 40), shade: 0.9 + rand() * 0.17, slide: rand(), warm: rand(),
  }));
  return (x, y, px) => {
    const row = Math.floor(y / plank), p = planks[row], u = x / SIZE, w = (y - row * plank) / plank;
    const bend = noise(u + p.slide, w * 0.25 + p.slide), figure = 0.5 + 0.5 * Math.sin(TAU * (w * 7 + bend * 5.5));
    const fibre = noise(u * 2 + p.slide, w * 9 + row * 0.23), hair = noise(u * 3 + p.slide, w * 31);
    let k = p.shade * (0.84 + 0.13 * figure + 0.14 * fibre + 0.09 * (hair - 0.5) + 0.02 * (rand() - 0.5));
    k *= 1 - 0.2 * smooth(0.66, 0.84, hair) * smooth(0.4, 0.75, fibre); // open pores
    const seam = Math.min(w, 1 - w) * plank, dx = ((x - p.joint + SIZE * 1.5) % SIZE) - SIZE / 2, butt = Math.abs(dx);
    k *= 1 - 0.3 * Math.exp(-seam / 7) - 0.2 * Math.exp(-butt / 6);
    tone(px, mix(178, 190, p.warm), mix(126, 132, p.warm), mix(82, 78, p.warm), k);
    toward(px, 38, 24, 17, 0.9 * (1 - smooth(1, 2.8, Math.min(seam, butt + 0.6))));
    if (butt < 26) {
      const ny = w < 0.5 ? w * plank - 30 : w * plank - 98, nx = butt - 15, d = Math.hypot(nx, ny);
      if (d < 9) {
        toward(px, 44, 28, 18, 0.55 * (1 - smooth(4.5, 9, d)));
        const shine = Math.exp(-((dx - Math.sign(dx) * 15 + 1.4) ** 2 + (ny + 1.4) ** 2) / 3);
        const head = 1 - smooth(3.6, 4.8, d);
        toward(px, 196 + 54 * shine, 152 + 74 * shine, 78 + 92 * shine, head);
      }
    }
  };
}

// Brushed brass: hairlines along u, two slow bands of sheen, a little verdigris where the sheet ends.
function brassShader() {
  const rand = seeded(9), size = 256, lines = Float32Array.from({ length: size }, () => rand() - 0.5);
  return (x, y, px) => {
    const u = x / size, v = y / size, long = noise(u, v * 24), patch = noise(u + 0.4, v + 0.1);
    const sheen = 0.5 + 0.5 * Math.cos(TAU * (v * 2 + (patch - 0.5) * 0.2));
    const k = 0.87 + 0.1 * sheen + 0.09 * (long - 0.5) + 0.07 * lines[y] + 0.02 * (rand() - 0.5);
    tone(px, mix(212, 230, sheen), mix(166, 186, sheen), mix(92, 110, sheen), k);
    const rim = Math.min(x, y, size - x, size - y);
    const age = (noise(u * 3, v * 3) + noise(u * 5 + 0.2, v * 5 + 0.7)) / 2;
    toward(px, 92, 74, 44, 0.5 * Math.exp(-rim / 4));                       // the dark line where two sheets meet
    toward(px, 118, 140, 108, 0.34 * Math.exp(-rim / 14) * smooth(0.45, 0.72, age) + 0.12 * smooth(0.6, 0.78, age));
  };
}

// Linen: threads over and under, two sewn seams with a double row of stitches.
function sailShader() {
  const rand = seeded(44), thread = 4;
  return (x, y, px) => {
    const u = x / SIZE, v = y / SIZE, tx = Math.floor(x / thread), ty = Math.floor(y / thread);
    const over = (tx + ty) % 2 === 0, across = ((over ? y : x) % thread + 0.5) / thread;
    const weave = Math.sin(PI * across) * 0.055 + (over ? 0.018 : 0), fold = noise(u, v), slub = noise(over ? u * 2 : u * 31, over ? v * 31 : v * 2);
    let k = 0.9 + weave + 0.075 * (fold - 0.5) + 0.05 * (slub - 0.5) + 0.015 * (rand() - 0.5);
    const at = wrapped(x, 128, 256), side = ((x - 128 + 384) % 256) - 128;
    if (at < 11) k *= 0.965;                                                  // the cloth lies double here
    k *= 1 - 0.13 * Math.exp(-((side - 11) ** 2) / 5) - 0.09 * Math.exp(-((side + 11) ** 2) / 5);
    tone(px, 246, 236, 213, k);
    const row = Math.abs(at - 7), stitch = (y + (side > 0 ? 8 : 0)) % 16;
    if (row < 2 && stitch < 10) toward(px, 164, 138, 98, 0.62 * (1 - smooth(0.4, 2, row)) * smooth(0, 2, stitch) * (1 - smooth(8, 10, stitch)));
  };
}

// Deep-sea marble: slate with pale veins and a thin inlay of gold.
function marbleShader() {
  const rand = seeded(303);
  const vein = (n, thin) => { const r = 1 - Math.abs(2 * n - 1); return Math.max(r, 0) ** thin; };
  return (x, y, px) => {
    const u = x / SIZE, v = y / SIZE, wx = (noise(u * 2, v * 2) - 0.5) * 0.24, wy = (noise(u * 2 + 0.5, v * 2 + 0.25) - 0.5) * 0.24;
    const body = noise(u + wx, v + wy), broad = vein(noise(u + wy + 0.37, v + wx + 0.11), 26), fine = vein(noise(u * 3 + wx * 2, v * 3 + wy * 2), 22);
    const gold = vein(noise(u + wx * 1.4 + 0.71, v + wy * 1.4 + 0.63), 70) * smooth(0.45, 0.7, noise(u * 2 + 0.2, v * 2 + 0.6));
    const k = 0.95 + 0.05 * (noise(u * 13, v * 13) - 0.5) + 0.02 * (rand() - 0.5);
    tone(px, mix(30, 62, body), mix(46, 84, body), mix(62, 104, body), k);
    toward(px, 148, 176, 184, 0.5 * broad);
    toward(px, 112, 142, 154, 0.26 * fine);
    toward(px, 208, 168, 98, 0.72 * gold);
  };
}

// Pure-data Sobel normal maps and grayscale roughness maps (256x256 DataTexture, LinearSRGBColorSpace, RepeatWrapping).
// Each surface shares the exact layout & seed of its albedo map so joints, planks, stitches and veins line up pixel-for-pixel.
const PBR_SIZE = 256;

function buildNormalTexture(T, height, size, strength) {
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1);
      const l = at(x - 1, y), r = at(x + 1, y);
      const bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      // flipY = true puts row y = 0 at UV v = 1, so dh/dv = -dy and OpenGL tangent normal is (-dx, +dy, 1).
      let nx = -dx * strength, ny = dy * strength, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      data[i] = Math.round(clamp(nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(clamp(ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(clamp(nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType);
  tex.colorSpace = T.LinearSRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function buildRoughnessTexture(T, rough, size) {
  const data = new Uint8Array(size * size * 4);
  for (let p = 0, i = 0; p < rough.length; p++, i += 4) {
    const v = Math.round(clamp(rough[p]) * 255);
    data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType);
  tex.colorSpace = T.LinearSRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function surfaceFields(kind) {
  const N = PBR_SIZE, height = new Float32Array(N * N), rough = new Float32Array(N * N);
  if (kind === 'stone') {
    const rand = seeded(71), course = N / 4, joints = [], levels = [];
    for (let row = 0; row < 4; row++) {
      const first = (row % 2) * 128 + Math.round((rand() - 0.5) * 44);
      const pair = [(first + SIZE) % SIZE, (first + 256 + Math.round((rand() - 0.5) * 52) + SIZE) % SIZE].sort((a, b) => a - b);
      joints.push([pair[0] * (N / SIZE), pair[1] * (N / SIZE)]);
      levels.push([0.93 + rand() * 0.12, 0.93 + rand() * 0.12]);
    }
    for (let y = 0, idx = 0; y < N; y++) {
      const v = y / N, row = Math.floor(y / course), [a, b] = joints[row];
      for (let x = 0; x < N; x++, idx++) {
        const u = x / N, block = x >= a && x < b ? 0 : 1;
        const wobble = (noise(u * 3, v * 3) - 0.5) * 1.7;
        const left = block ? (x - b + N) % N : x - a, right = block ? (a - x + N) % N : b - x;
        const up = y - row * course, down = course - up;
        const edge = Math.min(left, right, up, down) + wobble;
        const cloudy = noise(u * 2 + row * 0.31, v * 2 + block * 0.47);
        const grit = (noise(u * 5, v * 5) + noise(u * 7 + 0.3, v * 7 + 0.6)) / 2;
        const pit = smooth(0.66, 0.8, grit);
        const bevel = smooth(0.8, 4.8, edge);
        const mortar = 1 - smooth(0.6, 2.2, edge);
        const face = clamp(0.68 + 0.14 * (levels[row][block] - 0.93) + 0.16 * cloudy + 0.08 * (grit - 0.5) - 0.16 * pit);
        height[idx] = mix(0.08, face * (0.62 + 0.38 * bevel), 1 - mortar);
        rough[idx] = clamp(mix(0.58 + 0.16 * (1 - cloudy) + 0.14 * pit, 0.96, mortar));
      }
    }
    return { height, rough, strength: 2.8 };
  }
  if (kind === 'wood') {
    const rand = seeded(1805), plank = N / 4;
    const planks = Array.from({ length: 4 }, (_, i) => ({
      joint: (Math.round((i * 0.37 % 1) * SIZE + rand() * 40) % SIZE) * (N / SIZE),
      shade: 0.9 + rand() * 0.17, slide: rand(), warm: rand(),
    }));
    for (let y = 0, idx = 0; y < N; y++) {
      const row = Math.floor(y / plank), p = planks[row], w = (y - row * plank) / plank;
      for (let x = 0; x < N; x++, idx++) {
        const u = x / N;
        const bend = noise(u + p.slide, w * 0.25 + p.slide), figure = 0.5 + 0.5 * Math.sin(TAU * (w * 7 + bend * 5.5));
        const fibre = noise(u * 2 + p.slide, w * 9 + row * 0.23), hair = noise(u * 3 + p.slide, w * 31);
        const pore = smooth(0.66, 0.84, hair) * smooth(0.4, 0.75, fibre);
        const seam = Math.min(w, 1 - w) * plank, dx = ((x - p.joint + N * 1.5) % N) - N / 2, butt = Math.abs(dx);
        const groove = 1 - smooth(0.5, 1.8, Math.min(seam, butt + 0.3));
        const chamfer = smooth(0.6, 3.6, Math.min(seam, butt + 0.3));
        let h = mix(0.06, clamp((0.64 + 0.1 * figure + 0.12 * fibre + 0.08 * (hair - 0.5) - 0.16 * pore) * (0.72 + 0.28 * chamfer)), 1 - groove);
        let r = clamp(mix(0.44 + 0.14 * (1 - figure) + 0.26 * pore, 0.95, groove));
        if (butt < 13) {
          const ny = w < 0.5 ? w * plank - 15 : w * plank - 49, nx = butt - 7.5, d = Math.hypot(nx, ny);
          if (d < 4.5) {
            const dome = 1 - smooth(0.4, 2.4, d);
            h = clamp(h + 0.28 * dome);
            r = mix(r, 0.22, dome);
          }
        }
        height[idx] = h;
        rough[idx] = r;
      }
    }
    return { height, rough, strength: 2.5 };
  }
  if (kind === 'brass') {
    const rand = seeded(9), lines = Float32Array.from({ length: N }, () => rand() - 0.5);
    for (let y = 0, idx = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++, idx++) {
        const u = x / N, long = noise(u, v * 24), patch = noise(u + 0.4, v + 0.1);
        const rim = Math.min(x, y, N - x, N - y);
        const age = (noise(u * 3, v * 3) + noise(u * 5 + 0.2, v * 5 + 0.7)) / 2;
        const patina = clamp(0.65 * Math.exp(-rim / 12) * smooth(0.45, 0.72, age) + 0.28 * smooth(0.6, 0.78, age));
        const edgeBevel = 1 - 0.55 * Math.exp(-rim / 3.2);
        const brush = 0.5 + 0.14 * (long - 0.5) + 0.06 * lines[y] + 0.06 * (patch - 0.5);
        height[idx] = clamp(brush * edgeBevel + 0.12 * patina);
        rough[idx] = clamp(0.24 + 0.12 * (1 - long) + 0.08 * Math.abs(lines[y]) + 0.52 * patina + 0.32 * Math.exp(-rim / 3.5));
      }
    }
    return { height, rough, strength: 1.25 };
  }
  if (kind === 'sail') {
    const thread = 2;
    for (let y = 0, idx = 0; y < N; y++) {
      const v = y / N, ty = Math.floor(y / thread);
      for (let x = 0; x < N; x++, idx++) {
        const u = x / N, tx = Math.floor(x / thread);
        const over = (tx + ty) % 2 === 0, across = ((over ? y : x) % thread + 0.5) / thread;
        const weave = Math.sin(PI * across) * 0.26 + (over ? 0.08 : 0);
        const fold = noise(u, v), slub = noise(over ? u * 2 : u * 31, over ? v * 31 : v * 2);
        const at = wrapped(x, 64, 128), side = ((x - 64 + 192) % 128) - 64;
        const hem = at < 5.5 ? 0.1 : 0;
        const crease = 0.14 * Math.exp(-((side - 5.5) ** 2) / 2) + 0.1 * Math.exp(-((side + 5.5) ** 2) / 2);
        let h = clamp(0.36 + weave + 0.24 * (fold - 0.5) + 0.1 * (slub - 0.5) + hem - crease);
        let r = clamp(0.84 + 0.1 * (1 - Math.sin(PI * across)) + 0.06 * (slub - 0.5));
        const row = Math.abs(at - 3.5), stitch = (y + (side > 0 ? 4 : 0)) % 8;
        if (row < 1.2 && stitch < 5) {
          const st = (1 - smooth(0.2, 1.2, row)) * smooth(0, 1.2, stitch) * (1 - smooth(3.8, 5, stitch));
          h = clamp(h + 0.22 * st);
          r = mix(r, 0.72, st);
        }
        height[idx] = h;
        rough[idx] = r;
      }
    }
    return { height, rough, strength: 2.2 };
  }
  // marble
  const vein = (n, thin) => { const r = 1 - Math.abs(2 * n - 1); return Math.max(r, 0) ** thin; };
  for (let y = 0, idx = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++, idx++) {
      const u = x / N;
      const wx = (noise(u * 2, v * 2) - 0.5) * 0.24, wy = (noise(u * 2 + 0.5, v * 2 + 0.25) - 0.5) * 0.24;
      const body = noise(u + wx, v + wy), broad = vein(noise(u + wy + 0.37, v + wx + 0.11), 26), fine = vein(noise(u * 3 + wx * 2, v * 3 + wy * 2), 22);
      const gold = vein(noise(u + wx * 1.4 + 0.71, v + wy * 1.4 + 0.63), 70) * smooth(0.45, 0.7, noise(u * 2 + 0.2, v * 2 + 0.6));
      const sparkle = noise(u * 13, v * 13);
      height[idx] = clamp(0.76 + 0.08 * body + 0.05 * (sparkle - 0.5) - 0.14 * broad - 0.08 * fine + 0.12 * gold);
      rough[idx] = clamp(0.32 - 0.08 * body - 0.16 * broad - 0.08 * fine + 0.08 * (sparkle - 0.5) - 0.04 * gold);
    }
  }
  return { height, rough, strength: 1.8 };
}

/**
 * All procedural maps of the game. A map is painted when it is first read, so a scene pays only for the maps it uses:
 * read them while the scene is built, not during play. Canvas-painted maps are null where there is no DOM canvas;
 * paired *Normal and *Rough maps are pure Uint8Array DataTextures that work everywhere. After dispose() the set is empty.
 */
export function createSurfaceTextures(T) {
  const surface = { tile: true, albedo: true }, dither = seeded(5);
  const radius = (x, y, size) => Math.min(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2 - 1), 1);
  const soft = a => (a > 0.004 ? a + (dither() - 0.5) / 255 : a); // hides the steps of a wide, faint gradient
  const made = new Map();
  const buildPbrPair = kind => {
    const { height, rough, strength } = surfaceFields(kind);
    const nKey = `${kind}Normal`, rKey = `${kind}Rough`;
    if (!made.has(nKey)) made.set(nKey, buildNormalTexture(T, height, PBR_SIZE, strength));
    if (!made.has(rKey)) made.set(rKey, buildRoughnessTexture(T, rough, PBR_SIZE));
  };
  const recipes = {
    stone: () => paint(T, SIZE, SIZE, stoneShader(), surface),
    wood: () => paint(T, SIZE, SIZE, woodShader(), surface),
    brass: () => paint(T, 256, 256, brassShader(), surface),
    sail: () => paint(T, SIZE, SIZE, sailShader(), surface),
    marble: () => paint(T, SIZE, SIZE, marbleShader(), surface),
    contactShadow: () => paint(T, 128, 128, (x, y, px) => {
      px[0] = px[1] = px[2] = 0; px[3] = soft(0.96 * (1 - smooth(0.2, 1, radius(x, y, 128))));
    }),
    godRay: () => paint(T, 128, 256, (x, y, px) => {
      const across = Math.sin(PI * x / 127), t = y / 255;
      px[0] = 255; px[1] = 246; px[2] = 224;
      px[3] = soft(Math.max(across, 0) ** 1.6 * (1 - t) ** 1.35 * smooth(0, 0.05, t));
    }),
    bloomHalo: () => paint(T, 256, 256, (x, y, px) => {
      const r = radius(x, y, 256), core = Math.exp(-r * r * 60);
      px[0] = 255; px[1] = mix(200, 252, core); px[2] = mix(104, 236, core);
      px[3] = soft((0.42 * core + 0.58 * Math.exp(-r * 2.9)) * (1 - r * r) ** 2);
    }, { albedo: true }),
    stoneNormal: () => { buildPbrPair('stone'); return made.get('stoneNormal'); },
    stoneRough: () => { buildPbrPair('stone'); return made.get('stoneRough'); },
    woodNormal: () => { buildPbrPair('wood'); return made.get('woodNormal'); },
    woodRough: () => { buildPbrPair('wood'); return made.get('woodRough'); },
    brassNormal: () => { buildPbrPair('brass'); return made.get('brassNormal'); },
    brassRough: () => { buildPbrPair('brass'); return made.get('brassRough'); },
    sailNormal: () => { buildPbrPair('sail'); return made.get('sailNormal'); },
    sailRough: () => { buildPbrPair('sail'); return made.get('sailRough'); },
    marbleNormal: () => { buildPbrPair('marble'); return made.get('marbleNormal'); },
    marbleRough: () => { buildPbrPair('marble'); return made.get('marbleRough'); },
  };
  const set = {};
  let gone = false;
  for (const [name, recipe] of Object.entries(recipes)) {
    Object.defineProperty(set, name, { enumerable: true, get() {
      if (gone) return null;
      if (!made.has(name)) made.set(name, recipe());
      return made.get(name);
    } });
  }
  set.dispose = () => { gone = true; for (const tex of made.values()) tex?.dispose(); made.clear(); };
  return set;
}

const PBR_PRESETS = {
  stone: { roughness: 1.0, fallbackRoughness: 0.84, metalness: 0.04, normalScale: 0.85, envMapIntensity: 0.75 },
  wood: { roughness: 1.0, fallbackRoughness: 0.62, metalness: 0.06, normalScale: 0.75, envMapIntensity: 0.85 },
  brass: { roughness: 1.0, fallbackRoughness: 0.34, metalness: 0.86, normalScale: 0.55, envMapIntensity: 1.25 },
  sail: { roughness: 1.0, fallbackRoughness: 0.88, metalness: 0.02, normalScale: 0.6, envMapIntensity: 0.65 },
  marble: { roughness: 1.0, fallbackRoughness: 0.26, metalness: 0.14, normalScale: 0.45, envMapIntensity: 1.15 },
};

function toVec2(T, value, fallback) {
  if (value && typeof value.x === 'number' && typeof value.y === 'number') return new T.Vector2(value.x, value.y);
  if (Array.isArray(value) && value.length >= 2) return new T.Vector2(value[0], value[1]);
  const s = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return new T.Vector2(s, s);
}

/**
 * Calibrated MeshStandardMaterial backed by paired albedo, tangent-space normal and roughness maps.
 * kind: 'stone' | 'wood' | 'brass' | 'sail' | 'marble'.
 */
export function createPbrMaterial(T, textures, kind = 'stone', opts = {}) {
  const key = Object.prototype.hasOwnProperty.call(PBR_PRESETS, kind) ? kind : 'stone';
  const base = PBR_PRESETS[key];
  const map = opts.map !== undefined ? opts.map : (textures?.[key] || null);
  const normalMap = opts.normalMap !== undefined ? opts.normalMap : (textures?.[`${key}Normal`] || null);
  const roughnessMap = opts.roughnessMap !== undefined ? opts.roughnessMap : (textures?.[`${key}Rough`] || null);
  const params = {
    name: opts.name || `pbr-${key}`,
    color: opts.color !== undefined ? opts.color : 0xffffff,
    map,
    normalMap,
    normalScale: toVec2(T, opts.normalScale, base.normalScale),
    roughnessMap,
    roughness: opts.roughness !== undefined ? opts.roughness : (roughnessMap ? base.roughness : base.fallbackRoughness),
    metalness: opts.metalness !== undefined ? opts.metalness : base.metalness,
    envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : base.envMapIntensity,
    vertexColors: !!opts.vertexColors,
    transparent: !!opts.transparent,
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
  };
  if (opts.side !== undefined && opts.side !== null) params.side = opts.side;
  if (opts.emissive !== undefined) params.emissive = opts.emissive;
  if (opts.emissiveIntensity !== undefined) params.emissiveIntensity = opts.emissiveIntensity;
  if (opts.depthWrite !== undefined) params.depthWrite = opts.depthWrite;
  if (opts.flatShading !== undefined) params.flatShading = opts.flatShading;
  return new T.MeshStandardMaterial(params);
}

// ---------- 3. baked occlusion ----------

/**
 * Darkens the foot, the underside and the inner core of a shape in its vertex colours. Needs `vertexColors: true` on the
 * material. Colours that are already there are multiplied, so call it once per geometry. `floorY` and `height` let several
 * parts share one gradient; without them the shape's own box is used.
 */
export function bakeVertexAO(geometry, { min = 0.56, max = 1.0, floorY = null, height = null, radialWeight = 0.22 } = {}) {
  const at = geometry?.attributes?.position;
  if (!at || !at.count) return geometry;
  const n = at.count, normal = geometry.attributes.normal;
  let lowX = Infinity, highX = -Infinity, lowY = Infinity, highY = -Infinity, lowZ = Infinity, highZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    if (x < lowX) lowX = x; if (x > highX) highX = x;
    if (y < lowY) lowY = y; if (y > highY) highY = y;
    if (z < lowZ) lowZ = z; if (z > highZ) highZ = z;
  }
  const cx = (lowX + highX) / 2, cz = (lowZ + highZ) / 2, floor = floorY ?? lowY, tall = height ?? highY - floor;
  let reach = 0;
  for (let i = 0; i < n; i++) reach = Math.max(reach, Math.hypot(at.getX(i) - cx, at.getZ(i) - cz));

  let color = geometry.attributes.color;
  const fresh = !color;
  if (fresh) color = new Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3);
  for (let i = 0; i < n; i++) {
    const t = tall > 1e-6 ? clamp((at.getY(i) - floor) / tall) : 1; // a flat sheet has no foot
    const rise = 1 - (1 - t) ** 2;                                  // dark in the corner, clear soon above it
    const under = normal ? clamp(-normal.getY(i)) : 0;
    const inner = reach > 1e-6 ? 1 - Math.hypot(at.getX(i) - cx, at.getZ(i) - cz) / reach : 0;
    const open = rise * (1 - 0.4 * under) * (1 - clamp(radialWeight) * inner * (1 - t));
    const ao = clamp(mix(min, max, open));
    color.setXYZ(i, clamp(color.getX(i) * ao), clamp(color.getY(i) * ao), clamp(color.getZ(i) * ao));
  }
  if (fresh) geometry.setAttribute('color', color);
  color.needsUpdate = true;
  return geometry;
}

// ---------- 4. contact shadow ----------

/** A soft dark disc that seats a figure or a prop on the ground. `tex` is createSurfaceTextures(T).contactShadow. */
export function createContactShadow(T, tex, { radius = 1.0, opacity = 0.52, y = 0.015 } = {}) {
  const mesh = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 2), new T.MeshBasicMaterial({
    color: tex ? 0xffffff : 0x000000, map: tex || null, transparent: true, opacity,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  mesh.name = 'contact-shadow';
  mesh.rotation.x = -HALF;
  mesh.position.y = y;
  mesh.visible = !!tex; // without its map this would be a hard black square
  return owns(mesh);
}

// ---------- 5. water ----------

// Four waves: direction x and z, how much shorter and how much lower than the first one.
const SWELL = [[0.8, 0.6, 1, 1], [-0.47, 0.883, 1.83, 0.52], [0.97, -0.243, 3.1, 0.27], [-0.72, -0.694, 5.3, 0.13]];
const STEEP = SWELL.reduce((sum, w) => sum + w[2] * w[3], 0);
const real = x => (Number.isInteger(x) ? x.toFixed(1) : String(+x.toFixed(4)));

// The vertex shader lifts the surface with this and the fragment shader takes the exact normal from the same sum,
// so the light stays smooth on a plane with very few triangles. `q` is limited so that crests never fold over.
const GERSTNER = `
  uniform float uTime, uWaveAmp, uWaveFreq;
  void swell(vec2 p, vec2 dir, float k, float a, float q, inout vec3 offset, inout vec3 n) {
    float f = k * dot(dir, p) - uTime * 1.25 * sqrt(max(k, 0.0));
    float s = sin(f), c = cos(f);
    offset += vec3(q * a * dir.x * c, a * s, q * a * dir.y * c);
    n -= vec3(dir.x * k * a * c, q * k * a * s, dir.y * k * a * c);
  }
  void gerstner(vec2 p, float calm, out vec3 offset, out vec3 n) {
    float a = uWaveAmp * calm, k = uWaveFreq;
    float q = min(0.6, 0.8 / max(${real(STEEP)} * abs(a * k), 0.0001));
    offset = vec3(0.0); n = vec3(0.0, 1.0, 0.0);
${SWELL.map(([x, z, k, a]) => `    swell(p, vec2(${real(x)}, ${real(z)}), k * ${real(k)}, a * ${real(a)}, q, offset, n);`).join('\n')}
  }`;

/**
 * Reflective water for any flat surface: a PlaneGeometry turned by -PI/2 or a disc built in the XZ plane. The waves are
 * worked out in world space, so neighbouring pieces fit together. With `radius` above 0 the water is a round pool of that
 * size around the mesh's origin (in the mesh's own units): calm, foamy and faded at the rim, clear outside it.
 * The highest crest is about twice waveAmp above the mesh and the lowest trough as far below: leave that much room.
 * Give a large sea mesh.renderOrder = -1, so that contact shadows and other see-through things are drawn on top of it.
 * Each frame: uniforms.uTime.value = seconds. uniforms.uNight.value runs from 0 (day) to 1 (moonlight).
 */
export function createWaterShader(T, {
  deepColor = 0x07263d, shallowColor = 0x16748c, skyColor = 0x7ac7e8, sunColor = 0xffe4a0, sunDir = [0.45, 0.55, -0.7],
  reflectionStrength = 0.45, foamStrength = 0.25, waveAmp = 0.08, waveFreq = 1.4, opacity = 0.94, radius = 0,
} = {}) {
  const sun = Array.isArray(sunDir) ? new T.Vector3(...sunDir) : new T.Vector3().copy(sunDir);
  if (sun.lengthSq() < 1e-8) sun.set(0, 1, 0);
  return new T.ShaderMaterial({
    name: 'maritime-water', transparent: opacity < 1 || radius > 0, side: T.DoubleSide, forceSinglePass: true, fog: true,
    uniforms: {
      uTime: { value: 0 }, uWaveAmp: { value: waveAmp }, uWaveFreq: { value: waveFreq }, uSunDir: { value: sun.normalize() },
      uDeep: { value: new T.Color(deepColor) }, uShallow: { value: new T.Color(shallowColor) }, uSky: { value: new T.Color(skyColor) }, uSun: { value: new T.Color(sunColor) },
      uReflection: { value: reflectionStrength }, uFoam: { value: foamStrength }, uNight: { value: 0 }, uOpacity: { value: opacity }, uRadius: { value: radius },
      ...fogUniforms(T),
    },
    vertexShader: `${GERSTNER}
  uniform float uRadius;
  varying vec3 vWorld;
  varying vec2 vFlat, vArm;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec3 arm = (modelMatrix * vec4(position, 0.0)).xyz;
    vArm = uRadius > 0.0 ? arm.xz / max(length(modelMatrix[0].xyz) * uRadius, 0.0001) : vec2(0.0);
    vFlat = world.xz;
    vec3 offset, n;
    gerstner(vFlat, 1.0 - smoothstep(0.7, 1.0, length(vArm)), offset, n);
    world.xyz += offset;
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`,
    fragmentShader: `${GERSTNER}
  uniform float uRadius, uReflection, uFoam, uNight, uOpacity;
  uniform vec3 uSunDir, uDeep, uShallow, uSky, uSun;
  varying vec3 vWorld;
  varying vec2 vFlat, vArm;
  #include <fog_pars_fragment>
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float cloud(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float rim = length(vArm);
    vec3 offset, n;
    gerstner(vFlat, 1.0 - smoothstep(0.7, 1.0, rim), offset, n);
    float crest = offset.y / max(abs(uWaveAmp), 0.0001);

    // Fine ripples, taken away where one pixel covers a whole ripple: no crawling dots at the horizon.
    vec2 q = vFlat * uWaveFreq;
    float grain = max(length(dFdx(q)), length(dFdy(q)));
    float near = 1.0 - smoothstep(0.08, 0.45, grain);
    float ra = q.x * 7.1 + q.y * 3.7 + uTime * 2.1 + 1.3 * sin(q.y * 2.3 - uTime * 0.7);
    float rb = q.y * 8.3 - q.x * 4.9 - uTime * 1.7 + 1.1 * sin(q.x * 2.9 + uTime * 0.6);
    float fine = 0.085 * near * smoothstep(0.0, 0.06, abs(uWaveAmp));
    n.xz = n.xz / (1.0 + grain * 2.2) + fine * (vec2(0.89, 0.46) * cos(ra) + vec2(-0.51, 0.86) * cos(rb));
    n = normalize(n);

    vec3 eye = cameraPosition - vWorld, v = eye / max(length(eye), 0.0001);
    vec3 l = uSunDir / max(length(uSunDir), 0.0001), r = reflect(-v, n);
    float fresnel = 0.02 + 0.98 * pow(max(1.0 - max(dot(n, v), 0.0), 0.0001), 3.2);

    vec3 sky = uSky * mix(vec3(1.0), vec3(0.13, 0.19, 0.34), uNight);
    vec3 sun = mix(uSun, vec3(0.5, 0.66, 0.95), uNight * 0.85);
    vec3 deep = uDeep * mix(1.0, 0.45, uNight), shallow = uShallow * mix(1.0, 0.42, uNight);

    // The body of the water: thin crests let light through, troughs stay deep.
    float body = 0.3 + 0.2 * crest + 0.3 * smoothstep(0.5, 1.0, rim);
    vec3 c = mix(deep, shallow, clamp(body, 0.0, 1.0)) * (0.7 + 0.45 * (0.5 + 0.5 * dot(n, l)));

    // Caustics: two bent ridges of light that cross each other.
    vec2 w = q * 1.7 + vec2(sin(q.y * 1.9 + uTime * 0.8), cos(q.x * 2.1 - uTime * 0.7)) * 0.75;
    float web = 1.0 - 0.5 * abs(sin(w.x * 1.6 + uTime * 0.5) + sin(w.y * 1.8 - w.x * 0.7 - uTime * 0.4));
    c += shallow * pow(max(web, 0.0001), 5.0) * 0.55 * near * (1.0 - fresnel);

    // Sky: bright at the horizon, deeper above, warm around the sun.
    float toSun = max(dot(r, l), 0.0);
    vec3 env = mix(sky, mix(sky, deep, 0.5), smoothstep(0.0, 0.85, r.y)) + sun * pow(max(toSun, 0.0001), 9.0) * 0.22;
    c = mix(c, env, clamp(fresnel * uReflection * 1.35, 0.0, 1.0));
    // Glitter: a second, rougher normal breaks the path of the sun into short glints, brightest near the camera.
    vec2 facet = vec2(cos(q.x * 17.0 + q.y * 9.0 + rb * 0.9 + uTime * 1.9), cos(q.y * 21.0 - q.x * 8.0 + ra * 0.8 - uTime * 2.3));
    vec3 m = normalize(n + vec3(facet.x, 0.0, facet.y) * 0.17 * near);
    float gather = mix(0.2, 1.0, smoothstep(0.3, 0.72, cloud(q * 1.1 + vec2(uTime * 0.16, -uTime * 0.11))));
    c += sun * (pow(max(dot(reflect(-v, m), l), 0.0001), 42.0) * 0.78 * gather + pow(max(toSun, 0.0001), 42.0) * 0.22) * mix(1.0, 0.7, uNight);

    // Foam: lace on the crests and a broken line where a round pool meets its rim.
    float lace = cloud(q * 3.1 + uTime * 0.18) * 0.45 + cloud(q * 7.3 - uTime * 0.23) * 0.33 + cloud(q * 17.0 + uTime * 0.2) * 0.22;
    float foam = smoothstep(0.85, 1.75, crest) * smoothstep(0.42, 0.78, lace) * 0.8 / (1.0 + grain * 1.5);
    float seen = uOpacity;
    if (uRadius > 0.0) {
      foam = max(foam, smoothstep(0.82, 0.97, rim + (lace - 0.5) * 0.12) * (0.5 + 0.5 * smoothstep(0.35, 0.65, lace)));
      foam = max(foam, 0.5 * smoothstep(0.62, 0.86, rim) * smoothstep(0.93, 1.0, sin(rim * 46.0 - uTime * 1.5 + lace * 5.0)));
    }
    foam = clamp(foam * uFoam * 2.6, 0.0, 0.92);
    c = mix(c, mix(vec3(0.94, 0.98, 1.0), sky, 0.3) * mix(1.0, 0.5, uNight), foam);
    seen = max(mix(seen, 1.0, fresnel * 0.5), foam);
    if (uRadius > 0.0) seen *= 1.0 - smoothstep(0.955, 1.0, rim);

    gl_FragColor = vec4(c, clamp(seen, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`,
  });
}

// ---------- 6. foliage in the wind ----------

/**
 * Leaves, grass, palms and seaweed, as one Mesh or as an InstancedMesh (instance colours work too). The geometry needs uv:
 * uv.y = 0 is planted, uv.y = 1 moves most. `sway` is in the model's own units and grows with the instance. A material with
 * vertexColors = true also shows the result of bakeVertexAO. Each frame: uniforms.uTime.value = seconds.
 */
export function createWindFoliageShader(T, { baseColor = 0x164a38, tipColor = 0x4fb886, glowColor = 0x000000, sway = 0.16, speed = 1.6 } = {}) {
  return new T.ShaderMaterial({
    name: 'wind-foliage', side: T.DoubleSide, fog: true,
    uniforms: {
      uTime: { value: 0 }, uSway: { value: sway }, uSpeed: { value: speed }, uNight: { value: 0 },
      uBase: { value: new T.Color(baseColor) }, uTip: { value: new T.Color(tipColor) }, uGlow: { value: new T.Color(glowColor) },
      ...fogUniforms(T),
    },
    vertexShader: `
  uniform float uTime, uSway, uSpeed;
  varying vec2 vUv;
  varying vec3 vWorld, vFacing, vTint;
  varying float vLift;
  #include <fog_pars_vertex>
  void main() {
    mat4 place = modelMatrix;
    vTint = vec3(1.0);
    #ifdef USE_INSTANCING
      place = modelMatrix * instanceMatrix;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vTint *= instanceColor.rgb;
    #endif
    #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
      vTint *= color.rgb;
    #endif
    vUv = uv;
    // The caps of cones and cylinders carry a round uv of their own: the lower cap is root, the upper one is tip.
    vLift = clamp(vUv.y, 0.0, 1.0) * smoothstep(-0.98, -0.8, normal.y);
    vLift = mix(vLift, 1.0, smoothstep(0.985, 0.999, normal.y));

    vec4 world = place * vec4(position, 1.0);
    float t = uTime * uSpeed, phase = world.x * 0.55 + world.z * 0.43;
    float gust = 0.68 + 0.32 * sin(t * 0.37 + world.x * 0.11 - world.z * 0.07);
    float bend = vLift * vLift * uSway * length(place[1].xyz) * gust;
    float push = sin(t + phase) + 0.26 * sin(t * 2.7 + phase * 2.3);
    world.x += bend * push;
    world.z += bend * 0.62 * cos(t * 0.83 + phase * 1.2);
    world.y -= bend * abs(push) * 0.16; // a bent stem does not grow longer
    vWorld = world.xyz;
    vFacing = mat3(place) * normal;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`,
    fragmentShader: `
  uniform float uNight;
  uniform vec3 uBase, uTip, uGlow;
  varying vec2 vUv;
  varying vec3 vWorld, vFacing, vTint;
  varying float vLift;
  #include <fog_pars_fragment>
  void main() {
    float has = length(vFacing);
    vec3 n = vFacing / max(has, 0.0001) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 eye = cameraPosition - vWorld, v = eye / max(length(eye), 0.0001);
    float rim = pow(max(1.0 - abs(dot(n, v)), 0.0001), 2.6) * step(0.0001, has);
    vec3 c = mix(uBase, uTip, smoothstep(0.0, 1.0, vLift)) * vTint;
    c *= 0.66 + 0.44 * (0.5 + 0.5 * dot(n, vec3(0.345, 0.838, 0.423)));
    c *= mix(0.62, 1.0, smoothstep(0.0, 0.35, vLift)); // shade between the stems
    c += uTip * vTint * rim * 0.24;
    c *= mix(vec3(1.0), vec3(0.28, 0.36, 0.55), uNight);
    c += uGlow * (rim * 0.9 + vLift * vLift * 0.35);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`,
  });
}

// ---------- 7. light shaft ----------

// Light that is added to the picture (shaft, halo, fireflies) skips the filmic curve: the curve would bleach gold to white
// before the soft edge is applied, and the glow would look grey on a dark sky.

/**
 * A cone of light in dusty air. The pivot is the middle of the cone and the source is at +height/2. It thins out towards its
 * outline, so no edge shows. `tex` is createSurfaceTextures(T).godRay, or null for the same falloff from the shader.
 * uniforms.uTime moves the dust slowly; leave it alone for a still beam.
 */
export function createVolumetricShaft(T, tex, { color = 0xffe09c, opacity = 0.16, radiusTop = 0.6, radiusBottom = 2.6, height = 9.0 } = {}) {
  const material = new T.ShaderMaterial({
    name: 'light-shaft', transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending,
    defines: tex ? { HAS_MAP: 1 } : {},
    uniforms: { uMap: { value: tex || null }, uColor: { value: new T.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: `
  varying vec2 vUv;
  varying vec3 vFacing, vEye;
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vEye = -mvPosition.xyz;
    vFacing = normalMatrix * normal;
    gl_Position = projectionMatrix * mvPosition;
  }`,
    fragmentShader: `
  uniform vec3 uColor;
  uniform float uOpacity, uTime;
  #ifdef HAS_MAP
    uniform sampler2D uMap;
  #endif
  varying vec2 vUv;
  varying vec3 vFacing, vEye;
  void main() {
    // 1 where the cone looks straight at the camera, 0 on its outline.
    float face = abs(dot(vFacing / max(length(vFacing), 0.0001), vEye / max(length(vEye), 0.0001)));
    #ifdef HAS_MAP
      // The picture is laid across the view, not around the cone, so its soft sides fall on the outline.
      float beam = texture2D(uMap, vec2(0.5 + 0.5 * sqrt(max(1.0 - face * face, 0.0)), vUv.y)).a;
    #else
      float beam = pow(max(face * face, 0.0001), 1.6) * pow(max(vUv.y, 0.0001), 1.35) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
    #endif
    float turn = vUv.x * 6.2831853;
    float dust = 0.86 + 0.09 * sin(turn * 5.0 + uTime * 0.21) + 0.05 * sin(turn * 11.0 - uTime * 0.34 + vUv.y * 3.0);
    gl_FragColor = vec4(uColor, clamp(uOpacity * beam * dust, 0.0, 1.0));
    #include <colorspace_fragment>
  }`,
  });
  const mesh = new T.Mesh(new T.CylinderGeometry(radiusTop, radiusBottom, height, 18, 1, true), material);
  mesh.name = 'light-shaft';
  mesh.renderOrder = GLOW;
  return owns(mesh);
}

// ---------- 8. bloom halo ----------

/**
 * The glow around a torch, a lantern or an eye. The vertex shader turns it to the camera, so there is nothing to call per
 * frame; only the position and the scale of the mesh count, not its rotation. `tex` is createSurfaceTextures(T).bloomHalo,
 * or null for the same glow from the shader. Flicker: material.uniforms.uOpacity.value.
 */
export function createBloomHalo(T, tex, { color = 0xffd166, size = 1.4, opacity = 0.65 } = {}) {
  const material = new T.ShaderMaterial({
    name: 'bloom-halo', transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.AdditiveBlending,
    defines: tex ? { HAS_MAP: 1 } : {},
    uniforms: { uMap: { value: tex || null }, uColor: { value: new T.Color(color) }, uOpacity: { value: opacity }, uLift: { value: size * 0.25 } },
    vertexShader: `
  uniform float uLift;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec2 grow = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
    vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvPosition.xy += position.xy * grow;
    gl_Position = projectionMatrix * mvPosition;
    // Test the depth a little nearer to the camera: a wall right behind the lamp must not cut the glow in half.
    vec4 nearer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(uLift * grow.x, max(-mvPosition.z, 0.0) * 0.5), 1.0);
    if (nearer.w > 0.0001) gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }`,
    fragmentShader: `
  uniform vec3 uColor;
  uniform float uOpacity;
  #ifdef HAS_MAP
    uniform sampler2D uMap;
  #endif
  varying vec2 vUv;
  void main() {
    float d = min(length(vUv * 2.0 - 1.0), 1.0), core = exp(-d * d * 60.0);
    #ifdef HAS_MAP
      float glow = texture2D(uMap, vUv).a;
    #else
      float glow = (0.42 * core + 0.58 * exp(-d * 2.9)) * (1.0 - d * d) * (1.0 - d * d);
    #endif
    gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.97, 0.9), core * 0.7), clamp(glow * uOpacity, 0.0, 1.0));
    #include <colorspace_fragment>
  }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(size, size), material);
  mesh.name = 'bloom-halo';
  mesh.renderOrder = GLOW;
  return owns(mesh);
}

// ---------- 9. fireflies ----------

/**
 * Soft points of light that wander inside a box. `bounds` is the full width, height and depth around `center`; `size` is the
 * radius of a glow in pixels, 10 units from the camera. With reducedMotion the drift eases to a stop and the lights stay on.
 */
export function createFireflyField(T, { count = 48, bounds = [14, 5, 12], center = [0, 2.2, 0], color = 0xffe08a, altColor = 0x6ce8ff, size = 5.5 } = {}) {
  const rand = seeded(count * 131 + 7), home = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) home[i * 3 + k] = center[k] + (rand() - 0.5) * bounds[k];
    seed[i * 4] = rand() * TAU;            // where it is in its round
    seed[i * 4 + 1] = 0.55 + rand() * 0.8; // how quick it is
    seed[i * 4 + 2] = 0.5 + rand() * 0.9;  // how big it is
    seed[i * 4 + 3] = rand();              // between the two colours
  }
  const drift = Math.min(0.7, ...bounds.map(b => Math.abs(b) * 0.12)), geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(home, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) geometry.boundingSphere.radius += drift * 2; // the shader moves them, the camera check must know
  const uniforms = {
    uTime: { value: 0 }, uTwinkle: { value: 0 }, uPace: { value: 1 }, uDrift: { value: drift }, uSize: { value: size },
    uPixelRatio: { value: clamp(Number(globalThis.devicePixelRatio) || 1, 1, 2) }, uOpacity: { value: 0.9 },
    uColorA: { value: new T.Color(color) }, uColorB: { value: new T.Color(altColor) },
  };
  const material = new T.ShaderMaterial({
    name: 'fireflies', transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms,
    vertexShader: `
  attribute vec4 aSeed;
  uniform float uTime, uTwinkle, uPace, uDrift, uSize, uPixelRatio;
  uniform vec3 uColorA, uColorB;
  varying vec3 vColor;
  varying float vGlow;
  void main() {
    float a = aSeed.x, t = uTime * aSeed.y;
    vec3 p = position + uDrift * vec3(
      sin(t * 0.61 + a) + 0.45 * sin(t * 1.37 + a * 2.1),
      0.8 * sin(t * 0.47 + a * 1.7) + 0.3 * cos(t * 1.13 + a),
      cos(t * 0.53 + a * 1.3) + 0.45 * sin(t * 1.21 + a * 0.6));
    float beat = 0.5 + 0.5 * sin(uTwinkle * (0.9 + aSeed.y) + a * 3.0);
    vGlow = mix(0.72, 0.22 + 0.78 * beat * beat, uPace);
    vColor = mix(uColorA, uColorB, smoothstep(0.35, 0.85, aSeed.w));
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(uSize * aSeed.z * (0.75 + 0.25 * vGlow) * uPixelRatio * 20.0 / max(-mvPosition.z, 0.1), 1.0, 96.0);
  }`,
    fragmentShader: `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord * 2.0 - 1.0);
    if (d >= 1.0) discard;
    float disc = (1.0 - smoothstep(0.35, 1.0, d)) * 0.42, core = exp(-d * d * 9.0);
    gl_FragColor = vec4(mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.6), (disc + core * 0.75) * vGlow * uOpacity);
    #include <colorspace_fragment>
  }`,
  });
  const points = new T.Points(geometry, material);
  points.name = 'fireflies';
  points.renderOrder = GLOW;
  let pace = -1;
  return {
    points,
    /** dt and elapsed in seconds. */
    update(dt, elapsed, reducedMotion = false) {
      const step = dt > 0 ? Math.min(dt, 0.1) : 0, goal = reducedMotion ? 0 : 1;
      pace = pace < 0 ? goal : pace + (goal - pace) * (1 - Math.exp(-2.6 * step)); // the first frame starts as asked
      uniforms.uPace.value = pace;
      uniforms.uTime.value += step * pace;
      if (Number.isFinite(elapsed)) uniforms.uTwinkle.value = elapsed;
      else uniforms.uTwinkle.value += step;
    },
    setColors(c1, c2) {
      if (c1 !== undefined && c1 !== null) uniforms.uColorA.value.set(c1);
      if (c2 !== undefined && c2 !== null) uniforms.uColorB.value.set(c2);
    },
    dispose() { points.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}

// ---------- 10. camera ----------

const KICK = 14; // how fast a push springs back, per second

/**
 * A camera that glides to its place, breathes a little and takes a push. setTarget and impulse can be called at any time;
 * update runs once a frame and is the only one that moves the camera (snap jumps there now). impulse(dx, dy, dz) moves the
 * view by about that much at its furthest point and comes back by itself. reducedMotion removes the breathing and the push.
 */
export function createDampedCameraRig(camera, { stiffness = 5.5, swayX = 0.14, swayY = 0.08, swaySpeed = 0.45, reducedMotion = false } = {}) {
  const at = camera.position.clone(), goal = at.clone(), side = at.clone(), push = at.clone().set(0, 0, 0), speed = push.clone();
  const look = at.clone().set(0, 0, -10).applyQuaternion(camera.quaternion).add(at), lookGoal = look.clone();
  let clock = 0;
  const put = (v, p) => { if (Array.isArray(p)) v.set(p[0], p[1], p[2]); else if (p) v.set(p.x, p.y, p.z); };
  // The exact path of a critically damped spring: calm at any frame rate, also after a long pause.
  function settle(axis, dt, fade) {
    const x = push[axis], v = speed[axis], b = v + KICK * x;
    push[axis] = (x + b * dt) * fade;
    speed[axis] = (v - KICK * b * dt) * fade;
  }
  function aim() {
    camera.position.copy(at).add(push);
    if (!reducedMotion) {
      side.subVectors(look, at).cross(camera.up);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      const t = clock * swaySpeed;
      camera.position.addScaledVector(side.normalize(), swayX * (0.8 * Math.sin(t) + 0.2 * Math.sin(t * 2.3 + 1.1)));
      camera.position.y += swayY * (0.8 * Math.sin(t * 1.31 + 0.7) + 0.2 * Math.sin(t * 2.9));
    }
    camera.lookAt(look);
  }
  return {
    /** pos and lookAt: a Vector3, any { x, y, z } or [x, y, z]. Leave one out to keep it. The values are copied. */
    setTarget(pos, lookAt) { put(goal, pos); put(lookGoal, lookAt); },
    impulse(dx = 0, dy = 0, dz = 0) {
      if (reducedMotion) return;
      const k = KICK * Math.E;
      speed.x += dx * k; speed.y += dy * k; speed.z += dz * k;
    },
    update(dt, elapsed) {
      const step = dt > 0 ? dt : 0, k = 1 - Math.exp(-stiffness * step), fade = Math.exp(-KICK * step);
      clock = Number.isFinite(elapsed) ? elapsed : clock + step;
      at.lerp(goal, k); look.lerp(lookGoal, k);
      settle('x', step, fade); settle('y', step, fade); settle('z', step, fade);
      aim();
    },
    snap() { at.copy(goal); look.copy(lookGoal); push.set(0, 0, 0); speed.set(0, 0, 0); aim(); },
  };
}

// ---------- 11. procedural HDRI sky + PMREM ----------

const HDRI_W = 256, HDRI_H = 128;

const HDRI_PRESETS = {
  day: {
    zenith: [0.11, 0.34, 0.78], horizon: [0.68, 0.86, 0.98], ground: [0.04, 0.16, 0.28],
    sunDir: [0.46, 0.56, -0.68], sunColor: [2.8, 2.35, 1.75], sunPower: 280, haloPower: 14, haloGain: 0.48,
    cloudColor: [1.05, 1.03, 0.99], cloudShade: [0.58, 0.72, 0.86], cloudCover: 0.48, cloudScale: 1.5,
    rayleighPow: 0.62, mistTight: 7.5, stars: 0,
  },
  sunset: {
    zenith: [0.12, 0.13, 0.36], horizon: [1.02, 0.48, 0.26], ground: [0.14, 0.08, 0.09],
    sunDir: [0.76, 0.14, -0.63], sunColor: [3.4, 1.55, 0.62], sunPower: 200, haloPower: 7, haloGain: 0.72,
    cloudColor: [1.15, 0.62, 0.42], cloudShade: [0.28, 0.19, 0.34], cloudCover: 0.52, cloudScale: 1.7,
    rayleighPow: 0.5, mistTight: 6.2, stars: 0.08,
  },
  storm: {
    zenith: [0.07, 0.11, 0.17], horizon: [0.24, 0.33, 0.40], ground: [0.03, 0.06, 0.09],
    sunDir: [-0.35, 0.48, -0.80], sunColor: [0.95, 1.08, 1.22], sunPower: 48, haloPower: 6, haloGain: 0.32,
    cloudColor: [0.36, 0.44, 0.50], cloudShade: [0.08, 0.12, 0.17], cloudCover: 0.78, cloudScale: 2.1,
    rayleighPow: 0.7, mistTight: 5.5, stars: 0,
  },
  night: {
    zenith: [0.008, 0.018, 0.055], horizon: [0.04, 0.075, 0.15], ground: [0.006, 0.015, 0.035],
    sunDir: [-0.42, 0.52, -0.74], sunColor: [1.45, 1.65, 2.1], sunPower: 420, haloPower: 22, haloGain: 0.24,
    cloudColor: [0.10, 0.16, 0.27], cloudShade: [0.018, 0.032, 0.072], cloudCover: 0.30, cloudScale: 1.6,
    rayleighPow: 0.65, mistTight: 8.5, stars: 0.9,
  },
  crypt: {
    zenith: [0.025, 0.035, 0.05], horizon: [0.28, 0.18, 0.10], ground: [0.04, 0.035, 0.03],
    sunDir: [0.25, 0.18, -0.95], sunColor: [1.35, 0.78, 0.36], sunPower: 26, haloPower: 4, haloGain: 0.42,
    cloudColor: [0.12, 0.17, 0.19], cloudShade: [0.025, 0.03, 0.04], cloudCover: 0.62, cloudScale: 2.6,
    rayleighPow: 0.45, mistTight: 5.0, stars: 0.25,
  },
  boss: {
    zenith: [0.09, 0.02, 0.04], horizon: [0.68, 0.19, 0.09], ground: [0.12, 0.03, 0.02],
    sunDir: [0.12, 0.26, -0.96], sunColor: [3.2, 0.92, 0.32], sunPower: 120, haloPower: 5, haloGain: 0.68,
    cloudColor: [0.62, 0.20, 0.12], cloudShade: [0.08, 0.02, 0.035], cloudCover: 0.70, cloudScale: 2.2,
    rayleighPow: 0.52, mistTight: 5.8, stars: 0.12,
  },
};

function buildSkyDataTexture(T, presetName) {
  const key = Object.prototype.hasOwnProperty.call(HDRI_PRESETS, presetName) ? presetName : 'day';
  const cfg = HDRI_PRESETS[key];
  const sLen = Math.hypot(cfg.sunDir[0], cfg.sunDir[1], cfg.sunDir[2]) || 1;
  const sx = cfg.sunDir[0] / sLen, sy = cfg.sunDir[1] / sLen, sz = cfg.sunDir[2] / sLen;
  const data = new Uint8Array(HDRI_W * HDRI_H * 4);
  const toByte = lin => Math.round(Math.pow(clamp(lin / (1 + lin * 0.18)), 1 / 2.2) * 255);

  for (let y = 0, i = 0; y < HDRI_H; y++) {
    const v = (y + 0.5) / HDRI_H;
    const el = (v - 0.5) * PI;
    const cosEl = Math.cos(el), dy = Math.sin(el);
    for (let x = 0; x < HDRI_W; x++, i += 4) {
      const u = (x + 0.5) / HDRI_W;
      const phi = (u - 0.5) * TAU;
      const dx = cosEl * Math.cos(phi), dz = cosEl * Math.sin(phi);

      let r, g, b;
      if (dy >= 0) {
        const t = Math.pow(clamp(dy), cfg.rayleighPow);
        r = mix(cfg.horizon[0], cfg.zenith[0], t);
        g = mix(cfg.horizon[1], cfg.zenith[1], t);
        b = mix(cfg.horizon[2], cfg.zenith[2], t);
      } else {
        const t = Math.pow(clamp(-dy), 0.55);
        r = mix(cfg.horizon[0] * 0.72, cfg.ground[0], t);
        g = mix(cfg.horizon[1] * 0.72, cfg.ground[1], t);
        b = mix(cfg.horizon[2] * 0.72, cfg.ground[2], t);
        // Subtle water/floor shimmer from the sky light
        const reflDot = Math.max(0, dx * sx - dy * sy + dz * sz);
        const glint = Math.pow(reflDot, 16) * 0.22 * (1 - t);
        r += cfg.sunColor[0] * glint;
        g += cfg.sunColor[1] * glint;
        b += cfg.sunColor[2] * glint;
      }

      // Horizon atmospheric mist band
      const mist = Math.exp(-Math.abs(dy) * cfg.mistTight) * 0.18;
      r += cfg.horizon[0] * mist;
      g += cfg.horizon[1] * mist;
      b += cfg.horizon[2] * mist;

      // Mie sun/moon disc and aureole
      const dotSun = Math.max(0, dx * sx + dy * sy + dz * sz);
      const disc = Math.pow(dotSun, cfg.sunPower);
      const aureole = Math.pow(dotSun, cfg.haloPower) * cfg.haloGain;
      const scatter = Math.pow(dotSun, 3.0) * 0.08;
      const sunWeight = (disc + aureole + scatter) * smooth(-0.08, 0.06, dy);
      r += cfg.sunColor[0] * sunWeight;
      g += cfg.sunColor[1] * sunWeight;
      b += cfg.sunColor[2] * sunWeight;

      // Seamless perspective FBM cloud strata above horizon
      if (dy > 0.01) {
        const dome = cfg.cloudScale / (dy + 0.34);
        const cloudN = fbm2(dx * dome + 3.1, dz * dome - 1.7, 4);
        const threshold = 1 - cfg.cloudCover;
        const density = smooth(threshold, threshold + 0.34, cloudN) * smooth(0.01, 0.16, dy);
        if (density > 0.001) {
          const lit = clamp(0.35 + 0.65 * Math.pow(dotSun, 2.0) + 0.25 * (1 - cloudN));
          const cr = mix(cfg.cloudShade[0], cfg.cloudColor[0], lit);
          const cg = mix(cfg.cloudShade[1], cfg.cloudColor[1], lit);
          const cb = mix(cfg.cloudShade[2], cfg.cloudColor[2], lit);
          r = mix(r, cr, density * 0.78);
          g = mix(g, cg, density * 0.78);
          b = mix(b, cb, density * 0.78);
        }
      }

      // Crisp stars (night) or faint cave dust motes (crypt)
      if (cfg.stars > 0 && dy > 0.08) {
        const cell = hash2(Math.floor((dx + 1) * 58) * 17 + Math.floor((dy + 1) * 58), Math.floor((dz + 1) * 58) * 31 + 7);
        if (cell > 0.992) {
          const twinkle = ((cell - 0.992) / 0.008) * cfg.stars * smooth(0.08, 0.32, dy);
          if (key === 'crypt') {
            r += 0.35 * twinkle; g += 0.85 * twinkle; b += 0.78 * twinkle;
          } else {
            r += 0.95 * twinkle; g += 0.97 * twinkle; b += 1.05 * twinkle;
          }
        }
      }

      data[i] = toByte(r);
      data[i + 1] = toByte(g);
      data[i + 2] = toByte(b);
      data[i + 3] = 255;
    }
  }

  const tex = new T.DataTexture(data, HDRI_W, HDRI_H, T.RGBAFormat, T.UnsignedByteType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural equirectangular HDRI sky + PMREM prefiltered IBL environment map.
 * Presets: 'day' | 'sunset' | 'storm' | 'night' | 'crypt' | 'boss'.
 * Falls back cleanly to the equirectangular DataTexture when renderer has no WebGL context.
 */
export function createHdriSky(T, renderer, { preset = 'day', scene = null, applyBackground = false } = {}) {
  let pmrem = null, pmremRT = null, curSky = null, curEnv = null, curPreset = preset, disposed = false;
  const hasWebGL = !!(renderer && typeof renderer.getContext === 'function' && renderer.getContext()
    && typeof renderer.setRenderTarget === 'function' && typeof renderer.render === 'function');
  if (hasWebGL) {
    try {
      pmrem = new T.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
    } catch {
      pmrem = null;
    }
  }

  function applyPreset(nextPreset) {
    if (disposed) return;
    const key = Object.prototype.hasOwnProperty.call(HDRI_PRESETS, nextPreset) ? nextPreset : 'day';
    const prevSky = curSky, prevRT = pmremRT;
    const nextSky = buildSkyDataTexture(T, key);
    let nextRT = null, nextEnv = nextSky;
    if (pmrem) {
      try {
        nextRT = pmrem.fromEquirectangular(nextSky);
        nextEnv = nextRT.texture;
      } catch {
        nextRT = null;
        nextEnv = nextSky;
      }
    }
    curPreset = key;
    curSky = nextSky;
    pmremRT = nextRT;
    curEnv = nextEnv;
    if (scene) {
      scene.environment = curEnv;
      if (applyBackground) scene.background = curSky;
    }
    prevRT?.dispose();
    prevSky?.dispose();
  }

  applyPreset(preset);

  return {
    get envMap() { return curEnv; },
    get skyTexture() { return curSky; },
    get preset() { return curPreset; },
    setPreset(nextPreset) { applyPreset(nextPreset); },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene) {
        if (scene.environment === curEnv) scene.environment = null;
        if (applyBackground && scene.background === curSky) scene.background = null;
      }
      pmremRT?.dispose();
      curSky?.dispose();
      pmrem?.dispose();
      pmremRT = null; curSky = null; curEnv = null; pmrem = null;
    },
  };
}

// ---------- 12. backlit subsurface scattering ----------

/**
 * MeshStandardMaterial enhanced via onBeforeCompile with view-dependent backlit subsurface scattering.
 * Live uniforms are exposed on material.userData.sssUniforms: { uSssColor, uSssLightDir, uSssThickness, uSssPower }.
 */
export function createSubsurfaceMaterial(T, {
  color = 0xfff4df, sssColor = 0xffcf7a, map = null, normalMap = null, roughnessMap = null,
  roughness = 0.78, metalness = 0.02, thickness = 0.55, power = 3.2, lightDir = [0.4, 0.7, -0.5],
  side = null, vertexColors = false, transparent = false, opacity = 1, envMapIntensity = 0.7, normalScale = null,
} = {}) {
  const dir = Array.isArray(lightDir) ? new T.Vector3(lightDir[0], lightDir[1], lightDir[2]) : new T.Vector3().copy(lightDir);
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  else dir.normalize();

  const params = {
    name: 'subsurface-pbr',
    color, map, normalMap, roughnessMap,
    roughness, metalness, vertexColors, transparent, opacity, envMapIntensity,
  };
  if (side !== null && side !== undefined) params.side = side;
  if (normalScale !== null && normalScale !== undefined) params.normalScale = toVec2(T, normalScale, 1);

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
      .replace('#include <opaque_fragment>', `{
  vec3 sssL = normalize((viewMatrix * vec4(uSssLightDir, 0.0)).xyz);
  vec3 vViewDir = vViewPosition / max(length(vViewPosition), 0.0001);
  vec3 sssH = normalize(sssL + normal * 0.45);
  float sssBack = pow(max(dot(vViewDir, -sssH), 0.0), max(uSssPower, 0.01));
  outgoingLight += uSssColor * (sssBack * uSssThickness + 0.16 * uSssThickness * max(0.0, dot(normal, sssL) * 0.5 + 0.5));
}
#include <opaque_fragment>`);
  };
  return mat;
}

// ---------- 13. planar reflection mirror ----------

/**
 * Real-time planar reflection surface on a horizontal plane y = planeY with oblique near-plane clipping,
 * FBM/sine ripple distortion, Schlick Fresnel reflectivity, tinting and optional circular rim fade.
 */
export function createPlanarReflection(T, {
  size = 32, segments = 1, resolution = 512, planeY = 0, tint = 0x6ab4d8,
  reflectivity = 0.48, ripple = 0.014, opacity = 0.78, radius = 0,
} = {}) {
  const res = Math.max(32, Math.floor(resolution) || 512);
  const renderTarget = new T.WebGLRenderTarget(res, res, {
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: T.UnsignedByteType,
  });
  renderTarget.texture.wrapS = T.ClampToEdgeWrapping;
  renderTarget.texture.wrapT = T.ClampToEdgeWrapping;

  const textureMatrix = new T.Matrix4();
  const uniforms = {
    tReflect: { value: renderTarget.texture },
    uTextureMatrix: { value: textureMatrix },
    uTime: { value: 0 },
    uRipple: { value: ripple },
    uReflectivity: { value: reflectivity },
    uOpacity: { value: opacity },
    uRadius: { value: radius },
    uTint: { value: new T.Color(tint) },
    ...fogUniforms(T),
  };

  const material = new T.ShaderMaterial({
    name: 'planar-reflection',
    transparent: opacity < 1 || radius > 0,
    side: T.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms,
    vertexShader: `
  uniform mat4 uTextureMatrix;
  uniform float uRadius;
  varying vec4 vProjPos;
  varying vec3 vWorld;
  varying vec2 vArm;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec3 arm = (modelMatrix * vec4(position, 0.0)).xyz;
    vArm = uRadius > 0.0 ? arm.xz / max(length(modelMatrix[0].xyz) * uRadius, 0.0001) : vec2(0.0);
    vWorld = world.xyz;
    vProjPos = uTextureMatrix * world;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`,
    fragmentShader: `
  uniform sampler2D tReflect;
  uniform float uTime, uRipple, uReflectivity, uOpacity, uRadius;
  uniform vec3 uTint;
  varying vec4 vProjPos;
  varying vec3 vWorld;
  varying vec2 vArm;
  #include <fog_pars_fragment>
  float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float t = uTime;
    vec2 p = vWorld.xz * 0.55;
    float grain = max(length(dFdx(p)), length(dFdy(p)));
    float nearFade = 1.0 - smoothstep(0.06, 0.38, grain);
    float fbmA = pNoise(p * 1.3 + vec2(t * 0.24, -t * 0.19)) * 0.62 + pNoise(p * 2.9 - vec2(t * 0.36, t * 0.27)) * 0.38;
    float fbmB = pNoise(p * 1.9 + vec2(-t * 0.21, t * 0.29) + vec2(4.7, 9.2)) * 0.6 + pNoise(p * 4.3 + vec2(t * 0.31, -t * 0.25)) * 0.4;
    vec2 wave = vec2(
      0.55 * sin(vWorld.x * 1.7 + vWorld.z * 0.9 + t * 1.45 + fbmA * 3.6) + 0.45 * cos(vWorld.z * 2.3 - vWorld.x * 1.1 - t * 1.2 + fbmB * 3.2),
      0.55 * cos(vWorld.z * 1.9 - vWorld.x * 1.2 - t * 1.35 + fbmA * 3.6) + 0.45 * sin(vWorld.x * 2.5 + vWorld.z * 1.6 + t * 1.1 + fbmB * 3.2)
    );
    vec2 reflUv = clamp(vProjPos.xy / max(vProjPos.w, 0.0001) + wave * uRipple * (0.35 + 0.65 * nearFade), 0.002, 0.998);
    vec3 refl = texture2D(tReflect, reflUv).rgb;
    vec3 n = normalize(vec3(wave.x * uRipple * 4.5 * nearFade, 1.0, wave.y * uRipple * 4.5 * nearFade));
    vec3 eye = cameraPosition - vWorld;
    vec3 v = eye / max(length(eye), 0.0001);
    float fresnel = 0.04 + 0.96 * pow(max(1.0 - max(dot(n, v), 0.0), 0.0001), 3.6);
    float blend = clamp(uReflectivity * (0.65 + 0.85 * fresnel), 0.0, 0.98);
    vec3 col = mix(uTint * 0.38, refl * mix(vec3(1.0), uTint * 1.15, 0.22), blend);
    float alpha = clamp(mix(uOpacity, 1.0, fresnel * 0.45), 0.0, 1.0);
    if (uRadius > 0.0) {
      alpha *= 1.0 - smoothstep(0.86, 1.0, length(vArm));
    }
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`,
  });

  const geometry = new T.PlaneGeometry(size, size, segments, segments);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'planar-reflection';
  mesh.rotation.x = -HALF;
  mesh.position.y = planeY;
  mesh.renderOrder = -1;

  // Pre-allocated scratch state for zero-allocation per-frame reflection rendering
  const mirrorCam = new T.PerspectiveCamera(50, 1, 0.1, 1000);
  const camPos = new T.Vector3(), camDir = new T.Vector3(), camUp = new T.Vector3();
  const mirPos = new T.Vector3(), mirTarget = new T.Vector3(), mirUp = new T.Vector3();
  const upAxis = new T.Vector3(0, 1, 0);
  const clipPlane = new T.Plane(upAxis, -planeY);
  const savedObjs = [], savedVis = [];
  let disposed = false;

  return {
    mesh,
    renderTarget,
    render(renderer, scene, mainCamera, opts) {
      if (disposed || !renderer || !scene || !mainCamera) return;
      mesh.updateWorldMatrix(true, false);
      const py = mesh.matrixWorld.elements[13];
      mainCamera.updateMatrixWorld?.();
      const me = mainCamera.matrixWorld.elements;
      camPos.set(me[12], me[13], me[14]);
      if (camPos.y <= py + 0.001) return;

      camDir.set(-me[8], -me[9], -me[10]).normalize();
      camUp.set(me[4], me[5], me[6]).normalize();
      mirPos.set(camPos.x, 2 * py - camPos.y, camPos.z);
      mirTarget.set(mirPos.x + camDir.x, mirPos.y - camDir.y, mirPos.z + camDir.z);
      mirUp.set(-camUp.x, camUp.y, -camUp.z);

      mirrorCam.fov = mainCamera.fov ?? 50;
      mirrorCam.aspect = mainCamera.aspect ?? 1;
      mirrorCam.near = mainCamera.near ?? 0.1;
      mirrorCam.far = mainCamera.far ?? 1000;
      mirrorCam.zoom = mainCamera.zoom ?? 1;
      mirrorCam.position.copy(mirPos);
      mirrorCam.up.copy(mirUp);
      mirrorCam.lookAt(mirTarget);
      mirrorCam.updateMatrixWorld(true);
      mirrorCam.updateProjectionMatrix();

      // Projective texture matrix (bias * P * V) maps world points on y = py to reflected UV 0..1
      textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      textureMatrix.multiply(mirrorCam.projectionMatrix);
      textureMatrix.multiply(mirrorCam.matrixWorldInverse);

      // Oblique near-plane clipping (Lengyel 2005) discards geometry below y = py in hardware
      clipPlane.set(upAxis, -(py - 0.004));
      clipPlane.applyMatrix4(mirrorCam.matrixWorldInverse);
      const pe = mirrorCam.projectionMatrix.elements;
      const cx = clipPlane.normal.x, cy = clipPlane.normal.y, cz = clipPlane.normal.z, cw = clipPlane.constant;
      const qx = (Math.sign(cx) + pe[8]) / pe[0];
      const qy = (Math.sign(cy) + pe[9]) / pe[5];
      const qz = -1.0;
      const qw = (1.0 + pe[10]) / pe[14];
      const dot = cx * qx + cy * qy + cz * qz + cw * qw;
      if (dot > 1e-4) {
        const scale = 2.0 / dot;
        pe[2] = cx * scale;
        pe[6] = cy * scale;
        pe[10] = cz * scale + 1.0;
        pe[14] = cw * scale;
      }

      savedObjs.length = 0;
      savedVis.length = 0;
      savedObjs.push(mesh);
      savedVis.push(mesh.visible);
      mesh.visible = false;
      const hide = opts && opts.hide ? opts.hide : null;
      if (hide) {
        for (let i = 0; i < hide.length; i++) {
          const obj = hide[i];
          if (obj && obj !== mesh && typeof obj.visible === 'boolean') {
            savedObjs.push(obj);
            savedVis.push(obj.visible);
            obj.visible = false;
          }
        }
      }

      const prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
      const hasXr = !!(renderer.xr && typeof renderer.xr.enabled === 'boolean');
      const prevXr = hasXr ? renderer.xr.enabled : false;
      const hasShadow = !!(renderer.shadowMap && typeof renderer.shadowMap.autoUpdate === 'boolean');
      const prevShadowAuto = hasShadow ? renderer.shadowMap.autoUpdate : false;
      try {
        if (hasXr) renderer.xr.enabled = false;
        if (hasShadow) renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget?.(renderTarget);
        renderer.clear?.();
        renderer.render?.(scene, mirrorCam);
      } finally {
        if (hasShadow) renderer.shadowMap.autoUpdate = prevShadowAuto;
        if (hasXr) renderer.xr.enabled = prevXr;
        renderer.setRenderTarget?.(prevTarget);
        for (let i = savedObjs.length - 1; i >= 0; i--) savedObjs[i].visible = savedVis[i];
        savedObjs.length = 0;
        savedVis.length = 0;
      }
    },
    setTint(c) { if (c !== undefined && c !== null) uniforms.uTint.value.set(c); },
    setReflectivity(v) { if (Number.isFinite(v)) uniforms.uReflectivity.value = clamp(v, 0, 1); },
    setRipple(v) { if (Number.isFinite(v)) uniforms.uRipple.value = Math.max(0, v); },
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

// ---------- 14. WebGL post-processing pipeline ----------

const POST_PRESETS = {
  maritime: {
    shadowTint: [0.94, 0.99, 1.06], highlightTint: [1.05, 1.02, 0.96],
    saturation: 1.08, contrast: 1.04, vignette: 0.28, bloomStrength: 0.24, bloomThreshold: 0.78,
  },
  sunset: {
    shadowTint: [1.02, 0.93, 1.06], highlightTint: [1.10, 1.00, 0.90],
    saturation: 1.14, contrast: 1.06, vignette: 0.30, bloomStrength: 0.30, bloomThreshold: 0.72,
  },
  storm: {
    shadowTint: [0.90, 0.97, 1.08], highlightTint: [0.98, 1.02, 1.06],
    saturation: 0.90, contrast: 1.10, vignette: 0.36, bloomStrength: 0.22, bloomThreshold: 0.76,
  },
  crypt: {
    shadowTint: [0.90, 0.98, 1.04], highlightTint: [1.10, 1.01, 0.88],
    saturation: 1.02, contrast: 1.08, vignette: 0.38, bloomStrength: 0.28, bloomThreshold: 0.70,
  },
  boss: {
    shadowTint: [1.06, 0.90, 0.94], highlightTint: [1.12, 0.97, 0.86],
    saturation: 1.12, contrast: 1.12, vignette: 0.40, bloomStrength: 0.34, bloomThreshold: 0.68,
  },
};

/**
 * Single-pass WebGL post-processing: 7-tap velocity/radial motion blur, 9-tap soft bloom extract,
 * ACES Filmic tone curve, split-toned filmic color grade, saturation, contrast S-curve and vignette.
 * Three.js automatically outputs linear HDR into offscreen WebGLRenderTargets, so ACES runs exactly once.
 */
export function createPostPipeline(T, renderer, scene, camera, {
  preset = 'maritime', bloomStrength = 0.24, bloomThreshold = 0.78, vignette = 0.28,
  saturation = 1.08, contrast = 1.04, reducedMotion = false,
} = {}) {
  const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
  const supportsHalfFloat = !!(gl && (gl.getExtension?.('EXT_color_buffer_float') || gl.getExtension?.('EXT_color_buffer_half_float')));
  const rtType = supportsHalfFloat ? T.HalfFloatType : T.UnsignedByteType;

  const sizeVec = new T.Vector2(1, 1);
  if (renderer && typeof renderer.getDrawingBufferSize === 'function') renderer.getDrawingBufferSize(sizeVec);
  const initW = Math.max(1, Math.round(sizeVec.x || renderer?.domElement?.width || 1));
  const initH = Math.max(1, Math.round(sizeVec.y || renderer?.domElement?.height || 1));

  const renderTarget = new T.WebGLRenderTarget(initW, initH, {
    minFilter: T.LinearFilter, magFilter: T.LinearFilter, type: rtType, format: T.RGBAFormat,
  });
  renderTarget.texture.wrapS = T.ClampToEdgeWrapping;
  renderTarget.texture.wrapT = T.ClampToEdgeWrapping;

  const startKey = Object.prototype.hasOwnProperty.call(POST_PRESETS, preset) ? preset : 'maritime';
  const startCfg = POST_PRESETS[startKey];
  let baseBloom = bloomStrength;
  let isReduced = !!reducedMotion;
  let disposed = false;

  const uniforms = {
    tDiffuse: { value: renderTarget.texture },
    uTexelSize: { value: new T.Vector2(1 / initW, 1 / initH) },
    uBloomStrength: { value: bloomStrength },
    uBloomThreshold: { value: bloomThreshold },
    uMotionBlur: { value: 0 },
    uBlurDir: { value: new T.Vector2(0, 0) },
    uExposure: { value: Number.isFinite(renderer?.toneMappingExposure) ? renderer.toneMappingExposure : 1.0 },
    uSaturation: { value: saturation },
    uContrast: { value: contrast },
    uVignette: { value: vignette },
    uShadowTint: { value: new T.Vector3(...startCfg.shadowTint) },
    uHighlightTint: { value: new T.Vector3(...startCfg.highlightTint) },
  };

  const material = new T.ShaderMaterial({
    name: 'post-pipeline',
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms,
    vertexShader: `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`,
    fragmentShader: `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize, uBlurDir;
  uniform float uBloomStrength, uBloomThreshold, uMotionBlur, uExposure, uSaturation, uContrast, uVignette;
  uniform vec3 uShadowTint, uHighlightTint;
  varying vec2 vUv;
  vec3 brightPass(vec3 c, float thresh) {
    float l = max(max(c.r, c.g), c.b);
    float knee = 0.25;
    float soft = clamp(l - thresh + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / max(4.0 * knee, 0.0001);
    float contrib = max(l - thresh, soft) / max(l, 0.0001);
    return c * contrib;
  }
  vec3 acesFilmic(vec3 color) {
    const mat3 ACESIn = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 ACESOut = mat3(
      vec3(1.60475, -0.10208, -0.00327),
      vec3(-0.53108, 1.10813, -0.07276),
      vec3(-0.07367, -0.00605, 1.07602)
    );
    color *= uExposure / 0.6;
    color = ACESIn * color;
    vec3 a = color * (color + 0.0245786) - 0.000090537;
    vec3 b = color * (0.983729 * color + 0.4329510) + 0.238081;
    return clamp(ACESOut * (a / b), 0.0, 1.0);
  }
  void main() {
    vec3 base = texture2D(tDiffuse, vUv).rgb;
    if (uMotionBlur > 0.001) {
      vec2 dir = uBlurDir;
      float dirLen = length(dir);
      if (dirLen < 0.01) {
        dir = (vUv - vec2(0.5)) * 0.06;
      } else {
        dir = (dir / dirLen) * min(dirLen, 1.0) * 0.032;
      }
      vec2 stepUv = dir * clamp(uMotionBlur, 0.0, 1.0);
      vec3 acc = base * 0.22;
      acc += texture2D(tDiffuse, clamp(vUv - stepUv * 1.0, 0.001, 0.999)).rgb * 0.16;
      acc += texture2D(tDiffuse, clamp(vUv + stepUv * 1.0, 0.001, 0.999)).rgb * 0.16;
      acc += texture2D(tDiffuse, clamp(vUv - stepUv * 2.0, 0.001, 0.999)).rgb * 0.13;
      acc += texture2D(tDiffuse, clamp(vUv + stepUv * 2.0, 0.001, 0.999)).rgb * 0.13;
      acc += texture2D(tDiffuse, clamp(vUv - stepUv * 3.0, 0.001, 0.999)).rgb * 0.10;
      acc += texture2D(tDiffuse, clamp(vUv + stepUv * 3.0, 0.001, 0.999)).rgb * 0.10;
      base = acc;
    }
    if (uBloomStrength > 0.001) {
      vec2 r1 = uTexelSize * 2.5;
      vec2 r2 = uTexelSize * 5.2;
      vec3 b = brightPass(base, uBloomThreshold) * 0.20;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(r1.x, 0.0), 0.001, 0.999)).rgb, uBloomThreshold) * 0.12;
      b += brightPass(texture2D(tDiffuse, clamp(vUv - vec2(r1.x, 0.0), 0.001, 0.999)).rgb, uBloomThreshold) * 0.12;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(0.0, r1.y), 0.001, 0.999)).rgb, uBloomThreshold) * 0.12;
      b += brightPass(texture2D(tDiffuse, clamp(vUv - vec2(0.0, r1.y), 0.001, 0.999)).rgb, uBloomThreshold) * 0.12;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(r2.x, r2.y) * 0.707, 0.001, 0.999)).rgb, uBloomThreshold) * 0.08;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(-r2.x, r2.y) * 0.707, 0.001, 0.999)).rgb, uBloomThreshold) * 0.08;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(r2.x, -r2.y) * 0.707, 0.001, 0.999)).rgb, uBloomThreshold) * 0.08;
      b += brightPass(texture2D(tDiffuse, clamp(vUv + vec2(-r2.x, -r2.y) * 0.707, 0.001, 0.999)).rgb, uBloomThreshold) * 0.08;
      base += b * uBloomStrength;
    }
    vec3 mapped = acesFilmic(base);
    vec3 g = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));
    float lum = dot(g, vec3(0.2126, 0.7152, 0.0722));
    float hiW = smoothstep(0.35, 0.85, lum);
    float loW = 1.0 - smoothstep(0.12, 0.62, lum);
    g *= mix(vec3(1.0), uShadowTint, loW * 0.65);
    g *= mix(vec3(1.0), uHighlightTint, hiW * 0.65);
    g = clamp((g - 0.5) * uContrast + 0.5, 0.0, 1.0);
    vec3 sCurve = g * g * (3.0 - 2.0 * g);
    g = mix(g, sCurve, clamp((uContrast - 1.0) * 1.2, 0.0, 0.22));
    float lum2 = dot(g, vec3(0.2126, 0.7152, 0.0722));
    g = clamp(mix(vec3(lum2), g, uSaturation), 0.0, 1.0);
    vec2 dist = (vUv - vec2(0.5)) * vec2(1.42, 1.28);
    float vig = 1.0 - uVignette * smoothstep(0.28, 1.05, dot(dist, dist));
    g *= clamp(vig, 0.0, 1.0);
    gl_FragColor = vec4(pow(max(g, vec3(0.0)), vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }`,
  });

  const postCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postScene = new T.Scene();
  const quadGeo = new T.PlaneGeometry(2, 2);
  const quadMesh = new T.Mesh(quadGeo, material);
  quadMesh.frustumCulled = false;
  postScene.add(quadMesh);

  return {
    renderTarget,
    material,
    render(dt, opts) {
      if (disposed || !renderer || !scene || !camera) return;
      const mb = opts && Number.isFinite(opts.motionBlur) ? opts.motionBlur : 0;
      uniforms.uMotionBlur.value = isReduced ? 0 : clamp(mb, 0, 1);
      const bd = opts && opts.blurDir ? opts.blurDir : null;
      if (bd) {
        if (Array.isArray(bd)) uniforms.uBlurDir.value.set(bd[0] || 0, bd[1] || 0);
        else uniforms.uBlurDir.value.set(bd.x || 0, bd.y || 0);
      } else {
        uniforms.uBlurDir.value.set(0, 0);
      }
      uniforms.uBloomStrength.value = opts && Number.isFinite(opts.bloomStrength) ? Math.max(0, opts.bloomStrength) : baseBloom;
      uniforms.uExposure.value = Number.isFinite(renderer.toneMappingExposure) ? renderer.toneMappingExposure : 1.0;

      const prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
      try {
        renderer.setRenderTarget?.(renderTarget);
        renderer.render?.(scene, camera);
        renderer.setRenderTarget?.(prevTarget);
        renderer.render?.(postScene, postCamera);
      } finally {
        renderer.setRenderTarget?.(prevTarget);
      }
    },
    setPreset(name) {
      const key = Object.prototype.hasOwnProperty.call(POST_PRESETS, name) ? name : 'maritime';
      const cfg = POST_PRESETS[key];
      uniforms.uShadowTint.value.set(cfg.shadowTint[0], cfg.shadowTint[1], cfg.shadowTint[2]);
      uniforms.uHighlightTint.value.set(cfg.highlightTint[0], cfg.highlightTint[1], cfg.highlightTint[2]);
      uniforms.uSaturation.value = cfg.saturation;
      uniforms.uContrast.value = cfg.contrast;
      uniforms.uVignette.value = cfg.vignette;
      uniforms.uBloomThreshold.value = cfg.bloomThreshold;
      baseBloom = cfg.bloomStrength;
      uniforms.uBloomStrength.value = baseBloom;
    },
    resize(w, h, dpr = 1) {
      if (disposed) return;
      const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
      const pw = Math.max(1, Math.round((Number.isFinite(w) ? w : 1) * scale));
      const ph = Math.max(1, Math.round((Number.isFinite(h) ? h : 1) * scale));
      renderTarget.setSize(pw, ph);
      uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
    },
    setReducedMotion(v) {
      isReduced = !!v;
      if (isReduced) uniforms.uMotionBlur.value = 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      quadMesh.removeFromParent();
      quadGeo.dispose();
      material.dispose();
      renderTarget.dispose();
    },
  };
}
