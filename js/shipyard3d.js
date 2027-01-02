// Interactive 3D Turntable Shipyard & IELTS Band 9 Codex modal.
// 31.12.2026 — Keep the studio light, sky and reflections in step while the player compares ship finishes.
import * as T from './three.js';
import {
  applyFilmicRenderer, createSurfaceTextures, createPbrMaterial, createContactShadow, createWaterShader,
  createVolumetricShaft, createBloomHalo, createFireflyField,
  createHdriSky, createPlanarReflection, createPostPipeline,
} from './visuals3d.js';
import {
  SHIP_CLASSES,
  SAIL_EMBLEMS,
  FIGUREHEADS,
  DEFAULT_SHIP,
  readShipSpec,
  isShipUnlocked,
  buildCustomShip,
} from './models3d.js';
import { ISLANDS, ITEMS } from './words.js';
import { isLit } from './rules.js';
import { BAND9_UPGRADES, upgradesForIsland } from './content-extra.js';
import { el, esc, openSheet } from './dom.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reducedMotionQuery = () => (typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false });

function playerProgress(save) {
  const lanterns = ITEMS.filter(i => isLit(save, i.id)).length;
  const beacons = save?.cove?.beacons ? Object.values(save.cove.beacons).filter(Boolean).length : 0;
  const rawStars = save?.cove?.stars;
  const stars = typeof rawStars === 'number' ? rawStars : Array.isArray(rawStars) ? rawStars.length
    : Object.values(rawStars || {}).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : Number(ids) || 0), 0);
  return { lanterns, beacons, stars };
}

function unlockRequirementText(cls) {
  const u = cls?.unlock || {};
  const parts = [];
  if (u.lanterns > 0) parts.push(`${u.lanterns} ${u.lanterns === 1 ? 'lantern' : 'lanterns'}`);
  if (u.beacons > 0) parts.push(`${u.beacons} ${u.beacons === 1 ? 'beacon' : 'beacons'}`);
  if (!parts.length) return 'Unlocked';
  const base = parts.join(' & ');
  return cls.id === 'brigantine' ? `${base} (or 6 stars)` : base;
}

function readCodexMastered(save) {
  const raw = save?.cove?.codexMastered;
  return new Set(Array.isArray(raw) ? raw.filter(x => typeof x === 'string') : []);
}

function markCodexMastered(host, cardId) {
  if (!host.save.cove || typeof host.save.cove !== 'object') host.save.cove = {};
  const set = readCodexMastered(host.save);
  const had = set.has(cardId);
  set.add(cardId);
  host.save.cove.codexMastered = [...set];
  if (!had) host.keep?.();
  return set;
}

function highlightPhrase(sentence, phrase) {
  const safeSentence = esc(sentence);
  const safePhrase = esc(phrase);
  const idx = safeSentence.toLowerCase().indexOf(safePhrase.toLowerCase());
  if (idx < 0) return safeSentence;
  return `${safeSentence.slice(0, idx)}<b>${safeSentence.slice(idx, idx + safePhrase.length)}</b>${safeSentence.slice(idx + safePhrase.length)}`;
}

// ---------- Procedural 3D Turntable Diorama ----------
const STUDIO_LIGHTS = [
  {
    id: 'moonlit', label: 'Moonlit Drydock',
    key: 0xffdfb4, rim: 0x70e9ff, bounce: 0xbad9ff, ground: 0x357894,
    top: 0x091332, horizon: 0x254777, low: 0x091831, sun: 0xd5f5ff, fog: 0x304a72, clouds: 0.28,
    deep: 0x094065, shallow: 0x2fced2, sky: 0x89ccff, night: 0.86,
    shaft: 0x90dfff, gold: 0xffcf62, glint: 0x65f4ff,
    planarTint: 0x4b93b8, planarRefl: 0.46, planarRipple: 0.012,
  },
  {
    id: 'sunset', label: 'Golden Sunset',
    key: 0xffbc78, rim: 0x9ccfff, bounce: 0xffecda, ground: 0x786282,
    top: 0x363262, horizon: 0xe87844, low: 0x311f42, sun: 0xffdc88, fog: 0xdb836c, clouds: 0.45,
    deep: 0x103554, shallow: 0x269a99, sky: 0xf09560, night: 0,
    shaft: 0xffbf72, gold: 0xffbd4f, glint: 0xffeabb,
    planarTint: 0xcf8458, planarRefl: 0.5, planarRipple: 0.011,
  },
  {
    id: 'storm', label: 'Storm Beacon',
    key: 0xffcf9c, rim: 0x46beff, bounce: 0x859fde, ground: 0x244660,
    top: 0x090d21, horizon: 0x485684, low: 0x050e1d, sun: 0x97bcff, fog: 0x58648b, clouds: 0.98,
    deep: 0x07152f, shallow: 0x256b88, sky: 0x869cd0, night: 0.58,
    shaft: 0x8d9eff, gold: 0xff9941, glint: 0x49beff,
    planarTint: 0x365b7d, planarRefl: 0.44, planarRipple: 0.017,
  },
];

