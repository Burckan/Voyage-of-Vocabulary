// 29.12.2026: the dungeon borrows the Observatory's wardrobe and the caller's
// clock. No separate animation loop, network assets or persistent game state.
// 31.12.2026: carved masonry, soft shadows, wet obsidian, coloured light shafts, candles, banners and a camera with
// weight, all from the shared workshop in run/visuals3d.js.
// 02.01.2027: HDRI sky IBL, PBR normal/roughness masonry & bosses, SSS votive wax, real planar obsidian mirror and
// single-pass filmic post-processing with soft bloom and combat velocity motion blur.
import * as T from '../run/three.js';
import { buildScholarHero, readScholarSpec, buildCohesionSentinel } from '../run/models3d.js';
import {
  applyFilmicRenderer, createGothicTextures, createPbrMaterial, createHdriSky,
  createSubsurfaceMaterial, createPlanarReflection, createPostPipeline,
  bakeVertexAO, createContactShadow, createReflectiveFloorShader,
  createWindBannerShader, createVolumetricShaft, createBloomHalo, createFireflyField, createDampedCameraRig,
} from '../run/visuals3d.js';

const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
const GOLD = 0xeab452, BRASS = 0x936137, PALE = 0xffe6a0, ICE = 0x67edff;
const INK = 0x17162e, STEEL = 0x575775, SLATE = 0x3d4864, ASH = 0x8591ad;
const clamp = x => Math.min(1, Math.max(0, x));
const VIOLET = 0xc452ff, FIRE = 0xffa24a;
const moods = [
  { fog: 0x111d34, sky: 0xaccaff, rim: 0x619bff, key: 0xffd394, glass: 0x468cdd, light: 0xffc46a, floor: 0x0f1a38, cloth: 0x1d3f96, mirror: 0x5c6eb0 },
  { fog: 0x241541, sky: 0xb9a4ff, rim: 0xc452ff, key: 0x8beeff, glass: 0x9c53ff, light: 0x58eeff, floor: 0x1a1040, cloth: 0x5a1f9c, mirror: 0x7b58b8 },
  { fog: 0x100e21, sky: 0xffebc9, rim: 0xff902f, key: 0xffedac, glass: 0xd27236, light: 0xffdc68, floor: 0x1b1328, cloth: 0x8c1730, mirror: 0x966b5c },
];
const TONES = Object.keys(moods[0]);
const bosses = ['crypt_warden', 'sentinel_boss', 'arch_examiner'];

function place(parent, child, x = 0, y = 0, z = 0) {
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}
const group = (p, ...xyz) => place(p, new T.Group(), ...xyz);
const mesh = (p, geo, mat, ...xyz) => place(p, new T.Mesh(geo, mat), ...xyz);
const bright = color => new T.MeshBasicMaterial({ color, fog: false });
// Frees everything below root except what the whole stage shares. Painted maps are not freed here, because the next
// room or the wardrobe still needs them: they are noted in `maps`, and dispose() closes them once at the end.
function release(root, shared, maps) {
  const resources = new Set();
  root.traverse(o => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry) resources.add(o.geometry);
    if (!o.material) return;
    resources.add(o.material);
    for (const map of [o.material.map, o.material.normalMap, o.material.roughnessMap, o.material.uniforms?.uMap?.value]) if (map) maps.add(map);
  });
  for (const resource of resources) if (!shared?.has(resource)) resource.dispose();
  root.clear();
}

// Lambert has no highlight. A few extra lines give every carved edge the colour of the back light and let warm,
// saturated paint (gilding, brass, bone) mirror a bright band. One material still draws stone and gold together.
function polish(mat, gleam, strength = 1) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uEdge = gleam.edge;
    shader.uniforms.uShine = gleam.shine;
    shader.uniforms.uPolish = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEdge, uShine;\nuniform float uPolish;')
      .replace('#include <opaque_fragment>', `
        vec3 toEye = normalize(vViewPosition);
        float graze = pow(max(1.0 - max(dot(normal, toEye), 0.0), 0.0001), 2.6);
        float gilt = smoothstep(0.2, 0.55, diffuseColor.r - diffuseColor.b);
        vec3 mirror = reflect(-toEye, normal);
        float band = smoothstep(0.15, 0.62, mirror.y) * (1.0 - smoothstep(0.62, 1.0, mirror.y) * 0.65);
        outgoingLight += uPolish * (uEdge * graze * (0.45 + 0.55 * smoothstep(-0.4, 0.8, normal.y))
          + uShine * diffuseColor.rgb * gilt * (band * 0.75 + graze * 0.5));
        #include <opaque_fragment>`);
  };
  return mat;
}

// The Scholar and the Sentinel come from the shared model workshop, which owns their surfaces and their shadows.
// Here they only learn the light of this chamber, once per material.
function acclimatise(root, gleam, strength) {
  const seen = new Set();
  root.traverse(({ material: mat }) => {
    if (mat?.isMeshLambertMaterial && mat.vertexColors && !seen.has(mat)) seen.add(polish(mat, gleam, strength));
  });
}

// Texture coordinates in metres, so a stone course is as high on a thin moulding as on the wall behind it.
// Drums keep a whole number of tiles around, and `slip` starts every block at another place in the quarry.
// Gold leaf on flat inlays and thin rings uses the plain field between the cut lines: a whole vine on a finger's width
// of metal looks like the grain of wood.
function masonry(geo, slip, { tile, leaf }) {
  const { type, parameters: q } = geo, p = geo.attributes.position, n = geo.attributes.normal, old = geo.attributes.uv, uv = [];
  const around = type === 'CylinderGeometry' ? Math.max(1, Math.round(TAU * Math.max(q.radiusTop, q.radiusBottom) / tile)) : 0;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (type === 'TorusGeometry') uv.push(old.getX(i) * Math.max(1, Math.round(TAU * q.radius / tile)), leaf ? 0.2 + 0.1 * old.getY(i) : old.getY(i));
    else if (leaf && ny > 0.8) uv.push(p.getX(i) / tile / 6 + slip, 0.25 + p.getZ(i) / tile / 40);
    else if (ny > 0.8) uv.push(p.getX(i) / tile + slip, p.getZ(i) / tile + 0.5);
    else if (around) uv.push(old.getX(i) * around + slip, p.getY(i) / tile + slip);
    else if (type === 'BoxGeometry') uv.push((nx > nz ? p.getZ(i) : p.getX(i)) / tile + slip, p.getY(i) / tile + slip);
    else uv.push(old ? old.getX(i) + slip : p.getX(i) / tile + slip, old ? old.getY(i) : p.getY(i) / tile + slip);
  }
  return uv;
}

// Combine fixed details per moving joint and material. A column with dozens
// of mouldings or a suit of armour costs one lit draw, even on a phone.
// With a root in finish(), joints marked `still` are welded together too: the whole chapel is then a handful of draws.
function carvings({ stone, gilt = null, iron = null, textures = {} }) {
  const batches = new Map(), halos = [], color = new T.Color();
  function part(parent, paint, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mat = paint.isMaterial ? paint : gilt && (paint === GOLD || paint === BRASS) ? gilt : iron && parent.userData.iron ? iron : stone;
    if (!batches.has(parent)) batches.set(parent, new Map());
    const materials = batches.get(parent);
    if (!materials.has(mat)) materials.set(mat, { positions: [], normals: [], colors: [], uvs: [], indices: [] });
    const { positions, normals, colors, uvs, indices } = materials.get(mat);
    if (mat.userData.tile) for (const c of masonry(geo, Math.abs(x * 0.37 + y * 0.61 + z * 0.23) % 1, mat.userData)) uvs.push(c);
    if (rz) geo.rotateZ(rz);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    const p = geo.attributes.position, n = geo.attributes.normal, offset = positions.length / 3;
    if (mat.vertexColors) color.set(mat === gilt ? (paint === GOLD ? 0xffeccb : 0xc4a184) : paint); // the leaf brings its own yellow
    for (let i = 0; i < p.count; i++) {
      positions.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      if (mat.vertexColors) colors.push(color.r, color.g, color.b);
    }
    const count = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < count; i++) indices.push(offset + (geo.index ? geo.index.getX(i) : i));
    geo.dispose();
  }
  function build(b) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(b.positions, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(b.normals, 3));
    if (b.colors.length) geo.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3));
    if (b.uvs.length) geo.setAttribute('uv', new T.Float32BufferAttribute(b.uvs, 2));
    geo.setIndex(b.indices);
    return geo;
  }
  function hang(parent, geo, mat) {
    const one = mesh(parent, geo, mat);
    one.receiveShadow = !!(mat.isMeshLambertMaterial || mat.isMeshStandardMaterial);
    one.castShadow = one.receiveShadow && !mat.transparent && parent.userData.cast !== false;
    if (mat.userData.layer !== undefined) one.renderOrder = mat.userData.layer;
  }
  function finish(root = null) {
    const welds = new Map();
    for (const [parent, materials] of batches) for (const [mat, b] of materials) {
      const geo = build(b);
      // Crevices are baked per joint, before the weld, while its own foot and axis are still known.
      if (b.colors.length && parent.userData.ao !== false) bakeVertexAO(geo, parent.userData.ao);
      if (!root || (parent !== root && !parent.userData.still)) { hang(parent, geo, mat); continue; }
      if (parent !== root) {
        parent.updateWorldMatrix(true, false);
        geo.applyMatrix4(parent.matrixWorld);
      }
      if (!welds.has(mat)) welds.set(mat, { positions: [], normals: [], colors: [], uvs: [], indices: [] });
      const w = welds.get(mat), offset = w.positions.length / 3;
      for (const [list, name] of [[w.positions, 'position'], [w.normals, 'normal'], [w.colors, 'color'], [w.uvs, 'uv']]) {
        const values = geo.attributes[name]?.array;
        if (values) for (let i = 0; i < values.length; i++) list.push(values[i]);
      }
      for (const i of b.indices) w.indices.push(offset + i);
      geo.dispose();
    }
    for (const [mat, w] of welds) hang(root, build(w), mat);
    batches.clear();
  }
  return {
    part, finish, halos,
    box: (p, c, w, h, d, ...at) => part(p, c, new T.BoxGeometry(w, h, d), ...at),
    drum: (p, c, top, base, h, sides, ...at) => part(p, c, new T.CylinderGeometry(top, base, h, sides), ...at),
    gem: (p, c, w, h, d, ...at) => part(p, c, new T.IcosahedronGeometry(1).scale(w, h, d), ...at),
    ring: (p, c, r, tube, ...at) => part(p, c, new T.TorusGeometry(r, tube, 5, r > 2 ? 96 : 36), ...at),
    // A glow around a lamp or a rune. The stage breathes the ones a foe brings with it.
    halo(p, c, size, opacity, ...at) {
      const one = place(p, createBloomHalo(T, textures.bloomHalo, { color: c, size, opacity }), ...at);
      halos.push({ uniforms: one.material.uniforms, base: opacity });
      return one;
    },
  };
}

const planeVertex = `
  varying vec2 v;
  void main() {
    v = uv * 2.0 - 1.0;
    vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }`;

// Soft pools of coloured light with a radial falloff. Nothing is drawn to a second canvas or read back from WebGL.
function poolMaterial(color, opacity) {
  return new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, strength: { value: opacity } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: planeVertex,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 tint;
      uniform float strength;
      void main() {
        float a = max(0., 1. - dot(v,v));
        gl_FragColor = vec4(tint, a*a*a*strength);
        #include <colorspace_fragment>
      }`,
  });
}
function pool(parent, color, opacity, w, h, x, y, z, ground = false) {
  const light = mesh(parent, new T.PlaneGeometry(w, h), poolMaterial(color, opacity), x, y, z);
  light.renderOrder = 2; // over the floor, its shadows and the coloured glass
  if (ground) light.rotation.x = -HALF;
  return light;
}

// The pointed opening clips a leaded mosaic with a six-petal rose window.
// Both glass colours follow the act, leaving the stone tracery in silhouette.
function lancets() {
  return new T.ShaderMaterial({
    uniforms: { glass: { value: new T.Color() }, sun: { value: new T.Color() } },
    vertexShader: planeVertex,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 glass, sun;
      void main() {
        vec2 p = vec2(v.x, v.y*2.38);
        float edge = length(vec2(abs(p.x)+.72, max(0., p.y-.82)));
        if (edge > 1.72) discard;
        vec2 grid = vec2(p.x*2.+p.y*1.55, p.x*2.-p.y*1.55);
        vec2 seam = abs(fract(grid)-.5);
        float lead = smoothstep(.021,.058,min(seam.x,seam.y));
        float cell = fract(dot(floor(grid+.5),vec2(.437,.813)));
        vec3 pane = mix(glass,sun,cell > .78 ? .67 : cell*.24) * (.38+.55*cell);
        float mullion = abs(abs(p.x)-.34);
        if (p.y < .13) lead *= smoothstep(.026,.052,mullion);
        vec2 q = p-vec2(0.,.91);
        float r = length(q);
        if (r < .78) {
          float a = atan(q.y,q.x);
          float petal = length(vec2(cos(a)*r,sin(a)*r)) - .40 - .205*cos(6.*a);
          pane = mix(glass,sun,1.-smoothstep(.0,.13,abs(petal)));
          lead = smoothstep(.025,.053,abs(petal)) * smoothstep(.01,.05,abs(r-.70));
          if (r < .155) { pane = sun*1.6; lead = 1.; }
        }
        if (edge > 1.61 || p.y < -2.28) pane = sun*.72;
        gl_FragColor = vec4(pane*(.11+.89*lead),1.);
        #include <colorspace_fragment>
      }`,
  });
}

const BAY = TAU / 14, APSE = 6.65, HALF_BAY = APSE * Math.tan(BAY / 2);
// Eight piers stand between and beside the seven windows; four braziers [x, z, size] stand in front of them.
const LEAN = Math.atan(HALF_BAY / (APSE - 0.36)), PIER_R = Math.hypot(HALF_BAY, APSE - 0.36);
const PIERS = [-3 * BAY - LEAN, ...[-3, -2, -1, 0, 1, 2, 3].map(i => i * BAY + LEAN)];
const BANNER_Y = 5.72, BANNER_R = PIER_R - 0.62;
const LAMPS = [[-3.75, -3.35, 1.08], [3.75, -3.35, 1.08], [-4.45, 0.25, 0.96], [4.45, 0.25, 0.96]];
// One instance per place: [angle on the apse, radius, height, scale, turn], facing the middle of the chamber.
function around(scene, geo, mat, places) {
  const all = new T.InstancedMesh(geo, mat, places.length), dummy = new T.Object3D();
  places.forEach(([a, r, y, size = 1, turn = 0], i) => {
    dummy.position.set(r * Math.sin(a), y, -r * Math.cos(a));
    dummy.rotation.set(0, turn - a, 0);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    all.setMatrixAt(i, dummy.matrix);
  });
  all.instanceMatrix.needsUpdate = true;
  all.frustumCulled = false; // the culling sphere of one instance says nothing about a half circle of them
  scene.add(all);
  return all;
}

