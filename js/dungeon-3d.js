// 29.12.2026 — Keep the vault on the game's clock. Only the active encounter
// owns GPU resources, and each rigid assembly shares one vertex-coloured mesh.
// 31.12.2026 — Film light: real and contact shadows, carved stone, marble and brass, reflecting water, moonbeams, halos, kelp
// and a sprung camera, all from visuals3d.js. The palette of an act lives in `now`; materials hold those very colours.
// 02.01.2027 — Full realism pass: procedural HDRI IBL (PMREM), PBR normal/roughness surfaces, backlit subsurface scattering
// on cloth/lantern glass/monster fins, real-time planar tidewater reflections, and WebGL post-processing with combat motion blur.
import * as T from './three.js';
import {
  applyFilmicRenderer, bakeVertexAO, createBloomHalo, createContactShadow, createDampedCameraRig, createFireflyField,
  createHdriSky, createPbrMaterial, createPlanarReflection, createPostPipeline, createSubsurfaceMaterial,
  createSurfaceTextures, createVolumetricShaft, createWaterShader, createWindFoliageShader,
} from './visuals3d.js';

const PI = Math.PI, TAU = 2 * PI, HALF = PI / 2, SIDES = [-1, 1];
const GOLD = 0xedb449, LIGHT = 0xffe29a, BRONZE = 0x925131, IVORY = 0xfff2cf;
const NAVY = 0x192d4a, INK = 0x0e1225, OAK = 0x814127, RED = 0xcd2941, CYAN = 0x70fffa;
const SLATE = 0x334257, EDGE = 0x526278, BASE = 0x19263d, COURSE = 0x3f5066, FLOOR = 0x2c4a70, BORDER = 0x3c5270, LEATHER = 0x7a3d25;
const HERO = -2.24, FOE = 2.12, FRONT = 1.04, BACK = -0.35, TIDE = -0.42, WET = -0.33; // WET clears the highest crest
const ACTS = [
  { fog: 0x0b3643, deep: 0x052438, tide: 0x13baab, sky: 0x58d8cf, rune: 0x67ffe2, rim: 0x41ffdc, beam: 0x86fff0, moth: 0x59eaff, refl: 0x3a7ea8 },
  { fog: 0x32365d, deep: 0x111734, tide: 0x5364de, sky: 0x8d9af2, rune: 0x91dfff, rim: 0x969aff, beam: 0xaab6ff, moth: 0x9fd0ff, refl: 0x4652ad },
  { fog: 0x511b34, deep: 0x220e29, tide: 0xe03a42, sky: 0xd0507f, rune: 0xffcf62, rim: 0xff563c, beam: 0xff86b4, moth: 0xff7d9c, refl: 0x8e3358 },
];
const STORM = { fog: 0x411e62, deep: 0x190e37, tide: 0x9242ce, sky: 0xa468ee, rune: 0xffda75, rim: 0xc769ff, beam: 0xcf95ff, moth: 0xd58aff, refl: 0x7c3ec4 };
const BOSSES = ['reef_kraken', 'mist_admiral', 'leviathan_lord'];

function place(parent, object, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
const group = (parent, x, y, z) => place(parent, new T.Group(), x, y, z);
const mesh = (parent, geo, mat, x, y, z) => place(parent, new T.Mesh(geo, mat), x, y, z);
const additive = (color, opacity = 1) => new T.MeshBasicMaterial({
  color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity, fog: false, toneMapped: false,
});

function release(root) {
  const resources = new Set();
  root.traverse(o => {
    if (o.isInstancedMesh || o.isLight) resources.add(o); // a light owns its shadow map
    if (o.geometry) resources.add(o.geometry);
    for (const m of o.material ? [].concat(o.material) : []) resources.add(m); // never the maps: they belong to the look
  });
  for (const resource of resources) resource.dispose();
  root.removeFromParent();
  root.clear();
}

// What a colour is made of. A map must add grain and leave the painted colour alone, so each one is divided by its own average
// (linear RGB of visuals3d.js, measured 31.12.2026). `tile` is maps per unit; `cell` finds the middle of one block, plank or sheet,
// so that a small part shows clean material and only a large one shows the joints. Every surface uses calibrated PBR normal & roughness maps.
const GRAIN = {
  plain:  { pbr: 'sail', map: null, normalMap: null, roughnessMap: null, roughness: 0.68, metalness: 0.08, envMapIntensity: 0.88, edge: 0.24 },
  stone:  { pbr: 'stone', map: 'stone', gain: [2.18, 2.35, 2.84], tile: 0.31, normalScale: 0.95, roughness: 0.96, metalness: 0.05, envMapIntensity: 0.85, edge: 0.14, cell: i => [i%4*0.25+0.25, 0.875-0.25*(i%4)] },
  marble: { pbr: 'marble', map: 'marble', gain: [21, 14, 10], tile: 0.21, normalScale: 0.55, roughness: 0.85, metalness: 0.14, envMapIntensity: 1.25, edge: 0.06, cell: () => [0.5, 0.5] },
  brass:  { pbr: 'brass', map: 'brass', gain: [1.5, 2.1, 4.2], tile: 0.9, normalScale: 0.65, roughness: 0.92, metalness: 0.84, envMapIntensity: 1.45, edge: 0.18, cell: () => [0.5, 0.5] },
  steel:  { pbr: 'brass', map: null, tile: 1.05, normalScale: 0.45, roughness: 0.72, metalness: 0.88, envMapIntensity: 1.55, edge: 0.22, cell: () => [0.5, 0.5] },
  armor:  { pbr: 'brass', map: null, tile: 0.65, normalScale: 0.6, roughness: 0.82, metalness: 0.64, envMapIntensity: 1.32, edge: 0.22, cell: () => [0.5, 0.5] },
  wood:   { pbr: 'wood', map: 'wood', gain: [2.56, 5.5, 14.7], tile: 0.56, normalScale: 0.85, roughness: 0.96, metalness: 0.05, envMapIntensity: 0.82, edge: 0.16, cell: i => [i*0.37%1, i%4*0.25+0.125] },
  cloth:  { tile: 0.72, cell: () => [0.5, 0.5] },
  coral:  {},
};
const KINDS = new Map(Object.entries({
  stone: [SLATE, EDGE, BASE, COURSE, 0x26364f, 0x55657f, 0x3d4a63, 0x457a7c], marble: [FLOOR, BORDER],
  brass: [GOLD, LIGHT, BRONZE, 0xffde91, 0xe9b64c], steel: [0xb1d6ed, 0xb9c6ee], armor: [0x4c1030, 0x304772],
  wood: [OAK, 0x5f2b1c, 0xa85a35], coral: [0xff7a5e],
}).flatMap(([kind, colors]) => colors.map(c => [c, kind])));

// Backlit subsurface scattering presets: torchlight & vault rim shine warmly through scarf cloth, lantern glass, fins and sails.
const SSS_PRESETS = {
  scarf:  { sssColor: 0xff5436, thickness: 0.85, power: 2.4, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.75, cloth: true, lightDir: [0.05, 0.36, -0.93] },
  glass:  { sssColor: 0xffbe4a, thickness: 1.05, power: 2.0, roughness: 0.22, metalness: 0.06, envMapIntensity: 1.25, cloth: false, transparent: true, opacity: 0.88, emissive: 0xffa82e, emissiveIntensity: 0.72, lightDir: [0, 0.35, -0.94] },
  wing:   { sssColor: 0xff5a3c, thickness: 0.94, power: 2.3, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.82, cloth: true, transparent: true, opacity: 0.88, lightDir: [0.05, 0.34, -0.94] },
  fin:    { sssColor: 0xff9a52, thickness: 0.9, power: 2.2, roughness: 0.68, metalness: 0.04, envMapIntensity: 0.85, cloth: false, transparent: true, opacity: 0.9, lightDir: [0.05, 0.36, -0.93] },
  veil:   { sssColor: 0x5af0e6, thickness: 0.78, power: 2.5, roughness: 0.8, metalness: 0.02, envMapIntensity: 0.82, cloth: true, transparent: true, opacity: 0.9, lightDir: [0.05, 0.36, -0.93] },
  coral:  { sssColor: 0xff8a58, thickness: 0.76, power: 2.5, roughness: 0.7, metalness: 0.03, envMapIntensity: 0.82, cloth: false, lightDir: [0.05, 0.36, -0.93] },
  awning: { sssColor: 0xffc978, thickness: 0.78, power: 2.5, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.72, cloth: true, lightDir: [0, -0.45, -0.89] },
};

// PBR handles direct GGX highlights and HDRI reflections natively; this adds a subtle act-tinted Fresnel rim to lift silhouettes off the dark hall.
function rimLight(mat, rim, edge) {
  if (!edge) return mat;
  mat.customProgramCacheKey = () => 'dungeon-pbr-rim-v1';
  mat.onBeforeCompile = shader => {
    shader.uniforms.uRim = rim;
    shader.uniforms.uEdge = { value: edge };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uEdge;')
      .replace('#include <opaque_fragment>', `{
        vec3 toEye = vViewPosition / max(length(vViewPosition), 0.0001);
        float r = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
        outgoingLight += uRim * r * r * r * uEdge * (0.55 + 0.45 * normal.y);
      }
      #include <opaque_fragment>`);
  };
  return mat;
}
// The maps and materials of one chamber. Paired normal/roughness DataTextures work everywhere; canvas albedos layer on top when available.
function createLook(rimColor) {
  const maps = createSurfaceTextures(T), rim = { value: rimColor };
  function sss(preset = 'scarf') {
    const p = SSS_PRESETS[preset] || SSS_PRESETS.scarf;
    const mat = createSubsurfaceMaterial(T, {
      color: 0xffffff, sssColor: p.sssColor,
      normalMap: p.cloth ? maps.sailNormal : null, roughnessMap: p.cloth ? maps.sailRough : null,
      normalScale: p.cloth ? 0.55 : null, roughness: p.cloth ? 1.0 : p.roughness, metalness: p.metalness,
      thickness: p.thickness, power: p.power, lightDir: p.lightDir,
      side: T.DoubleSide, vertexColors: true, transparent: !!p.transparent, opacity: p.opacity ?? 1, envMapIntensity: p.envMapIntensity,
    });
    mat.flatShading = true;
    if (p.emissive !== undefined) { mat.emissive.set(p.emissive); mat.emissiveIntensity = p.emissiveIntensity ?? 1; }
    return mat;
  }
  return {
    maps,
    sss,
    skin(kind) {
      if (kind === 'coral') return sss('coral');
      const g = GRAIN[kind] || GRAIN.plain, map = g.map ? maps[g.map] : null;
      const opts = {
        vertexColors: true, flatShading: true, side: T.DoubleSide, map,
        normalScale: g.normalScale, roughness: g.roughness, metalness: g.metalness, envMapIntensity: g.envMapIntensity,
      };
      if (g.normalMap === null) opts.normalMap = null;
      if (g.roughnessMap === null) opts.roughnessMap = null;
      const mat = createPbrMaterial(T, maps, g.pbr || 'stone', opts);
      if (map && g.gain) mat.color.setRGB(...g.gain);
      return rimLight(mat, rim, g.edge);
    },
  };
}

// bakeVertexAO knows height and underside; this knows the neighbours. Every surface is ticked off in a coarse grid of cells, and a
// vertex that looks into filled cells lies in a crevice: under a collar, behind a strap, where an arm meets the body.
function bakeCrevices(geo, cell, depth) {
  const at = geo.attributes.position, n = geo.attributes.normal, color = geo.attributes.color, idx = geo.index;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, w = Math.ceil((max.x-min.x)/cell)+3, h = Math.ceil((max.y-min.y)/cell)+3, d = Math.ceil((max.z-min.z)/cell)+3;
  const full = new Uint8Array(w*h*d), slot = (x, y, z) => {
    const i = Math.floor((x-min.x)/cell)+1, j = Math.floor((y-min.y)/cell)+1, k = Math.floor((z-min.z)/cell)+1;
    return i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= d ? -1 : (k*h+j)*w+i;
  };
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t+1), idx.getX(t+2)], ax = at.getX(a), ay = at.getY(a), az = at.getZ(a);
    const ux = at.getX(b)-ax, uy = at.getY(b)-ay, uz = at.getZ(b)-az, vx = at.getX(c)-ax, vy = at.getY(c)-ay, vz = at.getZ(c)-az;
    const steps = Math.min(24, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz))/cell));
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps-i; j++) {
      const u = i/(steps || 1), v = j/(steps || 1), here = slot(ax+u*ux+v*vx, ay+u*uy+v*vy, az+u*uz+v*vz);
      if (here >= 0) full[here] = 1;
    }
  }
  const LOOK = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]];
  for (let i = 0; i < at.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), flat = Math.hypot(nx, nz) || 1;
    // two directions across the normal: one level, one upright
    const px = Math.abs(ny) > 0.95 ? 1 : nz/flat, pz = Math.abs(ny) > 0.95 ? 0 : -nx/flat, qx = ny*pz, qy = nz*px-nx*pz, qz = -ny*px;
    let shut = 0;
    for (const [p, q] of LOOK) for (let k = 1; k <= 3; k++) {
      const r = cell*(0.75+1.05*k), here = slot(at.getX(i)+r*(nx+p*px+q*qx), at.getY(i)+r*(ny+q*qy), at.getZ(i)+r*(nz+p*pz+q*qz));
      if (here >= 0 && full[here]) { shut += (1.15-0.25*k)/5; break; }
    }
    const open = 1-depth*Math.min(1, shut);
    color.setXYZ(i, color.getX(i)*open, color.getY(i)*open, color.getZ(i)*open);
  }
}