function buildWaterDiskGeometry(radius, rings = 22, segments = 80) {
  const pos = [0, 0, 0];
  const uv = [0.5, 0.5];
  const idx = [];
  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      pos.push(x, 0, z);
      uv.push(0.5 + x / (radius * 2), 0.5 + z / (radius * 2));
    }
  }
  for (let s = 0; s < segments; s++) {
    const next = (s + 1) % segments;
    idx.push(0, 1 + next, 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const rowA = 1 + (r - 1) * segments;
    const rowB = 1 + r * segments;
    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      idx.push(rowA + s, rowA + next, rowB + next);
      idx.push(rowA + s, rowB + next, rowB + s);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function createSkyDome() {
  const geo = new T.SphereGeometry(62, 24, 14);
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new T.Color() },
      uMid: { value: new T.Color() },
      uLow: { value: new T.Color() },
      uSun: { value: new T.Color() },
      uSunDir: { value: new T.Vector3(-0.36, 0.012, 0.93).normalize() },
      uNight: { value: 0 },
      uClouds: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime, uNight, uClouds;
      uniform vec3 uTop, uMid, uLow, uSun, uSunDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float mist(vec2 p) {
        vec3 i = vec3(floor(p), 0.0);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
                   mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uLow, uMid, smoothstep(-0.54, -0.11, h));
        col = mix(col, uTop, smoothstep(-0.13, 0.16, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSun * (smoothstep(0.9988, 0.9991, sunAmt) * 1.8 + pow(sunAmt, 92.0) * 0.23 + pow(sunAmt, 12.0) * 0.08);
        vec3 g = floor(d * 96.0);
        float s = hash(g);
        float star = step(0.987, s) * smoothstep(-0.27, 0.03, h) * (0.55 + 0.45 * sin(uTime * 2.1 + s * 600.0));
        col += uNight * star * (1.0 - smoothstep(0.08, 0.52, length(fract(d * 96.0) - 0.5)));
        vec2 p = 4.2 * d.xz + vec2(uTime * 0.012, h * 17.0);
        float cloud = 0.56 * mist(p) + 0.29 * mist(p * 2.3) + 0.15 * mist(p * 5.1);
        float veil = smoothstep(0.32, 0.74, cloud + uClouds * 0.1) * uClouds;
        col = mix(col, uTop + uMid * 0.09, veil * smoothstep(-0.44, -0.06, h));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return { mesh: new T.Mesh(geo, mat), mat, geo };
}

function createWaterPedestal(textures) {
  const group = new T.Group();
  const disposables = [];
  const radius = 5.32;
  const waterY = -0.02;
  const waterGeo = buildWaterDiskGeometry(radius);
  const waterMat = createWaterShader(T, {
    radius, waveAmp: 0.065, waveFreq: 1.65, reflectionStrength: 0.76,
    foamStrength: 0.32, opacity: 0.97, sunDir: [-0.36, 0.36, 0.93],
  });
  waterMat.depthWrite = false;
  const waterMesh = new T.Mesh(waterGeo, waterMat);
  waterMesh.position.y = waterY;
  waterMesh.renderOrder = -2;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // Leave two wave amplitudes above the basin floor and below the keel shadow.
  const shadow = createContactShadow(T, textures.contactShadow, { radius: 3.45, opacity: 0.65, y: 0.115 });
  shadow.scale.x = 0.54;
  shadow.position.z = -0.18;
  shadow.renderOrder = 0;
  group.add(shadow);
  disposables.push(shadow);

  // Carved slate-navy basin & gilded compass rim
  const basinGeo = new T.CylinderGeometry(5.38, 5.84, 0.66, 64);
  const basinMat = createPbrMaterial(T, textures, 'marble', {
    map: null, color: '#1b3152', roughness: 0.48, metalness: 0.16, envMapIntensity: 1.0,
  });
  const basin = new T.Mesh(basinGeo, basinMat);
  basin.position.y = -0.53;
  basin.receiveShadow = true;
  group.add(basin);
  disposables.push(basinGeo, basinMat);

  const footGeo = new T.CylinderGeometry(5.94, 6.24, 0.32, 64);
  const footMat = createPbrMaterial(T, textures, 'stone', {
    map: null, color: '#12223d', roughness: 0.78, metalness: 0.08, envMapIntensity: 0.75,
  });
  const foot = new T.Mesh(footGeo, footMat);
  foot.position.y = -0.95;
  group.add(foot);
  disposables.push(footGeo, footMat);

  const rimGeo = new T.TorusGeometry(5.38, 0.13, 10, 80);
  const brass = textures.brass;
  // Tile the rim in its UVs, leaving the same brass map at the ship fittings' scale.
  const uv = rimGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 16);
  const rimMat = createPbrMaterial(T, textures, 'brass', {
    color: brass ? 0xfff3d4 : 0xdfa949, emissive: 0x52340c, emissiveIntensity: 0.25,
    metalness: 0.88, normalScale: 0.55, envMapIntensity: 1.35,
  });
  const rim = new T.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.0;
  rim.receiveShadow = true;
  group.add(rim);
  disposables.push(rimGeo, rimMat);

  // 8 compass-rose brass studs around the turntable rim
  const studGeo = new T.IcosahedronGeometry(0.16, 0);
  const studMat = new T.MeshBasicMaterial({ color: '#ffe08a' });
  disposables.push(studGeo, studMat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stud = new T.Mesh(studGeo, studMat);
    stud.position.set(Math.cos(a) * 5.4, 0.06, Math.sin(a) * 5.4);
    stud.scale.setScalar(i % 2 === 0 ? 1.25 : 0.85);
    group.add(stud);
  }

  // 6 warm floating golden beacons encircling the turntable
  const beacons = [];
  const postGeo = new T.CylinderGeometry(0.11, 0.19, 0.56, 7);
  const postMat = createPbrMaterial(T, textures, 'wood', {
    map: null, color: '#243a5a', roughness: 0.72, envMapIntensity: 0.9,
  });
  const capGeo = new T.ConeGeometry(0.24, 0.22, 6);
  const capMat = createPbrMaterial(T, textures, 'brass', {
    color: brass ? 0xfff0c4 : 0xd7a143, metalness: 0.86, envMapIntensity: 1.3,
  });
  const orbGeo = new T.IcosahedronGeometry(0.22, 1);
  const orbMat = new T.MeshBasicMaterial({ color: '#ffe38d' });
  disposables.push(postGeo, postMat, capGeo, capMat, orbGeo, orbMat);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const buoy = new T.Group();
    const post = new T.Mesh(postGeo, postMat);
    post.position.y = 0.04;
    const orb = new T.Mesh(orbGeo, orbMat);
    orb.position.y = 0.46;
    const cap = new T.Mesh(capGeo, capMat);
    cap.position.y = 0.78;
    const halo = createBloomHalo(T, textures.bloomHalo, { color: 0xffb537, size: 2.25, opacity: 0.87 });
    halo.position.copy(orb.position);
    buoy.add(post, orb, cap, halo);
    group.add(buoy);
    disposables.push(halo);
    beacons.push({ buoy, halo, baseAngle: a, phase: i * 1.08 });
  }

  function update(t) {
    waterMat.uniforms.uTime.value = t;
    for (const b of beacons) {
      const a = b.baseAngle + t * 0.06;
      b.buoy.position.set(Math.cos(a) * 6.6, 0.24 + Math.sin(t * 1.7 + b.phase) * 0.16, Math.sin(a) * 6.6);
      b.halo.material.uniforms.uOpacity.value = 0.86 + Math.sin(t * 2.2 + b.phase) * 0.09;
    }
  }

  function dispose() {
    for (const item of disposables) item.dispose?.();
  }

  return { group, radius, waterY, water: waterMat.uniforms, reflectHide: [waterMesh, shadow, basin, foot], update, dispose };
}

function createStudioLighting(scene, textures, sky, water, planar) {
  const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1.42);
  const keyLight = new T.DirectionalLight(0xffffff, 2.45);
  keyLight.position.set(9, 13, -10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  Object.assign(keyLight.shadow.camera, { near: 2, far: 42, left: -8, right: 8, top: 9, bottom: -6 });
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.radius = 2;
  keyLight.shadow.bias = -0.0002;
  keyLight.shadow.normalBias = 0.025;
  const rimLight = new T.DirectionalLight(0xffffff, 1.65);
  rimLight.position.set(-10, 5, 8);
  scene.add(hemi, keyLight, rimLight);

  const port = createVolumetricShaft(T, textures.godRay, { opacity: 0.14, radiusTop: 0.48, radiusBottom: 2.1, height: 10 });
  port.position.set(-3.2, 4.5, 0.15);
  port.rotation.set(-0.12, 0, 0.48);
  const starboard = createVolumetricShaft(T, textures.godRay, { opacity: 0.105, radiusTop: 0.32, radiusBottom: 1.6, height: 10 });
  starboard.position.set(2.9, 4.4, 0.5);
  starboard.rotation.set(0.23, 0, -0.46);
  const fireflies = createFireflyField(T, { count: 54, bounds: [13, 5.8, 11], center: [0, 3.2, 0], size: 3.5 });
  scene.add(port, starboard, fireflies.points);

  // Blend from the current linear colours so a second click can interrupt a fade without a jump.
  const colors = {
    key: keyLight.color, rim: rimLight.color, bounce: hemi.color, ground: hemi.groundColor,
    top: sky.uTop.value, horizon: sky.uMid.value, low: sky.uLow.value, sun: sky.uSun.value,
    fog: scene.fog.color, deep: water.uDeep.value, shallow: water.uShallow.value, sky: water.uSky.value,
    shaft: port.material.uniforms.uColor.value, gold: new T.Color(), glint: new T.Color(),
    planarTint: new T.Color(STUDIO_LIGHTS[0].planarTint),
  };
  const channels = Object.keys(colors);
  const target = new T.Color();
  let preset = STUDIO_LIGHTS[0];
  let curRefl = preset.planarRefl;
  let curRipple = preset.planarRipple;
  let fade = 0;

  function blend(amount) {
    for (const name of channels) colors[name].lerp(target.set(preset[name]), amount);
    water.uSun.value.copy(colors.sun);
    water.uNight.value += (preset.night - water.uNight.value) * amount;
    sky.uNight.value = water.uNight.value;
    sky.uClouds.value += (preset.clouds - sky.uClouds.value) * amount;
    starboard.material.uniforms.uColor.value.copy(colors.shaft);
    fireflies.setColors(colors.gold, colors.glint);
    curRefl += (preset.planarRefl - curRefl) * amount;
    curRipple += (preset.planarRipple - curRipple) * amount;
    if (planar) {
      planar.setTint(colors.planarTint);
      planar.setReflectivity(curRefl);
      planar.setRipple(curRipple);
    }
  }
  blend(1);

  return {
    resize(width) {
      fireflies.points.material.uniforms.uSize.value = clamp(width / 180, 2.4, 3.6);
    },
    setLighting(next, reduced) {
      if (next === preset) return;
      preset = next;
      fade = reduced ? 0 : 0.8;
      if (reduced) blend(1);
    },
    update(dt, elapsed, reduced) {
      if (fade > 0) {
        fade = reduced ? 0 : Math.max(0, fade - dt);
        blend(fade === 0 ? 1 : 1 - Math.exp(-7 * dt));
      }
      port.material.uniforms.uTime.value = elapsed;
      starboard.material.uniforms.uTime.value = elapsed;
      fireflies.update(dt, elapsed, reduced);
    },
    dispose() {
      port.dispose();
      starboard.dispose();
      fireflies.dispose();
      keyLight.dispose();
      rimLight.dispose();
      hemi.dispose();
    },
  };
}

// Exact critically damped spring, with velocity in radians per second at any refresh rate.
function orbitAxis(initial, min = -Infinity, max = Infinity) {
  let angle = initial, target = initial, velocity = 0;
  return {
    turn(delta) { target = clamp(target + delta, min, max); },
    stop() { target = angle; velocity = 0; },
    coast() { this.turn(clamp(velocity * 0.085, -0.4, 0.4)); },
    advance(dt, dragging, reduced) {
      if (reduced) {
        velocity = 0;
        angle = target;
      } else {
        const rate = dragging ? 31 : 16;
        const decay = Math.exp(-rate * dt);
        const offset = angle - target;
        const change = (velocity + rate * offset) * dt;
        angle = clamp(target + (offset + change) * decay, min, max);
        velocity = (velocity - rate * change) * decay;
      }
      return angle;
    },
  };
}

function createTurntableEngine(canvas, stageEl, initialSpec) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('3D Shipyard WebGL unavailable', err);
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  applyFilmicRenderer(T, renderer, { exposure: 1.12, shadows: true });

  const scene = new T.Scene();
  scene.fog = new T.Fog(0xffffff, 12, 27);
  const camera = new T.PerspectiveCamera(40, 16 / 9, 0.2, 160);
  const lookTarget = new T.Vector3(0, 1.98, -0.45);
  const still = reducedMotionQuery();

  const hdri = createHdriSky(T, renderer, { preset: 'night', scene, applyBackground: false });
  const textures = createSurfaceTextures(T);
  const sky = createSkyDome();
  const pedestal = createWaterPedestal(textures);
  const planar = createPlanarReflection(T, {
    size: pedestal.radius * 2.02, resolution: 384, planeY: pedestal.waterY + 0.012,
    radius: pedestal.radius * 0.96, tint: 0x4b93b8, reflectivity: 0.46, ripple: 0.012, opacity: 0.5,
  });
  planar.mesh.material.depthWrite = false;
  planar.mesh.renderOrder = -1;
  pedestal.group.add(planar.mesh);
  scene.add(sky.mesh, pedestal.group);
  const lighting = createStudioLighting(scene, textures, sky.mat.uniforms, pedestal.water, planar);
  const post = createPostPipeline(T, renderer, scene, camera, {
    preset: 'crypt', bloomStrength: 0.25, bloomThreshold: 0.78,
    vignette: 0.2, saturation: 1.07, contrast: 1.04, reducedMotion: !!still.matches,
  });
  let hdriPreset = 'night';
  let postPreset = 'crypt';

  const shipHolder = new T.Group();
  scene.add(shipHolder);

  let currentShip = null;
  let activeSpec = { ...DEFAULT_SHIP, ...initialSpec };

  function setShip(spec) {
    activeSpec = { ...DEFAULT_SHIP, ...spec };
    currentShip?.dispose();
    currentShip = null;
    const built = buildCustomShip(T, activeSpec, { showcase: true, textures });
    if (built && built.group) {
      built.group.traverse?.(node => {
        if (node.isMesh && !node.material?.transparent) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      shipHolder.add(built.group);
      currentShip = built;
    }
  }

  setShip(activeSpec);

  // Interactive 360° orbit camera starting at a flattering front-starboard 3/4 bow angle
  const yaw = orbitAxis(2.48);
  const pitch = orbitAxis(0.24, 0.06, 0.78);
  const hint = stageEl.querySelector('.studio3d-hint');
  let radius = 13.85;
  let dragging = false;
  let pointerId = null;
  let lastX = 0;
  let lastY = 0;
  let idleDelay = 0;
  let visible = true;
  let disposed = false;
  let raf = 0;
  let lastMs = performance.now();
  let elapsed = 0;
  let prevAzimuth = 2.48;
  let orbitBlur = 0;
  const orbitBlurDir = [0, 0];
  const postOpts = { motionBlur: 0, blurDir: orbitBlurDir };
  const reflectOpts = { hide: pedestal.reflectHide };

  function resize() {
    if (disposed) return;
    const w = stageEl.clientWidth || 640;
    const h = stageEl.clientHeight || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post.resize(w, h, dpr);
    lighting.resize(w);
    // Keep the hint clear of the lighting bar when the sheet is narrow.
    const compact = w < 620;
    hint.style.cssText = compact ? 'top:.45rem;right:.4rem;bottom:auto;left:auto;transform:none;font-size:.65rem;padding:.1rem .4rem' : '';
    hint.textContent = compact ? 'Drag to orbit' : 'Drag to orbit 360°';
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 1.5 ? 43 : 40;
    radius = aspect < 1.5 ? 14.6 : 13.85;
    camera.updateProjectionMatrix();
  }

  function onPointerDown(e) {
    if (dragging || (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse')) return;
    yaw.stop();
    pitch.stop();
    dragging = true;
    pointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    idleDelay = 2.4;
    stageEl.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }

  function onPointerMove(e) {
    if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw.turn(-dx * 0.0105);
    pitch.turn(dy * 0.0075);
    idleDelay = 2.4;
  }

  function onPointerUp(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    if (!still.matches && e.type === 'pointerup') {
      yaw.coast();
      pitch.coast();
    }
    stageEl.classList.remove('is-dragging');
    try { if (pointerId !== null) canvas.releasePointerCapture(pointerId); } catch (_) {}
    pointerId = null;
    if (e.type === 'pointercancel') idleDelay = 1.0;
  }

  function onCanvasKey(e) {
    if (e.key === 'ArrowLeft') yaw.turn(0.35);
    else if (e.key === 'ArrowRight') yaw.turn(-0.35);
    else if (e.key === 'ArrowUp') pitch.turn(0.1);
    else if (e.key === 'ArrowDown') pitch.turn(-0.1);
    else return;
    e.preventDefault();
    idleDelay = 2.4;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('keydown', onCanvasKey);

  let observer = null;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(() => { if (visible) resize(); });
    observer.observe(stageEl);
  }
  const onWinResize = () => { if (visible) resize(); };
  window.addEventListener('resize', onWinResize);
  resize();

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
    lastMs = now;
    if (!visible) return;

    const reduced = !!still.matches;
    if (!reduced) elapsed += dt;

    if (!dragging) {
      if (idleDelay > 0) idleDelay = Math.max(0, idleDelay - dt);
      else if (!reduced) yaw.turn(dt * 0.21);
    }

    const azimuth = yaw.advance(dt, dragging, reduced);
    const elevation = pitch.advance(dt, dragging, reduced);

    const angSpeed = reduced ? 0 : (azimuth - prevAzimuth) / dt;
    prevAzimuth = azimuth;
    const wantBlur = reduced ? 0 : clamp((Math.abs(angSpeed) - 0.7) / 8.5, 0, 0.45);
    orbitBlur += (wantBlur - orbitBlur) * Math.min(1, dt * 14);
    if (reduced || orbitBlur < 0.005) {
      postOpts.motionBlur = 0;
      orbitBlurDir[0] = 0;
      orbitBlurDir[1] = 0;
    } else {
      postOpts.motionBlur = orbitBlur;
      orbitBlurDir[0] = angSpeed >= 0 ? 1 : -1;
      orbitBlurDir[1] = 0;
    }

    const cosE = Math.cos(elevation);
    camera.position.set(
      lookTarget.x + Math.sin(azimuth) * cosE * radius,
      lookTarget.y + Math.sin(elevation) * radius,
      lookTarget.z + Math.cos(azimuth) * cosE * radius,
    );
    camera.lookAt(lookTarget);

    if (reduced) {
      shipHolder.position.y = 0.04;
      shipHolder.rotation.set(0, 0, 0);
      currentShip?.update?.(0, { speed: 0, lean: 0, belly: 0.68, feverMix: activeSpec.shipClass === 'caravel' ? 0.45 : 0.15, recoil: 0 });
    } else {
      shipHolder.position.y = 0.06 + Math.sin(elapsed * 1.45) * 0.12;
      shipHolder.rotation.z = Math.sin(elapsed * 1.05) * 0.034;
      shipHolder.rotation.x = Math.cos(elapsed * 0.88) * 0.022;
      currentShip?.update?.(elapsed, {
        speed: 12,
        lean: Math.sin(elapsed * 0.65) * 0.12,
        belly: 0.72 + Math.sin(elapsed * 1.4) * 0.08,
        feverMix: activeSpec.shipClass === 'caravel' ? 0.55 : 0.18,
        recoil: 0,
      });
    }

    sky.mat.uniforms.uTime.value = elapsed;
    pedestal.update(elapsed);
    lighting.update(dt, elapsed, reduced);

    planar.update(elapsed, reduced);
    planar.render(renderer, scene, camera, reflectOpts);
    post.setReducedMotion(reduced);
    post.render(dt, postOpts);
  }

  raf = requestAnimationFrame(frame);

  return {
    setShip,
    setLighting(preset) {
      lighting.setLighting(preset, still.matches);
      const id = preset?.id;
      const nextHdri = id === 'sunset' ? 'sunset' : id === 'storm' ? 'storm' : 'night';
      if (nextHdri !== hdriPreset) {
        hdriPreset = nextHdri;
        hdri.setPreset(nextHdri);
      }
      const nextPost = id === 'sunset' ? 'sunset' : id === 'storm' ? 'storm' : 'crypt';
      if (nextPost !== postPreset) {
        postPreset = nextPost;
        post.setPreset(nextPost);
      }
    },
    setVisible(on) {
      visible = !!on;
      if (visible) resize();
    },
    resize,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', onWinResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onPointerUp);
      canvas.removeEventListener('keydown', onCanvasKey);
      currentShip?.dispose();
      currentShip = null;
      post.dispose();
      planar.dispose();
      hdri.dispose();
      lighting.dispose();
      pedestal.dispose();
      sky.geo.dispose();
      sky.mat.dispose();
      textures.dispose();
      renderer.dispose();
    },
  };
}

// ---------- Modal UI: 3D Shipyard & Band 9 Codex ----------
export function openShipyard3D(host, { initialTab = 'shipyard', island = null, onClose = null } = {}) {
  const startIsland = typeof island === 'string'
    ? ISLANDS.find(i => i.id === island) || null
    : (island && island.id ? island : null);

  const equipped = { ...DEFAULT_SHIP, ...readShipSpec(host.save) };
  const previewSpec = { ...equipped };
  let activeTab = initialTab === 'codex' ? 'codex' : 'shipyard';
  let codexFilter = startIsland ? startIsland.id : 'all';
  const progress = playerProgress(host.save);
  const mastered = readCodexMastered(host.save);

  const box = el(`<div class="studio3d-modal">
    <div class="studio3d-head">
      <h2>3D Shipyard &amp; Band 9 Codex</h2>
      <p class="means">Outfit your 3D vessel for open seas and drill examiner-grade Band 8–9 IELTS upgrades.</p>
    </div>

    <div class="studio3d-tabs" role="tablist" aria-label="Shipyard sections">
      <button type="button" role="tab" data-tab="shipyard" aria-selected="${activeTab === 'shipyard'}" class="${activeTab === 'shipyard' ? 'is-active' : ''}" data-first>3D Shipyard</button>
      <button type="button" role="tab" data-tab="codex" aria-selected="${activeTab === 'codex'}" class="${activeTab === 'codex' ? 'is-active' : ''}">Band 9 Codex</button>
    </div>

    <div class="studio3d-pane" data-pane="shipyard" role="tabpanel"${activeTab === 'shipyard' ? '' : ' hidden'}>
      <div class="studio3d-canvas-wrap" data-stage style="min-height:17rem;min-width:0">
        <canvas class="studio3d-canvas" aria-label="Interactive 3D ship turntable preview" tabindex="0"></canvas>
        <span class="studio3d-hint">Drag to orbit 360°</span>
        <div class="studio3d-lights" role="group" aria-label="Studio lighting" style="width:max-content;flex-wrap:nowrap">
          ${STUDIO_LIGHTS.map(({ id, label }, index) => `<button type="button" data-lighting="${id}" aria-pressed="${index === 0}" style="white-space:normal">${label}</button>`).join('')}
        </div>
      </div>
      <p class="codex-trap" data-lock-note hidden></p>

      <div style="display:grid;gap:.85rem;margin-top:.85rem">
        <section style="display:grid;gap:.45rem">
          <h3>Ship Class</h3>
          <div class="studio3d-grid" data-pick="shipClass"></div>
        </section>
        <section style="display:grid;gap:.45rem">
          <h3>Sail Emblem</h3>
          <div class="studio3d-grid" data-pick="emblem"></div>
        </section>
        <section style="display:grid;gap:.45rem">
          <h3>Bow Figurehead</h3>
          <div class="studio3d-grid" data-pick="figurehead"></div>
        </section>
      </div>

      <div class="studio3d-foot" style="margin-top:.9rem">
        <span data-ship-summary></span>
        <div class="row" style="margin-top:0">
          <button type="button" class="main" data-boss>Boss Voyage: Storm Leviathan</button>
          <button type="button" class="plain" data-close>Back to the chart</button>
        </div>
      </div>
    </div>

    <div class="studio3d-pane" data-pane="codex" role="tabpanel"${activeTab === 'codex' ? '' : ' hidden'}>
      <div style="display:grid;gap:.6rem;margin-bottom:.75rem">
        <div class="codex-filters" role="group" aria-label="Filter by island"></div>
        <span class="studio3d-badge" data-codex-tally></span>
      </div>
      <div class="codex-list" data-codex-list></div>
      <div class="studio3d-foot" style="margin-top:.9rem">
        <span>Put your Band 9 upgrades to the test at sea.</span>
        <div class="row" style="margin-top:0">
          <button type="button" class="main" data-boss-codex>Boss Voyage: Storm Leviathan</button>
          <button type="button" class="plain" data-close-codex>Back to the chart</button>
        </div>
      </div>
    </div>
  </div>`);

  const stageEl = box.querySelector('[data-stage]');
  const canvas = stageEl.querySelector('canvas');
  const lightBar = stageEl.querySelector('.studio3d-lights');
  const lightButtons = lightBar.querySelectorAll('[data-lighting]');
  const shipSummary = box.querySelector('[data-ship-summary]');
  const lockNote = box.querySelector('[data-lock-note]');
  const classGrid = box.querySelector('[data-pick="shipClass"]');
  const emblemGrid = box.querySelector('[data-pick="emblem"]');
  const figureGrid = box.querySelector('[data-pick="figurehead"]');
  const filterWrap = box.querySelector('.codex-filters');
  const tallyEl = box.querySelector('[data-codex-tally]');
  const codexList = box.querySelector('[data-codex-list]');

  const persistEquipped = () => {
    host.save.ship = { ...equipped };
    host.keep?.();
  };

  let engine = null;

  function setLighting(id) {
    const preset = STUDIO_LIGHTS.find(light => light.id === id);
    if (!engine || !preset) return false;
    engine.setLighting(preset);
    lightButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.lighting === id)));
    return true;
  }

  function chooseLighting(event) {
    if (setLighting(event.currentTarget.dataset.lighting)) host.sound?.tap?.();
  }

  function renderSummaryAndNotice() {
    const cls = SHIP_CLASSES.find(c => c.id === previewSpec.shipClass) || SHIP_CLASSES[0];
    const eqCls = SHIP_CLASSES.find(c => c.id === equipped.shipClass) || SHIP_CLASSES[0];
    const emb = SAIL_EMBLEMS.find(e => e.id === previewSpec.emblem) || SAIL_EMBLEMS[0];
    const fig = FIGUREHEADS.find(f => f.id === previewSpec.figurehead) || FIGUREHEADS[0];
    const unlocked = isShipUnlocked(cls.id, host.save);
    shipSummary.innerHTML = `Active vessel: <strong>${esc(eqCls.name)}</strong> · ${esc(emb.name)} · ${esc(fig.name)}`;
    if (!unlocked) {
      lockNote.hidden = false;
      lockNote.innerHTML = `<b>Previewing ${esc(cls.name)} (Locked):</b> unlock with ${esc(unlockRequirementText(cls))}. Your progress: ${progress.lanterns} lanterns, ${progress.beacons} beacons, ★ ${progress.stars} stars.`;
    } else {
      lockNote.hidden = true;
      lockNote.textContent = '';
    }
  }

  function renderPickers() {
    classGrid.innerHTML = SHIP_CLASSES.map(cls => {
      const unlocked = isShipUnlocked(cls.id, host.save);
      const isPreview = previewSpec.shipClass === cls.id;
      const isEquipped = equipped.shipClass === cls.id;
      const status = isEquipped ? 'Equipped' : unlocked ? 'Unlocked' : unlockRequirementText(cls);
      return `<button type="button" class="studio3d-card${isPreview ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}" data-ship-class="${esc(cls.id)}" aria-pressed="${isPreview}">
        <span style="display:inline-flex;align-items:center;gap:.4rem"><i class="studio3d-swatch" style="background:${esc(cls.hullColor || '#26456b')};border-color:${esc(cls.accentColor || '#ffd86b')}" aria-hidden="true"></i><b>${esc(cls.name)}</b></span>
        <small>${esc(cls.desc || cls.rank || '')}</small>
        <em class="${unlocked ? 'studio3d-badge' : 'studio3d-lock'}">${esc(status)}</em>
      </button>`;
    }).join('');

    emblemGrid.innerHTML = SAIL_EMBLEMS.map(emb => {
      const active = previewSpec.emblem === emb.id;
      return `<button type="button" class="studio3d-card${active ? ' is-selected' : ''}" data-emblem="${esc(emb.id)}" aria-pressed="${active}">
        <b>${esc(emb.name)}</b>
        <small>${esc(emb.desc || '')}</small>
        ${active ? '<em>Equipped</em>' : ''}
      </button>`;
    }).join('');

    figureGrid.innerHTML = FIGUREHEADS.map(fig => {
      const active = previewSpec.figurehead === fig.id;
      return `<button type="button" class="studio3d-card${active ? ' is-selected' : ''}" data-figurehead="${esc(fig.id)}" aria-pressed="${active}">
        <b>${esc(fig.name)}</b>
        <small>${esc(fig.desc || '')}</small>
        ${active ? '<em>Equipped</em>' : ''}
      </button>`;
    }).join('');

    classGrid.querySelectorAll('[data-ship-class]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.shipClass;
        previewSpec.shipClass = id;
        if (isShipUnlocked(id, host.save)) {
          equipped.shipClass = id;
          persistEquipped();
        }
        host.sound?.tap?.();
        engine?.setShip(previewSpec);
        renderPickers();
        renderSummaryAndNotice();
      });
    });

    emblemGrid.querySelectorAll('[data-emblem]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.emblem;
        previewSpec.emblem = id;
        equipped.emblem = id;
        persistEquipped();
        host.sound?.tap?.();
        engine?.setShip(previewSpec);
        renderPickers();
        renderSummaryAndNotice();
      });
    });

    figureGrid.querySelectorAll('[data-figurehead]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.figurehead;
        previewSpec.figurehead = id;
        equipped.figurehead = id;
        persistEquipped();
        host.sound?.tap?.();
        engine?.setShip(previewSpec);
        renderPickers();
        renderSummaryAndNotice();
      });
    });
  }

  // ---------- Band 9 Codex UI ----------
  const islandName = id => ISLANDS.find(i => i.id === id)?.name || id;

  function renderCodexFilters() {
    const filters = [{ id: 'all', name: 'All (32)' }, ...ISLANDS.map(i => ({ id: i.id, name: i.name }))];
    filterWrap.innerHTML = filters.map(f => `<button type="button" class="${codexFilter === f.id ? 'is-active' : ''}" data-filter="${esc(f.id)}" aria-pressed="${codexFilter === f.id}">${esc(f.name)}</button>`).join('');
    filterWrap.querySelectorAll('[data-filter]').forEach(b => {
      b.addEventListener('click', () => {
        codexFilter = b.dataset.filter;
        host.sound?.tap?.();
        renderCodexFilters();
        renderCodexCards();
      });
    });
  }

  function renderCodexTally() {
    tallyEl.textContent = `★ ${mastered.size}/${BAND9_UPGRADES.length} Band 9 drills mastered`;
  }

  function renderCodexCards() {
    renderCodexTally();
    const cards = upgradesForIsland(codexFilter);
    codexList.innerHTML = '';
    for (const card of cards) {
      const done = mastered.has(card.id);
      const node = el(`<article class="codex-card${done ? ' is-mastered' : ''}" data-card="${esc(card.id)}">
        <header class="codex-head">
          <h4>${esc(card.phrase)}</h4>
          <span class="studio3d-badge" data-status>${esc(islandName(card.island))} · ${done ? '★ Mastered' : 'Band 8–9'}</span>
        </header>
        <div class="codex-pair">
          <div class="codex-b6">
            <small>Band 6</small>
            <p><s>${esc(card.band6)}</s></p>
          </div>
          <div class="codex-b9">
            <small>Band 9</small>
            <p>${highlightPhrase(card.band9, card.phrase)}</p>
          </div>
        </div>
        <p class="codex-trap"><b>Examiner note:</b> ${esc(card.trap)}</p>
        <div class="codex-drill">
          <p data-prompt><b>Quick Band 9 Drill:</b> ${esc(card.drill.prompt)}</p>
          <div class="codex-opts" role="group" aria-label="Choose the Band 9 upgrade">
            ${card.drill.options.map((opt, idx) => `<button type="button" data-opt="${idx}">${esc(opt)}</button>`).join('')}
          </div>
          <p data-feedback hidden></p>
        </div>
      </article>`);

      const optBtns = [...node.querySelectorAll('[data-opt]')];
      const promptEl = node.querySelector('[data-prompt]');
      const feedbackEl = node.querySelector('[data-feedback]');
      const statusEl = node.querySelector('[data-status]');

      optBtns.forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          const right = idx === card.drill.right;
          optBtns.forEach((b, i) => {
            b.classList.remove('is-yes', 'is-no');
            if (i === card.drill.right && right) b.classList.add('is-yes');
            else if (i === idx && !right) b.classList.add('is-no');
          });
          feedbackEl.hidden = false;
          if (right) {
            host.sound?.right?.(1);
            const updated = markCodexMastered(host, card.id);
            mastered.clear();
            updated.forEach(id => mastered.add(id));
            node.classList.add('is-mastered');
            statusEl.textContent = `${islandName(card.island)} · ★ Mastered`;
            promptEl.innerHTML = `<b>Quick Band 9 Drill:</b> ${esc(card.drill.prompt).replace('___', `<b>${esc(card.drill.options[card.drill.right])}</b>`)}`;
            feedbackEl.style.color = '#7ef2bc';
            feedbackEl.textContent = `Spot on! ${card.drill.note}`;
            renderCodexTally();
          } else {
            host.sound?.wrong?.();
            feedbackEl.style.color = '#ff99a6';
            feedbackEl.textContent = 'Not quite — watch the collocation and register. Try another option.';
          }
        });
      });

      codexList.append(node);
    }
  }

  function selectTab(nextTab) {
    activeTab = nextTab === 'codex' ? 'codex' : 'shipyard';
    box.querySelectorAll('[data-tab]').forEach(btn => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    box.querySelectorAll('[data-pane]').forEach(pane => {
      pane.hidden = pane.dataset.pane !== activeTab;
    });
    engine?.setVisible(activeTab === 'shipyard');
  }

  box.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      host.sound?.tap?.();
      selectTab(btn.dataset.tab);
    });
  });

  renderPickers();
  renderSummaryAndNotice();
  renderCodexFilters();
  renderCodexCards();

  let sheetRef = null;
  let api = null;

  const cleanup = () => {
    lightButtons.forEach(btn => btn.removeEventListener('click', chooseLighting));
    engine?.dispose();
    engine = null;
    if (window.__shipyard === api) delete window.__shipyard;
    onClose?.();
  };

  sheetRef = openSheet(box, {
    label: '3D Shipyard and Band 9 Codex',
    wide: true,
    onClose: cleanup,
  });

  // Boot 3D turntable engine now that the canvas is mounted in the DOM
  engine = createTurntableEngine(canvas, stageEl, previewSpec);
  if (engine) {
    lightButtons.forEach(btn => btn.addEventListener('click', chooseLighting));
    engine.setVisible(activeTab === 'shipyard');
  } else {
    lightBar.hidden = true;
    canvas.hidden = true;
    const hint = stageEl.querySelector('.studio3d-hint');
    if (hint) hint.hidden = true;
    stageEl.append(el('<div style="display:grid;place-items:center;text-align:center;height:100%;padding:1.2rem;color:#cbd9ec"><div><strong style="color:#fde6ad">3D preview unavailable</strong><p style="margin-top:.35rem;font-size:.88rem">WebGL is disabled on this device, but you can still outfit your ship and drill the Band 9 Codex below.</p></div></div>'));
  }

  const launchBoss = () => {
    const targetIsland = startIsland || (codexFilter !== 'all' ? ISLANDS.find(i => i.id === codexFilter) : null) || null;
    sheetRef.close();
    host.openBossVoyage?.(targetIsland);
  };

  box.querySelector('[data-boss]')?.addEventListener('click', launchBoss);
  box.querySelector('[data-boss-codex]')?.addEventListener('click', launchBoss);
  box.querySelector('[data-close]')?.addEventListener('click', () => sheetRef.close());
  box.querySelector('[data-close-codex]')?.addEventListener('click', () => sheetRef.close());

  function preview(specPatch) {
    if (typeof specPatch === 'string') {
      previewSpec.shipClass = specPatch;
    } else if (specPatch && typeof specPatch === 'object') {
      if (specPatch.shipClass) previewSpec.shipClass = specPatch.shipClass;
      if (specPatch.emblem) previewSpec.emblem = specPatch.emblem;
      if (specPatch.figurehead) previewSpec.figurehead = specPatch.figurehead;
    }
    engine?.setShip(previewSpec);
    renderPickers();
    renderSummaryAndNotice();
    return { ...previewSpec };
  }

  api = {
    preview,
    selectTab,
    setLighting,
    close: () => sheetRef.close(),
    get tab() { return activeTab; },
    get spec() { return { ...previewSpec }; },
    get equipped() { return { ...equipped }; },
    get webgl() { return !!engine; },
  };
  window.__shipyard = api;

  return sheetRef;
}
