// 29.12.2026: the Observatory and the climb share one wardrobe and the same articulated models.
// The caller supplies the small local Three bundle. Reading the wardrobe needs neither a DOM nor WebGL.
import {
  bakeVertexAO, createBloomHalo, createGothicTextures, createPbrMaterial,
  createSubsurfaceMaterial, createWindBannerShader,
} from './visuals3d.js';

export const SCHOLAR_OUTFITS = [
  { id: 'apprentice', name: 'Apprentice Cloak', band: 'Band 6.0', desc: 'Classic cobalt academy cloak and brass-clasped folio satchel.', unlock: { chapters: 0, stars: 0 }, cloakColor: '#2957a8', trimColor: '#ffd166', hatColor: '#182454', scarfColor: '#ffd166' },
  { id: 'archivist', name: 'Royal Archivist', band: 'Band 7.0', desc: 'Emerald-velvet scholarly mantle with gold-trimmed lapels.', unlock: { chapters: 2, stars: 3 }, cloakColor: '#1b6d55', trimColor: '#f7d06b', hatColor: '#103b30', scarfColor: '#5ee6a8' },
  { id: 'astronomer', name: 'Celestial Astronomer', band: 'Band 8.0', desc: 'Star-indigo mantle with orbiting shoulder astrolabe rings.', unlock: { chapters: 3, stars: 6 }, cloakColor: '#2c276d', trimColor: '#78d8ff', hatColor: '#191445', scarfColor: '#4cc9ff' },
  { id: 'sovereign', name: 'Band 9 Sovereign', band: 'Band 9.0', desc: 'Ivory-and-gold ceremonial regalia crowned with a floating golden laurel halo.', unlock: { chapters: 5, stars: 10 }, cloakColor: '#f3ebd8', trimColor: '#f5b832', hatColor: '#2b2048', scarfColor: '#ff5d73' },
];

export const RELIC_STAVES = [
  { id: 'quill', name: 'Golden Quill', desc: 'Precision feathered nib of academic clarity.', gemColor: '#ffd166' },
  { id: 'lantern', name: 'Citadel Lantern', desc: 'Warm suspended lantern casting cohesion light.', gemColor: '#ffae42' },
  { id: 'astrolabe', name: 'Armillary Staff', desc: 'Twin spinning celestial brass rings.', gemColor: '#4cc9ff' },
  { id: 'citadel', name: 'Band 9 Sceptre', desc: 'Radiant faceted emerald-gold crystal crest.', gemColor: '#5ee6a8' },
];

export const DEFAULT_SCHOLAR = { outfit: 'apprentice', staff: 'quill' };
export const STORAGE_KEY = 'ielts_tower_scholar_v1';

