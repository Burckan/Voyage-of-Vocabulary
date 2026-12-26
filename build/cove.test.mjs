// Tests for Island Cove: stateful garden, underflow guards, Cargo Catch, Lantern Forge, Beacon Flight and NPC dialogue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ITEMS } from '../js/words.js';
import { newSave } from '../js/rules.js';
import {
  CROPS, FORGE_OIL_COST, WORLD_BOUNDS, COVE_STARS, stepWalker,
  CoveState, CargoGame, ForgeGame, BeaconFlight, matchesPhraseLoose,
} from '../js/cove-rules.js';
import { NPCS, NpcConversation } from '../js/npc.js';

const edu = ISLANDS[0];
const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('cove garden: empty -> planted -> growing -> ready -> harvested', () => {
  const c = new CoveState(edu.id);
  c.selectCrop(2); // Band 9 Orchid
  const planted = c.interactTile(0);
  assert.equal(planted.ok, true);
  assert.equal(planted.action, 'plant');
  assert.equal(c.tiles[0].stage, 'planted');

  // Cannot harvest early
  assert.equal(c.interactTile(0).reason, 'growing');

  // Tick through growing to ready
  for (let i = 0; i < 60; i++) c.tick(0.2);
  assert.equal(c.tiles[0].stage, 'ready');

  const oilBefore = c.oil;
  const harvested = c.interactTile(0);
  assert.equal(harvested.ok, true);
  assert.equal(harvested.action, 'harvest');
  assert.equal(c.oil, oilBefore + CROPS[2].oil);
  assert.equal(c.tiles[0].stage, 'empty');
});

test('cove economy: repeated deductions can never underflow below zero', () => {
  const c = new CoveState(edu.id, { oil: 3, blooms: 1 });
  assert.equal(c.spendOil(FORGE_OIL_COST), true);
  assert.equal(c.oil, 1);
  // Rapid extra spends must fail cleanly and never drop below 0
  for (let i = 0; i < 200; i++) {
    assert.equal(c.spendOil(FORGE_OIL_COST), false);
    assert.ok(c.oil >= 0);
  }
  assert.equal(c.rest().brewed, true);
  assert.equal(c.blooms, 0);
  assert.equal(c.rest().brewed, false);
  assert.equal(c.blooms, 0);
  for (let i = 0; i < 50; i++) c.spendEnergy(20);
  assert.ok(c.energy >= 0);
});

test('cargo catch: steers across 3 lanes, resolves waves and finishes cleanly', () => {
  const g = new CargoGame(edu.items, { rounds: 5, rnd: seeded(11) });
  assert.equal(g.steer(-5), 0);
  assert.equal(g.steer(9), 2);
  let steps = 0;
  while (!g.over) {
    g.setLane(g.wave.right);
    const res = g.resolve();
    assert.equal(res.ok, true);
    if (!g.over) g.nextWave();
    assert.ok(++steps <= 5);
  }
  assert.equal(g.caught, 5);
  assert.equal(g.missed, 0);
  assert.ok(g.score >= 500);
});

test('lantern forge: two-step inspect -> strike rhythm guards wrong picks', () => {
  const g = new ForgeGame(edu.items, { rounds: 3, rnd: seeded(5) });
  while (!g.over) {
    const cleanIdx = g.task.pair.findIndex(p => p.right);
    const flawIdx = g.task.pair.findIndex(p => !p.right);
    // Picking the clean phrase does not advance step
    assert.equal(g.inspect(cleanIdx).ok, false);
    assert.equal(g.task.step, 'inspect');
    // Stripping the flawed phrase advances to forge
    assert.equal(g.inspect(flawIdx).ok, true);
    assert.equal(g.task.step, 'forge');
    assert.equal(g.strike().done, false);
    assert.equal(g.strike().done, false);
    const fin = g.strike();
    assert.equal(fin.done, true);
    if (!fin.finished) g.nextTask();
  }
  assert.equal(g.over, true);
  assert.ok(g.score > 0);
});

test('beacon flight: collects rings and reaches the lighthouse crown safely', () => {
  const f = new BeaconFlight();
  let reached = false;
  for (let i = 0; i < 300 && !reached; i++) {
    if (f.y > 0.45) f.flap();
    reached = f.step(0.05);
  }
  assert.equal(reached, true);
  assert.equal(f.done, true);
  assert.ok(f.progress >= 100);
});

