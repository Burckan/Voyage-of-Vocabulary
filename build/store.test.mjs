import test from 'node:test';
import assert from 'node:assert/strict';
const box = new Map(); let full = false;
globalThis.localStorage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); box.set(k, v); }, removeItem: k => box.delete(k) };
const a = await import('../js/store.js?a'), b = await import('../js/store.js?b');

test('two open pages do not erase each other\'s lanterns', () => {
  a.save.words['education-1'] = { met: 'x', lit: 'x', box: 1, due: 'y' }; assert.ok(a.keep());
  b.save.words['health-2'] = { met: 'z', box: 0 }; b.save.here = 'health'; assert.ok(b.keep());
  const now = JSON.parse(box.get('voyage-of-vocabulary')); assert.deepEqual(Object.keys(now.words).sort(), ['education-1', 'health-2']); assert.equal(now.here, 'health');
  a.refresh(); assert.ok(a.save.words['health-2']);
  a.save.words['education-1'].box = 2; a.keep(); b.save.here = 'media'; b.keep(); assert.equal(JSON.parse(box.get('voyage-of-vocabulary')).words['education-1'].box, 2); // the newer step wins over an old copy
});
test('a full store is reported and nothing is lost in memory', () => { full = true; a.save.words['work-1'] = { met: 'x' }; assert.equal(a.keep(), false); full = false; assert.ok(a.keep()); assert.ok(JSON.parse(box.get('voyage-of-vocabulary')).words['work-1']); });
