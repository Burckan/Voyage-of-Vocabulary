// The 3D world: sea, boat, gates and islands. Everything is drawn from code, there are no model or picture files.
// The boat sails towards -z. `s` is the distance sailed, `x` the distance to the right of the middle channel.
import * as T from './three.js';
import {
  applyFilmicRenderer, bakeVertexAO, createSurfaceTextures, createPbrMaterial, createContactShadow, createWaterShader,
  createWindFoliageShader, createVolumetricShaft, createBloomHalo, createFireflyField, createDampedCameraRig,
  createHdriSky, createPostPipeline,
} from './visuals3d.js';
import { buildCustomShip, buildIslandLandmark3D, buildLighthouseBeam, buildStormLeviathan } from './models3d.js';

export const CHANNELS = [-5.4, 0, 5.4];
export const TEAM_COLORS = ['#d8343f', '#2f7fd0', '#f0b429', '#2c9a62'];
const HALF = 2.7;

const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rgb = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;

// 31.12.2026 — Sample the four swells in createWaterShader at the hull, gates and collectibles.
const WAVE_AMP = 0.32, WAVE_FREQ = 0.24;
const swells = [[0.8, 0.6, 1, 1], [-0.47, 0.883, 1.83, 0.52], [0.97, -0.243, 3.1, 0.27], [-0.72, -0.694, 5.3, 0.13]]
  .map(([dx, dz, freq, amp]) => {
    const k = WAVE_FREQ * freq;
    return { x: dx * k, z: dz * k, speed: 1.25 * Math.sqrt(k), height: WAVE_AMP * amp };
  });
export const wave = (x, z, t) => {
  let y = 0;
  for (let i = 0; i < swells.length; i++) {
    const w = swells[i];
    y += w.height * Math.sin(w.x * x + w.z * z - t * w.speed);
  }
  return y;
};

// ---------- the light of the day: a voyage starts in the morning and arrives at dusk ----------
const MOODS = [
  { top: '#2f86cf', mid: '#93cdea', low: '#fdeccd', fog: '#cfe5ea', deep: '#0d5f8c', shallow: '#46c8c2', sky: '#d8efff', ground: '#6d8f8a', sun: '#fff0cf', power: 2.3, up: 0.34, stars: 0, night: 0 },
  { top: '#1a78cc', mid: '#74c1ee', low: '#e2f4fb', fog: '#cbe8f4', deep: '#0a679b', shallow: '#3dd0c8', sky: '#dcf2ff', ground: '#6f958c', sun: '#fffaf0', power: 2.6, up: 0.8, stars: 0, night: 0 },
  { top: '#2a74b8', mid: '#9ccbdb', low: '#ffe3ac', fog: '#dfe0c9', deep: '#0e5d86', shallow: '#45c0b4', sky: '#ffeed2', ground: '#7c8f7c', sun: '#ffe9b8', power: 2.5, up: 0.45, stars: 0, night: 0.05 },
  { top: '#3a5b9c', mid: '#e79d7e', low: '#ffd48f', fog: '#e3ae92', deep: '#1c4a74', shallow: '#4a9f9c', sky: '#ffd9b8', ground: '#7d6a72', sun: '#ffc27c', power: 2.2, up: 0.17, stars: 0.05, night: 0.5 },
  { top: '#151c4a', mid: '#5b4584', low: '#ee8f70', fog: '#6d5683', deep: '#14284f', shallow: '#2a6480', sky: '#b7a8ea', ground: '#473b58', sun: '#ffab8c', power: 1.35, up: 0.05, stars: 0.6, night: 1 },
];
const DAY_MOOD = MOODS[1];
const NIGHT_MOOD = { top: '#081028', mid: '#14244a', low: '#2a436e', fog: '#1b2d52', deep: '#071730', shallow: '#154463', sky: '#8ba4d6', ground: '#2a3550', sun: '#cce0ff', power: 1.15, up: 0.36, stars: 1, night: 1 };
const CAM_RIGS = {
  chase:  { fx: 0.62, y: 8.0,  yTall: 7.6,  hK: 0.25, back: 17.5, backTall: 13.5, lx: 0.42, ly: 2.2, lyTall: 1.7, ahead: 12, fov: 54, fovWide: 50, fovTall: 66, fastFov: 9,  surgeBack: 1.65, surgeY: 0.55, surgeAhead: 2.4, surgeFov: 5.5 },
  close:  { fx: 0.84, y: 5.35, yTall: 5.6,  hK: 0.42, back: 11.2, backTall: 9.8,  lx: 0.62, ly: 3.0, lyTall: 2.8, ahead: 18, fov: 62, fovWide: 58, fovTall: 72, fastFov: 11, surgeBack: 1.25, surgeY: 0.38, surgeAhead: 3.0, surgeFov: 6.5 },
  aerial: { fx: 0.32, y: 16.5, yTall: 17.5, hK: 0.15, back: 26.5, backTall: 24.5, lx: 0.25, ly: 1.4, lyTall: 1.4, ahead: 16, fov: 48, fovWide: 44, fovTall: 58, fastFov: 5,  surgeBack: 1.1,  surgeY: 0.35, surgeAhead: 1.8, surgeFov: 3.0 },
};

// ---------- geometry kit: simple shapes with a colour and a night glow, melted into one mesh ----------
const GEO = {
  box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 8), cyl6: new T.CylinderGeometry(0.75, 1, 1, 6), cone: new T.ConeGeometry(1, 1, 7),
  pyr: new T.ConeGeometry(1, 1, 4), ball: new T.IcosahedronGeometry(1, 1), rock: new T.IcosahedronGeometry(1, 0), dome: new T.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), ring: new T.TorusGeometry(1, 0.28, 6, 12),
};

const POLE_X = [-8.1, -2.7, 2.7, 8.1];
class Kit {
  constructor(uvScale = 1) {
    this.p = []; this.c = []; this.g = []; this.u = []; this.uvScale = uvScale;
    this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.v = new T.Vector3(); this.k = new T.Vector3();
  }
  // at: [x, y, z] of the centre · size: number or [x, y, z] · turn: [x, y, z] in radians
  put(shape, color, at, size = 1, turn = [0, 0, 0], glow = null) {
    const geo = GEO[shape], pos = geo.attributes.position, norm = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index, n = idx ? idx.count : pos.count;
    const c = Array.isArray(color) ? color : rgb(color), g = glow ? (Array.isArray(glow) ? glow : rgb(glow)) : [0, 0, 0];
    const sx = Array.isArray(size) ? size[0] : size, sy = Array.isArray(size) ? size[1] : size, sz = Array.isArray(size) ? size[2] : size, sc = this.uvScale;
    this.m.compose(new T.Vector3(...at), this.q.setFromEuler(this.e.set(...turn)), this.k.set(sx, sy, sz));
    for (let i = 0; i < n; i++) {
      const vi = idx ? idx.getX(i) : i;
      this.v.fromBufferAttribute(pos, vi).applyMatrix4(this.m);
      this.p.push(this.v.x, this.v.y, this.v.z); this.c.push(...c); this.g.push(...g);
      if (uv) {
        const ux = uv.getX(vi), uy = uv.getY(vi);
        if (shape === 'box' && norm) {
          const nx = Math.abs(norm.getX(vi)), ny = Math.abs(norm.getY(vi));
          if (ny > 0.5) {
            if (sz > sx) this.u.push(uy * sz * sc, ux * sx * sc);
            else this.u.push(ux * sx * sc, uy * sz * sc);
          } else if (nx > 0.5) this.u.push(ux * sz * sc, uy * sy * sc);
          else this.u.push(ux * sx * sc, uy * sy * sc);
        } else if (shape === 'cyl' || shape === 'cyl6' || shape === 'cone') {
          this.u.push(ux * Math.max(0.5, Math.PI * (sx + sz) * 0.5 * sc), uy * Math.max(0.5, sy * sc));
        } else {
          this.u.push(ux * Math.max(0.5, Math.max(sx, sz) * sc), uy * Math.max(0.5, sy * sc));
        }
      } else {
        this.u.push((this.v.x + this.v.z) * 0.25 * sc, this.v.y * 0.25 * sc);
      }
    }
    return this;
  }
  tri(a, b, c, color) { this.p.push(...a, ...b, ...c); for (const pt of [a, b, c]) { this.c.push(...color); this.g.push(0, 0, 0); this.u.push(pt[0] * 0.2 * this.uvScale, pt[2] * 0.2 * this.uvScale); } }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('glow', new T.Float32BufferAttribute(this.g, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals(); return g;
  }
}

// ---------- shaders ----------
function paint(night) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow; uniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uNight;');
  };
  return m;
}
const skyMaterial = () => new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, depthTest: false,
  uniforms: { uFog: { value: new T.Color() }, uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() }, uSun: { value: new T.Color() }, uDir: { value: new T.Vector3() }, uStars: { value: 0 }, uTime: { value: 0 }, uRain: { value: 0 }, uLightning: { value: 0 } },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 vDir; uniform vec3 uFog, uTop, uMid, uLow, uSun, uDir; uniform float uStars, uTime, uRain, uLightning;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.18, h)); c = mix(c, uTop, smoothstep(0.09, 0.49, h));
      float m = max(dot(d, uDir), 0.0);
      c += uSun * (smoothstep(0.9975, 0.9983, m) * 0.9 * (1.0 - uRain * 0.85) + pow(m, 180.0) * 0.35 * (1.0 - uRain * 0.65) + pow(m, 10.0) * 0.16 * (1.0 - uRain * 0.45));
      if (uLightning > 0.001) {
        float sheet = smoothstep(-0.02, 0.52, h) * (0.45 + 0.55 * smoothstep(0.1, 0.9, 1.0 - abs(d.x - 0.22)));
        c += vec3(0.76, 0.87, 1.0) * sheet * uLightning * 0.48;
      }
      vec3 g = floor(d * 120.0); float s = hash(g);
      c += vec3(1.0, 0.95, 0.88) * step(0.9965, s) * uStars * smoothstep(0.1, 0.4, h) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 900.0)) * (1.0 - smoothstep(0.1, 0.55, length(fract(d * 120.0) - 0.5)));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      gl_FragColor.rgb = mix(uFog, gl_FragColor.rgb, smoothstep(-0.015, 0.075, h));
      #include <colorspace_fragment>
    }`,
});
const SHORES = 7, HULLS = 4;
// 31.12.2026 — Add shoreline and gameplay effects to the lit sea before tone mapping.
// One pass keeps reflections, weather, all four wakes and the manta on the same moving surface.
function waterMaterial() {
  const sea = createWaterShader(T, {
    waveAmp: WAVE_AMP, waveFreq: WAVE_FREQ, reflectionStrength: 0.44, foamStrength: 0.26, opacity: 1,
  });
  sea.transparent = true; // only the water over the manta becomes translucent
  Object.assign(sea.uniforms, {
    uManta: { value: new T.Vector3() },
    uShore: { value: Array.from({ length: SHORES }, () => new T.Vector3(0, 0, -1)) },
    uHull: { value: Array.from({ length: HULLS }, () => new T.Vector3(0, 0, -1)) },
    uWake: { value: new Float32Array(HULLS) },
    uSurge: { value: 0 }, uFever: { value: 0 }, uRain: { value: 0 }, uLightning: { value: 0 },
  });
  sea.fragmentShader = `
    uniform float uSurge, uFever, uRain, uLightning;
    uniform vec3 uManta, uShore[${SHORES}], uHull[${HULLS}];
    uniform float uWake[${HULLS}];
  ` + sea.fragmentShader.replace('#include <tonemapping_fragment>', `
    {
      vec2 p = vWorld.xz;
      float shore = 0.0, surf = 0.0, wake = 0.0, playerWake = 0.0;
      for (int i = 0; i < ${SHORES}; i++) {
        if (uShore[i].z <= 0.0) continue;
        vec2 delta = p - uShore[i].xy;
        float d = length(delta) - uShore[i].z;
        if (d > 13.0) continue;
        shore = max(shore, 1.0 - smoothstep(0.0, 13.0, d));
        float edge = d + 0.45 * sin(atan(delta.y, delta.x) * 9.0 + uTime * 0.4);
        float breaker = abs(edge - 1.3 - sin(uTime * 0.7) * 0.7);
        surf = max(surf, max(0.9 * (1.0 - smoothstep(0.0, 0.7, edge)), 0.75 * (1.0 - smoothstep(0.0, 0.35, breaker))));
      }
      for (int i = 0; i < ${HULLS}; i++) {
        if (uHull[i].z <= 0.0 || uWake[i] < 0.001) continue;
        vec2 delta = p - uHull[i].xy;
        float back = delta.y - 0.2, side = abs(delta.x);
        if (back < -2.6 || back > 26.0 || side > 10.0) continue;
        float k = uWake[i] * (1.0 - max(back, 0.0) / 26.0);
        if (i == 0) k *= 1.0 + uSurge * 0.42 + uFever * 0.28;
        float arm = 0.8 + max(back, 0.0) * 0.27 + (lace - 0.5) * 0.64, width = 0.22 + max(back, 0.0) * 0.045;
        float trail = (1.0 - smoothstep(0.0, width, abs(side - arm))) * smoothstep(0.3, 0.62, lace + k * 0.35);
        if (back > 1.0) trail = max(trail, (1.0 - smoothstep(0.0, 0.95 + back * 0.03, side)) * smoothstep(0.42, 0.7, lace + k * 0.22) * 0.8);
        trail *= 0.48 + 0.52 * smoothstep(0.28, 0.78, lace);
        wake = max(wake, k * trail);
        if (i == 0) playerWake = k * trail;
      }
      vec3 seaColor = mix(gl_FragColor.rgb, shallow, shore * 0.56 * (1.0 - fresnel));
      float ripple = 0.0;
      if (uRain > 0.01) {
        ripple = cloud(p * 3.6 + vec2(uTime * 1.3, -uTime * 2.0)) * cloud(p * 7.4 - vec2(uTime * 2.2, uTime * 1.6));
        seaColor += mix(uSky, vec3(0.76, 0.88, 1.0), 0.45) * smoothstep(0.28, 0.68, ripple) * (0.06 + fresnel * 0.16 + uLightning * 0.28) * uRain * near;
      }
      float wet = clamp(uNight * 0.82 + uRain * 0.32 + uNight * uRain * 0.55 + uFever * 0.35, 0.0, 1.45);
      if (wet > 0.01) {
        vec2 delta = p - uHull[0].xy - vec2(0.7, 2.1);
        float fall = exp(-length(delta * vec2(1.0, 0.32)) * 0.87);
        float shimmer = 0.18 + 0.82 * smoothstep(0.2, 0.82, lace + n.z * 0.76);
        seaColor += vec3(1.0, 0.63, 0.2) * fall * shimmer * (1.0 + uRain * ripple) * (0.22 + fresnel * 0.25) * wet;
      }
      vec3 whitecap = mix(vec3(1.0), uSky, 0.35) * (1.0 - uNight * 0.38);
      float feverWave = 0.85 + 0.18 * sin(uTime * 4.5 - p.y * 0.4);
      whitecap = mix(whitecap, vec3(1.0, 0.87, 0.44), clamp(playerWake * (uSurge * 1.45 + uFever * 0.95 * feverWave), 0.0, 0.95));
      seaColor = mix(seaColor, whitecap, min(1.0, max(surf, wake)) * 0.85);
      seaColor += vec3(1.0, 0.84, 0.38) * playerWake * uFever * (0.22 + 0.14 * sin(p.x * 2.1 + p.y * 1.6 - uTime * 5.2));
      float manta = 1.0 - smoothstep(3.0, 7.0, length(p - uManta.xz));
      gl_FragColor = vec4(seaColor, 1.0 - 0.42 * manta);
    }
    #include <tonemapping_fragment>
  `);
  return sea;
}

// Soft round lights: sparks, spray and the glow of lanterns.
class Glows {
  constructor(max, additive = true) {
    this.max = max; this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.span = new Float32Array(max); this.base = new Float32Array(max); this.pull = new Float32Array(max); this.n = 0;
    const g = new T.BufferGeometry();
    const posA = new T.BufferAttribute(this.pos, 3), colA = new T.BufferAttribute(this.col, 3), sizeA = new T.BufferAttribute(this.size, 1);
    posA.setUsage(T.DynamicDrawUsage); colA.setUsage(T.DynamicDrawUsage); sizeA.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', posA); g.setAttribute('color', colA); g.setAttribute('size', sizeA);
    this.attrs = [posA, colA, sizeA];
    this.scale = { value: 600 };
    this.points = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : 1, uniforms: { uScale: this.scale },
      vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vC; uniform float uScale; void main(){ vC = color; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.1, -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = ${additive ? 'pow(max(0.0, 1.0 - d), 1.8)' : 'smoothstep(1.0, 0.7, d) * 0.85'}; if (a < 0.01) discard; gl_FragColor = vec4(${additive ? 'vC * a, 1.0' : 'vC, a'}); }`,
    }));
    this.points.frustumCulled = false;
  }
  add(x, y, z, vx, vy, vz, color, size, span, pull) {
    const i = this.n++ % this.max, j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = color.r; this.col[j + 1] = color.g; this.col[j + 2] = color.b;
    this.base[i] = size; this.life[i] = this.span[i] = span; this.pull[i] = pull;
  }
  setPoint(i, x, y, z, r, g, b, size) {
    const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.col[j] = r; this.col[j + 1] = g; this.col[j + 2] = b;
    this.size[i] = size;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.pull[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = this.base[i] * Math.max(0, this.life[i] / this.span[i]);
    }
    this.touch();
  }
  touch() { this.attrs[0].needsUpdate = this.attrs[1].needsUpdate = this.attrs[2].needsUpdate = true; }
}

