// The 3D world: sea, boat, gates and islands. Everything is drawn from code, there are no model or picture files.
// The boat sails towards -z. `s` is the distance sailed, `x` the distance to the right of the middle channel.
import * as T from './three.js';

export const CHANNELS = [-5.4, 0, 5.4];
export const TEAM_COLORS = ['#d8343f', '#2f7fd0', '#f0b429', '#2c9a62'];
const HALF = 2.7;

const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rgb = hex => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;

// The same waves as in the water shader, so the boat rides on what the player sees.
export const wave = (x, z, t) => 0.34 * Math.sin(x * 0.22 + z * 0.13 + t * 0.9) + 0.2 * Math.sin(-x * 0.16 + z * 0.31 + t * 1.25) + 0.11 * Math.sin(x * 0.53 - z * 0.41 + t * 1.9);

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
const SHARED_GEOS = new Set(Object.values(GEO));
const POLE_X = [-8.1, -2.7, 2.7, 8.1];
class Kit {
  constructor() { this.p = []; this.c = []; this.g = []; this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.v = new T.Vector3(); this.k = new T.Vector3(); }
  // at: [x, y, z] of the centre · size: number or [x, y, z] · turn: [x, y, z] in radians
  put(shape, color, at, size = 1, turn = [0, 0, 0], glow = null) {
    const geo = GEO[shape], pos = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pos.count, c = Array.isArray(color) ? color : rgb(color), g = glow ? (Array.isArray(glow) ? glow : rgb(glow)) : [0, 0, 0];
    this.m.compose(new T.Vector3(...at), this.q.setFromEuler(this.e.set(...turn)), Array.isArray(size) ? this.k.set(...size) : this.k.set(size, size, size));
    for (let i = 0; i < n; i++) { this.v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.c.push(...c); this.g.push(...g); }
    return this;
  }
  tri(a, b, c, color) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { this.c.push(...color); this.g.push(0, 0, 0); } }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('glow', new T.Float32BufferAttribute(this.g, 3));
    g.computeVertexNormals(); return g;
  }
}

// ---------- shaders ----------
const NIGHT = { value: 0 };
function paint(extra = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, ...extra });
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 glow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow; uniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * uNight;');
  };
  return m;
}
const skyMaterial = () => new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, depthTest: false,
  uniforms: { uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uLow: { value: new T.Color() }, uSun: { value: new T.Color() }, uDir: { value: new T.Vector3() }, uStars: { value: 0 }, uTime: { value: 0 }, uRain: { value: 0 }, uLightning: { value: 0 } },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uMid, uLow, uSun, uDir; uniform float uStars, uTime, uRain, uLightning;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 c = mix(uLow, uMid, smoothstep(-0.02, 0.24, h)); c = mix(c, uTop, smoothstep(0.16, 0.75, h));
      float m = max(dot(d, uDir), 0.0);
      c += uSun * (smoothstep(0.9975, 0.9983, m) * 0.9 * (1.0 - uRain * 0.85) + pow(m, 180.0) * 0.35 * (1.0 - uRain * 0.65) + pow(m, 10.0) * 0.16 * (1.0 - uRain * 0.45));
      if (uLightning > 0.001) {
        float sheet = smoothstep(-0.02, 0.52, h) * (0.45 + 0.55 * smoothstep(0.1, 0.9, 1.0 - abs(d.x - 0.22)));
        c += vec3(0.76, 0.87, 1.0) * sheet * uLightning * 0.48;
      }
      vec3 g = floor(d * 120.0); float s = hash(g);
      c += vec3(1.0, 0.95, 0.88) * step(0.9965, s) * uStars * smoothstep(0.1, 0.4, h) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 900.0)) * smoothstep(0.55, 0.1, length(fract(d * 120.0) - 0.5));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});
