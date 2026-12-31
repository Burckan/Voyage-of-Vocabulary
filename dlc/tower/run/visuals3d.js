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

/**
 * The surface maps, painted once per stage. Without a 2D canvas (Node) every map is null, and every builder below
 * accepts null.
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
  return { ...maps, dispose() { for (const tex of made) tex.dispose(); made.length = 0; } };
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
