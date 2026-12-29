import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISLANDS } from '../js/words.js';
import { BAND9_UPGRADES, upgradesForIsland, pickCodexQuiz } from '../js/content-extra.js';

const EXPECTED_ISLANDS = ['education', 'environment', 'technology', 'work', 'health', 'cities', 'travel', 'media'];
const ALLOWED_THREE = new Set([
  'WebGLRenderer', 'Scene', 'PerspectiveCamera', 'Group', 'Mesh', 'InstancedMesh', 'Points', 'Object3D',
  'BufferGeometry', 'BufferAttribute', 'Float32BufferAttribute', 'DynamicDrawUsage',
  'MeshLambertMaterial', 'MeshBasicMaterial', 'ShaderMaterial', 'Color', 'Vector3', 'Matrix4',
  'Quaternion', 'Euler', 'Fog', 'HemisphereLight', 'DirectionalLight', 'CanvasTexture',
  'CapsuleGeometry', 'SphereGeometry', 'CylinderGeometry', 'BoxGeometry', 'TorusGeometry',
  'IcosahedronGeometry', 'PlaneGeometry', 'ConeGeometry', 'AdditiveBlending', 'DoubleSide',
  'BackSide', 'PCFShadowMap', 'PCFSoftShadowMap', 'SRGBColorSpace', 'LinearSRGBColorSpace',
  'NoToneMapping', 'ACESFilmicToneMapping',
]);

test('32 Band 9 upgrade cards exist with 4 per each of the 8 islands', () => {
  assert.equal(BAND9_UPGRADES.length, 32);
  assert.deepEqual(ISLANDS.map(i => i.id), EXPECTED_ISLANDS);
  for (const id of EXPECTED_ISLANDS) {
    const list = BAND9_UPGRADES.filter(u => u.island === id);
    assert.equal(list.length, 4, `expected 4 upgrades for ${id}`);
  }
});

test('all card IDs are unique non-empty strings', () => {
  const ids = BAND9_UPGRADES.map(u => u.id);
  assert.ok(ids.every(id => typeof id === 'string' && id.trim().length > 0));
  assert.equal(new Set(ids).size, BAND9_UPGRADES.length);
});

test('every card has complete prose, highlighted phrase, and valid 3-option drill', () => {
  for (const u of BAND9_UPGRADES) {
    assert.ok(EXPECTED_ISLANDS.includes(u.island), `${u.id}: valid island`);
    for (const k of ['band6', 'band9', 'phrase', 'trap']) {
      assert.ok(typeof u[k] === 'string' && u[k].trim().length > 0, `${u.id}: non-empty ${k}`);
    }
    assert.ok(u.band9.toLowerCase().includes(u.phrase.toLowerCase()), `${u.id}: band9 contains phrase`);
    assert.ok(u.drill && typeof u.drill === 'object', `${u.id}: has drill`);
    assert.ok(typeof u.drill.prompt === 'string' && u.drill.prompt.includes('___'), `${u.id}: drill prompt has gap`);
    assert.ok(Array.isArray(u.drill.options) && u.drill.options.length === 3, `${u.id}: 3 drill options`);
    assert.ok(u.drill.options.every(o => typeof o === 'string' && o.trim().length > 0), `${u.id}: non-empty options`);
    assert.equal(new Set(u.drill.options.map(o => o.trim().toLowerCase())).size, 3, `${u.id}: distinct options`);
    assert.ok(Number.isInteger(u.drill.right) && u.drill.right >= 0 && u.drill.right <= 2, `${u.id}: right in 0..2`);
    assert.ok(typeof u.drill.note === 'string' && u.drill.note.trim().length > 0, `${u.id}: non-empty drill note`);
  }
});

test('zero Turkish İ/ı, zero straight quotes in prose, and zero raw HTML', () => {
  for (const u of BAND9_UPGRADES) {
    const prose = [u.band6, u.band9, u.phrase, u.trap, u.drill.prompt, ...u.drill.options, u.drill.note];
    for (const text of prose) {
      assert.equal(/[İı]/.test(text), false, `${u.id}: unexpected Turkish dotless/dotted I in "${text}"`);
      assert.equal(/['"]/.test(text), false, `${u.id}: straight quote in prose "${text}"`);
      assert.equal(/[<>]/.test(text), false, `${u.id}: raw HTML character in "${text}"`);
    }
  }
});

test('upgradesForIsland returns accurate non-mutating slices', () => {
  for (const id of EXPECTED_ISLANDS) {
    const res = upgradesForIsland(id);
    assert.equal(res.length, 4);
    assert.ok(res.every(u => u.island === id));
  }
  const all = upgradesForIsland('all');
  assert.equal(all.length, 32);
  assert.equal(upgradesForIsland().length, 32);
  assert.equal(upgradesForIsland(null).length, 32);
  assert.deepEqual(upgradesForIsland('unknown-island'), []);
  all.pop();
  assert.equal(BAND9_UPGRADES.length, 32);
});

test('pickCodexQuiz returns clean unique cards within requested bounds', () => {
  const edu4 = pickCodexQuiz('education');
  assert.equal(edu4.length, 4);
  assert.ok(edu4.every(u => u.island === 'education'));
  assert.equal(new Set(edu4.map(u => u.id)).size, 4);

  const edu2 = pickCodexQuiz('education', 2);
  assert.equal(edu2.length, 2);
  assert.equal(new Set(edu2.map(u => u.id)).size, 2);

  const clamped = pickCodexQuiz('media', 99);
  assert.equal(clamped.length, 4);

  const acrossAll = pickCodexQuiz('all', 6);
  assert.equal(acrossAll.length, 6);
  assert.equal(new Set(acrossAll.map(u => u.id)).size, 6);

  assert.deepEqual(pickCodexQuiz('education', 0), []);
  assert.deepEqual(pickCodexQuiz('nonexistent', 4), []);
});

test('source files obey constraints (no speechSynthesis, no external URLs, valid Three.js exports)', () => {
  for (const file of ['js/content-extra.js', 'js/shipyard3d.js']) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.equal(/speechSynthesis/.test(src), false, `${file}: must not reference speechSynthesis`);
    assert.equal(/https?:\/\//.test(src), false, `${file}: must not contain external URLs`);
    assert.equal(/[İı]/.test(src), false, `${file}: must not contain Turkish İ/ı`);
  }
  const shipyardSrc = readFileSync(new URL('../js/shipyard3d.js', import.meta.url), 'utf8');
  const usedThree = [...shipyardSrc.matchAll(/\bT\.([A-Z][A-Za-z0-9_]*)\b/g)].map(m => m[1]);
  assert.ok(usedThree.length > 0, 'shipyard3d.js uses Three.js exports');
  const invalid = [...new Set(usedThree)].filter(name => !ALLOWED_THREE.has(name));
  assert.deepEqual(invalid, [], `only bundled Three.js exports allowed, found: ${invalid.join(', ')}`);
});