function apse(scene, kit, glass, glow, accent) {
  const { box, drum, gem, ring } = kit;
  const half = HALF_BAY, windows = [];
  for (let i = -3; i <= 3; i++) {
    const a = i * BAY;
    const bay = group(scene, APSE * Math.sin(a), 0, -APSE * Math.cos(a));
    bay.rotation.y = -a;
    bay.userData.still = true;
    bay.userData.ao = { min: 0.4, floorY: -0.2, height: 4.2, radialWeight: 0 };
    windows.push([a, APSE - 0.015, 2.61]);
    box(bay, 0x2b3150, half * 2 + 0.1, 9, 0.32, 0, 4.4, -0.17);
    for (const y of [0.22, 0.64, 5.51]) box(bay, SLATE, 2 * half, 0.13, 0.51, 0, y);
    for (const side of [-1, 1]) {
      box(bay, STEEL, 0.12, 2.62, 0.21, side * 0.85, 1.99, 0.1);
      // Two intersecting arcs spring from the capitals, narrowing to a cusp.
      for (let j = 0; j < 9; j++) {
        const b = (j + 0.5) * 1.11 / 9;
        const x = side * (2.52 * Math.cos(b) - 1.19), y = 2.97 + 2.52 * Math.sin(b);
        box(bay, j % 2 ? SLATE : 0x505b79, 0.33, 0.307, 0.52, x, y, 0.31, 0, 0, side * b);
        box(bay, BRASS, 0.047, 0.301, 0.056, x - side * 0.105 * Math.cos(b), y - 0.105 * Math.sin(b), 0.584, 0, 0, side * b);
      }
      // Adjacent bays share a fluted pier.
      if (side < 0 && i !== -3) continue;
      const x = side * half;
      drum(bay, SLATE, 0.23, 0.29, 6.45, 10, x, 3.22, 0.36);
      for (let k = -2; k <= 2; k++) {
        const b = k * 0.67;
        drum(bay, k ? STEEL : ASH, 0.056, 0.073, 2.37, 6, x + Math.sin(b) * 0.25, 1.56, 0.36 + Math.cos(b) * 0.25);
      }
      for (const y of [0.16, 2.95]) {
        drum(bay, SLATE, 0.42, 0.43, 0.32, 8, x, y, 0.36);
        drum(bay, BRASS, 0.39, 0.38, 0.065, 10, x, y + 0.15, 0.36);
        drum(bay, STEEL, 0.37, 0.34, 0.12, 10, x, y + (y > 1 ? -0.21 : 0.21), 0.36);
      }
      drum(bay, SLATE, 0.5, 0.58, 0.24, 8, x, -0.1, 0.36); // down to the lower floor
    }
    gem(bay, GOLD, 0.17, 0.33, 0.15, 0, 5.1, 0.62);
    ring(bay, BRASS, 0.61, 0.047, 0, 3.34, 0.07);
    gem(bay, accent, 0.079, 0.147, 0.086, 0, 3.34, 0.12);
  }
  // Bare wall beyond the last piers, for wide phones. It casts no shadow: it stands between the lamp and the dais.
  const flank = group(scene);
  flank.userData.ao = { min: 0.4, floorY: -0.2, height: 4.2, radialWeight: 0 };
  flank.userData.cast = false;
  for (const a of [-4 * BAY, 4 * BAY]) {
    const wall = (paint, h, d, y, r) => box(flank, paint, half * 2 + 0.1, h, d, r * Math.sin(a), y, -r * Math.cos(a), 0, -a);
    wall(0x2b3150, 9, 0.32, 4.4, APSE + 0.17);
    for (const y of [0.22, 0.64, 5.51]) wall(SLATE, 0.13, 0.51, y, APSE);
  }
  for (const a of PIERS) { // the rail a banner hangs from
    const rail = group(scene, BANNER_R * Math.sin(a), BANNER_Y, -BANNER_R * Math.cos(a));
    rail.rotation.y = -a;
    rail.userData.still = true;
    rail.userData.ao = false;
    box(rail, BRASS, 0.86, 0.05, 0.05);
    box(rail, BRASS, 0.05, 0.05, 0.6, 0, 0, -0.3);
    for (const s of [-1, 1]) gem(rail, GOLD, 0.055, 0.075, 0.055, s * 0.45);
  }
  around(scene, new T.PlaneGeometry(1.59, 3.79), glass, windows);
  around(scene, new T.PlaneGeometry(3.26, 5.42), glow, windows.map(([a]) => [a, APSE - 0.63, 2.75])).renderOrder = 2;
}

function banners(scene) {
  const geo = new T.PlaneGeometry(0.7, 2.5, 6, 14), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { // a swallowtail foot
    const x = p.getX(i), y = p.getY(i) - 1.25;
    p.setXYZ(i, x, y + 0.34 * clamp((-y - 1.75) / 0.75) * (1 - Math.abs(x) / 0.35), 0);
  }
  const mat = createWindBannerShader(T, { baseColor: moods[0].cloth, tipColor: 0x9a6a2c, sway: 0.13, speed: 1.15, anchor: 'top' });
  around(scene, geo, mat, PIERS.map(a => [a, BANNER_R, BANNER_Y - 0.02]));
  return mat.uniforms;
}

// Votive candles crowd the foot of every pier and the window ledges. Translucent wax bodies glow warmly from within
// via subsurface scattering while instanced PBR brass dishes, GPU-flickered flames and halo points complete the cluster.
function candles(scene, textures, giltMat) {
  const uTime = { value: 0 }, uPixels = { value: 720 };
  const waxMat = createSubsurfaceMaterial(T, {
    color: 0xfff0d0,
    sssColor: 0xffa63d,
    thickness: 0.72,
    power: 2.2,
    roughness: 0.48,
    metalness: 0.02,
    vertexColors: true,
    lightDir: [0, 0.94, 0.34],
    envMapIntensity: 0.55,
  });
  waxMat.emissive.setHex(0xff9436);
  waxMat.emissiveIntensity = 0.16;

  const flameMat = new T.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: `
      uniform float uTime;
      varying float vTip;
      void main() {
        float lick = max(position.y - .335, 0.), seed = dot(instanceMatrix[3].xz, vec2(3.7, 5.1));
        vec3 p = position;
        p.x += lick * .32 * sin(uTime * 6.1 + seed);
        p.z += lick * .32 * sin(uTime * 4.7 + seed * 1.7);
        p.y += lick * .3 * sin(uTime * 11. + seed * 2.3);
        vTip = smoothstep(.335, .47, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying float vTip;
      void main() {
        vec3 flame = mix(vec3(2.4, 1.85, 0.9), vec3(2.0, 0.72, 0.16), vTip);
        gl_FragColor = vec4(flame, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const bodyKit = carvings({ stone: waxMat, gilt: giltMat }), bodyOne = new T.Group();
  bodyOne.userData.ao = { min: 0.65, floorY: 0, height: 0.32, radialWeight: 0 };
  bodyKit.drum(bodyOne, BRASS, 0.082, 0.06, 0.03, 8, 0, 0.015);
  bodyKit.drum(bodyOne, 0xefd0a0, 0.043, 0.05, 0.29, 8, 0, 0.17);
  bodyKit.drum(bodyOne, 0xfff4d8, 0.05, 0.043, 0.03, 8, 0, 0.31);
  bodyKit.finish();

  const flameKit = carvings({ stone: flameMat }), flameOne = new T.Group();
  flameOne.userData.ao = false;
  flameKit.gem(flameOne, flameMat, 0.027, 0.068, 0.027, 0, 0.402);
  flameKit.finish();

  const places = [], light = [], size = [];
  PIERS.forEach((a, k) => {
    for (let i = 0; i < 8; i++) {
      const u = (i * 0.618 + k * 0.29) % 1, v = (i * 0.382 + k * 0.17) % 1;
      const at = a + (u - 0.5) * 0.3, r = 5.42 + v * 0.42;
      if (LAMPS.some(([x, z]) => Math.hypot(r * Math.sin(at) - x, r * Math.cos(at) + z) < 0.85)) continue; // a brazier stands here
      places.push([at, r, -0.2, 0.62 + 0.8 * ((i * 0.47 + k * 0.13) % 1), i * 2.1]);
    }
  });
  for (let k = -3; k <= 3; k++) for (const [t, s] of [[-0.62, 0.74], [-0.47, 0.98], [0.5, 0.9], [0.65, 0.7]]) {
    places.push([k * BAY + Math.atan(t / 6.45), 6.45 / Math.cos(Math.atan(t / 6.45)), 0.705, s, t * 9]);
  }
  for (const child of bodyOne.children) around(scene, child.geometry, child.material, places);
  around(scene, flameOne.children[0].geometry, flameMat, places);
  for (const [a, r, y, s] of places) { light.push(r * Math.sin(a), y + 0.4 * s, -r * Math.cos(a)); size.push(s); }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(light, 3));
  geo.setAttribute('aSize', new T.Float32BufferAttribute(size, 1));
  const glow = new T.Points(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    defines: textures.bloomHalo ? { USE_HALO_MAP: '' } : {},
    uniforms: { uTime, uPixels, uMap: { value: textures.bloomHalo || null } },
    vertexShader: `
      attribute float aSize;
      uniform float uTime, uPixels;
      varying float vLight;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        mv.z += .12;
        vLight = .5 + .1 * sin(uTime * 9. + position.x * 3.7 + position.z * 5.1);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = .62 * aSize * uPixels * .5 * projectionMatrix[1][1] / max(-mv.z, .5);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vLight;
      void main() {
        #ifdef USE_HALO_MAP
          float a = texture2D(uMap, gl_PointCoord).a;
        #else
          float a = pow(max(1. - 2. * length(gl_PointCoord - .5), .0001), 2.5);
        #endif
        gl_FragColor = vec4(1., .63, .25, a * vLight);
        #include <colorspace_fragment>
      }`,
  }));
  glow.frustumCulled = false;
  glow.renderOrder = 3;
  scene.add(glow);
  return { uTime, uPixels, waxSss: waxMat.userData.sssUniforms };
}

// Light falls from the tall windows on to the runes. Under every shaft lies the picture of its rose window.
const SHAFTS = [-2, -1, 1, 2];
function lightfall(scene, textures) {
  const up = new T.Vector3(0, 1, 0), from = new T.Vector3(), to = new T.Vector3(), beams = [];
  for (const i of SHAFTS) {
    const a = i * BAY;
    from.set(6.3 * Math.sin(a), 4.5, -6.3 * Math.cos(a));
    to.set(2.5 * Math.sin(a * 0.92), -0.35, -2.5 * Math.cos(a * 0.92));
    const beam = createVolumetricShaft(T, textures.godRay, { opacity: 0, radiusTop: 0.6, radiusBottom: 1.4, height: from.distanceTo(to) });
    beam.position.copy(from).add(to).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(up, from.sub(to).normalize());
    scene.add(beam);
    beams.push(beam.material.uniforms);
  }
  const mosaic = new T.MeshBasicMaterial({
    map: textures.stainedCaustic, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  });
  const lying = new T.PlaneGeometry(1.75, 2.7).rotateX(-HALF);
  const caustics = around(scene, lying, mosaic, [-2, -1, 0, 1, 2].map(i => [i * BAY * 0.94, 2.86, 0.014, i ? 1 : 0.86]));
  caustics.renderOrder = 1;
  caustics.visible = !!textures.stainedCaustic; // without its picture it would be a white sheet
  return { beams, mosaic, caustics };
}

// Two materials lie on the carved floor: a wet sheen over the obsidian, and a sheet that only shows the soft shadows,
// because the sheen does not know the lamp's shadow map.
// The shared floor mirrors two flames in square slabs. This one is a round dais with four flames and seven windows, so
// a few lines are added: slabs cut along the 24 engraved spokes, the second pair of flames, and a mirror ray that
// meets the curved wall and finds the lancet there. Should the shared shader change, the plain floor is still whole.
function floorMaterials() {
  const lamp = i => new T.Vector3(LAMPS[i][0], 1.62 * LAMPS[i][2] / 1.08, LAMPS[i][1]);
  const sheen = createReflectiveFloorShader(T, {
    baseColor: moods[0].floor, sheenColor: moods[0].rim, warmColor: FIRE, warmPos1: lamp(0), warmPos2: lamp(1), reflectivity: 0.6, opacity: 0.68,
  });
  Object.assign(sheen.uniforms, {
    uWarmPos3: { value: lamp(2) }, uWarmPos4: { value: lamp(3) },
    uGlass: { value: new T.Color(moods[0].glass) }, uSun: { value: new T.Color(moods[0].light) }, uMirror: { value: 0.5 },
  });
  sheen.fragmentShader = sheen.fragmentShader
    .replace('vec2 cell = vLocal.xz / 1.25 + 0.5,', `float ringed = length(vLocal.xz);
        vec2 cell = vec2(atan(vLocal.x, vLocal.z) * ${(24 / TAU).toFixed(5)} + 0.5, ringed < 3.03 ? 0.5 : ringed < 4.79 ? 1.5 : ringed * 0.8),`)
    .replace('flame(uWarmPos2, N, V, gloss, 2.4);', 'flame(uWarmPos2, N, V, gloss, 2.4) + 0.7 * (flame(uWarmPos3, N, V, gloss, 4.1) + flame(uWarmPos4, N, V, gloss, 5.7));')
    .replace('void main() {', `
      uniform vec3 uWarmPos3, uWarmPos4, uGlass, uSun;
      uniform float uMirror;
      vec3 lancets(vec3 N, vec3 V, float gloss) {
        vec3 ray = reflect(-V, N);
        float a = max(dot(ray.xz, ray.xz), 0.0001), b = dot(vWorld.xz, ray.xz), c = dot(vWorld.xz, vWorld.xz) - ${(APSE * APSE).toFixed(3)};
        if (c > 0.0) return vec3(0.0); // the strip of floor behind the wall
        float reach = (sqrt(max(b * b - a * c, 0.0)) - b) / a;
        vec3 wall = vWorld + ray * reach;
        float bay = atan(wall.x, -wall.z) * ${(1 / BAY).toFixed(5)}, middle = clamp(floor(bay + 0.5), -3.0, 3.0);
        vec2 p = vec2((bay - middle) * ${(BAY * APSE / 0.795).toFixed(4)}, (wall.y - 2.61) * 1.256);
        float soft = 0.1 + 0.045 * reach; // the image melts with distance, as it does on wet stone
        float edge = length(vec2(abs(p.x) + 0.72, max(0.0, p.y - 0.82)));
        float inside = (1.0 - smoothstep(1.66 - soft, 1.66 + soft, edge)) * smoothstep(-2.3 - soft, -2.3 + soft, p.y);
        float rose = 1.0 - smoothstep(0.1, 0.5, length(p - vec2(0.0, 0.91)));
        float lead = 0.72 + 0.28 * smoothstep(0.0, 0.22, abs(abs(p.x) - 0.34));
        return mix(uGlass, uSun, 0.16 + 0.6 * rose) * inside * lead * (0.35 + 0.65 * gloss);
      }
      void main() {`)
    .replace('float alpha = uOpacity;', `color += lancets(N, V, gloss) * uMirror * (0.3 + 1.5 * fresnel) * (1.0 - 0.7 * seam);
        float alpha = uOpacity;`);
  sheen.userData.layer = -2;
  const shade = new T.MeshLambertMaterial({ transparent: true, depthWrite: false, fog: false });
  shade.userData.layer = 0;
  shade.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(0.002, 0.002, 0.008, 0.74 * (1.0 - getShadowMask()));');
  };
  return { sheen, shade };
}

function dais(scene, kit, accent, obsidian, sheets) {
  const { drum, ring, box, gem, part } = kit;
  const disc = (mat, r, y) => part(scene, mat, new T.CylinderGeometry(r, r, 0.002, 96), 0, y);
  drum(scene, INK, 9, 9, 0.29, 64, 0, -0.35);
  drum(scene, 0x434d72, 4.8, 5, 0.24, 80, 0, -0.121);
  ring(scene, BRASS, 4.83, 0.03, 0, -0.012, 0, HALF);
  disc(obsidian, 9, -0.204);
  disc(obsidian, 4.79, 0.001);
  for (const sheet of sheets) {
    const lift = sheet.userData.layer < 0 ? 0 : 0.0015;
    disc(sheet, 9, -0.2 + lift);
    disc(sheet, 4.79, 0.004 + lift);
  }
  for (const r of [0.83, 1.04, 1.56, 2.82, 3.03, 3.46, 3.59, 4.32, 4.69]) {
    ring(scene, INK, r, 0.045, 0, -0.023, 0, HALF);
    ring(scene, r === 1.04 || r === 3.46 ? accent : BRASS, r, 0.016, 0, 0.015, 0, HALF);
  }
  for (let i = 0; i < 48; i++) {
    const a = TAU * i / 48, x = Math.sin(a), z = Math.cos(a);
    box(scene, INK, 0.022, 0.012, 1.07, x * 4.14, 0.003, z * 4.14, 0, a);
    if (i % 2 === 0) box(scene, INK, 0.018, 0.01, 1.23, x * 2.19, 0.003, z * 2.19, 0, a);
    // Chisel a different combination of strokes into each radial cartouche.
    if (i % 6 === 0) {
      gem(scene, accent, 0.134, 0.058, 0.197, 3.24 * x, 0.022, 3.24 * z, 0, a);
      box(scene, GOLD, 0.33, 0.019, 0.33, 4.0 * x, 0.015, 4.0 * z, 0, a + PI / 4);
    } else {
      box(scene, accent, 0.026, 0.014, 0.24, 3.24 * x, 0.014, 3.24 * z, 0, a);
      for (const s of [-1, 1]) {
        const r = 3.24 + 0.047 * s;
        box(scene, accent, 0.026, 0.015, 0.142, r * x + s * z * 0.05, 0.014, r * z - s * x * 0.05, 0, a + (i % (s + 4) ? 0.86 : -0.86));
      }
    }
    if (i % 6 === 0) {
      for (const s of [-1, 1]) box(scene, GOLD, 0.028, 0.018, 1.07,
        0.91 * x + s * 0.137 * z, 0.012, 0.91 * z - s * 0.137 * x, 0, a - s * 0.26);
    }
  }
  ring(scene, accent, 0.37, 0.023, 0, 0.015, 0, HALF);
  gem(scene, GOLD, 0.21, 0.065, 0.21, 0, 0.015);
}

// The coal bed and iron basket stay still. Animate just the flame cluster
// and let the vertex shader lift all the embers from one immutable buffer.
function brazier(parent, kit, x, z, size) {
  const { drum, box, gem } = kit;
  const base = group(parent, x, 0, z);
  base.scale.setScalar(size);
  base.userData.still = true;
  base.userData.iron = true;
  drum(base, INK, 0.21, 0.42, 0.22, 8, 0, 0.11);
  drum(base, STEEL, 0.14, 0.18, 0.64, 8, 0, 0.51);
  drum(base, INK, 0.48, 0.17, 0.31, 10, 0, 0.89);
  for (const y of [0.24, 0.74, 1.05]) drum(base, BRASS, y > 1 ? 0.5 : 0.23, y > 1 ? 0.5 : 0.23, 0.065, 10, 0, y);
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    box(base, STEEL, 0.063, 0.54, 0.076, 0.405 * Math.sin(a), 1.013, 0.405 * Math.cos(a), 0.69, a);
  }
  const flames = group(base, 0, 1.056);
  const fire = bright(0xff731c), core = bright(0xffed8a);
  drum(flames, fire, 0.416, 0.31, 0.083, 10);
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7, h = 0.25 + 0.086 * Math.cos(i * 2.4);
    gem(flames, i % 2 ? core : fire, 0.149, h, 0.136, 0.21 * Math.sin(a), h * 0.63, 0.21 * Math.cos(a), -0.3, a, 0.26);
  }
  gem(flames, core, 0.193, 0.446, 0.19, 0, 0.311, 0, 0, 0, -0.14);
  const glow = kit.halo(base, 0xff8a34, 3.1, 0.62, 0, 1.42, 0.05).material.uniforms.uOpacity;
  pool(base, 0xff883d, 0.25, 3.82, 3.82, 0, 0.052, 0, true);
  const seeds = [];
  for (let i = 0; i < 32; i++) seeds.push(i / 32, (i * 0.618) % 1, (i * 0.3817) % 1);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const clock = { value: 0 };
  const embers = new T.Points(geo, new T.ShaderMaterial({
    uniforms: { clock }, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float clock;
      varying float opacity;
      void main() {
        float h = fract(position.x + clock * (.54 + .46 * position.y));
        float a = position.y*6.28 + h*4.8;
        vec3 p = vec3(sin(a), 0., cos(a)) * (.08 + .31*position.z + h*.16);
        p.y = .14 + 1.68*h;
        opacity = (1.-h)*.93;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        gl_PointSize = 1. + 3.2*opacity;
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        gl_FragColor = vec4(1.,.68,.24,opacity*(1.-smoothstep(.2,.5,length(gl_PointCoord-.5))));
      }`,
  }));
  embers.frustumCulled = false;
  embers.renderOrder = 3;
  base.add(embers);
  embers.position.y = 1.06;
  return t => {
    const k = Math.sin(t * 8.3 + x) * 0.108 + Math.sin(t * 13.7 + z) * 0.065;
    flames.scale.y = 1 + k;
    flames.rotation.z = k * 0.56;
    glow.value = 0.6 + k * 0.7;
    clock.value = t + x;
  };
}