// Bake the primitives at build time. The same technique is used for small
// brass fittings at the shipyard. No per-part scene nodes or texture atlas:
// one geometry, one draw call for each material in it.
class Carving {
  constructor(forceKind = null) {
    this.xyz = []; this.rgb = []; this.uv = []; this.index = {}; this.parts = 0; this.forceKind = forceKind;
    this.point = new T.Vector3(); this.color = new T.Color();
    this.up = new T.Vector3(0, 1, 0); this.q = new T.Quaternion();
  }
  get empty() { return !this.xyz.length; }
  put(geo, color, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const p = geo.attributes.position, base = this.xyz.length / 3, kind = this.forceKind || KINDS.get(color) || 'plain';
    const c = this.color.set(color);
    if (rx !== null) this.q.setFromEuler(new T.Euler(rx, ry, rz));
    for (let i = 0; i < p.count; i++) {
      const v = this.point.set(p.getX(i)*sx, p.getY(i)*sy, p.getZ(i)*sz).applyQuaternion(this.q);
      this.xyz.push(x + v.x, y + v.y, z + v.z);
      this.rgb.push(c.r, c.g, c.b);
    }
    this.lay(geo, kind, sx, sy, sz);
    const idx = geo.index, list = this.index[kind] ||= [];
    for (let i = 0; i < (idx ? idx.count : p.count); i++) list.push(base + (idx ? idx.getX(i) : i));
    geo.dispose();
  }
  // uv in world units, so chisel marks and wood grain have one size everywhere. Grain and brushing run along the longer side.
  lay(geo, kind, sx, sy, sz) {
    const g = GRAIN[kind], { uv, position: p, normal: n } = geo.attributes, o = geo.parameters, part = this.parts++;
    const type = geo.type, polished = kind === 'brass' && type === 'IcosahedronGeometry'; // a cut gem has facets, not brush marks
    if (!g.tile || polished) { for (let i = 0; i < p.count; i++) this.uv.push(0.5, 0.5); return; }
    const box = type === 'BoxGeometry', drum = type === 'CylinderGeometry' || type === 'ConeGeometry', along = kind !== 'stone' && kind !== 'marble';
    const r = Math.max(o.radiusTop || 0, o.radiusBottom || 0, o.radius || 0);
    let wide = box ? 0 : TAU*r*Math.max(sx, sz), tall = drum ? o.height*sy : type === 'TorusGeometry' ? TAU*o.tube : PI*r*sy;
    if (type === 'TorusGeometry') wide *= o.arc/TAU;
    const whole = kind === 'marble' || kind === 'stone' && Math.max(wide, tall, box ? Math.max(o.width, o.height, o.depth) : 0) > 1.45;
    const [cu, cv] = whole ? [0, 0] : g.cell(part);
    if (drum && kind === 'stone' && wide > 1) wide = Math.max(1, Math.round(wide*g.tile*2))/(2*g.tile); // blocks close around a column
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)*sx, y = p.getY(i)*sy, z = p.getZ(i)*sz, nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      let u, v, turn;
      if (box || drum && ny > 0.99) { // flat sides and the ends of a drum
        [u, v] = nx > 0.7 && box ? [z, y] : ny > 0.7 ? [x, z] : [x, y];
        turn = box && (nx > 0.7 ? o.height > o.depth : ny > 0.7 ? o.depth > o.width : o.height > o.width);
      } else { u = (uv.getX(i)-0.5)*wide; v = (uv.getY(i)-0.5)*tall; turn = tall > wide; }
      if (along && turn) [u, v] = [v, u];
      this.uv.push(cu+u*g.tile, cv+v*g.tile);
    }
  }
  box(c, x, y, z, w, h, d, rx, ry, rz) {
    this.put(new T.BoxGeometry(w, h, d), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  cyl(c, x, y, z, top, bottom, h, n = 10, rx, ry, rz) {
    this.put(new T.CylinderGeometry(top, bottom, h, n), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  ball(c, x, y, z, w, h = w, d = w, tilt = 0) {
    this.put(new T.SphereGeometry(1, 12, 8), c, x, y, z, w, h, d, 0, 0, tilt);
  }
  gem(c, x, y, z, w, h = w, d = w, tilt = 0) {
    this.put(new T.IcosahedronGeometry(1, 0), c, x, y, z, w, h, d, 0, 0, tilt);
  }
  ring(c, x, y, z, r, tube, rx = 0, ry = 0, rz = 0, arc = TAU) {
    this.put(new T.TorusGeometry(r, tube, 5, r > 2 ? 72 : 24, arc), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  rod(c, a, b, r, tip = r, n = 7) {
    const d = this.point.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]), length = d.length();
    this.q.setFromUnitVectors(this.up, d.normalize());
    this.put(new T.CylinderGeometry(tip, r, length, n), c, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, 1, 1, 1, null);
  }
  face(color, a, b, c, d) {
    const start = this.xyz.length / 3, tint = this.color.set(color), kind = this.forceKind || KINDS.get(color) || 'plain', list = this.index[kind] ||= [], k = 0.4*(GRAIN[kind].tile || 0);
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.xyz.push(...p); this.rgb.push(tint.r, tint.g, tint.b); this.uv.push(0.5+p[0]*k, 0.5+(p[1]+p[2])*k);
    }
    list.push(start, start+1, start+2);
    if (d) list.push(start, start+2, start+3);
  }
  // With a look: lit, shadowed, one material for each kind and baked occlusion. `ao` goes to bakeVertexAO; `ao.cell` sizes the
  // crevice grid and 0 leaves it out. `ao.sss` builds a backlit subsurface scattering material. Without a look the carving is a light of its own.
  build(parent, look = null, ao = {}) {
    const { cell = 0.1, depth = 0.62, sss = null, castShadow = true, ...rest } = ao;
    const geo = new T.BufferGeometry(), kinds = Object.keys(this.index), index = [];
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    if (look) geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    kinds.forEach((kind, i) => {
      if (look && !sss && kinds.length > 1) geo.addGroup(index.length, this.index[kind].length, i);
      for (const j of this.index[kind]) index.push(j);
    });
    geo.setIndex(index);
    geo.computeVertexNormals();
    if (!look) return mesh(parent, geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }));
    if (cell) bakeCrevices(geo, cell, depth);
    bakeVertexAO(geo, { min: 0.6, radialWeight: 0.3, ...rest });
    const skins = sss ? [look.sss(sss)] : kinds.map(kind => look.skin(kind)), body = mesh(parent, geo, skins.length > 1 ? skins : skins[0]);
    body.castShadow = castShadow; body.receiveShadow = true;
    return body;
  }
}
const skinsOf = body => [].concat(body.material);

// A wash of light on a wall or a floor: an ellipse with analytic falloff, no image file. Pass a Color to share it.
function glow(parent, x, y, z, w, h, color, strength, ground = false) {
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { tint: { value: color.isColor ? color : new T.Color(color) }, strength: { value: strength } },
    vertexShader: `varying vec2 v;
      void main() { v = 2.0*uv-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float strength;
      void main() {
        float edge = max(1.0 - length(v), 0.0);
        gl_FragColor = vec4(tint, strength * edge * edge);
        #include <colorspace_fragment>
      }`,
  });
  const plane = mesh(parent, new T.PlaneGeometry(w, h), mat, x, y, z);
  if (ground) plane.rotation.x = -HALF;
  return mat.uniforms;
}

// A halo that turns to the camera. `beat` and `phase` drive its pulse; whoever owns it calls breathe().
function halo(parent, look, x, y, z, color, size, power, phase = 0) {
  const m = place(parent, createBloomHalo(T, look.maps.bloomHalo, { color, size, opacity: power }), x, y, z);
  if (color.isColor) m.material.uniforms.uColor.value = color; // shared with the act
  return { level: m.material.uniforms.uOpacity, power, phase };
}
const breathe = (h, t, lift = 1) => { h.level.value = h.power*lift*(0.86+0.14*Math.sin(2.7*t+h.phase)); };
// A soft dark seat under whatever stands on the floor or in the water.
const seatShadow = (parent, look, x, y, z, radius, opacity, deep = 1) => {
  const m = place(parent, createContactShadow(T, look.maps.contactShadow, { radius, opacity }), x, y, z); m.scale.y = deep; return m;
};

function flame(parent, look, x, y, z, size, washes = []) {
  const pivot = group(parent, x, y, z);
  const fire = new Carving();
  fire.ball(0xff691b, 0, 0.18, 0, 0.19, 0.23, 0.19);
  fire.put(new T.ConeGeometry(0.185, 0.62, 7), 0xff951d, 0.046, 0.46, 0, 1, 1, 1, 0, 0, -0.16);
  fire.put(new T.ConeGeometry(0.125, 0.43, 7), 0xfff2a1, -0.025, 0.27, 0.095, 1, 1, 1, 0, 0, 0.15);
  fire.ball(0xfff5c3, 0, 0.145, 0.1, 0.115, 0.14, 0.115);
  fire.build(pivot).scale.setScalar(size);
  return { pivot, light: halo(pivot, look, 0, 0.34*size, size*0.2, 0xff8a30, 2.9*size, 0.92), washes: washes.map(w => [w, w.strength.value]) };
}
function flicker(f, t) {
  const intensity = Math.sin(t*8.3)*0.09 + Math.sin(t*16.7)*0.055 + Math.sin(t*23)*0.035;
  f.pivot.scale.y = 1 + intensity;
  f.pivot.rotation.z = 0.09*Math.sin(t*6.4);
  f.light.level.value = f.light.power*(1+intensity);
  for (const [wash, strength] of f.washes) wash.strength.value = strength*(1+0.8*intensity); // the wall and the water answer
}

// The tide: moonlit water that takes its four colours from the act, and a lap of foam where it meets the dais.
function tidewater(scene, now) {
  const mat = createWaterShader(T, { waveAmp: 0.02, waveFreq: 1.45, opacity: 0.95, reflectionStrength: 0.38, foamStrength: 0.08, sunDir: [0.05, 0.15, -0.98] }); // the moon stands low behind the arches: its path glitters there and the water in front stays calm under the words
  mat.depthWrite = false; // lets the planar mirror layer seamlessly over the waves without hard crest clipping
  const u = mat.uniforms; u.uDeep.value = now.deep; u.uShallow.value = now.tide; u.uSky.value = now.sky; u.uSun.value = now.moon;
  const water = mesh(scene, new T.PlaneGeometry(64, 64, 56, 56), mat, 0, TIDE, 0);
  water.rotation.x = -HALF; water.renderOrder = -2; // drawn beneath the planar reflection mirror and every shadow, wash and beam
  const lap = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tide: { value: now.tide }, time: { value: 0 }, power: { value: 1 } },
    vertexShader: `varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 p; uniform float time, power; uniform vec3 tide;
      void main() {
        float a = atan(p.y,p.x), r = length(p) + 0.05*sin(9.0*a+1.1*time) + 0.03*sin(23.0*a-1.7*time);
        float edge = 4.9 + 0.06*sin(0.9*time), gap = max(r-edge,0.0);
        float lace = 0.55 + 0.45*sin(41.0*a+3.0*sin(7.0*a+0.6*time))*sin(17.0*r-1.4*time);
        float foam = (1.0-smoothstep(0.02,0.2,gap))*(0.5+0.5*lace);
        float ring = smoothstep(0.86,1.0,sin(7.5*(r-0.16*time)))*exp(-1.5*gap)*(0.4+0.6*lace);
        gl_FragColor = vec4(mix(tide,vec3(1.0),0.3*foam), power*(foam*0.62+ring*0.4+0.2*exp(-1.35*gap))*(1.0-smoothstep(6.6,7.4,r)));
        #include <colorspace_fragment>
      }`,
  });
  const lapMesh = mesh(scene, new T.PlaneGeometry(15, 15), lap, 0, WET, 0);
  lapMesh.rotation.x = -HALF;
  return { water: u, waterMesh: water, lap: lap.uniforms, lapMesh };
}

// Moonlight falls in through three arches and the broken roof. Every beam ends in a pool on the compass.
const BEAMS = [ // from, to, radius at the source, radius on the floor, strength
  [[-6.4, 7, -8.7], [-1.9, 0, -0.9], 0.5, 1.15, 1.45],
  [[1.9, 7.2, -9], [0.3, 0, -1.3], 0.45, 1, 1.3],
  [[7.2, 7, -8.7], [2.7, 0, -1.1], 0.5, 1.15, 1.7],
  [[-5.4, 9.8, -2.4], [-0.3, 0, 0.6], 0.4, 1.35, 0.8],
];
function moonbeams(scene, look, now) {
  return BEAMS.map(([from, to, top, floor, power], i) => {
    const axis = new T.Vector3(from[0]-to[0], from[1]-to[1], from[2]-to[2]), length = axis.length(), run = 1.22; // it runs on under the floor, so that it has thinned out where it lands
    const m = createVolumetricShaft(T, look.maps.godRay, { opacity: power, radiusTop: top, radiusBottom: floor*run, height: length*run });
    axis.normalize(); m.quaternion.setFromUnitVectors(UP, axis); m.position.set(...from).addScaledVector(axis, -length*run/2); scene.add(m);
    const u = m.material.uniforms; u.uColor.value = now.beam;
    const pool = glow(scene, to[0], 0.052, to[2], floor*2.9, floor*2.3, now.beam, 0.2, true);
    return { u, pool, power, phase: i*1.9 };
  });
}