function scholarSpec(spec) {
  return {
    outfit: SCHOLAR_OUTFITS.find(o => o.id === spec?.outfit)?.id || DEFAULT_SCHOLAR.outfit,
    staff: RELIC_STAVES.find(s => s.id === spec?.staff)?.id || DEFAULT_SCHOLAR.staff,
  };
}
export function readScholarSpec() {
  try {
    if (typeof localStorage !== 'undefined') return scholarSpec(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch (_) { /* Private browsing or an interrupted save. */ }
  return { ...DEFAULT_SCHOLAR };
}
export function saveScholarSpec(spec) {
  const clean = scholarSpec(spec);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch (_) { /* The preview can still use the selected colours. */ }
  return clean;
}

const PI = Math.PI, TAU = 2 * PI, GOLD = '#efb451', PALE = '#ffe498', INK = '#151631';
const clamp = x => Math.max(0, Math.min(1, x));

// 31.12.2026: wardrobe swaps share the painted canvases and lazy PBR maps. Only geometry,
// instance buffers and materials belong to a model. A missing canvas still allows a later retry.
const textureCache = new WeakMap();
function modelTextures(T) {
  let maps = textureCache.get(T);
  if (!maps || (!maps.bloomHalo && typeof document !== 'undefined')) {
    const next = createGothicTextures(T);
    if (next.bloomHalo || !maps) {
      maps = next;
      textureCache.set(T, maps);
    } else {
      next.dispose();
    }
  }
  return maps;
}

// Compensate for the albedo of the dyed maps in linear light, keeping the outfit
// colours legible. Obsidian already supplies the dark body of the stone.
const albedoGain = {
  parchment: [1.48, 1.83, 2.86], goldTrim: [1.94, 2.95, 6.2],
  ashlar: [1.66, 1.76, 1.86], obsidian: [1.34, 1.32, 1.21],
};
const PBR_SURFACE_OPTS = {
  parchment: { vertexColors: true },
  goldTrim: { vertexColors: true, metalness: 0.84, roughness: 0.26, envMapIntensity: 1.3 },
  ashlar: { vertexColors: true },
  obsidian: { vertexColors: true },
};
const SSS_NORMAL_SCALE = { ashlar: 1.05, obsidian: 0.65, goldTrim: 0.95, parchment: 0.55 };

function tintedColor(T, hex, maps, kind) {
  const c = new T.Color(hex);
  if (maps?.[kind] && albedoGain[kind]) {
    const [r, g, b] = albedoGain[kind];
    c.setRGB(c.r * r, c.g * g, c.b * b);
  }
  return c;
}

// Bake fixed pieces into one indexed draw per joint and surface, retaining their local UVs.
function workshop(T, detailed = false) {
  const batches = new Map(), resources = new Set(), palette = new Map(), surfaceKind = new WeakMap();
  const maps = detailed ? modelTextures(T) : null;
  let enamel;
  const tint = new T.Color();
  function surface(name, ...colors) {
    if (!maps) return null;
    const mat = createPbrMaterial(T, maps, name, PBR_SURFACE_OPTS[name] || { vertexColors: true });
    if (mat.map && albedoGain[name]) mat.color.setRGB(...albedoGain[name]);
    surfaceKind.set(mat, name);
    resources.add(mat);
    for (const color of colors) palette.set(color, mat);
    return mat;
  }
  function sss(kind, opts) {
    const extra = kind && maps ? {
      map: maps[kind] || null,
      normalMap: maps[`${kind}Normal`] || null,
      roughnessMap: maps[`${kind}Rough`] || null,
    } : {};
    const mat = createSubsurfaceMaterial(T, { ...extra, ...opts });
    if (kind) {
      surfaceKind.set(mat, kind);
      if (mat.normalMap && SSS_NORMAL_SCALE[kind]) {
        const s = SSS_NORMAL_SCALE[kind];
        mat.normalScale.set(s, s);
      }
    }
    resources.add(mat);
    return mat;
  }
  function mount(parent, mesh) {
    parent.add(mesh);
    resources.add(mesh.geometry); resources.add(mesh.material);
    if (mesh.isInstancedMesh) resources.add(mesh);
    return mesh;
  }
  function glow(parent, color, size, opacity, x = 0, y = 0, z = 0) {
    const halo = createBloomHalo(T, maps.bloomHalo, { color, size, opacity });
    halo.position.set(x, y, z);
    return mount(parent, halo);
  }
  function joint(parent, x = 0, y = 0, z = 0) {
    const pivot = new T.Group();
    pivot.position.set(x, y, z);
    if (parent) parent.add(pivot);
    return pivot;
  }
  function part(parent, geo, paint, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mat = paint.isMaterial ? paint : palette.get(paint) || (enamel ??= new T.MeshStandardMaterial({
      vertexColors: true, roughness: 0.68, metalness: 0.04, envMapIntensity: 0.65,
    }));
    if (!batches.has(parent)) batches.set(parent, new Map());
    const byMaterial = batches.get(parent);
    if (!byMaterial.has(mat)) byMaterial.set(mat, { pos: [], norm: [], col: [], uv: [], idx: [] });
    const { pos, norm, col, uv, idx } = byMaterial.get(mat);
    if (rz) geo.rotateZ(rz);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    const p = geo.attributes.position, n = geo.attributes.normal, base = pos.length / 3;
    if (!paint.isMaterial) tint.set(paint);
    const hasMaps = !!(mat.map || mat.normalMap || mat.roughnessMap);
    const kind = surfaceKind.get(mat);
    let uScale = 1, vScale = 1, u0 = 0, v0 = 0;
    if (hasMaps) {
      const { radiusTop, radius, tube, width, height } = geo.parameters;
      if (kind === 'ashlar' && width) {
        // Cut small voussoirs from a course instead of shrinking four courses onto each block.
        uScale = width / 1.3; vScale = height;
        u0 = 0.17 + x + z; v0 = 0.31 + y - height / 2;
      } else if (radiusTop || tube) {
        const span = kind === 'goldTrim' ? 0.48 : 1.3;
        uScale = Math.max(1, Math.round(TAU * (radiusTop || radius) / span));
      }
    }
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
      if (!paint.isMaterial) col.push(tint.r, tint.g, tint.b);
      if (hasMaps && geo.attributes.uv) uv.push(u0 + geo.attributes.uv.getX(i) * uScale, v0 + geo.attributes.uv.getY(i) * vScale);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
    geo.dispose();
  }
  const box = (p, c, w, h, d, ...pose) => part(p, new T.BoxGeometry(w, h, d), c, ...pose);
  const drum = (p, c, a, b, h, sides, ...pose) => part(p, new T.CylinderGeometry(a, b, h, sides), c, ...pose);
  const oval = (p, c, w, h, d, ...pose) => part(p, new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, ...pose);
  const gem = (p, c, w, h, d, ...pose) => part(p, new T.IcosahedronGeometry(1).scale(w, h, d), c, ...pose);
  const ring = (p, c, r, tube, ...pose) => part(p, new T.TorusGeometry(r, tube, 6, 32), c, ...pose);
  function finish(root) {
    for (const [parent, byMaterial] of batches) for (const [mat, { pos, norm, col, uv, idx }] of byMaterial) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
      if (col.length) geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      if (uv.length) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      if (detailed && mat.vertexColors) bakeVertexAO(geo, { min: mat === enamel ? 0.72 : 0.57, radialWeight: 0.33 });
      const mesh = mount(parent, new T.Mesh(geo, mat));
      mesh.castShadow = mesh.receiveShadow = detailed && mat.isMeshStandardMaterial === true && !mat.transparent;
    }
    batches.clear();
    return () => {
      // The dungeon sweeps remaining scene maps after disposing a model.
      root?.removeFromParent();
      for (const r of resources) r.dispose();
      resources.clear();
    };
  }
  return { joint, part, box, drum, oval, gem, ring, finish, maps, surface, sss, mount, glow };
}

// A staff's origin is its light source so the cast always starts at the moving crest.
function equipStaff(T, kit, grip, relic) {
  const { joint, box, drum, gem, ring, part } = kit;
  const staffGroup = joint(grip, 0, 1.03, 0);
  const staffGemMat = kit.sss(null, {
    color: relic.gemColor,
    sssColor: relic.gemColor,
    roughness: 0.16,
    metalness: 0.08,
    thickness: 0.92,
    power: 2.2,
    envMapIntensity: 1.4,
  });
  staffGemMat.emissive.set(relic.gemColor);
  staffGemMat.emissiveIntensity = 0.72;
  staffGemMat.flatShading = true;
  drum(staffGroup, '#633725', 0.046, 0.032, 1.73, 9, 0, -1.05);
  for (const y of [-1.89, -1.12, -0.93, -0.32, -0.23]) drum(staffGroup, GOLD, 0.058, 0.052, 0.057, 9, 0, y);
  drum(staffGroup, PALE, 0.12, 0.055, 0.12, 8, 0, -0.21);
  const spinner = joint(staffGroup);
  let light;
  if (relic.id === 'quill') {
    spinner.rotation.z = -0.32;
    drum(spinner, PALE, 0.009, 0.024, 0.63, 6, 0, 0.087);
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
      const length = (0.13 - Math.abs(2 - i) * 0.023) * (side < 0 ? 1 : 0.76);
      gem(spinner, i % 2 ? staffGemMat : GOLD, 0.043, length, 0.032, side * length * 0.65, i * 0.071 - 0.04, 0, 0, 0, -side * 0.68);
    }
    gem(staffGroup, staffGemMat, 0.082, 0.097, 0.082, 0, -0.125);
    light = kit.glow(staffGroup, relic.gemColor, 0.72, 0.6, 0, -0.125);
  } else if (relic.id === 'lantern') {
    box(staffGroup, GOLD, 0.044, 0.54, 0.05, 0.19, 0.04);
    box(staffGroup, PALE, 0.27, 0.04, 0.05, 0.095, 0.31);
    ring(spinner, GOLD, 0.055, 0.015, 0, 0.25);
    part(spinner, new T.ConeGeometry(0.215, 0.12, 6), GOLD, 0, 0.15);
    drum(spinner, staffGemMat, 0.128, 0.1, 0.25, 6, 0, -0.02);
    light = kit.glow(spinner, relic.gemColor, 0.99, 0.6, 0, -0.02);
    drum(spinner, GOLD, 0.17, 0.105, 0.067, 6, 0, -0.16);
    for (let i = 0; i < 6; i++) box(spinner, GOLD, 0.019, 0.28, 0.019, Math.sin(i * PI / 3) * 0.139, -0.02, Math.cos(i * PI / 3) * 0.139);
  } else if (relic.id === 'astrolabe') {
    ring(spinner, GOLD, 0.24, 0.023, 0, 0, 0, 0.38);
    ring(spinner, PALE, 0.196, 0.019, 0, 0, 0, -0.9, 0.85);
    gem(spinner, PALE, 0.04, 0.04, 0.04, 0.24);
    gem(staffGroup, staffGemMat, 0.103, 0.145, 0.103);
    light = kit.glow(staffGroup, relic.gemColor, 0.91, 0.6);
  } else {
    gem(spinner, staffGemMat, 0.155, 0.32, 0.155, 0, 0.105);
    light = kit.glow(spinner, relic.gemColor, 1.18, 0.6, 0, 0.105);
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5;
      part(staffGroup, new T.ConeGeometry(0.073, 0.35, 4), GOLD, Math.sin(a) * 0.147, -0.005, Math.cos(a) * 0.147, 0.43, a);
    }
    ring(staffGroup, PALE, 0.17, 0.024, 0, -0.047, 0, PI / 2);
  }
  return { staffGroup, staffGemMat, spinner, light };
}

