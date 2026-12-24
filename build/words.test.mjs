import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ITEMS, byId } from '../js/words.js';
import { clean, fill } from '../js/rules.js';

const each = (what, check) => test(what, () => { const bad = ITEMS.filter(i => !check(i)).map(i => `${i.id} ${i.p}`); assert.deepEqual(bad, []); });

test('eight islands with twenty phrases, every id once', () => {
  assert.equal(ISLANDS.length, 8);
  for (const i of ISLANDS) assert.equal(i.items.length, 20, i.id);
  assert.equal(byId.size, 160);
  assert.equal(ITEMS[0].id, 'education-1');
});
each('every field is there', i => i.p && i.tr && i.def && i.s && i.h && i.d.length === 2 && i.f.length === 2);
each('both sentences have exactly one gap', i => [i.s, i.h].every(s => s.split('___').length === 2));
each('the two sentences are different', i => clean(fill(i.s, i.p)) !== clean(fill(i.h, i.p)));
each('no option appears twice at a gate', i => new Set([i.p, ...i.d].map(clean)).size === 3 && new Set([i.p, ...i.f].map(clean)).size === 3);
each('a wrong option never counts as right when it is typed', i => ![...i.f, ...i.d].some(w => [i.p, ...(i.ok || [])].map(clean).includes(clean(w))));
each('the meaning does not give the phrase away', i => !clean(i.def).includes(clean(i.p)));
each('no sentence repeats its own answer', i => ![i.s, i.h].some(s => clean(s).includes(clean(i.p))));
each('options fit on a sail', i => [i.p, ...i.d, ...i.f].every(o => o.length <= 40));
each('no Turkish capital I and no straight quotes in the English parts', i => ![i.p, i.def, i.s, i.h, ...i.d, ...i.f, ...(i.ok || []), ...(i.also || [])].some(t => /[İı'"]/.test(t)));
each('sentences end like sentences', i => [i.s, i.h].every(s => /[.?!]$/.test(s)));
test('"a" or "an" before a gap fits all three options', () => {
  const bad = ITEMS.filter(i => { const m = i.s.match(/\b(an?) ___/i); return m && [i.p, ...i.d].some(o => /^[aeio]/i.test(o) !== (m[1].toLowerCase() === 'an')); }).map(i => `${i.id} ${i.s}`);
  assert.deepEqual(bad, []);
});
