// Interactive 3D Turntable Shipyard & IELTS Band 9 Codex modal.
// Renders the player’s vessel live on a rippling low-poly turquoise sea pedestal ringed by golden beacons.
import * as T from './three.js';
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
function buildWaterDiskGeometry(radius = 5.25, rings = 10, segments = 36) {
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
      uTop: { value: new T.Color('#0f1c3d') },
      uMid: { value: new T.Color('#473b72') },
      uLow: { value: new T.Color('#f2a572') },
      uSun: { value: new T.Color('#ffe2a8') },
      uSunDir: { value: new T.Vector3(-0.56, 0.22, 0.79).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      uniform vec3 uTop, uMid, uLow, uSun, uSunDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uLow, uMid, smoothstep(-0.08, 0.22, h));
        col = mix(col, uTop, smoothstep(0.16, 0.72, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSun * (smoothstep(0.996, 0.9985, sunAmt) * 0.95 + pow(sunAmt, 42.0) * 0.42 + pow(sunAmt, 7.0) * 0.20);
        vec3 g = floor(d * 96.0);
        float s = hash(g);
        float star = step(0.994, s) * smoothstep(0.10, 0.44, h) * (0.55 + 0.45 * sin(uTime * 2.1 + s * 600.0));
        col += vec3(1.0, 0.95, 0.86) * star * smoothstep(0.52, 0.08, length(fract(d * 96.0) - 0.5));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  return { mesh: new T.Mesh(geo, mat), mat, geo };
}

function createWaterPedestal() {
  const group = new T.Group();
  const disposables = [];

  // Rippling circular low-poly turquoise sea pedestal
  const waterGeo = buildWaterDiskGeometry(5.28, 10, 36);
  const waterMat = new T.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new T.Color('#0d5f7d') },
      uShallow: { value: new T.Color('#39cbbd') },
      uFoam: { value: new T.Color('#eefcf9') },
      uSun: { value: new T.Color('#ffdca0') },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying float vRadial;
      void main() {
        vec3 p = position;
        float r = length(p.xz);
        vRadial = r / 5.28;
        float edge = 1.0 - smoothstep(0.72, 1.0, vRadial);
        float w = (0.11 * sin(p.x * 1.15 + uTime * 1.65)
                 + 0.08 * cos(p.z * 1.35 - uTime * 1.35)
                 + 0.05 * sin((p.x - p.z) * 1.9 + uTime * 2.2)) * edge;
        p.y += w;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uFoam, uSun;
      varying vec3 vWorld;
      varying float vRadial;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (n.y < 0.0) n = -n;
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 sunDir = normalize(vec3(0.52, 0.52, -0.68));
        float fres = pow(1.0 - max(dot(n, v), 0.0), 2.6);
        float shimmer = pow(max(dot(reflect(-sunDir, n), v), 0.0), 28.0);
        vec3 base = mix(uShallow, uDeep, smoothstep(0.08, 0.92, vRadial));
        float rings = sin(vRadial * 26.0 - uTime * 2.2) * 0.5 + 0.5;
        float hullRing = smoothstep(0.58, 0.34, vRadial) * smoothstep(0.14, 0.32, vRadial) * rings * 0.32;
        float rimFoam = smoothstep(0.86, 0.99, vRadial) * (0.55 + 0.45 * sin(atan(vWorld.z, vWorld.x) * 12.0 + uTime * 1.2));
        vec3 col = mix(base, vec3(0.58, 0.92, 0.94), fres * 0.42);
        col += uFoam * clamp(hullRing + rimFoam * 0.65, 0.0, 0.85);
        col += uSun * shimmer * 0.72;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const waterMesh = new T.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -0.02;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // Carved slate-navy basin & gilded compass rim
  const basinGeo = new T.CylinderGeometry(5.38, 5.84, 0.82, 36);
  const basinMat = new T.MeshLambertMaterial({ color: '#162844' });
  const basin = new T.Mesh(basinGeo, basinMat);
  basin.position.y = -0.45;
  basin.receiveShadow = true;
  group.add(basin);
  disposables.push(basinGeo, basinMat);

  const footGeo = new T.CylinderGeometry(5.94, 6.24, 0.32, 36);
  const footMat = new T.MeshLambertMaterial({ color: '#101d34' });
  const foot = new T.Mesh(footGeo, footMat);
  foot.position.y = -0.95;
  group.add(foot);
  disposables.push(footGeo, footMat);

  const rimGeo = new T.TorusGeometry(5.38, 0.13, 10, 48);
  const rimMat = new T.MeshLambertMaterial({ color: '#dfa949', emissive: '#6a4412', emissiveIntensity: 0.35 });
  const rim = new T.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.0;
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
  const postMat = new T.MeshLambertMaterial({ color: '#243a5a' });
  const capGeo = new T.ConeGeometry(0.24, 0.22, 6);
  const capMat = new T.MeshLambertMaterial({ color: '#d7a143' });
  const orbGeo = new T.IcosahedronGeometry(0.22, 1);
  const orbMat = new T.MeshBasicMaterial({ color: '#ffe38d' });
  const haloGeo = new T.TorusGeometry(0.36, 0.035, 6, 18);
  const haloMat = new T.MeshBasicMaterial({ color: '#ffd06a', transparent: true, opacity: 0.62, blending: T.AdditiveBlending, depthWrite: false });
  disposables.push(postGeo, postMat, capGeo, capMat, orbGeo, orbMat, haloGeo, haloMat);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const buoy = new T.Group();
    const post = new T.Mesh(postGeo, postMat);
    post.position.y = 0.04;
    const orb = new T.Mesh(orbGeo, orbMat);
    orb.position.y = 0.46;
    const cap = new T.Mesh(capGeo, capMat);
    cap.position.y = 0.78;
    const halo = new T.Mesh(haloGeo, haloMat);
    halo.position.y = 0.46;
    halo.rotation.x = Math.PI / 2;
    buoy.add(post, orb, cap, halo);
    buoy.position.set(Math.cos(a) * 6.6, 0.2, Math.sin(a) * 6.6);
    group.add(buoy);
    beacons.push({ buoy, halo, baseAngle: a, phase: i * 1.08 });
  }

  // Warm golden twilight lantern motes floating gently around the vessel
  const moteCount = 44;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 2.4 + Math.random() * 5.2;
    motePos[i * 3] = Math.cos(a) * rad;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 6.2;
    motePos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute('position', new T.Float32BufferAttribute(motePos, 3));
  const moteMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying float vFade;
      void main() {
        vec3 p = position;
        float lift = mod(p.y + uTime * 0.28, 6.4);
        p.y = 0.35 + lift;
        p.x += sin(uTime * 0.8 + p.z) * 0.16;
        p.z += cos(uTime * 0.7 + p.x) * 0.16;
        vFade = sin((lift / 6.4) * 3.14159);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(24.0 / max(1.0, -mv.z), 2.0, 6.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.06, d) * vFade * 0.85;
        gl_FragColor = vec4(1.0, 0.86, 0.48, a);
      }
    `,
  });
  const motes = new T.Points(moteGeo, moteMat);
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  function update(t, reduced) {
    const tt = reduced ? t * 0.12 : t;
    waterMat.uniforms.uTime.value = tt;
    moteMat.uniforms.uTime.value = tt;
    for (const b of beacons) {
      const a = b.baseAngle + (reduced ? 0 : t * 0.06);
      b.buoy.position.set(Math.cos(a) * 6.6, 0.24 + Math.sin(tt * 1.7 + b.phase) * (reduced ? 0.03 : 0.18), Math.sin(a) * 6.6);
      b.halo.rotation.z = tt * 0.9 + b.phase;
    }
  }

  function dispose() {
    for (const item of disposables) item.dispose?.();
  }

  return { group, update, dispose };
}

function disposeObjectTree(obj) {
  if (!obj) return;
  obj.traverse?.(node => {
    if (node.geometry && typeof node.geometry.dispose === 'function') node.geometry.dispose();
    const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
    for (const m of mats) {
      for (const k of ['map', 'emissiveMap', 'alphaMap']) {
        if (m[k] && typeof m[k].dispose === 'function') m[k].dispose();
      }
      if (typeof m.dispose === 'function') m.dispose();
    }
  });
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
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  scene.fog = new T.Fog('#253156', 28, 72);

  const camera = new T.PerspectiveCamera(40, 16 / 9, 0.2, 160);
  // Bow points along -Z and masts rise to ~6.0; centre camera squarely on the whole silhouette.
  const lookTarget = new T.Vector3(0, 2.55, -0.45);

  const hemi = new T.HemisphereLight('#d6eaff', '#1c4f69', 1.22);
  scene.add(hemi);

  // Warm sunset key illuminating the bow figurehead and emblem sail from front-starboard
  const keyLight = new T.DirectionalLight('#ffd89c', 2.15);
  keyLight.position.set(9, 13, -10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -6;
  scene.add(keyLight);

  // Cool twilight rim light separating the hull & sterncastle from the sky
  const rimLight = new T.DirectionalLight('#7cc6ff', 0.95);
  rimLight.position.set(-10, 7, 10);
  scene.add(rimLight);

  const fillLight = new T.DirectionalLight('#ffb96b', 0.48);
  fillLight.position.set(0, 3.5, 9);
  scene.add(fillLight);

  const sky = createSkyDome();
  scene.add(sky.mesh);

  const pedestal = createWaterPedestal();
  scene.add(pedestal.group);

  const shipHolder = new T.Group();
  scene.add(shipHolder);

  let currentShip = null;
  let activeSpec = { ...DEFAULT_SHIP, ...initialSpec };

  function setShip(spec) {
    activeSpec = { ...DEFAULT_SHIP, ...spec };
    if (currentShip) {
      shipHolder.remove(currentShip.group);
      if (typeof currentShip.dispose === 'function') currentShip.dispose();
      else disposeObjectTree(currentShip.group);
      currentShip = null;
    }
    const built = buildCustomShip(T, activeSpec, { showcase: true });
    if (built && built.group) {
      built.group.traverse?.(node => {
        if (node.isMesh && !node.material?.transparent) node.castShadow = true;
      });
      shipHolder.add(built.group);
      currentShip = built;
    }
  }

  setShip(activeSpec);

  // Interactive 360° orbit camera starting at a flattering front-starboard 3/4 bow angle
  const still = reducedMotionQuery();
  let azimuth = 2.48;
  let elevation = 0.24;
  let targetAzimuth = azimuth;
  let targetElevation = elevation;
  let radius = 12.2;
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

  function resize() {
    if (disposed) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 640));
    const h = Math.max(180, Math.round(rect.height || 360));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 1.25 ? 46 : 40;
    radius = aspect < 1.25 ? 14.0 : 12.2;
    camera.updateProjectionMatrix();
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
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
    targetAzimuth -= dx * 0.0105;
    targetElevation = clamp(targetElevation + dy * 0.0075, 0.06, 0.78);
    idleDelay = 2.4;
  }

  function onPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    stageEl.classList.remove('is-dragging');
    try { if (pointerId !== null) canvas.releasePointerCapture(pointerId); } catch (_) {}
    pointerId = null;
    if (e && e.type === 'pointercancel') idleDelay = 1.0;
  }

  function onCanvasKey(e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); targetAzimuth += 0.35; idleDelay = 2.4; }
    else if (e.key === 'ArrowRight') { e.preventDefault(); targetAzimuth -= 0.35; idleDelay = 2.4; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); targetElevation = clamp(targetElevation + 0.1, 0.06, 0.78); idleDelay = 2.4; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); targetElevation = clamp(targetElevation - 0.1, 0.06, 0.78); idleDelay = 2.4; }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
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
    elapsed += dt;

    if (!dragging) {
      if (idleDelay > 0) idleDelay = Math.max(0, idleDelay - dt);
      else if (!reduced) targetAzimuth += dt * 0.25;
    }

    const damp = Math.min(1, dt * 8.5);
    azimuth += (targetAzimuth - azimuth) * damp;
    elevation += (targetElevation - elevation) * damp;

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

    sky.mat.uniforms.uTime.value = reduced ? elapsed * 0.12 : elapsed;
    pedestal.update(elapsed, reduced);

    renderer.render(scene, camera);
  }

  raf = requestAnimationFrame(frame);

  return {
    setShip,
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
      canvas.removeEventListener('keydown', onCanvasKey);
      if (currentShip) {
        shipHolder.remove(currentShip.group);
        if (typeof currentShip.dispose === 'function') currentShip.dispose();
        else disposeObjectTree(currentShip.group);
        currentShip = null;
      }
      pedestal.dispose();
      sky.geo.dispose();
      sky.mat.dispose();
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
      <div class="studio3d-canvas-wrap" data-stage>
        <canvas class="studio3d-canvas" aria-label="Interactive 3D ship turntable preview" tabindex="0"></canvas>
        <span class="studio3d-hint">Drag to orbit 360°</span>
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
    engine.setVisible(activeTab === 'shipyard');
  } else {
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
    close: () => sheetRef.close(),
    get tab() { return activeTab; },
    get spec() { return { ...previewSpec }; },
    get equipped() { return { ...equipped }; },
    get webgl() { return !!engine; },
  };
  window.__shipyard = api;

  return sheetRef;
}
