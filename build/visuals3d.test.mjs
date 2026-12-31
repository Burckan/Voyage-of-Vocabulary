// Tests for js/visuals3d.js against the real js/three.js: the allowed names, baked occlusion, shaders, maps, fireflies, camera.
// Node has no WebGL, so the shaders are read as text here. Look at them once in a browser after changing GLSL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../js/three.js';
import * as V from '../js/visuals3d.js';

const read = f => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
const source = read('visuals3d.js'), three = read('three.js');
const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
const freed = (...things) => { const seen = new Set(); for (const x of things) x.addEventListener('dispose', () => seen.add(x)); return seen; };

// A canvas that only keeps its pixels, so the painted maps can be checked without a screen.
function withCanvas(run, context = true) {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({
    width: 0, height: 0, data: null,
    getContext() {
      if (!context) return null;
      const canvas = this;
      return { createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData(image) { canvas.data = image.data; } };
    },
  }) };
  try { return run(); } finally { if (before === undefined) delete globalThis.document; else globalThis.document = before; }
}
const MAPS = ['stone', 'wood', 'brass', 'sail', 'marble', 'contactShadow', 'godRay', 'bloomHalo'], TILES = MAPS.slice(0, 5);

test('every Three.js name in the module exists in our small three.js', () => {
  const used = new Set([...code.matchAll(/\bT\.([A-Za-z_]\w*)/g)].map(m => m[1]));
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/three\.js'/g)) for (const n of m[1].split(',')) used.add(n.trim().split(/\s+as\s+/)[0]);
  assert.ok(used.size > 12);
  for (const name of used) assert.ok(name in T, `three.js does not export ${name}`);
  assert.equal(Object.keys(T).length, 41);
});

test('house rules: recorded voices only, no web addresses, no Turkish dotted or dotless i', () => {
  assert.doesNotMatch(source, /speech[S]ynthesis/);
  assert.doesNotMatch(source, /https?:/);
  assert.doesNotMatch(source, /[\u0130\u0131]/);
  assert.doesNotMatch(code, /Math\.random/, 'the same picture on every visit');
});

test('applyFilmicRenderer sets the curve, the colour space and the shadows', () => {
  const r = { shadowMap: { enabled: false, type: null } };
  assert.equal(V.applyFilmicRenderer(T, r), r);
  assert.equal(r.toneMapping, T.ACESFilmicToneMapping); assert.equal(r.toneMappingExposure, 1.08); assert.equal(r.outputColorSpace, T.SRGBColorSpace);
  assert.equal(r.shadowMap.enabled, true); assert.equal(r.shadowMap.type, T.PCFShadowMap);
  const plain = { shadowMap: { enabled: false, type: null } };
  V.applyFilmicRenderer(T, plain, { exposure: 0.9, shadows: false });
  assert.equal(plain.toneMappingExposure, 0.9); assert.deepEqual(plain.shadowMap, { enabled: false, type: null });
  assert.doesNotThrow(() => V.applyFilmicRenderer(T, {}));
});

test('without a canvas every map is null and dispose still works', () => {
  const check = () => { const s = V.createSurfaceTextures(T); for (const k of MAPS) assert.equal(s[k], null, k); s.dispose(); s.dispose(); };
  check();
  withCanvas(check, false);
});

test('maps: tiling, colour space, one painting each, clean dispose', () => withCanvas(() => {
  const s = V.createSurfaceTextures(T);
  assert.deepEqual(Object.keys(s).filter(k => k !== 'dispose'), MAPS);
  for (const k of MAPS) {
    const tex = s[k], tile = TILES.includes(k);
    assert.ok(tex.isTexture, k); assert.equal(s[k], tex, `${k} is painted once`);
    assert.equal(tex.wrapS === 1000 && tex.wrapT === 1000, tile, `${k} wrap`);
    if (tile) assert.equal(tex.colorSpace, T.SRGBColorSpace, k);
  }
  const all = MAPS.map(k => s[k]), seen = freed(...all);
  s.dispose();
  assert.equal(seen.size, MAPS.length); assert.equal(s.wood, null);
}));