export function buildScholarHero(T, spec = DEFAULT_SCHOLAR) {
  const clean = scholarSpec(spec);
  const outfit = SCHOLAR_OUTFITS.find(o => o.id === clean.outfit), relic = RELIC_STAVES.find(r => r.id === clean.staff);
  const { cloakColor: cloth, trimColor: trim, hatColor: velvet, scarfColor: silk } = outfit;
  const kit = workshop(T, true), { joint, part, oval, box, drum, ring, gem } = kit;
  const root = joint(), body = joint(root, 0, 1, 0), chest = joint(body, 0, 0.07);
  const leather = '#824025', hide = '#b56633', sole = '#371e29', skin = '#d99362', hair = '#3b2132';
  // Keep the Astronomer's ice-blue piping out of the warm metal tint.
  const woven = [cloth, velvet, silk, leather, hide, sole, '#ffe5af', '#bf8650', '#633725'], metal = [GOLD, PALE];
  (outfit.id === 'astronomer' ? woven : metal).push(trim);
  kit.surface('parchment', ...woven);
  kit.surface('goldTrim', ...metal);
  // Flowing cloak tails, cape hem trim and silk scarf use backlit subsurface scattering.
  const capeMat = kit.sss('parchment', {
    color: tintedColor(T, cloth, kit.maps, 'parchment'),
    sssColor: new T.Color(cloth).lerp(new T.Color(silk), 0.38),
    roughness: 1.0,
    metalness: 0.02,
    thickness: 0.48,
    power: 2.8,
    side: T.DoubleSide,
    vertexColors: true,
    envMapIntensity: 0.58,
  });
  const trimKind = outfit.id === 'astronomer' ? 'parchment' : 'goldTrim';
  const capeTrimMat = kit.sss(trimKind, {
    color: tintedColor(T, trim, kit.maps, trimKind),
    sssColor: trim,
    roughness: outfit.id === 'astronomer' ? 0.85 : 0.34,
    metalness: outfit.id === 'astronomer' ? 0.14 : 0.62,
    thickness: 0.56,
    power: 2.6,
    side: T.DoubleSide,
    vertexColors: true,
    envMapIntensity: outfit.id === 'astronomer' ? 0.85 : 1.15,
  });
  const scarfMat = kit.sss('parchment', {
    color: tintedColor(T, silk, kit.maps, 'parchment'),
    sssColor: silk,
    roughness: 0.82,
    metalness: 0.04,
    thickness: 0.72,
    power: 2.6,
    side: T.DoubleSide,
    vertexColors: true,
    envMapIntensity: 0.65,
  });
  scarfMat.emissive.set(silk);
  scarfMat.emissiveIntensity = 0.24;
  // Local -Z is forward. The split mantle flares around the knees on a stride.
  oval(body, velvet, 0.32, 0.2, 0.265);
  part(chest, new T.CylinderGeometry(0.32, 0.355, 0.71, 12).scale(1, 1, 0.78), cloth, 0, 0.335);
  oval(chest, cloth, 0.41, 0.183, 0.284, 0, 0.635);
  const coatL = joint(body, -0.158, 0.16, 0.155), coatR = joint(body, 0.158, 0.16, 0.155);
  const limbs = [];
  for (const side of [-1, 1]) {
    const tail = side < 0 ? coatL : coatR;
    part(tail, new T.CylinderGeometry(0.167, 0.225, 0.68, 7).scale(1, 1, 0.55), capeMat, 0, -0.34);
    part(tail, new T.CylinderGeometry(0.225, 0.23, 0.045, 7).scale(1, 1, 0.55), capeTrimMat, 0, -0.666);
    box(tail, velvet, 0.055, 0.61, 0.038, 0.093 * side, -0.31, 0.08, 0, 0, side * 0.08);
    box(chest, velvet, 0.142, 0.6, 0.055, side * 0.137, 0.4, -0.242, 0, 0, -side * 0.31);
    box(chest, trim, 0.026, 0.6, 0.04, side * 0.077, 0.4, -0.277, 0, 0, -side * 0.31);
    const thigh = joint(body, side * 0.159, -0.015), shin = joint(thigh, 0, -0.454);
    part(thigh, new T.CapsuleGeometry(0.131, 0.27, 4, 8), INK, 0, -0.206);
    drum(shin, velvet, 0.118, 0.09, 0.34, 9, 0, -0.113);
    drum(shin, leather, 0.143, 0.127, 0.237, 10, 0, -0.313);
    drum(shin, hide, 0.154, 0.14, 0.06, 10, 0, -0.197);
    oval(shin, leather, 0.137, 0.106, 0.228, 0, -0.421, -0.072);
    box(shin, sole, 0.242, 0.057, 0.392, 0, -0.494, -0.066);
    box(shin, trim, 0.09, 0.052, 0.03, 0, -0.292, 0.13);
    const arm = joint(chest, side * 0.396, 0.63), elbow = joint(arm, 0, -0.35);
    drum(arm, cloth, 0.141, 0.107, 0.34, 9, 0, -0.17);
    oval(arm, velvet, 0.18, 0.14, 0.183, 0, -0.047);
    drum(arm, trim, 0.172, 0.161, 0.039, 10, 0, -0.113);
    drum(elbow, cloth, 0.11, 0.14, 0.267, 9, 0, -0.102);
    drum(elbow, trim, 0.142, 0.137, 0.05, 10, 0, -0.243);
    oval(elbow, leather, 0.109, 0.13, 0.117, 0, -0.324);
    limbs.push({ side, thigh, shin, arm, elbow, tail });
  }
  const [left, right] = limbs;
  part(chest, new T.CylinderGeometry(0.363, 0.37, 0.09, 12).scale(1, 1, 0.81), leather, 0, 0.054);
  box(chest, GOLD, 0.129, 0.091, 0.04, 0, 0.054, -0.298);
  ring(chest, GOLD, 0.263, 0.046, 0, 0.766, 0, PI / 2);
  ring(chest, scarfMat, 0.236, 0.077, 0, 0.835, 0, PI / 2);
  gem(chest, PALE, 0.072, 0.096, 0.058, 0, 0.731, -0.292);
  const head = joint(chest, 0, 0.856);
  oval(head, skin, 0.29, 0.302, 0.273, 0, 0.259);
  oval(head, hair, 0.314, 0.285, 0.229, 0, 0.317, 0.083);
  for (const side of [-1, 1]) {
    oval(head, skin, 0.055, 0.081, 0.037, side * 0.287, 0.227, -0.022);
    oval(head, INK, 0.024, 0.042, 0.024, side * 0.113, 0.244, -0.25);
    ring(head, GOLD, 0.084, 0.01, side * 0.116, 0.24, -0.26, 0, -side * 0.26);
    oval(head, hair, 0.113, 0.08, 0.068, side * 0.145, 0.412, -0.174, 0, 0, -side * 0.3);
  }
  box(head, GOLD, 0.075, 0.013, 0.018, 0, 0.242, -0.277);
  part(head, new T.TorusGeometry(0.061, 0.009, 5, 10, PI * 0.62), leather, 0, 0.176, -0.252, 0, 0, -PI * 0.81);
  drum(head, velvet, 0.344, 0.299, 0.173, 12, 0, 0.488);
  drum(head, trim, 0.315, 0.312, 0.034, 12, 0, 0.429);
  box(head, trim, 0.718, 0.027, 0.718, 0, 0.574, 0, 0, PI / 4);
  box(head, velvet, 0.745, 0.061, 0.745, 0, 0.614, 0, 0, PI / 4);
  oval(head, GOLD, 0.057, 0.038, 0.057, 0, 0.653);
  box(head, GOLD, 0.443, 0.019, 0.023, -0.212, 0.649, 0.026, 0, 0.12);
  const tassel = joint(head, -0.44, 0.641, 0.054);
  drum(tassel, GOLD, 0.013, 0.014, 0.242, 6, 0, -0.12);
  drum(tassel, PALE, 0.026, 0.061, 0.144, 8, 0, -0.3);
  gem(tassel, GOLD, 0.043, 0.04, 0.043, 0, -0.235);

  // The rear silhouette is visible in all three chase views.
  const satchel = joint(chest, 0.028, 0.367, 0.35);
  box(satchel, sole, 0.607, 0.523, 0.269);
  box(satchel, hide, 0.568, 0.485, 0.277);
  box(satchel, leather, 0.628, 0.213, 0.304, 0, 0.144);
  box(satchel, hide, 0.453, 0.174, 0.041, 0, -0.118, 0.139);
  for (const side of [-1, 1]) {
    box(satchel, sole, 0.058, 0.489, 0.034, side * 0.231, 0, 0.15);
    box(satchel, GOLD, 0.07, 0.052, 0.036, side * 0.231, 0.12, 0.169);
    const y = side < 0 ? 0.326 : 0.305, z = side * 0.084;
    drum(satchel, '#ffe5af', 0.083, 0.083, 0.79, 10, 0, y, z, 0, 0, PI / 2);
    for (const x of [-0.239, 0.239]) drum(satchel, leather, 0.09, 0.09, 0.059, 10, x, y, z, 0, 0, PI / 2);
    for (const x of [-0.397, 0.397]) drum(satchel, '#bf8650', 0.046, 0.046, 0.008, 10, x, y, z, 0, 0, PI / 2);
  }
  box(satchel, GOLD, 0.125, 0.134, 0.044, 0, 0.045, 0.165, 0, 0, PI / 4);
  gem(satchel, trim, 0.05, 0.057, 0.04, 0, 0.045, 0.195);

  const scarf = joint(chest, -0.267, 0.856, 0.218), folds = [];
  for (let i = 0; i < 8; i++) {
    const fold = i ? joint(folds[i - 1], 0, 0, 0.195) : scarf;
    box(fold, scarfMat, 0.234 - i * 0.009, 0.033, 0.212, 0, 0, 0.097);
    if (i > 5) box(fold, capeTrimMat, 0.236 - i * 0.009, 0.038, 0.034, 0, 0, 0.14);
    folds.push(fold);
  }
  const grip = joint(right.elbow, 0.067, -0.322, 0);
  const { staffGroup, staffGemMat, spinner, light } = equipStaff(T, kit, grip, relic);
  const halo = outfit.id === 'sovereign' ? joint(head, 0, 0.885) : null;
  if (halo) {
    kit.glow(halo, '#ffd35b', 1.49, 0.39, 0, 0.035);
    ring(halo, GOLD, 0.403, 0.026, 0, 0, 0, PI / 2);
    for (let i = 0; i < 18; i++) {
      const a = i * TAU / 18;
      gem(halo, i % 2 ? GOLD : PALE, 0.042, 0.091, 0.026, Math.sin(a) * 0.413, 0.035, Math.cos(a) * 0.413, 0.28, a, 0.78);
    }
  }
  const orbit = outfit.id === 'astronomer' ? joint(chest, -0.53, 0.92) : null;
  if (orbit) {
    ring(orbit, trim, 0.236, 0.014, 0, 0, 0, 0.64);
    ring(orbit, GOLD, 0.197, 0.018, 0, 0, 0, -0.6, 0.7);
    gem(orbit, PALE, 0.056, 0.056, 0.056, 0.23);
    gem(orbit, trim, 0.081, 0.1, 0.081);
  }

  let phase = 0, lastTime = 0, duck = 0, roll = 0, stretch = 1, spring = 0, wasAir = false;
  function pose(t, opts = {}) {
    const { time = t, speed = 0, pull = 0, air = opts.h || 0, vy = 0, slide = 0, fever = 0, mode = 'idle', reducedMotion = false } = opts;
    const dt = Math.min(0.05, Math.max(0, opts.dt ?? (time - lastTime)));
    lastTime = time;
    const run = mode === 'teeter' || mode === 'cheer' ? 0 : clamp(speed / 11);
    const clock = reducedMotion ? 0 : t, fly = air > 0;
    duck += ((fly ? 0 : slide) - duck) * Math.min(1, dt * 22);
    roll += (pull - roll) * Math.min(1, dt * 12);
    phase += dt * (3.2 + speed * 0.72) * (1 - duck * 0.75);
    const swing = Math.sin(phase), step = Math.cos(phase), breath = Math.sin(clock * 2.2) * 0.026 * (1 - run);
    const stride = run * (fly ? 0.27 : 1) * (1 - duck) * (reducedMotion ? 0.65 : 1);
    const flutter = reducedMotion ? 0 : Math.sin(phase + 1) * stride;
    for (let i = 0; i < limbs.length; i++) {
      const { side, thigh, shin, arm, elbow, tail } = limbs[i];
      const forward = -side * swing * stride;
      thigh.rotation.x = forward * 0.99 + (0.15 * run + (fly ? (i ? -0.3 : 0.98) : 0)) * (1 - duck) + (i ? 0.91 : 0.28) * duck;
      shin.rotation.x = -0.11 - 1.31 * Math.max(0, -side * step + 0.15) * stride - (fly ? (i ? 0.66 : 1.08) : 0) - (i ? 1.86 : 0) * duck;
      arm.rotation.x = -(i ? 0.37 : 0.81) * forward + breath - 0.16 * run + 0.52 * duck;
      arm.rotation.z = side * (0.21 + (fly ? 0.68 : 0) + 0.57 * duck);
      elbow.rotation.x = 0.31 + (i ? 0.77 : 0.99) * run * (1 - duck);
      if (mode === 'teeter') {
        arm.rotation.set(Math.sin(clock * 9 + i * 2) * 1.1, 0, side * (1.38 + Math.cos(clock * 9 + i) * 0.36));
        thigh.rotation.x = -side * 0.2;
      } else if (mode === 'cheer') arm.rotation.z = side * (2.62 + Math.sin(clock * 8) * 0.16);
      tail.rotation.set(-0.28 - 0.59 * run - side * flutter * 0.2 - (fly ? 0.34 : 0) - 1.92 * duck, side * 0.16, side * (0.18 + run * 0.11));
    }
    if (reducedMotion) { stretch = 1; spring = 0; }
    else {
      if (fly !== wasAir || opts.landed) { stretch = fly ? 1.07 : 0.78; spring = fly ? 0.7 : -0.35; }
      const target = fly ? 1 + Math.max(-0.03, Math.min(0.08, vy * 0.006)) : 1;
      for (let i = 0; i < 2; i++) {
        spring += ((target - stretch) * 260 - spring * 16.5) * dt * 0.5;
        stretch += spring * dt * 0.5;
      }
    }
    wasAir = fly;
    // Leave root transforms to the scene so the Observatory can frame and turn the model.
    body.scale.set(1.75 - 0.75 * stretch, stretch, 1.75 - 0.75 * stretch);
    body.position.y = stretch - duck * 0.69 + Math.abs(step) * 0.087 * stride + breath;
    body.rotation.set(-0.19 * run * (1 - duck) + 1.15 * duck + (mode === 'teeter' ? 0.18 + Math.sin(clock * 7) * 0.09 : 0), -roll * 0.31, -roll * 0.29);
    chest.rotation.y = swing * 0.149 * stride;
    head.rotation.set(0.12 * run - 0.04 - 0.42 * duck, -swing * 0.1 * stride + Math.sin(clock * 0.83) * (1 - run) * 0.31, 0);
    tassel.rotation.set(-0.23 - 0.48 * run + flutter * 0.26, 0, -0.23 + Math.sin(clock * 3.3) * 0.14);
    satchel.rotation.z = -0.086 + flutter * 0.055;
    grip.rotation.set(-right.elbow.rotation.x - right.arm.rotation.x * 0.78 + 0.08, 0, -right.arm.rotation.z - 0.25 - duck * 0.78);
    if (relic.id === 'lantern') spinner.rotation.z = Math.sin(clock * 3.2) * 0.17;
    else if (relic.id !== 'quill') spinner.rotation.y = clock * 2;
    if (orbit) orbit.rotation.set(clock * 0.64, clock * 1.3, 0.25);
    if (halo) { halo.rotation.y = clock * 0.52; halo.position.y = 0.89 + Math.sin(clock * 2.7) * 0.047; }
    for (let i = 0; i < folds.length; i++) {
      const wave = reducedMotion ? 0 : Math.sin(clock * (4 + 6 * run) - i * 0.91);
      folds[i].rotation.set((i ? 0.166 * (1 - run) : 0.21 - run * 0.37 - duck * 0.92) + wave * 0.095,
        (i ? 0 : -0.65 + run * 0.27 - roll * 0.41) + wave * 0.061, wave * 0.09);
    }
    scarfMat.emissiveIntensity = 0.24 + fever * 1.05;
    scarfMat.userData.sssUniforms.uSssThickness.value = 0.72 + fever * 0.48;
    staffGemMat.emissiveIntensity = 0.76 + Math.sin(clock * 3.8) * 0.16 + fever * 0.52;
    staffGemMat.userData.sssUniforms.uSssThickness.value = 0.92 + Math.sin(clock * 3.8) * 0.12 + fever * 0.45;
    light.material.uniforms.uOpacity.value = 0.27 + staffGemMat.emissiveIntensity * 0.41;
  }
  pose(0);
  return { root, body, coatL, coatR, armL: left.arm, armR: right.arm, legL: left.thigh, legR: right.thigh,
    scarf, staffGroup, staffGemMat, halo, satchel, pose, dispose: kit.finish(root) };
}