// Kelp around the dais: one clump of three ribbons, planted 128 times in one draw call, in beds of four with open water between.
function kelpRing(scene, now) {
  const xyz = [], uv = [], normal = [], index = [], steps = 7;
  for (let k = 0; k < 3; k++) {
    const a = k*TAU/3+0.3, ca = Math.cos(a), sa = Math.sin(a), tall = 1-0.17*k, lean = 0.1+0.09*k;
    for (let i = 0; i <= steps; i++) {
      const u = i/steps, half = 0.078*Math.sin(PI*(0.16+0.84*u))**0.7*(1+0.3*Math.sin(15*u+k)), out = 0.03+lean*u*u;
      for (const s of SIDES) { xyz.push(out*sa+s*half*ca, tall*u, out*ca-s*half*sa); uv.push((s+1)/2, u); normal.push(sa, 0.25, ca); }
      if (i) { const p = 2*i+k*2*(steps+1); index.push(p-2, p-1, p, p, p-1, p+1); }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(index);
  const mat = createWindFoliageShader(T, { baseColor: 0x07302f, sway: 0.2, speed: 1.25 }), count = 128, bed = new T.InstancedMesh(geo, mat, count);
  mat.uniforms.uTip.value = now.kelp; mat.uniforms.uGlow.value = now.glint;
  const turn = new T.Euler();
  for (let i = 0; i < count; i++) {
    const plot = i >> 2, a = 2.39996*plot+0.045*(i%4-1.5), front = Math.max(0, Math.cos(a)), far = plot*0.618%1, r = 5.2+(2.2-1.7*front)*far*far+0.2*(i*0.755%1), tall = (0.75+1.05*(i*0.367%1))*(1-0.42*front); // low in front: it frames the fight, never hides it
    bed.setMatrixAt(i, POSE.compose(SPOT.set(r*Math.sin(a), TIDE-0.16, r*Math.cos(a)), TURN.setFromEuler(turn.set(0, 5.1*i, 0)), SIZE.set(1, tall, 1)));
    bed.setColorAt(i, TINT.set(plot%7 === 3 ? 0xffa58c : i%5 === 0 ? 0xe2d3a0 : i%2 ? 0xd6e2dc : 0x8ea39e));
  }
  bed.frustumCulled = false; scene.add(bed);
  return mat.uniforms;
}

function buildVault(scene, look, now) {
  const stone = new Carving(), dais = new Carving(), inlay = new Carving(), torches = [];
  // Two rows of recessed arches, flutes, alternating voussoirs and keystones.
  for (const rear of [false, true]) {
    const z = rear ? -10.6 : -5.8;
    for (let i = -4; i <= 3; i++) {
      const x = 4*i+2;
      stone.cyl(BASE, x, 1.08, z, 0.38, 0.49, 3.1);
      if (!rear) for (let k = 0; k < 10; k++) {
        const a = k*TAU/10;
        stone.cyl(SLATE, x+0.39*Math.cos(a), 1.2, z+0.39*Math.sin(a), 0.082, 0.115, 2.8, 6);
      }
      for (const y of [0, 2.55]) {
        stone.cyl(SLATE, x, y, z, 0.57, 0.64, 0.28);
        stone.cyl(BRONZE, x, y+0.14, z, 0.54, 0.54, 0.07);
      }
      stone.box(BASE, x, 4.38, z, 1.5, 0.96, 0.72); stone.box(BASE, x, 4.73, z, 2.7, 0.4, 0.66); // the wall between two arches
      if (!rear && Math.abs(x) < 11) seatShadow(scene, look, x, WET, z, 1.35, 0.7);
      if (i === 3) continue;
      for (let k = 0; k < 13; k++) {
        const a = PI*(k+0.5)/13;
        stone.box(k === 6 ? EDGE : k%2 ? SLATE : COURSE, x+2+2*Math.cos(a), 2.63+2*Math.sin(a), z,
          k === 6 ? 1.03 : 0.72, 0.47, k === 6 ? 1.2 : 0.86, 0, 0, a);
      }
      stone.ring(BASE, x+2, 2.63, z, 2, 0.34, 0, 0, 0, PI);
      stone.ring(BRONZE, x+2, 2.63, z+0.39, 1.68, 0.049, 0, 0, 0, PI);
      stone.gem(GOLD, x+2, 4.61, z+0.64, 0.18, 0.31, 0.1);
      stone.box(BASE, x+2, 6.6, z, 4.01, 3.45, 0.82);
      if (!rear) inlay.ring(IVORY, x+2, 2.63, z+0.41, 1.61, 0.016, 0, 0, 0, PI);
    }
  }
  for (const x of [-6, -2, 2, 6]) {
    stone.rod(BRONZE, [x, 1.25, -5.32], [x, 1.83, -4.85], 0.08, 0.115);
    stone.cyl(GOLD, x, 1.86, -4.85, 0.26, 0.11, 0.25);
    stone.ring(LIGHT, x, 2, -4.85, 0.24, 0.04, HALF);
    torches.push(flame(scene, look, x, 2, -4.85, 1.05, [
      glow(scene, x, 2.23, -5.19, 3.55, 3.85, 0xff7422, 0.42), glow(scene, x, WET+0.01, -4.4, 2.2, 5.4, 0xff8726, 0.62, true),
    ]));
  }
  // Suspended armillary compass, visible through the central arch.
  stone.rod(GOLD, [0, 3.38, -5.4], [0, 4.6, -5.4], 0.025);
  stone.ring(GOLD, 0, 2.65, -5.4, 0.75, 0.053);
  stone.ring(BRONZE, 0, 2.65, -5.4, 0.61, 0.04, 0, 0.85);
  inlay.gem(IVORY, 0, 2.65, -5.4, 0.15, 0.18, 0.14);
  for (let i = 0; i < 8; i++) {
    const a = i*PI/4, r = i%2 ? 0.49 : 0.92;
    stone.rod(GOLD, [0,2.65,-5.4], [r*Math.sin(a),2.65+r*Math.cos(a),-5.4], 0.11, 0.005, 4);
  }
  const mist = glow(scene, 0, 2, -9, 18, 10, now.rim, 0.38), star = halo(scene, look, 0, 2.65, -5.2, now.rune, 1.9, 0.55);
  // A raised compass rose above the tide: a slate drum, a marble floor, brass inlays. The radial seams break up the slate.
  dais.cyl(BASE, 0, -0.42, 0, 4.64, 4.82, 0.64, 72);
  dais.cyl(BORDER, 0, -0.06, 0, 4.54, 4.64, 0.12, 72);
  dais.cyl(FLOOR, 0, 0.004, 0, 3.64, 3.64, 0.01, 72);
  for (const r of [0.49, 2.88, 3.55, 4.44]) dais.ring(GOLD, 0, 0.015, 0, r, 0.031, HALF);
  for (const r of [0.62, 3.43, 4.32]) inlay.ring(IVORY, 0, 0.026, 0, r, 0.027, HALF);
  inlay.ring(IVORY, 0, -0.23, 0, 4.72, 0.041, HALF);
  for (let i = 0; i < 48; i++) {
    const a = i*TAU/48, s = Math.sin(a), c = Math.cos(a);
    const point = (r, side = 0) => [s*r+c*side, 0.025, c*r-s*side];
    dais.box(i%3 ? GOLD : BASE, s*4, 0.016, c*4, 0.046, 0.02, i%3 ? 0.26 : 0.78, 0, a);
    if (i%3 === 0) {
      inlay.rod(IVORY, point(3.04,-0.11), point(3.29), 0.026);
      inlay.rod(IVORY, point(3.29), point(3.04,0.11), 0.026);
      if (i%2) inlay.rod(IVORY, point(3.14,-0.13), point(3.14,0.13), 0.023);
    }
    if (i%6) continue;
    const tip = point(i%12 ? 1.9 : 2.78);
    dais.face(GOLD, point(0.58), point(0.61,-0.24), tip);
    dais.face(0xffde91, point(0.58), point(0.61,0.24), tip);
    inlay.gem(IVORY, s*3.94, 0.045, c*3.94, 0.12, 0.05, 0.12);
  }
  stone.build(scene, look, { cell: 0.17, depth: 0.7, min: 0.42, floorY: -0.5, height: 2.6, radialWeight: 0 });
  dais.build(scene, look, { cell: 0, min: 0.5, height: 0.62, radialWeight: 0 }).castShadow = false; // the floor only receives
  seatShadow(scene, look, 0, WET-0.01, 0, 7.6, 0.75);
  const runes = inlay.build(scene).material;
  return { runes, torches, mist, star, beams: moonbeams(scene, look, now), kelp: kelpRing(scene, now), ...tidewater(scene, now) };
}

// Local +Z is the face. Both crews share the same curved, bevelled cutlass.
function cutlass(b, hand, side) {
  const at = (u, w) => [hand[0]+side*(0.64*u+0.12*Math.sin(PI*u)+w), hand[1]+0.98*u, hand[2]+0.57*u];
  b.rod(OAK, at(-0.19,0), at(0.18,0), 0.045);
  b.gem(GOLD, ...at(-0.2,0), 0.085);
  b.rod(GOLD, at(0.16,-0.21), at(0.12,0.19), 0.044);
  b.ring(GOLD, ...at(-0.01,0.05), 0.175, 0.035, 0, 0, -side*0.65);
  for (let i = 0; i < 6; i++) {
    const a = 0.15+i*0.17, d = a+0.17, w = i === 5 ? 0.002 : 0.077;
    b.face(0xb1d6ed, at(a,-0.077), at(a,0.045), at(d,w*0.58), at(d,-w));
    b.face(IVORY, at(a,0.045), at(a,0.09), at(d,w*1.17), at(d,w*0.58));
  }
}
function lantern(b, lit, glass, x, y, z, r) {
  lit.ball(0xfff6c2, x, y, z, r*0.38, r*0.54, r*0.38);
  glass.cyl(0xffe98a, x, y, z, r*0.81, r*0.9, r*1.65, 6);
  b.cyl(GOLD, x, y+r, z, r*0.38, r*1.16, r*0.53, 6);
  b.cyl(BRONZE, x, y-r, z, r*1.08, r*0.76, r*0.43, 6);
  b.ring(GOLD, x, y+1.49*r, z, r*0.33, r*0.1);
  for (let i = 0; i < 6; i++) {
    const a = i*PI/3;
    b.cyl(GOLD, x+r*0.91*Math.sin(a), y, z+r*0.91*Math.cos(a), r*0.077, r*0.077, r*1.72, 5);
  }
}

function navigator(root, look) {
  const b = new Carving(), lit = new Carving(), scarf = new Carving('cloth'), glass = new Carving(), skin = 0xdd9364, coat = 0x245989;
  for (const s of SIDES) {
    const x = s*0.235, z = s*0.14;
    b.rod(NAVY, [s*0.14,1.02,0], [x,0.34,z], 0.18, 0.115);
    b.cyl(LEATHER, x, 0.31, z, 0.148, 0.122, 0.42);
    b.cyl(GOLD, x, 0.5, z, 0.16, 0.16, 0.055);
    b.ball(INK, x, 0.15, z+0.07, 0.159, 0.133, 0.24);
    b.face(coat, [s*0.04,1.18,0.17], [s*0.33,1.16,0.12], [s*0.6,0.53,-0.28], [s*0.28,0.42,-0.51]);
    b.rod(GOLD, [s*0.33,1.16,0.12], [s*0.6,0.53,-0.28], 0.022);
    const hand = s < 0 ? [-0.63,1.28,0.26] : [0.58,1.28,0.49];
    b.rod(coat, [s*0.31,1.65,0], [s*0.51,1.29,0.06], 0.17, 0.123);
    b.rod(NAVY, [s*0.51,1.29,0.06], hand, 0.135, 0.096);
    b.ball(GOLD, s*0.37, 1.64, 0, 0.22, 0.102, 0.23);
    b.ball(skin, ...hand, 0.109);
    if (s > 0) cutlass(b, hand, 1);
    b.gem(INK, s*0.14, 2.106, 0.302, 0.033, 0.056, 0.029);
    b.rod(GOLD, [s*0.23,1.67,0.21], [0,1.25,0.31], 0.025);
    for (let k = 0; k < 3; k++) b.ball(LIGHT, s*0.125, 1.24+k*0.12, 0.291, 0.033);
  }
  b.cyl(coat, 0, 1.34, 0, 0.4, 0.29, 0.73);
  b.cyl(NAVY, 0, 0.89, -0.07, 0.32, 0.47, 0.4);
  b.cyl(RED, 0, 1.09, 0, 0.35, 0.35, 0.135);
  b.box(GOLD, 0, 1.09, 0.346, 0.21, 0.16, 0.055);
  b.ball(0x462635, 0, 2.12, -0.064, 0.389, 0.416, 0.39);
  b.ball(skin, 0, 2.1, 0.046, 0.341, 0.36, 0.313);
  b.gem(skin, 0, 2.04, 0.361, 0.065, 0.059, 0.067);
  scarf.ring(RED, 0, 1.83, 0, 0.316, 0.103, HALF);
  scarf.face(RED, [-0.16,1.92,-0.14], [-0.38,1.77,-0.18], [-0.83,1.54,-0.79], [-0.7,1.78,-0.85]);
  scarf.face(RED, [-0.43,1.72,-0.24], [-0.44,1.63,-0.27], [-0.94,1.37,-0.48]);
  b.cyl(IVORY, 0, 2.46, 0, 0.47, 0.39, 0.251, 12);
  b.cyl(NAVY, 0, 2.34, 0, 0.412, 0.39, 0.105, 12);
  b.ball(NAVY, 0, 2.298, 0.232, 0.385, 0.055, 0.311);
  b.ring(GOLD, 0, 2.37, 0, 0.412, 0.019, HALF);
  b.gem(GOLD, 0, 2.45, 0.435, 0.096, 0.136, 0.05);
  b.rod(OAK, [-0.63,0.17,0.26], [-0.63,1.85,0.26], 0.037);
  lantern(b, lit, glass, -0.63, 1.97, 0.26, 0.155);
  lit.build(root);
  glass.build(root, look, { cell: 0, min: 0.85, sss: 'glass', castShadow: false });
  const skins = [...skinsOf(b.build(root, look, { height: 1.7 })), ...skinsOf(scarf.build(root, look, { cell: 0, height: 1.7, sss: 'scarf' }))];
  return { skins, lamp: halo(root, look, -0.63, 1.97, 0.26, 0xffb443, 2.1, 0.9) };
}

function buccaneer(b, lit, id) {
  const admiral = id === 'mist_admiral', ghost = id === 'corsair' || admiral;
  const coat = admiral ? 0x432968 : ghost ? 0x0a6972 : 0x92223b;
  const eye = ghost ? CYAN : 0xffac30;
  b.cyl(coat, 0, 1.32, 0, 0.46, 0.3, 0.87);
  b.cyl(INK, 0, 1, 0, 0.36, 0.36, 0.15);
  b.box(GOLD, 0, 1, 0.35, 0.22, 0.16, 0.05);
  b.cyl(INK, 0, 1.91, 0, 0.18, 0.15, 0.45);
  b.ball(IVORY, 0, 2.16, 0, 0.415, 0.412, 0.36);
  b.box(0xe5c99b, 0, 1.937, 0.116, 0.48, 0.236, 0.414);
  b.gem(INK, 0, 2, 0.344, 0.053, 0.076, 0.034);
  for (let i = -2; i <= 2; i++) b.box(INK, i*0.08, 1.88, 0.33, 0.021, 0.11, 0.026);
  for (const s of SIDES) {
    const hand = [s*0.68,1.16,0.43];
    b.rod(NAVY, [s*0.19,1,0], [s*0.259,0.45,s*0.12], 0.184, 0.115);
    b.cyl(INK, s*0.259, 0.319, s*0.12, 0.163, 0.128, 0.48);
    b.ball(LEATHER, s*0.259, 0.14, s*0.12+0.07, 0.18, 0.118, 0.26);
    b.rod(coat, [s*0.37,1.64,0], [s*0.63,1.29,0.04], 0.198, 0.14);
    b.rod(IVORY, [s*0.63,1.29,0.04], hand, 0.088);
    b.ball(IVORY, ...hand, 0.12);
    b.ball(GOLD, s*0.44, 1.687, 0, 0.265, 0.17, 0.31);
    b.ball(NAVY, s*0.44, 1.738, 0, 0.252, 0.144, 0.293);
    b.face(coat, [s*0.44,1.75,-0.1], [0,1.7,-0.1], [0,0.43,-0.48], [s*0.81,0.22,-0.69]);
    b.rod(GOLD, [s*0.44,1.75,-0.1], [s*0.81,0.22,-0.69], 0.023);
    b.ball(INK, s*0.166, 2.151, 0.312, 0.144, 0.121, 0.063, s*0.33);
    if (ghost || s < 0) lit.ball(eye, s*0.166, 2.14, 0.37, 0.078, 0.051, 0.04, s*0.33);
    if (s < 0) b.ring(GOLD, -0.17, 2.145, 0.358, 0.142, 0.025);
    b.face(NAVY, [0,2.32,0.42], [s*0.82,2.5,0], [s*0.47,2.71,0.12], [0,2.88,0.29]);
    b.rod(GOLD, [s*0.82,2.5,0], [0,2.88,0.29], 0.039);
    b.rod(BRONZE, [s*0.82,2.5,0], [0,2.32,0.42], 0.033);
    for (let j = 0; j < 3; j++) b.rod(GOLD, [s*0.04,1.24+j*0.14,0.38], [s*0.28,1.26+j*0.14,0.28], 0.025);
    if (admiral) {
      // Twin broadside guns with recessed barrels and a spectral charge.
      const x = s*0.91;
      b.box(OAK, x, 1, 0.13, 0.53, 0.24, 0.93);
      b.cyl(NAVY, x, 1.32, 0.3, 0.245, 0.33, 1.2, 12, HALF);
      for (const z of [-0.18,0.34,0.87]) b.ring(GOLD, x, 1.32, z, z < 0 ? 0.33 : 0.27, 0.052);
      b.ball(INK, x, 1.32, 0.93, 0.218, 0.218, 0.05);
      lit.ring(CYAN, x, 1.32, 0.97, 0.15, 0.023);
      lit.rod(CYAN, [s*0.33,2.69,0], [s*0.73,3.07,-0.13], 0.113, 0);
    } else if (s < 0) cutlass(b, hand, -1);
    else b.ring(GOLD, ...hand, 0.19, 0.043, 0, 0, -1.6, 1.53*PI);
  }
  b.ball(NAVY, 0, 2.48, -0.07, 0.59, 0.297, 0.41);
  b.gem(LIGHT, 0, 2.59, 0.394, 0.112, 0.157, 0.062);
  lit.gem(eye, 0, 1.68, 0.458, 0.099, 0.149, 0.057);
}

function spellRings(root, radius, y, armor) {
  const rings = [];
  for (let i = 0; i < 2; i++) {
    const pivot = group(root, 0, y + (i ? 0.25 : -0.25), 0);
    pivot.rotation.set(HALF+(i ? 0.23 : -0.22), i ? -0.37 : 0.37, 0);
    const b = new Carving(), r = radius+i*0.13;
    b.ring(i ? CYAN : GOLD, 0, 0, 0, r, armor ? 0.034 : 0.019);
    for (let k = 0; k < 9; k++) {
      const a = k*TAU/9;
      b.gem(i ? GOLD : CYAN, r*Math.cos(a), r*Math.sin(a), 0, 0.069, armor ? 0.186 : 0.088, 0.06, a);
      if (armor) b.ring(k%2 ? 0x78619f : 0x444889, 0, 0, 0, r, 0.078, 0, 0, a+0.07, 0.49);
    }
    rings.push(b.build(pivot));
  }
  return rings;
}

function spectre(b, lit, s, id) {
  const veil = id === 'siren' ? 0x009e99 : id === 'phantom' ? 0x4b62b4 : 0x623590;
  const drape = new Carving('cloth');
  b.ball(veil, 0, 2.28, -0.023, 0.507, 0.61, 0.451);
  b.ball(INK, 0, 2.24, 0.184, 0.374, 0.429, 0.329);
  b.cyl(veil, 0, 1.52, 0, 0.43, 0.229, 0.8);
  for (let i = 0; i < 14; i++) {
    const a = i*TAU/14, edge = a+TAU/14;
    const point = (p,r,y) => [Math.sin(p)*r, y, Math.cos(p)*r];
    const hem = point(a+0.47, 0.58+0.13*Math.cos(i), 0.23+(i%3)*0.135);
    drape.face(i%2 ? veil : NAVY, point(a,0.491,1.78), point(edge,0.491,1.78), point(edge+0.19,0.386,0.95), hem);
    lit.rod(CYAN, point(edge+0.19,0.386,0.95), hem, 0.018, 0.003);
  }
  for (const side of SIDES) {
    b.rod(veil, [side*0.34,1.76,0], [side*0.709,1.41,0.03], 0.19, 0.114);
    b.rod(veil, [side*0.709,1.41,0.03], [side*0.92,1.81,0.36], 0.109, 0.207);
    lit.gem(CYAN, side*0.963, 1.932, 0.44, 0.125, 0.183, 0.13, -side*0.4);
    lit.ball(CYAN, side*0.131, 2.29, 0.486, 0.097, 0.035, 0.033, side*0.31);
    b.rod(GOLD, [side*0.316,2.39,0.33], [0,2.64,0.398], 0.037);
    for (let i = 0; i < (id === 'siren' ? 4 : 2); i++) {
      (i%2 ? b : drape).rod(i%2 ? GOLD : veil, [side*0.346,2.36-i*0.133,0], [side*(0.75+i*0.081),2.96-i*0.37,-0.33], 0.116, 0);
    }
  }
  b.ring(GOLD, 0, 1.641, 0.48, 0.197, 0.036);
  lit.gem(CYAN, 0, 1.641, 0.504, 0.141, 0.204, 0.106);
  s.skins.push(...skinsOf(drape.build(s.body, s.look, { cell: 0, min: 0.74, sss: 'veil', castShadow: false })));
}

function colossus(b, lit, id) {
  const mimic = id === 'mimic', elite = id === 'warden_elite';
  const shell = mimic ? OAK : elite ? 0x304772 : 0x457a7c, core = elite ? 0xff8098 : CYAN;
  b.box(shell, 0, 1.624, 0, 1.39, 1.175, 0.818);
  for (const y of [1.08,2.14]) b.box(GOLD, 0, y, 0, 1.44, 0.109, 0.857);
  for (const s of SIDES) {
    b.box(NAVY, s*0.37, 0.774, 0, 0.45, 0.843, 0.524);
    b.box(shell, s*0.404, 0.289, 0.08, 0.583, 0.466, 0.817);
    b.box(GOLD, s*0.4, 0.45, 0.08, 0.614, 0.104, 0.835);
    b.gem(shell, s*0.826, 1.99, 0, 0.575, 0.541, 0.561);
    b.rod(NAVY, [s*0.951,1.86,0], [s*1.125,1.071,0.352], 0.244);
    b.box(shell, s*1.125, 1.016, 0.376, 0.629, 0.784, 0.711, -0.2, 0, s*0.115);
    b.box(GOLD, s*1.131, 1.311, 0.29, 0.71, 0.176, 0.805);
    for (let j = -1; j <= 1; j++) {
      b.box(BRONZE, s*1.125+j*0.203, 0.93, 0.734, 0.162, 0.34, 0.171);
      if (!mimic) b.rod(elite ? GOLD : 0xfa6356, [s*(0.94+j*0.17),2.15,0], [s*(1.29+j*0.29),2.89-j*0.136,-0.16], 0.124, 0.011);
    }
    b.box(GOLD, s*0.525, 1.644, 0.422, 0.107, 1.091, 0.052);
  }
  b.ring(BRONZE, 0, 1.618, 0.472, 0.348, 0.094);
  lit.ring(LIGHT, 0, 1.618, 0.55, 0.302, 0.024);
  lit.gem(core, 0, 1.618, 0.57, 0.228, 0.31, 0.177);
  if (mimic) {
    b.box(INK, 0, 2.386, 0, 1.31, 0.414, 0.817);
    b.box(OAK, 0, 2.72, -0.105, 1.51, 0.44, 0.99, -0.21);
    for (const x of [-0.56,0,0.56]) b.box(GOLD, x, 2.72, -0.105, 0.119, 0.476, 1.021, -0.21);
    for (let i = -3; i <= 3; i++) b.cyl(IVORY, i*0.182, 2.486, 0.416, 0.089, 0, 0.246, 5);
  } else b.gem(shell, 0, 2.506, 0, 0.595, 0.538, 0.538);
  for (const s of SIDES) lit.ball(core, s*0.211, mimic ? 2.791 : 2.529, mimic ? 0.421 : 0.41, 0.131, 0.046, 0.063, s*0.265);
}

// Scratch objects for the moving parts, so that no frame has to allocate anything.
const UP = new T.Vector3(0, 1, 0), DIR = new T.Vector3(), SPOT = new T.Vector3(), SIZE = new T.Vector3();
const TURN = new T.Quaternion(), POSE = new T.Matrix4(), TINT = new T.Color();
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const between = (a, b) => a + Math.random()*(b-a);
const ease = u => 1-(1-u)*(1-u)*(1-u);

// Limbs that bend are instances of one joint: a whole kraken costs two draw calls.
function limb(s, geo, count, paint, sss = null) {
  const mat = sss ? s.look.sss(sss) : s.look.skin('plain');
  const joints = new T.InstancedMesh(bakeVertexAO(geo, { min: 0.42, radialWeight: 0 }), mat, count); // dark where one joint slips into the next
  joints.instanceMatrix.setUsage(T.DynamicDrawUsage);
  joints.frustumCulled = false; joints.castShadow = !sss; joints.receiveShadow = true;
  for (let i = 0; i < count; i++) joints.setColorAt(i, TINT.set(paint(i)));
  s.body.add(joints); s.skins.push(mat);
  return joints;
}
function seat(joints, i, x, y, z, dx, dy, dz, w, h, d = w) {
  TURN.setFromUnitVectors(UP, DIR.set(dx, dy, dz));
  joints.setMatrixAt(i, POSE.compose(SPOT.set(x, y, z), TURN, SIZE.set(w, h, d)));
}

// An arm starts at (x, y, z), heads for `turn` and rolls up from `lean` by `curl`. Lean 0 is straight up, PI is down.
function tentacles(s, arms, n, skin, cup) {
  const hide = limb(s, new T.CylinderGeometry(0.84, 1, 1, 8), arms.length*n, i => skin[i%n%skin.length]);
  const cups = limb(s, new T.SphereGeometry(1, 7, 5), arms.length*n, () => cup);
  s.ticks.push(t => {
    for (let k = 0; k < arms.length; k++) {
      const arm = arms[k]; let x = arm.x, y = arm.y, z = arm.z;
      const sx = Math.sin(arm.turn), cz = Math.cos(arm.turn), ds = arm.long/n, side = Math.sign(arm.curl);
      for (let i = 0; i < n; i++) {
        const u = i/(n-1), sway = 0.34*(0.12+u)*Math.sin(1.7*t + 1.9*k - 3.4*u);
        const lean = arm.lean + arm.curl*u*Math.sqrt(u) + sway, out = Math.sin(lean), up = Math.cos(lean);
        const r = arm.thick*(1-0.86*u), dx = out*sx, dz = out*cz, mx = x+dx*ds/2, my = y+up*ds/2, mz = z+dz*ds/2;
        seat(hide, k*n+i, mx, my, mz, dx, up, dz, r, ds*1.32);
        const nx = up*sx*side, ny = -out*side, nz = up*cz*side;
        seat(cups, k*n+i, mx+nx*r*0.8, my+ny*r*0.8, mz+nz*r*0.8, nx, ny, nz, r*0.46, r*0.3);
        x += dx*ds; y += up*ds; z += dz*ds;
      }
    }
    hide.instanceMatrix.needsUpdate = cups.instanceMatrix.needsUpdate = true;
  });
}

function reefKraken(b, lit, s) {
  const hide = 0x12777f, dark = 0x0c4f5e, coral = 0xff7a5e;
  b.ball(hide, 0, 1.92, -0.1, 0.98, 1.02, 0.86);
  b.ball(hide, 0, 2.74, -0.38, 0.78, 0.86, 0.72);
  b.ball(dark, 0, 1.2, 0, 1.1, 0.52, 0.98);
  b.ball(INK, 0, 1.31, 0.72, 0.36, 0.27, 0.24);
  b.rod(IVORY, [0,1.47,0.86], [0,1.2,1.12], 0.15, 0.01, 5);
  b.rod(IVORY, [0,1.12,0.84], [0,1.3,1.03], 0.12, 0.01, 5);
  for (const x of SIDES) {
    b.ball(INK, x*0.42, 1.94, 0.62, 0.3, 0.25, 0.2, x*0.34);
    lit.ball(0xffd44a, x*0.42, 1.94, 0.72, 0.225, 0.165, 0.135, x*0.34);
    lit.ball(0xfff6c0, x*0.47, 2, 0.83, 0.07, 0.05, 0.04);
    b.box(INK, x*0.41, 1.94, 0.86, 0.05, 0.25, 0.03, 0, 0, x*0.2);
    b.rod(GOLD, [x*0.86,2.27,0.44], [x*0.12,2.02,0.88], 0.1, 0.075);
    // Reef horns: every branch forks once and ends in a lit polyp.
    for (let i = 0; i < 4; i++) {
      const foot = [x*(0.3+0.17*i), 3.24-0.34*i, -0.36+0.05*i], elbow = [x*(0.52+0.27*i), 3.72-0.32*i, -0.42];
      const tip = [x*(0.5+0.38*i), 4.12-0.37*i, -0.5], twig = [x*(0.9+0.29*i), 3.86-0.36*i, -0.28];
      b.rod(coral, foot, elbow, 0.13, 0.09); b.rod(coral, elbow, tip, 0.09, 0.035); b.rod(coral, elbow, twig, 0.07, 0.03);
      lit.ball(0xffe2a0, ...tip, 0.055); lit.ball(0xffe2a0, ...twig, 0.045);
    }
    b.gem(GOLD, x*0.98, 1.5, 0.26, 0.22, 0.32, 0.26, x*0.4);
  }
  for (let i = 0; i < 5; i++) b.gem(i%2 ? GOLD : dark, 0, 2.42+i*0.24, 0.6-i*0.13, 0.2-i*0.018, 0.19, 0.13);
  for (let i = 0; i < 15; i++) {
    const a = i*2.4, y = 1.5+0.115*i, r = 0.9-0.028*i;
    b.cyl(i%3 ? IVORY : 0xffb59a, r*Math.sin(a), y, -0.24+r*Math.cos(a)*(Math.cos(a) > 0.2 ? 0.55 : 0.9), 0.05, 0.1, 0.13, 6, HALF*Math.cos(a), 0, -HALF*Math.sin(a));
  }
  lit.gem(CYAN, 0, 2.36, 0.77, 0.13, 0.2, 0.09);
  tentacles(s, [
    { x: 0.55, y: 0.95, z: 0.5, turn: 0.78, lean: 1.75, curl: -3.3, long: 2.9, thick: 0.29 },
    { x: -0.55, y: 0.95, z: 0.5, turn: -0.78, lean: 1.75, curl: -3.3, long: 2.9, thick: 0.29 },
    { x: 0.85, y: 1, z: 0, turn: 1.62, lean: 1.45, curl: -3.7, long: 3.3, thick: 0.31 },
    { x: -0.85, y: 1, z: 0, turn: -1.62, lean: 1.45, curl: -3.7, long: 3.3, thick: 0.31 },
    { x: 0.6, y: 1.15, z: -0.55, turn: 2.2, lean: 0.95, curl: 3.1, long: 4, thick: 0.33 },
    { x: -0.6, y: 1.15, z: -0.55, turn: -2.2, lean: 0.95, curl: 3.1, long: 4, thick: 0.33 },
  ], 13, [hide, 0x0f6a75], 0xffa08a);
}

function trenchSerpent(b, lit, s) {
  const back = 0x4b2f8f, belly = 0xe8b25a, n = 30;
  // Tail, one and a half coils on the floor, then the neck. Read once: the frames only add the sway.
  const path = [[1.75,0.1,-0.35],[1.2,0.2,-0.98],[0.1,0.25,-1.16],[-0.98,0.27,-0.55],[-0.95,0.29,0.45],[0,0.3,0.95],[0.95,0.34,0.42],[0.8,0.52,-0.42],
    [0.05,0.88,-0.68],[-0.32,1.36,-0.5],[-0.22,1.85,-0.38],[0.02,2.24,-0.18],[0.02,2.44,0.2]];
  const rest = Array.from({ length: n+1 }, (_, i) => {
    const f = i/n*(path.length-1), j = Math.min(path.length-2, Math.floor(f)), t = f-j;
    const [p, q, r, o] = [path[Math.max(0, j-1)], path[j], path[j+1], path[Math.min(path.length-1, j+2)]];
    return q.map((_, k) => 0.5*(2*q[k]+(r[k]-p[k])*t+(2*p[k]-5*q[k]+4*r[k]-o[k])*t*t+(3*q[k]-p[k]-3*r[k]+o[k])*t*t*t));
  });
  const hide = limb(s, new T.CylinderGeometry(0.93, 1, 1, 10), n, i => (i%2 ? back : 0x5f3fae));
  const plates = limb(s, new T.SphereGeometry(1, 8, 5), n, () => belly);
  const fins = limb(s, new T.ConeGeometry(1, 1, 4), n, i => (i%2 ? 0xff6a7d : 0xff9a5c), 'fin');
  const head = group(s.body, 0, 0, 0), h = new Carving(), frill = new Carving(), glare = new Carving();
  h.ball(back, 0, 0.06, 0.05, 0.36, 0.29, 0.4);
  h.box(back, 0, 0.02, 0.5, 0.42, 0.2, 0.62, 0.1);
  h.box(0x36206b, 0, -0.22, 0.38, 0.36, 0.1, 0.68, 0.36);
  h.box(RED, 0, -0.12, 0.36, 0.28, 0.05, 0.5, 0.2);
  for (const x of SIDES) {
    glare.ball(0xffe04a, x*0.25, 0.15, 0.3, 0.085, 0.07, 0.1);
    h.rod(GOLD, [x*0.34,0.25,0.12], [x*0.13,0.17,0.64], 0.055, 0.03);
    h.rod(IVORY, [x*0.2,0.24,-0.06], [x*0.4,0.62,-0.42], 0.09, 0.05); h.rod(IVORY, [x*0.4,0.62,-0.42], [x*0.36,0.98,-0.5], 0.05, 0.005);
    for (let i = 0; i < 3; i++) h.rod(IVORY, [x*0.17,-0.06,0.76-i*0.17], [x*0.17,-0.26+i*0.03,0.79-i*0.17], 0.038, 0.004, 5);
    for (let i = 0; i < 3; i++) {
      const a = [x*0.3,0.1-i*0.13,-0.02], c = [x*(0.86-i*0.12),0.42-i*0.36,-0.32], d = [x*(0.72-i*0.1),0.14-i*0.3,-0.3];
      frill.face(i%2 ? 0xff9a5c : 0xff6a7d, a, c, d); h.rod(GOLD, a, c, 0.025, 0.01, 5);
    }
  }
  s.skins.push(...skinsOf(h.build(head, s.look, { min: 0.8 })), ...skinsOf(frill.build(head, s.look, { cell: 0, min: 0.8, sss: 'fin', castShadow: false }))); glare.build(head);
  s.halos.push(halo(head, s.look, 0, 0.16, 0.42, 0xffd23c, 1.5, 0.6));
  s.ticks.push(t => {
    let ax = 0, ay = 0, az = 0;
    for (let i = 0; i <= n; i++) {
      const u = i/n, lift = clamp((u-0.55)/0.45), wave = 1.3*t-5*u;
      const x = rest[i][0]+0.2*lift*Math.sin(wave)+0.05*(1-lift)*Math.sin(2.2*t+9*u), y = rest[i][1]+0.06*lift*Math.sin(2*wave), z = rest[i][2]+0.15*lift*Math.cos(0.8*wave);
      if (i) {
        let dx = x-ax, dy = y-ay, dz = z-az; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        const j = i-1, r = 0.33*Math.min(1, 0.16+u*3)*(1-0.24*lift), mx = (x+ax)/2, my = (y+ay)/2, mz = (z+az)/2;
        // The crest stays on the back: up on the coils, behind on the neck.
        const k = dy*0.74-dz*0.67; let nx = -dx*k, ny = 0.74-dy*k, nz = -0.67-dz*k; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
        seat(hide, j, mx, my, mz, dx, dy, dz, r, l*1.4);
        seat(plates, j, mx-nx*r*0.42, my-ny*r*0.42, mz-nz*r*0.42, dx, dy, dz, r*0.76, l*0.62);
        seat(fins, j, mx+nx*r*1.35, my+ny*r*1.35, mz+nz*r*1.35, nx, ny, nz, r*0.3, r*1.15);
      }
      ax = x; ay = y; az = z;
    }
    hide.instanceMatrix.needsUpdate = plates.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = true;
    head.position.set(ax, ay+0.07, az+0.1); head.rotation.set(0.12+0.06*Math.sin(1.9*t), 0.14*Math.sin(1.3*t-5), 0.05*Math.sin(1.1*t));
  });
}

function leviathanLord(b, lit, s) {
  const hide = 0x7a1836, scale = 0x4c1030, plate = 0xe9b64c;
  b.cyl(hide, 0, 0.62, -0.08, 0.72, 1.08, 1.26, 12); b.cyl(scale, 0, 1.5, -0.04, 0.8, 0.7, 0.66, 12);
  b.ball(hide, 0, 2.08, -0.06, 0.94, 0.66, 0.66); b.ball(scale, 0, 2.5, -0.1, 0.5, 0.44, 0.46);
  for (let i = 0; i < 6; i++) b.box(i%2 ? IVORY : 0xf2cf7e, 0, 0.24+i*0.255, 0.98-i*0.062-(i > 4 ? 0.03 : 0), 0.9-i*0.055, 0.215, 0.12, -0.24);
  for (const y of [0.1,0.95]) b.ring(plate, 0, y, -0.07, y < 0.5 ? 1.1 : 0.94, 0.075, HALF);
  b.gem(plate, 0, 2.06, 0.5, 0.62, 0.52, 0.2); b.ring(IVORY, 0, 2.06, 0.66, 0.29, 0.045); lit.gem(0xffd65a, 0, 2.06, 0.68, 0.2, 0.28, 0.15);
  // The head: long muzzle, hinged jaw, swept horns and the warden's crown.
  b.ball(hide, 0, 3.02, 0.12, 0.43, 0.37, 0.46); b.box(hide, 0, 2.95, 0.62, 0.46, 0.26, 0.62, 0.12); b.box(scale, 0, 2.7, 0.5, 0.4, 0.11, 0.66, 0.34);
  b.box(0xff9a3c, 0, 2.82, 0.5, 0.3, 0.05, 0.5, 0.22); b.cyl(plate, 0, 3.36, 0.02, 0.42, 0.36, 0.17, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i-3)*0.52; b.rod(plate, [0.39*Math.sin(a),3.4,0.02+0.39*Math.cos(a)], [0.47*Math.sin(a),i%2 ? 3.62 : 3.82,0.02+0.47*Math.cos(a)], 0.085, 0.008, 5);
  }
  lit.gem(CYAN, 0, 3.4, 0.43, 0.09, 0.13, 0.06);
  for (const x of SIDES) {
    lit.ball(0xffe45c, x*0.3, 3.06, 0.44, 0.105, 0.06, 0.09, x*0.35); b.rod(plate, [x*0.42,3.24,0.24], [x*0.15,3.1,0.78], 0.075, 0.04);
    b.rod(IVORY, [x*0.3,3.24,-0.1], [x*0.78,3.52,-0.42], 0.135, 0.1); b.rod(IVORY, [x*0.78,3.52,-0.42], [x*0.98,3.98,-0.38], 0.1, 0.055); b.rod(IVORY, [x*0.98,3.98,-0.38], [x*0.84,4.36,-0.16], 0.055, 0.004);
    for (let i = 0; i < 4; i++) b.rod(IVORY, [x*0.19,2.84,0.87-i*0.13], [x*0.2,2.67+i*0.015,0.89-i*0.13], 0.038, 0.004, 5);
    b.gem(plate, x*0.98, 2.38, -0.06, 0.5, 0.36, 0.48, x*0.24); b.gem(scale, x*0.96, 2.2, -0.04, 0.44, 0.34, 0.44);
    for (let i = 0; i < 3; i++) b.rod(IVORY, [x*(0.8+i*0.2),2.62-i*0.09,-0.1], [x*(0.94+i*0.3),3.08-i*0.18,-0.22], 0.1, 0.006, 5);
    const hand = x < 0 ? [-1.24,1.42,0.72] : [1.3,1.3,0.62];
    b.rod(hide, [x*0.98,2.14,0], [x*1.3,1.62,0.14], 0.26, 0.19); b.rod(scale, [x*1.3,1.62,0.14], hand, 0.2, 0.15); b.ring(plate, x*1.29, 1.55, 0.32, 0.21, 0.05, 0.5);
    b.ball(hide, ...hand, 0.19);
    for (let i = -1; i <= 1; i++) b.rod(IVORY, [hand[0]+i*0.11,hand[1]-0.03,hand[2]+0.12], [hand[0]+i*0.17,hand[1]-0.23,hand[2]+0.34], 0.055, 0.004, 5);
    // Wings are translucent SSS fins on gold PBR bones; each one beats on its own hinge.
    const wing = group(s.body, x*0.46, 2.3, -0.5), w = new Carving(), fin = new Carving('cloth'), root = [0,0,0], elbow = [x*0.66,0.98,-0.3];
    const tips = [[x*1.55,1.62,-0.46],[x*1.94,0.72,-0.5],[x*1.74,-0.2,-0.44],[x*1.05,-0.86,-0.3],[x*0.1,-0.8,-0.08]];
    w.rod(plate, root, elbow, 0.1, 0.075);
    tips.forEach((tip, i) => {
      if (i < 4) w.rod(plate, i < 3 ? elbow : root, tip, 0.06, 0.012);
      const next = tips[i+1]; if (next) fin.face(i%2 ? 0xc2314a : 0x9d2147, i < 3 ? elbow : root, tip, [(tip[0]+next[0])/2*0.9,(tip[1]+next[1])/2+0.06,(tip[2]+next[2])/2], next);
    });
    fin.face(0x9d2147, root, elbow, tips[3]);
    s.skins.push(...skinsOf(w.build(wing, s.look, { cell: 0, min: 0.72 })), ...skinsOf(fin.build(wing, s.look, { cell: 0, min: 0.72, sss: 'wing', castShadow: false })));
    s.ticks.push(t => { wing.rotation.y = x*(0.12+0.13*Math.sin(1.5*t)); wing.rotation.z = x*0.07*Math.sin(1.5*t+0.7); });
  }
  // The sceptre is a vault key as tall as its keeper.
  b.rod(plate, [-1.24,0.06,0.72], [-1.24,3.02,0.72], 0.055); b.ring(plate, -1.24, 3.3, 0.72, 0.29, 0.065); lit.gem(CYAN, -1.24, 3.3, 0.72, 0.15, 0.21, 0.15);
  for (const y of [0.24,0.52]) b.box(plate, -1.42, y, 0.72, 0.34, 0.13, 0.08);
  tentacles(s, [
    { x: 0.6, y: 0.42, z: -0.5, turn: 1.9, lean: 1.7, curl: -3.6, long: 3.1, thick: 0.31 }, { x: -0.6, y: 0.42, z: -0.5, turn: -1.9, lean: 1.7, curl: -3.6, long: 3.1, thick: 0.31 },
    { x: 0.62, y: 0.36, z: 0.4, turn: 0.95, lean: 1.72, curl: -3, long: 2, thick: 0.24 }, { x: -0.62, y: 0.36, z: 0.4, turn: -0.95, lean: 1.72, curl: -3, long: 2, thick: 0.24 },
  ], 12, [hide, scale], 0xf2cf7e);
}

// What tells the three cloaked spirits apart: the phantom reads, the wraith reaps, the siren sings.
function relicsOf(id, s) {
  const pivot = group(s.body, 0, 0, 0), b = new Carving(), lit = new Carving();
  if (id === 'phantom') {
    for (const x of SIDES) {
      b.box(0x6b2742, x*0.33, 0, 0, 0.66, 0.05, 0.84, 0, 0, x*0.3); b.box(IVORY, x*0.31, 0.06, 0, 0.58, 0.07, 0.75, 0, 0, x*0.24);
      for (let i = 0; i < 4; i++) lit.box(CYAN, x*0.31, 0.112, -0.23+i*0.15, i%2 ? 0.3 : 0.42, 0.014, 0.036, 0, 0, x*0.24);
      for (let i = 0; i < 4; i++) b.rod(IVORY, [x*(0.12+i*0.16),0.05+i*0.04,0.41], [x*(0.12+i*0.16),0.13+i*0.04,0.57], 0.05, 0.004, 5);
    }
    s.ticks.push(t => { pivot.position.set(0, 1.2+0.07*Math.sin(2.3*t), 0.86); pivot.rotation.set(0.62+0.05*Math.sin(1.4*t), 0, 0.05*Math.sin(1.9*t)); });
  } else if (id === 'wraith') {
    b.rod(OAK, [-0.98,0.12,0.5], [-0.98,2.95,0.38], 0.05); b.ring(GOLD, -0.98, 2.66, 0.39, 0.09, 0.035, HALF);
    for (let i = 0; i < 6; i++) {
      const p = u => [-0.98+1.24*u, 2.95+0.34*Math.sin(2.7*u)-0.46*u*u, 0.42], q = u => [-0.98+1.24*u, 2.95+0.34*Math.sin(2.7*u)-0.46*u*u-0.27*(1-u), 0.42];
      b.face(0xb9c6ee, p(i/6), p((i+1)/6), q((i+1)/6), q(i/6)); lit.rod(CYAN, q(i/6), q((i+1)/6), 0.02, 0.015, 4);
    }
    // Torn lines of text circle the hood.
    const ring = group(s.body, 0, 1.36, 0), torn = new Carving();
    for (let i = 0; i < 9; i++) { const a = i*TAU/9; torn.box(i%3 ? 0xffd98c : CYAN, 1.12*Math.sin(a), 0.2*Math.sin(3*a), 1.12*Math.cos(a), 0.2+0.09*(i%3), 0.055, 0.02, 0, a, 0.2*Math.sin(5*a)); }
    torn.build(ring);
    s.ticks.push(t => { ring.rotation.y = 0.75*t; pivot.rotation.z = 0.05*Math.sin(1.6*t); });
  } else {
    for (const x of SIDES) {
      b.rod(GOLD, [x*0.05,0.72,0.74], [x*0.36,1.02,0.76], 0.055, 0.045); b.rod(GOLD, [x*0.36,1.02,0.76], [x*0.3,1.56,0.72], 0.045, 0.04);
      b.ball(GOLD, x*0.3, 1.6, 0.72, 0.075);
      for (let i = 0; i < 2; i++) lit.rod(LIGHT, [x*(0.06+i*0.11),0.86+i*0.06,0.75], [x*(0.06+i*0.11),1.42,0.74], 0.012, 0.012, 4);
    }
    b.rod(GOLD, [-0.33,1.43,0.74], [0.33,1.43,0.74], 0.034);
    for (let i = 0; i < 5; i++) b.gem(i%2 ? 0xff8f84 : 0xffc2a4, (i-2)*0.17, 2.72-Math.abs(i-2)*0.09, 0.27, 0.075, 0.2, 0.07, (2-i)*0.24);
    s.ticks.push(t => { pivot.position.y = 0.04*Math.sin(2.1*t+1); });
  }
  if (!b.empty) s.skins.push(...skinsOf(b.build(pivot, s.look, { cell: 0.07, min: 0.8 })));
  if (!lit.empty) lit.build(pivot);
}

function treasureChest(b, lit, s) {
  b.cyl(0x26364f, 0, 0.12, 0, 1.24, 1.36, 0.26, 10); b.ring(GOLD, 0, 0.26, 0, 1.24, 0.04, HALF);
  b.box(OAK, 0, 0.62, 0, 1.6, 0.7, 1.02); b.box(0x5f2b1c, 0, 0.93, 0, 1.44, 0.1, 0.86);
  for (const x of [-0.66,0,0.66]) b.box(GOLD, x, 0.62, 0, 0.15, 0.74, 1.08);
  for (const y of [0.3,0.93]) b.box(BRONZE, 0, y, 0, 1.66, 0.09, 1.07);
  b.gem(LIGHT, 0, 0.78, 0.57, 0.17, 0.21, 0.07); b.box(INK, 0, 0.76, 0.635, 0.045, 0.12, 0.02);
  // The hoard: coins that lie as they fell, then the stones.
  for (let i = 0; i < 46; i++) {
    const a = i*2.4, r = 0.092*Math.sqrt(i), out = i > 37;
    b.cyl(i%3 ? GOLD : LIGHT, out ? (i%2 ? 1 : -1)*(0.5+0.07*(i-37)) : r*Math.sin(a)*1.02, out ? 0.29 : 1.2-r*0.38, out ? 0.72+0.03*(i%4) : r*Math.cos(a)*0.56, 0.1, 0.1, 0.03, 9, 0.4*Math.sin(3*a), 0, 0.4*Math.cos(2*a));
  }
  [[-0.42,1.16,0.2,0xff4f6d],[0.38,1.18,0.16,CYAN],[0.03,1.3,0.12,0x7dffb0],[0.7,0.35,0.86,0xc79bff],[-0.82,0.35,0.74,CYAN]].forEach(([x,y,z,c], i) => lit.gem(c, x, y, z, 0.105, 0.14, 0.105, i));
  const hinge = group(s.body, 0, 0.98, -0.5), lid = new Carving();
  lid.cyl(OAK, 0, 0.02, 0.5, 0.51, 0.51, 1.6, 14, 0, 0, HALF);
  for (const x of [-0.66,0,0.66]) lid.cyl(GOLD, x, 0.02, 0.5, 0.545, 0.545, 0.15, 14, 0, 0, HALF);
  s.skins.push(...skinsOf(lid.build(hinge, s.look, { min: 0.62 })));
  s.halos.push(halo(s.root, s.look, 0, 1.4, 0.1, 0xffc244, 4.4, 0.85)); glow(s.root, 0, 0.06, 0.2, 5, 4, 0xffb13d, 0.4, true);
  s.ticks.push(t => { hinge.rotation.x = -1.16+0.03*Math.sin(1.3*t); });
}

function campfireRest(b, lit, s) {
  for (let i = 0; i < 11; i++) { const a = i*TAU/11; b.gem(i%2 ? 0x55657f : 0x3d4a63, 0.72*Math.sin(a), 0.13, 0.72*Math.cos(a), 0.23, 0.19, 0.2, a); }
  for (let i = 0; i < 6; i++) { const a = i*TAU/6+0.2; b.rod(i%2 ? OAK : 0x5f2b1c, [0.6*Math.sin(a),0.1,0.6*Math.cos(a)], [-0.05*Math.sin(a),0.62,-0.05*Math.cos(a)], 0.095, 0.075); }
  for (let i = 0; i < 9; i++) lit.gem(i%2 ? 0xff7a22 : 0xffc04a, 0.36*Math.sin(2.4*i)*Math.sqrt(i/9), 0.12, 0.36*Math.cos(2.4*i)*Math.sqrt(i/9), 0.075);
  // Tripod and pot, a driftwood seat, a bedroll and a lantern for the watch.
  const top = [0,2.06,-0.02];
  for (const p of [[-0.98,0,-0.55],[0.98,0,-0.55],[0,0,0.98]]) b.rod(OAK, p, top, 0.05, 0.04);
  b.rod(BRONZE, top, [0,1.62,-0.02], 0.018); b.ball(NAVY, 0, 1.38, -0.02, 0.29, 0.24, 0.29); b.ring(BRONZE, 0, 1.51, -0.02, 0.25, 0.035, HALF);
  b.cyl(OAK, 1.5, 0.24, 0.24, 0.24, 0.27, 1.5, 9, HALF, 0, 0.3); b.cyl(0xd3a26c, 1.74, 0.24, 0.98, 0.2, 0.2, 0.03, 9, HALF, 0, 0.3);
  b.box(RED, -1.42, 0.09, -0.35, 0.72, 0.13, 1.5, 0, 0.3); b.cyl(IVORY, -1.65, 0.24, -1.02, 0.17, 0.17, 0.74, 9, 0, 0.3, HALF);
  const glass = new Carving();
  b.rod(OAK, [1.42,0,-0.86], [1.42,1.72,-0.86], 0.05); b.rod(OAK, [1.42,1.66,-0.86], [1.02,1.66,-0.76], 0.035); lantern(b, lit, glass, 1.03, 1.38, -0.76, 0.14);
  glass.build(s.body, s.look, { cell: 0, min: 0.85, sss: 'glass', castShadow: false });
  s.flames.push(flame(s.body, s.look, 0, 0.18, 0, 1.75, [glow(s.root, 0, 0.06, 0.3, 6.6, 5.4, 0xff7a26, 0.74, true), glow(s.root, 0, 1.2, 0.2, 5.2, 4.6, 0xff8b33, 0.3)]));
  s.halos.push(halo(s.body, s.look, 1.03, 1.38, -0.76, 0xffb443, 1.5, 0.75, 2));
}

function merchantStall(b, lit, s) {
  const cloak = 0x2d5d6b, glass = new Carving(), awning = new Carving('cloth');
  b.box(OAK, 0, 0.5, 0.42, 2.5, 0.86, 0.74); b.box(0xa85a35, 0, 0.98, 0.42, 2.72, 0.12, 0.92); b.box(GOLD, 0, 0.9, 0.86, 2.74, 0.05, 0.05);
  for (let i = -2; i <= 2; i++) b.box(i%2 ? 0x5f2b1c : BRONZE, i*0.5, 0.5, 0.81, 0.42, 0.7, 0.03);
  b.gem(GOLD, 0, 0.52, 0.84, 0.17, 0.22, 0.05);
  for (const x of SIDES) { for (const z of [0.72,-0.62]) b.rod(OAK, [x*1.26,0,z], [x*1.26,z > 0 ? 2.42 : 2.86,z], 0.06); b.ball(GOLD, x*1.26, 2.5, 0.78, 0.08); lantern(b, lit, glass, x*1.12, 2.06, 0.92, 0.135); s.halos.push(halo(s.body, s.look, x*1.12, 2.06, 0.92, 0xffb443, 1.8, 0.8, x)); b.rod(BRONZE, [x*1.12,2.44,0.92], [x*1.12,2.26,0.92], 0.015); }
  // The awning: seven backlit sailcloth stripes with a scalloped hem.
  for (let i = 0; i < 7; i++) {
    const l = -1.5+i*3/7, r = l+3/7, m = (l+r)/2, c = i%2 ? IVORY : RED;
    awning.face(c, [l,2.94,-0.78], [r,2.94,-0.78], [r,2.44,1.06], [l,2.44,1.06]); awning.face(c, [l,2.44,1.06], [r,2.44,1.06], [r-0.06,2.24,1.1], [l+0.06,2.24,1.1]); awning.face(c, [l+0.06,2.24,1.1], [r-0.06,2.24,1.1], [m,2.13,1.11]);
  }
  glass.build(s.body, s.look, { cell: 0, min: 0.85, sss: 'glass', castShadow: false });
  awning.build(s.body, s.look, { cell: 0, min: 0.76, sss: 'awning' });
  // The keeper of the shop: hood, brass spectacles and a white beard.
  b.cyl(cloak, 0, 1.18, -0.26, 0.3, 0.5, 1.2); b.ball(cloak, 0, 1.94, -0.3, 0.36, 0.42, 0.36); b.ball(0xc98a5e, 0, 1.9, -0.13, 0.26, 0.28, 0.23); b.gem(0xb87650, 0, 1.87, 0.12, 0.05, 0.07, 0.07);
  b.gem(IVORY, 0, 1.64, 0.02, 0.2, 0.28, 0.13); b.rod(cloak, [0,2.28,-0.36], [0.1,2.5,-0.62], 0.14, 0.02);
  for (const x of SIDES) { b.ring(GOLD, x*0.105, 1.95, 0.115, 0.075, 0.014); lit.ball(0xfff0b0, x*0.105, 1.95, 0.1, 0.035); b.rod(cloak, [x*0.3,1.6,-0.24], [x*0.5,1.14,0.24], 0.15, 0.13); b.ball(0xc98a5e, x*0.5, 1.12, 0.32, 0.09); }
  // On the counter: tonics, a balance and a globe.
  [[-1.08,0x5ee6a8],[-0.86,0xff6278],[-0.64,0x7ef6ff]].forEach(([x,c]) => { lit.ball(c, x, 1.16, 0.5, 0.095, 0.115, 0.095); b.cyl(IVORY, x, 1.31, 0.5, 0.035, 0.045, 0.1, 7); b.cyl(OAK, x, 1.38, 0.5, 0.042, 0.036, 0.06, 7); });
  b.rod(GOLD, [0.02,1.04,0.64], [0.02,1.56,0.64], 0.03); b.cyl(GOLD, 0.02, 1.06, 0.64, 0.1, 0.16, 0.05); b.rod(GOLD, [-0.24,1.5,0.64], [0.28,1.56,0.64], 0.02);
  for (const [x,y] of [[-0.24,1.27],[0.28,1.33]]) { b.cyl(LIGHT, x, y, 0.64, 0.12, 0.05, 0.05, 10); b.rod(BRONZE, [x,y,0.64], [x,y+0.23,0.64], 0.009); }
  b.cyl(BRONZE, 0.86, 1.08, 0.5, 0.06, 0.14, 0.08); b.ball(0x2f78b0, 0.86, 1.3, 0.5, 0.18); b.ring(GOLD, 0.86, 1.3, 0.5, 0.215, 0.018, 0, 0.5, 0.35); b.gem(0x5fcf80, 0.9, 1.35, 0.6, 0.1, 0.09, 0.09);
  glow(s.root, 0, 1.75, 0.9, 5, 3.8, 0xffb84a, 0.34); glow(s.root, 0, 0.06, 0.9, 5, 3.6, 0xffa03a, 0.38, true);
}

const SPIRITS = ['siren', 'phantom', 'wraith'], CREWS = ['reaver', 'corsair', 'mist_admiral'], GIANTS = ['mimic', 'golem', 'warden_elite'];
const PLACES = { treasure: treasureChest, campfire: campfireRest, merchant: merchantStall };

// Whoever or whatever stands on the right. `root` keeps its place, `body` breathes, lunges and is thrown back.
// `at` [x, y, z, size, power] lists what glows on it: a core, a pair of eyes, a charged gem.
const EMBERS = {
  siren: [[0, 1.64, 0.55, 1.5, 0.7], [0, 2.29, 0.5, 1.1, 0.5]], phantom: [[0, 1.64, 0.55, 1.3, 0.6], [0, 2.29, 0.5, 1.2, 0.6]], wraith: [[0, 1.64, 0.55, 1.5, 0.7], [0, 2.29, 0.5, 1.1, 0.5]],
  mimic: [[0, 1.62, 0.66, 1.9, 0.8], [0, 2.79, 0.46, 1.3, 0.5]], golem: [[0, 1.62, 0.66, 1.9, 0.8], [0, 2.53, 0.46, 1.2, 0.5]], warden_elite: [[0, 1.62, 0.66, 2, 0.85, 0xff6f92], [0, 2.53, 0.46, 1.2, 0.55, 0xff6f92]],
  reaver: [[0, 1.68, 0.5, 0.9, 0.6, 0xffa42c], [-0.17, 2.14, 0.4, 0.8, 0.65, 0xffa42c]], corsair: [[0, 1.68, 0.5, 0.9, 0.6], [0, 2.14, 0.4, 1.2, 0.6]],
  mist_admiral: [[0, 1.68, 0.5, 1.1, 0.7], [0, 2.14, 0.4, 1.3, 0.65], [0.91, 1.32, 1, 1.2, 0.75], [-0.91, 1.32, 1, 1.2, 0.75]],
  reef_kraken: [[0, 2.36, 0.85, 1.3, 0.7], [0.42, 1.94, 0.86, 1.3, 0.7, 0xffc93c], [-0.42, 1.94, 0.86, 1.3, 0.7, 0xffc93c]],
  leviathan_lord: [[0, 2.06, 0.8, 2.1, 0.85, 0xffc93c], [-1.24, 3.3, 0.72, 1.5, 0.75], [0, 3.06, 0.5, 1.4, 0.55, 0xffd23c]],
};
// Radius and darkness of the seat, by what stands on it. Everybody else takes 1.35.
const SEATS = { mimic: 1.75, golem: 1.75, warden_elite: 1.75, serpent: 2.35, reef_kraken: 3, mist_admiral: 2, leviathan_lord: 2.7, treasure: 2, campfire: 1.9, merchant: 2.4 };

function buildSubject(parent, look, roomType, id, boss) {
  const root = group(parent, 0, 0, 0), body = group(root, 0, 0, 0), b = new Carving(), lit = new Carving();
  const place = PLACES[roomType], s = { root, body, look, skins: [], flames: [], ticks: [], rings: [], halos: [], aura: null, seat: null, foe: !place, boss, grow: 1, float: 0, aim: 1.6 };
  s.seat = seatShadow(root, look, 0, 0.056, 0, SEATS[id] || (boss ? 2.4 : 1.35), 0.82, 0.86); // above the brass rings of the floor
  if (place) place(b, lit, s);
  else {
    if (SPIRITS.includes(id)) { s.float = 0.16; spectre(b, lit, s, id); relicsOf(id, s); }
    else if (GIANTS.includes(id)) colossus(b, lit, id);
    else if (id === 'serpent') trenchSerpent(b, lit, s);
    else if (id === 'reef_kraken') { s.float = -0.52; reefKraken(b, lit, s); }
    else if (id === 'leviathan_lord') leviathanLord(b, lit, s);
    else buccaneer(b, lit, CREWS.includes(id) ? id : 'reaver');
    if (boss) {
      // Horns and wings stay under the strip at the top; the admiral is a man, so he is the one who grows.
      s.grow = id === 'mist_admiral' ? 1.16 : id === 'reef_kraken' ? 0.94 : 0.84; s.aim = 1.8; s.rings = spellRings(body, id === 'mist_admiral' ? 1.42 : 1.72, id === 'mist_admiral' ? 1.25 : 1.05, id === 'leviathan_lord');
      s.aura = glow(root, 0, 1.9, -1.15, 7.4, 6.6, 0xb14dff, 0);
    }
  }
  if (!b.empty) s.skins.push(...skinsOf(b.build(body, look, { height: place ? 1.2 : 1.9 })));
  if (!lit.empty) lit.build(body);
  if (!place) (EMBERS[id] || (id === 'serpent' ? [] : EMBERS.reaver)).forEach(([x, y, z, size, power, color = 0x4fe8ff], i) => s.halos.push(halo(body, look, x, y, z, color, size, power, 1.7*i)));
  return s;
}

// ---------- the effects: every pool is made once and used again ----------
const HOT = { gold: new T.Color(0xffc247), light: new T.Color(0xfff0bd), cyan: new T.Color(0x59eaff), red: new T.Color(0xff4a3d), violet: new T.Color(0xc06bff), ember: new T.Color(0xff8a2e) };

function sparkPool(scene, count) {
  const at = new T.BufferAttribute(new Float32Array(count*3), 3), tint = new T.BufferAttribute(new Float32Array(count*3), 3), power = new T.BufferAttribute(new Float32Array(count), 1);
  const speed = new Float32Array(count*3), life = new Float32Array(count), span = new Float32Array(count), big = new Float32Array(count), fall = new Float32Array(count);
  const geo = new T.BufferGeometry();
  for (const [name, a] of [['position', at], ['tint', tint], ['power', power]]) { a.setUsage(T.DynamicDrawUsage); geo.setAttribute(name, a); }
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { lens: { value: 900 } },
    vertexShader: `attribute vec3 tint; attribute float power; uniform float lens; varying vec3 c;
      void main() { c = tint*min(power*9.0,1.0); vec4 eye = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*eye; gl_PointSize = power*lens/max(-eye.z,0.1); }`,
    fragmentShader: `varying vec3 c;
      void main() {
        float d = 1.0-min(length(2.0*gl_PointCoord-1.0),1.0);
        gl_FragColor = vec4(c+vec3(0.6)*d*d*d, d*d*1.7);
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat); points.frustumCulled = false; points.visible = false; scene.add(points);
  let next = 0;
  return {
    lens: mat.uniforms.lens,
    emit(x, y, z, vx, vy, vz, color, size, seconds, drop) {
      const i = next; next = (next+1)%count;
      at.setXYZ(i, x, y, z); tint.setXYZ(i, color.r, color.g, color.b); speed[3*i] = vx; speed[3*i+1] = vy; speed[3*i+2] = vz;
      life[i] = span[i] = seconds; big[i] = size; fall[i] = drop; power.setX(i, size); points.visible = true;
    },
    update(dt) {
      if (!points.visible) return;
      const drag = Math.exp(-1.9*dt); let any = false;
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt; any = any || life[i] > 0;
        const j = 3*i; speed[j] *= drag; speed[j+1] = speed[j+1]*drag-fall[i]*dt; speed[j+2] *= drag;
        at.setXYZ(i, at.getX(i)+speed[j]*dt, Math.max(0.03, at.getY(i)+speed[j+1]*dt), at.getZ(i)+speed[j+2]*dt);
        power.setX(i, big[i]*Math.sqrt(Math.max(0, life[i]/span[i])));
      }
      at.needsUpdate = tint.needsUpdate = power.needsUpdate = true; points.visible = any;
    },
    clear() { life.fill(0); power.array.fill(0); power.needsUpdate = true; points.visible = false; },
  };
}

// The golden pieces of a fallen enemy. They start on its own surface, in its own colours.
function shardPool(scene, count, look) {
  const mat = createPbrMaterial(T, look.maps, 'brass', {
    map: null, metalness: 0.78, roughness: 0.36, envMapIntensity: 1.4, flatShading: true, emissive: 0x6b4312, emissiveIntensity: 0.85,
  });
  const pieces = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), mat, count);
  pieces.instanceMatrix.setUsage(T.DynamicDrawUsage); pieces.frustumCulled = false; pieces.visible = false;
  for (let i = 0; i < count; i++) pieces.setColorAt(i, HOT.gold);
  scene.add(pieces);
  const part = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 0, life: 0, span: 1 }));
  const from = new T.Vector3(), edge = new T.Vector3(), side = new T.Vector3(), lean = new T.Euler();
  return {
    shatter(subject, cx, cy, cz) {
      const sources = []; subject.body.updateWorldMatrix(true, true); subject.body.traverse(o => { if (o.isMesh && o.geometry.attributes.position.count > 60 || o.isInstancedMesh) sources.push(o); });
      part.forEach((p, i) => {
        const o = sources[i%sources.length], c = o.geometry.attributes.color;
        if (o.isInstancedMesh) { const k = Math.floor(Math.random()*o.count); o.getMatrixAt(k, POSE); from.setFromMatrixPosition(POSE); o.getColorAt(k, TINT); }
        else { // the largest of six random faces: small carved details would otherwise take all the pieces
          const at = o.geometry.attributes.position, idx = o.geometry.index; let best = 0, area = -1;
          for (let t = 0; t < 6; t++) {
            const k = 3*Math.floor(Math.random()*idx.count/3), a = idx.getX(k);
            const size = edge.fromBufferAttribute(at, idx.getX(k+1)).sub(from.fromBufferAttribute(at, a)).cross(side.fromBufferAttribute(at, idx.getX(k+2)).sub(from)).lengthSq();
            if (size > area) { area = size; best = a; }
          }
          from.fromBufferAttribute(at, best); if (c) TINT.setRGB(c.getX(best), c.getY(best), c.getZ(best));
        }
        from.applyMatrix4(o.matrixWorld);
        const out = between(1.1, 2.7); p.x = from.x; p.y = from.y; p.z = from.z;
        p.vx = (from.x-cx)*out+between(-0.7, 0.7); p.vy = (from.y-cy)*out*0.7+between(0.6, 2.4); p.vz = (from.z-cz)*out+between(-0.4, 1);
        p.spin = between(-7, 7); p.size = between(0.06, subject.boss ? 0.23 : 0.18); p.life = p.span = between(0.8, 1.5);
        pieces.setColorAt(i, TINT.lerp(HOT.gold, 0.45));
      });
      pieces.instanceColor.needsUpdate = true; pieces.visible = true; this.update(0);
    },
    update(dt) {
      if (!pieces.visible) return;
      let any = false; const drag = Math.exp(-2.1*dt);
      for (let i = 0; i < count; i++) {
        const p = part[i]; p.life -= dt; any = any || p.life > 0;
        p.vx *= drag; p.vz *= drag; p.vy = p.vy*drag+2.9*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; // they rise: treasure, not rubble
        const left = Math.max(0, p.life/p.span), size = p.size*Math.min(1, 2.2*left), a = p.spin*(p.span-p.life);
        TURN.setFromEuler(lean.set(a, 1.3*a, i)); pieces.setMatrixAt(i, POSE.compose(SPOT.set(p.x, p.y, p.z), TURN, SIZE.set(size*0.6, size*1.5, size*0.8)));
      }
      pieces.instanceMatrix.needsUpdate = true; pieces.visible = any;
    },
    clear() { pieces.visible = false; },
  };
}

// A crescent of light. Under additive blending black is clear, so the colours alone taper it.
function crescent() {
  const n = 24, xyz = [], rgb = [], index = [];
  for (let i = 0; i <= n; i++) {
    const a = (i/n-0.5)*2.5, k = Math.cos(a*PI/2.5), s = Math.sin(a), c = Math.cos(a);
    for (const [r, v] of [[1, 0.1], [1-0.1*k, 1], [1-0.24*k, 0.42], [1-0.62*k, 0]]) { xyz.push(r*c-0.55, r*s, 0); rgb.push(v*k, v*k, v*k); }
    if (i) for (let j = 0; j < 3; j++) { const p = 4*i+j, q = p-4; index.push(q, p, q+1, p, p+1, q+1); }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3)); geo.setIndex(index);
  return geo;
}

function shieldDome(scene) {
  const root = group(scene, 0, 0, 0), b = new Carving();
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { level: { value: 0 }, flare: { value: 0 }, time: { value: 0 }, cool: { value: HOT.cyan }, warm: { value: HOT.gold } },
    vertexShader: `varying vec3 n, eye, p;
      void main() { p = position; vec4 e = modelViewMatrix*vec4(position,1.0); eye = -e.xyz; n = normalMatrix*normal; gl_Position = projectionMatrix*e; }`,
    fragmentShader: `varying vec3 n, eye, p; uniform float level, flare, time; uniform vec3 cool, warm;
      void main() {
        float rim = pow(1.0-abs(dot(normalize(n),normalize(eye))),2.3);
        float a = atan(p.z,p.x)*8.0, h = p.y*9.0;
        float lattice = smoothstep(0.93,1.0,max(abs(sin(a+h)),abs(sin(a-h))))*(1.0-abs(p.y)*0.75);
        float sweep = exp(-18.0*abs(p.y-(fract(time*0.32)*2.6-1.3)));
        vec3 c = mix(cool, warm, clamp(lattice*0.75+smoothstep(0.75,1.0,rim)*0.55+flare*0.35, 0.0, 1.0));
        gl_FragColor = vec4(c*(1.0+0.2*flare), level*(rim*(0.7+0.25*flare)+lattice*(0.17+0.26*flare)+sweep*0.16+0.035+flare*0.06));
        #include <colorspace_fragment>
      }`,
  });
  const dome = mesh(root, new T.SphereGeometry(1, 40, 26), mat, 0, 1.24, 0); dome.scale.setScalar(1.5); dome.renderOrder = 4;
  const crown = group(root, 0, 0.07, 0); b.ring(GOLD, 0, 0, 0, 1.4, 0.032, HALF); b.ring(CYAN, 0, 0, 0, 1.28, 0.016, HALF);
  for (let i = 0; i < 8; i++) { const a = i*PI/4; b.gem(i%2 ? GOLD : CYAN, 1.4*Math.sin(a), 0.03, 1.4*Math.cos(a), 0.075, 0.15, 0.075); }
  b.build(crown); root.visible = false;
  return { root, crown, uniforms: mat.uniforms };
}

// A veil over the lens for impact, lightning and fury. `edge` keeps the light on the border, away from the words.
function lensVeil(scene) {
  const mat = new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { tint: { value: new T.Color() }, strength: { value: 0 }, edge: { value: 1 } },
    vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = vec4(position.xy,0.0,1.0); }',
    fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float strength, edge;
      void main() { gl_FragColor = vec4(tint, strength*mix(1.0, smoothstep(0.45,1.45,length(v)), edge));
        #include <colorspace_fragment>
      }`,
  });
  const quad = mesh(scene, new T.PlaneGeometry(2, 2), mat, 0, 0, 0); quad.frustumCulled = false; quad.renderOrder = 99; quad.visible = false;
  return { quad, uniforms: mat.uniforms };
}