// ---------- pictures on cloth ----------
const PAPER = '#fbfaf4', INK = '#19212b', PEN = '#bc2130';
function canvasTexture(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return { c, x: c.getContext('2d'), t }; }
function tick(x, cx, cy, k, color = PEN) { // the teacher's red tick, which is also the V of the voyage
  x.save(); x.translate(cx, cy); x.scale(k, k); x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 15;
  x.beginPath(); x.moveTo(-46, -6); x.quadraticCurveTo(-28, 14, -14, 46); x.quadraticCurveTo(10, -18, 56, -56); x.stroke(); x.restore();
}
function markDamage(map, original, damage) {
  const x = map.image.getContext('2d'), W = 256, H = 256;
  x.putImageData(original, 0, 0);
  // Progressive pirate-battle sail wear (mends cleanly when the hull is repaired)
  if (damage >= 1) {
    x.save();
    x.fillStyle = 'rgba(42,35,30,.22)';
    x.beginPath(); x.ellipse(W * 0.24, H * 0.72, 26, 18, -0.3, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#332820'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(W * 0.16, H * 0.66); x.lineTo(W * 0.31, H * 0.78); x.moveTo(W * 0.28, H * 0.65); x.lineTo(W * 0.19, H * 0.78); x.stroke();
    if (damage >= 2) {
      x.fillStyle = 'rgba(30,24,22,.32)';
      x.beginPath(); x.ellipse(W * 0.78, H * 0.28, 30, 22, 0.25, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#241c17'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(W * 0.68, H * 0.22); x.lineTo(W * 0.86, H * 0.34); x.moveTo(W * 0.82, H * 0.19); x.lineTo(W * 0.72, H * 0.36); x.stroke();
    }
    x.restore();
  }
  map.needsUpdate = true;
}
function drawBanner(tex, text, mark) { // mark: undefined, 'tick' or 'strike'
  const { c, x, t } = tex, W = c.width, H = c.height;
  x.fillStyle = mark === 'tick' ? '#fffdf0' : PAPER; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(43,74,139,.16)'; x.lineWidth = 2; for (let y = 42; y < H; y += 42) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  x.strokeStyle = INK; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10);
  let size = 74, lines;
  for (; size > 26; size -= 3) {
    x.font = `${size}px "Young Serif", Georgia, serif`; lines = [''];
    for (const w of text.split(' ')) { const l = lines[lines.length - 1], n = l ? l + ' ' + w : w; if (x.measureText(n).width > W - 56 && l) lines.push(w); else lines[lines.length - 1] = n; }
    if (lines.length * size * 1.12 < H - 34 && lines.every(l => x.measureText(l).width <= W - 56)) break;
  }
  x.fillStyle = mark === 'strike' ? '#6a727c' : INK; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.12 + 3));
  if (mark === 'strike') { x.strokeStyle = PEN; x.lineWidth = 13; x.lineCap = 'round'; x.beginPath(); x.moveTo(40, H * 0.62); x.quadraticCurveTo(W / 2, H * 0.36, W - 40, H * 0.44); x.stroke(); }
  if (mark === 'tick') tick(x, W - 66, H - 62, 0.9);
  t.needsUpdate = true;
}

// ---------- the boat ----------
function breachGeometry(side) {
  const k = new Kit();
  const s = side;
  k.put('box', '#1c1816', [s * 0.94, 0.66, side > 0 ? -0.35 : 0.45], [0.14, 0.34, 0.72], [0.08, 0, s * 0.12]);
  k.put('box', '#5c3c22', [s * 0.99, 0.78, side > 0 ? -0.58 : 0.68], [0.07, 0.08, 0.46], [0.22, s * 0.28, 0.18]);
  k.put('box', '#4a2f1a', [s * 0.99, 0.52, side > 0 ? -0.14 : 0.24], [0.07, 0.08, 0.42], [-0.25, -s * 0.24, -0.15]);
  return k.build();
}
// 29.12.2026 — Preserve race physics and damage overlays while the shipyard
// model owns the rig, steering, captain and sail art.
function buildBoat(mat, team, spec, { textures, reducedMotion }) {
  const model = buildCustomShip(T, spec, { teamColor: team?.color, teamLabel: team?.label, textures, reducedMotion });
  const root = new T.Group(), body = model.group; root.add(body);
  // The deck and mast are part of the batched hull. Keep small fittings out of the shadow pass.
  body.traverse(o => { if (o.isMesh) o.castShadow = false; });
  for (const part of [model.hull, model.sail, model.foreSail, model.pennant]) {
    if (part) part.castShadow = part.receiveShadow = true;
  }
  const scar1 = new T.Mesh(breachGeometry(1), mat), scar2 = new T.Mesh(breachGeometry(-1), mat);
  scar1.visible = scar2.visible = false;
  body.add(scar1, scar2);
  const map = model.sailMat.map, original = team ? null : map.image.getContext('2d').getImageData(0, 0, 256, 256);
  const b = { root, body, model, sail: model.sail, flag: model.pennant, mastLamp: model.mastLamp, sternLamp: model.lantern,
    glow: model.lantern.position, mastGlow: model.mastLamp.position,
    x: 0, s: 0, h: 0, roll: 0, pitch: 0, belly: 0.4, wantBelly: 0.4, speed: 0, wake: 0, lean: 0, yaw: 0, lift: 0, damage: 0, recoil: 0, feverMix: 0,
    setDamage(lvl) {
      const next = clamp(Math.round(lvl), 0, 3);
      if (next === b.damage) return;
      b.damage = next;
      scar1.visible = next >= 1;
      scar2.visible = next >= 2;
      if (original) markDamage(map, original, next);
    },
    pose(dt, t, fever) {
      b.feverMix = fever;
      b.belly += (b.wantBelly + fever*0.24 + Math.sin(t*2.3)*0.05 - b.belly) * Math.min(1, dt*3.5);
      model.update(reducedMotion ? 0 : t, b);
      b.recoil = Math.max(0, b.recoil - dt*3.8);
    } };
  return b;
}

// ---------- islands ----------
const SAND = rgb('#efdcae'), GRASS = rgb('#7fb069'), GRASS2 = rgb('#5f9b58'), STONE = rgb('#9a9aa0');
// Height of the big island: a quay in front (+z) and a hill behind.
const R = 25;
function hill(x, z, seed) {
  const r = Math.hypot(x, z) / R, a = Math.atan2(z, x), edge = 1 - r * (1 + 0.09 * Math.sin(a * 3 + seed) + 0.06 * Math.sin(a * 7 + seed * 2));
  if (edge <= 0) return -1.6 + Math.max(-1.4, edge * 6);
  const flat = 1.25 * ease(edge * 7), back = clamp((4 - z) / 20, 0, 1);
  return flat + ease(edge * 1.7) * back * (5.4 + Math.sin(x * 0.4 + seed) * 0.5) * clamp(edge * 2.4, 0, 1);
}
function landGeometry(kit, height, radius, seed, rings = 9, parts = 26) {
  const at = (i, j) => { const r = (i / rings) * radius * 1.12, a = ((j + (i % 2) * 0.5) / parts) * Math.PI * 2; const x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, height(x, z), z]; };
  for (let i = 0; i < rings; i++) for (let j = 0; j < parts; j++) {
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j);
    for (const t of [[a, b, c], [a, c, d]]) {
      const y = (t[0][1] + t[1][1] + t[2][1]) / 3, steep = Math.max(...t.map(p => p[1])) - Math.min(...t.map(p => p[1])), n = 0.92 + rand(i * 31 + j * 7 + seed) * 0.14;
      kit.tri(t[0], t[1], t[2], mul(y < 0.85 ? SAND : steep > 2.6 ? STONE : rand(i * 5 + j + seed) > 0.5 ? GRASS : GRASS2, n));
    }
  }
}
const pine = (k, x, y, z, s, seed = 0) => { const c = mul(rgb('#3f7f56'), 0.85 + rand(seed + x) * 0.35); k.put('cyl', '#7a5232', [x, y + 0.4 * s, z], [0.13 * s, 0.9 * s, 0.13 * s]); for (let i = 0; i < 3; i++) k.put('cone', mul(c, 0.9 + i * 0.1), [x, y + (1.2 + i * 0.72) * s, z], [(0.95 - i * 0.24) * s, 1.15 * s, (0.95 - i * 0.24) * s], [0, seed + i, 0]); };
const palm = (k, x, y, z, s, seed = 0) => { const lean = (rand(seed) - 0.5) * 0.5; for (let i = 0; i < 4; i++) k.put('cyl6', '#a57c4e', [x + lean * i * 0.45 * s, y + (0.4 + i * 0.75) * s, z], [0.14 * s, 0.82 * s, 0.14 * s], [0, 0, -lean * 0.5]); const tx = x + lean * 1.7 * s, ty = y + 3.15 * s; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + seed; k.put('box', i % 2 ? '#4f9d5c' : '#62b06a', [tx + Math.cos(a) * 0.75 * s, ty - 0.12 * s, z + Math.sin(a) * 0.75 * s], [1.5 * s, 0.07 * s, 0.4 * s], [0, -a, -0.35]); } };
const LAMP = [2.2, 1.35, 0.5];
function house(k, x, y, z, w, h, d, wall, roof, turn = 0) {
  const put = (sh, c, p, s, r = 0, g = null) => { const cs = Math.cos(turn), sn = Math.sin(turn); k.put(sh, c, [x + p[0] * cs + p[2] * sn, y + p[1], z - p[0] * sn + p[2] * cs], s, [0, turn + r, 0], g); };
  put('box', wall, [0, h / 2, 0], [w, h, d]); put('pyr', roof, [0, h + w * 0.26, 0], [w * 0.8, w * 0.55, d * 0.8], Math.PI / 4);
  put('box', '#5c3b26', [0, 0.38, d / 2 + 0.02], [w * 0.2, 0.76, 0.05]); for (const q of [-0.3, 0.3]) put('box', '#7f97ad', [w * q, h * 0.62, d / 2 + 0.02], [w * 0.17, h * 0.24, 0.05], 0, LAMP);
}
const LANDMARKS = ['education', 'environment', 'technology', 'work', 'health', 'cities', 'travel', 'media'];
// Twenty lanterns: ten along the quay, ten up on the terrace behind it.
const LANTERNS = Array.from({ length: 20 }, (_, i) => { const front = i < 10, k = (front ? i : i - 10) / 9, a = mix(front ? 2.62 : 2.75, front ? 0.52 : 0.39, k), r = R * (front ? 0.83 : 0.6); return [Math.cos(a) * r, Math.sin(a) * r]; });

