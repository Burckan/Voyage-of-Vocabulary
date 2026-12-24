import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ITEMS, byId } from '../js/words.js';
import { Voyage, Race, Later, checkTyped, clean, fill, firstLetters, settle, meet, newSave, pickPhrases, dueItems, litOn, question, addDays, dayOf, LIFEBUOYS } from '../js/rules.js';

const edu = ISLANDS[0], day = '2026-12-24';
const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const by = p => ITEMS.find(i => i.p === p);

test('typing: Turkish keyboard, capitals, quotes, hyphens and full stops do not matter', () => {
  assert.equal(checkTyped(by('distance learning'), ' DİSTANCE LEARNİNG. '), 'right');
  assert.equal(checkTyped(by('critical thinking'), 'crıtıcal thınkıng'), 'right');
  assert.equal(checkTyped(by('protect a source’s identity'), "protect a source's identity"), 'right');
  assert.equal(checkTyped(by('well-rounded'), 'Well rounded'), 'right');
  assert.equal(checkTyped(by('work-life balance'), 'work–life balance'), 'right');
});
test('typing: every phrase and every accepted answer is right, no wrong form is', () => {
  for (const i of ITEMS) {
    for (const a of [i.p, ...(i.ok || [])]) assert.equal(checkTyped(i, a), 'right', a);
    for (const w of i.f) assert.notEqual(checkTyped(i, w), 'right', w);
  }
});
test('typing: a synonym is not a mistake, a small slip is close, the rest is wrong', () => {
  assert.equal(checkTyped(by('resit an exam'), 'retake an exam'), 'other');
  assert.equal(checkTyped(by('a heavy workload'), 'heavy workload'), 'close');
  assert.equal(checkTyped(by('apply for a scholarship'), 'apply for a scolarship'), 'close');
  assert.equal(checkTyped(by('apply for a scholarship'), 'pay the fees'), 'wrong');
  assert.equal(checkTyped(by('recycle'), '  '), 'empty');
  assert.equal(firstLetters('apply for a scholarship'), 'a____ f__ a s__________');
});
test('a phrase that starts a sentence gets its capital', () => {
  assert.equal(fill('___ can prepare you.', 'vocational training'), 'Vocational training can prepare you.');
  assert.equal(fill('Do not throw them away; ___ them.', 'recycle'), 'Do not throw them away; recycle them.');
  assert.equal(clean('İSTANBUL'), 'istanbul');
});

test('review days: 1, 3, 7, 14, 30, then finished; a miss starts again tomorrow and keeps the lantern', () => {
  const s = newSave(); let d = day;
  for (const n of [1, 3, 7, 14, 30]) { const w = settle(s, 'education-1', 'clean', d); assert.equal(w.due, addDays(d, n)); d = w.due; }
  assert.equal(settle(s, 'education-1', 'clean', d).due, null);
  const w = settle(s, 'education-2', 'clean', day); settle(s, 'education-2', 'copied', addDays(day, 1));
  assert.deepEqual([w.lit, w.box, w.due], [day, 0, '2026-12-26']);
  assert.equal(settle(s, 'education-3', 'helped', day).lit, undefined);
});
test('typing a phrase early does not push its review away', () => {
  const s = newSave(); settle(s, 'education-1', 'clean', day); settle(s, 'education-1', 'clean', day);
  assert.deepEqual([s.words['education-1'].box, s.words['education-1'].due], [1, '2026-12-25']);
});
test('days cross months and years', () => { assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(dayOf(new Date(2027, 0, 5, 0, 10)), '2027-01-05'); });

test('phrases: new ones in order, due ones first but at most two, a finished island is never empty', () => {
  const s = newSave();
  assert.deepEqual(pickPhrases(s, edu.items, day).map(i => i.n), [1, 2, 3, 4, 5]);
  for (const n of [1, 2, 3]) settle(s, `education-${n}`, 'clean', '2026-12-20');
  meet(s, 'education-9', '2026-12-20');
  assert.deepEqual(pickPhrases(s, edu.items, day).map(i => i.n), [1, 2, 9, 4, 5]);
  for (const i of edu.items) settle(s, i.id, 'clean', day);
  assert.equal(litOn(s, edu), 20);
  assert.equal(pickPhrases(s, edu.items, day).length, 5);
  assert.equal(dueItems(s, ITEMS, addDays(day, 1)).length, 17); // the first three are already on their three-day review
});
test('phrases: with two dark ones left the voyage is short and still has something new', () => {
  const s = newSave(); edu.items.slice(0, 18).forEach(i => settle(s, i.id, 'clean', day));
  assert.deepEqual(pickPhrases(s, edu.items, day).map(i => i.n), [19, 20]);
});