// 31.12.2026: two interleaved paths of faceted crystals, one draw and one reusable
// transform. Absolute time keeps the Observatory's still frame deterministic.
function orbitShards(T, kit, parent, { count, color, radius, y, size, speed }) {
  const geo = new T.SphereGeometry(1, 4, 2);
  const mat = kit.sss(null, {
    color: PALE,
    sssColor: color,
    roughness: 0.18,
    metalness: 0.08,
    thickness: 0.85,
    power: 2.2,
    envMapIntensity: 1.35,
  });
  mat.emissive.set(color);
  mat.emissiveIntensity = 0.66;
  mat.flatShading = true;
  const shards = kit.mount(parent, new T.InstancedMesh(geo, mat, count));
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shards.frustumCulled = false; // The Sentinel's shatter expands past the initial bounds.
  const pose = new T.Object3D();
  return (t, pulse = 0) => {
    const r = radius * (1 + pulse * 0.84);
    for (let i = 0; i < count; i++) {
      const dir = i % 2 ? -1 : 1, a = TAU * i / count + dir * t * speed;
      const s = size * (0.77 + 0.23 * Math.cos(i * 2.4 + t * 1.8));
      pose.position.set(r * Math.sin(a), y + r * (dir * 0.19 + 0.26 * Math.sin(a + dir * 0.8)), r * Math.cos(a));
      pose.rotation.set(0.28 * Math.sin(a), t * 2 + i, dir * 0.38 + 0.19 * Math.cos(a));
      pose.scale.set(s, s * 2.36, s);
      pose.updateMatrix();
      shards.setMatrixAt(i, pose.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
  };
}

export function buildCohesionSentinel(T) {
  const kit = workshop(T, true), { joint, part, box, drum, ring, gem, finish, maps } = kit;
  const group = joint(), float = joint(group), heart = joint(float), rings = [], wings = [];
  const armor = maps.obsidian ? '#d2bdef' : INK, inset = maps.obsidian ? '#fff5ff' : '#66608c';
  kit.surface('obsidian', armor, inset);
  kit.surface('goldTrim', GOLD, PALE);
  const coreMat = kit.sss('obsidian', {
    color: maps.obsidian ? '#ebc9ff' : '#392452',
    sssColor: '#ff9c2c',
    roughness: 0.9,
    metalness: 0.14,
    thickness: 0.88,
    power: 2.3,
    vertexColors: true,
    envMapIntensity: 1.35,
  });
  coreMat.emissive.set('#ff9c2c');
  coreMat.emissiveIntensity = 0.39;
  coreMat.flatShading = true;
  const amber = new T.MeshBasicMaterial({ color: '#ffce61' });
  gem(heart, coreMat, 0.89, 1.15, 0.86);
  // Black crystal armour leaves a bright diamond pupil visible from the stairs.
  for (const side of [-1, 1]) {
    gem(heart, armor, 0.42, 0.88, 0.49, side * 0.49, -0.06, 0.21, 0, 0, -side * 0.38);
    box(heart, GOLD, 0.74, 0.135, 0.16, side * 0.388, 0.24, 0.706, 0, 0, side * 0.42);
    const wing = joint(float, 2.09 * side);
    wings.push(wing);
    box(wing, armor, 0.51, 1.64, 0.58);
    box(wing, inset, 0.32, 1.41, 0.052, 0, 0, 0.301);
    box(wing, amber, 0.051, 0.92, 0.03, 0, -0.02, 0.337);
    gem(wing, PALE, 0.141, 0.209, 0.098, 0, 0.228, 0.354);
    for (const sign of [-1, 1]) {
      box(wing, GOLD, 0.608, 0.134, 0.667, 0, sign * 0.754);
      part(wing, new T.ConeGeometry(0.419, 0.66, 4), inset, 0, sign * 1.142, 0, sign < 0 ? PI : 0, PI / 4);
      gem(wing, amber, 0.065, 0.114, 0.065, 0, 1.5 * sign);
    }
  }
  gem(heart, amber, 0.177, 0.352, 0.15, 0, -0.029, 0.808);
  const pupil = kit.glow(heart, '#ffac38', 1.78, 0.7, 0, -0.029, 0.835);
  const orbit = orbitShards(T, kit, float, { count: 12, color: '#ff8d32', radius: 1.73, y: 0, size: 0.079, speed: 0.72 });
  for (let i = 0; i < 2; i++) {
    const band = joint(float), r = 1.19 + 0.36 * i;
    rings.push(band);
    ring(band, GOLD, r, 0.059);
    ring(band, amber, r - 0.087, 0.014);
    for (let j = 0; j < 12; j++) {
      const a = j * TAU / 12;
      gem(band, j % 3 ? PALE : amber, 0.081, j % 3 ? 0.113 : 0.21, 0.088, -r * Math.sin(a), r * Math.cos(a), 0, 0, 0, a);
    }
  }
  drum(float, GOLD, 0.55, 0.43, 0.158, 8, 0, 1.18);
  for (let i = -2; i <= 2; i++) {
    const h = 0.78 - Math.abs(i) * 0.15;
    part(float, new T.ConeGeometry(0.15, h, 5), amber, i * 0.244, 1.212 + h * 0.5, 0.28 - Math.abs(i) * 0.13, 0, 0, -i * 0.2);
  }
  function update(t, hpRatio = 1, shatterPulse = 0) {
    const pulse = clamp(shatterPulse), fury = 1 - clamp(hpRatio);
    float.position.y = Math.sin(t * 1.91) * 0.123;
    heart.rotation.y = Math.sin(t * 1.64) * 0.27;
    heart.scale.setScalar(1 - pulse * 0.84);
    coreMat.emissiveIntensity = 0.39 + Math.sin(t * 3) * 0.14 + fury * 0.25 + pulse * 2.1;
    coreMat.userData.sssUniforms.uSssThickness.value = 0.88 + Math.sin(t * 3) * 0.1 + fury * 0.45 + pulse * 1.1;
    pupil.material.uniforms.uOpacity.value = 0.49 + 0.36 * coreMat.emissiveIntensity;
    orbit(t, pulse);
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1;
      rings[i].rotation.set(sign * (0.29 + Math.sin(t * 1.4) * 0.12), sign * 0.53, sign * (t * (0.72 + 0.23 * i + fury) + pulse * 2));
      rings[i].scale.setScalar(1 + pulse * 0.66);
      wings[i].position.set(sign * (2.09 + pulse * 1.6), Math.sin(t * 2.36 + i * PI) * 0.16, 0);
      wings[i].rotation.z = -sign * (0.24 + 0.06 * Math.sin(t * 1.9) + pulse);
    }
  }
  update(0);
  return { group, coreMat, rings, wings, update, dispose: finish(group) };
}

export function buildUpdraftPad(T) {
  const { joint, box, drum, ring, finish } = workshop(T);
  const group = joint(), rings = [];
  const cyan = new T.MeshBasicMaterial({ color: '#48edff' });
  drum(group, '#4c537c', 1.19, 1.31, 0.17, 16);
  drum(group, INK, 1.027, 1.12, 0.086, 16, 0, 0.115);
  ring(group, GOLD, 1.076, 0.062, 0, 0.154, 0, PI / 2);
  ring(group, cyan, 0.851, 0.026, 0, 0.168, 0, PI / 2);
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16;
    box(group, i % 4 ? '#929ec3' : GOLD, 0.348, 0.128, 0.146, Math.sin(a) * 1.185, 0.099, Math.cos(a) * 1.185, 0, a);
  }
  for (const z of [-0.28, 0.16]) for (const side of [-1, 1]) {
    box(group, cyan, 0.642, 0.049, 0.141, side * 0.246, 0.197, z, 0, -side * 0.63);
  }
  for (let i = 0; i < 3; i++) {
    const band = joint(group), mat = new T.MeshBasicMaterial({ color: i === 1 ? '#ffcd58' : '#50ecff', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    ring(band, mat, 1, 0.04, 0, 0, 0, PI / 2);
    rings.push(band);
  }
  function update(t) {
    for (let i = 0; i < rings.length; i++) {
      const k = (t * 0.81 + i / 3) % 1, band = rings[i];
      band.position.y = 0.21 + k * 1.36;
      band.scale.setScalar(1.12 - k * 0.57);
      band.children[0].material.opacity = 0.86 * (1 - k);
    }
  }
  const dispose = finish(group);
  update(0);
  return { group, rings, update, dispose };
}

// A fork cut into the fly keeps the two gold-edged tails on the same strip of cloth.
function spirePennants(T, kit, group, count) {
  const geo = new T.PlaneGeometry(0.43, 0.198, 10, 4).translate(0.215, 0, 0);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const notch = 1 - Math.abs(uv.getY(i) * 2 - 1);
    position.setX(i, position.getX(i) - 0.13 * notch * uv.getX(i) ** 3);
  }
  const mat = createWindBannerShader(T, { anchor: 'left', baseColor: '#ac2450', tipColor: '#ffcf66', sway: 0.063, speed: 2.15 });
  return kit.mount(group, new T.InstancedMesh(geo, mat, count));
}

// The tower stands on y=0. Each named storey turns with the caller's group, with its
// chapter number available on the pivot for a gallery that wants to pick a storey.
export function buildSpireDiorama(T, progress = {}) {
  const kit = workshop(T, true), { joint, part, box, drum, ring, gem, finish } = kit;
  const group = joint(), rings = [], clouds = [];
  // The first courtyard is open before the player has earned a single pennant.
  const unlocked = Math.max(1, Math.min(5, Number(progress.unlockedChapters ?? progress.chapters) || 1));
  const completed = progress.chapters ?? (progress.summited ? 5 : progress.unlockedChapters);
  const conquered = Math.max(0, Math.min(5, Math.floor(Number(completed) || 0)));
  const flags = conquered ? spirePennants(T, kit, group, conquered * 2) : null;
  const pole = new T.Object3D();
  const stars = Math.max(0, Math.min(12, Number(progress.stars) || 0));
  const lit = new T.MeshBasicMaterial({ color: '#ffcf6d' }), blue = new T.MeshBasicMaterial({ color: '#8be3ff' });
  const beaconGlow = progress.summited ? '#ffcf52' : '#ff9346';
  const beaconMat = kit.sss(null, {
    color: PALE,
    sssColor: beaconGlow,
    roughness: 0.16,
    metalness: 0.08,
    thickness: 0.9,
    power: 2.2,
    envMapIntensity: 1.4,
  });
  beaconMat.emissive.set(beaconGlow);
  beaconMat.flatShading = true;
  const stone = '#7d8ab2', edge = '#c2cce8', shade = '#424769', roof = '#263665';
  const plinth = kit.maps.obsidian ? '#dbe0ff' : shade;
  kit.surface('ashlar', stone, edge, shade, roof, '#535d85', '#293658');
  kit.surface('goldTrim', GOLD, PALE);
  kit.surface('obsidian', plinth);
  const names = ['Foundation Courtyard', "Scholar's Gallery", 'Rhetoric Spire', 'Grand Observatory', 'Band 9 Citadel Crown'];
  const radii = [1.39, 1.14, 0.931, 0.809, 0.609], level = 0.99, base = 0.38;
  const stairAngle = u => u * 2.53 - 0.7;
  drum(group, plinth, 1.98, 1.63, 0.21, 16, 0, 0.105);
  drum(group, GOLD, 1.993, 1.969, 0.052, 16, 0, 0.234);
  drum(group, stone, 1.935, 2.065, 0.127, 16, 0, 0.314);
  ring(group, GOLD, 1.8, 0.026, 0, base, 0, PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    gem(group, i < stars ? lit : shade, 0.073, 0.092, 0.054, 1.976 * Math.sin(a), 0.237, 1.976 * Math.cos(a), 0, a);
  }

  for (let floor = 0; floor < 5; floor++) {
    const r = radii[floor], y = base + floor * level, open = floor < unlocked;
    const tier = joint(group, 0, y);
    tier.name = names[floor];
    tier.userData.chapter = floor + 1;
    const count = floor === 0 ? 12 : 8, half = PI / count, face = r * Math.cos(half);
    const wall = open ? stone : '#535d85', trim = open ? GOLD : stone;
    drum(tier, wall, r, r, level, count, 0, level / 2, 0, 0, half);
    drum(tier, shade, r + 0.052, r + 0.095, 0.123, count, 0, 0.061, 0, 0, half);
    drum(tier, edge, r + 0.126, r, 0.115, count, 0, 0.887, 0, 0, half);
    drum(tier, trim, r + 0.123, r + 0.123, 0.05, count, 0, 0.951, 0, 0, half);
    if (open) kit.glow(tier, blue.color, 0.57, 0.62, 0, 0.593, face + 0.078);
    if (floor < conquered) {
      // Anchor two poles in the finials, skipping buttresses beside the stairs.
      const stair = stairAngle(floor + 1.386 / level);
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1;
        let a = sign * (PI / 2 - half);
        if (Math.cos(a - stair) > 0.77) a += sign * 4 * half;
        const x = (r + 0.052) * Math.sin(a), z = (r + 0.052) * Math.cos(a);
        drum(tier, GOLD, 0.014, 0.021, 0.398, 6, x, 1.33, z);
        gem(tier, PALE, 0.037, 0.064, 0.037, x, 1.543, z);
        pole.position.set(x, y + 1.386, z);
        pole.rotation.y = a - PI / 2;
        pole.updateMatrix();
        flags.setMatrixAt(floor * 2 + i, pole.matrix);
      }
    }
    for (let i = 0; i < count; i++) {
      const a = i * 2 * half, sin = Math.sin(a), cos = Math.cos(a);
      // Local tangential offsets keep the masonry flush with each octagonal face.
      const tile = (c, w, h, d, x, v, radius, angle = 0) => box(tier, c, w, h, d, radius * sin + x * cos, v, radius * cos - x * sin, 0, a, angle);
      const w = Math.min(0.216, r * 0.237), glass = open ? lit : '#293658';
      tile(shade, w * 2.42, 0.44, 0.049, 0, 0.383, face);
      tile(glass, w * 1.91, 0.397, 0.041, 0, 0.389, face + 0.026);
      // Pointed head, mullions, coloured transom and central roundel.
      tile(glass, w * 1.375, w * 1.375, 0.036, 0, 0.582, face + 0.026, PI / 4);
      tile(shade, 0.026, 0.56, 0.038, 0, 0.471, face + 0.046);
      tile(shade, 2.02 * w, 0.028, 0.036, 0, 0.482, face + 0.05);
      gem(tier, open ? blue : stone, 0.059, 0.076, 0.052, (face + 0.078) * sin, 0.593, (face + 0.078) * cos);
      for (const sign of [-1, 1]) {
        tile(edge, 0.041, 0.441, 0.079, sign * w, 0.373, face + 0.058);
        tile(edge, 0.044, 1.55 * w, 0.074, sign * w * 0.51, 0.579 + w * 0.51, face + 0.058, sign * PI / 4);
      }
      const b = a + half, bx = Math.sin(b), bz = Math.cos(b);
      box(tier, wall, 0.144, 0.981, 0.214, (r + 0.029) * bx, 0.482, (r + 0.029) * bz, 0, b);
      box(tier, edge, 0.115, 0.752, 0.147, (r + 0.155) * bx, 0.397, (r + 0.155) * bz, -0.324, b);
      part(tier, new T.ConeGeometry(0.126, 0.328, 5), floor === 4 ? trim : roof, (r + 0.052) * bx, 1.083, (r + 0.052) * bz, 0, b);
      if (floor === 0) {
        const radius = 1.657;
        drum(tier, edge, 0.062, 0.092, 0.679, 8, radius * bx, 0.339, radius * bz);
        drum(tier, trim, 0.113, 0.083, 0.079, 8, radius * bx, 0.661, radius * bz);
        for (let j = 0; j < 8; j++) {
          const arc = PI * (j + 0.5) / 8;
          tile(edge, 0.193, 0.082, 0.146, 0.43 * Math.cos(arc), 0.66 + 0.252 * Math.sin(arc),
            radius * Math.cos(half), -Math.atan2(0.252 * Math.cos(arc), 0.43 * Math.sin(arc)));
        }
      }
    }
    if (open && floor >= 2) {
      const band = joint(group, 0, y + 0.56);
      rings.push(band);
      ring(band, GOLD, r + 0.574, 0.021, 0, 0, 0, PI / 2);
      ring(band, PALE, r + 0.517, 0.009, 0, 0, 0, PI / 2);
      for (let i = 0; i < 12; i++) {
        const a = i * PI / 6;
        gem(band, i % 3 ? GOLD : lit, 0.036, i % 3 ? 0.046 : 0.087, 0.036, (r + 0.574) * Math.sin(a), 0, (r + 0.574) * Math.cos(a));
      }
    }
  }
  if (flags) flags.instanceMatrix.needsUpdate = true;
  // Overlapping outer treads and a thin continuous brass handrail spiral up the taper.
  for (let i = 0; i < 144; i++) {
    const u = i / 144 * 5, a = stairAngle(u), k = Math.floor(u);
    const r = (1 - u + k) * radii[k] + (u - k) * radii[Math.min(k + 1, 4)] + 0.339;
    const x = Math.sin(a), z = Math.cos(a), y = base + u * level;
    box(group, i % 2 ? stone : edge, r * 0.117, 0.078, 0.363, x * r, y, z * r, 0, a);
    box(group, GOLD, (r + 0.155) * 0.115, 0.024, 0.028, x * (r + 0.155), y + 0.147, z * (r + 0.155), 0, a, Math.atan2(0.034, r * 0.09));
    if (i % 4 === 0) box(group, shade, 0.036, 0.154, 0.036, x * (r + 0.155), y + 0.067, z * (r + 0.155), 0, a);
  }
  const crown = base + level * 5;
  part(group, new T.ConeGeometry(0.714, 0.884, 8), roof, 0, crown + 0.442);
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4;
    box(group, GOLD, 0.032, 1.119, 0.042, Math.sin(a) * 0.355, crown + 0.448, Math.cos(a) * 0.355, -0.671, a);
  }
  drum(group, GOLD, 0.032, 0.11, 0.428, 8, 0, crown + 0.969);
  gem(group, beaconMat, 0.122, 0.213, 0.122, 0, crown + 1.263);
  const beacon = kit.glow(group, beaconMat.emissive, 1.39, 0.65, 0, crown + 1.263);
  const orbit = orbitShards(T, kit, group, { count: 8, color: '#ffbe4c', radius: 0.48, y: crown + 1.18, size: 0.042, speed: 0.47 });
  if (progress.summited) ring(group, lit, 0.274, 0.018, 0, crown + 1.26, 0, 1.182);
  for (let i = 0; i < 6; i++) {
    const cloud = joint(group);
    clouds.push(cloud);
    for (let j = -2; j <= 2; j++) {
      const size = 0.407 - 0.094 * Math.abs(j);
      part(cloud, new T.IcosahedronGeometry(size, 1).scale(1.37, 0.65, 1), j % 2 ? '#c1ccec' : '#e2e6ff', j * 0.313, -0.074 * Math.abs(j), Math.sin(i + j) * 0.15);
    }
  }
  function update(t) {
    beaconMat.emissiveIntensity = (progress.summited ? 1.25 : 0.48) + 0.016 * stars + Math.sin(t * 2.64) * 0.194;
    beaconMat.userData.sssUniforms.uSssThickness.value = (progress.summited ? 1.15 : 0.78) + 0.015 * stars + Math.sin(t * 2.64) * 0.12;
    beacon.material.uniforms.uOpacity.value = 0.31 + beaconMat.emissiveIntensity * 0.37;
    if (flags) flags.material.uniforms.uTime.value = t;
    orbit(t);
    for (let i = 0; i < rings.length; i++) {
      rings[i].rotation.set(0.311 + Math.sin(t * 0.53 + i) * 0.101, t * (i % 2 ? -0.46 : 0.368), i % 2 ? -0.316 : 0.315, 'YXZ');
    }
    for (let i = 0; i < clouds.length; i++) {
      const a = i * TAU / clouds.length + t * 0.054, r = 2.047 + (i % 3) * 0.15;
      clouds[i].position.set(Math.sin(a) * r, 0.04 + Math.sin(t * 0.51 + i * 2.1) * 0.157, Math.cos(a) * r);
      clouds[i].rotation.y = a;
      clouds[i].scale.setScalar(0.76 + (i % 3) * 0.111);
    }
  }
  update(0);
  return { group, rings, clouds, beaconMat, update, dispose: finish(group) };
}