test('surface maps have detail and no visible join; soft maps fade to nothing at the border', () => withCanvas(() => {
  const s = V.createSurfaceTextures(T);
  for (const k of TILES) {
    const { width: w, height: h, data } = s[k].image, light = (x, y) => { const i = ((y % h) * w + (x % w)) * 4; return data[i] + data[i + 1] + data[i + 2]; };
    const step = (dx, dy, list) => list.reduce((sum, [x, y]) => sum + Math.abs(light(x, y) - light(x + dx, y + dy)), 0) / list.length;
    const col = x => Array.from({ length: h }, (_, y) => [x, y]), row = y => Array.from({ length: w }, (_, x) => [x, y]);
    // The step over the border may be no larger than the largest step inside the map (a joint, a seam).
    const across = Math.max(...Array.from({ length: w - 1 }, (_, x) => step(1, 0, col(x)))), down = Math.max(...Array.from({ length: h - 1 }, (_, y) => step(0, 1, row(y))));
    assert.ok(step(1, 0, col(w - 1)) <= across * 1.15, `${k} joins left and right`);
    assert.ok(step(0, 1, row(h - 1)) <= down * 1.15, `${k} joins top and bottom`);
    let lo = 765, hi = 0; for (let i = 0; i < data.length; i += 4) { const v = data[i] + data[i + 1] + data[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); assert.equal(data[i + 3], 255); }
    assert.ok(hi - lo > 60, `${k} is not flat`);
  }
  const alpha = (k, x, y) => { const { width, data } = s[k].image; return data[(y * width + x) * 4 + 3]; };
  for (const k of ['contactShadow', 'bloomHalo']) {
    const { width: n } = s[k].image;
    for (let i = 0; i < n; i++) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) assert.equal(alpha(k, x, y), 0, `${k} edge`);
    assert.ok(alpha(k, n / 2, n / 2) > 225, `${k} centre`);
  }
  const { width: w, height: h } = s.godRay.image;
  for (let y = 0; y < h; y++) { assert.equal(alpha('godRay', 0, y), 0); assert.equal(alpha('godRay', w - 1, y), 0); }
  assert.ok(alpha('godRay', w / 2, 16) > 200); assert.equal(alpha('godRay', w / 2, h - 1), 0);
  s.dispose();
}));

test('bakeVertexAO on a fresh shape: RGB in 0-1, dark foot, bright crown', () => {
  for (const g of [new T.CylinderGeometry(1, 1, 2, 12, 4), new T.SphereGeometry(1, 12, 8), new T.BoxGeometry(1, 3, 1, 1, 3, 1), new T.PlaneGeometry(2, 2)]) {
    assert.equal(V.bakeVertexAO(g), g);
    const c = g.attributes.color, p = g.attributes.position;
    assert.equal(c.itemSize, 3); assert.equal(c.count, p.count);
    for (const v of c.array) assert.ok(v >= 0.56 - 1e-6 && v <= 1, String(v));
  }
  const g = V.bakeVertexAO(new T.CylinderGeometry(1, 1, 2, 12, 4)), p = g.attributes.position, c = g.attributes.color;
  let foot = 0, crown = 1;
  for (let i = 0; i < p.count; i++) { if (p.getY(i) < -0.99) foot = Math.max(foot, c.getX(i)); if (p.getY(i) > 0.99) crown = Math.min(crown, c.getX(i)); }
  near(foot, 0.56); near(crown, 1);
});

test('bakeVertexAO multiplies the colours that are there, keeps alpha and clamps', () => {
  const plain = V.bakeVertexAO(new T.SphereGeometry(1, 10, 6)), n = plain.attributes.color.count;
  const g = new T.SphereGeometry(1, 10, 6), old = new T.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => [0.8, 0.4, 0.2, 0.5][i % 4]), 4);
  g.setAttribute('color', old); V.bakeVertexAO(g);
  assert.equal(g.attributes.color, old, 'same attribute');
  for (let i = 0; i < n; i++) { const ao = plain.attributes.color.getX(i); near(old.getX(i), 0.8 * ao); near(old.getY(i), 0.4 * ao); near(old.getZ(i), 0.2 * ao); near(old.getW(i), 0.5); }
  const hot = new T.BoxGeometry(1, 1, 1); hot.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(72).fill(3), 3));
  for (const v of V.bakeVertexAO(hot, { min: -1, max: 2 }).attributes.color.array) assert.ok(v >= 0 && v <= 1);
});

