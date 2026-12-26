// node --test build/duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../js/words.js';
import {
  DuelMatch, MAX_HP, BASE_DMG, SPECIAL_DMG, COUNTER_BONUS, CRIT_BONUS, LOCK_SECONDS, WINS_NEEDED,
} from '../js/duel-rules.js';

const fixedRng = () => 0.37;

test('DuelMatch: correct picks scale combo and trigger 3x Band-9 Special', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { names: ['Ada', 'Leo'], rnd: fixedRng });
  assert.equal(m.fighters[0].hp, MAX_HP);
  assert.equal(m.fighters[1].hp, MAX_HP);

  const h1 = m.pick(0, m.prompt.right);
  assert.equal(h1.type, 'hit');
  assert.equal(h1.dmg, BASE_DMG);
  assert.equal(h1.special, false);
  assert.equal(m.fighters[1].hp, MAX_HP - BASE_DMG);

  m.nextPrompt();
  const h2 = m.pick(0, m.prompt.right);
  assert.equal(h2.dmg, BASE_DMG + 4);

  m.nextPrompt();
  const h3 = m.pick(0, m.prompt.right);
  assert.equal(h3.special, true);
  assert.equal(h3.dmg, SPECIAL_DMG);
  assert.equal(m.fighters[0].specials, 1);
  assert.equal(m.fighters[0].combo, 0); // resets after unleashing special
});

test('DuelMatch: wrong pick locks attacker and grants opponent counter bonus', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { rnd: fixedRng });
  const wrong = (m.prompt.right + 1) % 3;
  const miss = m.pick(0, wrong);
  assert.equal(miss.type, 'miss');
  assert.equal(m.fighters[0].lock, LOCK_SECONDS);
  assert.equal(m.pick(0, m.prompt.right), null); // cannot double-pick same prompt

  const counter = m.pick(1, m.prompt.right);
  assert.equal(counter.type, 'hit');
  assert.equal(counter.counter, true);
  assert.equal(counter.dmg, BASE_DMG + COUNTER_BONUS);
});

test('DuelMatch: both players missing advances prompt and records missed phrase', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { rnd: fixedRng });
  const wrong = (m.prompt.right + 1) % 3;
  assert.equal(m.pick(0, wrong).type, 'miss');
  const second = m.pick(1, wrong);
  assert.equal(second.type, 'both-miss');
  assert.equal(m.prompt, null);
  assert.equal(m.missed.length, 1);
});

test('DuelMatch: best-of-3 KO flow wins match cleanly', () => {
  const m = new DuelMatch(ITEMS.slice(0, 30), { rnd: fixedRng });
  for (let round = 1; round <= WINS_NEEDED; round++) {
    while (!m.roundOver) {
      const r = m.pick(0, m.prompt.right);
      if (!r.ko) m.nextPrompt();
    }
    if (round < WINS_NEEDED) {
      assert.equal(m.over, false);
      m.startNextRound();
      assert.equal(m.round, round + 1);
      assert.equal(m.fighters[1].hp, MAX_HP);
    }
  }
  assert.equal(m.over, true);
  assert.equal(m.winner, 0);
  assert.equal(m.fighters[0].wins, WINS_NEEDED);
});

test('DuelMatch: timeout triggers sudden death on tie and awards higher HP otherwise', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { rnd: fixedRng });
  let ev = null;
  for (let i = 0; i < 650 && !ev; i++) ev = m.tick(0.1);
  assert.deepEqual(ev, { type: 'sudden-death' });
  assert.equal(m.clock, 15);

  m.pick(1, m.prompt.right);
  m.nextPrompt();
  ev = null;
  for (let i = 0; i < 200 && !ev; i++) ev = m.tick(0.1);
  assert.equal(ev.type, 'timeout');
  assert.equal(ev.winner, 1);
  assert.equal(m.fighters[1].wins, 1);
});

test('DuelMatch: solo Rival AI telegraphs charge and fires after delay', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { names: ['Ada'], rival: 'captain', rnd: () => 0.25 });
  assert.ok(m.rival);
  assert.equal(m.fighters[1].name, 'Barnaby (Band 7.5)');
  assert.equal(m.aiProgress, 0);
  let res = null;
  for (let i = 0; i < 15 && !res; i++) res = m.stepAI(0.1);
  assert.equal(res, null);
  assert.ok(m.aiProgress > 0.3 && m.aiProgress < 1);
  for (let i = 0; i < 60 && !res; i++) res = m.stepAI(0.1);
  assert.ok(res && res.type === 'hit' && res.attacker === 1);
  assert.equal(m.fighters[0].hp, MAX_HP - BASE_DMG);
});

test('DuelMatch: Quick-Draw Critical Strike awards +4 damage and tracks telemetry', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { names: ['Ada', 'Leo'], rnd: fixedRng });
  assert.equal(m.promptAge, 0);
  assert.equal(m.fighters[0].crits, 0);
  assert.equal(m.fighters[0].fastest, null);

  m.tick(1.0);
  assert.ok(m.promptAge > 0 && m.promptAge <= 2.2);
  const fastAge = m.promptAge;
  const hit = m.pick(0, m.prompt.right);
  assert.equal(hit.type, 'hit');
  assert.equal(hit.crit, true);
  assert.equal(hit.dmg, BASE_DMG + CRIT_BONUS);
  assert.equal(m.fighters[0].crits, 1);
  assert.equal(m.fighters[0].attempts, 1);
  assert.equal(m.fighters[0].fastest, fastAge);

  // Next prompt resets promptAge; answering after 2.2s does not crit.
  m.nextPrompt();
  assert.equal(m.promptAge, 0);
  for (let i = 0; i < 25; i++) m.tick(0.1);
  assert.ok(m.promptAge > 2.2);
  const slow = m.pick(0, m.prompt.right);
  assert.equal(slow.type, 'hit');
  assert.equal(slow.crit, false);
  assert.equal(slow.dmg, BASE_DMG + 4); // 2-hit combo bonus only, no crit bonus
  assert.equal(m.fighters[0].crits, 1);
  assert.equal(m.fighters[0].attempts, 2);
  assert.equal(m.fighters[0].fastest, fastAge);
});

test('DuelMatch: suddenDeath flag sets on tie timeout and clears on startNextRound', () => {
  const m = new DuelMatch(ITEMS.slice(0, 20), { names: ['Ada', 'Leo'], rnd: fixedRng });
  assert.equal(m.suddenDeath, false);

  let ev = null;
  for (let i = 0; i < 650 && !ev; i++) ev = m.tick(0.1);
  assert.deepEqual(ev, { type: 'sudden-death' });
  assert.equal(m.suddenDeath, true);
  assert.equal(m.clock, 15);

  // Break the tie and finish round 1 by timeout, then start round 2.
  m.pick(0, m.prompt.right);
  m.nextPrompt();
  ev = null;
  for (let i = 0; i < 200 && !ev; i++) ev = m.tick(0.1);
  assert.equal(ev.type, 'timeout');
  assert.equal(ev.winner, 0);
  assert.equal(m.roundOver, true);
  assert.equal(m.over, false);

  m.startNextRound();
  assert.equal(m.round, 2);
  assert.equal(m.suddenDeath, false);
  assert.equal(m.promptAge, 0);
});

