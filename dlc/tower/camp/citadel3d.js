// Citadel 3D Observatory & Scholar Relic Forge:
// Interactive 3D Spire turntable diorama, live 3D Scholar pedestal customizer,
// and 40 examiner-grade Band 6 -> Band 9 IELTS Cohesion Masterclass upgrade drills.
import * as T from '../run/three.js';
import {
  applyFilmicRenderer, createGothicTextures, createPbrMaterial, createHdriSky,
  createPlanarReflection, createPostPipeline, createContactShadow, createReflectiveFloorShader,
  createVolumetricShaft, createBloomHalo, createFireflyField,
} from '../run/visuals3d.js';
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

const LIGHTING = {
  twilight: {
    label: 'Twilight', sky: 0x0c1230, bounce: 0xb7caff, ground: 0x493060, ambient: 1.35,
    key: 0xffdfaf, strength: 2.45, rim: 0x64d9ff, edge: 2.2, sheen: 0x9486ff, warm: 0xffbf60,
  },
  dawn: {
    label: 'Dawn Gold', sky: 0x352038, bounce: 0xffedd5, ground: 0x703d53, ambient: 1.56,
    key: 0xffce89, strength: 3.1, rim: 0xff99a6, edge: 1.85, sheen: 0xffab80, warm: 0xffda79,
  },
  storm: {
    label: 'Citadel Storm', sky: 0x080e22, bounce: 0x92acff, ground: 0x312653, ambient: 1.1,
    key: 0xc2eaff, strength: 2.12, rim: 0xb081ff, edge: 3.35, sheen: 0x47daff, warm: 0xff8556,
  },
};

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
    :where(#tower-obs3d .obs3d-stage-tag){position:absolute;z-index:2;top:10px;left:12px;padding:4px 11px;border-radius:999px;background:rgba(7,12,32,.78);border:1px solid rgba(255,209,102,.38);color:#ffd166;font-size:12px;font-weight:700;pointer-events:none;max-width:calc(100% - 140px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
    :where(#tower-obs3d .obs3d-lights){width:max-content;}
    @media(max-width:700px){#tower-obs3d .obs3d-hint{display:none;}}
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
      if (!child.isMesh || !child.geometry || child.material?.transparent) return;
      const geo = child.isInstancedMesh ? child : child.geometry;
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

// 31.12.2026 - Both displays meet the stone at y=0. The Spire's floating clouds
// dip below its foot, so its bounding box is only for framing the camera.
function buildSculptedPedestal(group, textures, spire) {
  const pedestalRadius = spire ? 2.85 : 1.23;
  const pedestalTopY = 0;
  textures.ashlar?.repeat.set(5, 0.5);
  textures.ashlarNormal?.repeat.set(5, 0.5);
  textures.ashlarRough?.repeat.set(5, 0.5);
  textures.goldTrim?.repeat.set(8, 1);
  textures.goldTrimNormal?.repeat.set(8, 1);
  textures.goldTrimRough?.repeat.set(8, 1);
  const slate = createPbrMaterial(T, textures, 'ashlar', { color: 0x5d6ea8, normalScale: 0.95, envMapIntensity: 0.85 });
  const stone = createPbrMaterial(T, textures, 'obsidian', { color: textures.obsidian ? 0xffffff : 0x1d274e, normalScale: 0.6, envMapIntensity: 1.32 });
  const gold = createPbrMaterial(T, textures, 'goldTrim', { color: 0xffe5a0, emissive: 0x623810, emissiveIntensity: 0.34, metalness: 0.88, envMapIntensity: 1.5 });

  function drum(top, bottom, h, y, material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 48), material);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const baseRadius = pedestalRadius + 0.36;
  drum(pedestalRadius + 0.23, baseRadius, 0.18, -0.33, stone);
  drum(pedestalRadius + 0.04, pedestalRadius + 0.22, 0.16, -0.16, slate);
  const pedestalTopMesh = drum(pedestalRadius, pedestalRadius + 0.05, 0.08, -0.04, stone);

  function ring(r, y, tube, material) {
    const mesh = new T.Mesh(new T.TorusGeometry(r, tube, 8, 64), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
    group.add(mesh);
    return mesh;
  }
  ring(pedestalRadius, -0.008, 0.031, gold);
  const rune = new T.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false });
  const pulseRing = ring(pedestalRadius + 0.11, -0.067, 0.014, rune);
  const crystal = new T.MeshBasicMaterial();
  ring(pedestalRadius + 0.26, -0.24, 0.013, crystal);

  const lampX = pedestalRadius * 0.87, lampY = spire ? 0.34 : 0.21, lampZ = -pedestalRadius * 0.26;
  const floor = createReflectiveFloorShader(T, {
    radius: pedestalRadius, baseColor: 0x141931, reflectivity: 0.65, opacity: 0.74,
    warmPos1: [-lampX, lampY, lampZ], warmPos2: [lampX, lampY, lampZ],
  });
  const disc = new T.PlaneGeometry(pedestalRadius * 2, pedestalRadius * 2);
  const reflection = new T.Mesh(disc, floor);
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = 0.004;
  reflection.renderOrder = -2;
  group.add(reflection);
  const planar = createPlanarReflection(T, {
    size: pedestalRadius * 2.02, resolution: 384, planeY: pedestalTopY + 0.012,
    radius: pedestalRadius * 0.94, tint: 0x7c86d4, reflectivity: 0.42, ripple: 0.003, opacity: 0.48,
  });
  group.add(planar.mesh);
  let glass = null;
  if (textures.stainedCaustic) {
    glass = new T.Mesh(disc, new T.MeshBasicMaterial({
      map: textures.stainedCaustic, transparent: true, blending: T.AdditiveBlending,
      opacity: 0.36, depthWrite: false, toneMapped: false,
    }));
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 0.014;
    glass.renderOrder = 0;
    group.add(glass);
  }
  const contactShadowMesh = createContactShadow(T, textures.contactShadow, {
    radius: spire ? pedestalRadius : 0.93, opacity: spire ? 0.94 : 0.74, y: 0.016,
  });
  group.add(contactShadowMesh);
  const planarHide = [pedestalTopMesh, reflection, glass, contactShadowMesh].filter(Boolean);

  // The two crystals and their reflections share positions and a single animated tint.
  crystal.color = floor.uniforms.uWarmColor.value;
  rune.color = floor.uniforms.uSheenColor.value;
  const socket = new T.CylinderGeometry(lampY * 0.45, lampY * 0.68, lampY * 0.55, 8);
  const gem = new T.IcosahedronGeometry(lampY * 0.36, 0);
  for (const source of [floor.uniforms.uWarmPos1, floor.uniforms.uWarmPos2]) {
    const foot = new T.Mesh(socket, gold);
    foot.position.copy(source.value);
    foot.position.y = lampY * 0.275;
    const beacon = new T.Mesh(gem, crystal);
    beacon.scale.y = 1.55;
    beacon.position.copy(source.value);
    const glow = createBloomHalo(T, textures.bloomHalo, { size: lampY * 4.4, opacity: 0.82 });
    glow.material.uniforms.uColor.value = crystal.color;
    glow.position.copy(source.value);
    group.add(foot, beacon, glow);
  }

  let pulse = 0;
  return {
    baseRadius, warm: crystal.color, sheen: rune.color, planar, planarHide,
    triggerPulse() { pulse = 1; },
    update(t, dt, motionOn) {
      floor.uniforms.uTime.value = t;
      pulse = motionOn ? Math.max(0, pulse - dt * 2.2) : 0;
      pulseRing.scale.set(1 + pulse * 0.1, 1 + pulse * 0.1, 1);
      rune.opacity = 0.7 + pulse * 0.3;
    },
  };
}

function lightModel(root) {
  root.traverse(node => {
    if (!node.isMesh || (!node.material.isMeshLambertMaterial && !node.material.isMeshStandardMaterial) || node.material.transparent) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

function buildStudio(scene, spire, summitY) {
  const textures = createGothicTextures(T);
  const group = new T.Group();
  const rig = new T.Group();
  scene.add(group);
  group.add(rig);
  const pedestal = buildSculptedPedestal(group, textures, spire);
  const center = spire ? 3.1 : 1.2;
  const hemi = new T.HemisphereLight();
  const key = new T.DirectionalLight();
  const rim = new T.DirectionalLight();
  key.position.set(5.5, center + 9, 7);
  key.target.position.y = center;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const span = spire ? 5.2 : 2.4;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 24 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00016;
  key.shadow.normalBias = spire ? 0.016 : 0.008;
  key.shadow.radius = 2.5;
  rim.position.set(-5, 4, -7);
  rig.add(key, key.target, rim, hemi);

  const shafts = [];
  for (const side of [-1, 1]) {
    const shaft = createVolumetricShaft(T, textures.godRay, {
      height: center * 3.9, radiusTop: center * 0.19, radiusBottom: center * 0.74,
      opacity: side < 0 ? 0.23 : 0.17,
    });
    shaft.position.set(side * center * 1.14, center * 1.2, -center * 0.65);
    shaft.rotation.z = -side * 0.32;
    shaft.material.uniforms.uColor.value = side < 0 ? rim.color : pedestal.sheen;
    rig.add(shaft);
    shafts.push(shaft);
  }
  const haze = createBloomHalo(T, textures.bloomHalo, { size: center * 5.6, opacity: 0.24 });
  haze.position.set(0, center, -center * 1.9);
  haze.material.uniforms.uColor.value = pedestal.sheen;
  haze.material.uniforms.uLift.value = 0;
  rig.add(haze);
  if (spire) {
    // Keep a broad outer glow around the smaller pulsing beacon on the model.
    const crown = createBloomHalo(T, textures.bloomHalo, { size: 2.5, opacity: 0.31 });
    crown.position.y = summitY - 0.18;
    crown.material.uniforms.uColor.value = pedestal.warm;
    group.add(crown);
  }
  const fireflies = createFireflyField(T, {
    count: spire ? 78 : 56, size: spire ? 5.8 : 2.45,
    bounds: spire ? [16, 8.8, 8] : [7.8, 3.9, 3.5], center: [0, center, 0],
  });
  group.add(fireflies.points);
  const tint = new T.Color();
  const planarTint = new T.Color(0x7c86d4);
  return {
    baseRadius: pedestal.baseRadius,
    planar: pedestal.planar,
    planarHide: pedestal.planarHide,
    triggerPulse: pedestal.triggerPulse,
    illuminate(preset, k) {
      scene.background.lerp(tint.set(preset.sky), k);
      scene.fog.color.copy(scene.background);
      hemi.color.lerp(tint.set(preset.bounce), k);
      hemi.groundColor.lerp(tint.set(preset.ground), k);
      hemi.intensity += (preset.ambient - hemi.intensity) * k;
      key.color.lerp(tint.set(preset.key), k);
      key.intensity += (preset.strength - key.intensity) * k;
      rim.color.lerp(tint.set(preset.rim), k);
      rim.intensity += (preset.edge - rim.intensity) * k;
      pedestal.sheen.lerp(tint.set(preset.sheen), k);
      pedestal.warm.lerp(tint.set(preset.warm), k);
      planarTint.set(0x7c86d4).lerp(pedestal.sheen, 0.45);
      pedestal.planar.setTint(planarTint);
      fireflies.setColors(pedestal.warm, rim.color);
    },
    update(t, dt, motionOn, azimuth) {
      // Keep the beams behind the silhouette through a full revolution.
      rig.rotation.y = azimuth;
      pedestal.update(t, dt, motionOn);
      for (const shaft of shafts) shaft.material.uniforms.uTime.value = t;
      fireflies.update(dt, t, !motionOn);
    },
    dispose() {
      group.removeFromParent();
      pedestal.planar.dispose();
      fireflies.dispose();
      key.dispose();
      rim.dispose();
      disposeObjectTree(group);
      textures.dispose();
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
        float a = (1.0 - smoothstep(0.08, 0.5, d)) * 0.78 * vTwinkle;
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
        <div class="obs3d-lights" role="group" aria-label="Studio lighting">
          ${Object.entries(LIGHTING).map(([id, preset]) =>
            `<button type="button" data-lighting="${id}" aria-pressed="${id === 'twilight'}">${preset.label}</button>`
          ).join('')}
        </div>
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
  let studio = null;
  let hdri = null;
  let planar = null;
  let post = null;
  let lightingId = 'twilight';
  let fadeLeft = 0;
  let spinBlur = 0;
  const postBlurDir = [0, 0];
  const postOpts = { motionBlur: 0, blurDir: postBlurDir };
  let spireDiorama = null;
  let spireBounds = { minY: 0, maxY: 6.6, centerY: 3.3, radius: 3.8 };
  let heroObj = null;
  let heroBounds = { minY: 0, maxY: 2.6, centerY: 1.3, radius: 1.6 };
  let starfield = null;
  let webglFailed = false;
  let resizeObs = null;
  let topSlope, bottomSlope, sideSlope;
  let needsFrame = true;

  const orbit = {
    azimuth: 0.48,
    elevation: 0.3,
    velAz: 0,
    velElev: 0,
    coast: 0,
    pause: 0,
    targetAz: 0,
    targetElev: 0,
    targetYOffset: 0,
    curYOffset: 0,
    dragging: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
  };

  function resizeRenderer() {
    if (!renderer || !camera || stageWrap.hidden) return;
    needsFrame = true;
    const rect = stageWrap.getBoundingClientRect();
    const w = Math.max(160, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post?.resize(w, h, dpr);

    // Reserve space only where the labels actually cross the model on narrow screens.
    const middle = rect.left + rect.width / 2;
    const tag = stageTag.getBoundingClientRect();
    const pills = $('.obs3d-lights').getBoundingClientRect();
    const headroom = tag.right > middle - h * 0.12 ? tag.bottom - rect.top + 6 : h * 0.09;
    const footroom = pills.left < middle + h * 0.24 ? rect.bottom - pills.top + 5 : h * 0.08;
    const slope = Math.tan(camera.fov * Math.PI / 360);
    topSlope = slope * Math.max(0.4, 1 - 2 * headroom / h);
    bottomSlope = slope * Math.max(0.4, 1 - 2 * footroom / h);
    sideSlope = slope * camera.aspect * 0.92;
  }

  function setLighting(id) {
    if (done || typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(LIGHTING, id) || lightingId === id) return lightingId;
    lightingId = id;
    needsFrame = true;
    root.querySelectorAll('[data-lighting]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lighting === id));
    });
    const skyPreset = id === 'dawn' ? 'dawn' : id === 'storm' ? 'storm' : 'twilight';
    hdri?.setPreset(skyPreset);
    post?.setPreset(skyPreset);
    fadeLeft = studio && !prefersReduced() ? 0.72 : 0;
    if (!fadeLeft) studio?.illuminate(LIGHTING[id], 1);
    return lightingId;
  }

  root.querySelectorAll('[data-lighting]').forEach(btn => {
    btn.addEventListener('click', () => {
      tone('tick');
      setLighting(btn.dataset.lighting);
    });
  });

  function releaseModel(model, object) {
    object?.removeFromParent();
    if (model?.dispose) model.dispose();
    else disposeObjectTree(object);
  }

  function mountHeroModel(spec) {
    if (!scene || currentTab !== 'relics') return;
    releaseModel(heroObj, heroObj?.root);
    heroObj = buildScholarHero(T, spec);
    const figure = heroObj.root;
    // Local -Z is forward in run/models3d.js. Face the default camera.
    figure.rotation.y = Math.PI;
    lightModel(figure);
    scene.add(figure);
    heroBounds = measureObjectBounds(figure, { minY: 0, maxY: 2.6 });
    figure.position.y = -heroBounds.minY;
    needsFrame = true;
    studio?.triggerPulse();
  }

  // 31.12.2026 - Only the visible turntable owns GPU resources. The drills need
  // no WebGL context on entry, and can change the next Spire's unlocked floors.
  function disposeStage() {
    cancelAnimationFrame(raf);
    raf = 0;
    endDrag();
    releaseModel(spireDiorama, spireDiorama?.group);
    releaseModel(heroObj, heroObj?.root);
    spireDiorama = heroObj = null;
    post?.dispose();
    hdri?.dispose();
    planar?.dispose();
    post = hdri = planar = null;
    studio?.dispose();
    starfield?.dispose();
    studio = starfield = scene = null;
    renderer?.renderLists?.dispose();
  }

  function mountStage() {
    if (scene || webglFailed) return;
    try {
      if (!renderer) {
        renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        applyFilmicRenderer(T, renderer, { exposure: 1.12, shadows: true });
        camera = new T.PerspectiveCamera(38, 16 / 9, 0.1, 100);
        if (typeof ResizeObserver !== 'undefined') {
          resizeObs = new ResizeObserver(resizeRenderer);
          resizeObs.observe(stageWrap);
        }
        window.addEventListener('resize', resizeRenderer);
      }
      scene = new T.Scene();
      scene.background = new T.Color();
      scene.fog = new T.Fog(0x091028, 22, 56);
      const skyPreset = lightingId === 'dawn' ? 'dawn' : lightingId === 'storm' ? 'storm' : 'twilight';
      hdri = createHdriSky(T, renderer, { preset: skyPreset, scene, applyBackground: false });
      starfield = buildStudioStarfield();
      scene.add(starfield.points);
      const spire = currentTab === 'spire';
      if (spire) {
        spireDiorama = buildSpireDiorama(T, progress);
        lightModel(spireDiorama.group);
        scene.add(spireDiorama.group);
        spireBounds = measureObjectBounds(spireDiorama.group, spireBounds);
      } else {
        mountHeroModel(previewSpec);
      }
      studio = buildStudio(scene, spire, spireBounds.maxY);
      planar = studio.planar;
      post = createPostPipeline(T, renderer, scene, camera, {
        preset: skyPreset, bloomStrength: 0.25, bloomThreshold: 0.78,
        vignette: 0.2, saturation: 1.07, contrast: 1.04, reducedMotion: prefersReduced(),
      });
      studio.illuminate(LIGHTING[lightingId], 1);
      fadeLeft = 0;
      spinBlur = 0;
      lastTs = performance.now();
      raf = requestAnimationFrame(tick3D);
    } catch (_) {
      disposeStage();
      webglFailed = true;
      fallbackBox.hidden = false;
      canvas.hidden = true;
      $('.obs3d-lights').hidden = true;
      $('[data-reset-orbit]').hidden = true;
    }
  }

  function resetOrbitForTab(tab) {
    endDrag();
    orbit.velAz = orbit.velElev = orbit.coast = 0;
    orbit.azimuth = orbit.targetAz = tab === 'relics' ? 0.28 : 0.52;
    orbit.elevation = orbit.targetElev = tab === 'relics' ? 0.21 : 0.26;
    orbit.targetYOffset = orbit.curYOffset = 0;
    orbit.pause = 1;
    needsFrame = true;
  }

  function focusChapterOnSpire(chapterId) {
    selectedChapter = clamp(Number(chapterId) || 1, 1, 5);
    const span = Math.max(2, spireBounds.maxY - spireBounds.minY);
    const frac = (selectedChapter - 1) / 4;
    const turn = 0.35 + (selectedChapter - 1) * 0.95 - orbit.azimuth;
    orbit.targetYOffset = (frac - 0.5) * span * 0.39;
    orbit.targetAz = orbit.azimuth + Math.atan2(Math.sin(turn), Math.cos(turn));
    orbit.targetElev = 0.16 + frac * 0.24;
    orbit.velAz = orbit.velElev = orbit.coast = 0;
    orbit.pause = 2.4;
    needsFrame = true;
    renderSpirePanel();
  }

  // Closed-form critical damping stays stable at both 30 and 120 Hz.
  function spring(axis, velocity, target, speed, dt) {
    const offset = orbit[axis] - target;
    const impulse = (orbit[velocity] + speed * offset) * dt;
    const decay = Math.exp(-speed * dt);
    orbit[axis] = target + (offset + impulse) * decay;
    orbit[velocity] = (orbit[velocity] - speed * impulse) * decay;
  }

  function updateOrbit(dt, motionOn) {
    if (!motionOn) {
      orbit.velAz = orbit.velElev = orbit.coast = 0;
      orbit.azimuth = orbit.targetAz;
      orbit.elevation = orbit.targetElev;
      orbit.curYOffset = orbit.targetYOffset;
      return;
    }
    if (!orbit.dragging) {
      orbit.pause = Math.max(0, orbit.pause - dt);
      const spin = orbit.pause ? 0 : currentTab === 'relics' ? 0.16 : 0.11;
      const decay = Math.exp(-5.8 * dt);
      orbit.targetAz += spin * dt + (orbit.coast - spin) * (1 - decay) / 5.8;
      orbit.coast = spin + (orbit.coast - spin) * decay;
    }
    const speed = orbit.dragging ? 42 : 12;
    spring('azimuth', 'velAz', orbit.targetAz, speed, dt);
    spring('elevation', 'velElev', orbit.targetElev, speed, dt);
    orbit.curYOffset += (orbit.targetYOffset - orbit.curYOffset) * (1 - Math.exp(-6 * dt));
  }

  // ---------- 360° Drag-to-Orbit Pointer Handlers ----------
  stageWrap.addEventListener('pointerdown', e => {
    if (!studio || orbit.dragging || e.target.closest('button, .obs3d-lights')) return;
    orbit.dragging = true;
    orbit.pointerId = e.pointerId;
    orbit.lastX = e.clientX;
    orbit.lastY = e.clientY;
    orbit.velAz = orbit.velElev = orbit.coast = 0;
    orbit.targetAz = orbit.azimuth;
    orbit.targetElev = orbit.elevation;
    try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
  });
  stageWrap.addEventListener('pointermove', e => {
    if (!orbit.dragging || e.pointerId !== orbit.pointerId) return;
    const dx = e.clientX - orbit.lastX;
    const dy = e.clientY - orbit.lastY;
    orbit.lastX = e.clientX;
    orbit.lastY = e.clientY;
    needsFrame = true;
    orbit.targetAz -= dx * 0.0115;
    const minEl = currentTab === 'relics' ? 0.04 : 0.08;
    const maxEl = currentTab === 'relics' ? 0.64 : 0.86;
    orbit.targetElev = clamp(orbit.targetElev + dy * 0.0075, minEl, maxEl);
  });
  function endDrag(e) {
    if (!orbit.dragging || (e && orbit.pointerId !== e.pointerId)) return;
    orbit.dragging = false;
    orbit.pause = 1.7;
    orbit.coast = e?.type === 'pointerup' && !prefersReduced() ? clamp(orbit.velAz, -4, 4) : 0;
    orbit.velAz = orbit.velElev = 0;
    try { if (orbit.pointerId != null) stageWrap.releasePointerCapture(orbit.pointerId); } catch (_) {}
    orbit.pointerId = null;
  }
  stageWrap.addEventListener('pointerup', endDrag);
  stageWrap.addEventListener('pointercancel', endDrag);
  stageWrap.addEventListener('lostpointercapture', endDrag);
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
        if (correct) {
          solvedIds.add(id);
          persistMasterclass();
          tone('correct', Math.min(5, solvedIds.size));
        } else {
          tone('wrong', 0);
        }
        progress = computeProgress();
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
    if (done) return currentTab;
    if (next !== currentTab) disposeStage();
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

    if (show3d) {
      resetOrbitForTab(next);
      updateStageTag();
      mountStage();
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
    if (currentTab !== 'relics') selectTab('relics');
    else {
      mountHeroModel(previewSpec);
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

  function frameTurntable() {
    const spire = currentTab === 'spire';
    const peak = spire ? spireBounds.maxY : heroBounds.maxY - heroBounds.minY;
    const radius = studio.baseRadius;
    const sin = Math.sin(orbit.elevation), cos = Math.cos(orbit.elevation);
    // Fit the peak and the nearest edge of the plinth to the two free sight lines.
    const above = cos / topSlope + sin;
    const below = cos / bottomSlope - sin;
    const center = (peak * above - 0.42 * below - radius * (sin / bottomSlope + cos)) / (above + below);
    const dist = Math.max((peak - center) * above, radius * Math.hypot(1, 1 / sideSlope) - center * sin);
    const lookY = center + orbit.curYOffset;
    camera.position.set(
      Math.sin(orbit.azimuth) * dist * cos,
      lookY + sin * dist,
      Math.cos(orbit.azimuth) * dist * cos,
    );
    camera.lookAt(0, lookY, 0);
  }

  function tick3D(ts) {
    if (done || !studio) return;
    raf = requestAnimationFrame(tick3D);
    const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    if (document.hidden) return;

    const motionOn = !prefersReduced();
    // Avoid redrawing the 1024px shadow map while a reduced-motion view is idle.
    if (!motionOn && !needsFrame) return;
    needsFrame = motionOn;
    if (motionOn) elapsed += dt;
    if (fadeLeft > 0) {
      const remaining = motionOn ? Math.max(0, fadeLeft - dt) : 0;
      studio.illuminate(LIGHTING[lightingId], 1 - (remaining / fadeLeft) ** 3);
      fadeLeft = remaining;
    }
    const prevAz = orbit.azimuth;
    const prevElev = orbit.elevation;
    updateOrbit(dt, motionOn);
    starfield.update(elapsed);
    studio.update(elapsed, dt, motionOn, orbit.azimuth);
    if (spireDiorama) {
      spireDiorama.update(elapsed);
      // Drift around the outer edge instead of cutting through the polished top.
      for (const cloud of spireDiorama.clouds) {
        cloud.position.x *= 1.56;
        cloud.position.z *= 1.56;
        cloud.position.y -= 0.25;
      }
    }
    heroObj?.pose(elapsed, { mode: 'idle', time: elapsed, dt: motionOn ? dt : 0, speed: 0, reducedMotion: !motionOn });
    frameTurntable();
    planar.update(elapsed, !motionOn);
    planar.render(renderer, scene, camera, { hide: studio.planarHide });
    post.setReducedMotion(!motionOn);
    if (motionOn && dt > 0.0001) {
      const azSpeed = (orbit.azimuth - prevAz) / dt;
      const elSpeed = (orbit.elevation - prevElev) / dt;
      const spinSpeed = Math.hypot(azSpeed, elSpeed);
      const targetBlur = clamp((spinSpeed - 0.5) / 5.5, 0, 0.42);
      spinBlur += (targetBlur - spinBlur) * Math.min(1, dt * 16);
      if (spinSpeed > 0.001) {
        postBlurDir[0] = -azSpeed / spinSpeed;
        postBlurDir[1] = elSpeed / spinSpeed;
      } else {
        postBlurDir[0] = 0;
        postBlurDir[1] = 0;
      }
      postOpts.motionBlur = spinBlur > 0.003 ? spinBlur : 0;
    } else {
      spinBlur = 0;
      postOpts.motionBlur = 0;
      postBlurDir[0] = 0;
      postBlurDir[1] = 0;
    }
    post.render(dt, postOpts);
  }

  // ---------- Clean Disposal & Close ----------
  function close(reason = 'back') {
    if (done) return;
    done = true;
    disposeStage();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('resize', resizeRenderer);
    if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }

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
  renderSpirePanel();
  renderRelicsPanel();
  renderMasterclassPanel();
  selectTab(currentTab);

  const closeBtn = $('[data-close]');
  if (closeBtn) closeBtn.focus({ preventScroll: true });

  active = { selectTab, previewScholar, setLighting, close };
  window.__observatory = active;
  return active;
}