function motes(scene) {
  const xyz = Array.from({ length: 210 }, (_, i) => (i%3 === 0 ? between(-8, 8) : i%3 === 1 ? between(0, 6) : between(-6, 4)));
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, lens: { value: 900 }, tint: { value: new T.Color() } },
    vertexShader: `uniform float time, lens; varying float glint;
      void main() {
        vec3 p = position; float seed = position.x*7.3+position.z*3.1;
        p.y = mod(position.y+time*0.16, 6.0); p.x += 0.35*sin(time*0.4+seed); p.z += 0.3*cos(time*0.33+seed);
        glint = (0.35+0.65*abs(sin(time*0.9+seed)))*smoothstep(0.0,0.8,p.y)*smoothstep(6.0,4.6,p.y);
        vec4 e = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*e; gl_PointSize = 0.062*lens/max(-e.z,0.1);
      }`,
    fragmentShader: `uniform vec3 tint; varying float glint;
      void main() { float d = 1.0-min(length(2.0*gl_PointCoord-1.0),1.0); gl_FragColor = vec4(tint, d*d*glint*0.8);
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat); points.frustumCulled = false; scene.add(points);
  return mat.uniforms;
}

// One jagged stroke of lightning behind the arches, struck when a boss turns.
function stormBolt(scene) {
  const b = new Carving(); let x = 0.4, y = 7.6;
  while (y > 0.2) {
    const nx = clamp(x+between(-0.62, 0.62), -1.2, 1.2), ny = y-between(0.5, 0.95);
    b.rod(0xffffff, [x,y,0], [nx,ny,0], 0.055, 0.04, 5); b.rod(0x6a2fb0, [x,y,-0.03], [nx,ny,-0.03], 0.17, 0.13, 5);
    if (Math.random() < 0.45) b.rod(0xc9a0ff, [nx,ny,0], [nx+between(-1.3, 1.3),ny-between(0.5, 1.1),0], 0.035, 0.004, 4);
    x = nx; y = ny;
  }
  const bolt = b.build(scene), m = bolt.material;
  m.transparent = true; m.blending = T.AdditiveBlending; m.depthWrite = false; m.fog = false; bolt.position.z = -4.3; bolt.visible = false;
  return bolt;
}

// A push that springs back, for recoil, and a stroke that goes out fast and comes home slowly, for lunges.
const spring = () => ({ x: 0, v: 0 });
function settle(s, dt) { s.v += (-150*s.x-17*s.v)*dt; s.x += s.v*dt; }
const RISE = 0.11, HOME = 0.3;
const reach = t => (t < 0 || t >= RISE+HOME ? 0 : t < RISE ? 1-(1-t/RISE)**2 : 0.5+0.5*Math.cos(PI*(t-RISE)/HOME));
// A barrage strikes again before the last lunge is home, so the next one starts from where the body is now.
const again = t => RISE*(1-Math.sqrt(1-reach(t)));

const KEY = 4.6, HEMI = 1.25, BACKLIGHT = 2.6; // balanced for PBR + PMREM HDRI IBL + filmic post pipeline
const POST_BLOOM = { crypt: 0.24, storm: 0.22, boss: 0.34 };

/** The 3D chamber behind the dungeon. dungeon.js owns the clock and calls update(dt) once a frame. */
export function createDungeon3D(canvas, { reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  applyFilmicRenderer(T, renderer, { exposure: 1.12, shadows: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.1, 120), still = !!reducedMotion;
  const hdri = createHdriSky(T, renderer, { preset: 'crypt', scene, applyBackground: false });

  // The biome: the scene holds these very colours, so blending them repaints everything at once.
  const now = {}, goal = {}, TONES = Object.keys(STORM);
  for (const k of TONES) { now[k] = new T.Color(ACTS[0][k]); goal[k] = new T.Color(ACTS[0][k]); }
  now.kelp = new T.Color(); now.glint = new T.Color(); now.moon = new T.Color(); // mixed from the others in paint()
  const look = createLook(now.rim), vault = buildVault(scene, look, now), dust = motes(scene), bolt = stormBolt(scene);
  const planar = createPlanarReflection(T, {
    size: 36, resolution: 384, planeY: TIDE + 0.015, tint: ACTS[0].refl, reflectivity: 0.44, ripple: 0.016, opacity: 0.52,
  });
  planar.mesh.renderOrder = -1;
  planar.mesh.material.depthWrite = false;
  scene.add(planar.mesh);
  const moths = createFireflyField(T, { count: 56, bounds: [13, 4.4, 9], center: [0, 2.2, -2.2], color: 0xffbe4d, altColor: ACTS[0].moth, size: 7 }); scene.add(moths.points);
  scene.background = now.fog; scene.fog = new T.Fog(0, 10, 32); scene.fog.color = now.fog;
  vault.runes.color = now.rune; dust.tint.value = now.rune;
  const hemi = new T.HemisphereLight(0xffffff, 0x1b2740, HEMI), key = new T.DirectionalLight(0xffdfb0, KEY), rim = new T.DirectionalLight(0xffffff, BACKLIGHT), torch = new T.DirectionalLight(0xff8a3c, 1.45);
  key.position.set(-5.4, 8.6, 6.2); rim.position.set(3, 5, -7); torch.position.set(-6, 2.5, -3); rim.color = now.rim; scene.add(hemi, key, rim, torch);
  // The key light throws the only real shadows. Its frame holds the dais and the tallest boss and nothing else, so 1024 texels are about 1 cm each.
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035; key.shadow.radius = 2.6;
  Object.assign(key.shadow.camera, { left: -5.4, right: 5.4, bottom: -4.6, top: 5.6, near: 2, far: 24 }); key.shadow.camera.updateProjectionMatrix();

  const heroRoot = group(scene, HERO, 0, FRONT), heroBody = group(heroRoot, 0, 0, 0), hero = navigator(heroBody, look);
  seatShadow(heroRoot, look, 0, 0.056, 0, 1.2, 0.82, 0.86); heroRoot.rotation.y = 0.92;
  const ward = shieldDome(scene), veil = lensVeil(scene), sparks = sparkPool(scene, 280), shards = shardPool(scene, 130, look), arc = crescent();
  const planarOpts = { hide: [vault.waterMesh, vault.lapMesh, veil.quad] };
  const post = createPostPipeline(T, renderer, scene, camera, {
    preset: 'crypt', bloomStrength: 0.24, bloomThreshold: 0.78, vignette: 0.24, saturation: 1.07, contrast: 1.04, reducedMotion: still,
  });
  const blades = Array.from({ length: 6 }, () => {
    const mat = additive(0xffffff); mat.vertexColors = true; mat.side = T.DoubleSide;
    const m = mesh(scene, arc, mat, 0, 0, 0); m.visible = false; m.renderOrder = 5;
    return { mesh: m, live: false, wait: 0, t: 0, span: 1, size: 1, trail: null, a: new T.Vector3(), b: new T.Vector3() };
  });
  const waves = Array.from({ length: 4 }, () => {
    const m = mesh(scene, new T.TorusGeometry(1, 0.035, 6, 64), additive(0xffffff), 0, 0, 0); m.visible = false; m.renderOrder = 5;
    return { mesh: m, t: 0, span: 1, size: 1 };
  });

  let subject = null, wide = 640, high = 400, home = ACTS[0], currentAct = 1, hdriPreset = 'crypt', postPreset = 'crypt', gone = true, dead = false, clock = 0, pulse = 0, fresh = true, enter = 1;
  let heroX = HERO, foeX = FOE, storm = 0, stormGoal = 0, guard = 0, guardGoal = 0, flare = 0, hit = 0, hurt = 0, shake = 0, veilPower = 0, boltLeft = 0;
  let blurImpulse = 0, blurX = 0, blurY = 0;
  let heroStroke = -1, foeStroke = -1, fall = -1, eyeX = 0, eyeY = 2.6, eyeZ = 11, lookY = 0.9, closer = 0;
  const rig = createDampedCameraRig(camera, { stiffness: 4.2, swayX: 0.12, swayY: 0.055, swaySpeed: 0.42, reducedMotion: still }), eye = new T.Vector3(), focus = new T.Vector3();
  const heroPush = spring(), foePush = spring(), heroAt = new T.Vector3(), foeAt = new T.Vector3(), cues = [];
  const postOpts = { motionBlur: 0, blurDir: new T.Vector2(0, 0), bloomStrength: 0.24 };
  const cue = (seconds, run) => { cues.push({ left: seconds, run }); };
  // Bodies lean into a blow and the camera takes it: a push that springs back by itself, plus a short rumble for the heavy ones.
  const jolt = (dx, dy, dz, rumble = 0) => { rig.impulse(dx, dy, dz); if (!still) shake = Math.max(shake, rumble); };
  const flash = (color, power, edge) => { veil.uniforms.tint.value.copy(color); veil.uniforms.edge.value = edge; veilPower = power; };
  const kickBlur = (strength, dx = 0, dy = 0) => {
    if (still) return;
    blurImpulse = Math.min(0.65, Math.max(blurImpulse, strength));
    blurX = dx; blurY = dy;
  };
  function syncAtmosphere(act, isPhase2) {
    const nextHdri = isPhase2 ? 'boss' : act === 3 ? 'storm' : act === 2 ? 'night' : 'crypt';
    if (nextHdri !== hdriPreset) { hdriPreset = nextHdri; hdri.setPreset(nextHdri); }
    const nextPost = isPhase2 ? 'boss' : act === 3 ? 'storm' : 'crypt';
    if (nextPost !== postPreset) { postPreset = nextPost; post.setPreset(nextPost); }
  }

  function aim() { // where blows land; both move with the layout and with the size of the enemy
    heroAt.set(heroX, 1.35, FRONT); foeAt.set(foeX, subject ? subject.aim : 1.6, BACK);
  }
  function burst(at, count, color, other, speed, size, lift = 0.6, z = 0.5) {
    if (still) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random()*TAU, up = between(-1, 1), flat = Math.sqrt(1-up*up), v = speed*between(0.35, 1);
      sparks.emit(at.x+0.25*flat*Math.cos(a), at.y+0.25*up, at.z+z, v*flat*Math.cos(a), v*up+lift, v*flat*Math.sin(a)*0.7, i%3 ? color : other, size*between(0.55, 1.25), between(0.35, 0.95), 3.2);
    }
  }
  function wave(x, y, z, color, size, span, flat) {
    const w = waves.reduce((old, one) => (one.mesh.visible && one.t/one.span < old.t/old.span ? old : !one.mesh.visible ? one : old.mesh.visible ? one : old));
    w.t = 0; w.span = span; w.size = size; w.mesh.position.set(x, y, z); w.mesh.rotation.x = flat ? HALF : 0; w.mesh.material.color.copy(color); w.mesh.visible = true; w.mesh.scale.setScalar(0.01); w.mesh.material.opacity = 0;
  }
  function cut(from, to, { wait = 0, span = 0.17, size = 1, roll = 0, color = HOT.gold, trail = null, flip = 1 }) {
    const c = blades.find(one => !one.live) || blades[0];
    c.live = true; c.wait = wait; c.t = 0; c.span = span; c.size = size; c.trail = trail; c.a.copy(from); c.b.copy(to);
    if (still) c.a.copy(to); // without motion the cut simply appears where it lands
    c.mesh.rotation.set(0, flip < 0 ? PI : 0, roll); c.mesh.material.color.copy(color); c.mesh.visible = false;
  }
  function strikeFoe(power) {
    if (!subject || gone) return;
    aim(); hit = Math.min(1, 0.55+0.45*power);
    if (still) return;
    foePush.v += 3.4+3.6*power; jolt(0.05+0.11*power, -0.02-0.04*power, -0.1-0.22*power, 0.12+0.36*power);
    kickBlur(0.24+0.36*power, 0.96, 0.14);
    burst(foeAt, Math.round(20+34*power), HOT.gold, power > 0.8 ? HOT.light : HOT.cyan, 3.6+2.6*power, 0.2+0.09*power);
    wave(foeAt.x, foeAt.y, foeAt.z+0.9, power > 0.6 ? HOT.light : HOT.gold, 1.1+0.9*power, 0.34+0.12*power, false);
  }
  function rest() { // nothing from the last room may reach into the next one
    cues.length = 0; sparks.clear(); shards.clear(); for (const c of blades) { c.live = false; c.mesh.visible = false; } for (const w of waves) w.mesh.visible = false;
    heroStroke = foeStroke = fall = -1; hit = hurt = shake = veilPower = boltLeft = flare = blurImpulse = blurX = blurY = 0; heroPush.x = heroPush.v = foePush.x = foePush.v = 0; guard = guardGoal = 0; bolt.visible = false;
  }
  function tone(palette) { for (const k of TONES) goal[k].set(palette[k]); }
  function paint(share) {
    for (const k of TONES) now[k].lerp(goal[k], share);
    storm += (stormGoal-storm)*share;
    now.kelp.copy(now.tide).lerp(now.moth, 0.3).multiplyScalar(0.55); now.glint.copy(now.rune).multiplyScalar(0.05+0.06*storm); now.moon.copy(now.beam).multiplyScalar(0.3);
    hemi.color.setRGB(1, 1, 1).lerp(now.rim, 0.4); hemi.groundColor.copy(now.deep).lerp(now.tide, 0.25);
    hemi.intensity = HEMI-0.28*storm; key.intensity = KEY-1.15*storm; rim.intensity = BACKLIGHT+2*storm;
    // A fury stirs the tide, dims its sky, ripples the reflection mirror and fills the beams.
    const sea = vault.water; sea.uWaveAmp.value = 0.02+0.018*storm; sea.uNight.value = 0.74+0.06*storm; sea.uFoam.value = 0.08+0.14*storm; vault.lap.power.value = 0.55+0.2*storm;
    planar.setTint(now.refl); planar.setRipple(0.016+0.012*storm); planar.setReflectivity(0.44+0.08*storm);
    moths.setColors(storm > 0.02 ? HOT.gold : undefined, now.moth);
  }
  function frame(w, h) {
    // On a tall phone the two stand closer together, and the camera steps back until both fit.
    const aspect = w/Math.max(1, h), lens = Math.tan(camera.fov*PI/360), close = clamp(0.44+0.5*aspect, 0.64, 1);
    // The enemy's plate covers the top right corner, so the picture leans left and a wide boss stands further in.
    heroX = HERO*close; foeX = FOE*close-(subject?.boss ? 0.34 : 0);
    eyeZ = Math.max(10.4, (2.24*close+1.2)/(lens*aspect)+0.5); eyeY = 1.7+0.09*eyeZ; eyeX = aspect > 1.25 ? 0.52 : 0;
    lookY = 1.42-(aspect < 1 ? 0.055 : 0.17)*eyeZ*lens; camera.aspect = aspect; camera.updateProjectionMatrix();
    scene.fog.near = eyeZ+1; scene.fog.far = eyeZ+25;
    closer = still ? 0 : aspect < 1 ? 0.22 : 0.55; // how far a boss in fury pulls the camera in; a phone has no width to give away
    track();
  }
  function track() { // in fury the camera comes closer and looks up a little, so that horns stay under the strip at the top
    const near = closer*storm; rig.setTarget(eye.set(eyeX, eyeY+0.1*near, eyeZ-near), focus.set(eyeX+0.12*near, lookY+0.42*near, 0));
  }

  function pose(dt) {
    const s = subject, stroke = reach(foeStroke), swing = reach(heroStroke);
    heroRoot.position.set(heroX+(foeX-heroX)*0.2*swing-0.32*heroPush.x, 0, FRONT-0.28*swing);
    heroRoot.rotation.y = 0.92+0.16*swing; heroBody.rotation.set(0.2*swing-0.2*heroPush.x, 0, 0);
    const breath = Math.sin(1.9*clock); heroBody.scale.set(1-0.006*breath, 1+0.012*breath, 1-0.006*breath);
    for (const skin of hero.skins) skin.emissive.setRGB(0.85*hurt, 0.1*hurt, 0.12*hurt);
    breathe(hero.lamp, clock, 1+0.06*Math.sin(11.3*clock));
    if (!s) return;
    const rage = 1+0.55*storm; pulse += still ? 0 : dt*rage;
    const grown = still ? 1 : ease(enter), size = s.grow*(s.boss && wide < high ? 0.8 : 1)*(1+0.05*storm)*(0.82+0.18*grown);
    s.root.position.set(foeX-(foeX-heroX)*(s.boss ? 0.24 : 0.4)*stroke+0.42*foePush.x, -1.5*(1-grown), BACK+(FRONT-BACK)*0.4*stroke-0.12*foePush.x);
    s.root.scale.setScalar(size);
    if (s.foe) {
      const slow = Math.sin(1.55*pulse), k = 0.014*slow;
      s.body.position.y = s.float+(s.float > 0 ? 0.11*Math.sin(1.7*pulse) : 0); s.body.scale.set(1-0.5*k+0.07*hit, 1+k-0.05*hit, 1-0.5*k);
      s.body.rotation.set(0.24*stroke-0.24*foePush.x, 0.05*Math.sin(0.8*pulse), 0.018*Math.sin(1.1*pulse));
    }
    for (const tick of s.ticks) tick(pulse);
    for (let i = 0; i < s.rings.length; i++) s.rings[i].rotation.z = (i ? -0.62 : 0.5)*pulse;
    for (const f of s.flames) flicker(f, clock);
    for (const h of s.halos) breathe(h, pulse, (1+0.45*storm+0.5*hit)*(s.foe && fall >= 0 ? 1.6 : 1));
    if (s.float > 0) s.seat.material.opacity = 0.62-0.9*(s.body.position.y-s.float); // a spirit that rises leaves a paler shadow
    if (s.aura) s.aura.strength.value = storm*(0.62+0.2*Math.sin(3.1*clock));
    const glare = hit*hit, end = fall >= 0 ? clamp(fall/0.13) : 0, fury = storm*(0.035+0.025*Math.sin(3.1*clock));
    for (const skin of s.skins) skin.emissive.setRGB(0.66*glare+end+fury, 0.52*glare+0.72*end, 0.3*glare+0.3*end+1.3*fury);
  }

  function effects(dt) {
    for (let i = cues.length-1; i >= 0; i--) { const c = cues[i]; c.left -= dt; if (c.left <= 0) { cues.splice(i, 1); c.run(); } }
    for (const c of blades) {
      if (!c.live) continue;
      if (c.wait > 0) { c.wait -= dt; continue; }
      c.t += dt; const u = c.t/c.span, on = Math.min(1, u), left = still ? 1-u/2.4 : u < 1 ? Math.min(1, 6*u) : 1-(u-1)/0.75;
      if (left <= 0 && u > 0) { c.live = c.mesh.visible = false; continue; }
      const m = c.mesh; m.visible = true; m.position.lerpVectors(c.a, c.b, on); m.position.y += 0.16*Math.sin(PI*on); m.scale.setScalar(c.size*(still ? 1 : 0.6+0.5*Math.min(1.5, u))); m.material.opacity = clamp(left);
      if (c.trail && u < 1 && !still) for (let k = 0; k < 2; k++) sparks.emit(m.position.x-0.2, m.position.y+between(-0.7, 0.7)*c.size, m.position.z, between(-0.4, 1), between(-0.3, 0.5), between(-0.4, 0.4), c.trail, between(0.1, 0.22), between(0.2, 0.5), 0.6);
    }
    for (const w of waves) {
      if (!w.mesh.visible) continue;
      w.t += dt; const u = w.t/w.span; if (u >= 1) { w.mesh.visible = false; continue; }
      w.mesh.scale.setScalar(w.size*(still ? 1 : 0.12+0.88*ease(u))); w.mesh.material.opacity = (1-u)*(1-u)*(still ? 0.5 : 1);
    }
    sparks.update(dt); shards.update(dt);
    veilPower *= Math.exp(-8.5*dt); veil.quad.visible = veilPower > 0.004; veil.uniforms.strength.value = veilPower;
    if (boltLeft > 0) { boltLeft -= dt; bolt.visible = boltLeft > 0; bolt.material.opacity = clamp(boltLeft/0.24); }
  }

  const api = {
    resize(w, h, dpr = 1) {
      if (dead) return;
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.resize(w, h, dpr); wide = w; high = h; frame(w, h); rig.snap(); // a new shape of screen is not a camera move
      moths.points.material.uniforms.uPixelRatio.value = dpr;
      sparks.lens.value = dust.lens.value = h*dpr/(2*Math.tan(camera.fov*PI/360)); aim();
    },
    setRoom({ act = 1, roomType = 'combat', enemyId = 'reaver', isBoss = false, phase = 1 } = {}) {
      if (dead) return;
      const place = Object.hasOwn(PLACES, roomType), id = place ? roomType : enemyId || 'reaver', boss = !place && (!!isBoss || BOSSES.includes(id)), name = `${id}|${boss}`;
      rest();
      if (!subject || gone || subject.name !== name) {
        if (subject) release(subject.root);
        subject = buildSubject(scene, look, roomType, id, boss); subject.name = name; subject.root.rotation.y = place ? -0.34 : -0.66; enter = still || fresh ? 1 : 0;
      }
      gone = false; currentAct = act; home = ACTS[act-1] || ACTS[0]; stormGoal = boss && phase > 1 ? 1 : 0; tone(stormGoal ? STORM : home);
      syncAtmosphere(currentAct, stormGoal > 0);
      if (fresh || still) paint(1);
      frame(wide, high); if (fresh || still) rig.snap(); fresh = false; aim(); pose(0); renderer.compile(scene, camera);
    },
    playerAttack({ kind = 'strike', crit = false } = {}) {
      if (dead || !subject || gone || !subject.foe) return;
      aim(); heroStroke = still ? -1 : again(heroStroke);
      const from = SPOT.set(heroX+0.75, 1.5, FRONT+0.15), to = SIZE.copy(foeAt); to.x -= 0.25; to.z += 1;
      if (kind === 'skill') { // three cuts, the last one gold and the largest
        kickBlur(0.32, 0.94, 0.22);
        cut(from, to, { span: 0.15, size: 1.15, roll: 0.75, color: HOT.cyan, trail: HOT.cyan }); cut(from, to, { wait: 0.07, span: 0.15, size: 1.3, roll: -0.75, color: HOT.cyan, trail: HOT.cyan });
        cut(from, to, { wait: 0.15, span: 0.16, size: 1.85, roll: 0.05, color: HOT.gold, trail: HOT.light });
        cue(0.15, () => strikeFoe(0.3)); cue(0.22, () => { strikeFoe(0.4); kickBlur(0.4, 0.96, -0.18); }); cue(0.31, () => { strikeFoe(1); kickBlur(0.62, 1, 0.08); if (!still) { flash(HOT.light, 0.2, 0.75); wave(foeX, 0.08, BACK, HOT.cyan, 3.1, 0.6, true); } });
      } else {
        kickBlur(crit ? 0.56 : 0.36, 0.95, crit ? 0.18 : 0.08);
        cut(from, to, { span: 0.16, size: crit ? 1.6 : 1.15, roll: -0.42, color: HOT.gold, trail: HOT.gold });
        if (crit) cut(from, to, { wait: 0.05, span: 0.16, size: 1.5, roll: 0.6, color: HOT.cyan, trail: HOT.cyan });
        cue(crit ? 0.18 : 0.14, () => strikeFoe(crit ? 0.9 : 0.35));
      }
    },
    playerGuard({ active = true } = {}) {
      if (dead) return;
      if (!active) { if (guardGoal && guard > 0.5) { aim(); burst(heroAt, 22, HOT.cyan, HOT.gold, 2.4, 0.16, 0.4); } guardGoal = 0; return; }
      guardGoal = 1; flare = still ? 0.25 : 1; if (still) guard = 1; else { aim(); wave(heroX, 0.08, FRONT, HOT.cyan, 2.1, 0.5, true); burst(heroAt, 18, HOT.cyan, HOT.gold, 1.9, 0.15, 1.3); }
    },
    enemyAttack({ dmg = 10, blocked = false } = {}) {
      if (dead || !subject || gone || !subject.foe) return;
      aim(); const power = clamp(dmg/26, 0.22, 1), at = SPOT.copy(heroAt); at.z += 0.75;
      if (!still) foeStroke = again(foeStroke);
      if (!blocked) { const from = SIZE.copy(at); from.x += 1.1; from.y += 0.25; for (let i = 0; i < (power > 0.6 ? 3 : 2); i++) cut(from, at, { wait: 0.05+0.025*i, span: 0.1, size: 0.95+0.5*power-0.14*i, roll: 0.5-0.42*i, color: storm > 0.5 ? HOT.violet : HOT.red, flip: -1 }); }
      cue(RISE, () => {
        aim();
        if (blocked) { flare = still ? 0.3 : 1; kickBlur(0.2+0.16*power, -0.7, 0.12); jolt(-0.06-0.06*power, 0.02, 0.08+0.08*power, 0.1+0.12*power); burst(heroAt, 26, HOT.cyan, HOT.gold, 3.4, 0.19, 0.6, 0.9); if (!still) wave(heroX+0.95, 1.4, FRONT+0.8, HOT.cyan, 1.1, 0.34, false); return; }
        hurt = still ? 0.45 : 1; flash(HOT.red, (still ? 0.16 : 0.26)+0.26*power, 1); if (guard > 0.4) flare = 0.8;
        if (still) return;
        kickBlur(0.32+0.33*power, -0.9, -0.18); jolt(-0.1-0.16*power, 0.03+0.05*power, 0.14+0.24*power, 0.24+0.5*power); heroPush.v += 4+4*power; burst(heroAt, Math.round(16+26*power), HOT.red, HOT.ember, 3.4+2*power, 0.2);
      });
    },
    setBossPhase(phase = 2) {
      if (dead || !subject) return;
      if (phase < 2) { stormGoal = 0; tone(home); syncAtmosphere(currentAct, false); return; }
      if (stormGoal || gone) return;
      stormGoal = 1; tone(STORM); syncAtmosphere(currentAct, true); if (still) return;
      // One strike with one echo: dramatic, and still far below the rate at which flashing is unsafe.
      aim(); bolt.position.x = foeX-0.5; boltLeft = 0.34; flash(HOT.violet, 0.4, 0.35); kickBlur(0.65, 0, 0); jolt(0.12, 0.1, 0.42, 0.85); hit = 1;
      wave(foeX, 0.08, BACK, HOT.violet, 4.6, 0.95, true); wave(foeAt.x, foeAt.y, foeAt.z+0.9, HOT.gold, 2.5, 0.7, false); burst(foeAt, 70, HOT.violet, HOT.gold, 5.4, 0.27, 1.2);
      cue(0.4, () => { bolt.position.x = foeX+0.9; boltLeft = 0.2; flash(HOT.violet, 0.2, 0.5); kickBlur(0.42, 0, 0); jolt(-0.1, -0.05, 0.12, 0.45); });
    },
    enemyDefeat() {
      if (dead || !subject || gone || fall >= 0 || !subject.foe) return;
      foeStroke = -1; fall = 0; stormGoal = 0; tone(home); syncAtmosphere(currentAct, false); const end = subject, big = end.boss;
      cue(0.75, () => { guardGoal = 0; }); // the fight is over, and so is its shield
      cue(still ? 0.3 : 0.14, () => {
        aim(); if (!still) shards.shatter(end, foeAt.x, foeAt.y-0.3, foeAt.z);
        end.root.visible = false; gone = true; fall = -1; wave(foeX, 0.08, BACK, HOT.gold, big ? 5.4 : 3.6, big ? 1.15 : 0.85, true);
        if (still) return;
        wave(foeAt.x, foeAt.y, foeAt.z+0.8, HOT.light, big ? 3 : 2, 0.6, false); flash(HOT.gold, big ? 0.34 : 0.2, 0.6); kickBlur(big ? 0.62 : 0.46, 0, 0); jolt(0, 0.06, big ? 0.4 : 0.22, big ? 0.8 : 0.4); burst(foeAt, big ? 110 : 60, HOT.gold, HOT.light, big ? 6 : 4.4, 0.26, 2);
      });
    },
    update(dt = 0) {
      if (dead) return;
      const step = clamp(Number(dt) || 0, 0, 0.05); if (!still) clock += step;
      paint(1-Math.exp(-(stormGoal ? 6 : 3.2)*step)); effects(step);
      const fade = Math.exp(-6.5*step); hit *= fade; hurt *= fade; flare *= Math.exp(-3.4*step); shake *= Math.exp(-5.2*step);
      blurImpulse = still ? 0 : blurImpulse * Math.exp(-7.5*step);
      if (blurImpulse < 0.002) blurImpulse = 0;
      if (heroStroke >= 0 && (heroStroke += step) >= RISE+HOME) heroStroke = -1;
      if (foeStroke >= 0 && (foeStroke += step) >= RISE+HOME) foeStroke = -1;
      if (fall >= 0) fall += step;
      enter = Math.min(1, enter+step/0.55); settle(heroPush, step); settle(foePush, step); pose(step);
      guard += (guardGoal-guard)*(1-Math.exp(-(guardGoal ? 13 : 7)*step));
      ward.root.visible = guard > 0.01;
      if (ward.root.visible) { const u = ward.uniforms; u.level.value = guard; u.flare.value = flare; u.time.value = clock; ward.root.position.set(heroX, 0, FRONT); ward.root.scale.setScalar((still ? 1 : 0.72+0.28*guard)*(1+0.05*flare)); ward.crown.rotation.y = 0.6*clock; }
      vault.water.uTime.value = vault.lap.time.value = vault.kelp.uTime.value = dust.time.value = clock; vault.mist.strength.value = 0.38+0.2*storm+0.03*Math.sin(0.7*clock);
      planar.update(clock, still);
      moths.update(step, clock, still); breathe(vault.star, clock);
      for (const b of vault.beams) { // clouds pass over the moon, each beam in its own time
        const veiled = 0.84+0.16*Math.sin(0.37*clock+b.phase); b.u.uTime.value = clock; b.u.uOpacity.value = b.power*veiled*(1+0.2*storm); b.pool.strength.value = 0.2*veiled*(1+0.4*storm);
      }
      for (let i = 0; i < vault.torches.length; i++) flicker(vault.torches[i], clock+7.3*i);
      torch.intensity = 1.45+0.2*Math.sin(9*clock)*Math.sin(5.3*clock);
      track(); rig.update(step, clock);
      const rumble = shake*shake*0.1; camera.position.x += rumble*Math.sin(71*clock); camera.position.y += rumble*Math.sin(83*clock+1);
      planar.render(renderer, scene, camera, planarOpts);
      postOpts.motionBlur = still ? 0 : blurImpulse;
      postOpts.blurDir.set(blurX, blurY);
      postOpts.bloomStrength = POST_BLOOM[postPreset] + (still ? 0 : 0.1 * Math.min(1, hit + (boltLeft > 0 ? 0.85 : 0)));
      post.render(step, postOpts);
    },
    dispose() {
      if (dead) return;
      dead = true; cues.length = 0; subject = null;
      planar.dispose(); post.dispose(); hdri.dispose(); moths.dispose(); release(scene); look.maps.dispose(); // the maps are shared, so they go once and last
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
  api.resize(canvas.clientWidth || 640, canvas.clientHeight || 400, 1); paint(1);
  return api;
}