function buildIsland(id, mat, bloom, options) {
  const textures = options?.textures;
  const root = new T.Group(), k = new Kit(), seed = LANDMARKS.indexOf(id) * 3.1 + 1, h = (x, z) => hill(x, z, seed);
  landGeometry(k, h, R, seed, 13, 40);
  const top = h(0, -7), landmark = buildIslandLandmark3D(T, id, options);
  landmark.group.position.set(0, top + 0.18, -7); root.add(landmark.group);
  for (let i = 0; i < 26; i++) { const a = rand(i * 2 + seed) * 6.283, r = R * (0.45 + rand(i + seed * 3) * 0.42), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 1 || Math.abs(x) < 10.5 && z > -15) continue; (id === 'travel' ? palm : pine)(k, x, h(x, z) - 0.1, z, 0.9 + rand(i) * 0.7, i); }
  [[-9.5, 11, '#fbf4e4', '#c9694f', 0.25], [-6.2, 13.6, '#f3d9b5', '#4d6f93', 0.1], [6.4, 13.4, '#dfe9ea', '#c9694f', -0.12], [9.7, 11, '#fbf4e4', '#5d8c6a', -0.3], [-13, 8, '#e9c6b0', '#4d6f93', 0.5], [13, 8, '#fbf4e4', '#c9694f', -0.5]].forEach(([x, z, w, r, t], i) => house(k, x, h(x, z) - 0.05, z, 2.3, 1.7 + (i % 2) * 0.5, 2.1, w, r, t));

  // PBR wooden harbour pier: planked deck, side stringers, pilings and pier-head mooring bollards
  const pierKit = new Kit(0.35);
  pierKit.put('box', '#efe1ca', [0, 1.05, R + 3], [2.6, 0.24, 15])
    .put('box', '#d8c4a6', [-1.24, 1.15, R + 3], [0.16, 0.14, 15.1])
    .put('box', '#d8c4a6', [1.24, 1.15, R + 3], [0.16, 0.14, 15.1])
    .put('box', '#c8b090', [0, 1.15, R + 10.5], [2.72, 0.18, 0.22]);
  for (let i = 0; i < 6; i++) for (const s of [-1.1, 1.1]) pierKit.put('cyl', '#ad977d', [s, 0.2, R - 3 + i * 2.6], [0.15, 2.65, 0.15]);
  for (const s of [-1.1, 1.1]) pierKit.put('cyl', '#baa48a', [s, 1.38, R + 10.15], [0.17, 0.54, 0.17]);
  const pierMesh = new T.Mesh(
    bakeVertexAO(pierKit.build(), { min: 0.68, floorY: -0.9, height: 2.6 }),
    createPbrMaterial(T, textures, 'wood', { vertexColors: true, normalScale: 0.9, envMapIntensity: 0.95 }),
  );
  pierMesh.castShadow = pierMesh.receiveShadow = true; root.add(pierMesh);

  // PBR limestone terrace podium, lighthouse foundation and twin curved stone breakwaters
  const [lx, lz] = [15.5, R - 3];
  const stoneKit = new Kit(0.28);
  stoneKit.put('cyl', '#e8e0cf', [0, top - 1.1, -7], [10.5, 2.6, 8.2])
    .put('rock', '#c8c6c2', [lx, 0, lz], [3.4, 1.7, 3])
    .put('cyl6', '#dcd8ce', [lx, 1.12, lz], [1.68, 0.72, 1.68]);
  // East breakwater linking the quay shore to the lighthouse headland
  [[9.2, 0.45, R - 3.6, 3.2, 1.4, 2.1, -0.32], [12.1, 0.5, R - 2.6, 3.1, 1.5, 2.1, -0.18], [16.9, 0.36, R + 0.5, 2.6, 1.25, 3.2, 0.34]]
    .forEach(([x, y, z, sx, sy, sz, ry]) => stoneKit.put('box', '#d6d2c8', [x, y, z], [sx, sy, sz], [0, ry, 0]));
  // West breakwater mole framing the harbour entrance with stone capping
  [[-9.4, 0.44, R - 3.6, 3.2, 1.38, 2.1, 0.36], [-12.0, 0.5, R - 1.7, 3.2, 1.46, 2.1, 0.62], [-13.8, 0.52, R + 0.9, 2.8, 1.48, 2.2, 0.92], [-14.5, 0.46, R + 3.4, 2.4, 1.42, 2.4, 0.25]]
    .forEach(([x, y, z, sx, sy, sz, ry]) => stoneKit.put('box', '#d4d0c6', [x, y, z], [sx, sy, sz], [0, ry, 0]));
  stoneKit.put('cyl6', '#e4e0d6', [-14.5, 1.24, R + 3.4], [0.92, 0.36, 0.92]);
  const stoneMesh = new T.Mesh(
    bakeVertexAO(stoneKit.build(), { min: 0.66, floorY: -0.8, height: 3.4 }),
    createPbrMaterial(T, textures, 'stone', { vertexColors: true, normalScale: 0.95, envMapIntensity: 0.85 }),
  );
  stoneMesh.castShadow = stoneMesh.receiveShadow = true; root.add(stoneMesh);

  // PBR brass bollard caps, breakwater marker and lighthouse gallery bands
  const brassKit = new Kit(0.65);
  for (const s of [-1.1, 1.1]) brassKit.put('ball', '#fff0c8', [s, 1.68, R + 10.15], [0.19, 0.14, 0.19]);
  brassKit.put('cyl', '#fff0c8', [-14.5, 1.56, R + 3.4], [0.22, 0.34, 0.22])
    .put('cyl', '#fff0c8', [lx, 8.32, lz], [0.98, 0.12, 0.98])
    .put('cyl', '#fff0c8', [lx, 9.32, lz], [0.58, 0.1, 0.58]);
  const harbourBrass = new T.Mesh(
    brassKit.build(),
    createPbrMaterial(T, textures, 'brass', { color: 0xfff0c8, normalScale: 0.6, envMapIntensity: 1.35 }),
  );
  harbourBrass.castShadow = harbourBrass.receiveShadow = true; root.add(harbourBrass);

  for (let i = 0; i < 5; i++) k.put('cyl6', i % 2 ? '#fbfaf4' : PEN, [lx, 2 + i * 1.35, lz], [1.15 - i * 0.12, 1.36, 1.15 - i * 0.12]); k.put('cyl', '#26384f', [lx, 8.2, lz], [0.95, 0.2, 0.95]).put('cyl', '#ffe2a0', [lx, 8.8, lz], [0.5, 1, 0.5], [0, 0, 0], [3, 2.1, 0.9]).put('cone', '#26384f', [lx, 9.7, lz], [0.85, 0.85, 0.85]);
  const beam = buildLighthouseBeam(T, options); beam.group.position.set(lx, 8.8, lz); root.add(beam.group);
  const beacon = beam.group.getObjectByName('bloom-halo') || bloom(beam.group, 8, 0xffc365);
  // lantern posts
  const spots = LANTERNS.map(([x, z]) => [x, h(x, z), z]);
  spots.forEach(([x, y, z]) => k.put('cyl', '#33415a', [x, y + 0.75, z], [0.07, 1.7, 0.07]).put('box', '#26384f', [x, y + 1.62, z], [0.42, 0.07, 0.42]).put('pyr', '#26384f', [x, y + 2.27, z], [0.36, 0.24, 0.36], [0, Math.PI / 4, 0]));
  const quay = new T.Mesh(bakeVertexAO(k.build(), { min: 0.76, floorY: -1, height: 5 }), mat);
  quay.castShadow = quay.receiveShadow = true; root.add(quay);
  const glass = new T.InstancedMesh(GEO.box.clone(), new T.MeshBasicMaterial(), 20), m4 = new T.Matrix4(), dark = new T.Color('#56657a'), warm = new T.Color('#ffd98a'), glows = new Glows(20), HALO = new T.Color('#ffae4d');
  spots.forEach(([x, y, z], i) => { m4.makeScale(0.32, 0.52, 0.32); m4.setPosition(x, y + 1.92, z); glass.setMatrixAt(i, m4); glass.setColorAt(i, dark); }); root.add(glass, glows.points);
  const lit = new Array(20).fill(0); // 0 dark, else the strength of the light
  const isle = { root, spots, lit,
    light(i, now = false) { if (!lit[i]) lit[i] = now ? 1 : 0.01; glass.setColorAt(i, warm); glass.instanceColor.needsUpdate = true; },
    update(dt, t, night) {
      landmark.update(t); beam.update(t, night);
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (lit[i] && lit[i] < 1) lit[i] = Math.min(1, lit[i] + dt * 0.9);
        const k = lit[i], pop = k > 0 && k < 1 ? 1 + Math.sin(k * Math.PI) * 2.4 : 1;
        const b = k * (0.35 + night * 0.65) * (0.92 + Math.sin(t * 3 + i * 2) * 0.08);
        glows.setPoint(i, sp[0], sp[1] + 1.95, sp[2], HALO.r * b, HALO.g * b, HALO.b * b, k ? 3.4 * pop : 0);
      }
      beacon.scale.setScalar(1 + night * 0.42); glows.touch();
    },
    glows };
  return isle;
}
function isletGeometry(kind) {
  const k = new Kit(), r = 4 + kind * 1.1, h = (x, z) => { const q = Math.hypot(x, z) / r, a = Math.atan2(z, x), e = 1 - q * (1 + 0.14 * Math.sin(a * 3 + kind * 2)); return e <= 0 ? -1.6 + Math.max(-1.4, e * 5) : ease(e * 3) * (0.9 + (kind === 3 ? e * 5 : e * 1.6)); };
  landGeometry(k, h, r, kind * 11 + 2, 5, 13);
  if (kind === 0) { palm(k, 0, 1.3, 0, 1.3, 2); palm(k, 1.3, 1.1, 0.6, 1, 5); }
  if (kind === 1) for (let i = 0; i < 6; i++) { const a = i * 1.1, q = 0.6 + i * 0.42; pine(k, Math.cos(a) * q, h(Math.cos(a) * q, Math.sin(a) * q) - 0.1, Math.sin(a) * q, 0.9 + rand(i) * 0.6, i); }
  if (kind === 2) { k.put('rock', '#8f9097', [0, 1.4, 0], [2.2, 2.8, 1.9]).put('rock', '#7d7e87', [1.9, 0.9, 0.9], [1.3, 1.6, 1.2]).put('rock', '#a2a3a9', [-1.8, 0.8, 0.5], [1.2, 1.3, 1.3]); }
  if (kind === 3) k.put('cyl', '#cfc6b2', [0, 3.39, 0], [4.5, 4.62, 3.83]);
  return { geo: k.build(), r };
}

// ---------- a gate: four striped PBR timber poles, brushed brass fittings and three sails ----------
function buildGate(textures, bloom) {
  const root = new T.Group(), postKit = new Kit(0.45), brassKit = new Kit(0.7);
  for (let i = 0; i < 4; i++) {
    const x = POLE_X[i];
    postKit.put('cyl', '#26384f', [x, 0.1, 0], [0.8, 0.9, 0.8]);
    for (let j = 0; j < 7; j++) postKit.put('cyl', j % 2 ? '#fbfaf4' : '#26384f', [x, 1.2 + j * 0.86, 0], [0.13, 0.88, 0.13]);
    brassKit.put('cyl', '#fff0c8', [x, 0.62, 0], [0.62, 0.22, 0.62])
      .put('cyl', '#fff0c8', [x, 3.78, 0], [0.165, 0.18, 0.165])
      .put('cyl', '#fff0c8', [x, 6.86, 0], [0.2, 0.18, 0.2]);
  }
  const buoys = new T.Mesh(
    bakeVertexAO(postKit.build(), { min: 0.78, height: 3.2 }),
    createPbrMaterial(T, textures, 'wood', { map: null, vertexColors: true, normalScale: 0.85, roughness: 0.86, envMapIntensity: 0.92 }),
  );
  buoys.castShadow = buoys.receiveShadow = true; root.add(buoys);
  const fittings = new T.Mesh(
    brassKit.build(),
    createPbrMaterial(T, textures, 'brass', { color: 0xfff0c8, normalScale: 0.6, envMapIntensity: 1.35 }),
  );
  fittings.castShadow = fittings.receiveShadow = true; root.add(fittings);
  const orbGeo = GEO.ball.clone(), ringGeo = GEO.ring.clone();
  const poles = POLE_X.map(x => {
    const orb = new T.Mesh(orbGeo, new T.MeshBasicMaterial({ color: '#c99630' })); orb.position.set(x, 7.2, 0); orb.scale.set(0.32, 0.32, 0.32);
    const ring = new T.Mesh(ringGeo, createPbrMaterial(T, textures, 'brass', {
      map: null, color: '#b58424', emissive: '#955422', emissiveIntensity: 0.36, metalness: 0.84, normalScale: 0.6, envMapIntensity: 1.35,
    }));
    ring.position.set(x, 0.76, 0); ring.rotation.x = Math.PI / 2; ring.scale.set(0.68, 0.68, 0.45);
    ring.receiveShadow = true; root.add(orb, ring);
    const beacon = bloom(root, 4.6, 0xffc05c); beacon.position.copy(orb.position);
    return { x, orb, ring, beacon, glow: 0, want: 0, kind: 0 };
  });
  const arches = CHANNELS.map(cx => {
    const ak = new Kit(0.6), segs = 6;
    for (let s = 0; s < segs; s++) {
      const u0 = -1 + (2 * s) / segs, u1 = -1 + (2 * (s + 1)) / segs;
      const x0 = cx + u0 * (HALF - 0.12), x1 = cx + u1 * (HALF - 0.12);
      const y0 = 7.2 + 0.48 * (1 - u0 * u0), y1 = 7.2 + 0.48 * (1 - u1 * u1);
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      ak.put('box', '#ffffff', [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0], [len + 0.08, 0.15, 0.15], [0, 0, Math.atan2(dy, dx)]);
      if (s === 2) ak.put('box', '#ffffff', [cx, 7.72, 0], [0.28, 0.28, 0.22], [0, 0, Math.PI / 4]);
    }
    const am = createPbrMaterial(T, textures, 'brass', {
      map: null, color: '#b88c3a', emissive: '#b88c3a', emissiveIntensity: 0.28,
      transparent: true, opacity: 0.32, metalness: 0.82, normalScale: 0.55, envMapIntensity: 1.25,
    });
    const mesh = new T.Mesh(ak.build(), am); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
    return { mesh, mat: am };
  });
  const glows = new Glows(3); root.add(glows.points);
  const sails = CHANNELS.map(x => {
    // 31.12.2026 — Composite the words after the mast and impact glows. Keep the
    // depth test so the hull and rig still pass in front of the banners.
    const g = new T.PlaneGeometry(HALF * 2 - 0.36, 2.55, 10, 4), tex = canvasTexture(512, 256);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({
      map: tex.t, side: T.DoubleSide, fog: true, toneMapped: false, transparent: true, forceSinglePass: true,
    }));
    m.renderOrder = 4; m.position.set(x, 5.25, 0); root.add(m);
    const base = Float32Array.from(g.attributes.position.array), l = { m, tex, text: '', lift: 0, want: 0, tint: 1, wantTint: 1, glow: 0, wantGlow: 0, glowKind: 0 };
    l.wave = (t, i) => { const p = g.attributes.position; for (let n = 0; n < p.count; n++) { const u = base[n * 3] / HALF, v = (base[n * 3 + 1] + 1.27) / 2.55; p.setXYZ(n, base[n * 3], base[n * 3 + 1] - (1 - u * u) * 0.2, (1 - u * u) * (0.35 + 0.12 * Math.sin(t * 2 + i + u * 3)) * (1.25 - v * 0.6)); } p.needsUpdate = true; };
    return l;
  });
  return { root, sails, poles, arches, glows, selected: -1, locked: false, sunk: 0 };
}