test('bakeVertexAO: a shared floor, a lower side, bare and empty geometry', () => {
  const low = V.bakeVertexAO(new T.BoxGeometry(1, 1, 1), { floorY: -0.5, height: 10 }).attributes.color, high = V.bakeVertexAO(new T.BoxGeometry(1, 1, 1), { floorY: -9.5, height: 10 }).attributes.color;
  assert.ok(Math.max(...low.array) < Math.min(...high.array));
  const ball = new T.SphereGeometry(1, 16, 12), bare = ball.clone(); bare.deleteAttribute('normal');
  const a = V.bakeVertexAO(ball).attributes.color, b = V.bakeVertexAO(bare).attributes.color, y = ball.attributes.position;
  for (let i = 0; i < a.count; i++) assert.ok(y.getY(i) > 0 ? a.getX(i) === b.getX(i) : a.getX(i) <= b.getX(i));
  assert.ok(a.array.some((v, i) => v < b.array[i] - 0.01), 'faces that look down are darker');
  const empty = new T.BufferGeometry(); assert.equal(V.bakeVertexAO(empty), empty); assert.equal(V.bakeVertexAO(undefined), undefined);
});

test('contact shadow lies flat, writes no depth and leaves the shared map alone', () => withCanvas(() => {
  const s = V.createSurfaceTextures(T), m = V.createContactShadow(T, s.contactShadow, { radius: 2 }), k = m.material;
  near(m.rotation.x, -Math.PI / 2); near(m.position.y, 0.015); assert.equal(m.geometry.parameters.width, 4);
  assert.deepEqual([k.map, k.transparent, k.opacity, k.depthWrite, k.polygonOffset, k.polygonOffsetFactor], [s.contactShadow, true, 0.52, false, true, -1]);
  const seen = freed(m.geometry, k, s.contactShadow); new T.Scene().add(m); m.dispose();
  assert.deepEqual([seen.has(m.geometry), seen.has(k), seen.has(s.contactShadow), m.parent], [true, true, false, null]);
  assert.equal(V.createContactShadow(T, null).visible, false, 'never a hard black square');
}));

