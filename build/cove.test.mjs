// Tests for Island Cove: stateful garden, underflow guards, Cargo Catch, Lantern Forge, Beacon Flight and NPC dialogue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLANDS, ITEMS } from '../js/words.js';
import { newSave } from '../js/rules.js';
import {
  CROPS, FORGE_OIL_COST, CoveState, CargoGame, ForgeGame, BeaconFlight, matchesPhraseLoose,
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
