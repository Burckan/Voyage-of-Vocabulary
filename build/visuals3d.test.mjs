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
const CANVAS_MAPS = ['stone', 'wood', 'brass', 'sail', 'marble', 'contactShadow', 'godRay', 'bloomHalo'];
const TILES = CANVAS_MAPS.slice(0, 5);
const PBR_MAPS = TILES.flatMap(k => [`${k}Normal`, `${k}Rough`]);
const MAPS = [...CANVAS_MAPS, ...PBR_MAPS];

test('every Three.js name in the module exists in our small three.js', () => {
  const used = new Set([...code.matchAll(/\bT\.([A-Za-z_]\w*)/g)].map(m => m[1]));
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/three\.js'/g)) for (const n of m[1].split(',')) used.add(n.trim().split(/\s+as\s+/)[0]);
  assert.ok(used.size > 20);
  for (const name of used) assert.ok(name in T, `three.js does not export ${name}`);
  assert.equal(Object.keys(T).length, 55);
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

test('without a canvas canvas-painted maps are null while DataTexture PBR maps still build and dispose', () => {
  const check = () => {
    const s = V.createSurfaceTextures(T);
    for (const k of CANVAS_MAPS) assert.equal(s[k], null, k);
    for (const k of PBR_MAPS) {
      const dt = s[k];
      assert.ok(dt && dt.isDataTexture, `${k} builds without DOM canvas`);
      assert.equal(dt.colorSpace, T.LinearSRGBColorSpace, `${k} linear`);
      assert.equal(dt.wrapS, T.RepeatWrapping, `${k} wrapS`);
      assert.equal(dt.wrapT, T.RepeatWrapping, `${k} wrapT`);
      assert.equal(dt.magFilter, T.LinearFilter, `${k} magFilter`);
      assert.equal(dt.minFilter, T.LinearFilter, `${k} minFilter`);
      assert.equal(dt.flipY, true, `${k} aligns with canvas albedo`);
    }
    const built = PBR_MAPS.map(k => s[k]), seen = freed(...built);
    s.dispose(); s.dispose();
    assert.equal(seen.size, PBR_MAPS.length);
    for (const k of PBR_MAPS) assert.equal(s[k], null, `${k} cleared after dispose`);
  };
  check();
  withCanvas(check, false);
});

test('maps: tiling, colour space, one painting each, clean dispose', () => withCanvas(() => {
  const s = V.createSurfaceTextures(T);
  assert.deepEqual(Object.keys(s).filter(k => k !== 'dispose'), MAPS);
  for (const k of CANVAS_MAPS) {
    const tex = s[k], tile = TILES.includes(k);
    assert.ok(tex.isTexture, k); assert.equal(s[k], tex, `${k} is painted once`);
    assert.equal(tex.wrapS === T.RepeatWrapping && tex.wrapT === T.RepeatWrapping, tile, `${k} wrap`);
    if (tile) assert.equal(tex.colorSpace, T.SRGBColorSpace, k);
  }
  for (const k of PBR_MAPS) {
    const tex = s[k];
    assert.ok(tex.isDataTexture, k); assert.equal(s[k], tex, `${k} is generated once`);
    assert.equal(tex.wrapS, T.RepeatWrapping); assert.equal(tex.wrapT, T.RepeatWrapping);
    assert.equal(tex.colorSpace, T.LinearSRGBColorSpace);
  }
  const all = MAPS.map(k => s[k]), seen = freed(...all);
  s.dispose();
  assert.equal(seen.size, MAPS.length); assert.equal(s.wood, null); assert.equal(s.woodNormal, null);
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
const mockRenderer = () => {
  let target = null;
  const calls = [];
  return {
    toneMapping: T.ACESFilmicToneMapping,
    toneMappingExposure: 1.08,
    outputColorSpace: T.SRGBColorSpace,
    shadowMap: { enabled: true, type: T.PCFShadowMap, autoUpdate: true },
    xr: { enabled: false },
    domElement: { width: 640, height: 360 },
    calls,
    getContext: () => null,
    getDrawingBufferSize: v => v.set(640, 360),
    getRenderTarget: () => target,
    setRenderTarget: rt => { target = rt; calls.push(['setRenderTarget', rt]); },
    clear: () => calls.push(['clear']),
    render: (sc, cam) => calls.push(['render', sc, cam, target]),
  };
};
const SHADERS = {
  water: () => V.createWaterShader(T), pool: () => V.createWaterShader(T, { radius: 3 }), foliage: () => V.createWindFoliageShader(T),
  shaft: () => V.createVolumetricShaft(T, tex).material, 'shaft without a map': () => V.createVolumetricShaft(T, null).material,
  halo: () => V.createBloomHalo(T, tex).material, 'halo without a map': () => V.createBloomHalo(T, null).material, fireflies: () => V.createFireflyField(T).points.material,
  planarReflection: () => { const p = V.createPlanarReflection(T); p.renderTarget.dispose(); return p.mesh.material; },
  'planarReflection pool': () => { const p = V.createPlanarReflection(T, { radius: 4 }); p.renderTarget.dispose(); return p.mesh.material; },
  postPipeline: () => { const p = V.createPostPipeline(T, mockRenderer(), new T.Scene(), camera()); p.renderTarget.dispose(); return p.material; },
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
  const refl = V.createPlanarReflection(T), post = V.createPostPipeline(T, mockRenderer(), new T.Scene(), camera());
  const aim = /function aim\(\) \{[\s\S]*?\n  \}/.exec(code)[0], settle = /function settle\([\s\S]*?\n  \}/.exec(code)[0];
  for (const f of [rig.update, rig.impulse, flies.update, refl.render, refl.update, post.render, aim, settle]) {
    assert.doesNotMatch(String(f), /\bnew\b|\.clone\(|=>|\[\s*[\w'"]+\s*,/);
  }
  flies.dispose(); refl.dispose(); post.dispose();
});

test('noise2 and fbm2: deterministic, bounded in [0, 1], smooth, works on negatives and odd inputs', () => {
  let loN = 1, hiN = 0, loF = 1, hiF = 0;
  for (let i = -30; i <= 30; i++) for (let j = -20; j <= 20; j += 3) {
    const x = i * 0.37, y = j * 0.41;
    const n = V.noise2(x, y), f = V.fbm2(x, y, 4);
    assert.ok(n >= 0 && n <= 1, `noise2 out of range: ${n}`);
    assert.ok(f >= 0 && f <= 1, `fbm2 out of range: ${f}`);
    assert.equal(n, V.noise2(x, y), 'noise2 deterministic');
    assert.equal(f, V.fbm2(x, y, 4), 'fbm2 deterministic');
    loN = Math.min(loN, n); hiN = Math.max(hiN, n);
    loF = Math.min(loF, f); hiF = Math.max(hiF, f);
  }
  assert.ok(hiN - loN > 0.7, 'noise2 spans range');
  assert.ok(hiF - loF > 0.35, 'fbm2 spans range');
  // Continuity check: nearby points have small delta
  assert.ok(Math.abs(V.noise2(2.5, -1.3) - V.noise2(2.501, -1.3)) < 0.01);
  assert.equal(V.fbm2(1.2, 3.4, 1), V.noise2(1.2, 3.4));
  assert.equal(V.noise2(NaN, 0), 0.5);
  assert.equal(V.fbm2(Infinity, -2, 4), 0.5);
});

test('normal and roughness maps: valid tangent normals, grayscale roughness, realistic spread', () => {
  const s = V.createSurfaceTextures(T);
  const means = {};
  for (const kind of TILES) {
    const nTex = s[`${kind}Normal`], rTex = s[`${kind}Rough`];
    const nd = nTex.image.data, rd = rTex.image.data;
    assert.equal(nTex.image.width, 256); assert.equal(nTex.image.height, 256);
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255;
    for (let i = 0; i < nd.length; i += 4) {
      minR = Math.min(minR, nd[i]); maxR = Math.max(maxR, nd[i]);
      minG = Math.min(minG, nd[i + 1]); maxG = Math.max(maxG, nd[i + 1]);
      minB = Math.min(minB, nd[i + 2]);
      assert.equal(nd[i + 3], 255);
    }
    assert.ok(minB >= 128, `${kind}Normal tangent Z always faces outward (${minB})`);
    assert.ok(Math.max(maxR - minR, maxG - minG) > 35, `${kind}Normal has crisp relief`);

    let lo = 255, hi = 0, sum = 0;
    for (let i = 0; i < rd.length; i += 4) {
      assert.equal(rd[i], rd[i + 1], `${kind}Rough grayscale`);
      assert.equal(rd[i], rd[i + 2], `${kind}Rough grayscale`);
      assert.equal(rd[i + 3], 255);
      lo = Math.min(lo, rd[i]); hi = Math.max(hi, rd[i]); sum += rd[i];
    }
    assert.ok(hi - lo > 25, `${kind}Rough is not flat (${lo}..${hi})`);
    means[kind] = sum / (rd.length / 4);
  }
  assert.ok(means.marble < means.stone && means.brass < means.sail, `glossy < matte (${JSON.stringify(means)})`);
  s.dispose();
});

test('createPbrMaterial configures MeshStandardMaterial per kind with overrides', () => withCanvas(() => {
  const s = V.createSurfaceTextures(T);
  for (const kind of TILES) {
    const m = V.createPbrMaterial(T, s, kind);
    assert.equal(m.isMeshStandardMaterial, true, kind);
    assert.equal(m.map, s[kind], kind);
    assert.equal(m.normalMap, s[`${kind}Normal`], kind);
    assert.equal(m.roughnessMap, s[`${kind}Rough`], kind);
    assert.ok(m.normalScale.x > 0 && m.normalScale.y > 0, kind);
    m.dispose();
  }
  const brass = V.createPbrMaterial(T, s, 'brass');
  const sail = V.createPbrMaterial(T, s, 'sail');
  assert.ok(brass.metalness > 0.7 && sail.metalness < 0.1);
  brass.dispose(); sail.dispose();

  const custom = V.createPbrMaterial(T, s, 'stone', {
    color: 0x224466, vertexColors: true, side: T.DoubleSide, emissive: 0x331100, emissiveIntensity: 0.4,
    transparent: true, opacity: 0.75, normalScale: [1.2, 0.8], roughness: 0.65, metalness: 0.25, envMapIntensity: 1.5,
  });
  assert.equal(custom.color.getHex(), 0x224466);
  assert.equal(custom.vertexColors, true);
  assert.equal(custom.side, T.DoubleSide);
  assert.equal(custom.emissive.getHex(), 0x331100);
  assert.equal(custom.emissiveIntensity, 0.4);
  assert.equal(custom.transparent, true);
  assert.equal(custom.opacity, 0.75);
  near(custom.normalScale.x, 1.2); near(custom.normalScale.y, 0.8);
  assert.equal(custom.roughness, 0.65); assert.equal(custom.metalness, 0.25); assert.equal(custom.envMapIntensity, 1.5);
  custom.dispose();

  // Works safely with null textures and unknown kind
  const bare = V.createPbrMaterial(T, null, 'unknown');
  assert.equal(bare.map, null); assert.equal(bare.normalMap, null); assert.ok(bare.roughness > 0.5 && bare.roughness < 1);
  bare.dispose();
  s.dispose();
}));

test('createHdriSky builds equirectangular DataTexture for all 6 presets, falls back without WebGL and disposes cleanly', () => {
  const scene = new T.Scene();
  const hdri = V.createHdriSky(T, mockRenderer(), { preset: 'day', scene, applyBackground: true });
  assert.ok(hdri.skyTexture && hdri.skyTexture.isDataTexture);
  assert.equal(hdri.skyTexture.image.width, 256); assert.equal(hdri.skyTexture.image.height, 128);
  assert.equal(hdri.skyTexture.mapping, T.EquirectangularReflectionMapping);
  assert.equal(hdri.skyTexture.colorSpace, T.SRGBColorSpace);
  assert.equal(hdri.skyTexture.wrapS, T.RepeatWrapping); assert.equal(hdri.skyTexture.wrapT, T.ClampToEdgeWrapping);
  assert.equal(hdri.envMap, hdri.skyTexture, 'Node mock without WebGL falls back to equirectangular DataTexture');
  assert.equal(scene.environment, hdri.envMap);
  assert.equal(scene.background, hdri.skyTexture);

  const presets = ['sunset', 'storm', 'night', 'crypt', 'boss', 'day'];
  const means = {};
  for (const name of presets) {
    const prev = hdri.skyTexture, seen = freed(prev);
    hdri.setPreset(name);
    assert.equal(seen.size, 1, `previous sky texture disposed on setPreset(${name})`);
    assert.equal(hdri.preset, name);
    assert.equal(scene.environment, hdri.envMap);
    assert.equal(scene.background, hdri.skyTexture);
    const d = hdri.skyTexture.image.data;
    let sumR = 0, sumB = 0;
    for (let i = 0; i < d.length; i += 4) { sumR += d[i]; sumB += d[i + 2]; assert.equal(d[i + 3], 255); }
    means[name] = { r: sumR / (d.length / 4), b: sumB / (d.length / 4) };
  }
  assert.ok(means.day.b > means.night.b * 2, 'day is brighter than night');
  assert.ok(means.boss.r > means.boss.b * 1.5, 'boss preset has red glow');
  assert.ok(means.sunset.r > means.night.r * 2, 'sunset is warmer than night');

  const last = hdri.skyTexture, seen = freed(last);
  hdri.dispose(); hdri.dispose();
  assert.equal(seen.size, 1);
  assert.equal(scene.environment, null);
  assert.equal(scene.background, null);
  assert.equal(hdri.envMap, null);

  // applyBackground: false leaves scene.background untouched
  const s2 = new T.Scene();
  s2.background = new T.Color(0x112233);
  const h2 = V.createHdriSky(T, null, { preset: 'crypt', scene: s2, applyBackground: false });
  assert.equal(s2.environment, h2.envMap);
  assert.equal(s2.background.getHex(), 0x112233);
  h2.dispose();
  assert.equal(s2.environment, null);
  assert.equal(s2.background.getHex(), 0x112233);
});

test('createSubsurfaceMaterial injects valid SSS uniforms and fragment hook', () => {
  const mat = V.createSubsurfaceMaterial(T, {
    color: 0xffeacc, sssColor: 0xffaa44, thickness: 0.72, power: 2.8,
    lightDir: [0, 3, -4], side: T.DoubleSide, transparent: true, opacity: 0.9,
  });
  assert.equal(mat.isMeshStandardMaterial, true);
  assert.equal(mat.side, T.DoubleSide);
  assert.equal(mat.transparent, true);
  assert.equal(mat.opacity, 0.9);
  const u = mat.userData.sssUniforms;
  assert.ok(u && u.uSssColor && u.uSssLightDir && u.uSssThickness && u.uSssPower);
  assert.equal(u.uSssColor.value.getHex(), 0xffaa44);
  near(u.uSssLightDir.value.length(), 1);
  near(u.uSssLightDir.value.y, 0.6); near(u.uSssLightDir.value.z, -0.8);
  assert.equal(u.uSssThickness.value, 0.72);
  assert.equal(u.uSssPower.value, 2.8);

  // Simulate Three.js onBeforeCompile hook
  const fakeShader = { uniforms: {}, fragmentShader: '#include <common>\nvoid main() {\n#include <opaque_fragment>\n}' };
  mat.onBeforeCompile(fakeShader);
  assert.equal(fakeShader.uniforms.uSssColor, u.uSssColor);
  assert.equal(fakeShader.uniforms.uSssThickness, u.uSssThickness);
  assert.match(fakeShader.fragmentShader, /uniform vec3 uSssColor;/);
  assert.match(fakeShader.fragmentShader, /outgoingLight \+= uSssColor/);
  assert.match(fakeShader.fragmentShader, /pow\(max\(/);
  assert.match(fakeShader.fragmentShader, /#include <opaque_fragment>/);

  // Bad lightDir repaired; side: null omitted (keeps default FrontSide)
  const fallback = V.createSubsurfaceMaterial(T, { lightDir: [0, 0, 0] });
  near(fallback.userData.sssUniforms.uSssLightDir.value.y, 1);
  assert.equal(fallback.side, 0);
  mat.dispose(); fallback.dispose();
});

test('createPlanarReflection mirrors camera, hides meshes cleanly, updates uniforms and disposes', () => {
  const scene = new T.Scene();
  const extra = new T.Object3D();
  extra.visible = true;
  const alreadyHidden = new T.Object3D();
  alreadyHidden.visible = false;
  scene.add(extra, alreadyHidden);

  const refl = V.createPlanarReflection(T, { size: 20, resolution: 128, planeY: 1.5, tint: 0x2288aa, reflectivity: 0.6, ripple: 0.02, opacity: 0.85, radius: 9 });
  scene.add(refl.mesh);
  near(refl.mesh.rotation.x, -Math.PI / 2);
  near(refl.mesh.position.y, 1.5);
  assert.equal(refl.mesh.renderOrder, -1);
  assert.equal(refl.renderTarget.width, 128); assert.equal(refl.renderTarget.height, 128);

  const r = mockRenderer();
  const cam = new T.PerspectiveCamera(45, 1.6, 0.1, 200);
  cam.position.set(2, 5.5, 10);
  cam.lookAt(0, 1.5, 0);
  cam.updateMatrixWorld(true);

  let visDuringRender = null;
  const origRender = r.render;
  r.render = (sc, mirrorCam) => {
    visDuringRender = { self: refl.mesh.visible, extra: extra.visible, hidden: alreadyHidden.visible, shadowAuto: r.shadowMap.autoUpdate };
    // Verify mirrored camera position across planeY = 1.5: 2 * 1.5 - 5.5 = -2.5
    near(mirrorCam.position.x, 2, 1e-6);
    near(mirrorCam.position.y, -2.5, 1e-6);
    near(mirrorCam.position.z, 10, 1e-6);
    origRender(sc, mirrorCam);
  };

  refl.render(r, scene, cam, { hide: [extra, alreadyHidden] });
  assert.deepEqual(visDuringRender, { self: false, extra: false, hidden: false, shadowAuto: false });
  assert.equal(refl.mesh.visible, true, 'mesh visibility restored');
  assert.equal(extra.visible, true, 'hidden object visibility restored');
  assert.equal(alreadyHidden.visible, false, 'previously hidden object stays hidden');
  assert.equal(r.shadowMap.autoUpdate, true, 'shadowMap.autoUpdate restored');
  assert.equal(r.getRenderTarget(), null, 'render target restored');

  // Camera below planeY skips reflection pass
  const countBefore = r.calls.length;
  cam.position.set(0, 0.5, 10); cam.updateMatrixWorld(true);
  refl.render(r, scene, cam);
  assert.equal(r.calls.length, countBefore);

  // Setters and update (reducedMotion freezes ripple time)
  refl.setTint(0x114466); assert.equal(refl.mesh.material.uniforms.uTint.value.getHex(), 0x114466);
  refl.setReflectivity(0.8); assert.equal(refl.mesh.material.uniforms.uReflectivity.value, 0.8);
  refl.setRipple(0.03); assert.equal(refl.mesh.material.uniforms.uRipple.value, 0.03);
  refl.update(4.5, false); assert.equal(refl.mesh.material.uniforms.uTime.value, 4.5);
  refl.update(9.0, true); assert.equal(refl.mesh.material.uniforms.uTime.value, 4.5, 'reducedMotion freezes time');

  const seen = freed(refl.mesh.geometry, refl.mesh.material, refl.renderTarget);
  refl.dispose(); refl.dispose();
  assert.equal(seen.size, 3);
  assert.equal(refl.mesh.parent, null);
});

test('createPostPipeline renders offscreen + post pass, clamps motion blur on reducedMotion, presets, resize and dispose', () => {
  const r = mockRenderer(), sc = new T.Scene(), cam = camera();
  const post = V.createPostPipeline(T, r, sc, cam, { preset: 'maritime', bloomStrength: 0.3, vignette: 0.25 });
  assert.equal(post.renderTarget.width, 640); assert.equal(post.renderTarget.height, 360);
  assert.equal(post.renderTarget.texture.type, T.UnsignedByteType, 'falls back to UnsignedByteType without WebGL ext');

  post.render(1 / 60, { motionBlur: 0.65, blurDir: [0.5, -0.25], bloomStrength: 0.42 });
  const renderCalls = r.calls.filter(c => c[0] === 'render');
  assert.equal(renderCalls.length, 2, 'scene pass + fullscreen post pass');
  assert.equal(renderCalls[0][1], sc); assert.equal(renderCalls[0][3], post.renderTarget);
  assert.equal(renderCalls[1][3], null);
  assert.equal(r.getRenderTarget(), null);
  near(post.material.uniforms.uMotionBlur.value, 0.65);
  near(post.material.uniforms.uBlurDir.value.x, 0.5); near(post.material.uniforms.uBlurDir.value.y, -0.25);
  near(post.material.uniforms.uBloomStrength.value, 0.42);
  near(post.material.uniforms.uExposure.value, 1.08);

  // reducedMotion strictly clamps uMotionBlur to 0
  post.setReducedMotion(true);
  post.render(1 / 60, { motionBlur: 0.9, blurDir: [1, 0] });
  assert.equal(post.material.uniforms.uMotionBlur.value, 0);

  // All 5 presets switch cleanly
  for (const name of ['sunset', 'storm', 'crypt', 'boss', 'maritime']) {
    post.setPreset(name);
    assert.ok(post.material.uniforms.uContrast.value >= 1.0);
  }

  // Resize scales by dpr and updates uTexelSize
  post.resize(500, 250, 2);
  assert.equal(post.renderTarget.width, 1000); assert.equal(post.renderTarget.height, 500);
  near(post.material.uniforms.uTexelSize.value.x, 1 / 1000);
  near(post.material.uniforms.uTexelSize.value.y, 1 / 500);

  // HalfFloatType chosen when WebGL2 float color buffer extension is available
  const rFloat = mockRenderer();
  rFloat.getContext = () => ({ getExtension: ext => (ext === 'EXT_color_buffer_float' ? {} : null) });
  const postHdr = V.createPostPipeline(T, rFloat, sc, cam, { reducedMotion: true });
  assert.equal(postHdr.renderTarget.texture.type, T.HalfFloatType);
  postHdr.render(1 / 60, { motionBlur: 1.0 });
  assert.equal(postHdr.material.uniforms.uMotionBlur.value, 0);
  postHdr.dispose();

  const seen = freed(post.renderTarget, post.material);
  post.dispose(); post.dispose();
  assert.equal(seen.size, 2);
});