const tex = new T.CanvasTexture({ width: 1, height: 1 });
const SHADERS = {
  water: () => V.createWaterShader(T), pool: () => V.createWaterShader(T, { radius: 3 }), foliage: () => V.createWindFoliageShader(T),
  shaft: () => V.createVolumetricShaft(T, tex).material, 'shaft without a map': () => V.createVolumetricShaft(T, null).material,
  halo: () => V.createBloomHalo(T, tex).material, 'halo without a map': () => V.createBloomHalo(T, null).material, fireflies: () => V.createFireflyField(T).points.material,
};
for (const [name, make] of Object.entries(SHADERS)) test(`shader text: ${name}`, () => {
  const m = make(), declared = new Set(), varyings = [new Set(), new Set()];
  assert.equal(m.isShaderMaterial, true);
  [m.vertexShader, m.fragmentShader].forEach((raw, side) => {
    const glsl = raw.replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(glsl, /\$\{|undefined|NaN/);
    for (const [open, close] of ['{}', '()', '[]']) assert.equal(glsl.split(open).length, glsl.split(close).length, `${open}${close} are balanced`);
    for (const [, chunk] of glsl.matchAll(/#include <(\w+)>/g)) assert.ok(new RegExp(`\\b${chunk}:`).test(three), `three.js has the chunk ${chunk}`);
    assert.equal((glsl.match(/#if/g) || []).length, (glsl.match(/#endif/g) || []).length);
    for (const [, rest] of glsl.matchAll(/\bpow\((.{0,4})/g)) assert.equal(rest, 'max(', 'pow never sees a negative number');
    for (const [, a, b] of glsl.matchAll(/smoothstep\((-?[\d.]+), (-?[\d.]+),/g)) assert.ok(+a < +b, `smoothstep(${a}, ${b}) goes up`);
    for (const [, list] of glsl.matchAll(/\buniform \w+ ([^;]+);/g)) for (const n of list.split(',')) declared.add(n.trim());
    for (const [, list] of glsl.matchAll(/\bvarying \w+ ([^;]+);/g)) for (const n of list.split(',')) varyings[side].add(n.trim());
  });
  for (const n of declared) assert.ok(n in m.uniforms, `${n} has a value`);
  for (const n of Object.keys(m.uniforms)) assert.ok(declared.has(n) || n.startsWith('fog') || n === 'uMap', `${n} is used`);
  assert.deepEqual([...varyings[0]].sort(), [...varyings[1]].sort());
  if (m.fog) for (const n of ['fogColor', 'fogNear', 'fogFar', 'fogDensity']) assert.ok(n in m.uniforms, n);
  if (m.blending === T.AdditiveBlending) assert.deepEqual([m.transparent, m.depthWrite], [true, false]);
  const seen = freed(m); m.dispose(); assert.equal(seen.size, 1);
});

test('water options reach the uniforms; a bad sun direction is repaired', () => {
  const u = V.createWaterShader(T, { deepColor: 0x112233, reflectionStrength: 0.7, foamStrength: 0.1, waveAmp: 0.2, waveFreq: 2, opacity: 1 });
  assert.equal(u.uniforms.uDeep.value.getHex(), 0x112233); assert.equal(u.transparent, false);
  assert.deepEqual([u.uniforms.uReflection.value, u.uniforms.uFoam.value, u.uniforms.uWaveAmp.value, u.uniforms.uWaveFreq.value], [0.7, 0.1, 0.2, 2]);
  for (const n of ['uTime', 'uWaveAmp', 'uSunDir', 'uDeep', 'uShallow', 'uSky', 'uSun', 'uReflection', 'uFoam', 'uNight']) assert.ok(n in u.uniforms, n);
  near(u.uniforms.uSunDir.value.length(), 1); near(V.createWaterShader(T, { sunDir: [0, 0, 0] }).uniforms.uSunDir.value.y, 1);
  near(V.createWaterShader(T, { sunDir: new T.Vector3(0, 0, 5) }).uniforms.uSunDir.value.z, 1);
  assert.equal(V.createWaterShader(T, { opacity: 1, radius: 2 }).transparent, true);
});

test('foliage works for one mesh and for many instances', () => {
  const m = V.createWindFoliageShader(T, { sway: 0.3, speed: 2, tipColor: 0xff0000 });
  assert.match(m.vertexShader, /#ifdef USE_INSTANCING\s+place = modelMatrix \* instanceMatrix;/);
  assert.deepEqual([m.uniforms.uSway.value, m.uniforms.uSpeed.value, m.uniforms.uTip.value.getHex()], [0.3, 2, 0xff0000]);
  const many = new T.InstancedMesh(new T.ConeGeometry(0.2, 1, 5, 4), m, 3); assert.equal(many.material, m); many.dispose();
});

test('shaft and halo: shape, map switch, drawn after the water, clean dispose', () => {
  const shaft = V.createVolumetricShaft(T, tex, { height: 5 }), halo = V.createBloomHalo(T, tex, { size: 3, color: 0x00ff00, opacity: 0.4 }), p = shaft.geometry.parameters;
  assert.deepEqual([p.radiusTop, p.radiusBottom, p.height, p.radialSegments, p.openEnded], [0.6, 2.6, 5, 18, true]);
  assert.equal(shaft.material.side, T.DoubleSide); assert.equal(halo.geometry.parameters.width, 3);
  assert.deepEqual([halo.material.uniforms.uColor.value.getHex(), halo.material.uniforms.uOpacity.value], [0x00ff00, 0.4]);
  for (const m of [shaft, halo]) {
    assert.ok('HAS_MAP' in m.material.defines); assert.ok(m.renderOrder > 0);
    const seen = freed(m.geometry, m.material, tex); m.dispose(); assert.equal(seen.size, 2); assert.equal(seen.has(tex), false);
  }
  assert.ok(!('HAS_MAP' in V.createBloomHalo(T, null).material.defines));
});

test('fireflies stay in their box, stop for reduced motion and change colour', () => {
  const f = V.createFireflyField(T, { count: 30, bounds: [4, 2, 6], center: [1, 2, 3] }), g = f.points.geometry, p = g.attributes.position, u = f.points.material.uniforms;
  assert.equal(p.count, 30); assert.ok(g.boundingSphere.radius > 0);
  for (let i = 0; i < 30; i++) assert.ok(Math.abs(p.getX(i) - 1) <= 2 && Math.abs(p.getY(i) - 2) <= 1 && Math.abs(p.getZ(i) - 3) <= 3);
  const before = p.array.slice(), version = p.version;
  for (let i = 1; i <= 60; i++) f.update(1 / 60, i / 60, false);
  near(u.uTime.value, 1, 1e-9); near(u.uTwinkle.value, 1, 1e-9);
  assert.deepEqual(p.array, before); assert.equal(p.version, version, 'the shader does the moving');
  f.update(1 / 60, 1.1, true); assert.ok(u.uPace.value < 1 && u.uPace.value > 0.9, 'eases, does not jump');
  for (let i = 0; i < 400; i++) f.update(1 / 60, 2, true);
  const still = u.uTime.value; f.update(1 / 60, 3, true); near(u.uTime.value, still, 1e-4);
  const calm = V.createFireflyField(T); calm.update(1 / 60, 0.1, true); assert.equal(calm.points.material.uniforms.uTime.value, 0);
  f.update(NaN, NaN); f.update(-1, 1); assert.ok(Number.isFinite(u.uTime.value) && Number.isFinite(u.uTwinkle.value));
  const own = u.uColorA.value; f.setColors(0xff0000, new T.Color(0x0000ff));
  assert.equal(u.uColorA.value, own); assert.equal(own.getHex(), 0xff0000); assert.equal(u.uColorB.value.getHex(), 0x0000ff);
  f.setColors(undefined, 0x00ff00); assert.equal(own.getHex(), 0xff0000);
  const seen = freed(g, f.points.material); f.dispose(); assert.equal(seen.size, 2);
  V.createFireflyField(T, { count: 0 }).dispose();
});

const camera = () => { const c = new T.PerspectiveCamera(40, 1, 0.1, 50); c.position.set(0, 2, 10); return c; };
const still = { reducedMotion: true };

test('camera glides to its target at the same pace at every frame rate', () => {
  const run = (fps, seconds) => { const c = camera(), r = V.createDampedCameraRig(c, still); r.setTarget(new T.Vector3(4, 3, 6), [0, 1, 0]); for (let i = 0; i < fps * seconds; i++) r.update(1 / fps, i / fps); return c; };
  const slow = run(20, 0.5), fast = run(120, 0.5);
  assert.ok(slow.position.x > 1 && slow.position.x < 4); near(slow.position.x, fast.position.x, 1e-6);
  const done = run(60, 5); near(done.position.distanceTo(new T.Vector3(4, 3, 6)), 0, 1e-4);
  const ahead = new T.Vector3(0, 0, -1).applyQuaternion(done.quaternion), wish = new T.Vector3(-4, -2, -6).normalize(); near(ahead.distanceTo(wish), 0, 1e-4);
});

test('camera snap, copied targets and odd frames', () => {
  const c = camera(), r = V.createDampedCameraRig(c, still), goal = new T.Vector3(1, 1, 1);
  r.update(1 / 60, 0); near(c.position.z, 10, 1e-9); near(new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion).z, -1, 1e-6); // no jump before a target
  r.setTarget(goal, { x: 0, y: 1, z: 0 }); goal.set(9, 9, 9); r.snap(); near(c.position.x, 1); near(c.position.z, 1);
  r.update(0, 1); r.update(NaN, NaN); r.update(5, 6); r.setTarget(null, [0, 0, 0]); r.update(1 / 60, 7);
  for (const v of [c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.w]) assert.ok(Number.isFinite(v)); near(c.position.x, 1, 1e-9);
});

test('camera breathing and push: small, temporary, and off for reduced motion', () => {
  const c = camera(), r = V.createDampedCameraRig(c); r.setTarget([0, 2, 10], [0, 1, 0]); let far = 0;
  for (let i = 0; i < 3000; i++) { r.update(1 / 60, i / 60); far = Math.max(far, Math.abs(c.position.x)); assert.ok(Math.abs(c.position.y - 2) <= 0.08 + 1e-9); }
  assert.ok(far > 0.05 && far <= 0.14 + 1e-9, String(far));
  const p = camera(), k = V.createDampedCameraRig(p, { swayX: 0, swayY: 0 }); k.setTarget([0, 2, 10], [0, 1, 0]); k.impulse(0.5, 0, 0); let peak = 0;
  for (let i = 0; i < 240; i++) { k.update(1 / 240, i / 240); peak = Math.max(peak, p.position.x); assert.ok(p.position.x >= 0); }
  near(peak, 0.5, 0.01); near(p.position.x, 0, 0.001);
  const q = camera(), s = V.createDampedCameraRig(q, still); s.setTarget([0, 2, 10], [0, 1, 0]); s.impulse(1, 1, 1); s.update(1 / 60, 3); near(q.position.distanceTo(new T.Vector3(0, 2, 10)), 0, 1e-9);
  const top = camera(), over = V.createDampedCameraRig(top); over.setTarget([0, 5, 0], [0, 0, 0]); over.snap(); assert.ok(Number.isFinite(top.quaternion.x)); // straight down
});

test('nothing is created inside the frame functions', () => {
  const rig = V.createDampedCameraRig(camera()), flies = V.createFireflyField(T);
  const aim = /function aim\(\) \{[\s\S]*?\n  \}/.exec(code)[0], settle = /function settle\([\s\S]*?\n  \}/.exec(code)[0];
  for (const f of [rig.update, rig.impulse, flies.update, aim, settle]) assert.doesNotMatch(String(f), /\bnew\b|\.clone\(|=>|\[\s*[\w'"]+\s*,/);
});