test('a gate: the right option is there, never twice running in the same channel', () => {
  const rnd = seeded(7); let last = -1;
  for (let i = 0; i < 400; i++) { const q = question(ITEMS[i % 160], i % 2 ? 'form' : 'sentence', rnd, last); assert.equal(q.options[q.right], q.item.p); assert.notEqual(q.right, last); last = q.right; }
});
test('a voyage: new phrases pass two gates, sentence first', () => {
  const v = new Voyage(edu.items.slice(0, 5), newSave(), seeded(3)), order = [];
  while (!v.over) { const g = v.next(); order.push(g.kind[0] + g.item.n); v.answer(g.right); }
  assert.deepEqual(order, ['s1', 's2', 'f1', 's3', 'f2', 's4', 'f3', 's5', 'f4', 'f5']);
  assert.deepEqual([v.hull, v.clean, v.best, v.harbour.length, v.towed], [3, 10, 10, 5, false]);
});
test('a voyage: a miss costs a lifebuoy, comes back three gates later and repairs the hull', () => {
  const v = new Voyage(edu.items.slice(0, 5), newSave(), seeded(3));
  let g = v.next(); assert.equal(v.answer((g.right + 1) % 3).right, false); assert.equal(v.hull, 2);
  for (let i = 0; i < 2; i++) { g = v.next(); v.answer(g.right); }
  g = v.next(); assert.deepEqual([g.item.n, g.kind, g.tries], [1, 'sentence', 1]);
  assert.equal(v.answer(g.right).repaired, true); assert.equal(v.hull, 3);
});
test('a voyage: three misses and the boat is towed to the harbour with the phrases it has met', () => {
  const v = new Voyage(edu.items.slice(0, 5), newSave(), seeded(3));
  for (let i = 0; i < LIFEBUOYS; i++) { const g = v.next(); v.answer((g.right + 1) % 3); }
  assert.equal(v.towed, true); assert.equal(v.over, true); assert.equal(v.next(), null);
  assert.ok(v.harbour.length >= 1 && v.harbour.length <= 3);
});
test('a voyage always ends, however badly it is steered', () => {
  for (let s = 1; s < 200; s++) { const rnd = seeded(s), v = new Voyage(edu.items.slice(0, 1 + (s % 5)), newSave(), rnd); let n = 0; while (!v.over) { v.next(); v.answer(Math.floor(rnd() * 3)); assert.ok(++n < 60); } }
});

test('race: right answers move a boat, three in a row one leg more, a tie sails on', () => {
  const r = new Race(edu.items, ['Red', 'Blue'], seeded(5), 4);
  const kinds = [];
  for (let i = 0; i < 2; i++) { kinds.push(r.next().kind); r.settle([true, i === 0]); }
  kinds.push(r.next().kind); assert.deepEqual(r.settle([true, null])[0], { from: 2, to: 4, bonus: true });
  assert.equal(r.winner.name, 'Red'); assert.deepEqual(kinds, ['sentence', 'form', 'sentence']); assert.equal(r.next().kind, 'write');
  const t = new Race(edu.items, ['A', 'B'], seeded(5), 1); t.next(); t.settle([true, true]); assert.equal(t.winner, null);
  t.next(); t.settle([false, true]); assert.equal(t.winner.name, 'B'); assert.equal(t.hardest.length, 1);
});
test('race: no phrase comes twice before all have come', () => {
  const same = new Race(edu.items, ['A', 'B', 'C'], seeded(5), 1); let n = 0; while (!same.winners.length && n++ < 50) { same.next(); same.settle([true, true, false]); }
  assert.equal(n, 3); assert.deepEqual(same.winners.map(t => t.name), ['A', 'B']); assert.equal(same.winner.name, 'A'); // two deciding rounds, then the win is shared
  const r = new Race(edu.items, ['A', 'B'], seeded(9)), seen = new Set(); for (let i = 0; i < 20; i++) seen.add(r.next().item.id); assert.equal(seen.size, 20);
});

test('phrases that wait for tomorrow do not push out new ones', () => {
  const save = newSave(), day = '2026-12-24', first = pickPhrases(save, edu.items, day, 5); for (const i of first) { meet(save, i.id, day); settle(save, i.id, 'copied', day); }
  const second = pickPhrases(save, edu.items, day, 5); assert.equal(second.filter(i => first.includes(i)).length, 0);
  assert.deepEqual(pickPhrases(save, edu.items, addDays(day, 1), 5).map(i => i.id).sort(), first.map(i => i.id).sort()); // the next day they come first
  meet(save, second[0].id, day); assert.ok(pickPhrases(save, edu.items, day, 5).includes(second[0])); // met at sea, not typed yet: still in front
});

test('a deciding round is only for the boats that crossed the line together', () => {
  const r = new Race(edu.items, ['A', 'B', 'C'], seeded(3), 3), round = got => { r.next(); return r.settle(got); };
  round([true, true, false]); round([true, true, true]); round([true, true, false]); assert.ok(r.level); assert.deepEqual([0, 1, 2].map(i => r.plays(i)), [true, true, false]);
  const before = r.teams[2].at; round([true, false, true]); assert.equal(r.teams[2].at, before); assert.equal(r.winner.name, 'A');
});
test('delayed events wait while the game stands still', () => {
  const l = new Later(), seen = []; l.in(0.5, () => { seen.push('a'); l.in(0.5, () => seen.push('b')); }); const c = l.in(0.2, () => seen.push('c')); l.drop(c);
  l.run(0.4); assert.deepEqual(seen, []); l.run(0.2); assert.deepEqual(seen, ['a']); l.run(0.6); assert.deepEqual(seen, ['a', 'b']); l.run(5); assert.equal(seen.length, 2);
});