test('npc dialogue: evaluates exact phrases, inflections, wrong-form traps and banter offline', () => {
  const save = newSave();
  const conv = new NpcConversation('barnaby', edu, save);
  const scholarship = ITEMS.find(i => i.p === 'apply for a scholarship');
  conv.target = scholarship;

  // Trap from item.f is explicitly caught
  const trapRes = conv.replyOffline('She plans to apply to a scholarship this autumn.');
  assert.equal(trapRes.rewarded, false);
  assert.equal(trapRes.trap, 'apply to a scholarship');

  // Isolated phrase alone asks for a full sentence
  const shortRes = conv.replyOffline('apply for a scholarship');
  assert.equal(shortRes.rewarded, false);

  // Playful banter does not crash and stays on challenge
  const banter = conv.replyOffline('seagulls are running the harbour');
  assert.equal(banter.rewarded, false);
  assert.match(banter.reply.toLowerCase(), /seagull/);

  // Inflected usage inside a real sentence succeeds and rewards
  assert.equal(matchesPhraseLoose('Last year she applied for a scholarship at a top university.', scholarship).matched, true);
  const pass = conv.replyOffline('Last year she applied for a scholarship at a top university.');
  assert.equal(pass.rewarded, true);
  assert.equal(conv.completed, 1);

  // No Turkish capital I in any English NPC text
  for (const npc of Object.values(NPCS)) {
    const all = [npc.name, npc.role, ...Object.values(npc.greetings), ...npc.idle];
    assert.ok(!all.some(t => /[İı]/.test(t)), npc.id);
  }
});

test('autopilot reachability: real walker collects all 12 golden stars in one run and unlocks Star Collector', () => {
  assert.equal(COVE_STARS.length, 12);
  const c = new CoveState(edu.id, { oil: 0 });
  const duskStart = c.nightFactor;
  const pos = { x: 480, y: 455, vx: 0, vy: 0 };
  let bonusTotal = 0;

  for (const star of COVE_STARS) {
    assert.ok(star.x >= WORLD_BOUNDS.minX && star.x <= WORLD_BOUNDS.maxX, `star ${star.id} x in bounds`);
    assert.ok(star.y >= WORLD_BOUNDS.minY && star.y <= WORLD_BOUNDS.maxY, `star ${star.id} y in bounds`);
    let arrived = false, picked = false;
    for (let tick = 0; tick < 200 && !picked; tick++) {
      arrived = stepWalker(pos, star, 215, 0.05);
      const hit = c.collectStarAt(pos.x, pos.y);
      if (hit) { picked = true; bonusTotal += hit.bonusOil; }
      if (arrived && !picked) break;
    }
    assert.equal(picked, true, `star ${star.id} must be reachable by the real walker`);
  }

  assert.equal(c.starCount, 12);
  assert.equal(c.starCollector, true);
  assert.equal(bonusTotal, 4); // +1 at 4, +1 at 8, +2 at 12
  assert.equal(c.oil, 4);
  assert.ok(c.nightFactor > duskStart);
  const saved = c.exportTo();
  assert.equal(saved.stars[edu.id].length, 12);
  const reloaded = new CoveState(edu.id, saved);
  assert.equal(reloaded.starCollector, true);
});

test('daily quests: tracks 3 daily goals, awards seal once per day, resets next day', () => {
  const c = new CoveState(edu.id, { oil: 1 }, { today: '2026-12-26' });
  assert.equal(c.questsDone, 0);
  assert.equal(c.recordQuest('harvest').completedAll, false);
  assert.equal(c.recordQuest('harvest').completedAll, false);
  assert.equal(c.recordQuest('chat').completedAll, false);
  const done = c.recordQuest('zone');
  assert.equal(done.completedAll, true);
  assert.equal(c.dailyStreak, 1);
  assert.equal(c.oil, 4); // +3 bonus oil
  // Repeating same day does not double-claim
  assert.equal(c.recordQuest('zone').completedAll, false);
  assert.equal(c.dailyStreak, 1);

  // Next day resets progress while preserving streak
  const nextDay = new CoveState(edu.id, c.exportTo(), { today: '2026-12-27' });
  assert.equal(nextDay.questsDone, 0);
  assert.equal(nextDay.dailyStreak, 1);
});