// Created on demand on entering a boss voyage. All shots, fragments and the
// shock ring live in the scene from then on, even between volleys.
function buildBattle(scene, boat, options, bloom, cameraRig) {
  const { reducedMotion } = options;
  const boss = buildStormLeviathan(T, options), root = new T.Group(); scene.add(root); root.add(boss.group);
  const gold = new T.Color('#ffd35b'), amethyst = new T.Color('#be89ff');
  const shots = [], core = boss.core.position;
  const flash = bloom(root, 16, 0xffba4a); flash.visible = false;
  const shell = new T.IcosahedronGeometry(0.38, 1), metal = new T.MeshBasicMaterial({ color: '#ffdc68' });
  const halo = new T.MeshBasicMaterial({ color: '#ffb139', transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 3; i++) {
    const ball = new T.Mesh(shell, metal), glow = new T.Mesh(shell, halo);
    glow.scale.setScalar(1.85); ball.add(glow); ball.visible = false; root.add(ball);
    shots.push({ ball, start: new T.Vector3(), side: 0 });
  }
  const shock = new T.Mesh(new T.TorusGeometry(1, 0.048, 6, 44),
    new T.MeshBasicMaterial({ color: gold, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  const debris = new T.InstancedMesh(new T.IcosahedronGeometry(1,0), new T.MeshBasicMaterial(), 72);
  const dust = new T.Object3D(), vectors = [];
  for (let i = 0; i < 72; i++) {
    const angle = i*2.4, v = 4+rand(i+1)*14;
    vectors.push(new T.Vector3(Math.cos(angle)*v, Math.sin(angle)*v+4, rand(i*4)*13-3));
    debris.setColorAt(i,i%3 ? gold : amethyst);
  }
  debris.frustumCulled = false; debris.visible = shock.visible = false; root.add(shock,debris);
  const hit = new T.Vector3(), target = new T.Vector3();
  let hp = 1, shownHp = 1, rise = 0, flight = -1, slam = -1, pulse = 0, burst = -1, count = 0, crit = false;
  let distance = 0, flank = 0;
  root.visible = false;
  function set(active, hpRatio, name) {
    if (active && !root.visible) {
      rise = distance = pulse = flank = 0; shownHp = hp = 1; flight = slam = burst = -1;
      for (let i = 0; i < shots.length; i++) shots[i].ball.visible = false;
      boss.group.visible = true; flash.visible = shock.visible = debris.visible = false;
    }
    root.visible = active;
    if (!active) { boat.recoil = 0; return; }
    if (name) boss.group.name = name;
    if (Number.isFinite(hpRatio)) hp = clamp(hpRatio,0,1);
    if (flight < 0) shownHp = hp;
  }
  function fire(fromSide, critical) {
    if (!root.visible || flight >= 0 || !boss.group.visible) return;
    crit = critical; count = crit ? 3 : fromSide === 0 ? 2 : 1;
    boat.recoil = reducedMotion ? 0 : 1;
    cameraRig.impulse(-Math.sign(fromSide) * 0.14, 0.09, crit ? 0.66 : 0.39);
    flight = 0;
    for (let i = 0; i < count; i++) {
      const shot = shots[i], side = i === 2 ? 0 : (fromSide ? Math.sign(fromSide) : -1)*(i ? -1 : 1);
      shot.side = side;
      shot.start.set(side*(boat.model.cannons.length ? 1.61 : 0.96),1.36,side ? -0.4 : -2.7).applyMatrix4(boat.body.matrixWorld);
      shot.ball.position.copy(shot.start); shot.ball.visible = !reducedMotion;
    }
  }
  function impact(world) {
    flight = -1; shownHp = hp;
    for (let i = 0; i < shots.length; i++) shots[i].ball.visible = false;
    if (reducedMotion) { boss.group.visible = hp > 0; return; }
    pulse = 1; burst = 0; hit.copy(target);
    flash.visible = true; flash.material.uniforms.uColor.value.copy(crit ? amethyst : gold);
    debris.count = hp === 0 ? 72 : crit ? 42 : 22;
    shock.visible = debris.visible = true;
    world.sparkle(hit.x,hit.y,hit.z,gold,hp === 0 ? 145 : 38,hp === 0 ? 18 : 9,1.44,7);
    world.sparkle(hit.x,hit.y,hit.z,amethyst,hp === 0 ? 64 : 24,11,1.04,6);
    if (hp === 0) {
      for (let i = -1; i <= 1; i++) world.sparkle(hit.x+i*8,hit.y+4,hit.z-2,gold,60,12,1.56,5);
      world.splash(hit.x,-hit.z,72,10);
    }
  }
  function update(dt, t, gateS, world) {
    if (!root.visible) return;
    rise = reducedMotion ? 1 : Math.min(1,rise+dt*0.82);
    // Stay beyond the question banners, then close in for the exchange of fire.
    const desired = Math.max(32,gateS-boat.s+23);
    distance = distance && !reducedMotion ? mix(distance,desired,Math.min(1,dt*3.4)) : desired;
    const pos = boss.group.position;
    const room = clamp((world.camera.aspect-0.62)*1.7,0,1);
    flank = mix(flank, room*clamp((gateS-boat.s)/16,0,1), reducedMotion ? 1 : Math.min(1,dt*5));
    pos.set(boat.x*0.34+flank*21, (ease(rise)-1)*14 + Math.sin(t*1.64)*0.53, -boat.s-distance);
    target.copy(pos).add(core);
    pulse = Math.max(0,pulse-dt*2.8);
    if (flight >= 0) {
      flight += dt;
      const u = Math.min(1,flight/0.56), arc = 4*u*(1-u);
      if (!reducedMotion) for (let i = 0; i < count; i++) {
        const shot = shots[i], p = shot.ball.position;
        p.lerpVectors(shot.start,target,u); p.y += arc*(i === 2 ? 9 : 5.5); p.x += shot.side*arc*2.8;
        shot.ball.scale.setScalar(0.93+u*0.56);
        world.sparkle(p.x,p.y,p.z,gold,2,1.5,0.78,1.8);
      }
      if (u === 1) impact(world);
    }
    if (burst >= 0) {
      burst += dt;
      const u = Math.min(1,burst/(shownHp === 0 ? 1.32 : 0.75));
      hit.z -= boat.speed*dt*0.9;
      flash.position.copy(hit); flash.scale.setScalar((shownHp === 0 ? 2.2 : crit ? 1.4 : 1) * (0.72 + ease(u)));
      flash.material.uniforms.uOpacity.value = 1.25 * (1 - u) ** 3;
      shock.position.copy(hit); shock.scale.setScalar(1+ease(u)*(shownHp === 0 ? 17 : 8));
      shock.material.opacity = 1-u; shock.rotation.x = u*0.56;
      for (let i = 0; i < debris.count; i++) {
        const v = vectors[i], size = (1-u)*(i%3 ? 0.22 : 0.34);
        dust.position.copy(hit).addScaledVector(v,burst); dust.position.y -= 8*burst*burst;
        dust.rotation.set(i+u*5, u*9, i-u*5); dust.scale.set(size,size*2.3,size);
        dust.updateMatrix(); debris.setMatrixAt(i,dust.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
      if (shownHp === 0) {
        boss.group.scale.setScalar(Math.max(0.001,1-u*u*2)); pos.y -= u*u*14;
        if (u > 0.72) boss.group.visible = false;
      }
      if (u === 1) { burst = -1; flash.visible = shock.visible = debris.visible = false; }
    }
    if (shownHp > 0) boss.group.scale.setScalar(1);
    let strike = 0;
    if (slam >= 0) {
      const was = slam; slam += dt;
      strike = Math.sin(Math.PI*Math.min(1,slam/0.68));
      if (was < 0.29 && slam >= 0.29) {
        world.shake(1.18); world.splash(boat.x,boat.s+3,51,7.3);
      }
      if (slam >= 0.68) slam = -1;
    }
    if (boss.group.visible) boss.update(t,shownHp,pulse,strike);
  }
  return { boss, set, fire, update, get active() { return root.visible; },
    strike() { if (root.visible && !reducedMotion) slam = 0; } };
}

function buildManta() {
  const group = new T.Group(), wings = [], k = new Kit();
  const back = '#0a2942', belly = '#1d5270';
  k.put('ball',back,[0,0,0],[1.11,0.29,1.64]).put('ball',belly,[0,-0.12,0],[0.91,0.19,1.32]);
  k.put('cone',back,[0,0,3.17],[0.15,4.3,0.15],[Math.PI/2,0,0]);
  for (let s = -1; s <= 1; s += 2) {
    k.put('cone',back,[s*0.68,0,-1.68],[0.21,1.48,0.18],[-Math.PI/2,0,s*0.21]);
    const wing = new Kit(), shoulder = [s*0.6,0,-1.23], tip = [s*4.22,0.14,0.6], tail = [s*0.55,0,1.32];
    for (let j = -1; j <= 1; j += 2) {
      const ridge = [s*1.52,j*0.28,0.02], shade = rgb(j === 1 ? back : belly);
      wing.tri(shoulder,ridge,tip,shade); wing.tri(tip,ridge,tail,shade); wing.tri(tail,ridge,shoulder,shade);
    }
    const m = new T.Mesh(wing.build(),new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
    group.add(m); wings.push(m);
  }
  group.add(new T.Mesh(k.build(),new T.MeshBasicMaterial({ vertexColors: true })));
  return { group, update(t,s) {
    group.position.set(10*Math.sin(t*0.31),-1.19,-s-10-7*Math.cos(t*0.32));
    group.rotation.y = -0.68*Math.cos(t*0.31);
    wings[0].rotation.z = Math.sin(t*1.72)*0.12; wings[1].rotation.z = -wings[0].rotation.z;
  } };
}

function buildTreasure() {
  const k = new Kit();
  k.put('cyl','#c48b27',[0,0.16,0],[0.88,0.78,0.32]);
  k.put('cyl','#ffdd74',[0,0.32,0],[0.88,0.88,0.11]);
  k.put('box','#8d4226',[0,0.65,0],[1.16,0.56,0.71]);
  k.put('cyl','#c27635',[0,0.91,0],[0.37,1.16,0.37],[0,0,Math.PI/2]);
  for (const s of [-1,1]) {
    k.put('box','#ffd460',[s*0.41,0.66,0],[0.12,0.58,0.76]);
    k.put('cyl','#ffda56',[s*0.41,0.91,0],[0.385,0.12,0.385],[0,0,Math.PI/2]);
  }
  k.put('box','#fff19e',[0,0.87,0.39],[0.27,0.3,0.07],[0,0,0],LAMP);
  k.put('box','#5c3921',[0,0.87,0.435],[0.07,0.15,0.025]);
  return k.build();
}

// 31.12.2026 — Recycle whole beds behind the camera. Each blade stays rooted in
// world space as the ship sails past, and the two banks share one draw call.
function buildKelp(teams) {
  const blade = new T.PlaneGeometry(1, 1, 1, 5), p = blade.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const h = blade.attributes.uv.getY(i);
    p.setXYZ(i, p.getX(i) * (1 - h ** 3) + 0.22 * Math.sin(h * 5), h, 0.06 * Math.sin(h * 8));
  }
  blade.computeVertexNormals();
  const beds = 18, stems = 9, step = 14;
  const mat = createWindFoliageShader(T, { baseColor: 0x07505a, tipColor: 0x7fcca0, sway: 0.13, speed: 1.45 });
  const mesh = new T.InstancedMesh(blade, mat, beds * stems);
  mesh.frustumCulled = false;
  const stem = new T.Object3D(), tint = new T.Color(), cyan = new T.Color(0x1ce5e9);
  let previous, destination;
  return { mesh, update(s, harbour, t, night) {
    mat.uniforms.uTime.value = t;
    mat.uniforms.uNight.value = night;
    mat.uniforms.uGlow.value.copy(cyan).multiplyScalar(night * 0.22);
    const start = Math.floor((s - 42) / step);
    if (start === previous && destination === harbour) return;
    previous = start; destination = harbour;
    let count = 0;
    for (let n = start; n < start + beds; n++) {
      const z = -n * step - rand(n) * 8;
      if (-z > harbour - 25) break;
      const x = (n % 2 ? 1 : -1) * ((teams ? 17 : 11.6) + rand(n + 0.2) * 6);
      for (let j = 0; j < stems; j++) {
        const seed = n * stems + j, spread = rand(seed + 0.3) - 0.5;
        stem.position.set(x + spread * 3.2, -0.78, z + rand(seed + 0.6) * 3.6);
        stem.rotation.set(0, rand(seed) * 2.6 - 1.3, -spread * 0.86);
        stem.scale.set(0.18 + rand(seed + 0.1) * 0.26, 1.45 + rand(seed + 0.4) * 1.42, 1);
        stem.updateMatrix(); mesh.setMatrixAt(count, stem.matrix);
        mesh.setColorAt(count++, tint.set(j % 3 ? 0x98eddf : 0xffdf8a));
      }
    }
    mesh.count = count; mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  } };
}

// ==================== THE WORLD ====================
// island: id of the destination · lit: which of its lanterns shine · teams: [{ color, label }] for a race
export function createWorld(canvas, { island = 'education', lit = [], teams = null, ship, reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  applyFilmicRenderer(T, renderer, { exposure: 1.08, shadows: true });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(56, 1, 0.3, 900);
  const hdri = createHdriSky(T, renderer, { preset: 'day', scene, applyBackground: false });
  const post = createPostPipeline(T, renderer, scene, camera, {
    preset: 'maritime', bloomStrength: 0.22, bloomThreshold: 0.8,
    vignette: 0.22, saturation: 1.08, contrast: 1.04, reducedMotion,
  });
  const cameraRig = createDampedCameraRig(camera, { stiffness: reducedMotion ? 16 : 10, swayX: 0.085, swayY: 0.055, reducedMotion });
  const textures = createSurfaceTextures(T), haloMap = textures.bloomHalo, owned = [];
  const modelOptions = { textures, reducedMotion };
  function attach(parent, mesh) { parent.add(mesh); owned.push(mesh); return mesh; }
  function bloom(parent, size, color) {
    return attach(parent, createBloomHalo(T, haloMap, { size, color }));
  }
  scene.fog = new T.Fog('#fff', 70, 260);
  const hemi = new T.HemisphereLight('#d8efff', '#70918f', 1.7);
  const sun = new T.DirectionalLight('#ffe7be', 2), rim = new T.DirectionalLight('#b4dcff', 0.7);
  sun.castShadow = true;
  const span = teams ? 27 : 20;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 106 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow, { bias: -0.00035, normalBias: 0.038, radius: 2.1, intensity: 0.72 });
  rim.position.set(9, 5, 12);
  scene.add(hemi, sun, sun.target, rim);
  const shafts = [0, 1, 2].map(i => {
    const ray = attach(scene, createVolumetricShaft(T, textures.godRay, {
      height: 74, radiusTop: i === 1 ? 2.5 : 5.2, radiusBottom: i === 1 ? 7 : 14, opacity: 0.08,
    }));
    ray.rotation.set(-0.24, 0, 0.46 + i * 0.048);
    return ray;
  });
  const kelp = buildKelp(teams);
  const motes = createFireflyField(T, { count: teams ? 72 : 52, bounds: [teams ? 34 : 21, 3.4, 36], center: [0, 2.1, -11], size: 5.6 });
  scene.add(kelp.mesh, motes.points);
  const sky = new T.Mesh(new T.SphereGeometry(600, 32, 18), skyMaterial()); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const CELL = 3.1, water = new T.Mesh(new T.PlaneGeometry(CELL * 130, CELL * 104, 130, 104).rotateX(-Math.PI / 2), waterMaterial()); water.frustumCulled = false; water.renderOrder = -1; scene.add(water);
  const farSea = new T.Mesh(new T.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ fog: false, toneMapped: false })); farSea.position.y = -2.3; farSea.renderOrder = -9; scene.add(farSea);
  const nightGlow = { value: 0 }, mat = paint(nightGlow);

  const puff = (() => { const k = new Kit(); for (const [x, y, z, r] of [[0, 0, 0, 1], [0.95, -0.2, 0.1, 0.66], [-1, -0.16, 0, 0.72], [0.3, 0.34, -0.2, 0.62]]) k.put('ball', '#ffffff', [x, y, z], [r, r * 0.8, r]); return k.build(); })();
  const CLOUDS = 16, clouds = new T.InstancedMesh(puff, new T.MeshLambertMaterial({ fog: false }), CLOUDS); clouds.frustumCulled = false; scene.add(clouds);

  const boats = (teams || [null]).map(t => {
    const b = buildBoat(mat, t, ship, modelOptions); scene.add(b.root);
    const shadow = attach(scene, createContactShadow(T, textures.contactShadow, { radius: 1.85, opacity: 0.4 }));
    shadow.scale.y = 2.05; b.shadow = shadow;
    return b;
  });
  const gate = teams ? null : buildGate(textures, bloom); if (gate) { gate.root.visible = false; scene.add(gate.root); }
  const isle = buildIsland(island, mat, bloom, modelOptions); scene.add(isle.root); lit.forEach((on, i) => { if (on) isle.light(i, true); });
  const isletKinds = [0, 1, 2, 3].map(isletGeometry), ISLETS = 12;
  const islets = Array.from({ length: ISLETS }, (_, i) => {
    const kind = isletKinds[i%4], m = new T.Mesh(kind.geo, mat); scene.add(m);
    const mark = i%4 === 3 ? buildIslandLandmark3D(T, LANDMARKS[(LANDMARKS.indexOf(island)+1+(i>>2)*3)%8], modelOptions) : null;
    if (mark) { mark.group.position.y = 5.69; mark.group.scale.setScalar(0.46); m.add(mark.group); }
    return { m, r: kind.r, mark };
  });

  const reef = (() => {
    const k = new Kit(0.35);
    [[0, 0, 0, 1.9, 1.7], [-1.7, -0.3, 0.8, 1.2, 1.1], [1.6, -0.3, 0.5, 1.3, 1.25], [0.4, -0.3, 1.7, 1, 0.9], [-0.7, -0.4, -1.4, 1.2, 1]]
      .forEach(([x, y, z, r, h], i) => k.put('rock', i % 2 ? '#8f929c' : '#a7aab4', [x, y, z], [r, h, r], [i, i * 2, 0]));
    const m = new T.Mesh(k.build(), createPbrMaterial(T, textures, 'stone', { vertexColors: true, normalScale: 1.0, envMapIntensity: 0.78 }));
    m.visible = false; scene.add(m); return { m, up: 0, want: 0, x: 0, s: 0 };
  })();

  const coinMesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 0.13, 14).rotateX(Math.PI / 2),
    createPbrMaterial(T, textures, 'brass', { color: '#ffdf70', emissive: '#945600', emissiveIntensity: 0.75, metalness: 0.9, envMapIntensity: 1.4 }),
    24,
  );
  coinMesh.frustumCulled = false; coinMesh.count = 0; scene.add(coinMesh);
  const treasure = new T.InstancedMesh(bakeVertexAO(buildTreasure(), { min: 0.72 }), mat, 24), chestHalos = [];
  treasure.count = 0; treasure.frustumCulled = false; scene.add(treasure);
  const manta = buildManta(); scene.add(manta.group);
  let coins = [], battle = null, storm = 0;
  const violetSky = new T.Color('#473773'), stormWater = new T.Color('#09213f'), dusk = new T.Color('#172044');
  const line = teams ? (() => {
    const k = new Kit(0.45);
    for (const x of [-12.5, 12.5]) { k.put('cyl', '#26384f', [x, 0.1, 0], [0.9, 0.9, 0.9]); for (let j = 0; j < 7; j++) k.put('cyl', j % 2 ? '#fbfaf4' : PEN, [x, 1.1 + j, 0], [0.17, 1, 0.17]); }
    for (let i = 0; i < 25; i++) k.put('box', (i % 2) ? '#fbfaf4' : '#19212b', [-12 + i, 7.2 - Math.sin((i / 24) * Math.PI) * 0.8, 0], [1, 0.9, 0.06]);
    const m = new T.Mesh(k.build(), createPbrMaterial(T, textures, 'wood', { map: null, vertexColors: true, normalScale: 0.8, roughness: 0.84, envMapIntensity: 0.92 }));
    scene.add(m); return m;
  })() : null;

  if (line) line.castShadow = line.receiveShadow = true;
  const dolphinG = (() => { const k = new Kit(); k.put('ball', '#5f7f9c', [0, 0, 0], [0.42, 0.45, 1.45]).put('ball', '#dbe5ea', [0, -0.12, -0.1], [0.34, 0.36, 1.2]).put('cone', '#5f7f9c', [0, 0.02, -1.6], [0.17, 0.7, 0.14], [-Math.PI / 2, 0, 0]).put('pyr', '#4d6c88', [0, 0.52, 0.15], [0.1, 0.55, 0.32], [-0.4, 0, 0]).put('box', '#4d6c88', [0, 0.05, 1.55], [1.05, 0.08, 0.42]); return k.build(); })();
  const dolphins = [0, 1, 2].map(i => { const m = new T.Mesh(dolphinG, mat); m.visible = false; scene.add(m); return { m, t: 9, side: i % 2 ? 1 : -1, wait: i * 0.35 }; });
  const gulls = (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.3, -1.3, 0.25, 0.2, 0, 0, 0.35, 0, 0, -0.3, 0, 0, 0.35, 1.3, 0.25, 0.2], 3)); g.computeVertexNormals(); const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide }), 5); m.frustumCulled = false; scene.add(m); return m; })();
  const sparks = new Glows(420), spray = new Glows(260, false), lampGlow = new Glows(HULLS + 1);
  const WHITE = new T.Color('#f4fbff'), SMOKE = new T.Color('#475262'), WOOD = new T.Color('#7a4e2a'), GOLD = new T.Color('#ffd76a'), GOLD_LIGHT = new T.Color('#fff4c4');
  const EMERALD = new T.Color('#5ef2b3'), SAIL_WHITE = new T.Color('#ffffff'), SAIL_FEVER = new T.Color('#ffdf88'), MAST_IDLE = new T.Color('#b58d46'), MAST_HOT = new T.Color('#fff2ae');
  const POLE_IDLE = new T.Color('#b8892b'), POLE_HOT = new T.Color('#fff2a8'), ARCH_IDLE = new T.Color('#9c7d3c'), ARCH_HOT = new T.Color('#ffe88a'), GATE_GOLD = new T.Color('#fff4cc'), EMERALD_LIGHT = new T.Color('#a7f3d0');
  scene.add(sparks.points, spray.points, lampGlow.points);
  const glowLayers = gate ? [sparks, spray, lampGlow, isle.glows, gate.glows] : [sparks, spray, lampGlow, isle.glows];
  const shorePool = Array.from({ length: ISLETS + 2 }, () => ({ x: 0, z: 0, r: -1, d: 0 }));

  // Preallocated slanted 3D raindrop pool (zero per-frame allocations)
  const RAIN_COUNT = 260, RAIN_SX = 56, RAIN_SY = 26, RAIN_SZ = 58;
  const rainGeo = new T.BoxGeometry(0.026, 1.0, 0.026);
  const rainMat = new T.MeshBasicMaterial({ color: '#d4ecff', transparent: true, opacity: 0, depthWrite: false, fog: true });
  const rainMesh = new T.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainMesh.frustumCulled = false; rainMesh.visible = false; rainMesh.renderOrder = 3;
  scene.add(rainMesh);
  const rainX = new Float32Array(RAIN_COUNT), rainY = new Float32Array(RAIN_COUNT), rainZ = new Float32Array(RAIN_COUNT);
  const rainSpd = new Float32Array(RAIN_COUNT), rainLen = new Float32Array(RAIN_COUNT);
  const rainQ = new T.Quaternion().setFromEuler(new T.Euler(-0.12, 0, -0.17));
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainX[i] = (rand(i * 3.1 + 1) - 0.5) * RAIN_SX;
    rainY[i] = rand(i * 5.7 + 2) * RAIN_SY;
    rainZ[i] = (rand(i * 7.3 + 3) - 0.5) * RAIN_SZ;
    rainSpd[i] = 24 + rand(i * 11.1 + 4) * 14;
    rainLen[i] = 0.85 + rand(i * 13.7 + 5) * 0.75;
  }
  const STORM_TOP = new T.Color('#1d2d46'), STORM_MID = new T.Color('#3b516b'), STORM_LOW = new T.Color('#647b92'), STORM_FOG = new T.Color('#566d84');
  const STORM_DEEP = new T.Color('#092742'), STORM_SHALLOW = new T.Color('#1c5a6a'), STORM_SKY = new T.Color('#8ea5bc'), STORM_SUN = new T.Color('#c6d7e8');
  const STORM_N_TOP = new T.Color('#060b1c'), STORM_N_MID = new T.Color('#131e38'), STORM_N_LOW = new T.Color('#253452'), STORM_N_FOG = new T.Color('#1d2a45');
  const RAIN_DAY_COL = new T.Color('#d8eeff'), RAIN_NIGHT_COL = new T.Color('#b4d6f8'), LIGHTNING_COL = new T.Color('#dfeeff');

  const COOL_SKY = new T.Color(0xaad9ff), RIM_BLUE = new T.Color(0x73cfff), HAZE = new T.Color(0xffcb84);
  const CYAN = new T.Color(0x35ecff), PARTICLE_GOLD = new T.Color(), PARTICLE_SKY = new T.Color();

  // ---------- state ----------
  const cur = {}, want = {}, eff = {}, COLORS = ['top', 'mid', 'low', 'fog', 'deep', 'shallow', 'sky', 'ground', 'sun'], NUMS = ['power', 'up', 'stars', 'night'];
  for (const k of COLORS) { cur[k] = new T.Color(); want[k] = new T.Color(); eff[k] = new T.Color(); }
  const glance = { x: 0, z: 0, t: 0 }; let time = 0, W = 1, H = 1, ratio = 1, inset = { top: 0, bottom: 0 }, bank = 0, surge = 0, surgePeak = 0, goldWake = 0, feverOn = false, feverMix = 0, repairGlow = 0, fov = 56, harbour = 900, gateS = -99, first = true, orbit = 0;
  let weather = 'clear', rainOn = false, rainMix = 0, lightning = 0, lightningWait = 5.5, timeMode = 'auto', autoMood = 0, moodBoost = 0, cameraView = 'chase', camSnap = true;
  let hdriPreset = 'day', postPreset = 'maritime', postBaseBloom = 0.22;
  let prevBoatX = 0, steerBlur = 0, impactBlur = 0, recoilDir = 0;
  const postBlurDir = [0, 0];
  const postOpts = { motionBlur: 0, blurDir: postBlurDir, bloomStrength: postBaseBloom };
  const POST_BLOOM = { maritime: 0.22, sunset: 0.28, storm: 0.22, boss: 0.32 };
  const camCur = { ...CAM_RIGS.chase };
  const eyeTo = new T.Vector3(), lookTo = new T.Vector3(), m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), scaleV = new T.Vector3(), one = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0), tmp = new T.Color(), dir = new T.Vector3();

  function syncAtmosphere() {
    const nextHdri = battle?.active ? 'boss'
      : rainOn ? 'storm'
      : timeMode === 'night' ? 'night'
      : timeMode === 'sunset' ? 'sunset'
      : timeMode === 'day' ? 'day'
      : autoMood >= 3.65 ? 'night'
      : autoMood >= 2.5 ? 'sunset'
      : 'day';
    if (nextHdri !== hdriPreset) {
      hdriPreset = nextHdri;
      hdri.setPreset(nextHdri);
    }
    const nextPost = nextHdri === 'boss' ? 'boss'
      : nextHdri === 'storm' ? 'storm'
      : nextHdri === 'sunset' ? 'sunset'
      : 'maritime';
    if (nextPost !== postPreset) {
      postPreset = nextPost;
      postBaseBloom = POST_BLOOM[nextPost] ?? 0.22;
      post.setPreset(nextPost);
    }
  }

  function applyPreset(m, now) {
    for (let i = 0; i < COLORS.length; i++) want[COLORS[i]].set(m[COLORS[i]]);
    for (let i = 0; i < NUMS.length; i++) want[NUMS[i]] = m[NUMS[i]];
    if (now) { for (let i = 0; i < COLORS.length; i++) cur[COLORS[i]].copy(want[COLORS[i]]); for (let i = 0; i < NUMS.length; i++) cur[NUMS[i]] = want[NUMS[i]]; }
  }
  function applyAutoMood(n, now) {
    const a = MOODS[Math.floor(clamp(n, 0, 4))], b = MOODS[Math.min(4, Math.floor(clamp(n, 0, 4)) + 1)], k = clamp(n, 0, 4) % 1;
    for (let i = 0; i < COLORS.length; i++) { const c = COLORS[i]; want[c].set(a[c]).lerp(tmp.set(b[c]), k); }
    for (let i = 0; i < NUMS.length; i++) { const c = NUMS[i]; want[c] = mix(a[c], b[c], k); }
    if (now) { for (let i = 0; i < COLORS.length; i++) cur[COLORS[i]].copy(want[COLORS[i]]); for (let i = 0; i < NUMS.length; i++) cur[NUMS[i]] = want[NUMS[i]]; }
  }

  let disposed = false;
  const world = {
    renderer, camera, boats, boat: boats[0], CHANNELS,
    get time() { return time; },
    get harbour() { return harbour; },
    get weather() { return weather; },
    get timeMode() { return timeMode; },
    get cameraView() { return cameraView; },
    // 0 morning … 4 dusk, also in between
    mood(n, now = false) {
      autoMood = clamp(n, 0, 4);
      if (timeMode === 'auto') applyAutoMood(autoMood, now);
      syncAtmosphere();
    },
    setWeather(mode, now = false) {
      if (mode === 'day' || mode === 'sunset' || mode === 'night') this.setTimeMode(mode, now);
      weather = mode === 'rain' || mode === 'storm' ? 'rain' : 'clear';
      rainOn = weather === 'rain';
      if (now) { rainMix = rainOn ? 1 : 0; lightning = 0; }
      if (!rainOn) lightning = 0;
      else if (lightningWait > 8) lightningWait = 4 + Math.random() * 4;
      syncAtmosphere();
    },
    setTimeMode(mode, now = false) {
      timeMode = mode === 'day' || mode === 'night' || mode === 'sunset' ? mode : 'auto';
      moodBoost = now ? 0 : 1.5;
      if (timeMode === 'day') applyPreset(DAY_MOOD, now);
      else if (timeMode === 'sunset') applyPreset(MOODS[3], now);
      else if (timeMode === 'night') applyPreset(NIGHT_MOOD, now);
      else applyAutoMood(autoMood, now);
      syncAtmosphere();
    },
    setCameraView(mode, now = false) {
      cameraView = mode === 'close' || mode === 'aerial' ? mode : 'chase';
      if (now) camSnap = true;
    },
    get boss() { return battle?.active ? battle.boss : null; },
    setBoss(active, { hpRatio, name } = {}) {
      if (active && !battle) battle = buildBattle(scene, boats[0], modelOptions, bloom, cameraRig);
      battle?.set(active,hpRatio,name);
      if (active && (first || reducedMotion)) storm = 1;
      syncAtmosphere();
    },
    fireBroadside(fromSide = 0, { crit = false } = {}) {
      recoilDir = fromSide ? -Math.sign(fromSide) : 0;
      if (!reducedMotion && battle?.active) impactBlur = Math.max(impactBlur, crit ? 0.44 : 0.3);
      battle?.fire(fromSide,crit);
    },
    bossStrike() {
      if (!reducedMotion && battle?.active) impactBlur = Math.max(impactBlur, 0.32);
      battle?.strike();
    },
    setHarbour(s) { harbour = s; },
    setFever(on) { feverOn = !!on; },
    setGate(s, texts) {
      gateS = s; gate.sunk = 0; gate.selected = -1; gate.locked = false; gate.root.visible = true; gate.root.position.set(0, 0, -s);
      for (let i = 0; i < gate.sails.length; i++) { const l = gate.sails[i]; l.text = texts[i]; l.want = 0; l.wantTint = 1; l.wantGlow = 0; l.glow = 0; l.glowKind = 0; drawBanner(l.tex, texts[i]); }
      for (let p = 0; p < gate.poles.length; p++) { const pl = gate.poles[p]; pl.want = 0; pl.glow = 0; pl.kind = 0; }
    },
    markChannel(i, locked = false) {
      if (!gate) return;
      const prev = gate.selected;
      gate.selected = i; gate.locked = !!locked;
      for (let k = 0; k < gate.sails.length; k++) {
        const l = gate.sails[k], sel = k === i;
        l.want = sel ? (locked ? 0.62 : 0.48) : 0;
        l.wantTint = i < 0 ? 1 : sel ? (locked ? 1.12 : 1.07) : 0.68;
        l.wantGlow = sel ? (locked ? 1.2 : 1) : 0;
        l.glowKind = 0;
      }
      for (let p = 0; p < gate.poles.length; p++) {
        const pl = gate.poles[p], flank = i >= 0 && (p === i || p === i + 1);
        pl.want = flank ? (locked ? 1.2 : 1) : 0;
        pl.kind = 0;
      }
      if (i >= 0 && i < 3 && (i !== prev || locked)) {
        const nSparks = reducedMotion ? 2 : 5;
        this.sparkle(POLE_X[i], 7.25, -gateS, '#ffe588', nSparks, 2.6, 0.55, 2.2);
        this.sparkle(POLE_X[i + 1], 7.25, -gateS, '#ffe588', nSparks, 2.6, 0.55, 2.2);
      }
    },
    pick(i) { this.markChannel(i, false); },
    verdict(chosen, right) {
      if (!gate) return;
      for (let i = 0; i < gate.sails.length; i++) {
        const l = gate.sails[i];
        if (i === right) { drawBanner(l.tex, l.text, 'tick'); l.want = 0.72; l.wantTint = 1.08; l.wantGlow = 1.15; l.glowKind = 1; }
        else if (i === chosen) { drawBanner(l.tex, l.text, 'strike'); l.want = -0.3; l.wantTint = 0.85; l.wantGlow = 0; l.glowKind = -1; }
        else { l.want = -0.3; l.wantTint = 0.55; l.wantGlow = 0; l.glowKind = 0; }
      }
      for (let p = 0; p < gate.poles.length; p++) {
        const pl = gate.poles[p], ok = p === right || p === right + 1;
        pl.want = ok ? 1.15 : 0; pl.kind = ok ? 1 : 0;
      }
    },
    raiseReef(channel, s) { Object.assign(reef, { x: CHANNELS[channel], s, want: 1 }); this.splash(CHANNELS[channel], s, 40, 6); },
    sinkReef() { reef.want = 0; },
    setCoins(list) {
      coins = list;
      const total = Math.min(24, Math.floor(list.length / 5));
      while (chestHalos.length < total) {
        const glow = bloom(scene, 4.2, 0xffb827); glow.visible = false; chestHalos.push(glow);
      }
    },
    get coins() { return coins; },
    leap() { if (reducedMotion) return; dolphins.forEach(d => { d.t = -d.wait; }); },
    light(i) { isle.light(i); const [x, y, z] = isle.spots[i]; Object.assign(glance, { x, z, t: 2.6 }); this.sparkle(x, y + 2, z - harbour, '#ffcf6b', 34, 4.5, 0.8, 3); },
    lanternAt(i) { const [x, y, z] = isle.spots[i]; return v3.set(x, y + 2, z - harbour).project(camera).clone(); },
    sparkle(x, y, z, color, n, power = 5, size = 0.7, pull = 7) { if (reducedMotion) return; tmp.set(color); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), k = power * (0.35 + Math.random() * 0.8); sparks.add(x, y, z, Math.cos(a) * r * k, e * k + power * 0.4, Math.sin(a) * r * k, tmp, size * (0.5 + Math.random()), 0.5 + Math.random() * 0.7, pull); } },
    splash(x, s, n, power) { if (reducedMotion) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = Math.random() * power * 0.5; spray.add(x + Math.cos(a) * 0.8, 0.2, -s + Math.sin(a) * 0.8, Math.cos(a) * k, power * (0.5 + Math.random() * 0.7), Math.sin(a) * k, WHITE, 0.2 + Math.random() * 0.3, 0.5 + Math.random() * 0.6, 14); } },
    setDamage(lvl) {
      const prev = boats[0].damage, next = clamp(Math.round(lvl), 0, 3);
      boats[0].setDamage(next);
      if (next < prev) this.repairBurst(boats[0].x, boats[0].s);
    },
    splinter(x, s) {
      if (reducedMotion) return;
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * 6.283, k = 2 + Math.random() * 5;
        spray.add(x + Math.cos(a) * 0.7, 0.9, -s + Math.sin(a) * 0.8, Math.cos(a) * k, 3.2 + Math.random() * 4.5, Math.sin(a) * k, i % 3 === 0 ? SMOKE : WOOD, 0.26 + Math.random() * 0.26, 0.7 + Math.random() * 0.5, i % 3 === 0 ? -0.8 : 13);
      }
      this.sparkle(x, 1.4, -s, '#ff9f43', 18, 5.5, 0.65, 9);
    },
    repairBurst(x, s) {
      repairGlow = 1;
      if (reducedMotion) return;
      const by = boats[0] ? boats[0].h : 0, count = reducedMotion ? 16 : 36;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * 6.2832 + Math.random() * 0.2;
        const rx = Math.cos(a) * (0.95 + Math.random() * 0.35), rz = Math.sin(a) * (2.15 + Math.random() * 0.35);
        const col = i % 3 === 0 ? GOLD_LIGHT : i % 2 === 0 ? EMERALD : GOLD;
        sparks.add(x + rx, by + 0.55 + Math.random() * 0.9, -s + rz, rx * (1.5 + Math.random() * 1.4), 2.4 + Math.random() * 3.4, rz * (0.6 + Math.random() * 0.7), col, 0.62 + Math.random() * 0.48, 0.65 + Math.random() * 0.55, 2.6);
      }
      this.sparkle(x, by + 1.9, -s, '#6ee7b7', reducedMotion ? 12 : 24, reducedMotion ? 3.8 : 5.8, 0.85, 3.6);
      this.sparkle(x, by + 2.3, -s, '#ffd86b', reducedMotion ? 8 : 18, reducedMotion ? 3.2 : 4.6, 0.78, 2.2);
    },
    surge(strength = 1) {
      if (reducedMotion) return;
      const k = clamp(strength, 0.3, 1.4);
      surge = Math.max(surge, k);
      surgePeak = Math.max(surgePeak, k);
      const me = boats[0];
      if (k >= 0.75) {
        goldWake = Math.max(goldWake, k);
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 11; i++) {
            const spread = 1.4 + i * 0.32;
            sparks.add(me.x + side * (0.7 + Math.random() * 0.7), me.h + 0.35 + Math.random() * 0.5, -me.s + 1.2 + Math.random() * 2.2, side * (spread + Math.random() * 1.8), 1.4 + Math.random() * 2.8, 3.5 + Math.random() * 4.5, i % 3 === 0 ? GOLD_LIGHT : GOLD, 0.65 + Math.random() * 0.55, 0.55 + Math.random() * 0.5, 5.5);
          }
        }
        this.splash(me.x, me.s - 1.5, 22, 4.8);
      }
    },
    coinGlint(x, s, fullWave = false) {
      const y = wave(x, -s, time) + 1.35;
      this.sparkle(x, y, -s, '#ffd76a', fullWave ? 18 : 13, fullWave ? 5.0 : 4.1, 0.72, 4.5);
      this.sparkle(x, y + 0.25, -s, '#fff8d6', fullWave ? 12 : 8, fullWave ? 3.2 : 2.3, fullWave ? 1.08 : 0.92, 1.8);
    },
    shake(k) {
      cameraRig.impulse(0.16 * k, -0.22 * k, 0.24 * k);
      if (!reducedMotion) impactBlur = Math.max(impactBlur, clamp(k * 0.28, 0, 0.42));
    },
    setInset(top, bottom) { inset.top = top; inset.bottom = bottom; },
    resize(w, h, dpr) { W = w; H = h; ratio = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; post.resize(w, h, dpr); },
    lowerQuality() { if (ratio <= 1) return false; ratio = Math.max(1, ratio - 0.35); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); post.resize(W, H, ratio); return true; },
    // view: { mode: 'sail' | 'harbour' | 'race', fast: 0…1 }
    update(dt, view) {
      time += dt; orbit += dt;
      // Freeze decorative motion without stopping navigation or the combat clock.
      const motionTime = reducedMotion ? 0 : time;
      feverMix += ((feverOn ? 1 : 0) - feverMix) * Math.min(1, dt * (feverOn ? 2.8 : 2.2));
      if (feverMix < 0.001 && !feverOn) feverMix = 0;
      if (repairGlow > 0) repairGlow = Math.max(0, repairGlow - dt * 0.95);
      rainMix += ((rainOn ? 1 : 0) - rainMix) * Math.min(1, dt * 1.9);
      if (rainMix < 0.001 && !rainOn) rainMix = 0;
      if (rainOn && rainMix > 0.45 && !reducedMotion) {
        lightningWait -= dt;
        if (lightningWait <= 0) {
          lightning = 0.52 + Math.random() * 0.36;
          lightningWait = 6.5 + Math.random() * 8.5;
        }
      }
      if (lightning > 0) lightning = Math.max(0, lightning - dt * 2.5);
      if (moodBoost > 0) moodBoost = Math.max(0, moodBoost - dt);
      const k = Math.min(1, dt * (moodBoost > 0 ? 3.4 : 0.8)); for (let i = 0; i < COLORS.length; i++) { const c = COLORS[i]; cur[c].lerp(want[c], k); } for (let i = 0; i < NUMS.length; i++) { const c = NUMS[i]; cur[c] += (want[c] - cur[c]) * k; }
      for (let i = 0; i < COLORS.length; i++) eff[COLORS[i]].copy(cur[COLORS[i]]);
      const stormDay = rainMix * (1 - cur.night * 0.45), stormNight = rainMix * cur.night;
      if (rainMix > 0.001) {
        tmp.copy(STORM_TOP).lerp(STORM_N_TOP, cur.night); eff.top.lerp(tmp, rainMix * 0.72);
        tmp.copy(STORM_MID).lerp(STORM_N_MID, cur.night); eff.mid.lerp(tmp, rainMix * 0.75);
        tmp.copy(STORM_LOW).lerp(STORM_N_LOW, cur.night); eff.low.lerp(tmp, rainMix * 0.74);
        tmp.copy(STORM_FOG).lerp(STORM_N_FOG, cur.night); eff.fog.lerp(tmp, rainMix * 0.76);
        eff.deep.lerp(STORM_DEEP, stormDay * 0.55 + stormNight * 0.35);
        eff.shallow.lerp(STORM_SHALLOW, stormDay * 0.58 + stormNight * 0.35);
        eff.sky.lerp(STORM_SKY, rainMix * 0.58);
        eff.sun.lerp(STORM_SUN, rainMix * 0.65);
        if (lightning > 0.001) {
          const fl = lightning * 0.34;
          eff.top.lerp(LIGHTNING_COL, fl * 0.55);
          eff.mid.lerp(LIGHTNING_COL, fl * 0.75);
          eff.low.lerp(LIGHTNING_COL, fl * 0.55);
          eff.fog.lerp(LIGHTNING_COL, fl * 0.45);
        }
      }
      storm += ((battle?.active ? 1 : 0) - storm) * (1 - Math.exp(-dt * (battle?.active ? 3.6 : 2.3)));
      if (storm < 0.001 && !battle?.active) storm = 0;
      if (storm > 0) {
        eff.top.lerp(dusk,0.94*storm); eff.mid.lerp(violetSky,0.91*storm);
        eff.low.lerp(STORM_LOW,0.91*storm); eff.fog.lerp(STORM_FOG,0.92*storm);
        eff.deep.lerp(stormWater,0.91*storm); eff.shallow.lerp(STORM_SHALLOW,0.72*storm);
        eff.sky.lerp(STORM_SKY,0.42*storm); eff.sun.lerp(LIGHTNING_COL,0.65*storm);
      }
      const weatherMix = Math.max(rainMix, storm), night = Math.max(cur.night, storm * 0.74, rainMix * 0.16);
      nightGlow.value = night * 0.95;
      dir.set(-0.48, 0.055 + cur.up * 0.56, -1).normalize();
      const su = sky.material.uniforms;
      su.uTop.value.copy(eff.top); su.uMid.value.copy(eff.mid); su.uLow.value.copy(eff.low); su.uFog.value.copy(eff.fog);
      su.uSun.value.copy(eff.sun); su.uDir.value.copy(dir); su.uStars.value = cur.stars * (1 - weatherMix * 0.85);
      su.uTime.value = motionTime; su.uRain.value = weatherMix; su.uLightning.value = lightning;
      scene.fog.color.copy(eff.fog);
      scene.fog.near = mix(72 - night * 10, 44, weatherMix);
      scene.fog.far = mix(258 - night * 36, 182, weatherMix);
      farSea.material.color.copy(eff.fog);
      hemi.color.copy(eff.sky).lerp(COOL_SKY, 0.16); hemi.groundColor.copy(eff.ground).lerp(eff.shallow, 0.24);
      hemi.intensity = (1.64 - night * 0.22) * (1 - weatherMix * 0.18) + lightning * 0.45;
      sun.color.copy(eff.sun).lerp(HAZE, 0.18 * (1 - night) * (1 - weatherMix));
      sun.intensity = cur.power * (1 - weatherMix * 0.44) + lightning * 0.52;
      rim.color.copy(eff.sky).lerp(RIM_BLUE, 0.42 + storm * 0.42);
      rim.intensity = 0.78 + night * 0.32 + storm * 0.28;
      const wu = water.material.uniforms;
      wu.uTime.value = motionTime; wu.uNight.value = night; wu.uRain.value = weatherMix; wu.uLightning.value = lightning;
      wu.uDeep.value.copy(eff.deep); wu.uShallow.value.copy(eff.shallow);
      wu.uSky.value.copy(eff.low).lerp(eff.mid, 0.68);
      wu.uSun.value.copy(eff.sun).multiplyScalar(1.2 - weatherMix * 0.72 + lightning); wu.uSunDir.value.copy(dir);
      wu.uReflection.value = 0.44 - weatherMix * 0.12; wu.uFoam.value = 0.26 + weatherMix * 0.16;
      clouds.material.color.copy(eff.sky).lerp(eff.low, 0.35);
      clouds.material.emissive.copy(eff.mid).lerp(eff.low, 0.5).multiplyScalar(0.46 - night * 0.3 + lightning * 0.35);

      // boats
      let lead = -Infinity, last = Infinity;
      const fPulse = reducedMotion ? 1 : 0.92 + Math.sin(motionTime * 6.4) * 0.08;
      const wetHalo = 1 + rainMix * 0.32 + storm * 0.18;
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i], isPlayer = !teams && i === 0;
        const z = -b.s, y = wave(b.x, z, motionTime), fore = wave(b.x, z - 2, motionTime), aft = wave(b.x, z + 2, motionTime), l = wave(b.x - 1.2, z, motionTime), r = wave(b.x + 1.2, z, motionTime), e = Math.min(1, dt * 6), eRoll = Math.min(1, dt * 7.1);
        const list = b.damage * 0.085; // progressive naval battle list when damaged
        b.h += (y + b.lift - b.h) * Math.min(1, dt * 9); b.pitch += (Math.atan2(fore - aft, 4) * 0.9 + b.speed * 0.002 - b.pitch) * e; b.roll += (Math.atan2(r - l, 2.4) * 0.7 - b.lean * 0.19 + list - b.roll) * eRoll;
        b.root.position.set(b.x, b.h - 0.12 - b.damage * 0.06, z); b.root.rotation.y = -b.lean * 0.24 + b.yaw; b.body.rotation.set(b.pitch, 0, b.roll); b.root.updateMatrixWorld();
        b.pose(dt, motionTime, isPlayer ? feverMix : 0);
        // Float the decal on the water normal, independent of the ship's list or jump.
        b.shadow.position.set(b.x, y + 0.095, z);
        b.shadow.rotation.set(-Math.PI / 2 + Math.atan2(fore - aft, 4), Math.atan2(l - r, 2.4), b.root.rotation.y);
        b.shadow.material.opacity = 0.4 / (1 + Math.max(0, b.lift));
        b.wake += (clamp(b.speed / 17, 0, 1) - b.wake) * Math.min(1, dt * 2.5);
        wu.uHull.value[i].set(b.x, z, 1); wu.uWake.value[i] = b.wake;
        if (b.s > lead) lead = b.s; if (b.s < last) last = b.s;
        if (!reducedMotion && !teams && b.speed > 12 && Math.random() < dt * 26) for (let q = -1; q <= 1; q += 2) spray.add(b.x + q * 0.6, b.h + 0.2, z - 2, q * (1.5 + Math.random() * 2), 1.6 + Math.random() * 1.8, 1 + Math.random() * 2, WHITE, 0.16 + Math.random() * 0.2, 0.5, 9);
        if (isPlayer && goldWake > 0.15 && Math.random() < dt * 28 * Math.min(1, goldWake)) for (let q = -1; q <= 1; q += 2) sparks.add(b.x + q * (0.9 + Math.random() * 0.8), b.h + 0.25, z + 1.4 + Math.random() * 1.6, q * (1.2 + Math.random() * 1.6), 0.9 + Math.random() * 1.6, 2.4 + Math.random() * 2.5, Math.random() < 0.35 ? GOLD_LIGHT : GOLD, 0.52 + Math.random() * 0.35, 0.45 + Math.random() * 0.3, 4.2);
        if (!reducedMotion && isPlayer && feverMix > 0.08 && b.speed > 3 && Math.random() < dt * (reducedMotion ? 8 : 28) * feverMix) for (let q = -1; q <= 1; q += 2) sparks.add(b.x + q * (0.45 + Math.random() * 0.65), b.h + 0.26 + Math.random() * 0.3, z - 2.25 + Math.random() * 1.1, q * (1.1 + Math.random() * 1.6), 1.45 + Math.random() * 2.0, 1.8 + Math.random() * 2.7, Math.random() < 0.42 ? GOLD_LIGHT : GOLD, 0.48 + Math.random() * 0.36, 0.45 + Math.random() * 0.35, 4.8);
        if (!reducedMotion && !teams && b.damage >= 1 && Math.random() < dt * (b.damage * 7)) {
          const side = b.damage >= 2 && Math.random() < 0.5 ? -0.9 : 0.9;
          spray.add(b.x + side, b.h + 0.85, z + (side > 0 ? -0.35 : 0.45), (Math.random() - 0.5) * 0.7, 1.8 + Math.random() * 1.2, 0.8 + Math.random() * 0.8, SMOKE, 0.34 + b.damage * 0.12, 0.95 + Math.random() * 0.45, -0.7);
        }
        const g = v3.set(b.glow.x, b.glow.y, b.glow.z).applyMatrix4(b.body.matrixWorld);
        const fBoost = isPlayer ? feverMix * 0.78 * fPulse : 0, rBoost = isPlayer ? repairGlow : 0;
        const lStr = Math.max(storm*0.56, cur.night * (1 + rainMix * 0.18), rainMix * 0.42, fBoost, rBoost);
        lampGlow.setPoint(i, g.x, g.y, g.z, lStr * (0.94 + (isPlayer ? feverMix * 0.12 - rBoost * 0.3 : 0)), lStr * (0.58 + (isPlayer ? feverMix * 0.22 + rBoost * 0.4 : 0)), lStr * (0.22 + (isPlayer ? feverMix * 0.12 + rBoost * 0.5 : 0)), (2.8 + cur.night * 1.1 + (isPlayer ? feverMix * 2.5 * fPulse + rBoost * 2.8 : 0)) * wetHalo);
        if (isPlayer) {
          const mg = v3.set(b.mastGlow.x, b.mastGlow.y, b.mastGlow.z).applyMatrix4(b.body.matrixWorld);
          const mStr = Math.max(cur.night * 0.78, rainMix * 0.35, feverMix * 1.1 * fPulse, rBoost * 1.1);
          lampGlow.setPoint(HULLS, mg.x, mg.y, mg.z, mStr * (1.0 - rBoost * 0.35), mStr * (0.78 + rBoost * 0.2), mStr * (0.32 + rBoost * 0.42), mStr > 0.02 ? (2.4 + cur.night * 1.1 + feverMix * 3.1 * fPulse + rBoost * 3.0) * wetHalo : 0);
          b.mastLamp.material.color.copy(MAST_IDLE).lerp(rBoost > 0.1 ? EMERALD_LIGHT : MAST_HOT, clamp(Math.max(cur.night * 0.92, rainMix * 0.4, feverMix, rBoost), 0, 1));
          b.sternLamp.material.color.copy(MAST_HOT).lerp(EMERALD_LIGHT, rBoost * 0.75);
          b.sail.material.emissive.copy(SAIL_WHITE).lerp(SAIL_FEVER, Math.max(feverMix * 0.55, cur.night * 0.22)).lerp(EMERALD_LIGHT, rBoost * 0.35);
          b.sail.material.emissiveIntensity = 0.28 + cur.night * 0.16 + feverMix * 0.2 + rBoost * 0.22;
          b.flag.material.emissiveIntensity = 0.25 + cur.night * 0.12 + feverMix * 0.35;
        } else {
          b.mastLamp.material.color.copy(MAST_IDLE).lerp(MAST_HOT, Math.max(cur.night * 0.85, rainMix * 0.35));
        }
      }
      if (teams) lampGlow.setPoint(HULLS, 0, -99, 0, 0, 0, 0, 0);
      lampGlow.touch();
      const me = boats[0];
      if (battle?.active) battle.update(dt,motionTime,gateS,this);
      manta.update(motionTime,me.s);
      wu.uManta.value.copy(manta.group.position);
      kelp.update(me.s, harbour, motionTime, night);
      const bio = Math.max(night, storm);
      PARTICLE_GOLD.copy(eff.sun).lerp(GOLD, bio);
      PARTICLE_SKY.copy(eff.sky).lerp(CYAN, bio);
      motes.setColors(PARTICLE_GOLD, PARTICLE_SKY);
      motes.points.position.set(teams ? 0 : me.x * 0.45, 0, -(teams ? last : me.s));
      motes.points.material.uniforms.uOpacity.value = 0.38 + bio * 0.46;
      motes.points.material.uniforms.uPixelRatio.value = ratio;
      motes.update(dt, motionTime, reducedMotion);

      // gate
      if (gate && gate.root.visible) {
        const gPulse = reducedMotion ? 1 : 0.93 + Math.sin(motionTime * 7.2) * 0.07;
        for (let i = 0; i < gate.sails.length; i++) {
          const l = gate.sails[i];
          l.lift += (l.want - l.lift) * Math.min(1, dt * 7);
          l.tint += (l.wantTint - l.tint) * Math.min(1, dt * 6);
          l.glow += (l.wantGlow - l.glow) * Math.min(1, dt * 10);
          l.m.position.y = 5.25 + l.lift; l.wave(motionTime, i);
          l.m.material.color.setRGB(1, 1, 1).lerp(eff.low, 0.1 + cur.night * 0.08).lerp(GATE_GOLD, cur.night * 0.26 + clamp(l.glow, 0, 1) * 0.22).multiplyScalar(l.tint * (1 - cur.night * 0.06));
          const arch = gate.arches[i], gAmt = clamp(l.glow, 0, 1.2), gNorm = clamp(gAmt, 0, 1);
          arch.mat.color.copy(ARCH_IDLE).lerp(l.glowKind === 1 ? EMERALD_LIGHT : ARCH_HOT, Math.max(gNorm, cur.night * 0.45));
          arch.mat.emissive.copy(arch.mat.color); arch.mat.emissiveIntensity = 0.16 + night * 0.36 + gNorm * 0.44;
          arch.mat.opacity = Math.min(1, 0.28 + night * 0.18 + gNorm * 0.65);
          const cr = gAmt * gPulse * 0.48;
          if (l.glowKind === 1) gate.glows.setPoint(i, CHANNELS[i], 7.72, 0.15, cr * 0.65, cr * 0.98, cr * 0.68, gAmt > 0.02 ? (1.65 + gAmt * 1.4) * gPulse : 0);
          else gate.glows.setPoint(i, CHANNELS[i], 7.72, 0.15, cr * 1.0, cr * 0.82, cr * 0.34, gAmt > 0.02 ? (1.65 + gAmt * 1.4) * gPulse : 0);
        }
        for (let p = 0; p < gate.poles.length; p++) {
          const pl = gate.poles[p];
          pl.glow += (pl.want - pl.glow) * Math.min(1, dt * 10);
          const gAmt = clamp(pl.glow, 0, 1.2), gNorm = clamp(gAmt, 0, 1), baseNight = Math.max(night * (0.76 + rainMix * 0.2), weatherMix * 0.32);
          const colTarget = pl.kind === 1 ? EMERALD_LIGHT : POLE_HOT;
          pl.orb.material.color.copy(POLE_IDLE).lerp(colTarget, clamp(Math.max(gNorm, baseNight * 0.85), 0, 1));
          pl.ring.material.color.copy(POLE_IDLE).lerp(colTarget, clamp(Math.max(gNorm, baseNight * 0.6), 0, 1));
          const os = 0.32 + Math.max(gAmt, cur.night * 0.35) * 0.09; pl.orb.scale.set(os, os, os);
          const strength = Math.max(gAmt, baseNight) * gPulse;
          pl.ring.material.emissive.copy(pl.ring.material.color);
          pl.ring.material.emissiveIntensity = 0.12 + strength * 0.58;
          pl.beacon.material.uniforms.uColor.value.copy(pl.kind === 1 ? EMERALD : GOLD);
          pl.beacon.material.uniforms.uOpacity.value = 0.15 + strength * 0.52;
          pl.beacon.scale.setScalar((0.62 + strength * 0.48) * wetHalo);
        }
        gate.glows.touch();
        const past = Math.max(0, me.s - gateS - 1.2) * (me.speed > 8 ? 1 : 0); gate.sunk = past ? Math.min(9.5, Math.max(gate.sunk, past * 1.25)) : gate.sunk; gate.root.position.y = wave(0, -gateS, motionTime) * 0.25 - gate.sunk; if (gate.sunk > 9.4) gate.root.visible = false;
      }
      // reef
      reef.up += (reef.want - reef.up) * Math.min(1, dt * (reef.want ? 7 : 2)); reef.m.visible = reef.up > 0.02; reef.m.position.set(reef.x, -2.6 + reef.up * 2.7, -reef.s);
      // islands
      isle.root.position.set(0, 0, -harbour); isle.root.visible = harbour - lead < 330; if (isle.root.visible) isle.update(dt, motionTime, night);
      if (line) line.position.set(0, wave(0, -(harbour - 46), motionTime) * 0.2, -(harbour - 46));
      let scount = 0;
      const s0 = shorePool[scount++]; s0.x = 0; s0.z = -harbour; s0.r = R * 0.93; s0.d = Math.hypot(s0.x, s0.z + me.s);
      const step = 34, base = Math.floor((me.s - 40) / step);
      for (let i = 0; i < islets.length; i++) {
        const o = islets[i], n = base + ((i - base) % ISLETS + ISLETS) % ISLETS, s = n * step + rand(n) * 14, side = n % 2 ? 1 : -1, x = side * ((teams ? 34 : 23) + rand(n + 0.5) ** 1.5 * 52);
        o.m.visible = s < harbour - 48 && n > -3; o.m.position.set(x, 0, -s); o.m.rotation.y = o.mark ? -side*0.46 : rand(n * 3) * 6.28;
        if (o.mark && o.m.visible) o.mark.update(motionTime);
        if (o.m.visible && s > me.s - 20) { const sp = shorePool[scount++]; sp.x = x; sp.z = -s; sp.r = o.r * 0.95; sp.d = Math.hypot(x, -s + me.s); }
      }
      const sr = shorePool[scount++]; sr.x = reef.x; sr.z = -reef.s; sr.r = reef.up > 0.05 ? 2.3 * reef.up : -1; sr.d = Math.hypot(sr.x, sr.z + me.s);
      for (let i = 1; i < scount; i++) {
        const curS = shorePool[i]; let j = i - 1;
        while (j >= 0 && shorePool[j].d > curS.d) { shorePool[j + 1] = shorePool[j]; j--; }
        shorePool[j + 1] = curS;
      }
      for (let i = 0; i < SHORES; i++) { if (i < scount) { const sp = shorePool[i]; wu.uShore.value[i].set(sp.x, sp.z, sp.r); } else wu.uShore.value[i].set(0, 0, -1); }
      // coins
      let n = 0, chests = 0;
      for (let i = 0; i < coins.length && n < 24; i++) {
        const c = coins[i];
        if (c.taken || c.s < me.s-6 || c.s > me.s+120) continue;
        const y = wave(c.x,-c.s,motionTime) + Math.sin(motionTime*3+c.s)*0.1;
        if (i%5 === 4) {
          m4.compose(v3.set(c.x,y,-c.s), q4.setFromAxisAngle(up,0.26*Math.sin(motionTime*1.9)), one);
          const glow = chestHalos[chests];
          glow.visible = true; glow.position.set(c.x, y + 0.97, -c.s);
          glow.material.uniforms.uOpacity.value = (0.52 + night * 0.28) * fPulse;
          treasure.setMatrixAt(chests++,m4);
        }
        m4.compose(v3.set(c.x,y+(i%5 === 4 ? 1.96 : 1.15),-c.s),q4.setFromAxisAngle(up,motionTime*3+(reducedMotion ? 0 : c.s*0.3)),one);
        coinMesh.setMatrixAt(n++,m4);
      }
      for (let i = chests; i < chestHalos.length; i++) chestHalos[i].visible = false;
      treasure.count = chests; treasure.instanceMatrix.needsUpdate = true;
      coinMesh.count = n; coinMesh.instanceMatrix.needsUpdate = true;
      if (n > 0) coinMesh.material.emissiveIntensity = 0.9 + Math.sin(motionTime*6)*0.22;
      // dolphins
      for (let i = 0; i < dolphins.length; i++) { const d = dolphins[i]; if (d.t > 2.7) { d.m.visible = false; continue; } const was = d.t; d.t += dt; if (d.t < 0) continue; const hop = (d.t % 1.35) / 1.35, a = hop * Math.PI, x = me.x + d.side * (4 + d.wait * 2.4), s = me.s + 1.5 + d.t * 1.6; d.m.visible = true; d.m.position.set(x, Math.sin(a) * 2.3 - 0.7, -s); d.m.rotation.x = Math.cos(a) * 0.85; if (was < 0 || Math.floor(was / 1.35) !== Math.floor(d.t / 1.35)) this.splash(x, s, 12, 4); }
      // clouds and gulls
      for (let i = 0; i < CLOUDS; i++) { const a = -Math.PI * (0.02 + 0.96 * ((i + rand(i)) / CLOUDS)), r = 330 + rand(i + 5) * 120, w = 14 + rand(i + 8) * 22; m4.compose(v3.set(Math.cos(a) * r + Math.sin(motionTime * 0.01 + i) * 12, 34 + rand(i + 2) * 95, -me.s + Math.sin(a) * r), q4.setFromAxisAngle(up, i), scaleV.set(w, w * 0.42, w * 0.6)); clouds.setMatrixAt(i, m4); } clouds.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 5; i++) { const a = motionTime * 0.35 + i * 1.3; m4.compose(v3.set(Math.cos(a) * (13 + i * 3), 13 + Math.sin(motionTime * 0.7 + i) * 1.5 + i, -me.s - 34 + Math.sin(a) * 14), q4.setFromAxisAngle(up, -a), one); m4.elements[5] = 1 + Math.sin(motionTime * 7 + i * 2) * 1.6; gulls.setMatrixAt(i, m4); } gulls.instanceMatrix.needsUpdate = true;
      sparks.update(dt); spray.update(dt);

      if (surge > 0) { surge = Math.max(0, surge - dt * 1.15); if (surge === 0) surgePeak = 0; }
      goldWake = Math.max(0, goldWake - dt * 0.9);
      wu.uSurge.value = clamp(goldWake, 0, 1.2);
      wu.uFever.value = feverMix;
      // camera
      const sailing = view.mode === 'sail', snap = first || (sailing && camSnap);
      const tall = camera.aspect < 0.8, wide = camera.aspect > 1.6; let wantFov;
      if (view.mode === 'harbour') { const sway = reducedMotion ? 0 : Math.sin(orbit * 0.16) * 5; eyeTo.set(sway + (tall ? 0 : -3), tall ? 12 : 9.5, -harbour + R + (tall ? 36 : 24)); lookTo.set(0, tall ? 4.6 : 4.4, -harbour); if (glance.t > 0) { glance.t -= dt; const k = tall ? 1 : 0.45; lookTo.x += glance.x * 0.75 * k; lookTo.z += Math.max(0, glance.z) * 0.6 * k; } wantFov = tall ? 52 : 46; }
      else if (view.mode === 'finish') { const b = boats[view.focus || 0], sway = reducedMotion ? 0 : Math.sin(time * 0.25) * 2.5; eyeTo.set(b.x - 5 + sway, 4.6, -b.s + 15); lookTo.set(b.x + (W > 700 ? -3.5 : 0), 3.4, -b.s - 6); wantFov = 50; }
      else if (view.mode === 'race') { const mid = (lead + last) / 2, spread = lead - last; const back = 21 + spread * 0.3; eyeTo.set(-12 - spread * 0.14, 12 + spread * 0.2, -last + back); lookTo.set(1.5, 1.6, -(mid + 2)); wantFov = 48; }
      else {
        const rig = CAM_RIGS[cameraView] || CAM_RIGS.chase;
        const ck = snap ? 1 : 1 - Math.exp(-dt * (reducedMotion ? 16 : 5.2));
        camSnap = false;
        const ty = tall ? rig.yTall : rig.y, tBack = tall ? rig.backTall : rig.back, tLy = tall ? rig.lyTall : rig.ly, tFov = tall ? rig.fovTall : wide ? rig.fovWide : rig.fov;
        camCur.fx += (rig.fx - camCur.fx) * ck;
        camCur.y += (ty - camCur.y) * ck;
        camCur.hK += (rig.hK - camCur.hK) * ck;
        camCur.back += (tBack - camCur.back) * ck;
        camCur.lx += (rig.lx - camCur.lx) * ck;
        camCur.ly += (tLy - camCur.ly) * ck;
        camCur.ahead += (rig.ahead - camCur.ahead) * ck;
        camCur.fov += (tFov - camCur.fov) * ck;
        camCur.fastFov += (rig.fastFov - camCur.fastFov) * ck;
        camCur.surgeBack += (rig.surgeBack - camCur.surgeBack) * ck;
        camCur.surgeY += (rig.surgeY - camCur.surgeY) * ck;
        camCur.surgeAhead += (rig.surgeAhead - camCur.surgeAhead) * ck;
        camCur.surgeFov += (rig.surgeFov - camCur.surgeFov) * ck;
        const sc = (!reducedMotion && surge > 0) ? Math.sin(clamp(surge / Math.max(0.4, surgePeak), 0, 1) * Math.PI) * Math.min(1.25, surgePeak) : 0;
        eyeTo.set(me.x * camCur.fx, camCur.y + me.h * camCur.hK - sc * camCur.surgeY, -me.s + camCur.back - sc * camCur.surgeBack);
        lookTo.set(me.x * camCur.lx, camCur.ly, -me.s - camCur.ahead - sc * camCur.surgeAhead);
        wantFov = camCur.fov + (reducedMotion ? 0 : (view.fast || 0) * camCur.fastFov + sc * camCur.surgeFov);
      }
      // 31.12.2026 — Keep the hull steady in a turn. Recoil and strikes settle
      // through the same spring, while the harbour and finish use a slower glide.
      if (sailing && storm > 0) {
        eyeTo.z += storm * 1.75; eyeTo.y += storm * 0.55;
        lookTo.y += storm * 1.1; lookTo.x *= 1 - storm * 0.38;
      }
      cameraRig.setTarget(eyeTo, lookTo);
      if (snap) cameraRig.snap();
      cameraRig.update(dt * (sailing || reducedMotion ? 1 : 0.19), motionTime);
      const lean = sailing && !reducedMotion ? clamp(me.lean, -1, 1) : 0;
      bank = mix(bank, -lean * 0.028, 1 - Math.exp(-dt * 6));
      camera.rotateZ(bank);
      fov = mix(fov, wantFov, snap ? 1 : 1 - Math.exp(-dt * 4));
      first = false; camera.fov = fov;
      let offset = (inset.top - inset.bottom)*0.5;
      if (storm > 0 && sailing) {
        // Frame the crest and the transom inside the actual gap between the
        // question and the answers, including when the prompt wraps on a phone.
        camera.updateMatrixWorld();
        v3.set(0,14.8,-me.s-32).applyMatrix4(camera.matrixWorldInverse);
        const crest = -v3.y/v3.z;
        v3.set(me.x,-0.4,-me.s+2.5).applyMatrix4(camera.matrixWorldInverse);
        const stern = -v3.y/v3.z;
        const px = Math.max(H*0.25,Math.min(H/(2*Math.tan(fov*Math.PI/360)),(H-inset.top-inset.bottom-10)/(crest-stern)));
        const frame = battle?.active ? 1 : storm;
        camera.fov = mix(fov, Math.atan(H/(2*px))*360/Math.PI, frame);
        offset += frame*px*(crest+stern)*0.5;
      }
      camera.setViewOffset(W, H, 0, -offset, W, H); camera.updateProjectionMatrix();
      sky.position.copy(camera.position); farSea.position.set(camera.position.x, -2.3, camera.position.z);
      water.position.set(Math.round(camera.position.x / CELL) * CELL, 0, Math.round((camera.position.z - CELL * 44) / CELL) * CELL);
      // Centre the shadow box between the hull and the approaching arch.
      const ahead = gate?.root.visible ? clamp((gateS - me.s) * 0.5, 0, 16) : 6;
      if (view.mode === 'race') sun.target.position.set(0, 2, -(lead + last) * 0.5);
      else if (view.mode === 'finish') sun.target.position.copy(lookTo);
      else sun.target.position.set(me.x * 0.5, 2, -me.s - ahead);
      sun.position.copy(sun.target.position).add(v3.set(dir.x, dir.y + 0.72, dir.z).normalize().multiplyScalar(54));
      for (let i = 0; i < shafts.length; i++) {
        const shaft = shafts[i], u = shaft.material.uniforms;
        shaft.position.set(-57 + i * 15, 31, camera.position.z - 159 - i * 9);
        u.uTime.value = motionTime;
        u.uColor.value.copy(eff.sun).lerp(HAZE, 0.32 * (1 - night)).lerp(RIM_BLUE, storm * 0.55);
        u.uOpacity.value = (i === 1 ? 0.11 : 0.076) * (1 - night * 0.52 + storm * 0.32 + lightning);
      }
      // 3D slanted rain streaks (only updated when raining, zero per-frame allocations)
      rainMesh.visible = !reducedMotion && rainMix > 0.01;
      if (rainMesh.visible) {
        const ax = camera.position.x * 0.45 + lookTo.x * 0.55, az = camera.position.z * 0.45 + lookTo.z * 0.55;
        const x0 = ax - RAIN_SX * 0.5, z0 = az - RAIN_SZ * 0.5, yMin = Math.max(0.2, camera.position.y - RAIN_SY * 0.72);
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        rainMat.color.copy(RAIN_DAY_COL).lerp(RAIN_NIGHT_COL, cur.night).lerp(LIGHTNING_COL, lightning * 0.65);
        rainMat.opacity = (0.36 + cur.night * 0.14 + lightning * 0.25) * rainMix;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const fall = rainSpd[i] * dt;
          let ry = rainY[i] - fall;
          if (ry < 0) ry += RAIN_SY;
          rainY[i] = ry;
          rainX[i] -= fall * 0.17;
          rainZ[i] += fall * 0.12;
          const wx = x0 + (((rainX[i] - x0) % RAIN_SX) + RAIN_SX) % RAIN_SX;
          const wz = z0 + (((rainZ[i] - z0) % RAIN_SZ) + RAIN_SZ) % RAIN_SZ;
          rainX[i] = wx; rainZ[i] = wz;
          const wy = yMin + ((ry % RAIN_SY) + RAIN_SY) % RAIN_SY;
          const dx = wx - cx, dy = wy - cy, dz = wz - cz;
          if (dx * dx + dy * dy + dz * dz < 9) scaleV.set(0, 0, 0);
          else scaleV.set(1, rainLen[i], 1);
          m4.compose(v3.set(wx, wy, wz), rainQ, scaleV);
          rainMesh.setMatrixAt(i, m4);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }
      const ptScale = (H * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      for (let i = 0; i < glowLayers.length; i++) glowLayers[i].scale.value = ptScale;
      // Subtle velocity motion blur from lane steering, Tradewind Fever surges and cannon/tentacle recoil
      if (dt > 0) {
        const vx = snap ? 0 : (me.x - prevBoatX) / dt;
        prevBoatX = me.x;
        const targetSteer = sailing && !reducedMotion ? clamp((Math.abs(vx) - 1.2) / 18, 0, 1) * Math.sign(vx) : 0;
        steerBlur += (targetSteer - steerBlur) * Math.min(1, dt * 12);
        impactBlur = Math.max(0, impactBlur - dt * 3.4);
      } else {
        prevBoatX = me.x;
      }
      if (reducedMotion || (!sailing && view.mode !== 'race')) {
        postOpts.motionBlur = 0;
        postBlurDir[0] = 0; postBlurDir[1] = 0;
      } else {
        const steerAmt = Math.abs(steerBlur) * 0.32;
        const speedAmt = sailing ? (feverMix * 0.14 + clamp(surge, 0, 1.2) * 0.2 + (view.fast || 0) * 0.06) : 0;
        const recoilAmt = Math.max(me.recoil * 0.38, impactBlur);
        const totalBlur = clamp(Math.max(steerAmt + speedAmt * 0.55, speedAmt, recoilAmt), 0, 0.52);
        postOpts.motionBlur = totalBlur > 0.008 ? totalBlur : 0;
        if (steerAmt > speedAmt * 0.85 && steerAmt > recoilAmt * 0.75) {
          postBlurDir[0] = -steerBlur; postBlurDir[1] = 0;
        } else if (recoilAmt > speedAmt && recoilDir !== 0) {
          postBlurDir[0] = recoilDir * 0.85; postBlurDir[1] = 0.25;
        } else {
          postBlurDir[0] = 0; postBlurDir[1] = 0;
        }
      }
      postOpts.bloomStrength = postBaseBloom + feverMix * 0.07 + lightning * 0.12 + me.recoil * 0.08;
      post.render(dt, postOpts);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      post.dispose();
      hdri.dispose();
      // Detach kit meshes before traversing so only the texture set frees their shared maps.
      for (const mesh of owned) mesh.dispose();
      owned.length = 0;
      motes.dispose(); textures.dispose(); sun.shadow.dispose();
      // Only the custom sails and word banners have private canvas maps.
      for (const b of boats) b.model.sailMat.map?.dispose();
      if (gate) for (const sail of gate.sails) sail.tex.t.dispose();
      const geos = new Set(), mats = new Set(), insts = [];
      scene.traverse(o => {
        if (o.isInstancedMesh && typeof o.dispose === 'function') insts.push(o);
        if (o.geometry) geos.add(o.geometry);
        const m = o.material;
        if (m) {
          if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) mats.add(m[i]); }
          else mats.add(m);
        }
      });
      for (let i = 0; i < insts.length; i++) insts[i].dispose();
      for (const m of mats) m.dispose();
      for (const g of geos) g.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  world.mood(0, true);
  return world;
}
