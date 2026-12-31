// 31.12.2026 — One place for the light, water, wind and surface maps of the 3D scenes, so the dungeon, the sea
// and the shipyard look like the same world. Rules that hold for everything below:
//   - T is the namespace of js/three.js. Only the names exported there may be used.
//   - Nothing here allocates per frame. Move a material by writing to its uniforms (uTime, uNight ...).
//   - A material that includes the fog chunk follows scene.fog by itself; without fog it costs nothing.
//   - Textures belong to whoever made them. The dispose() of a mesh frees its geometry and material only.
import { Float32BufferAttribute } from './three.js';

const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2;
const GLOW = 2; // light is added after the water has been drawn, or a large sea would paint over it
const REPEAT = 1000; // the WebGL "repeat" wrap; its name is not exported by our three.js
const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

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
  if (tile) { tex.wrapS = tex.wrapT = REPEAT; tex.anisotropy = 4; }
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

/**
 * All procedural maps of the game. A map is painted when it is first read, so a scene pays only for the maps it uses
 * (about 10 to 40 ms each): read them while the scene is built, not during play. Every map is null where there is no canvas,
 * and every material accepts that. The five surface maps tile, so set tex.repeat freely. The geometry needs a uv attribute
 * to show them. After dispose() the set is empty.
 */
export function createSurfaceTextures(T) {
  const surface = { tile: true, albedo: true }, dither = seeded(5);
  const radius = (x, y, size) => Math.min(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2 - 1), 1);
  const soft = a => (a > 0.004 ? a + (dither() - 0.5) / 255 : a); // hides the steps of a wide, faint gradient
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
  };
  const made = new Map(), set = {};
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