test('cargo catch: tracks combo streaks, bestStreak and golden bonus crate 2x scoring on every 4th wave', () => {
  const g = new CargoGame(edu.items, { rounds: 5, rnd: seeded(17) });
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 0);
  assert.equal(g.goldenCaught, 0);

  // Waves 1..3: standard crates, streak climbs 1 -> 2 -> 3
  for (let round = 1; round <= 3; round++) {
    assert.equal(g.wave.round, round);
    assert.equal(g.wave.golden, false);
    assert.equal(g.wave.crates[g.wave.right].golden, false);
    g.setLane(g.wave.right);
    const res = g.resolve();
    assert.equal(res.ok, true);
    assert.equal(res.golden, false);
    assert.equal(res.multiplier, 1);
    assert.equal(res.streak, round);
    assert.equal(g.streak, round);
    assert.equal(g.bestStreak, round);
    g.nextWave();
  }
  assert.equal(g.score, 100 + 125 + 150);

  // Wave 4: Golden Bonus Crate on the right lane awards 2x points
  assert.equal(g.wave.round, 4);
  assert.equal(g.wave.golden, true);
  for (const c of g.wave.crates) {
    assert.equal(c.golden, c.lane === g.wave.right);
  }
  g.setLane(g.wave.right);
  const goldRes = g.resolve();
  assert.equal(goldRes.ok, true);
  assert.equal(goldRes.golden, true);
  assert.equal(goldRes.multiplier, 2);
  assert.equal(goldRes.points, 350); // 2x (100 + 3*25)
  assert.equal(g.streak, 4);
  assert.equal(g.bestStreak, 4);
  assert.equal(g.goldenCaught, 1);
  assert.equal(g.score, 375 + 350);

  // Wave 5: intentional miss resets active streak while preserving bestStreak
  g.nextWave();
  assert.equal(g.wave.golden, false);
  g.setLane((g.wave.right + 1) % 3);
  const missRes = g.resolve();
  assert.equal(missRes.ok, false);
  assert.equal(missRes.golden, false);
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 4);
  assert.equal(g.caught, 4);
  assert.equal(g.missed, 1);
  assert.equal(g.over, true);

  // Longer 8-wave run spawns golden bonus crates on both wave 4 and wave 8
  const longRun = new CargoGame(edu.items, { rounds: 8, rnd: seeded(29) });
  const goldenRounds = [];
  while (!longRun.over) {
    if (longRun.wave.golden) goldenRounds.push(longRun.wave.round);
    longRun.setLane(longRun.wave.right);
    longRun.resolve();
    if (!longRun.over) longRun.nextWave();
  }
  assert.deepEqual(goldenRounds, [4, 8]);
  assert.equal(longRun.goldenCaught, 2);
  assert.equal(longRun.bestStreak, 8);
});

test('lantern forge: tracks strike streak and bestStreak and resets streak on wrong inspect', () => {
  const g = new ForgeGame(edu.items, { rounds: 3, rnd: seeded(23) });
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 0);

  // Rounds 1 & 2: clean inspect + 3 strikes each -> streak climbs continuously to 6
  for (let round = 1; round <= 2; round++) {
    const flawIdx = g.task.pair.findIndex(p => !p.right);
    const ins = g.inspect(flawIdx);
    assert.equal(ins.ok, true);
    for (let s = 1; s <= 3; s++) {
      const st = g.strike();
      const expected = (round - 1) * 3 + s;
      assert.equal(st.streak, expected);
      assert.equal(g.streak, expected);
      assert.equal(g.bestStreak, expected);
      assert.equal(st.done, s === 3);
    }
    g.nextTask();
  }
  assert.equal(g.perfect, 2);
  assert.equal(g.streak, 6);
  assert.equal(g.bestStreak, 6);

  // Round 3: wrong inspect resets streak to 0 while preserving bestStreak
  const cleanIdx = g.task.pair.findIndex(p => p.right);
  const flawIdx = g.task.pair.findIndex(p => !p.right);
  const badIns = g.inspect(cleanIdx);
  assert.equal(badIns.ok, false);
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 6);

  // Recovering finishes round 3 with streak 3 and bestStreak still 6
  assert.equal(g.inspect(flawIdx).ok, true);
  assert.equal(g.strike().streak, 1);
  assert.equal(g.strike().streak, 2);
  const fin = g.strike();
  assert.equal(fin.done, true);
  assert.equal(fin.finished, true);
  assert.equal(fin.streak, 3);
  assert.equal(fin.bestStreak, 6);
  assert.equal(g.streak, 3);
  assert.equal(g.bestStreak, 6);
  assert.equal(g.perfect, 2);
  assert.equal(g.over, true);
});