function book(kit, p, cover, pages, x, y, z, tilt) {
  const { box, gem } = kit;
  box(p, pages, 0.405, 0.535, 0.105, x, y, z, 0, 0, tilt);
  for (const s of [-1, 1]) box(p, cover, 0.455, 0.58, 0.037, x, y, z + s * 0.069, 0, 0, tilt);
  box(p, GOLD, 0.066, 0.577, 0.179, x - 0.194 * Math.cos(tilt), y - 0.194 * Math.sin(tilt), z, 0, 0, tilt);
  box(p, GOLD, 0.205, 0.205, 0.019, x, y, z + 0.094, 0, 0, tilt + PI / 4);
  gem(p, pages, 0.059, 0.102, 0.048, x, y, z + 0.11, 0, 0, tilt);
}

function sanctuary(kit, root, id, light) {
  const { box, drum, ring, gem, part } = kit;
  if (id === 'campfire') return brazier(root, kit, 0, 0, 1.56);
  const floating = group(root);
  const aura = pool(root, id === 'treasure' ? 0xffb53a : ICE, 0.49, 4.1, 3.88, 0, 1.72, -0.48);
  drum(root, SLATE, 1.22, 1.35, 0.24, 10, 0, 0.12);
  ring(root, GOLD, 1.18, 0.042, 0, 0.246, 0, HALF);
  if (id === 'treasure') {
    box(root, 0x752e29, 1.85, 0.73, 1.11, 0, 0.67);
    for (const y of [0.36, 0.99]) box(root, GOLD, 1.94, 0.113, 1.19, 0, y);
    box(root, light, 1.88, 0.081, 1.134, 0, 1.078);
    // Arched lid with brass barrel straps and a diamond lock.
    const lid = group(root, 0, 1.147, -0.557);
    lid.rotation.x = -0.19;
    for (const x of [0, -0.83, -0.53, 0.53, 0.83]) {
      const width = x ? 0.108 : 1.87, r = x ? 0.601 : 0.562;
      part(lid, x ? GOLD : 0x85342b, new T.CylinderGeometry(r, r, width, 16, 1, false, 0, PI), 0, 0, 0.56, 0, 0, HALF);
      if (x) box(root, GOLD, width, 0.79, 1.166, x, 0.68);
    }
    box(root, BRASS, 0.468, 0.468, 0.17, 0, 1.003, 0.634, 0, 0, PI / 4);
    gem(root, light, 0.136, 0.22, 0.118, 0, 1.021, 0.74);
    for (let i = 0; i < 13; i++) {
      const a = i * TAU / 13;
      gem(floating, light, 0.05, 0.13, 0.05, Math.cos(a) * 0.936, 1.93 + 0.37 * Math.sin(3 * a), Math.sin(a) * 0.717);
    }
    pool(root, 0xffcd55, 0.55, 3.4, 0.85, 0, 1.155, 0.64);
  } else {
    drum(root, 0x613637, 0.32, 0.494, 1.04, 8, 0, 0.806);
    for (const y of [0.35, 1.26]) drum(root, GOLD, 0.614, 0.632, 0.134, 8, 0, y);
    box(root, BRASS, 1.82, 0.206, 0.98, 0, 1.379, 0, 0.25);
    box(root, GOLD, 1.86, 0.12, 0.117, 0, 1.341, 0.475);
    for (const s of [-1, 1]) {
      box(root, PALE, 0.72, 0.114, 0.874, s * 0.36, 1.574, 0, 0.25, 0, s * 0.13);
      book(kit, floating, s > 0 ? 0x722848 : 0x174a65, light, s * 0.673, 2.12, 0, -s * 0.32);
    }
    book(kit, floating, INK, light, 0, 2.515, 0.065, 0.06);
    ring(root, GOLD, 0.814, 0.036, 0, 2.221, -0.295);
  }
  return t => {
    floating.position.y = 0.12 * Math.sin(t * 1.9);
    floating.rotation.y = id === 'treasure' ? t * 0.7 : Math.sin(t) * 0.23;
    aura.material.uniforms.strength.value = 0.44 + Math.sin(t * 2.45) * 0.065;
  };
}

// Fold a wing from a leading spar, scalloped stone membranes and pointed
// fingers. The examiner has two overlapping ranks of gilded pinions instead.
function wings(kit, p, radiant, height, size) {
  const { part, gem, drum } = kit;
  const joints = [];
  for (const s of [-1, 1]) {
    const wing = group(p, s * 0.315, height, -0.27);
    wing.scale.set(s * size, size, size);
    joints.push(wing);
    if (radiant) {
      for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) {
        const a = 0.63 + i * 0.196, r = (1.6 - i * 0.103) * (row ? 0.68 : 1);
        gem(wing, row ? GOLD : PALE, 0.128, r * 0.62, 0.096, 0.19 + Math.sin(a) * r * 0.61,
          0.12 + Math.cos(a) * r * 0.62, row * 0.134, 0, 0, -a);
      }
    } else {
      const points = [0, 0, 0, 0.44, -0.17, 0.06, 0.71, -0.007, 0.04, 0.99, -0.12, 0.051, 1.18, 0.135, 0, 1.42, 0.163, 0, 1.29, 0.724, 0, 0.91, 1.062, 0];
      const membrane = new T.BufferGeometry();
      membrane.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      membrane.setIndex([0,1,7, 1,2,7, 2,3,7, 3,4,7, 4,5,7, 5,6,7]);
      membrane.computeVertexNormals();
      part(wing, 0x473451, membrane);
      gem(wing, STEEL, 0.108, 0.879, 0.094, 0.466, 0.51, 0.041, 0, 0, -0.736);
      for (const i of [1, 3, 5]) {
        const dx = points[i * 3] - 0.91, dy = points[i * 3 + 1] - 1.062;
        drum(wing, ASH, 0.065, 0.014, Math.hypot(dx, dy), 5, 0.91 + dx / 2, 1.062 + dy / 2, 0.068, 0, 0, Math.atan2(dx, -dy));
      }
    }
  }
  return t => {
    const flap = 0.28 + Math.sin(t * (radiant ? 1.41 : 3.42)) * 0.178;
    joints[0].rotation.y = -flap;
    joints[1].rotation.y = flap;
  };
}

function horns(kit, p, color, y, width) {
  for (const s of [-1, 1]) {
    kit.drum(p, color, 0.108, 0.161, 0.417, 7, s * width, y, 0, 0, 0, -s * 0.955);
    kit.drum(p, color, 0.008, 0.114, 0.472, 7, s * (width + 0.203), y + 0.342, 0, -0.28, 0, -s * 0.164);
  }
}

function eyes(kit, p, light, y, z, width) {
  for (const s of [-1, 1]) kit.gem(p, light, width * 0.726, 0.079, 0.067, s * width, y, z, 0, 0, s * 0.32);
}

function punctuation(kit, root, light) {
  const orbit = group(root, 0, 1.77);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, x = 1.19 * Math.sin(a), y = 0.433 * Math.cos(a), z = 0.87 * Math.cos(a);
    kit.gem(orbit, light, 0.088, 0.099, 0.088, x, y, z);
    if (i % 3 !== 0) kit.gem(orbit, PALE, 0.083, i % 3 === 1 ? 0.185 : 0.089, 0.082, x, y + 0.269, z);
    if (i % 3 !== 1) kit.drum(orbit, light, 0.064, 0.008, 0.155, 5, x - 0.036, y - 0.096, z, 0, 0, -0.46);
  }
  return t => { orbit.rotation.y = t * 0.92; };
}

function creature(kit, root, id, light) {
  const { gem, drum, ring } = kit;
  const gargoyle = id === 'gargoyle', imp = id === 'splice_imp';
  const orbit = gargoyle ? null : punctuation(kit, root, light);
  if (imp || gargoyle) {
    const hide = gargoyle ? 0x747f9b : 0x35224e, y = gargoyle ? 0.93 : 1.34;
    const flap = wings(kit, root, false, y + 0.248, gargoyle ? 1.056 : 0.77);
    gem(root, hide, 0.57, 0.736, 0.46, 0, y);
    gem(root, INK, 0.294, 0.458, 0.11, 0, y, 0.383);
    gem(root, light, 0.086, 0.175, 0.081, 0, y, 0.476);
    gem(root, hide, 0.542, 0.496, 0.453, 0, y + 0.66, 0.196);
    horns(kit, root, gargoyle ? ASH : GOLD, y + 0.92, 0.384);
    eyes(kit, root, light, y + 0.687, 0.576, 0.191);
    if (gargoyle) gem(root, SLATE, 0.334, 0.238, 0.29, 0, y + 0.487, 0.534);
    for (const s of [-1, 1]) {
      gem(root, hide, 0.22, 0.508, 0.241, s * 0.526, y - 0.046, 0.128, -0.37, 0, s * 0.22);
      gem(root, hide, 0.248, 0.397, 0.291, s * 0.342, y - 0.517, 0.12, 0.26);
      gem(root, hide, 0.234, 0.166, 0.327, s * 0.376, y - 0.789, 0.18);
      for (let i = 0; i < 3; i++) drum(root, PALE, 0.057, 0, 0.212, 5, s * (0.541 + i * 0.096), y - 0.526, 0.314);
    }
    return t => { flap(t); if (orbit) orbit(t); };
  }
  const shade = id === 'fragment_shade';
  gem(root, shade ? INK : 0x236494, 0.575, 0.983, 0.553, 0, 1.67);
  if (shade) {
    drum(root, 0x49355a, 0.237, 0.64, 0.932, 7, 0, 1.972);
    gem(root, INK, 0.419, 0.583, 0.245, 0, 1.829, 0.41);
    eyes(kit, root, light, 1.914, 0.602, 0.176);
  } else {
    gem(root, light, 0.279, 0.504, 0.213, 0, 1.705, 0.467);
    ring(root, GOLD, 0.709, 0.041, 0, 1.701, 0.09, 0.456, 0.245);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7;
    gem(root, i % 2 ? light : STEEL, 0.126, 0.42 + 0.14 * Math.sin(a * 3), 0.151,
      0.559 * Math.cos(a), 1.237 + 0.42 * Math.sin(a), 0.407 * Math.sin(a), 0, 0, 0.74 * Math.cos(a));
  }
  return orbit;
}