const SHORES = 7, HULLS = 4;
const waterMaterial = () => new T.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uDeep: { value: new T.Color() }, uShallow: { value: new T.Color() }, uFog: { value: new T.Color() }, uSkyLow: { value: new T.Color() }, uSkyTop: { value: new T.Color() }, uSun: { value: new T.Color() }, uDir: { value: new T.Vector3() },
    uFar: { value: new T.Vector3(70, 260, 0) }, uShore: { value: Array.from({ length: SHORES }, () => new T.Vector3(0, 0, -1)) }, uHull: { value: Array.from({ length: HULLS }, () => new T.Vector3(0, 0, -1)) }, uWake: { value: new Float32Array(HULLS) }, uSurge: { value: 0 }, uFever: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, uLightning: { value: 0 } },
  vertexShader: `uniform float uTime; varying vec3 vW;
    float wave(vec2 p){ return 0.34*sin(p.x*0.22+p.y*0.13+uTime*0.9) + 0.2*sin(-p.x*0.16+p.y*0.31+uTime*1.25) + 0.11*sin(p.x*0.53-p.y*0.41+uTime*1.9); }
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); w.y += wave(w.xz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `precision highp float; varying vec3 vW; uniform float uTime, uSurge, uFever, uRain, uNight, uLightning; uniform vec3 uDeep, uShallow, uFog, uSkyLow, uSkyTop, uSun, uDir, uFar; uniform vec3 uShore[${SHORES}]; uniform vec3 uHull[${HULLS}]; uniform float uWake[${HULLS}];
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
      vec3 v = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
      vec3 soft = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.6));
      float fres = pow(1.0 - max(dot(soft, v), 0.0), 3.0);
      float lit = 0.5 + 0.5 * dot(n, normalize(vec3(uDir.x, uDir.y + 0.6, uDir.z)));
      float shore = 0.0, foam = 0.0, wakeFoam = 0.0, shade = 0.0;
      for (int i = 0; i < ${SHORES}; i++) { if (uShore[i].z <= 0.0) continue;
        vec2 q = vW.xz - uShore[i].xy; float d = length(q) - uShore[i].z, a = atan(q.y, q.x);
        shore = max(shore, smoothstep(13.0, 0.0, d));
        float w = d + sin(a * 9.0 + uTime * 0.4) * 0.45;
        foam = max(foam, smoothstep(0.32, 0.0, abs(w - 1.3 - sin(uTime * 0.7) * 0.7)) * 0.75);
        foam = max(foam, smoothstep(0.7, 0.0, w) * 0.9); }
      for (int i = 0; i < ${HULLS}; i++) { if (uHull[i].z <= 0.0) continue;
        vec2 q = vW.xz - uHull[i].xy; float back = q.y - 0.2, side = abs(q.x);
        shade = max(shade, smoothstep(1.7, 0.4, length(q * vec2(1.0, 0.5))));
        if (back > -2.6 && back < 26.0) { float k = uWake[i] * (1.0 - max(back, 0.0) / 26.0) * (1.0 + (i == 0 ? (uSurge * 0.42 + uFever * 0.28) : 0.0));
          vec2 p = vW.xz * 2.1; float lace = noise(p + vec2(0.0, uTime * 0.6)) * 0.65 + noise(p * 2.7) * 0.35;
          float arm = 0.8 + max(back, 0.0) * 0.27, wide = 0.22 + max(back, 0.0) * 0.045;
          float wf = smoothstep(wide, 0.0, abs(side - arm)) * smoothstep(0.3, 0.62, lace + k * 0.35) * k;
          if (back > 1.0) wf = max(wf, smoothstep(0.95 + back * 0.03, 0.0, side) * smoothstep(0.42, 0.7, lace + k * 0.22) * k * 0.8);
          foam = max(foam, wf);
          if (i == 0) wakeFoam = max(wakeFoam, wf); } }
      vec3 c = mix(uDeep, uShallow, clamp(shore * 0.85 + (vW.y + 0.3) * 0.16, 0.0, 1.0));
      c *= 0.72 + lit * 0.5;
      c = mix(c, mix(uSkyLow, uSkyTop, 0.45), fres * 0.62);
      vec3 r = reflect(-v, soft); float g = max(dot(r, uDir), 0.0);
      c += uSun * (pow(g, 90.0) * 0.6 + pow(g, 14.0) * 0.1) * (1.0 - uRain * 0.65);
      float rainRip = 0.0;
      if (uRain > 0.01) {
        rainRip = noise(vW.xz * 3.6 + vec2(uTime * 1.3, -uTime * 2.0)) * noise(vW.xz * 7.4 - vec2(uTime * 2.2, uTime * 1.6));
      }
      float lanternWet = clamp(uNight * 0.82 + uRain * 0.32 + uNight * uRain * 0.55 + uFever * 0.35, 0.0, 1.45);
      if (lanternWet > 0.01 && uHull[0].z > 0.0) {
        vec2 lq = vW.xz - vec2(uHull[0].x + 0.35, uHull[0].y + 1.5);
        float ld = length(lq * vec2(1.0, 0.44));
        float lFall = exp(-ld * 0.22);
        float lShimmer = 0.58 + 0.42 * sin(vW.x * 4.2 + vW.z * 3.1 + uTime * 5.0);
        float lRainSpark = 1.0 + uRain * (0.35 + rainRip * 1.25);
        c += vec3(1.0, 0.74, 0.34) * lFall * lShimmer * lRainSpark * (0.16 + fres * 0.26) * lanternWet;
      }
      if (uRain > 0.01) {
        float dapple = smoothstep(0.28, 0.68, rainRip);
        c += mix(uSkyLow, vec3(0.76, 0.88, 1.0), 0.45) * dapple * (0.06 + fres * 0.16 + uLightning * 0.28) * uRain;
      }
      c *= 1.0 - shade * 0.35;
      foam = max(foam, smoothstep(0.52, 0.64, vW.y) * 0.35);
      vec3 foamCol = mix(vec3(1.0), uSkyLow, 0.35);
      float feverWave = 0.85 + 0.18 * sin(uTime * 4.5 - vW.z * 0.4);
      foamCol = mix(foamCol, vec3(1.0, 0.87, 0.44), clamp(wakeFoam * (uSurge * 1.45 + uFever * 0.95 * feverWave), 0.0, 0.95));
      c = mix(c, foamCol, clamp(foam, 0.0, 1.0) * 0.85);
      c += vec3(1.0, 0.84, 0.38) * wakeFoam * uFever * (0.22 + 0.14 * sin(vW.x * 2.1 + vW.z * 1.6 - uTime * 5.2));
      c = mix(c, uFog, smoothstep(uFar.x, uFar.y, dist));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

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
function drawSail(tex, { color = '#f6f1e2', label = '', damage = 0 } = {}) {
  const { c, x, t } = tex, W = c.width, H = c.height;
  x.fillStyle = color; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(25,33,43,.10)'; x.lineWidth = 2; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo((W * i) / 6, 0); x.lineTo((W * i) / 6, H); x.stroke(); }
  if (label) { x.fillStyle = '#fff'; x.font = `${H * 0.62}px "Young Serif", Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, W / 2, H * 0.53); }
  else tick(x, W / 2 - 4, H / 2 + 4, 1.35);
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
  t.needsUpdate = true;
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
function hullGeometry(stripe) {
  const k = new Kit(), st = [[-2.7, 0.05, 1.3], [-1.75, 0.6, 1.06], [-0.4, 0.95, 0.9], [0.9, 0.95, 0.88], [2.05, 0.7, 1.02]];
  const row = ([z, w, top]) => [[w, top, z], [w * 0.99, top - 0.26, z], [w * 0.84, 0.18, z], [0, -0.4, z * 0.9]];
  const cols = [rgb(stripe), rgb('#f7f5ee'), rgb('#1f3350')];
  for (let i = 0; i < st.length - 1; i++) {
    const a = row(st[i]), b = row(st[i + 1]);
    for (let j = 0; j < 3; j++) { const m = p => [-p[0], p[1], p[2]]; k.quad(a[j], b[j], b[j + 1], a[j + 1], cols[j]); k.quad(m(b[j]), m(a[j]), m(a[j + 1]), m(b[j + 1]), cols[j]); }
    const d = ([z, w, top], s) => [s * w * 0.93, top - 0.2, z]; k.quad(d(st[i], -1), d(st[i + 1], -1), d(st[i + 1], 1), d(st[i], 1), mul(rgb('#b98a56'), i % 2 ? 1 : 0.92));
  }
  const e = row(st[4]), m = p => [-p[0], p[1], p[2]]; for (let j = 0; j < 3; j++) k.quad(m(e[j]), m(e[j + 1]), e[j + 1], e[j], cols[j]);
  const wood = '#7a5232';
  k.put('cyl', wood, [0, 2.9, -0.55], [0.085, 4.6, 0.085]).put('cyl', wood, [0, 4.72, -0.55], [0.06, 3.7, 0.06], [0, 0, Math.PI / 2]).put('cyl', wood, [0, 1.6, -3.0], [0.05, 1.5, 0.05], [-1.15, 0, 0]);
  k.put('box', wood, [0, 0.86, 1.25], [1.4, 0.1, 0.34]).put('box', '#8f6238', [0, 0.86, 0.1], [1.6, 0.1, 0.3]);
  k.put('cyl', '#33415a', [0.62, 1.42, 1.95], [0.035, 0.9, 0.035]).put('box', '#ffe2a0', [0.62, 1.98, 1.95], [0.2, 0.26, 0.2], [0, 0, 0], [2.4, 1.5, 0.6]).put('pyr', '#33415a', [0.62, 2.18, 1.95], [0.2, 0.14, 0.2], [0, Math.PI / 4, 0]);
  return k.build();
}
function sailorGeometry() {
  const k = new Kit();
  k.put('cyl6', '#22406b', [0, 0.42, 0], [0.25, 0.7, 0.21]).put('ball', '#e9b48d', [0, 1.0, 0], 0.23).put('ring', PEN, [0, 0.79, 0], [0.17, 0.17, 0.2], [Math.PI / 2, 0, 0]);
  k.put('cyl', '#f7f5ee', [0, 1.17, 0], [0.24, 0.13, 0.24]).put('cyl', '#22406b', [0, 1.1, -0.1], [0.22, 0.04, 0.24]);
  k.put('cyl', '#22406b', [0.26, 0.55, -0.12], [0.07, 0.46, 0.07], [-0.7, 0, 0.35]).put('cyl', '#22406b', [-0.26, 0.55, -0.12], [0.07, 0.46, 0.07], [-0.7, 0, -0.35]);
  return k.build();
}
function breachGeometry(side) {
  const k = new Kit();
  const s = side;
  k.put('box', '#1c1816', [s * 0.94, 0.66, side > 0 ? -0.35 : 0.45], [0.14, 0.34, 0.72], [0.08, 0, s * 0.12]);
  k.put('box', '#5c3c22', [s * 0.99, 0.78, side > 0 ? -0.58 : 0.68], [0.07, 0.08, 0.46], [0.22, s * 0.28, 0.18]);
  k.put('box', '#4a2f1a', [s * 0.99, 0.52, side > 0 ? -0.14 : 0.24], [0.07, 0.08, 0.42], [-0.25, -s * 0.24, -0.15]);
  return k.build();
}
const SU = 9, SV = 7;
function buildBoat(mat, team) {
  const root = new T.Group(), body = new T.Group(); root.add(body);
  body.add(new T.Mesh(hullGeometry(team ? team.color : PEN), mat));
  const scar1 = new T.Mesh(breachGeometry(1), mat), scar2 = new T.Mesh(breachGeometry(-1), mat);
  scar1.visible = scar2.visible = false;
  body.add(scar1, scar2);
  const man = new T.Mesh(sailorGeometry(), mat); man.position.set(-0.05, 0.72, 1.5); body.add(man);
  const g = new T.PlaneGeometry(1, 1, SU - 1, SV - 1), tex = canvasTexture(256, 256);
  drawSail(tex, team ? { color: team.color, label: team.label } : {});
  const sail = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex.t, side: T.DoubleSide, emissive: '#ffffff', emissiveMap: tex.t, emissiveIntensity: 0.28 })); body.add(sail);
  const flagG = new T.PlaneGeometry(1.1, 0.34, 5, 1), flag = new T.Mesh(flagG, new T.MeshLambertMaterial({ color: team ? team.color : PEN, side: T.DoubleSide, emissive: team ? team.color : PEN, emissiveIntensity: 0.25 })); flag.position.set(0, 5.25, -0.55); body.add(flag);
  const mastLamp = new T.Mesh(GEO.ball, new T.MeshBasicMaterial({ color: '#b58d46' })); mastLamp.position.set(0, 4.92, -0.55); mastLamp.scale.set(0.17, 0.17, 0.17); body.add(mastLamp);
  const sternLamp = new T.Mesh(GEO.box, new T.MeshBasicMaterial({ color: '#ffe69e', transparent: true, opacity: 0 })); sternLamp.position.set(0.62, 1.98, 1.95); sternLamp.scale.set(0.22, 0.28, 0.22); body.add(sternLamp);
  const glow = { x: 0.62, y: 1.98, z: 1.95 }, mastGlow = { x: 0, y: 4.92, z: -0.55 };
  const b = { root, body, sail, flag, mastLamp, sternLamp, tex, glow, mastGlow, x: 0, s: 0, h: 0, roll: 0, pitch: 0, belly: 0.4, wantBelly: 0.4, speed: 0, wake: 0, lean: 0, yaw: 0, lift: 0, damage: 0,
    setDamage(lvl) {
      const next = clamp(Math.round(lvl), 0, 3);
      if (next === b.damage) return;
      b.damage = next;
      scar1.visible = next >= 1;
      scar2.visible = next >= 2;
      drawSail(tex, team ? { color: team.color, label: team.label, damage: next } : { damage: next });
    },
    pose(dt, t, extraBelly = 0) {
      b.belly += (b.wantBelly + extraBelly + Math.sin(t * 2.3) * 0.05 - b.belly) * Math.min(1, dt * 3.5);
      const p = g.attributes.position;
      for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) {
        const u = i / (SU - 1), v = j / (SV - 1), n = j * SU + i, w = 3.1 + v * 0.35, bow = Math.sin(Math.PI * clamp(v * 0.86 + 0.07, 0, 1)) * (1 - (2 * u - 1) ** 2 * 0.72);
        p.setXYZ(n, (0.5 - u) * w * -1 * (1 - b.belly * 0.05), 4.66 - v * 2.95 + (b.belly < 0.2 ? Math.sin(u * 9 + t * 5) * 0.03 : 0), -0.62 - bow * b.belly * 1.25 - (0.2 - Math.min(0.2, b.belly)) * Math.sin(v * 7 + t * 4) * 0.5);
      }
      p.needsUpdate = true; g.computeVertexNormals();
      const f = flagG.attributes.position; for (let i = 0; i < 12; i++) { const u = (i % 6) / 5; f.setXYZ(i, u * 0.25 * Math.sin(t * 3), (i < 6 ? 0.17 : -0.17) * (1 - u * 0.75) + Math.sin(u * 5 - t * 9) * 0.05, -u * 1.05); } f.needsUpdate = true;
      man.rotation.z = -b.roll * 0.8 + Math.sin(t * 1.7) * 0.03;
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
// The landmark tells the topic of the island. `y` is the ground under it. Moving parts are returned as groups.
const LANDMARK = {
  education(k, y) { // a library with columns, a dome and a bell tower
    const w = '#f3ecdc'; k.put('box', '#d9cdb4', [0, y + 0.35, 0], [10, 0.7, 6.4]).put('box', w, [0, y + 2.6, -0.5], [8.4, 3.8, 4.6]);
    for (let i = 0; i < 6; i++) { k.put('cyl', '#fffaf0', [-3.5 + i * 1.4, y + 2.4, 2.35], [0.24, 3.4, 0.24]); if (i < 5) k.put('box', '#8aa1b8', [-2.8 + i * 1.4, y + 2.3, 1.84], [0.6, 1.9, 0.06], [0, 0, 0], LAMP); }
    k.put('box', w, [0, y + 4.45, 2.1], [8.9, 0.6, 1.7]).put('pyr', '#c9694f', [0, y + 5.45, 1.6], [6.2, 1.5, 1.7], [0, Math.PI / 4, 0]).put('cyl', w, [0, y + 5.2, -1], [2.2, 1.6, 2.2]).put('dome', '#3f8f84', [0, y + 5.95, -1], [2.35, 2.1, 2.35]).put('ball', '#f0b429', [0, y + 8.2, -1], 0.28);
    k.put('box', w, [6.6, y + 3.6, -0.5], [2.1, 7.2, 2.1]).put('box', '#26384f', [6.6, y + 6.2, 0.58], [1.1, 1.1, 0.06], [0, 0, 0], LAMP).put('pyr', '#c9694f', [6.6, y + 8.3, -0.5], [1.9, 2.2, 1.9], [0, Math.PI / 4, 0]);
  },
  environment(k, y, g) { // a forest with two wind turbines
    for (let i = 0; i < 24; i++) { const a = rand(i) * 6.28, r = 2 + rand(i + 40) * 9; pine(k, Math.cos(a) * r, y - 0.4 - r * 0.12, Math.sin(a) * r * 0.75, 1.1 + rand(i + 9) * 0.8, i); }
    for (const [x, z, s] of [[-5.5, -2, 1], [5, -3.5, 1.2]]) {
      k.put('cyl6', '#f5f7f8', [x, y + 4.6 * s, z], [0.3 * s, 10 * s, 0.3 * s]).put('box', '#e6eaec', [x, y + 9.7 * s, z + 0.2], [0.55 * s, 0.5 * s, 1.1 * s]);
      const b = new Kit(); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; b.put('box', '#ffffff', [Math.sin(a) * 2 * s, Math.cos(a) * 2 * s, 0], [0.34 * s, 3.9 * s, 0.08], [0, 0, -a]); } b.put('ball', PEN, [0, 0, 0.05], 0.32 * s);
      g.push({ kit: b, at: [x, y + 9.7 * s, z + 0.95 * s], spin: 1.1 / s });
    }
  },
  technology(k, y, g) { // glass dome, radio mast and dish
    k.put('cyl', '#dfe5ea', [-3, y + 0.5, 0], [4, 1.2, 4]).put('ball', '#7fc4dd', [-3, y + 1.4, 0], [3.6, 3.3, 3.6], [0.3, 0.5, 0], [0.25, 0.75, 1.0]);
    for (let i = 0; i < 7; i++) k.put('cyl6', i % 2 ? '#ffffff' : PEN, [4.4, y + 0.9 + i * 1.5, -1], [0.55 - i * 0.055, 1.5, 0.55 - i * 0.055]); k.put('ball', '#ff5a5a', [4.4, y + 11.4, -1], 0.26, [0, 0, 0], [3, 0.3, 0.3]);
    k.put('box', '#cfd8df', [3.4, y + 1, 3], [3.4, 2, 2.4]); for (let i = 0; i < 3; i++) k.put('box', '#6d8aa5', [2.4 + i, y + 1.15, 4.22], [0.62, 0.8, 0.05], [0, 0, 0], [0.4, 1.4, 1.8]);
    const d = new Kit(); d.put('dome', '#f2f4f5', [0, 0, 0], [1.7, 0.75, 1.7], [Math.PI / 2 + 0.5, 0, 0]).put('cyl', '#33415a', [0, 0.35, 0.8], [0.06, 1.2, 0.06], [1.1, 0, 0]); g.push({ kit: d, at: [3.4, y + 3.1, 3], turn: 0.25 });
  },
  work(k, y, g) { // workshops with a saw-tooth roof, a chimney and a crane
    for (let i = 0; i < 3; i++) { const x = -5.6 + i * 3.4; k.put('box', i % 2 ? '#c46f4e' : '#b6603f', [x, y + 1.5, -1], [3.4, 3, 6]).put('box', '#5c6b7c', [x + 0.35, y + 3.45, -1], [3.1, 0.2, 6], [0, 0, 0.46]); for (let j = 0; j < 2; j++) k.put('box', '#91a7ba', [x - 0.8 + j * 1.6, y + 1.7, 2.03], [0.95, 1.2, 0.06], [0, 0, 0], LAMP); }
    k.put('cyl6', '#a65638', [-7.8, y + 4, -2.5], [0.8, 8, 0.8]).put('cyl', '#f3ecdc', [-7.8, y + 7.4, -2.5], [0.68, 0.7, 0.68]);
    k.put('box', '#e2a21f', [6.2, y + 4.6, 0.5], [0.8, 9.2, 0.8]).put('box', '#26384f', [6.2, y + 0.4, 0.5], [2.6, 0.8, 2.6]);
    const c = new Kit(); c.put('box', '#f0b429', [0, 0, 2.6], [0.55, 0.55, 8.4]).put('box', '#26384f', [0, -0.1, -1.6], [1.1, 1.0, 1]).put('cyl', '#33415a', [0, -1.6, 5.8], [0.04, 3.2, 0.04]).put('box', PEN, [0, -3.5, 5.8], [1.3, 0.9, 1.3]).put('box', '#8fa9bd', [0, 0.55, 0.2], [0.9, 0.8, 0.9], [0, 0, 0], LAMP); g.push({ kit: c, at: [6.2, y + 9.4, 0.5], swing: 0.5 });
  },
  health(k, y) { // a white clinic with a green cross, a garden and a pool
    const w = '#fbfbf7', cross = '#1f9d63'; k.put('box', w, [0, y + 2.3, -1], [7.4, 4.6, 4.2]).put('box', w, [-5.4, y + 1.5, 0], [4, 3, 5]).put('box', w, [5.4, y + 1.5, 0], [4, 3, 5]).put('box', '#8fc8b1', [0, y + 4.75, -1], [7.8, 0.3, 4.6]).put('box', '#8fc8b1', [-5.4, y + 3.1, 0], [4.3, 0.24, 5.3]).put('box', '#8fc8b1', [5.4, y + 3.1, 0], [4.3, 0.24, 5.3]);
    k.put('box', w, [0, y + 6.2, -1], [2.7, 2.7, 0.7]).put('box', cross, [0, y + 6.2, -0.6], [1.9, 0.62, 0.1], [0, 0, 0], [0.1, 0.9, 0.5]).put('box', cross, [0, y + 6.2, -0.6], [0.62, 1.9, 0.1], [0, 0, 0], [0.1, 0.9, 0.5]);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) k.put('box', '#7f9fb5', [-2.8 + i * 1.4, y + 1.5 + r * 1.7, 1.13], [0.8, 0.9, 0.05], [0, 0, 0], LAMP);
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.put('box', '#7f9fb5', [s * (4.2 + i * 1.2), y + 1.6, 2.53], [0.75, 1, 0.05], [0, 0, 0], LAMP); k.put('ball', '#5fa765', [s * 2.2, y + 0.7, 4.2], [0.9, 0.8, 0.9]).put('ball', '#e27a92', [s * 3.5, y + 0.5, 4.9], [0.6, 0.5, 0.6]); }
  },
  cities(k, y) { // towers with lit windows and an elevated tram line
    const list = [[-6, -1, 5.5, 2.2], [-3.4, -2.4, 9, 2.3], [-0.6, -0.8, 7, 2.1], [2, -2.6, 11.5, 2.4], [4.6, -1, 6.4, 2.1], [6.9, -2.2, 8.4, 1.9], [-4.6, 1.8, 3.8, 2], [3.4, 1.7, 4.6, 2]], cols = ['#6f89a8', '#d9b48a', '#8c6f9c', '#4f7c9b', '#c9785f', '#7fa08c'];
    list.forEach(([x, z, h, w], i) => { k.put('box', cols[i % 6], [x, y + h / 2, z], [w, h, w]).put('box', '#f3ecdc', [x, y + h + 0.1, z], [w * 1.06, 0.2, w * 1.06]); for (let r = 0; r * 1.05 < h - 1; r++) for (let c = 0; c < 3; c++) if (rand(i * 17 + r * 5 + c) > 0.25) k.put('box', '#dfe9f0', [x + (c - 1) * w * 0.3, y + 0.8 + r * 1.05, z + w / 2 + 0.02], [w * 0.18, 0.55, 0.04], [0, 0, 0], LAMP); });
    k.put('box', '#5c6b7c', [0, y + 1.7, 4.2], [19, 0.3, 1.2]); for (let i = -3; i <= 3; i++) k.put('box', '#8795a5', [i * 2.9, y + 0.7, 4.2], [0.4, 2, 0.6]); for (const x of [-2.2, 0.4]) k.put('box', PEN, [x, y + 2.35, 4.2], [2.4, 0.95, 0.95]).put('box', '#dfe9f0', [x, y + 2.5, 4.7], [2, 0.4, 0.05], [0, 0, 0], LAMP);
  },
  travel(k, y, g) { // palms, parasols and a hot-air balloon
    for (let i = 0; i < 11; i++) { const a = rand(i + 3) * 6.28, r = 3 + rand(i + 20) * 7; palm(k, Math.cos(a) * r, y - 0.6 - r * 0.08, Math.sin(a) * r * 0.7, 1.1 + rand(i) * 0.6, i); }
    [[-4, 6, PEN], [0.5, 7, '#2f7fd0'], [4.6, 6.2, '#f0b429']].forEach(([x, z, c]) => k.put('cyl', '#f7f5ee', [x, y - 0.6, z], [0.06, 2.6, 0.06]).put('cone', c, [x, y + 0.8, z], [1.5, 0.7, 1.5]).put('cone', '#fbfaf4', [x, y + 1.02, z], [0.8, 0.42, 0.8]));
    house(k, 0, y - 0.1, 0, 5, 2.6, 4, '#fbeed3', '#d86a4a');
    const b = new Kit(); for (let i = 0; i < 5; i++) b.put('ball', i % 2 ? '#fbfaf4' : PEN, [0, 2.6 + (i - 2) * 0.62, 0], [2.5 * Math.cos((i - 2) * 0.42), 0.72, 2.5 * Math.cos((i - 2) * 0.42)], [0, 0, 0], i === 1 ? [0.5, 0.3, 0.1] : null); b.put('box', '#8f6238', [0, -0.9, 0], [0.9, 0.7, 0.9]); for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) b.put('cyl', '#7a5232', [x, 0.1, z], [0.03, 1.6, 0.03]); g.push({ kit: b, at: [7, y + 9, -3], float: 1 });
  },
  media(k, y, g) { // a television tower, a studio with a screen and a dish
    k.put('cyl6', '#e6eaec', [0, y + 5, -2], [0.95, 10, 0.95]).put('ball', '#8fb4cc', [0, y + 10.4, -2], [1.9, 1.5, 1.9], [0, 0.4, 0], [1.4, 1.0, 0.5]).put('cyl', PEN, [0, y + 12.8, -2], [0.24, 1.5, 0.24]).put('cyl', '#ffffff', [0, y + 14.2, -2], [0.17, 1.5, 0.17]).put('cyl', PEN, [0, y + 15.6, -2], [0.1, 1.4, 0.1]).put('ball', '#ff5a5a', [0, y + 16.4, -2], 0.22, [0, 0, 0], [3, 0.3, 0.3]);
    k.put('box', '#33415a', [-4.6, y + 1.7, 1], [5, 3.4, 4]).put('box', '#a9d8ef', [-4.6, y + 1.9, 3.03], [3.9, 2.2, 0.06], [0, 0, 0], [0.5, 1.1, 1.5]).put('box', PEN, [-4.6, y + 3.55, 1], [5.2, 0.3, 4.2]); k.put('box', '#f3ecdc', [4.6, y + 1.3, 1], [4.4, 2.6, 3.6]); for (let i = 0; i < 3; i++) k.put('box', '#7f97ad', [3.3 + i * 1.3, y + 1.4, 2.83], [0.75, 0.95, 0.05], [0, 0, 0], LAMP);
    const d = new Kit(); d.put('dome', '#f2f4f5', [0, 0, 0], [1.6, 0.7, 1.6], [Math.PI / 2 + 0.5, 0, 0]).put('cyl', '#33415a', [0, 0.35, 0.8], [0.06, 1.2, 0.06], [1.1, 0, 0]); g.push({ kit: d, at: [4.6, y + 3.9, 1], turn: 0.3 });
  },
};
// Twenty lanterns: ten along the quay, ten up on the terrace behind it.
const LANTERNS = Array.from({ length: 20 }, (_, i) => { const front = i < 10, k = (front ? i : i - 10) / 9, a = mix(front ? 2.62 : 2.75, front ? 0.52 : 0.39, k), r = R * (front ? 0.83 : 0.6); return [Math.cos(a) * r, Math.sin(a) * r]; });

function buildIsland(id, mat) {
  const root = new T.Group(), k = new Kit(), seed = Object.keys(LANDMARK).indexOf(id) * 3.1 + 1, moving = [], h = (x, z) => hill(x, z, seed);
  landGeometry(k, h, R, seed, 13, 40);
  const top = h(0, -7), parts = []; const mark = new Kit(); LANDMARK[id](mark, 0, parts);
  k.put('cyl', '#cfc6b2', [0, top - 1.1, -7], [10.5, 2.6, 8.2]); // the terrace under the landmark
  const lm = new T.Mesh(mark.build(), mat); lm.position.set(0, top + 0.1, -7); root.add(lm);
  for (const p of parts) { const m = new T.Mesh(p.kit.build(), mat); m.position.set(p.at[0], top + 0.1 + p.at[1], -7 + p.at[2]); root.add(m); moving.push({ ...p, m, y: m.position.y }); }
  for (let i = 0; i < 26; i++) { const a = rand(i * 2 + seed) * 6.283, r = R * (0.45 + rand(i + seed * 3) * 0.42), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 1 || Math.abs(x) < 10.5 && z > -15) continue; (id === 'travel' ? palm : pine)(k, x, h(x, z) - 0.1, z, 0.9 + rand(i) * 0.7, i); }
  [[-9.5, 11, '#fbf4e4', '#c9694f', 0.25], [-6.2, 13.6, '#f3d9b5', '#4d6f93', 0.1], [6.4, 13.4, '#dfe9ea', '#c9694f', -0.12], [9.7, 11, '#fbf4e4', '#5d8c6a', -0.3], [-13, 8, '#e9c6b0', '#4d6f93', 0.5], [13, 8, '#fbf4e4', '#c9694f', -0.5]].forEach(([x, z, w, r, t], i) => house(k, x, h(x, z) - 0.05, z, 2.3, 1.7 + (i % 2) * 0.5, 2.1, w, r, t));
  // the pier and its lighthouse
  k.put('box', '#a77d50', [0, 1.05, R + 3], [2.6, 0.24, 15]); for (let i = 0; i < 6; i++) for (const s of [-1.1, 1.1]) k.put('cyl', '#6d4c31', [s, 0.2, R - 3 + i * 2.6], [0.14, 2.6, 0.14]);
  const [lx, lz] = [15.5, R - 3]; k.put('rock', '#8a8a92', [lx, 0, lz], [3.4, 1.7, 3]); for (let i = 0; i < 5; i++) k.put('cyl6', i % 2 ? '#fbfaf4' : PEN, [lx, 2 + i * 1.35, lz], [1.15 - i * 0.12, 1.36, 1.15 - i * 0.12]); k.put('cyl', '#26384f', [lx, 8.2, lz], [0.95, 0.2, 0.95]).put('cyl', '#ffe2a0', [lx, 8.8, lz], [0.5, 1, 0.5], [0, 0, 0], [3, 2.1, 0.9]).put('cone', '#26384f', [lx, 9.7, lz], [0.85, 0.85, 0.85]);
  // lantern posts
  const spots = LANTERNS.map(([x, z]) => [x, h(x, z), z]);
  spots.forEach(([x, y, z]) => k.put('cyl', '#33415a', [x, y + 0.75, z], [0.07, 1.7, 0.07]).put('box', '#26384f', [x, y + 1.62, z], [0.42, 0.07, 0.42]).put('pyr', '#26384f', [x, y + 2.27, z], [0.36, 0.24, 0.36], [0, Math.PI / 4, 0]));
  root.add(new T.Mesh(k.build(), mat));
  const glass = new T.InstancedMesh(GEO.box, new T.MeshBasicMaterial(), 20), m4 = new T.Matrix4(), dark = new T.Color('#56657a'), warm = new T.Color('#ffd98a'), glows = new Glows(22), HALO = new T.Color('#ffae4d');
  spots.forEach(([x, y, z], i) => { m4.makeScale(0.32, 0.52, 0.32); m4.setPosition(x, y + 1.92, z); glass.setMatrixAt(i, m4); glass.setColorAt(i, dark); }); root.add(glass, glows.points);
  const lit = new Array(20).fill(0); // 0 dark, else the strength of the light
  const isle = { root, spots, lit,
    light(i, now = false) { if (!lit[i]) lit[i] = now ? 1 : 0.01; glass.setColorAt(i, warm); glass.instanceColor.needsUpdate = true; },
    update(dt, t, night) {
      for (let i = 0; i < moving.length; i++) { const p = moving[i]; if (p.spin) p.m.rotation.z = t * p.spin; if (p.turn) p.m.rotation.y = t * p.turn; if (p.swing) p.m.rotation.y = Math.sin(t * 0.25) * p.swing - 0.4; if (p.float) { p.m.position.y = p.y + Math.sin(t * 0.6) * 0.7; p.m.rotation.y = t * 0.12; } }
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (lit[i] && lit[i] < 1) lit[i] = Math.min(1, lit[i] + dt * 0.9);
        const k = lit[i], pop = k > 0 && k < 1 ? 1 + Math.sin(k * Math.PI) * 2.4 : 1;
        const b = k * (0.35 + night * 0.65) * (0.92 + Math.sin(t * 3 + i * 2) * 0.08);
        glows.setPoint(i, sp[0], sp[1] + 1.95, sp[2], HALO.r * b, HALO.g * b, HALO.b * b, k ? 3.4 * pop : 0);
      }
      glows.setPoint(20, lx, 8.8, lz, night * 0.9, night * 0.62, night * 0.3, 9); glows.touch();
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
  if (kind === 3) { house(k, 0, h(0, 0) - 0.3, 0, 1.9, 1.5, 1.8, '#fbf4e4', '#c9694f', 0.3); pine(k, 2.2, h(2.2, 0.8) - 0.1, 0.8, 1, 3); pine(k, -2, h(-2, 1) - 0.1, 1, 1.2, 4); }
  return { geo: k.build(), r };
}

// ---------- a gate: four striped poles with three sails between them ----------
function buildGate(mat) {
  const root = new T.Group(), k = new Kit();
  for (let i = 0; i < 4; i++) {
    const x = POLE_X[i]; k.put('cyl', '#26384f', [x, 0.1, 0], [0.8, 0.9, 0.8]).put('cyl', '#f0b429', [x, 0.62, 0], [0.62, 0.22, 0.62]);
    for (let j = 0; j < 7; j++) k.put('cyl', j % 2 ? '#fbfaf4' : '#26384f', [x, 1.2 + j * 0.86, 0], [0.13, 0.88, 0.13]); k.put('ball', '#f0b429', [x, 7.2, 0], 0.27);
  }
  root.add(new T.Mesh(k.build(), mat));
  const poles = POLE_X.map(x => {
    const orb = new T.Mesh(GEO.ball, new T.MeshBasicMaterial({ color: '#c99630' })); orb.position.set(x, 7.2, 0); orb.scale.set(0.32, 0.32, 0.32);
    const ring = new T.Mesh(GEO.ring, new T.MeshBasicMaterial({ color: '#b58424' })); ring.position.set(x, 0.76, 0); ring.rotation.x = Math.PI / 2; ring.scale.set(0.68, 0.68, 0.45);
    root.add(orb, ring);
    return { x, orb, ring, glow: 0, want: 0, kind: 0 };
  });
  const arches = CHANNELS.map(cx => {
    const ak = new Kit(), segs = 6;
    for (let s = 0; s < segs; s++) {
      const u0 = -1 + (2 * s) / segs, u1 = -1 + (2 * (s + 1)) / segs;
      const x0 = cx + u0 * (HALF - 0.12), x1 = cx + u1 * (HALF - 0.12);
      const y0 = 7.2 + 0.48 * (1 - u0 * u0), y1 = 7.2 + 0.48 * (1 - u1 * u1);
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      ak.put('box', '#ffffff', [(x0 + x1) * 0.5, (y0 + y1) * 0.5, 0], [len + 0.08, 0.15, 0.15], [0, 0, Math.atan2(dy, dx)]);
      if (s === 2) ak.put('box', '#ffffff', [cx, 7.72, 0], [0.28, 0.28, 0.22], [0, 0, Math.PI / 4]);
    }
    const am = new T.MeshBasicMaterial({ color: '#b88c3a', transparent: true, opacity: 0.32 });
    const mesh = new T.Mesh(ak.build(), am); root.add(mesh);
    return { mesh, mat: am };
  });
  const glows = new Glows(7); root.add(glows.points);
  const sails = CHANNELS.map(x => {
    const g = new T.PlaneGeometry(HALF * 2 - 0.36, 2.55, 10, 4), tex = canvasTexture(512, 256), m = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex.t, side: T.DoubleSide, fog: true })); m.position.set(x, 5.25, 0); root.add(m);
    const base = Float32Array.from(g.attributes.position.array), l = { m, tex, text: '', lift: 0, want: 0, tint: 1, wantTint: 1, glow: 0, wantGlow: 0, glowKind: 0 };
    l.wave = (t, i) => { const p = g.attributes.position; for (let n = 0; n < p.count; n++) { const u = base[n * 3] / HALF, v = (base[n * 3 + 1] + 1.27) / 2.55; p.setXYZ(n, base[n * 3], base[n * 3 + 1] - (1 - u * u) * 0.2, (1 - u * u) * (0.35 + 0.12 * Math.sin(t * 2 + i + u * 3)) * (1.25 - v * 0.6)); } p.needsUpdate = true; };
    return l;
  });
  return { root, sails, poles, arches, glows, selected: -1, locked: false, sunk: 0 };
}

// ==================== THE WORLD ====================
// island: id of the destination · lit: which of its lanterns shine · teams: [{ color, label }] for a race
export function createWorld(canvas, { island, lit = [], teams = null, reducedMotion = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(56, 1, 0.3, 900);
  scene.fog = new T.Fog('#fff', 70, 260);
  const hemi = new T.HemisphereLight('#fff', '#555', 1.7), sun = new T.DirectionalLight('#fff', 2); scene.add(hemi, sun, sun.target);
  const sky = new T.Mesh(new T.SphereGeometry(600, 32, 18), skyMaterial()); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const CELL = 3.1, water = new T.Mesh(new T.PlaneGeometry(CELL * 130, CELL * 104, 130, 104).rotateX(-Math.PI / 2), waterMaterial()); water.frustumCulled = false; scene.add(water);
  const farSea = new T.Mesh(new T.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ fog: false })); farSea.position.y = -1.2; farSea.renderOrder = -9; scene.add(farSea);
  const mat = paint();

  const puff = (() => { const k = new Kit(); for (const [x, y, z, r] of [[0, 0, 0, 1], [0.95, -0.2, 0.1, 0.66], [-1, -0.16, 0, 0.72], [0.3, 0.34, -0.2, 0.62]]) k.put('ball', '#ffffff', [x, y, z], [r, r * 0.8, r]); return k.build(); })();
  const CLOUDS = 16, clouds = new T.InstancedMesh(puff, new T.MeshLambertMaterial({ fog: false }), CLOUDS); clouds.frustumCulled = false; scene.add(clouds);

  const boats = (teams || [null]).map(t => { const b = buildBoat(mat, t); scene.add(b.root); return b; });
  const gate = teams ? null : buildGate(mat); if (gate) { gate.root.visible = false; scene.add(gate.root); }
  const isle = buildIsland(island, mat); scene.add(isle.root); lit.forEach((on, i) => { if (on) isle.light(i, true); });
  const isletKinds = [0, 1, 2, 3].map(isletGeometry), ISLETS = 12, islets = Array.from({ length: ISLETS }, (_, i) => { const kind = isletKinds[i % 4], m = new T.Mesh(kind.geo, mat); scene.add(m); return { m, r: kind.r }; });

  const reef = (() => { const k = new Kit(); [[0, 0, 0, 1.9, 1.7], [-1.7, -0.3, 0.8, 1.2, 1.1], [1.6, -0.3, 0.5, 1.3, 1.25], [0.4, -0.3, 1.7, 1, 0.9], [-0.7, -0.4, -1.4, 1.2, 1]].forEach(([x, y, z, r, h], i) => k.put('rock', i % 2 ? '#6f7078' : '#85868d', [x, y, z], [r, h, r], [i, i * 2, 0])); const m = new T.Mesh(k.build(), mat); m.visible = false; scene.add(m); return { m, up: 0, want: 0, x: 0, s: 0 }; })();

  const coinMesh = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.5, 0.13, 14).rotateX(Math.PI / 2), new T.MeshLambertMaterial({ color: '#ffc531', emissive: '#a86400' }), 24); coinMesh.frustumCulled = false; coinMesh.count = 0; scene.add(coinMesh);
  let coins = [];
  const line = teams ? (() => { const k = new Kit(); for (const x of [-12.5, 12.5]) { k.put('cyl', '#26384f', [x, 0.1, 0], [0.9, 0.9, 0.9]); for (let j = 0; j < 7; j++) k.put('cyl', j % 2 ? '#fbfaf4' : PEN, [x, 1.1 + j, 0], [0.17, 1, 0.17]); } for (let i = 0; i < 25; i++) k.put('box', (i % 2) ? '#fbfaf4' : '#19212b', [-12 + i, 7.2 - Math.sin((i / 24) * Math.PI) * 0.8, 0], [1, 0.9, 0.06]); const m = new T.Mesh(k.build(), mat); scene.add(m); return m; })() : null;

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

  // ---------- state ----------
  const cur = {}, want = {}, eff = {}, COLORS = ['top', 'mid', 'low', 'fog', 'deep', 'shallow', 'sky', 'ground', 'sun'], NUMS = ['power', 'up', 'stars', 'night'];
  for (const k of COLORS) { cur[k] = new T.Color(); want[k] = new T.Color(); eff[k] = new T.Color(); }
  const glance = { x: 0, z: 0, t: 0 }; let time = 0, W = 1, H = 1, ratio = 1, inset = { top: 0, bottom: 0 }, shake = 0, surge = 0, surgePeak = 0, goldWake = 0, feverOn = false, feverMix = 0, repairGlow = 0, fov = 56, harbour = 900, gateS = -99, first = true, orbit = 0;
  let weather = 'clear', rainOn = false, rainMix = 0, lightning = 0, lightningWait = 5.5, timeMode = 'auto', autoMood = 0, moodBoost = 0, cameraView = 'chase', camSnap = true;
  const camCur = { ...CAM_RIGS.chase };
  const eye = new T.Vector3(), look = new T.Vector3(), eyeTo = new T.Vector3(), lookTo = new T.Vector3(), m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), scaleV = new T.Vector3(), one = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0), tmp = new T.Color(), dir = new T.Vector3();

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
    },
    setWeather(mode, now = false) {
      weather = mode === 'rain' ? 'rain' : 'clear';
      rainOn = weather === 'rain';
      if (now) { rainMix = rainOn ? 1 : 0; lightning = 0; }
      if (!rainOn) lightning = 0;
      else if (lightningWait > 8) lightningWait = 4 + Math.random() * 4;
    },
    setTimeMode(mode, now = false) {
      timeMode = mode === 'day' || mode === 'night' ? mode : 'auto';
      moodBoost = now ? 0 : 1.5;
      if (timeMode === 'day') applyPreset(DAY_MOOD, now);
      else if (timeMode === 'night') applyPreset(NIGHT_MOOD, now);
      else applyAutoMood(autoMood, now);
    },
    setCameraView(mode, now = false) {
      cameraView = mode === 'close' || mode === 'aerial' ? mode : 'chase';
      if (now) camSnap = true;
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
    setCoins(list) { coins = list; }, get coins() { return coins; },
    leap() { dolphins.forEach(d => { d.t = -d.wait; }); },
    light(i) { isle.light(i); const [x, y, z] = isle.spots[i]; Object.assign(glance, { x, z, t: 2.6 }); this.sparkle(x, y + 2, z - harbour, '#ffcf6b', 34, 4.5, 0.8, 3); },
    lanternAt(i) { const [x, y, z] = isle.spots[i]; return v3.set(x, y + 2, z - harbour).project(camera).clone(); },
    sparkle(x, y, z, color, n, power = 5, size = 0.7, pull = 7) { tmp.set(color); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), k = power * (0.35 + Math.random() * 0.8); sparks.add(x, y, z, Math.cos(a) * r * k, e * k + power * 0.4, Math.sin(a) * r * k, tmp, size * (0.5 + Math.random()), 0.5 + Math.random() * 0.7, pull); } },
    splash(x, s, n, power) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, k = Math.random() * power * 0.5; spray.add(x + Math.cos(a) * 0.8, 0.2, -s + Math.sin(a) * 0.8, Math.cos(a) * k, power * (0.5 + Math.random() * 0.7), Math.sin(a) * k, WHITE, 0.2 + Math.random() * 0.3, 0.5 + Math.random() * 0.6, 14); } },
    setDamage(lvl) {
      const prev = boats[0].damage, next = clamp(Math.round(lvl), 0, 3);
      boats[0].setDamage(next);
      if (next < prev) this.repairBurst(boats[0].x, boats[0].s);
    },
    splinter(x, s) {
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * 6.283, k = 2 + Math.random() * 5;
        spray.add(x + Math.cos(a) * 0.7, 0.9, -s + Math.sin(a) * 0.8, Math.cos(a) * k, 3.2 + Math.random() * 4.5, Math.sin(a) * k, i % 3 === 0 ? SMOKE : WOOD, 0.26 + Math.random() * 0.26, 0.7 + Math.random() * 0.5, i % 3 === 0 ? -0.8 : 13);
      }
      this.sparkle(x, 1.4, -s, '#ff9f43', 18, 5.5, 0.65, 9);
    },
    repairBurst(x, s) {
      repairGlow = 1;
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
    shake(k) { if (!reducedMotion) shake = Math.max(shake, k); },
    setInset(top, bottom) { inset = { top, bottom }; },
    resize(w, h, dpr) { W = w; H = h; ratio = dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; },
    lowerQuality() { if (ratio <= 1) return false; ratio = Math.max(1, ratio - 0.35); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); return true; },
    // view: { mode: 'sail' | 'harbour' | 'race', fast: 0…1 }
    update(dt, view) {
      time += dt; orbit += dt;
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
      NIGHT.value = cur.night * 0.95;
      dir.set(-0.55, cur.up, -1).normalize();
      const su = sky.material.uniforms; su.uTop.value.copy(eff.top); su.uMid.value.copy(eff.mid); su.uLow.value.copy(eff.low); su.uSun.value.copy(eff.sun); su.uDir.value.copy(dir); su.uStars.value = cur.stars * (1 - rainMix * 0.85); su.uTime.value = time; su.uRain.value = rainMix; su.uLightning.value = lightning;
      const fogNear = mix(70, 48, rainMix), fogFar = mix(260, 195, rainMix);
      scene.fog.color.copy(eff.fog); scene.fog.near = fogNear; scene.fog.far = fogFar;
      hemi.color.copy(eff.sky); hemi.groundColor.copy(eff.ground); hemi.intensity = (1.75 - cur.night * 0.35) * (1 - rainMix * 0.22) + lightning * 0.45;
      sun.color.copy(eff.sun); sun.intensity = cur.power * (1 - rainMix * 0.46) + lightning * 0.3;
      const wu = water.material.uniforms; wu.uTime.value = time; wu.uDeep.value.copy(eff.deep); wu.uShallow.value.copy(eff.shallow); wu.uFog.value.copy(eff.fog); wu.uSkyLow.value.copy(eff.low); wu.uSkyTop.value.copy(eff.mid); wu.uSun.value.copy(eff.sun); wu.uDir.value.copy(dir); wu.uFar.value.set(fogNear, fogFar, 0); wu.uRain.value = rainMix; wu.uNight.value = cur.night; wu.uLightning.value = lightning; farSea.material.color.copy(eff.fog);
      clouds.material.color.copy(eff.sky).lerp(eff.low, 0.35); clouds.material.emissive.copy(eff.mid).lerp(eff.low, 0.5).multiplyScalar(0.5 - cur.night * 0.3 + lightning * 0.35);

      // boats
      let lead = -Infinity, last = Infinity;
      const fPulse = reducedMotion ? 1 : 0.92 + Math.sin(time * 6.4) * 0.08;
      const wetHalo = 1 + rainMix * 0.32;
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i], isPlayer = !teams && i === 0;
        const z = -b.s, y = wave(b.x, z, time), fore = wave(b.x, z - 2, time), aft = wave(b.x, z + 2, time), l = wave(b.x - 1.2, z, time), r = wave(b.x + 1.2, z, time), e = Math.min(1, dt * 6), eRoll = Math.min(1, dt * 7.1);
        const list = b.damage * 0.085; // progressive naval battle list when damaged
        b.h += (y + b.lift - b.h) * Math.min(1, dt * 9); b.pitch += (Math.atan2(fore - aft, 4) * 0.9 + b.speed * 0.002 - b.pitch) * e; b.roll += (Math.atan2(r - l, 2.4) * 0.7 - b.lean * 0.19 + list - b.roll) * eRoll;
        b.root.position.set(b.x, b.h - 0.12 - b.damage * 0.06, z); b.root.rotation.y = -b.lean * 0.24 + b.yaw; b.body.rotation.set(b.pitch, 0, b.roll); b.root.updateMatrixWorld();
        b.pose(dt, time, isPlayer ? feverMix * 0.24 : 0);
        b.wake += (clamp(b.speed / 17, 0, 1) - b.wake) * Math.min(1, dt * 2.5);
        wu.uHull.value[i].set(b.x, z, 1); wu.uWake.value[i] = b.wake;
        if (b.s > lead) lead = b.s; if (b.s < last) last = b.s;
        if (!teams && b.speed > 12 && Math.random() < dt * 26) for (let q = -1; q <= 1; q += 2) spray.add(b.x + q * 0.6, b.h + 0.2, z - 2, q * (1.5 + Math.random() * 2), 1.6 + Math.random() * 1.8, 1 + Math.random() * 2, WHITE, 0.16 + Math.random() * 0.2, 0.5, 9);
        if (isPlayer && goldWake > 0.15 && Math.random() < dt * 28 * Math.min(1, goldWake)) for (let q = -1; q <= 1; q += 2) sparks.add(b.x + q * (0.9 + Math.random() * 0.8), b.h + 0.25, z + 1.4 + Math.random() * 1.6, q * (1.2 + Math.random() * 1.6), 0.9 + Math.random() * 1.6, 2.4 + Math.random() * 2.5, Math.random() < 0.35 ? GOLD_LIGHT : GOLD, 0.52 + Math.random() * 0.35, 0.45 + Math.random() * 0.3, 4.2);
        if (isPlayer && feverMix > 0.08 && b.speed > 3 && Math.random() < dt * (reducedMotion ? 8 : 28) * feverMix) for (let q = -1; q <= 1; q += 2) sparks.add(b.x + q * (0.45 + Math.random() * 0.65), b.h + 0.26 + Math.random() * 0.3, z - 2.25 + Math.random() * 1.1, q * (1.1 + Math.random() * 1.6), 1.45 + Math.random() * 2.0, 1.8 + Math.random() * 2.7, Math.random() < 0.42 ? GOLD_LIGHT : GOLD, 0.48 + Math.random() * 0.36, 0.45 + Math.random() * 0.35, 4.8);
        if (!teams && b.damage >= 1 && Math.random() < dt * (b.damage * 7)) {
          const side = b.damage >= 2 && Math.random() < 0.5 ? -0.9 : 0.9;
          spray.add(b.x + side, b.h + 0.85, z + (side > 0 ? -0.35 : 0.45), (Math.random() - 0.5) * 0.7, 1.8 + Math.random() * 1.2, 0.8 + Math.random() * 0.8, SMOKE, 0.34 + b.damage * 0.12, 0.95 + Math.random() * 0.45, -0.7);
        }
        const g = v3.set(b.glow.x, b.glow.y, b.glow.z).applyMatrix4(b.body.matrixWorld);
        const fBoost = isPlayer ? feverMix * 1.15 * fPulse : 0, rBoost = isPlayer ? repairGlow : 0;
        const lStr = Math.max(cur.night * (1 + rainMix * 0.18), rainMix * 0.42, fBoost, rBoost);
        lampGlow.setPoint(i, g.x, g.y, g.z, lStr * (0.94 + (isPlayer ? feverMix * 0.12 - rBoost * 0.3 : 0)), lStr * (0.58 + (isPlayer ? feverMix * 0.22 + rBoost * 0.4 : 0)), lStr * (0.22 + (isPlayer ? feverMix * 0.12 + rBoost * 0.5 : 0)), (2.8 + cur.night * 1.1 + (isPlayer ? feverMix * 2.5 * fPulse + rBoost * 2.8 : 0)) * wetHalo);
        if (isPlayer) {
          const mg = v3.set(b.mastGlow.x, b.mastGlow.y, b.mastGlow.z).applyMatrix4(b.body.matrixWorld);
          const mStr = Math.max(cur.night * 0.78, rainMix * 0.35, feverMix * 1.1 * fPulse, rBoost * 1.1);
          lampGlow.setPoint(HULLS, mg.x, mg.y, mg.z, mStr * (1.0 - rBoost * 0.35), mStr * (0.78 + rBoost * 0.2), mStr * (0.32 + rBoost * 0.42), mStr > 0.02 ? (2.4 + cur.night * 1.1 + feverMix * 3.1 * fPulse + rBoost * 3.0) * wetHalo : 0);
          b.mastLamp.material.color.copy(MAST_IDLE).lerp(rBoost > 0.1 ? EMERALD_LIGHT : MAST_HOT, clamp(Math.max(cur.night * 0.92, rainMix * 0.4, feverMix, rBoost), 0, 1));
          b.sternLamp.material.opacity = clamp(Math.max(cur.night * 0.82, rainMix * 0.42, feverMix * 0.92, rBoost * 0.95), 0, 1);
          b.sternLamp.material.color.copy(MAST_HOT).lerp(EMERALD_LIGHT, rBoost * 0.75);
          b.sail.material.emissive.copy(SAIL_WHITE).lerp(SAIL_FEVER, Math.max(feverMix * 0.55, cur.night * 0.22)).lerp(EMERALD_LIGHT, rBoost * 0.35);
          b.sail.material.emissiveIntensity = 0.28 + cur.night * 0.16 + feverMix * 0.2 + rBoost * 0.22;
          b.flag.material.emissiveIntensity = 0.25 + cur.night * 0.12 + feverMix * 0.35;
        } else {
          b.mastLamp.material.color.copy(MAST_IDLE).lerp(MAST_HOT, Math.max(cur.night * 0.85, rainMix * 0.35));
          b.sternLamp.material.opacity = clamp(Math.max(cur.night * 0.72, rainMix * 0.3), 0, 1);
        }
      }
      if (teams) lampGlow.setPoint(HULLS, 0, -99, 0, 0, 0, 0, 0);
      lampGlow.touch();
      const me = boats[0];

      // gate
      if (gate && gate.root.visible) {
        const gPulse = reducedMotion ? 1 : 0.93 + Math.sin(time * 7.2) * 0.07;
        for (let i = 0; i < gate.sails.length; i++) {
          const l = gate.sails[i];
          l.lift += (l.want - l.lift) * Math.min(1, dt * 7);
          l.tint += (l.wantTint - l.tint) * Math.min(1, dt * 6);
          l.glow += (l.wantGlow - l.glow) * Math.min(1, dt * 10);
          l.m.position.y = 5.25 + l.lift; l.wave(time, i);
          l.m.material.color.setRGB(1, 1, 1).lerp(eff.low, 0.1 + cur.night * 0.08).lerp(GATE_GOLD, cur.night * 0.26 + clamp(l.glow, 0, 1) * 0.22).multiplyScalar(l.tint * (1 - cur.night * 0.06));
          const arch = gate.arches[i], gAmt = clamp(l.glow, 0, 1.2), gNorm = clamp(gAmt, 0, 1);
          arch.mat.color.copy(ARCH_IDLE).lerp(l.glowKind === 1 ? EMERALD_LIGHT : ARCH_HOT, Math.max(gNorm, cur.night * 0.45));
          arch.mat.opacity = 0.28 + cur.night * 0.18 + gNorm * 0.65;
          const cr = gAmt * gPulse;
          if (l.glowKind === 1) gate.glows.setPoint(4 + i, CHANNELS[i], 7.72, 0.15, cr * 0.65, cr * 0.98, cr * 0.68, gAmt > 0.02 ? (2.5 + gAmt * 2.4) * gPulse : 0);
          else gate.glows.setPoint(4 + i, CHANNELS[i], 7.72, 0.15, cr * 1.0, cr * 0.82, cr * 0.34, gAmt > 0.02 ? (2.5 + gAmt * 2.4) * gPulse : 0);
        }
        for (let p = 0; p < gate.poles.length; p++) {
          const pl = gate.poles[p];
          pl.glow += (pl.want - pl.glow) * Math.min(1, dt * 10);
          const gAmt = clamp(pl.glow, 0, 1.2), gNorm = clamp(gAmt, 0, 1), baseNight = Math.max(cur.night * (0.76 + rainMix * 0.2), rainMix * 0.32);
          const colTarget = pl.kind === 1 ? EMERALD_LIGHT : POLE_HOT;
          pl.orb.material.color.copy(POLE_IDLE).lerp(colTarget, clamp(Math.max(gNorm, baseNight * 0.85), 0, 1));
          pl.ring.material.color.copy(POLE_IDLE).lerp(colTarget, clamp(Math.max(gNorm, baseNight * 0.6), 0, 1));
          const os = 0.32 + Math.max(gAmt, cur.night * 0.35) * 0.09; pl.orb.scale.set(os, os, os);
          const strength = Math.max(gAmt, baseNight) * gPulse;
          if (pl.kind === 1 && gAmt > 0.05) gate.glows.setPoint(p, pl.x, 7.22, 0.15, strength * 0.62, strength * 0.98, strength * 0.66, (2.2 + gAmt * 2.6) * gPulse * wetHalo);
          else gate.glows.setPoint(p, pl.x, 7.22, 0.15, strength * 1.0, strength * 0.78, strength * 0.32, strength > 0.02 ? (2.0 + Math.max(gAmt, baseNight * 0.7) * 2.9) * gPulse * wetHalo : 0);
        }
        gate.glows.touch();
        const past = Math.max(0, me.s - gateS - 1.2) * (me.speed > 8 ? 1 : 0); gate.sunk = past ? Math.min(9.5, Math.max(gate.sunk, past * 1.25)) : gate.sunk; gate.root.position.y = wave(0, -gateS, time) * 0.25 - gate.sunk; if (gate.sunk > 9.4) gate.root.visible = false;
      }
      // reef
      reef.up += (reef.want - reef.up) * Math.min(1, dt * (reef.want ? 7 : 2)); reef.m.visible = reef.up > 0.02; reef.m.position.set(reef.x, -2.6 + reef.up * 2.7, -reef.s);
      // islands
      isle.root.position.set(0, 0, -harbour); isle.root.visible = harbour - lead < 330; if (isle.root.visible) isle.update(dt, time, cur.night);
      if (line) line.position.set(0, wave(0, -(harbour - 46), time) * 0.2, -(harbour - 46));
      let scount = 0;
      const s0 = shorePool[scount++]; s0.x = 0; s0.z = -harbour; s0.r = R * 0.93; s0.d = Math.hypot(s0.x, s0.z + me.s);
      const step = 34, base = Math.floor((me.s - 40) / step);
      for (let i = 0; i < islets.length; i++) {
        const o = islets[i], n = base + ((i - base) % ISLETS + ISLETS) % ISLETS, s = n * step + rand(n) * 14, side = n % 2 ? 1 : -1, x = side * ((teams ? 34 : 23) + rand(n + 0.5) ** 1.5 * 52);
        o.m.visible = s < harbour - 48 && n > -3; o.m.position.set(x, 0, -s); o.m.rotation.y = rand(n * 3) * 6.28;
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
      let n = 0; for (let i = 0; i < coins.length; i++) { const c = coins[i]; if (!c.taken && c.s > me.s - 6 && c.s < me.s + 120 && n < 24) { m4.compose(v3.set(c.x, wave(c.x, -c.s, time) + 1.15 + Math.sin(time * 3 + c.s) * 0.1, -c.s), q4.setFromAxisAngle(up, time * 3 + c.s * 0.3), one); coinMesh.setMatrixAt(n++, m4); } } coinMesh.count = n; coinMesh.instanceMatrix.needsUpdate = true; if (n > 0) coinMesh.material.emissiveIntensity = 0.9 + Math.sin(time * 6) * 0.22;
      // dolphins
      for (let i = 0; i < dolphins.length; i++) { const d = dolphins[i]; if (d.t > 2.7) { d.m.visible = false; continue; } const was = d.t; d.t += dt; if (d.t < 0) continue; const hop = (d.t % 1.35) / 1.35, a = hop * Math.PI, x = me.x + d.side * (4 + d.wait * 2.4), s = me.s + 1.5 + d.t * 1.6; d.m.visible = true; d.m.position.set(x, Math.sin(a) * 2.3 - 0.7, -s); d.m.rotation.x = Math.cos(a) * 0.85; if (was < 0 || Math.floor(was / 1.35) !== Math.floor(d.t / 1.35)) this.splash(x, s, 12, 4); }
      // clouds and gulls
      for (let i = 0; i < CLOUDS; i++) { const a = -Math.PI * (0.02 + 0.96 * ((i + rand(i)) / CLOUDS)), r = 330 + rand(i + 5) * 120, w = 14 + rand(i + 8) * 22; m4.compose(v3.set(Math.cos(a) * r + Math.sin(time * 0.01 + i) * 12, 34 + rand(i + 2) * 95, -me.s + Math.sin(a) * r), q4.setFromAxisAngle(up, i), scaleV.set(w, w * 0.42, w * 0.6)); clouds.setMatrixAt(i, m4); } clouds.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 5; i++) { const a = time * 0.35 + i * 1.3; m4.compose(v3.set(Math.cos(a) * (13 + i * 3), 13 + Math.sin(time * 0.7 + i) * 1.5 + i, -me.s - 34 + Math.sin(a) * 14), q4.setFromAxisAngle(up, -a), one); m4.elements[5] = 1 + Math.sin(time * 7 + i * 2) * 1.6; gulls.setMatrixAt(i, m4); } gulls.instanceMatrix.needsUpdate = true;
      sparks.update(dt); spray.update(dt);

      if (surge > 0) { surge = Math.max(0, surge - dt * 1.15); if (surge === 0) surgePeak = 0; }
      goldWake = Math.max(0, goldWake - dt * 0.9);
      wu.uSurge.value = clamp(goldWake, 0, 1.2);
      wu.uFever.value = feverMix;
      // camera
      const tall = camera.aspect < 0.8, wide = camera.aspect > 1.6; let wantFov;
      if (view.mode === 'harbour') { const sway = reducedMotion ? 0 : Math.sin(orbit * 0.16) * 5; eyeTo.set(sway + (tall ? 0 : -3), tall ? 12 : 9.5, -harbour + R + (tall ? 36 : 24)); lookTo.set(0, tall ? 4.6 : 4.4, -harbour); if (glance.t > 0) { glance.t -= dt; const k = tall ? 1 : 0.45; lookTo.x += glance.x * 0.75 * k; lookTo.z += Math.max(0, glance.z) * 0.6 * k; } wantFov = tall ? 52 : 46; }
      else if (view.mode === 'finish') { const b = boats[view.focus || 0], sway = reducedMotion ? 0 : Math.sin(time * 0.25) * 2.5; eyeTo.set(b.x - 5 + sway, 4.6, -b.s + 15); lookTo.set(b.x + (W > 700 ? -3.5 : 0), 3.4, -b.s - 6); wantFov = 50; }
      else if (view.mode === 'race') { const mid = (lead + last) / 2, spread = lead - last; const back = 21 + spread * 0.3; eyeTo.set(-12 - spread * 0.14, 12 + spread * 0.2, -last + back); lookTo.set(1.5, 1.6, -(mid + 2)); wantFov = 48; }
      else {
        const rig = CAM_RIGS[cameraView] || CAM_RIGS.chase;
        const ck = (first || camSnap) ? 1 : Math.min(1, dt * (reducedMotion ? 16 : 5.2));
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
      const glide = first ? 1 : Math.min(1, dt * (view.mode === 'sail' ? 7 : 1.6));
      if (view.mode === 'sail' && !first) { eye.z = eyeTo.z + (eye.z - eyeTo.z) * (1 - Math.min(1, dt * 14)); look.z = lookTo.z + (look.z - lookTo.z) * (1 - Math.min(1, dt * 14)); eye.x += (eyeTo.x - eye.x) * glide; eye.y += (eyeTo.y - eye.y) * glide; look.x += (lookTo.x - look.x) * glide; look.y += (lookTo.y - look.y) * glide; }
      else { eye.lerp(eyeTo, glide); look.lerp(lookTo, glide); }
      fov += (wantFov - fov) * (first ? 1 : Math.min(1, dt * 4)); first = false;
      shake = Math.max(0, shake - dt * 1.7); const j = shake * shake * 0.7;
      camera.position.set(eye.x + (Math.random() - 0.5) * j, eye.y + (Math.random() - 0.5) * j, eye.z); camera.lookAt(look); camera.fov = fov;
      camera.setViewOffset(W, H, 0, -(inset.top - inset.bottom) * 0.5, W, H); camera.updateProjectionMatrix();
      sky.position.copy(camera.position); farSea.position.set(camera.position.x, -1.2, camera.position.z);
      water.position.set(Math.round(camera.position.x / CELL) * CELL, 0, Math.round((camera.position.z - CELL * 44) / CELL) * CELL);
      sun.position.set(me.x - 14, 8 + cur.up * 16, -me.s + 7); sun.target.position.set(me.x, 0, -me.s - 4);
      // 3D slanted rain streaks (only updated when raining, zero per-frame allocations)
      rainMesh.visible = rainMix > 0.01;
      if (rainMesh.visible) {
        const rScale = reducedMotion ? 0.34 : 1, lenScale = reducedMotion ? 0.65 : 1;
        const ax = camera.position.x * 0.45 + look.x * 0.55, az = camera.position.z * 0.45 + look.z * 0.55;
        const x0 = ax - RAIN_SX * 0.5, z0 = az - RAIN_SZ * 0.5, yMin = Math.max(0.2, camera.position.y - RAIN_SY * 0.72);
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        rainMat.color.copy(RAIN_DAY_COL).lerp(RAIN_NIGHT_COL, cur.night).lerp(LIGHTNING_COL, lightning * 0.65);
        rainMat.opacity = (0.36 + cur.night * 0.14 + lightning * 0.25) * rainMix;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const fall = rainSpd[i] * rScale * dt;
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
          else scaleV.set(1, rainLen[i] * lenScale, 1);
          m4.compose(v3.set(wx, wy, wz), rainQ, scaleV);
          rainMesh.setMatrixAt(i, m4);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      }
      const ptScale = (H * ratio) / (2 * Math.tan((fov * Math.PI) / 360));
      for (let i = 0; i < glowLayers.length; i++) glowLayers[i].scale.value = ptScale;
      renderer.render(scene, camera);
    },
    dispose() {
      const geos = new Set(), mats = new Set(), texs = new Set(), insts = [];
      scene.traverse(o => {
        if (o.isInstancedMesh && typeof o.dispose === 'function') insts.push(o);
        if (o.geometry && !SHARED_GEOS.has(o.geometry)) geos.add(o.geometry);
        const m = o.material;
        if (m) {
          if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) mats.add(m[i]); }
          else mats.add(m);
        }
      });
      for (const m of mats) {
        if (m.map) texs.add(m.map);
        if (m.emissiveMap) texs.add(m.emissiveMap);
      }
      for (let i = 0; i < insts.length; i++) insts[i].dispose();
      for (const t of texs) t.dispose();
      for (const m of mats) m.dispose();
      for (const g of geos) g.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  world.mood(0, true); wake();
  function wake() { const wu = water.material.uniforms; wu.uFar.value.set(70, 260, 0); }
  return world;
}