// Armoured Gothic knights: Act II Rhetoric Knight (halberdier) and Act III Sanctum Templar.
function knight(kit, root, id, light) {
  const { box, drum, gem, ring, part } = kit;
  const templar = id === 'band9_templar';
  const plate = templar ? 0x26213f : STEEL;
  const trim = GOLD;
  const cloth = templar ? 0x8f1d32 : 0x3b2466;
  const scale = templar ? 1.12 : 1.0;
  root.scale.setScalar(scale);

  // Armoured greaves, sabatons and split ceremonial tabard.
  for (const s of [-1, 1]) {
    box(root, INK, 0.25, 0.13, 0.44, s * 0.31, 0.065, 0.06);
    drum(root, plate, 0.14, 0.17, 0.68, 8, s * 0.31, 0.42, 0);
    gem(root, trim, 0.13, 0.14, 0.14, s * 0.31, 0.74, 0.11);
    drum(root, INK, 0.16, 0.14, 0.38, 8, s * 0.29, 0.96, 0);
  }
  for (const z of [-0.21, 0.23]) {
    box(root, cloth, 0.48, 0.84, 0.055, 0, 0.76, z, z > 0 ? -0.07 : 0.07);
    box(root, trim, 0.055, 0.82, 0.065, 0, 0.76, z * 1.04, z > 0 ? -0.07 : 0.07);
  }

  const torso = group(root, 0, 1.08);
  drum(torso, plate, 0.45, 0.34, 0.84, 8, 0, 0.42);
  gem(torso, plate, 0.49, 0.34, 0.31, 0, 0.54, 0.05);
  drum(torso, BRASS, 0.39, 0.39, 0.11, 8, 0, 0.06);
  box(torso, trim, 0.16, 0.16, 0.08, 0, 0.06, 0.37, 0, 0, PI / 4);
  gem(torso, light, 0.11, 0.18, 0.09, 0, 0.52, 0.35);
  box(torso, trim, 0.065, 0.64, 0.05, 0, 0.48, 0.31);
  box(torso, trim, 0.56, 0.065, 0.05, 0, 0.61, 0.29);

  for (const s of [-1, 1]) {
    gem(torso, plate, 0.31, 0.23, 0.29, s * 0.56, 0.72, 0, 0, 0, -s * 0.22);
    ring(torso, trim, 0.25, 0.032, s * 0.56, 0.71, 0, 0.2, 0, -s * 0.4);
    if (templar) {
      part(torso, trim, new T.ConeGeometry(0.08, 0.36, 4), s * 0.66, 0.96, 0, 0, 0, -s * 0.32);
    }
  }

  const head = group(torso, 0, 0.92);
  drum(head, plate, 0.25, 0.29, 0.44, 8, 0, 0.16);
  gem(head, plate, 0.27, 0.28, 0.32, 0, 0.22, 0.05);
  box(head, INK, 0.34, 0.085, 0.12, 0, 0.19, 0.26);
  eyes(kit, head, light, 0.19, 0.33, 0.115);
  box(head, trim, 0.052, 0.46, 0.06, 0, 0.24, 0.32);
  let halo = null;
  if (templar) {
    for (const s of [-1, 1]) {
      gem(head, trim, 0.075, 0.34, 0.14, s * 0.27, 0.42, -0.02, -0.25, 0, -s * 0.48);
      gem(head, PALE, 0.055, 0.25, 0.11, s * 0.35, 0.51, -0.08, -0.35, 0, -s * 0.65);
    }
    halo = group(head, 0, 0.38, -0.22);
    ring(halo, trim, 0.48, 0.028);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      gem(halo, i % 2 ? PALE : trim, 0.045, 0.12, 0.035, Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0, 0, 0, -a);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      gem(head, i % 2 ? trim : 0x7c3aed, 0.085, 0.24 - i * 0.025, 0.15, 0, 0.49 - i * 0.04, -0.04 - i * 0.14, -0.35 - i * 0.18);
    }
  }

  // Left arm & Gothic tower/heater shield.
  const shieldArm = group(torso, -0.64, 0.62, 0.12);
  drum(shieldArm, plate, 0.12, 0.11, 0.52, 7, 0, -0.22);
  const shH = templar ? 1.18 : 0.96, shW = templar ? 0.68 : 0.58;
  box(shieldArm, INK, shW, shH, 0.08, -0.14, -0.36, 0.26, 0, 0.28);
  box(shieldArm, plate, shW - 0.08, shH - 0.09, 0.1, -0.14, -0.36, 0.27, 0, 0.28);
  box(shieldArm, trim, shW + 0.04, 0.07, 0.11, -0.14, -0.36 + shH * 0.46, 0.28, 0, 0.28);
  box(shieldArm, trim, 0.07, shH - 0.04, 0.11, -0.14, -0.36, 0.28, 0, 0.28);
  box(shieldArm, trim, shW - 0.04, 0.065, 0.11, -0.14, -0.24, 0.28, 0, 0.28);
  part(shieldArm, trim, new T.ConeGeometry(shW * 0.48, 0.36, 4), -0.14, -0.36 - shH * 0.58, 0.27, PI, 0.28 + PI / 4);
  gem(shieldArm, light, 0.12, 0.19, 0.08, -0.12, -0.24, 0.34, 0, 0.28);

  // Right arm & polearm / Sanctum greatsword.
  const weaponArm = group(torso, 0.64, 0.62, 0.12);
  drum(weaponArm, plate, 0.12, 0.11, 0.52, 7, 0, -0.22);
  gem(weaponArm, trim, 0.12, 0.12, 0.12, 0, -0.49, 0.05);
  if (templar) {
    // Radiant Sanctum Greatsword.
    drum(weaponArm, BRASS, 0.042, 0.048, 0.46, 6, 0.04, -0.42, 0.18, 0.32);
    gem(weaponArm, trim, 0.09, 0.09, 0.09, 0.04, -0.66, 0.09);
    box(weaponArm, trim, 0.62, 0.09, 0.11, 0.04, -0.19, 0.26, 0.32);
    gem(weaponArm, light, 0.085, 0.11, 0.085, 0.04, -0.19, 0.32);
    kit.halo(weaponArm, light.color, 0.95, 0.5, 0.04, 0.72, 0.56);
    box(weaponArm, ASH, 0.18, 1.56, 0.055, 0.04, 0.56, 0.51, 0.32);
    box(weaponArm, light, 0.052, 1.32, 0.068, 0.04, 0.52, 0.5, 0.32);
    part(weaponArm, PALE, new T.ConeGeometry(0.11, 0.44, 4), 0.04, 1.48, 0.82, 0.32, PI / 4);
  } else {
    // Tall Gothic Halberd.
    drum(weaponArm, 0x3b2622, 0.042, 0.046, 2.38, 7, 0.06, 0.18, 0.22, 0.24);
    drum(weaponArm, trim, 0.075, 0.075, 0.14, 7, 0.06, 0.92, 0.4, 0.24);
    part(weaponArm, ASH, new T.ConeGeometry(0.095, 0.52, 4), 0.06, 1.52, 0.55, 0.24, PI / 4);
    gem(weaponArm, ASH, 0.05, 0.42, 0.29, 0.06, 1.06, 0.68, 0.24);
    gem(weaponArm, light, 0.06, 0.22, 0.09, 0.06, 1.06, 0.66, 0.24);
    part(weaponArm, trim, new T.ConeGeometry(0.065, 0.32, 4), 0.06, 1.08, 0.18, -1.35, 0);
  }

  return t => {
    torso.position.y = 1.08 + Math.sin(t * 2.15) * 0.042;
    weaponArm.rotation.x = -0.18 + Math.sin(t * 2.15) * 0.105;
    shieldArm.rotation.x = 0.10 + Math.cos(t * 1.9) * 0.065;
    head.rotation.y = Math.sin(t * 1.15) * 0.12;
    if (halo) halo.rotation.z = t * 0.85;
  };
}

// Act II Elite: towering levitating rune obelisk with counter-rotating inversion rings.
function monolith(kit, root, light) {
  const { box, drum, gem, ring, part } = kit;
  ring(root, GOLD, 0.95, 0.036, 0, 0.04, 0, HALF);
  pool(root, ICE, 0.34, 3.2, 3.2, 0, 0.035, 0, true);

  const body = group(root, 0, 1.48);
  drum(body, 0x241d42, 0.42, 0.62, 1.88, 4, 0, 0, 0, 0, PI / 4);
  for (let i = 0; i < 4; i++) {
    const a = i * HALF + PI / 4;
    box(body, SLATE, 0.12, 1.86, 0.12, Math.sin(a) * 0.44, 0, Math.cos(a) * 0.44, 0, a);
  }
  for (const y of [-0.72, -0.15, 0.42, 0.86]) {
    const w = 0.86 - (y + 0.72) * 0.14;
    box(body, GOLD, w, 0.075, w, 0, y);
  }
  box(body, light, 0.085, 1.46, 0.07, 0, 0.02, 0.43);
  gem(body, INK, 0.27, 0.38, 0.16, 0, 0.12, 0.44);
  gem(body, light, 0.16, 0.27, 0.14, 0, 0.12, 0.54);

  const cap = group(body, 0, 1.24);
  part(cap, 0x241d42, new T.ConeGeometry(0.46, 0.72, 4), 0, 0.34, 0, 0, PI / 4);
  ring(cap, GOLD, 0.34, 0.034, 0, 0.02, 0, HALF);
  gem(cap, light, 0.14, 0.14, 0.14, 0, -0.14, 0.06);
  kit.halo(body, light.color, 1.3, 0.55, 0, 0.12, 0.56);

  const ringA = group(body, 0, 0.15), ringB = group(body, 0, 0.15);
  ring(ringA, GOLD, 1.18, 0.038);
  ring(ringB, SLATE, 1.42, 0.045);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    gem(ringA, light, 0.07, 0.13, 0.07, Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0, 0, 0, a);
    box(ringB, i % 2 ? GOLD : light, 0.11, 0.22, 0.09, Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0, 0, 0, a);
  }

  const pylons = [];
  for (const s of [-1, 1]) {
    const pylon = group(root, s * 1.16, 1.56, -0.12);
    part(pylon, SLATE, new T.ConeGeometry(0.22, 0.74, 4), 0, 0.36, 0, 0, PI / 4);
    part(pylon, 0x241d42, new T.ConeGeometry(0.22, 0.92, 4), 0, -0.46, 0, PI, PI / 4);
    box(pylon, GOLD, 0.36, 0.08, 0.36, 0, 0);
    gem(pylon, light, 0.075, 0.16, 0.075, 0, 0.05, 0.17);
    pylons.push(pylon);
  }

  return t => {
    body.position.y = 1.48 + Math.sin(t * 1.85) * 0.12;
    cap.position.y = 1.24 + Math.sin(t * 1.85 - 0.85) * 0.075;
    cap.rotation.y = Math.sin(t * 0.95) * 0.26;
    ringA.rotation.set(0.55, t * 0.74, 0.35);
    ringB.rotation.set(-0.62, -t * 0.54, -0.42);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      pylons[i].position.y = 1.56 + Math.sin(t * 2.1 + i * PI) * 0.14;
      pylons[i].rotation.z = s * (0.14 + Math.sin(t * 1.6 + i) * 0.06);
    }
  };
}

// Act III Normal: prowling armoured shadow-hound with dorsal gold spines and bladed tail.
function stalker(kit, root, light) {
  const { box, drum, gem, part } = kit;
  const body = group(root, 0, 0.96, 0);
  gem(body, INK, 0.48, 0.44, 0.66, 0, 0.08, 0.24);
  gem(body, 0x26213e, 0.37, 0.34, 0.56, 0, 0.02, -0.42);
  gem(body, STEEL, 0.51, 0.25, 0.38, 0, 0.26, 0.35);
  for (let i = 0; i < 5; i++) {
    part(body, i % 2 ? GOLD : BRASS, new T.ConeGeometry(0.085, 0.34 - i * 0.03, 4),
      0, 0.46 - i * 0.04, 0.45 - i * 0.26, -0.42, PI / 4);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      box(body, light, 0.045, 0.16, 0.055, s * 0.44, 0.08, 0.42 - i * 0.22, 0, 0, s * 0.28);
    }
  }

  for (const s of [-1, 1]) {
    for (const front of [true, false]) {
      const z = front ? 0.52 : -0.56, x = s * (front ? 0.42 : 0.36);
      drum(root, INK, 0.13, 0.10, 0.54, 7, x, 0.64, z, front ? -0.18 : 0.26);
      gem(root, GOLD, 0.11, 0.11, 0.11, x, 0.42, z + (front ? 0.04 : -0.08));
      drum(root, 0x2e2845, 0.095, 0.085, 0.44, 7, x, 0.22, z + (front ? 0.09 : -0.05), front ? 0.14 : -0.16);
      gem(root, INK, 0.14, 0.09, 0.19, x, 0.06, z + (front ? 0.16 : 0.02));
      for (let c = -1; c <= 1; c++) {
        part(root, PALE, new T.ConeGeometry(0.026, 0.14, 4), x + c * 0.055, 0.05, z + (front ? 0.31 : 0.16), HALF);
      }
    }
  }

  const head = group(body, 0, 0.34, 0.72);
  gem(head, INK, 0.36, 0.31, 0.42, 0, 0.06, 0.04);
  gem(head, STEEL, 0.24, 0.18, 0.38, 0, 0.01, 0.36);
  box(head, GOLD, 0.06, 0.11, 0.36, 0, 0.17, 0.26, 0.18);
  eyes(kit, head, light, 0.13, 0.36, 0.16);
  for (const s of [-1, 1]) {
    part(head, INK, new T.ConeGeometry(0.09, 0.36, 4), s * 0.22, 0.34, -0.08, -0.58, 0, -s * 0.25);
    part(head, GOLD, new T.ConeGeometry(0.055, 0.24, 4), s * 0.36, 0.05, -0.14, -0.3, 0, -s * 0.9);
    part(head, PALE, new T.ConeGeometry(0.032, 0.15, 4), s * 0.12, -0.09, 0.56, PI);
  }
  const jaw = group(head, 0, -0.1, 0.16);
  box(jaw, 0x26213e, 0.26, 0.09, 0.42, 0, 0, 0.2);
  for (const s of [-1, 1]) part(jaw, PALE, new T.ConeGeometry(0.028, 0.12, 4), s * 0.09, 0.08, 0.34);

  const tail = group(body, 0, 0.16, -0.86);
  for (let i = 0; i < 3; i++) {
    drum(tail, INK, 0.075 - i * 0.014, 0.09 - i * 0.014, 0.38, 6, 0, i * 0.16, -0.16 - i * 0.28, -1.05);
  }
  gem(tail, light, 0.09, 0.24, 0.07, 0, 0.52, -0.96, -0.5);
  part(tail, GOLD, new T.ConeGeometry(0.08, 0.34, 4), 0, 0.68, -1.08, -0.65);

  return t => {
    body.position.y = 0.96 + Math.sin(t * 2.8) * 0.045;
    body.rotation.x = 0.05 + Math.sin(t * 2.8) * 0.04;
    head.rotation.y = Math.sin(t * 1.4) * 0.18;
    jaw.rotation.x = 0.12 + Math.max(0, Math.sin(t * 2.8)) * 0.2;
    tail.rotation.y = Math.sin(t * 3.8) * 0.42;
    tail.rotation.x = 0.22 + Math.cos(t * 2.6) * 0.12;
  };
}

// Act III Normal: clockwork iron-and-brass Censor Automaton with Rejection Stamp hammer.
function automaton(kit, root, light) {
  const { box, drum, gem, ring, part } = kit;
  const bronze = 0x362d44;

  for (const s of [-1, 1]) {
    box(root, INK, 0.34, 0.16, 0.48, s * 0.42, 0.08, 0.05);
    drum(root, bronze, 0.15, 0.19, 0.58, 8, s * 0.42, 0.42);
    drum(root, GOLD, 0.17, 0.17, 0.12, 6, s * 0.42, 0.72, 0, 0, 0, HALF);
    drum(root, STEEL, 0.13, 0.14, 0.44, 8, s * 0.40, 0.98);
  }

  const torso = group(root, 0, 1.24);
  box(torso, bronze, 1.06, 1.02, 0.74, 0, 0.44);
  for (const y of [-0.04, 0.92]) box(torso, GOLD, 1.14, 0.11, 0.82, 0, y);
  for (const s of [-1, 1]) {
    box(torso, BRASS, 0.14, 0.96, 0.78, s * 0.52, 0.44);
    drum(torso, STEEL, 0.09, 0.12, 0.48, 8, s * 0.42, 1.16, -0.18);
    ring(torso, GOLD, 0.11, 0.025, s * 0.42, 1.38, -0.18, HALF);
  }
  // Glowing iron censor grate on the chest.
  box(torso, light, 0.56, 0.46, 0.08, 0, 0.44, 0.36);
  for (let i = -2; i <= 2; i++) box(torso, INK, 0.045, 0.5, 0.1, i * 0.11, 0.44, 0.39);
  box(torso, GOLD, 0.64, 0.06, 0.11, 0, 0.69, 0.39);
  box(torso, GOLD, 0.64, 0.06, 0.11, 0, 0.19, 0.39);

  // Spinning dorsal clockwork gear.
  const gear = group(torso, 0, 0.52, -0.44);
  ring(gear, GOLD, 0.48, 0.065);
  drum(gear, BRASS, 0.16, 0.16, 0.14, 8, 0, 0, 0, HALF);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    box(gear, GOLD, 0.11, 0.22, 0.09, Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0, 0, 0, a - HALF);
  }

  const head = group(torso, 0, 0.96);
  drum(head, bronze, 0.28, 0.32, 0.46, 10, 0, 0.24);
  gem(head, GOLD, 0.24, 0.14, 0.24, 0, 0.48);
  box(head, INK, 0.42, 0.13, 0.14, 0, 0.26, 0.25);
  box(head, light, 0.34, 0.065, 0.09, 0, 0.26, 0.32);

  // Right arm: massive Rejection Stamp hammer.
  const stampArm = group(torso, 0.78, 0.66, 0.08);
  gem(stampArm, GOLD, 0.21, 0.21, 0.21);
  drum(stampArm, STEEL, 0.11, 0.10, 0.66, 8, 0.06, -0.34, 0.12, 0.25);
  box(stampArm, BRASS, 0.56, 0.42, 0.56, 0.08, -0.72, 0.32);
  box(stampArm, GOLD, 0.62, 0.09, 0.62, 0.08, -0.52, 0.32);
  box(stampArm, light, 0.44, 0.08, 0.44, 0.08, -0.94, 0.32);

  // Left arm: articulated censor pincer-blade.
  const quillArm = group(torso, -0.78, 0.66, 0.08);
  gem(quillArm, GOLD, 0.21, 0.21, 0.21);
  drum(quillArm, STEEL, 0.11, 0.10, 0.64, 8, -0.06, -0.32, 0.12, 0.22);
  for (const s of [-1, 1]) {
    part(quillArm, ASH, new T.ConeGeometry(0.085, 0.62, 4), -0.08 + s * 0.11, -0.82, 0.32, 2.55, 0, s * 0.18);
  }
  gem(quillArm, light, 0.09, 0.09, 0.09, -0.08, -0.62, 0.24);

  return t => {
    gear.rotation.z = t * 1.7;
    torso.position.y = 1.24 + Math.abs(Math.sin(t * 2.6)) * 0.045;
    stampArm.rotation.x = -0.32 + Math.sin(t * 2.6) * 0.16;
    quillArm.rotation.x = 0.14 - Math.sin(t * 2.6) * 0.11;
    head.rotation.y = Math.sin(t * 1.4) * 0.16;
  };
}

// Act I BOSS: The Crypt Grammarian — towering horned arch-lich with chained grimoire & scythe crosier.
function warden(kit, root, light) {
  const { box, drum, gem, ring, part } = kit;
  pool(root, 0x74aaff, 0.38, 4.1, 4.1, 0, 0.04, 0, true);
  const orbit = punctuation(kit, root, light);

  const body = group(root, 0, 1.54);
  // Tattered swirling crypt robes.
  drum(body, 0x1c2038, 0.44, 0.88, 1.52, 9, 0, -0.44);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    gem(body, i % 2 ? SLATE : INK, 0.24, 0.64, 0.09, Math.sin(a) * 0.66, -0.88, Math.cos(a) * 0.66, 0.18, a);
  }
  // Skeletal ribcage & blazing crypt heart.
  gem(body, light, 0.19, 0.31, 0.16, 0, 0.34, 0.12);
  box(body, PALE, 0.085, 0.62, 0.085, 0, 0.36, 0.24);
  for (let i = 0; i < 3; i++) {
    const y = 0.18 + i * 0.17;
    ring(body, PALE, 0.34 + i * 0.03, 0.032, 0, y, 0.04, HALF + 0.12);
  }
  // Iron-cage pauldrons and golden scholarly stole.
  for (const s of [-1, 1]) {
    gem(body, SLATE, 0.38, 0.29, 0.34, s * 0.66, 0.72, 0, 0, 0, -s * 0.26);
    part(body, GOLD, new T.ConeGeometry(0.11, 0.46, 4), s * 0.76, 1.02, -0.04, 0, 0, -s * 0.36);
    box(body, GOLD, 0.15, 1.24, 0.06, s * 0.25, 0.08, 0.38, -0.14);
  }

  // Crowned horned skull.
  const head = group(body, 0, 1.08);
  gem(head, PALE, 0.34, 0.39, 0.35, 0, 0.18);
  box(head, PALE, 0.24, 0.17, 0.25, 0, -0.09, 0.12);
  gem(head, INK, 0.32, 0.15, 0.14, 0, 0.21, 0.27);
  eyes(kit, head, light, 0.21, 0.36, 0.13);
  horns(kit, head, GOLD, 0.34, 0.29);
  drum(head, INK, 0.29, 0.25, 0.28, 7, 0, 0.46);
  for (let i = -2; i <= 2; i++) {
    const h = 0.46 - Math.abs(i) * 0.08;
    part(head, GOLD, new T.ConeGeometry(0.065, h, 4), i * 0.11, 0.56 + h * 0.45, 0.14 - Math.abs(i) * 0.05);
  }

  // Fractured Gothic halo ring behind shoulders.
  const halo = group(body, 0, 0.72, -0.46);
  ring(halo, BRASS, 1.18, 0.052);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    gem(halo, i % 2 ? light : GOLD, 0.09, 0.19, 0.07, Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0, 0, 0, a - HALF);
  }

  // Right arm: towering Grave Crosier / Quill-Scythe.
  const staffArm = group(body, 0.88, 0.54, 0.18);
  drum(staffArm, PALE, 0.085, 0.07, 0.56, 7, 0, -0.24);
  drum(staffArm, BRASS, 0.048, 0.055, 2.95, 8, 0.06, 0.06, 0.18, 0.14);
  ring(staffArm, GOLD, 0.28, 0.036, 0.06, 1.54, 0.38);
  gem(staffArm, light, 0.15, 0.25, 0.15, 0.06, 1.54, 0.38);
  gem(staffArm, ASH, 0.07, 0.64, 0.22, -0.26, 1.62, 0.46, 0.14, 0, 1.12);
  part(staffArm, GOLD, new T.ConeGeometry(0.085, 0.55, 4), -0.64, 1.48, 0.52, 0.14, 0, 1.85);

  kit.halo(body, light.color, 1.15, 0.6, 0, 0.34, 0.2);
  kit.halo(staffArm, light.color, 1.5, 0.72, 0.06, 1.54, 0.38);

  // Left floating chained Lexicon Grimoire.
  const tome = group(body, -1.04, 0.36, 0.44);
  book(kit, tome, 0x3b1d4a, light, 0, 0, 0, 0.22);
  ring(tome, GOLD, 0.48, 0.022, 0, 0, -0.08);

  return (t, phase2) => {
    const s = phase2 ? 1.85 : 1;
    body.position.y = 1.54 + Math.sin(t * 1.7 * s) * 0.11;
    halo.rotation.z = t * 0.55 * s;
    tome.position.y = 0.36 + Math.sin(t * 2.3 + 1) * 0.13;
    tome.rotation.y = Math.sin(t * 1.25) * 0.34;
    staffArm.rotation.x = -0.14 + Math.sin(t * 1.9 * s) * 0.085;
    orbit(t * s);
  };
}

// Act III BOSS: The Grand Arch-Examiner — radiant winged sovereign with Rubric Astrolabe & Verdict Sceptre.
function examiner(kit, root, light) {
  const { box, drum, gem, ring, part } = kit;
  pool(root, 0xffcb52, 0.46, 4.5, 4.5, 0, 0.04, 0, true);
  ring(root, GOLD, 1.38, 0.036, 0, 0.045, 0, HALF);

  const body = group(root, 0, 1.66);
  const flap = wings(kit, body, true, 0.52, 1.15);
  // Obsidian-and-gold sovereign vestments.
  drum(body, INK, 0.42, 0.92, 1.62, 10, 0, -0.48);
  drum(body, 0x2a1848, 0.52, 0.68, 0.94, 10, 0, 0.26);
  for (const s of [-1, 1]) {
    box(body, GOLD, 0.14, 1.58, 0.07, s * 0.26, -0.18, 0.46, -0.14);
    gem(body, GOLD, 0.36, 0.24, 0.34, s * 0.62, 0.72, 0, 0, 0, -s * 0.22);
  }
  gem(body, light, 0.21, 0.34, 0.16, 0, 0.46, 0.48);
  ring(body, GOLD, 0.34, 0.032, 0, 0.46, 0.48);

  // Gilded sovereign mask & Band 9 crown.
  const head = group(body, 0, 1.14);
  gem(head, GOLD, 0.32, 0.39, 0.32, 0, 0.18);
  gem(head, INK, 0.28, 0.24, 0.14, 0, 0.21, 0.26);
  eyes(kit, head, light, 0.22, 0.35, 0.125);
  drum(head, 0x2a1848, 0.31, 0.26, 0.34, 8, 0, 0.52);
  for (let i = -2; i <= 2; i++) {
    const h = 0.56 - Math.abs(i) * 0.1;
    part(head, i % 2 ? PALE : GOLD, new T.ConeGeometry(0.068, h, 4), i * 0.12, 0.64 + h * 0.45, 0.12 - Math.abs(i) * 0.05);
  }
  const crownHalo = group(head, 0, 0.88);
  ring(crownHalo, GOLD, 0.52, 0.03, 0, 0, 0, HALF);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    gem(crownHalo, i % 2 ? PALE : light, 0.05, 0.11, 0.04, Math.sin(a) * 0.54, 0.04, Math.cos(a) * 0.54, 0.3, a);
  }

  // Twin counter-rotating Rubric Astrolabe rings behind torso.
  const ringA = group(body, 0, 0.46, -0.38), ringB = group(body, 0, 0.46, -0.38);
  ring(ringA, GOLD, 1.48, 0.044);
  ring(ringB, PALE, 1.16, 0.034);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    gem(ringA, light, 0.085, 0.17, 0.07, Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0, 0, 0, a - HALF);
    gem(ringB, GOLD, 0.065, 0.12, 0.06, Math.cos(a) * 1.16, Math.sin(a) * 1.16, 0, 0, 0, a);
  }

  // Right arm: colossal Band 9 Verdict Sceptre.
  const sceptreArm = group(body, 0.88, 0.52, 0.2);
  drum(sceptreArm, GOLD, 0.052, 0.044, 2.86, 8, 0.06, 0.12, 0.18, 0.16);
  ring(sceptreArm, PALE, 0.34, 0.034, 0.06, 1.62, 0.42);
  ring(sceptreArm, GOLD, 0.24, 0.026, 0.06, 1.62, 0.42, HALF);
  gem(sceptreArm, light, 0.16, 0.32, 0.16, 0.06, 1.62, 0.42);

  kit.halo(body, light.color, 1.25, 0.6, 0, 0.46, 0.52);
  kit.halo(sceptreArm, light.color, 1.7, 0.75, 0.06, 1.62, 0.42);

  // Left floating Grand Rubric Tome.
  const tome = group(body, -1.08, 0.42, 0.46);
  book(kit, tome, 0x721c3a, light, 0, 0, 0, -0.18);
  ring(tome, GOLD, 0.52, 0.024, 0, 0, -0.06);

  return (t, phase2) => {
    const s = phase2 ? 1.9 : 1;
    body.position.y = 1.66 + Math.sin(t * 1.6 * s) * 0.115;
    flap(t * s);
    ringA.rotation.set(0.32, Math.sin(t * 0.8) * 0.25, t * 0.62 * s);
    ringB.rotation.set(-0.45, Math.cos(t * 0.7) * 0.25, -t * 0.86 * s);
    crownHalo.rotation.y = t * 1.05 * s;
    tome.position.y = 0.42 + Math.sin(t * 2.2) * 0.12;
    tome.rotation.y = t * 0.52;
    sceptreArm.rotation.x = -0.16 + Math.sin(t * 1.8 * s) * 0.08;
  };
}

// Translucent Fresnel + rune-lattice Grammar Ward Dome surrounding the Scholar.
function buildWard(parent) {
  const root = group(parent);
  root.visible = false;
  const domeMat = new T.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0 },
      uFlare: { value: 0 },
      uTint: { value: new T.Color(ICE) },
      uGold: { value: new T.Color(GOLD) },
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 vNorm, vView, vPos;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vNorm, vView, vPos;
      uniform float uTime, uActive, uFlare;
      uniform vec3 uTint, uGold;
      void main() {
        float ndv = abs(dot(normalize(vNorm), normalize(vView)));
        float fres = pow(max(0.0, 1.0 - ndv), 2.05);
        float ang = atan(vPos.z, vPos.x + 1e-5);
        float wave = 0.5 + 0.5 * sin(vPos.y * 9.5 - uTime * 3.8);
        float lattice = smoothstep(0.86, 0.99, abs(sin(ang * 6.0 + vPos.y * 3.2)))
                      + smoothstep(0.86, 0.99, abs(sin(ang * 6.0 - vPos.y * 3.2)));
        float floorFade = smoothstep(-1.38, -0.82, vPos.y);
        float alpha = (0.05 + fres * 0.6 + lattice * 0.2 * wave + uFlare * (0.08 + 0.2 * fres)) * floorFade * uActive;
        vec3 col = mix(uTint, uGold, clamp(uFlare * 0.7 + lattice * 0.22, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  mesh(root, new T.SphereGeometry(1.42, 24, 18), domeMat, 0, 1.18, 0);
  const ringMat = new T.MeshBasicMaterial({
    color: ICE, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  });
  const baseRing = mesh(root, new T.TorusGeometry(1.36, 0.025, 6, 48), ringMat, 0, 0.06, 0);
  baseRing.rotation.x = HALF;
  return { root, domeMat, ringMat, baseRing };
}

const HEMI = 0.82, KEY = 2.55, RIM = 1.65, FIRELIGHT = 0.85;

export function createDungeon3D(canvas, { reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  applyFilmicRenderer(T, renderer, { exposure: 1.12, shadows: true });

  const scene = new T.Scene();
  const baseMood = moods[0];
  scene.background = new T.Color(baseMood.fog);
  scene.fog = new T.Fog(baseMood.fog, 11.5, 25.5);
  scene.userData.ao = { min: 0.5, radialWeight: 0 };

  const hdri = createHdriSky(T, renderer, { preset: 'cathedral', scene, applyBackground: false });

  const camera = new T.PerspectiveCamera(45, 16 / 9, 0.2, 60);
  const rig = createDampedCameraRig(camera, { stiffness: 3.6, swayX: 0.16, swayY: 0.07, swaySpeed: 0.42, reducedMotion });
  const hemi = new T.HemisphereLight(baseMood.sky, 0x1d1830, HEMI);
  const keyLight = new T.DirectionalLight(baseMood.key, KEY);
  keyLight.position.set(-3.8, 7.2, 5.4);
  // The lamp's box fits the dais, the figures and the piers behind them, so 1024 texels stay sharp.
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0009;
  keyLight.shadow.normalBias = 0.035;
  keyLight.shadow.radius = 2.6;
  Object.assign(keyLight.shadow.camera, { left: -6.3, right: 6.3, bottom: -4.2, top: 7, near: 0.8, far: 18 });
  keyLight.shadow.camera.updateProjectionMatrix();
  const rimLight = new T.DirectionalLight(baseMood.rim, RIM);
  rimLight.position.set(2.8, 5.2, -5.8);
  const fireLight = new T.DirectionalLight(0xff8c3a, FIRELIGHT);
  fireLight.position.set(-1.6, 1.5, 3.6);
  scene.add(hemi, keyLight, rimLight, fireLight);

  // One set of painted maps, Sobel normal/roughness DataTextures and calibrated PBR materials for the whole visit.
  const textures = createGothicTextures(T);
  const gleam = { edge: { value: new T.Color(baseMood.rim) }, shine: { value: new T.Color(0xffd9a0) } };
  const makePbr = (kind, tile, boost, opts) => {
    const mat = createPbrMaterial(T, textures, kind, opts);
    mat.color.setScalar(boost);
    mat.userData.tile = tile;
    return mat;
  };
  const ashlarMat = makePbr('ashlar', 1.55, 1.48, { vertexColors: true, normalScale: 1.05, roughness: 1.0, metalness: 0.06, envMapIntensity: 0.82 });
  const giltMat = makePbr('goldTrim', 0.4, 1.38, { vertexColors: true, normalScale: 0.95, roughness: 1.0, metalness: 0.86, envMapIntensity: 1.5 });
  giltMat.userData.leaf = true;
  const obsidianMat = makePbr('obsidian', 2.6, 1.15, { normalScale: 0.72, roughness: 1.0, metalness: 0.14, envMapIntensity: 1.35 });
  const chamberIronMat = makePbr('obsidian', 1.2, 1.15, { map: null, vertexColors: true, normalScale: 0.62, roughness: 0.9, metalness: 0.68, envMapIntensity: 1.35 });
  // Dedicated PBR materials for foes & sanctuary props so hit-flash emissive never cross-flashes the chamber.
  const foeAshlarMat = makePbr('ashlar', 1.15, 1.22, { map: null, vertexColors: true, normalScale: 0.55, roughness: 0.84, metalness: 0.14, envMapIntensity: 1.05 });
  const foeObsidianMat = makePbr('obsidian', 1.35, 1.28, { map: null, vertexColors: true, normalScale: 0.55, roughness: 0.95, metalness: 0.28, envMapIntensity: 1.35 });
  const foeGiltMat = makePbr('goldTrim', 0.4, 1.38, { vertexColors: true, normalScale: 0.9, roughness: 1.0, metalness: 0.88, envMapIntensity: 1.55 });
  foeGiltMat.userData.leaf = true;
  const shared = new Set([ashlarMat, giltMat, obsidianMat, chamberIronMat, foeAshlarMat, foeObsidianMat, foeGiltMat]);
  const borrowed = new Set();

  const glassMat = lancets(), windowGlow = poolMaterial(baseMood.glass, 0.15), accentMat = bright(baseMood.light);

  // Build static Gothic chamber & 4 flickering forged-iron braziers once.
  const chamberKit = carvings({ stone: ashlarMat, gilt: giltMat, iron: chamberIronMat, textures });
  const { sheen: floorMat, shade: shadeMat } = floorMaterials();
  apse(scene, chamberKit, glassMat, windowGlow, accentMat);
  dais(scene, chamberKit, accentMat, obsidianMat, [floorMat, shadeMat]);
  const brazierShadows = [];
  const brazierUpdates = LAMPS.map(([x, z, size]) => {
    // Its own plinth, because the back pair stands half beyond the edge of the dais.
    chamberKit.drum(scene, SLATE, 0.64, 0.7, 0.225, 8, x, -0.096, z);
    chamberKit.drum(scene, BRASS, 0.665, 0.665, 0.03, 8, x, -0.018, z);
    const foot = createContactShadow(T, textures.contactShadow, { radius: 0.78, opacity: 0.8, y: 0.022 });
    foot.position.x = x;
    foot.position.z = z;
    scene.add(foot);
    brazierShadows.push(foot);
    return brazier(scene, chamberKit, x, z, size);
  });
  chamberKit.finish(scene);
  const floorMesh = scene.children.find(o => o.isMesh && o.material === floorMat);
  const shadeMesh = scene.children.find(o => o.isMesh && o.material === shadeMat);
  const obsidianMesh = scene.children.find(o => o.isMesh && o.material === obsidianMat);
  // Three keeps the material of the shadow pass to itself. A caster is handed it, so it can be freed with the rest.
  let depthMat = null;
  const firstCaster = scene.children.find(o => o.isMesh && o.castShadow);
  if (firstCaster) firstCaster.onBeforeShadow = (gl, caster, eye, lamp, geo, depth) => { depthMat = depth; };
  const cloth = banners(scene);
  const votives = candles(scene, textures, giltMat);
  const { beams, mosaic, caustics } = lightfall(scene, textures);
  const motes = createFireflyField(T, { count: 76, bounds: [11.5, 5, 9], center: [0, 2.5, -1.2], color: baseMood.light, altColor: baseMood.glass, size: 4.6 });
  scene.add(motes.points);

  // Real planar mirror over the wet obsidian dais (renderOrder -1 keeps runes, shadows & caustics razor sharp).
  const planar = createPlanarReflection(T, {
    size: 18, resolution: 384, planeY: 0.018, radius: 7.4, tint: 0x5c6eb0, reflectivity: 0.36, ripple: 0.003, opacity: 0.44,
  });
  planar.mesh.renderOrder = -1;
  scene.add(planar.mesh);

  // Single-pass filmic WebGL post-processing: split-toned color grade, soft bloom and velocity motion blur.
  const post = createPostPipeline(T, renderer, scene, camera, {
    preset: 'cathedral', bloomStrength: 0.25, bloomThreshold: 0.78, vignette: 0.24, saturation: 1.07, contrast: 1.04, reducedMotion,
  });

  // Player's live customized 3D Scholar Hero + Grammar Ward Shield Dome.
  const heroSlot = group(scene, -1.95, 0, 1.45);
  heroSlot.rotation.y = -1.04;
  const hero = buildScholarHero(T, readScholarSpec());
  heroSlot.add(hero.root);
  acclimatise(hero.root, gleam, 0.7);
  const heroShadow = createContactShadow(T, textures.contactShadow, { radius: 0.86, opacity: 0.72, y: 0.018 });
  heroSlot.add(heroShadow);
  const ward = buildWard(heroSlot);

  const staffHalo = createBloomHalo(T, textures.bloomHalo, { color: GOLD, size: 1.35, opacity: 0.24 });
  scene.add(staffHalo);

  // Enemy / Boss / Sanctuary stage. The contact shadow follows the foe but never leaves the floor.
  const foeSlot = group(scene, 1.65, 0, -1.15);
  foeSlot.rotation.y = -0.52;
  const foeRig = group(foeSlot);
  const foeShadow = createContactShadow(T, textures.contactShadow, { radius: 1, opacity: 0.78, y: 0.02 });
  foeSlot.add(foeShadow);
  let foeReach = 0; // no foe yet, no shadow
  const subjectRoot = group(foeRig);

  // Pre-allocated hide list for the planar mirror pass (zero per-frame allocations).
  const reflectionHide = [
    floorMesh, shadeMesh, obsidianMesh, caustics, heroShadow, foeShadow, ...brazierShadows,
  ].filter(Boolean);
  const planarRenderOpts = { hide: reflectionHide };

  // Pre-allocated Combat VFX (zero per-frame allocations).
  const castFx = group(scene);
  castFx.visible = false;
  const beamGeo = new T.CylinderGeometry(0.055, 0.095, 1, 8, 1, true);
  beamGeo.rotateX(HALF);
  const beamOuterMat = new T.MeshBasicMaterial({
    color: GOLD, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  });
  const beamOuter = mesh(castFx, beamGeo, beamOuterMat);
  const beamCoreGeo = new T.CylinderGeometry(0.024, 0.042, 1, 6, 1, true);
  beamCoreGeo.rotateX(HALF);
  const beamCoreMat = new T.MeshBasicMaterial({
    color: PALE, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  });
  const beamCore = mesh(castFx, beamCoreGeo, beamCoreMat);
  const orbMat = new T.MeshBasicMaterial({
    color: PALE, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  });
  const orb = mesh(castFx, new T.IcosahedronGeometry(0.24, 1), orbMat);
  const orbGlow = createBloomHalo(T, textures.bloomHalo, { color: GOLD, size: 1.9, opacity: 0.95 });
  castFx.add(orbGlow);

  const shockMat = new T.MeshBasicMaterial({
    color: GOLD, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  });
  const shockRing = mesh(scene, new T.TorusGeometry(1, 0.055, 6, 36), shockMat);
  shockRing.visible = false;

  const hitFlash = createBloomHalo(T, textures.bloomHalo, { color: PALE, size: 2.9, opacity: 0 });
  hitFlash.visible = false;
  scene.add(hitFlash);

  // Pre-allocated InstancedMesh for hit sparks & defeat crystal shatter shards.
  const SHARD_COUNT = 56;
  const shardGeo = new T.IcosahedronGeometry(0.115, 0);
  const shardMat = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const shardsMesh = new T.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
  shardsMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shardsMesh.frustumCulled = false;
  shardsMesh.visible = false;
  scene.add(shardsMesh);

  const shards = [];
  const initMat = new T.Matrix4().makeScale(0, 0, 0);
  const initCol = new T.Color(GOLD);
  for (let i = 0; i < SHARD_COUNT; i++) {
    shardsMesh.setMatrixAt(i, initMat);
    shardsMesh.setColorAt(i, initCol);
    shards.push({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
      life: 0, maxLife: 1, scale: 1, bounce: false,
    });
  }
  shardsMesh.instanceMatrix.needsUpdate = true;
  if (shardsMesh.instanceColor) shardsMesh.instanceColor.needsUpdate = true;

  // Pre-allocated InstancedMesh for Boss Phase 2 orbiting arcane storm shards.
  const STORM_COUNT = 18;
  const stormGeo = new T.IcosahedronGeometry(0.12, 0).scale(0.62, 1.95, 0.62);
  const stormMat = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const stormMesh = new T.InstancedMesh(stormGeo, stormMat, STORM_COUNT);
  stormMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stormMesh.frustumCulled = false;
  stormMesh.visible = false;
  foeSlot.add(stormMesh);
  for (let i = 0; i < STORM_COUNT; i++) {
    stormMesh.setMatrixAt(i, initMat);
    initCol.setHex(i % 3 === 0 ? ICE : i % 3 === 1 ? GOLD : VIOLET);
    stormMesh.setColorAt(i, initCol);
  }
  stormMesh.instanceMatrix.needsUpdate = true;
  if (stormMesh.instanceColor) stormMesh.instanceColor.needsUpdate = true;

  // Pre-allocated scratch math objects (zero allocations in update).
  const tmpV0 = new T.Vector3();
  const tmpV1 = new T.Vector3();
  const tmpPos = new T.Vector3();
  const tmpScale = new T.Vector3();
  const tmpQuat = new T.Quaternion();
  const tmpEuler = new T.Euler();
  const tmpMat = new T.Matrix4();
  const tmpCol = new T.Color();
  const camPos = new T.Vector3();
  const camLook = new T.Vector3();
  const castStart = new T.Vector3();
  const castEnd = new T.Vector3();

  // The colours on stage glide to the colours of the act.
  const now = {}, goal = {};
  for (const tone of TONES) { now[tone] = new T.Color(baseMood[tone]); goal[tone] = new T.Color(baseMood[tone]); }
  const violet = new T.Color(VIOLET), gold = new T.Color(GOLD), fire = new T.Color(FIRE);
  const flashTint = new T.Color(0xfff0c8);
  const bossMirror = new T.Color(0xa64ad6);
  const planarTint = new T.Color(baseMood.mirror);

  // Mutable scene & combat animation state.
  let disposed = false, staged = false;
  let clock = 0, windClock = 0;
  let cutTo = true; // the next frame places the camera at once instead of gliding there
  let viewAspect = 16 / 9;
  let currentAct = 1;
  let currentRoomType = 'combat';
  let currentIsBoss = false;
  let currentEnemyId = 'splice_imp';
  let bossPhase = 1;
  let activePreset = 'cathedral';
  let stormMix = 0;
  let stormPulse = 0;

  let blurStrength = 0;
  const blurDir = [0, 0];
  const postOpts = { motionBlur: 0, blurDir, bloomStrength: 0.25 };

  let subjectUpdate = null;
  let subjectDispose = null;
  let sentinelRef = null;
  let subjectCenterY = 1.55;
  let subjectHalos = [];
  const subjectFlashMats = [];

  let heroBaseX = -1.95, heroBaseZ = 1.45;
  let foeBaseX = 1.65, foeBaseZ = -1.15;

  let wardTarget = 0, wardAlpha = 0, wardFlare = 0;
  let heroCast = 0, heroFlinch = 0, heroGuardPose = 0;

  let attackActive = false, attackTime = 0, attackImpactDone = false;
  let attackCrit = false, attackSkill = false, attackWidth = 1;

  let foeHitFlash = 0, foeKnockback = 0;
  let foeLungeActive = false, foeLungeTime = 0, foeLungeImpactDone = false;
  let foeLungeDmg = 10, foeLungeBlocked = false;

  let defeatActive = false, defeatTime = 0, defeatBurstDone = false;

  let shockActive = false, shockTime = 0, shockMaxTime = 0.42, shockMaxScale = 2.2, shockFlat = false;
  let hitFlashTime = 0, hitFlashMax = 0.24;
  let activeShards = 0;

  // Deterministic lightweight pseudo-random for shard bursts.
  let seed = 1337;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function spawnShards(cx, cy, cz, count, speed, spreadY, palette, bounce) {
    let spawned = 0;
    for (let i = 0; i < SHARD_COUNT && spawned < count; i++) {
      const s = shards[i];
      if (s.active && count < SHARD_COUNT) continue;
      const a = rand() * TAU;
      const elev = (rand() - 0.18) * 1.35;
      const spd = speed * (0.45 + rand() * 0.85);
      s.active = true;
      s.x = cx + (rand() - 0.5) * (bounce ? 1.15 : 0.32);
      s.y = cy + (rand() - 0.5) * spreadY;
      s.z = cz + (rand() - 0.5) * (bounce ? 0.95 : 0.32);
      s.vx = Math.cos(a) * Math.cos(elev) * spd;
      s.vy = Math.abs(Math.sin(elev)) * spd + (bounce ? 2.4 + rand() * 2.6 : 1.0 + rand() * 1.6);
      s.vz = Math.sin(a) * Math.cos(elev) * spd;
      s.rx = rand() * TAU;
      s.ry = rand() * TAU;
      s.rz = rand() * TAU;
      s.vrx = (rand() - 0.5) * 12;
      s.vry = (rand() - 0.5) * 12;
      s.vrz = (rand() - 0.5) * 12;
      s.life = 0;
      s.maxLife = bounce ? (1.05 + rand() * 0.65) : (0.38 + rand() * 0.28);
      s.scale = bounce ? (0.85 + rand() * 1.15) : (0.52 + rand() * 0.68);
      s.bounce = bounce;
      tmpCol.setHex(palette[spawned % palette.length]);
      shardsMesh.setColorAt(i, tmpCol);
      spawned++;
    }
    if (spawned > 0) {
      shardsMesh.visible = true;
      activeShards = SHARD_COUNT;
      if (shardsMesh.instanceColor) shardsMesh.instanceColor.needsUpdate = true;
    }
  }

  function triggerShock(x, y, z, colorHex, maxScale, duration, flat) {
    shockActive = true;
    shockTime = 0;
    shockMaxTime = duration;
    shockMaxScale = maxScale;
    shockFlat = flat;
    shockRing.visible = true;
    shockRing.position.set(x, y, z);
    shockMat.color.setHex(colorHex);
    shockMat.opacity = 0.92;
    if (flat) shockRing.rotation.set(HALF, 0, 0);
    else shockRing.lookAt(camera.position);
    shockRing.scale.setScalar(0.24);
  }

  function triggerFlash(x, y, z, colorHex, size, duration) {
    hitFlashTime = duration;
    hitFlashMax = duration;
    hitFlash.visible = true;
    hitFlash.position.set(x, y, z);
    hitFlash.scale.setScalar(size);
    hitFlash.material.uniforms.uColor.value.setHex(colorHex);
    hitFlash.material.uniforms.uOpacity.value = 0.6;
  }

  function triggerBlur(strength, dx, dy) {
    if (reducedMotion) return;
    if (strength >= blurStrength) {
      blurStrength = clamp(strength);
      blurDir[0] = dx;
      blurDir[1] = dy;
    }
  }

  function syncEnvironmentPreset() {
    const isPhase2 = bossPhase >= 2 && !defeatActive;
    const next = isPhase2 ? 'boss' : currentAct === 3 ? 'citadel' : currentAct === 2 ? 'twilight' : 'cathedral';
    if (next === activePreset) return;
    activePreset = next;
    hdri.setPreset(next);
    post.setPreset(next);
  }

  function applyMood(actIndex, instant) {
    const m = moods[Math.max(0, Math.min(moods.length - 1, actIndex))];
    for (const tone of TONES) {
      goal[tone].setHex(m[tone]);
      if (instant) now[tone].copy(goal[tone]);
    }
    lightStage(0);
  }

  // Puts the current colours on every lamp, pane, beam and stone. `crackle` is the flicker of a phase 2 storm, 0 to 1.
  function lightStage(crackle) {
    scene.background.copy(now.fog);
    scene.fog.color.copy(now.fog);
    scene.fog.near = 11.5 - stormMix * 2.2;
    hemi.color.copy(now.sky);
    keyLight.color.copy(now.key);
    keyLight.intensity = KEY * (1 - stormMix * 0.16) + stormPulse * 0.9;
    rimLight.color.copy(now.rim).lerp(violet, stormMix * 0.65);
    rimLight.intensity = RIM + stormMix * 0.45 + crackle * 0.6 + stormPulse * 1.2;
    gleam.edge.value.copy(rimLight.color).multiplyScalar(0.3 + stormMix * 0.18 + stormPulse * 0.25);
    gleam.shine.value.copy(now.key).lerp(fire, 0.35);

    glassMat.uniforms.glass.value.copy(now.glass).lerp(violet, stormMix * 0.4);
    glassMat.uniforms.sun.value.copy(now.light).lerp(flashTint, crackle * 0.25 + stormPulse * 0.4);
    windowGlow.uniforms.tint.value.copy(glassMat.uniforms.glass.value).lerp(flashTint, 0.18);
    windowGlow.uniforms.strength.value = 0.15 + crackle * 0.06 + stormPulse * 0.12;
    accentMat.color.copy(now.light);
    for (let i = 0; i < beams.length; i++) {
      const { uColor, uOpacity } = beams[i];
      uColor.value.copy(now.glass).lerp(now.light, i % 2 ? 0.58 : 0.34).lerp(i % 2 ? gold : violet, stormMix * 0.85);
      uOpacity.value = 0.72 + stormMix * 0.2 + crackle * 0.1 + stormPulse * 0.3;
    }
    mosaic.color.copy(now.glass).lerp(flashTint, 0.6).lerp(violet, stormMix * 0.4).multiplyScalar(1.7);
    mosaic.opacity = 0.8 + stormMix * 0.1 + crackle * 0.12 + stormPulse * 0.25;

    const floor = floorMat.uniforms;
    floor.uBaseColor.value.copy(now.floor).lerp(violet, stormMix * 0.05);
    floor.uSheenColor.value.copy(now.rim).lerp(now.glass, 0.4).lerp(violet, stormMix * 0.3).multiplyScalar(0.3);
    floor.uWarmColor.value.copy(fire).lerp(now.light, 0.14).lerp(violet, stormMix * 0.34 + crackle * 0.12);
    floor.uReflectivity.value = 0.5 + stormMix * 0.08 + stormPulse * 0.2;
    floor.uGlass.value.copy(glassMat.uniforms.glass.value);
    floor.uSun.value.copy(glassMat.uniforms.sun.value);
    floor.uMirror.value = 0.95 + crackle * 0.12 + stormPulse * 0.3;
    planarTint.copy(now.mirror).lerp(bossMirror, clamp(stormMix * 0.72 + stormPulse * 0.2));
    planar.setTint(planarTint);
    planar.setReflectivity(0.36 + stormMix * 0.08 + stormPulse * 0.14);
    cloth.uBaseColor.value.copy(now.cloth);
    motes.setColors(now.light, stormMix > 0.5 ? violet : now.glass);
  }

  function clearSubject() {
    for (const { mat, r, g, b, intensity } of subjectFlashMats) { // the foes share one stone: leave it as it was
      mat.emissive.setRGB(r, g, b);
      mat.emissiveIntensity = intensity;
    }
    release(subjectRoot, shared, borrowed); // first, because a model steps off the stage when it is disposed
    if (subjectDispose) {
      try { subjectDispose(); } catch (_) { /* already freed */ }
      subjectDispose = null;
    }
    subjectUpdate = null;
    sentinelRef = null;
    subjectHalos = [];
    subjectFlashMats.length = 0;
  }

  function collectFlashMaterials() {
    const seen = new Set();
    subjectRoot.traverse(o => {
      const m = o.material;
      if (m && (m.isMeshLambertMaterial || m.isMeshStandardMaterial) && !seen.has(m)) {
        seen.add(m);
        subjectFlashMats.push({
          mat: m,
          r: m.emissive.r,
          g: m.emissive.g,
          b: m.emissive.b,
          intensity: m.emissiveIntensity,
        });
      }
    });
  }

  const OBSIDIAN_FOES = new Set(['rhetoric_knight', 'band9_templar', 'obelisk_guard', 'fallacy_hound', 'censor_automaton', 'arch_examiner']);

  function buildSubject(roomType, enemyId, isBoss, actIdx) {
    clearSubject();
    const m = moods[actIdx];
    const id = enemyId || 'splice_imp';
    const isSanctuary = roomType === 'treasure' || roomType === 'campfire' || roomType === 'merchant';
    const bodyMat = !isSanctuary && OBSIDIAN_FOES.has(id) ? foeObsidianMat : foeAshlarMat;
    const kit = carvings({ stone: bodyMat, gilt: foeGiltMat, iron: foeObsidianMat, textures });
    subjectHalos = kit.halos;
    if (isSanctuary) {
      const light = roomType === 'campfire' ? null : bright(roomType === 'treasure' ? PALE : ICE);
      subjectUpdate = sanctuary(kit, subjectRoot, roomType, light);
      kit.finish();
      subjectCenterY = 1.4;
      foeReach = roomType === 'campfire' ? 1.25 : 1.95;
      return;
    }

    if (id === 'sentinel_boss') {
      const sentinel = buildCohesionSentinel(T);
      sentinel.group.position.set(0, 1.98, 0);
      sentinel.group.scale.setScalar(0.86);
      subjectRoot.add(sentinel.group);
      acclimatise(sentinel.group, gleam, 1);
      pool(subjectRoot, 0x62d8ff, 0.42, 4.2, 4.2, 0, 0.04, 0, true);
      sentinelRef = sentinel;
      subjectDispose = sentinel.dispose;
      subjectCenterY = 2.05;
      foeReach = 1.85;
      collectFlashMaterials();
      return;
    }

    const light = bright(m.light);
    if (id === 'rhetoric_knight' || id === 'band9_templar') {
      subjectUpdate = knight(kit, subjectRoot, id, light);
      subjectCenterY = id === 'band9_templar' ? 1.78 : 1.58;
    } else if (id === 'obelisk_guard') {
      subjectUpdate = monolith(kit, subjectRoot, light);
      subjectCenterY = 1.72;
    } else if (id === 'fallacy_hound') {
      subjectUpdate = stalker(kit, subjectRoot, light);
      subjectCenterY = 1.08;
    } else if (id === 'censor_automaton') {
      subjectUpdate = automaton(kit, subjectRoot, light);
      subjectCenterY = 1.58;
    } else if (id === 'crypt_warden') {
      subjectUpdate = warden(kit, subjectRoot, light);
      subjectCenterY = 1.92;
    } else if (id === 'arch_examiner') {
      subjectUpdate = examiner(kit, subjectRoot, light);
      subjectCenterY = 2.08;
    } else {
      subjectUpdate = creature(kit, subjectRoot, id, light);
      subjectCenterY = id === 'gargoyle' ? 1.45 : 1.58;
    }
    kit.finish();
    foeReach = isBoss ? 1.85 : id === 'obelisk_guard' || id === 'band9_templar' || id === 'gargoyle' ? 1.4 : 1.15;
    collectFlashMaterials();
  }

  function resize(w, h, dpr = 1) {
    if (disposed || !w || !h) return;
    const scale = Math.min(2, dpr || 1);
    renderer.setPixelRatio(scale);
    renderer.setSize(w, h, false);
    post.resize(w, h, scale);
    viewAspect = Math.max(0.45, w / Math.max(1, h));
    camera.aspect = w / h;
    camera.fov = viewAspect < 1 ? Math.min(62, 45 + (1 - viewAspect) * 28) : 45;
    camera.updateProjectionMatrix();
    votives.uPixels.value = renderer.domElement.height;
    cutTo = true;
  }

  function setRoom({ act = 1, roomType = 'combat', enemyId = 'splice_imp', isBoss = false, phase = 1 } = {}) {
    if (disposed) return;
    const actNum = Math.max(1, Math.min(moods.length, Number(act) || 1));
    const actIdx = actNum - 1;
    const isSanctuary = roomType === 'treasure' || roomType === 'campfire' || roomType === 'merchant';
    const boss = !isSanctuary && Boolean(isBoss || roomType === 'boss' || bosses.includes(enemyId));

    currentAct = actNum;
    currentRoomType = roomType;
    currentIsBoss = boss;
    currentEnemyId = enemyId || 'splice_imp';
    bossPhase = boss && Number(phase) >= 2 ? 2 : 1;
    stormMix = bossPhase >= 2 ? 1 : 0;
    stormPulse = 0;

    // Reset transient combat FX cleanly when entering a new room.
    attackActive = false;
    castFx.visible = false;
    foeLungeActive = false;
    foeHitFlash = 0;
    foeKnockback = 0;
    defeatActive = false;
    defeatTime = 0;
    defeatBurstDone = false;
    heroCast = 0;
    heroFlinch = 0;
    hitFlashTime = 0;
    hitFlash.visible = false;
    blurStrength = 0;
    blurDir[0] = 0;
    blurDir[1] = 0;
    foeRig.position.set(0, 0, 0);
    foeRig.rotation.set(0, 0, 0);
    subjectRoot.visible = true;
    subjectRoot.scale.setScalar(1);

    if (isSanctuary) {
      heroBaseX = -2.05;
      heroBaseZ = 1.38;
      foeBaseX = 0.55;
      foeBaseZ = -0.82;
      foeSlot.rotation.y = -0.22;
      wardTarget = 0;
      wardAlpha = 0;
      ward.root.visible = false;
    } else {
      heroBaseX = -1.95;
      heroBaseZ = 1.45;
      foeBaseX = boss ? 1.55 : 1.65;
      foeBaseZ = boss ? -1.45 : -1.15;
      foeSlot.rotation.y = -0.52;
    }
    heroSlot.position.set(heroBaseX, 0, heroBaseZ);
    foeSlot.position.set(foeBaseX, 0, foeBaseZ);

    // At the hearth the camp fire is the brightest thing the floor can mirror.
    const hearth = roomType === 'campfire', lamp = floorMat.uniforms.uWarmPos2.value;
    lamp.set(hearth ? foeBaseX : LAMPS[1][0], hearth ? 2.2 : 1.62, hearth ? foeBaseZ : LAMPS[1][1]);

    applyMood(actIdx, !staged);
    syncEnvironmentPreset();
    buildSubject(roomType, currentEnemyId, boss, actIdx);
    if (!staged || reducedMotion) cutTo = true;
    else { // every new room opens one step further back
      frameShot(0.95, 0.22);
      rig.snap();
    }
    staged = true;
  }

  function playerAttack({ kind = 'strike', crit = false } = {}) {
    if (disposed) return;
    const isSkill = kind === 'skill';
    attackActive = true;
    attackTime = 0;
    attackImpactDone = false;
    attackCrit = Boolean(crit);
    attackSkill = isSkill;
    attackWidth = isSkill ? 1.65 : crit ? 1.35 : 1.0;
    heroCast = 1.0;

    heroSlot.updateWorldMatrix(true, true);
    foeSlot.updateWorldMatrix(true, true);
    hero.staffGroup.getWorldPosition(castStart);
    castEnd.set(foeBaseX, subjectCenterY, foeBaseZ);

    const outerHex = isSkill ? ICE : crit ? 0xffb84d : GOLD;
    const coreHex = isSkill ? PALE : 0xfff5cc;
    beamOuterMat.color.setHex(outerHex);
    beamCoreMat.color.setHex(coreHex);
    orbMat.color.setHex(coreHex);
    orbGlow.material.uniforms.uColor.value.setHex(outerHex);
    if (isSkill || crit) rig.impulse(-0.05, 0.02, 0.12); // the staff kicks back
    triggerBlur(isSkill ? 0.62 : crit ? 0.44 : 0.28, 0.92, 0.38);
    castFx.visible = true;
  }

  function playerGuard({ active = true } = {}) {
    if (disposed) return;
    wardTarget = active ? 1 : 0;
    if (active) {
      wardFlare = 1.0;
      heroGuardPose = 1.0;
      ward.root.visible = true;
    }
  }

  function enemyAttack({ dmg = 10, blocked = false } = {}) {
    if (disposed || defeatActive) return;
    foeLungeActive = true;
    foeLungeTime = 0;
    foeLungeImpactDone = false;
    foeLungeDmg = Math.max(1, Number(dmg) || 10);
    foeLungeBlocked = Boolean(blocked);
    triggerBlur(0.24, -0.9, -0.42);
  }

  function setBossPhase(phase) {
    if (disposed) return;
    const next = Number(phase) >= 2 ? 2 : 1;
    if (next >= 2 && bossPhase < 2) {
      stormPulse = 1.0;
      rig.impulse(-0.16, 0.13, 0.42);
      triggerBlur(0.9, 0.78, 0.62);
      triggerShock(foeBaseX, 0.14, foeBaseZ, ICE, 3.1, 0.62, true);
      triggerFlash(foeBaseX, subjectCenterY, foeBaseZ, VIOLET, 3.2, 0.45);
      spawnShards(foeBaseX, subjectCenterY, foeBaseZ, 20, 4.6, 1.4, [ICE, VIOLET, GOLD], false);
    }
    bossPhase = next;
    syncEnvironmentPreset();
  }

  function enemyDefeat() {
    if (disposed || defeatActive) return;
    defeatActive = true;
    defeatTime = 0;
    defeatBurstDone = false;
    bossPhase = 1;
    foeHitFlash = 1.0;
    rig.impulse(0.1, 0.12, 0.3);
    triggerBlur(currentIsBoss ? 0.92 : 0.68, 0.82, 0.56);
    syncEnvironmentPreset();
  }

  function update(dt) {
    if (disposed) return;
    const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
    const motion = reducedMotion ? 0.18 : 1.0;
    clock += step;
    const animClock = clock * motion;

    // 1. Braziers, candles, cloth, wet stone and motes. With reduced motion only the flames breathe, slowly.
    for (let i = 0; i < brazierUpdates.length; i++) brazierUpdates[i](animClock);
    fireLight.intensity = FIRELIGHT + Math.sin(animClock * 8.3) * 0.1 + Math.sin(animClock * 13.7) * 0.06;
    motes.update(step, animClock, reducedMotion);
    if (!reducedMotion) {
      windClock += step * (1 + stormMix * 1.5);
      cloth.uTime.value = windClock;
      cloth.uSway.value = 0.13 + stormMix * 0.06;
      votives.uTime.value = clock;
      votives.waxSss.uSssThickness.value = 0.72 + Math.sin(clock * 8.6) * 0.07 + Math.sin(clock * 13.4) * 0.04;
      floorMat.uniforms.uTime.value = clock;
      for (let i = 0; i < beams.length; i++) beams[i].uTime.value = clock + i * 37;
    }

    // 2. Smooth Act mood & Phase 2 arcane storm lighting.
    const stormTarget = bossPhase >= 2 && !defeatActive ? 1 : 0;
    stormMix += (stormTarget - stormMix) * Math.min(1, step * 3.2);
    if (stormPulse > 0) stormPulse = Math.max(0, stormPulse - step * 1.4);
    const moodRate = Math.min(1, step * 4.5);
    for (let i = 0; i < TONES.length; i++) now[TONES[i]].lerp(goal[TONES[i]], moodRate);
    const stormCrackle = stormMix > 0.01 ? (0.5 + 0.5 * Math.sin(animClock * 14.5)) * stormMix : 0;
    lightStage(stormCrackle);

    // 3. Live 3D Scholar Hero & Grammar Ward Shield Dome.
    if (heroCast > 0) heroCast = Math.max(0, heroCast - step * 2.35);
    if (heroFlinch > 0) heroFlinch = Math.max(0, heroFlinch - step * 2.8);
    if (heroGuardPose > 0) heroGuardPose = Math.max(0, heroGuardPose - step * 1.8);

    const heroFever = clamp(heroCast * 1.2 + wardFlare * 0.5);
    hero.pose(animClock, { dt: step, speed: 0, fever: heroFever, reducedMotion });
    if (heroCast > 0) {
      const swing = Math.sin(heroCast * PI);
      hero.armR.rotation.x += swing * 1.05;
      hero.body.rotation.x -= swing * 0.14;
      hero.staffGemMat.emissiveIntensity += swing * 1.5;
    }
    const guardBrace = Math.max(heroGuardPose, wardAlpha * 0.35);
    if (guardBrace > 0.01) {
      hero.armL.rotation.x += guardBrace * 0.52;
      hero.armL.rotation.z -= guardBrace * 0.16;
    }
    if (heroFlinch > 0) {
      const flinch = Math.sin(heroFlinch * PI);
      hero.body.rotation.x += flinch * 0.26;
      heroSlot.position.set(heroBaseX - flinch * 0.25, 0, heroBaseZ + flinch * 0.18);
    } else {
      heroSlot.position.set(heroBaseX, 0, heroBaseZ);
    }

    heroSlot.updateWorldMatrix(true, true);
    hero.staffGroup.getWorldPosition(tmpV0);
    staffHalo.position.copy(tmpV0);
    const charge = heroCast > 0 ? Math.sin(heroCast * PI) : 0;
    staffHalo.scale.setScalar(0.95 + charge);
    staffHalo.material.uniforms.uOpacity.value = 0.24 + Math.sin(animClock * 3.8) * 0.04 + charge * 0.6;

    wardAlpha += (wardTarget - wardAlpha) * Math.min(1, step * 6.5);
    if (wardFlare > 0) wardFlare = Math.max(0, wardFlare - step * 2.1);
    if (wardAlpha > 0.005 || wardFlare > 0.005) {
      ward.root.visible = true;
      ward.domeMat.uniforms.uTime.value = animClock;
      ward.domeMat.uniforms.uActive.value = clamp(wardAlpha + wardFlare * 0.45);
      ward.domeMat.uniforms.uFlare.value = wardFlare;
      ward.ringMat.opacity = clamp(wardAlpha * 0.72 + wardFlare * 0.35);
      ward.baseRing.rotation.z = animClock * 0.9;
    } else {
      ward.root.visible = false;
    }

    // 4. Player Attack Arcane Beam & Orb.
    if (attackActive) {
      attackTime += step;
      const flight = 0.18;
      const p = clamp(attackTime / flight);
      const beamFade = clamp(1 - (attackTime - 0.12) / 0.22);

      tmpV0.copy(castStart).lerp(castEnd, p);
      orb.position.copy(tmpV0);
      orbGlow.position.copy(tmpV0);
      const orbVisible = p < 1;
      orb.visible = orbVisible;
      orbGlow.visible = orbVisible;
      const oScale = (attackSkill ? 1.45 : attackCrit ? 1.25 : 0.95) * (0.7 + 0.3 * Math.sin(p * PI));
      orb.scale.setScalar(oScale);
      orb.rotation.set(clock * 9, clock * 7, 0);
      orbGlow.scale.setScalar(oScale * 1.1);

      const dist = Math.max(0.05, castStart.distanceTo(castEnd));
      const len = dist * Math.min(1, p * 1.35);
      tmpV1.copy(castStart).lerp(castEnd, Math.min(1, p * 1.35) * 0.5);
      beamOuter.position.copy(tmpV1);
      beamCore.position.copy(tmpV1);
      beamOuter.lookAt(castEnd);
      beamCore.lookAt(castEnd);
      const w = attackWidth * (0.55 + 0.45 * beamFade);
      beamOuter.scale.set(w, w, len);
      beamCore.scale.set(w * 0.85, w * 0.85, len);
      beamOuterMat.opacity = 0.82 * beamFade;
      beamCoreMat.opacity = 0.95 * beamFade;

      if (!attackImpactDone && attackTime >= flight) {
        attackImpactDone = true;
        foeHitFlash = 1.0;
        foeKnockback = attackSkill ? 1.15 : attackCrit ? 1.0 : 0.72;
        const burstHex = attackSkill ? ICE : attackCrit ? PALE : GOLD;
        triggerShock(castEnd.x, castEnd.y, castEnd.z, burstHex, attackSkill ? 2.4 : attackCrit ? 1.95 : 1.45, 0.36, false);
        triggerFlash(castEnd.x, castEnd.y, castEnd.z, burstHex, attackSkill ? 3.2 : 2.3, 0.26);
        spawnShards(
          castEnd.x, castEnd.y, castEnd.z,
          attackSkill ? 30 : attackCrit ? 24 : 16,
          attackSkill ? 5.2 : 4.1,
          0.95,
          attackSkill ? [ICE, PALE, GOLD] : [GOLD, PALE, 0xff9a3c],
          false,
        );
        const punch = attackSkill ? 1 : attackCrit ? 0.68 : 0.3;
        rig.impulse(0.13 * punch, 0.07 * punch, -0.3 * punch); // the camera leans into the hit
        triggerBlur(attackSkill ? 0.85 : attackCrit ? 0.62 : 0.38, 0.92, 0.38);
      }
      if (attackTime >= 0.36) {
        attackActive = false;
        castFx.visible = false;
      }
    }

    // 5. Enemy / Boss / Sanctuary Idle, Knockback, Lunge, Hit-Flash & Defeat Shatter.
    if (foeHitFlash > 0) foeHitFlash = Math.max(0, foeHitFlash - step * 3.8);
    if (foeKnockback > 0) foeKnockback = Math.max(0, foeKnockback - step * 3.1);

    let rigX = 0, rigY = 0, rigZ = 0, rigTiltX = 0;
    if (foeKnockback > 0 && !defeatActive) {
      const kb = Math.sin(clamp(foeKnockback) * PI) * 0.42;
      rigZ -= kb;
      rigTiltX -= kb * 0.45;
    }

    if (foeLungeActive) {
      foeLungeTime += step;
      const total = 0.46;
      if (foeLungeTime < 0.12) {
        const u = foeLungeTime / 0.12;
        rigZ -= u * 0.32;
        rigTiltX -= u * 0.14;
      } else if (foeLungeTime < 0.22) {
        const u = (foeLungeTime - 0.12) / 0.1;
        rigZ += -0.32 + u * 1.92;
        rigY += Math.sin(u * PI) * 0.22;
        rigTiltX += -0.14 + u * 0.34;
      } else {
        const u = clamp((foeLungeTime - 0.22) / (total - 0.22));
        const ease = 1 - u * u;
        rigZ += 1.6 * ease;
        rigTiltX += 0.2 * ease;
      }
      if (!foeLungeImpactDone && foeLungeTime >= 0.2) {
        foeLungeImpactDone = true;
        const hitX = heroBaseX + 0.35, hitY = 1.25, hitZ = heroBaseZ - 0.15;
        if (foeLungeBlocked) {
          wardFlare = 1.25;
          heroGuardPose = 1.0;
          triggerShock(hitX, hitY, hitZ, ICE, 1.8, 0.34, false);
          triggerFlash(hitX, hitY, hitZ, ICE, 2.2, 0.24);
          spawnShards(hitX, hitY, hitZ, 18, 4.2, 0.85, [ICE, PALE, GOLD], false);
          rig.impulse(-0.07, 0.03, 0.1);
          triggerBlur(0.42, -0.9, -0.42);
        } else {
          heroFlinch = 1.0;
          triggerShock(hitX, hitY, hitZ, 0xff5a70, 1.65, 0.32, false);
          triggerFlash(hitX, hitY, hitZ, 0xff5a70, 2.4, 0.28);
          spawnShards(hitX, hitY, hitZ, 18, 3.8, 0.8, [0xff5a70, 0xffa64d, PALE], false);
          const weight = clamp(0.45 + foeLungeDmg * 0.02);
          rig.impulse(-0.17 * weight, -0.09 * weight, 0.24 * weight);
          triggerBlur(clamp(0.42 + foeLungeDmg * 0.015), -0.9, -0.42);
        }
      }
      if (foeLungeTime >= total) foeLungeActive = false;
    }

    foeRig.position.set(rigX, rigY, rigZ);
    foeRig.rotation.set(rigTiltX, 0, 0);

    let shatterProgress = 0;
    if (defeatActive) {
      defeatTime += step;
      shatterProgress = clamp(defeatTime / 0.24);
      if (!defeatBurstDone && defeatTime >= 0.08) {
        defeatBurstDone = true;
        triggerBlur(currentIsBoss ? 0.98 : 0.76, 0.72, 0.68);
        triggerShock(foeBaseX, 0.16, foeBaseZ, GOLD, currentIsBoss ? 3.6 : 2.7, 0.68, true);
        triggerFlash(foeBaseX, subjectCenterY, foeBaseZ, PALE, currentIsBoss ? 4.2 : 3.2, 0.38);
        spawnShards(
          foeBaseX, subjectCenterY, foeBaseZ,
          SHARD_COUNT,
          currentIsBoss ? 5.8 : 4.8,
          currentIsBoss ? 2.1 : 1.5,
          [GOLD, ICE, PALE],
          true,
        );
      }
      if (defeatTime >= 0.24) {
        subjectRoot.visible = false;
      } else if (!sentinelRef) {
        const shrink = Math.max(0.01, 1 - shatterProgress * shatterProgress);
        subjectRoot.scale.setScalar(shrink);
      }
    }

    if (subjectRoot.visible) {
      if (sentinelRef) {
        sentinelRef.update(animClock, bossPhase >= 2 ? 0.22 : 0.92, shatterProgress);
      } else if (subjectUpdate) {
        subjectUpdate(animClock, bossPhase >= 2);
      }
    }

    const grounded = (1 - rigY * 0.6) * (1 - shatterProgress);
    foeShadow.position.x = rigX;
    foeShadow.position.z = rigZ;
    foeShadow.scale.setScalar(Math.max(0.01, foeReach * grounded));
    foeShadow.material.opacity = 0.78 * grounded;
    for (let i = 0; i < subjectHalos.length; i++) {
      const { uniforms, base } = subjectHalos[i];
      uniforms.uOpacity.value = base * (0.9 + 0.1 * Math.sin(animClock * 3.1 + i)) + stormMix * 0.22 + stormCrackle * 0.1 + foeHitFlash * 0.3;
    }

    // Apply zero-allocation hit-flash emissive to subject lit materials.
    for (let i = 0; i < subjectFlashMats.length; i++) {
      const entry = subjectFlashMats[i];
      if (foeHitFlash > 0.005) {
        entry.mat.emissive.setRGB(
          entry.r + (flashTint.r - entry.r) * foeHitFlash,
          entry.g + (flashTint.g - entry.g) * foeHitFlash,
          entry.b + (flashTint.b - entry.b) * foeHitFlash,
        );
        entry.mat.emissiveIntensity = entry.intensity + foeHitFlash * 0.3;
      } else {
        entry.mat.emissive.setRGB(entry.r, entry.g, entry.b);
        entry.mat.emissiveIntensity = entry.intensity;
      }
    }

    // 6. Phase 2 Orbiting Boss Storm Shards.
    if (stormMix > 0.008) {
      stormMesh.visible = true;
      for (let i = 0; i < STORM_COUNT; i++) {
        const ringBand = i % 3;
        const a = animClock * (1.55 + ringBand * 0.45) * (ringBand === 1 ? -1 : 1) + (i * TAU) / STORM_COUNT;
        const r = 1.65 + ringBand * 0.42 + Math.sin(animClock * 3.1 + i) * 0.14;
        const y = 0.55 + ((i / STORM_COUNT + animClock * 0.22) % 1) * 2.95;
        tmpPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
        tmpEuler.set(animClock * 1.8 + i, -a, 0.35 + ringBand * 0.2);
        tmpQuat.setFromEuler(tmpEuler);
        const s = stormMix * (0.75 + 0.35 * Math.sin(animClock * 4.5 + i));
        tmpScale.setScalar(s);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        stormMesh.setMatrixAt(i, tmpMat);
      }
      stormMesh.instanceMatrix.needsUpdate = true;
    } else {
      stormMesh.visible = false;
    }

    // 7. Shockwave Ring & Hit Flash Pool.
    if (shockActive) {
      shockTime += step;
      const u = clamp(shockTime / shockMaxTime);
      const ease = 1 - (1 - u) * (1 - u);
      shockRing.scale.setScalar(0.24 + ease * shockMaxScale);
      shockMat.opacity = (1 - u) * 0.92;
      if (!shockFlat) shockRing.lookAt(camera.position);
      if (u >= 1) {
        shockActive = false;
        shockRing.visible = false;
      }
    }
    if (hitFlashTime > 0) {
      hitFlashTime = Math.max(0, hitFlashTime - step);
      const u = hitFlashTime / hitFlashMax;
      hitFlash.material.uniforms.uOpacity.value = u * u * 0.6;
      if (hitFlashTime <= 0) hitFlash.visible = false;
    }

    // 8. Instanced Sparks & Defeat Crystal Shards.
    if (activeShards > 0) {
      let alive = 0;
      for (let i = 0; i < SHARD_COUNT; i++) {
        const s = shards[i];
        if (!s.active) {
          tmpScale.setScalar(0);
          tmpMat.compose(tmpPos.set(0, -10, 0), tmpQuat.identity(), tmpScale);
          shardsMesh.setMatrixAt(i, tmpMat);
          continue;
        }
        s.life += step;
        if (s.life >= s.maxLife) {
          s.active = false;
          tmpScale.setScalar(0);
          tmpMat.compose(tmpPos.set(0, -10, 0), tmpQuat.identity(), tmpScale);
          shardsMesh.setMatrixAt(i, tmpMat);
          continue;
        }
        alive++;
        s.vy -= 9.8 * step;
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.z += s.vz * step;
        if (s.bounce && s.y < 0.08) {
          s.y = 0.08;
          s.vy = Math.abs(s.vy) * 0.42;
          s.vx *= 0.72;
          s.vz *= 0.72;
        }
        s.rx += s.vrx * step;
        s.ry += s.vry * step;
        s.rz += s.vrz * step;
        const fade = 1 - s.life / s.maxLife;
        const sc = s.scale * (fade < 0.35 ? fade / 0.35 : 1);
        tmpPos.set(s.x, s.y, s.z);
        tmpEuler.set(s.rx, s.ry, s.rz);
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.setScalar(sc);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        shardsMesh.setMatrixAt(i, tmpMat);
      }
      activeShards = alive;
      shardsMesh.instanceMatrix.needsUpdate = true;
      if (alive === 0) shardsMesh.visible = false;
    }

    // 9. Responsive framing on a camera with weight: it breathes, leans in for phase 2 and takes the knocks of the fight.
    frameShot(0, 0);
    if (cutTo) { cutTo = false; rig.snap(); }
    rig.update(step, clock);

    // 10. Velocity motion-blur decay, real planar obsidian mirror pass and single-pass filmic post-processing.
    if (blurStrength > 0.001) {
      blurStrength *= Math.exp(-5.4 * step);
      if (blurStrength < 0.002) blurStrength = 0;
    }
    if (stormPulse > 0.15 && blurStrength > 0.05 && !reducedMotion) {
      blurDir[0] = Math.cos(clock * 16) * 0.92;
      blurDir[1] = Math.sin(clock * 16) * 0.72;
    }

    planar.update(clock, reducedMotion);
    planar.render(renderer, scene, camera, planarRenderOpts);

    postOpts.motionBlur = reducedMotion ? 0 : blurStrength;
    postOpts.bloomStrength = 0.25 + stormMix * 0.05 + stormPulse * 0.14 + foeHitFlash * 0.08 + (attackActive && attackSkill ? 0.1 : 0);
    post.render(step, postOpts);
  }

  // Portrait screens stand further back and never lean in, so both figures stay whole between the panels.
  function frameShot(back, lift) {
    const portraitPull = viewAspect < 1.15 ? (1.15 - viewAspect) * 4.1 : 0;
    const bossPull = currentIsBoss ? 0.72 : 0;
    const lean = reducedMotion || portraitPull > 0 ? 0 : stormMix;
    camPos.set(-0.15 + lean * 0.22, 2.72 + bossPull * 0.18 - lean * 0.24 + lift, 8.35 + portraitPull + bossPull - lean * 0.85 + back);
    camLook.set(lean * 0.18, 0.38 + bossPull * 0.28 + lean * 0.16, -0.9);
    rig.setTarget(camPos, camLook);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearSubject();
    planar.dispose();
    motes.dispose();
    post.dispose();
    hdri.dispose();
    release(scene, shared, borrowed);
    try { hero.dispose(); } catch (_) { /* already freed */ }
    for (const mat of shared) mat.dispose();
    depthMat?.dispose();
    for (const map of borrowed) map.dispose(); // the graphics card's copies; the wardrobe keeps its paintings
    for (const lamp of [hemi, keyLight, rimLight, fireLight]) lamp.dispose(); // the key light owns the shadow map
    textures.dispose();
    renderer.dispose();
    renderer.renderLists?.dispose?.();
  }

  // Stage an initial chamber mood immediately so the first frame is always lit.
  applyMood(0, true);

  return {
    resize,
    setRoom,
    playerAttack,
    playerGuard,
    enemyAttack,
    setBossPhase,
    enemyDefeat,
    update,
    dispose,
  };
}
