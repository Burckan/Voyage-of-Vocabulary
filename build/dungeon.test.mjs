// node --test build/dungeon.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ITEMS } from '../js/words.js';
import { BAND9_UPGRADES } from '../js/content-extra.js';
import {
  DIFFICULTIES, DIFF_KEY, getDifficulty, readDifficulty, saveDifficulty, RELICS, ENEMIES, ACTS, generateDungeonMap, DungeonRun,
  MAX_FOCUS, START_FOCUS, SKILL_COST, STRIKE_DMG, SKILL_DMG, GUARD_SHIELD, POTION_HEAL, MAX_POTIONS, CRIT_MULT, VULNERABLE_MULT, VULNERABLE_TURNS,
  SKILL_BURN, WEAK_MULT, FORGE_POWER, SKIP_GOLD, RELIC_PRICE, POTION_PRICE, FLOORS,
} from '../js/dungeon-rules.js';
import { SLOT_COUNT, listSlots, hasAnySave, saveToSlot, loadFromSlot, deleteSlot, saveAuto, loadAuto, clearAuto } from '../js/slots.js';

// ==================== helpers ====================
const TIERS = ['easy', 'medium', 'hard', 'extreme'];
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noCrit = () => 0.99, alwaysCrit = () => 0;
const newRun = (options = {}) => new DungeonRun({ items: ITEMS, upgrades: BAND9_UPGRADES, seed: 7, ...options });
const intent = (type, dmg = 0, extra = {}) => ({ type, name: 'Test', dmg, hits: 1, shield: 0, interruptible: type === 'ultimate', label: '', desc: '', ...extra });
// A fight with a chosen enemy, chosen relics and a chosen next move. Nothing is a critical hit, unless rng: null brings real luck.
function fight(enemyId = 'reaver', { relics = [], move = intent('attack', 10), rng = noCrit, ...options } = {}) {
  const run = newRun({ rng, ...options }); run.relics.push(...relics);
  assert.equal(run.startBattle(enemyId).ok, true); run.enemy.intent = move;
  return run;
}
const turn = (run, action, right = true, more = {}) => { const out = run.resolvePlayerTurn({ action, right, ...more }); assert.equal(out.ok, true, `${action}: ${out.reason}`); return out; };
function refused(run, call, reason) { const before = JSON.stringify(run); assert.deepEqual(call(run), { ok: false, reason }); assert.equal(JSON.stringify(run), before, `${reason}: nothing may change`); }
// One sensible step of a player who answers rightly with the given chance.
function step(run, luck, accuracy = 1) {
  if (run.mode === 'map') { const nodes = run.availableNodes(); assert.ok(nodes.length, 'the way goes on'); return run.enterNode(nodes[Math.floor(luck() * nodes.length)].id); }
  if (run.mode === 'draft') return run.pickRelic(run.draft.options[0]);
  if (run.mode === 'campfire') return run.useCampfire(run.hp < run.maxHp * 0.65 ? 'rest' : 'forge');
  if (run.mode === 'merchant') { run.room.stock.forEach((_, i) => run.buyMerchant(i)); return run.leaveRoom(); }
  if (run.hp < run.maxHp * 0.4 && run.potions) return run.resolvePlayerTurn({ action: 'potion' });
  const next = run.enemy.intent, foe = run.enemy, skill = run.canUse('skill'), closeToChange = foe.isBoss && foe.phase === 1 && foe.hp < foe.maxHp * 0.5 + 40;
  const action = next.interruptible && skill ? 'skill' : next.dmg - run.shield > 6 && !(skill && run.focus === MAX_FOCUS) ? 'guard' : skill && !(closeToChange && run.focus < MAX_FOCUS) ? 'skill' : next.dmg > run.shield ? 'guard' : 'strike';
  const q = run.buildChallenge(action);
  return run.resolvePlayerTurn({ action, right: luck() < accuracy, fast: luck() < 0.4, item: q.item });
}
function playOut(run, luck, accuracy) { for (let i = 0; !run.over; i++) { assert.ok(i < 2000, `stuck in ${run.mode}`); const out = step(run, luck, accuracy); assert.equal(out.ok, true, `${run.mode}: ${out.reason}`); } return run; }
// A localStorage for as long as fn runs.
function withStorage(fn, { full = false } = {}) {
  const kept = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const value = { full, getItem: k => kept.get(k) ?? null, removeItem: k => { kept.delete(k); }, setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); kept.set(k, String(v)); } };
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true });
  try { return fn(kept, value); } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage; }
}

// ==================== difficulty ====================
test('four difficulty tiers carry the agreed numbers', () => {
  assert.deepEqual(Object.keys(DIFFICULTIES), TIERS);
  const row = d => [d.name, d.band, d.enemyHp, d.enemyDmg, d.potions, d.maxHp, d.scoreMult, d.hints, d.enrage];
  assert.deepEqual(TIERS.map(id => row(DIFFICULTIES[id])), [
    ['Easy', 'Band 6.0', 0.75, 0.75, 3, 90, 0.85, true, false], ['Medium', 'Band 7.0', 1, 1, 2, 80, 1, false, false],
    ['Hard', 'Band 8.0', 1.3, 1.3, 2, 75, 1.4, false, false], ['Extreme', 'Band 9.0', 1.65, 1.65, 1, 68, 2, false, true]]);
  for (const id of TIERS) assert.equal(DIFFICULTIES[id].id, id);
  for (const odd of ['nightmare', undefined, null, 'constructor', '__proto__', 3]) assert.equal(getDifficulty(odd).id, 'medium');
});

test('a tier scales the player, every enemy and every telegraphed hit', () => {
  for (const id of TIERS) {
    const d = DIFFICULTIES[id];
    for (const e of Object.values(ENEMIES)) {
      const run = fight(e.id, { difficulty: id, rng: () => 0.5 });
      assert.deepEqual([run.hp, run.maxHp, run.potions], [d.maxHp, d.maxHp, d.potions]);
      assert.equal(run.enemy.maxHp, Math.round(e.hp * d.enemyHp), `${id} ${e.id} hp`);
      assert.equal(run.enemy.dmg, Math.round(e.dmg * d.enemyDmg), `${id} ${e.id} dmg`);
      assert.equal(run.intent('attack', 'x').dmg, run.enemy.dmg); // the middle of the ±10% range
      assert.equal(run.intent('fortify', 'x').shield, Math.round(e.shield * d.enemyHp));
    }
  }
  const score = id => { const run = fight('reaver', { difficulty: id }); return turn(run, 'strike') && run.score; };
  assert.deepEqual(TIERS.map(score), [9, 10, 14, 20]);
});

test('Extreme punishes a wrong answer and enrages a boss in its second phase', () => {
  const taken = difficulty => turn(fight('reaver', { difficulty, move: intent('attack', 20) }), 'strike', false).enemyTurn;
  assert.deepEqual([taken('hard').dmg, taken('hard').punished, taken('extreme').dmg, taken('extreme').punished], [20, false, 25, true]);
  const run = fight('reef_kraken', { difficulty: 'extreme', rng: () => 0.5 }), calm = run.intent('attack', 'x').dmg;
  run.enemy.phase = 2;
  assert.equal(run.intent('attack', 'x').dmg, Math.round(calm * 1.2));
});

test('the chosen difficulty is kept as one plain word, with or without storage', () => {
  assert.equal(readDifficulty(), 'medium');
  assert.equal(saveDifficulty('hard'), 'hard'); assert.equal(readDifficulty(), 'hard');
  assert.equal(saveDifficulty('nonsense'), 'medium'); assert.equal(readDifficulty(), 'medium');
  withStorage(kept => {
    saveDifficulty('extreme'); assert.equal(DIFF_KEY, 'voyage_difficulty_v1'); assert.equal(kept.get(DIFF_KEY), 'extreme'); assert.equal(readDifficulty(), 'extreme');
    kept.set(DIFF_KEY, 'broken'); saveDifficulty('easy'); assert.equal(readDifficulty(), 'easy');
  });
  saveDifficulty('medium');
});

// ==================== content ====================
test('18 relics, 9 enemies and 3 bosses in 3 acts', () => {
  assert.deepEqual(Object.keys(RELICS), ['compass', 'lantern', 'aegis', 'crown', 'spyglass', 'hourglass', 'anchor', 'quill', 'chalice', 'helm', 'bell', 'coin', 'feather', 'tome', 'sextant', 'pearl', 'banner', 'astrolabe']);
  for (const [id, r] of Object.entries(RELICS)) { assert.equal(r.id, id); assert.ok(r.name && r.icon && r.desc, id); }
  assert.equal(new Set(Object.values(RELICS).map(r => r.name)).size, 18);
  const role = r => Object.values(ENEMIES).filter(e => e.role === r).map(e => e.id);
  assert.deepEqual([role('normal').length, role('elite').length, role('boss')], [6, 3, ['reef_kraken', 'mist_admiral', 'leviathan_lord']]);
  assert.deepEqual(ACTS.map(a => a.name), ['The Sunken Reef', 'The Mist Catacombs', 'Abyssal Lighthouse Vault']);
  assert.deepEqual(ACTS.flatMap(a => [...a.enemies, a.elite, a.boss]).sort(), Object.keys(ENEMIES).sort());
  for (const a of ACTS) for (const id of [...a.enemies, a.elite, a.boss]) assert.equal(ENEMIES[id].act, a.act, id);
  for (const id of role('boss')) { const p = ENEMIES[id].phase2; assert.equal(p.cycle[0][0], 'ultimate'); assert.ok(p.shield > 0 && p.ultimate.name && p.ultimate.mult > 2, id); }
});

// ==================== the map ====================
test('300 maps: 12 rows, no dead ends, no crossing paths, and every room leads to all the bosses ahead', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const map = generateDungeonMap(seeded(seed)), at = new Map(map.map(n => [n.id, n])), rows = Array.from({ length: FLOORS }, (_, r) => map.filter(n => n.row === r));
    assert.equal(at.size, map.length, 'ids are unique');
    rows.forEach((row, r) => {
      const boss = r % 4 === 3;
      assert.ok(boss ? row.length === 1 && row[0].type === 'boss' && row[0].enemyId === ACTS[(r - 3) / 4].boss : row.length === 2 || row.length === 3, `row ${r}`);
      for (const n of row) {
        assert.deepEqual([n.act, n.visited], [Math.floor(r / 4) + 1, false]);
        assert.ok(['combat', 'elite', 'treasure', 'campfire', 'merchant', 'boss'].includes(n.type) && (n.type === 'boss') === boss);
        assert.equal(['combat', 'elite', 'boss'].includes(n.type), !!n.enemyId);
        assert.ok(r === 11 ? n.next.length === 0 : n.next.length > 0, `${n.id} goes on`);
        assert.equal(new Set(n.next).size, n.next.length);
        for (const id of n.next) assert.equal(at.get(id).row, r + 1);
      }
      if (r < 11) assert.deepEqual([...new Set(row.flatMap(n => n.next))].sort(), rows[r + 1].map(n => n.id).sort(), `row ${r + 1} can be reached`);
      if (r % 4 < 2) {
        assert.ok(row.some(n => n.next.length > 1), `a choice after row ${r}`);
        const paths = row.flatMap(n => n.next.map(id => [n.col, at.get(id).col]));
        for (const [a, b] of paths) for (const [c, d] of paths) assert.ok(!(a < c && b > d), `paths cross after row ${r}`);
      }
    });
    for (const start of map) {
      const seen = new Set(), walk = n => { if (!seen.has(n)) { seen.add(n); n.next.forEach(id => walk(at.get(id))); } }; walk(start);
      for (const a of ACTS) if (a.act >= start.act) assert.ok([...seen].some(n => n.enemyId === a.boss), `${start.id} reaches ${a.boss}`);
    }
    for (const a of ACTS) for (const type of ['combat', 'elite', 'campfire']) if (type !== 'combat' || a.act === 1) assert.ok(map.some(n => n.act === a.act && n.type === type), `${type} in act ${a.act}`);
    for (const type of ['treasure', 'merchant']) assert.ok(map.some(n => n.type === type), type);
    assert.ok(rows[0].every(n => n.type === 'combat'));
  }
});

test('only rooms on the path can be entered, one at a time', () => {
  const run = newRun(), first = run.availableNodes();
  assert.ok(first.length >= 2 && first.every(n => n.row === 0));
  refused(run, r => r.enterNode(run.map.at(-1).id), 'path');
  const out = run.enterNode(first[0].id);
  assert.deepEqual([out.ok, out.type, out.node.visited, run.mode, run.floor, run.act], [true, 'combat', true, 'battle', 1, 1]);
  assert.equal(run.enemy.id, first[0].enemyId);
  assert.deepEqual(run.availableNodes(), []);
  refused(run, r => r.enterNode(first[1].id), 'room');
  refused(run, r => r.leaveRoom(), 'battle');
  run.enemy.hp = 1; turn(run, 'strike');
  assert.equal(run.mode, 'map');
  assert.deepEqual(run.availableNodes().map(n => n.id), first[0].next);
});

// ==================== questions ====================
test('every phrase and every upgrade makes a fair question with three different options', () => {
  const run = fight('leviathan_lord'), seen = { strike: new Set(), guard: new Set(), skill: new Set() }, places = [0, 0, 0];
  for (const [action, n] of [['strike', ITEMS.length], ['guard', ITEMS.length], ['skill', BAND9_UPGRADES.length]]) for (let i = 0; i < n; i++) {
    run.focus = MAX_FOCUS; run.battle.challenges = {}; run.rng = seeded(i * 31 + n);
    const q = run.buildChallenge(action), source = action === 'skill' ? BAND9_UPGRADES.find(u => u.id === q.item.id) : ITEMS.find(x => x.id === q.item.id);
    const answer = action === 'skill' ? source.drill.options[source.drill.right] : source.p;
    assert.equal(q.options.length, 3); assert.equal(new Set(q.options).size, 3); assert.equal(q.options[q.right], answer); assert.equal(q.answer, answer);
    assert.deepEqual([...q.options].sort(), [...(action === 'skill' ? source.drill.options : [source.p, ...(action === 'guard' ? source.f : source.d)])].sort());
    assert.equal(q.prompt, action === 'skill' ? source.drill.prompt : action === 'guard' ? source.def : source.s);
    assert.ok(!q.full.includes('___') && q.full.toLowerCase().includes(answer.toLowerCase()), q.full);
    assert.equal(q.action, action); assert.equal(q.hint, null); assert.equal(q.eliminated, -1);
    seen[action].add(q.item.id); places[q.right]++;
  }
  assert.equal(seen.strike.size, ITEMS.length, 'no phrase comes back before all have been used'); assert.equal(seen.guard.size, ITEMS.length); assert.equal(seen.skill.size, BAND9_UPGRADES.length);
  assert.ok(places.every(n => n > 80), `the answer is not always in one place: ${places}`);
});

test('a question stays the same within a turn and changes after it', () => {
  const run = fight('leviathan_lord', { rng: null }), q = run.buildChallenge('strike');
  run.buildChallenge('guard');
  assert.equal(run.buildChallenge('strike'), q);
  assert.deepEqual(DungeonRun.fromJSON(run.toJSON(), ITEMS, BAND9_UPGRADES).buildChallenge('strike'), q, 'loading the game is no way round it');
  turn(run, 'strike', false, { item: q.item });
  assert.notEqual(run.buildChallenge('strike').item.id, q.item.id);
  assert.equal(newRun().buildChallenge('strike'), null, 'no question outside a battle'); assert.equal(run.buildChallenge('dance'), null);
});

test('hints belong to Easy, and the spyglass never crosses out the answer', () => {
  for (const difficulty of TIERS) for (let seed = 0; seed < 40; seed++) for (const action of ['strike', 'guard', 'skill']) {
    const run = fight('reaver', { difficulty, seed, rng: null, relics: ['spyglass'] }); run.focus = MAX_FOCUS;
    const q = run.buildChallenge(action), gentle = ['easy', 'medium'].includes(difficulty);
    assert.equal(!!q.hint, difficulty === 'easy');
    if (gentle) assert.ok([0, 1, 2].includes(q.eliminated) && q.eliminated !== q.right); else assert.equal(q.eliminated, -1);
    if (q.hint) assert.ok(!q.hint.toLowerCase().includes(q.answer.toLowerCase()), q.hint);
  }
});

test('a missed phrase is listed once and comes back soon', () => {
  const run = fight('leviathan_lord', { rng: null }), id = run.buildChallenge('strike').item.id;
  turn(run, 'strike', false); // the question of the turn is used when the screen passes no item
  assert.deepEqual(run.missed.map(m => [m.id, m.kind]), [[id, 'phrase']]);
  const next = []; for (let i = 0; i < 4; i++) { next.push(run.buildChallenge('strike').item.id); run.hp = run.maxHp; run.enemy.hp = run.enemy.maxHp; run.enemy.phase = 1; turn(run, 'strike'); }
  assert.equal(next.indexOf(id), 3);
  turn(run, 'strike', false, { item: ITEMS.find(i => i.id === id) }); run.focus = 2; turn(run, 'skill', false, { item: BAND9_UPGRADES[0] });
  assert.deepEqual(run.missed.map(m => m.p), [ITEMS.find(i => i.id === id).p, BAND9_UPGRADES[0].phrase]);
  assert.deepEqual([run.stats.answered, run.stats.right, run.accuracy], [7, 4, 57]);
});

// ==================== a turn ====================
test('strike: damage, Focus, critical hits, and nothing at all for a wrong answer', () => {
  const run = fight('reaver'), hp = run.enemy.hp, hit = turn(run, 'strike');
  assert.deepEqual([hit.dmg, hit.crit, hp - run.enemy.hp, run.focus, run.streak], [STRIKE_DMG, false, STRIKE_DMG, START_FOCUS + 1, 1]);
  assert.deepEqual([hit.enemyTurn.type, hit.enemyTurn.lost, run.hp], ['attack', 10, 70]);
  const miss = turn(run, 'strike', false);
  assert.deepEqual([miss.dmg, hp - run.enemy.hp, run.focus, run.streak], [0, STRIKE_DMG, START_FOCUS + 1, 0]);
  assert.equal(turn(fight('reaver'), 'strike', 'yes').right, false, 'only true counts as right');
  assert.equal(turn(fight('reaver', { rng: alwaysCrit }), 'strike').dmg, STRIKE_DMG * CRIT_MULT);
  const shielded = fight('reaver'); shielded.enemy.shield = 10;
  assert.deepEqual([turn(shielded, 'strike').absorbed, shielded.enemy.shield, shielded.enemy.maxHp - shielded.enemy.hp], [10, 0, 4]);
});

test('guard: the shield takes the hit first, keeps the rest, and lets the surplus through', () => {
  const run = fight('reaver'), hit = turn(run, 'guard');
  assert.deepEqual([hit.shield, hit.enemyTurn.blocked, hit.enemyTurn.lost, run.shield, run.hp, run.focus, hit.dmg], [GUARD_SHIELD, 10, 0, GUARD_SHIELD - 10, 80, START_FOCUS + 1, 0]);
  run.enemy.intent = intent('heavy', 30);
  const big = turn(run, 'guard');
  assert.deepEqual([big.enemyTurn.blocked, big.enemyTurn.lost, run.shield, run.hp], [18, 12, 0, 68]);
  assert.equal(turn(fight('reaver'), 'guard', false).shield, 0);
  const anchored = fight('reaver', { relics: ['anchor'] }), back = turn(anchored, 'guard');
  assert.deepEqual([back.shield, back.enemyTurn.reflected, anchored.enemy.maxHp - anchored.enemy.hp], [GUARD_SHIELD + 6, 6, 6]);
  anchored.enemy.intent = intent('attack', 1); assert.equal(turn(anchored, 'strike', false).enemyTurn.reflected, 0, 'only in the turn of the guard');
  const calm = fight('reaver', { relics: ['anchor'], move: intent('fortify', 0, { shield: 5 }) });
  assert.equal(turn(calm, 'guard').enemyTurn.reflected, 0, 'nothing to reflect when the enemy does not attack');
  anchored.enemy.hp = 6; anchored.enemy.shield = 0; anchored.enemy.intent = intent('attack', 5);
  assert.equal(turn(anchored, 'guard').victory, true, 'a reflected hit can win');
});

test('skill: costs Focus, always strikes a Band 9 critical, and leaves the enemy burning and vulnerable', () => {
  const run = fight('leviathan_lord');
  refused(run, r => r.resolvePlayerTurn({ action: 'skill', right: true }), 'focus'); assert.equal(run.buildChallenge('skill'), null);
  run.focus = 3; run.enemy.shield = 0;
  const hit = turn(run, 'skill'), dmg = SKILL_DMG * CRIT_MULT;
  assert.deepEqual([hit.crit, hit.dmg, run.focus, run.enemy.vulnerable, hit.enemyTurn.burn], [true, dmg, 3 - SKILL_COST, VULNERABLE_TURNS, SKILL_BURN]);
  assert.equal(run.enemy.maxHp - run.enemy.hp, dmg + SKILL_BURN); assert.equal(run.enemy.burn, 2, 'burn halves every turn');
  assert.equal(turn(run, 'strike').dmg, Math.round(STRIKE_DMG * VULNERABLE_MULT)); assert.equal(run.enemy.vulnerable, 1);
  turn(run, 'strike'); assert.equal(turn(run, 'strike').dmg, STRIKE_DMG);
  run.focus = 2; const miss = turn(run, 'skill', false);
  assert.deepEqual([miss.dmg, run.focus], [0, 0], 'a wrong answer still costs the Focus');
});

test('a tonic is free: it heals at once and the enemy waits', () => {
  const run = fight('reaver'); run.hp = 30;
  const move = run.enemy.intent, drink = turn(run, 'potion');
  assert.deepEqual([drink.healed, drink.enemyTurn, run.hp, run.potions, run.battle.turn], [POTION_HEAL, null, 30 + POTION_HEAL, 1, 1]); assert.equal(run.enemy.intent, move);
  assert.equal(turn(run, 'potion').healed, 80 - 30 - POTION_HEAL, 'never above the maximum');
  run.potions = 1; refused(run, r => r.resolvePlayerTurn({ action: 'potion' }), 'healthy');
  run.potions = 0; run.hp = 5; refused(run, r => r.resolvePlayerTurn({ action: 'potion' }), 'potions');
  refused(run, r => r.resolvePlayerTurn({ action: 'dance', right: true }), 'action'); refused(run, r => r.resolvePlayerTurn(), 'action');
});

test('the enemy does exactly what it showed', () => {
  for (const id of Object.keys(ENEMIES)) for (let seed = 1; seed <= 12; seed++) {
    const run = newRun({ seed }); run.startBattle(id);
    for (let i = 0; i < 8; i++) {
      run.hp = 80; run.enemy.hp = run.enemy.maxHp; run.shield = 0; const shown = { ...run.enemy.intent }, shield = run.enemy.shield, out = turn(run, 'strike', false).enemyTurn;
      assert.deepEqual([out.type, out.name, out.dmg, out.lost], [shown.type, shown.name, shown.dmg, shown.dmg]);
      if (shown.type === 'fortify') { assert.ok(shown.shield > 0); assert.equal(run.enemy.shield, shield + shown.shield); assert.ok(shown.label.includes(`+${shown.shield}`)); } else assert.ok(shown.label.includes(String(shown.dmg)));
      if (shown.type !== 'attack') assert.notEqual(run.enemy.intent.type, shown.type, 'only a plain attack comes twice running');
    }
  }
  const run = fight('siren', { move: intent('debuff', 5) }); run.focus = 2;
  const out = turn(run, 'strike', false).enemyTurn; assert.deepEqual([out.drained, out.weak, run.focus], [1, true, 1]);
  run.enemy.intent = intent('attack', 1); assert.equal(turn(run, 'strike').dmg, Math.round(STRIKE_DMG * WEAK_MULT)); assert.equal(run.weak, 0);
});

test('defeat ends the run', () => {
  const run = fight('reaver'); run.hp = 4; const out = turn(run, 'strike', false);
  assert.deepEqual([out.defeat, out.enemyTurn.lost, run.hp, run.over, run.won, run.mode, run.battle], [true, 4, 0, true, false, 'lost', null]);
  refused(run, r => r.resolvePlayerTurn({ action: 'strike', right: true }), 'over'); refused(run, r => r.resolvePlayerTurn({ action: 'potion' }), 'over');
  refused(run, r => r.enterNode(run.map[0].id), 'over'); refused(run, r => r.leaveRoom(), 'over'); refused(run, r => r.startBattle('reaver'), 'over');
});

// ==================== bosses ====================
test('each boss changes at half health, shows its ultimate and leaves one turn to break it', () => {
  for (const { boss } of ACTS) {
    const def = ENEMIES[boss], run = fight(boss), half = Math.floor(run.enemy.maxHp / 2);
    run.enemy.hp = half + STRIKE_DMG + 1; assert.equal(turn(run, 'strike').phaseShift, false, 'one point above half is still phase 1');
    run.enemy.intent = intent('attack', 10); run.enemy.shield = 0; run.enemy.hp = half + STRIKE_DMG; run.hp = 80; run.focus = 0;
    const out = turn(run, 'strike');
    assert.deepEqual([out.phaseShift, run.enemy.phase, run.enemy.shield, run.enemy.intent.type, run.enemy.intent.name], [true, 2, def.phase2.shield, 'ultimate', def.phase2.ultimate.name]);
    assert.deepEqual([out.enemyTurn.type, out.enemyTurn.name, run.hp], ['gather', def.phase2.title, 80], 'it only gathers in this turn');
    assert.equal(run.focus, 2, 'one from the strike and one second wind: enough to break it');
    assert.ok(run.enemy.intent.interruptible && run.enemy.intent.desc.includes('Band 9 Skill'));

    const broken = DungeonRun.fromJSON(run.toJSON(), ITEMS, BAND9_UPGRADES, { rng: noCrit }), hp = broken.enemy.hp, breaking = turn(broken, 'skill');
    assert.deepEqual([breaking.interrupted, breaking.absorbed, breaking.enemyTurn.type, broken.hp, broken.stats.interrupts], [true, 0, 'staggered', 80, 1], 'the armour breaks with it');
    assert.equal(broken.enemy.hp, hp - breaking.dmg - breaking.enemyTurn.burn); assert.equal(broken.enemy.intent.type, def.phase2.cycle[1][0]);

    const missed = DungeonRun.fromJSON(run.toJSON(), ITEMS, BAND9_UPGRADES, { rng: noCrit }), slip = turn(missed, 'skill', false);
    assert.deepEqual([slip.interrupted, slip.enemyTurn.type, slip.enemyTurn.hits], [false, 'ultimate', def.phase2.ultimate.hits]); assert.equal(missed.hp, 80 - Math.round(def.dmg * def.phase2.ultimate.mult));

    const types = []; for (let i = 0; i < 9; i++) { run.hp = 80; types.push(run.enemy.intent.type); turn(run, 'strike', false); }
    assert.deepEqual(types.filter((_, i) => i % 4 === 0), ['ultimate', 'ultimate', 'ultimate'], 'the ultimate comes back every fourth turn');
  }
});

test('burn and reflected hits can change the phase too, and always leave a turn to answer', () => {
  const burn = fight('reef_kraken'); burn.enemy.hp = burn.enemy.maxHp / 2 + 3; burn.enemy.burn = 4;
  const a = turn(burn, 'strike', false); assert.deepEqual([a.phaseShift, a.enemyTurn.type, a.enemyTurn.burn, burn.hp, burn.enemy.gathering], [true, 'gather', 4, 80, false]);
  const back = fight('reef_kraken', { relics: ['anchor'] }); back.enemy.hp = back.enemy.maxHp / 2 + 6;
  const b = turn(back, 'guard'); assert.deepEqual([b.phaseShift, b.enemyTurn.type, back.enemy.intent.type, back.enemy.gathering], [true, 'attack', 'ultimate', false]);
  assert.equal(turn(back, 'guard').enemyTurn.type, 'ultimate');
  const dead = fight('reef_kraken'); dead.enemy.hp = 5; const c = turn(dead, 'strike'); assert.deepEqual([c.victory, c.phaseShift], [true, false], 'a deadly hit is deadly');
  const elite = fight('mimic'); elite.enemy.hp = 20; turn(elite, 'strike'); assert.equal(elite.enemy.phase, 1, 'only bosses have a second phase');
});

test('the last boss wins the game, the first two open the next act', () => {
  const run = newRun({ rng: noCrit });
  for (const a of ACTS) {
    const boss = run.map.find(n => n.act === a.act && n.type === 'boss'); run.position = run.map.find(n => n.next.includes(boss.id)).id; run.mode = 'map';
    assert.equal(run.enterNode(boss.id).ok, true); assert.deepEqual([run.act, run.floor, run.battle.isBoss], [a.act, a.act * 4, true]);
    run.enemy.hp = 1; const out = turn(run, 'strike'); assert.equal(out.victory, true);
    if (a.act < 3) { assert.deepEqual([out.won, run.mode, out.draft.options.length], [false, 'draft', 3]); run.pickRelic(out.draft.options[0]); assert.equal(run.act, a.act + 1); assert.ok(run.availableNodes().every(n => n.row === a.act * 4)); }
    else assert.deepEqual([out.won, out.draft, run.won, run.over, run.mode, run.stats.bosses], [true, null, true, true, 'won', 3]);
  }
});

// ==================== relics ====================
test('relics at the start of a battle', () => {
  const start = (...relics) => { const run = fight('reaver', { relics }); return [run.shield, run.focus]; };
  assert.deepEqual([start(), start('aegis'), start('hourglass'), start('banner'), start('aegis', 'hourglass', 'banner')], [[0, 1], [12, 1], [0, 2], [6, 2], [18, MAX_FOCUS]]);
});

test('relics on damage', () => {
  const dmg = (action, relics = [], options = {}, streak = 0) => { const run = fight('leviathan_lord', { relics, ...options }); run.focus = 3; run.streak = streak; return turn(run, action).dmg; };
  assert.equal(dmg('skill', ['crown']), Math.round(36 * 1.4)); assert.equal(dmg('strike', ['crown']), STRIKE_DMG);
  assert.equal(dmg('strike', ['astrolabe']), Math.round(STRIKE_DMG * 1.2));
  assert.deepEqual([0, 1, 2, 5, 9].map(n => dmg('strike', ['quill'], {}, n)), [14, 18, 22, 34, 34]);
  assert.deepEqual(TIERS.map(difficulty => dmg('strike', ['spyglass'], { difficulty })), [14, 14, 16, 16]);
  const crits = (relics, fast) => { const run = fight('leviathan_lord', { relics, rng: () => 0.44 }); return turn(run, 'strike', true, { fast }).crit; };
  assert.deepEqual([crits([], true), crits(['compass'], false), crits(['compass'], true)], [false, false, true]);
  const burn = fight('reaver', { relics: ['tome'] }); assert.deepEqual([turn(burn, 'strike').burn, burn.enemy.maxHp - burn.enemy.hp], [4, STRIKE_DMG + 4]);
  const cheap = fight('reaver', { relics: ['sextant'] }); assert.equal(cheap.skillCost, 1); turn(cheap, 'skill', false); assert.equal(cheap.focus, 0);
  const breaks = relics => { const run = fight('reef_kraken', { relics, move: intent('ultimate', 30) }); run.focus = 2; return turn(run, 'skill').dmg; };
  assert.equal(breaks(['bell']) - breaks([]), 20);
});

test('relics on health, gold and score', () => {
  const win = relics => { const run = fight('reaver', { relics }); run.hp = 50; run.enemy.hp = 1; run.enemy.intent = intent('attack', 0); return [turn(run, 'strike').reward, run]; };
  const [plain, a] = win([]), [lit, b] = win(['lantern']); assert.deepEqual([plain.healed, a.hp, lit.healed, b.hp], [0, 50, 8, 58]);
  assert.deepEqual([plain.gold, win(['coin'])[0].gold, plain.score, win(['astrolabe'])[0].score], [16, 22, 100, 125]);
  const pearl = fight('leviathan_lord', { relics: ['pearl'], move: intent('attack', 1) }); pearl.hp = 40;
  assert.deepEqual([turn(pearl, 'guard', false).healed, turn(pearl, 'guard').healed, turn(pearl, 'guard').healed], [0, 8, 0]);
  const cup = fight('reaver', { relics: ['chalice'] }); cup.hp = 10; assert.equal(turn(cup, 'potion').healed, POTION_HEAL + 14);
  const helm = newRun(); helm.mode = 'draft'; helm.draft = { from: 'elite', options: ['helm'] }; helm.pickRelic('helm'); assert.deepEqual([helm.hp, helm.maxHp], [98, 98]);
});

test('the albatross feather saves the run once', () => {
  const run = fight('leviathan_lord', { relics: ['feather'], move: intent('ultimate', 500) });
  const out = turn(run, 'strike', false); assert.deepEqual([out.enemyTurn.survived, out.defeat, run.hp, run.featherUsed], [true, false, 10, true]);
  const loaded = DungeonRun.fromJSON(run.toJSON(), ITEMS, BAND9_UPGRADES); loaded.enemy.intent = intent('attack', 500); assert.equal(turn(loaded, 'strike', false).defeat, true, 'also after loading');
});

// ==================== rooms ====================
test('relic drafts follow elites and every second ordinary fight', () => {
  const run = newRun({ rng: noCrit }), beat = id => { run.startBattle(id); run.enemy.hp = 1; return turn(run, 'strike'); };
  assert.equal(beat('reaver').draft, null); assert.equal(run.mode, 'map');
  const second = beat('siren'); assert.equal(run.mode, 'draft'); assert.equal(new Set(second.draft.options).size, 3);
  refused(run, r => r.pickRelic('no-such-relic'), 'relic'); refused(run, r => r.pickRelic(Object.keys(RELICS).find(id => !second.draft.options.includes(id))), 'relic');
  const got = run.pickRelic(second.draft.options[1]); assert.equal(got.relic, RELICS[second.draft.options[1]]); assert.deepEqual(run.relics, [second.draft.options[1]]); assert.equal(run.mode, 'map');
  assert.ok(!beat('mimic').draft.options.includes(run.relics[0]), 'never one you own');
  const gold = run.gold; assert.deepEqual(run.skipRelic(), { ok: true, gold: SKIP_GOLD }); assert.equal(run.gold, gold + SKIP_GOLD); refused(run, r => r.skipRelic(), 'room');
  run.relics = Object.keys(RELICS); const rich = run.gold; beat('mimic'); assert.equal(run.mode, 'map', 'with every relic on board there is gold instead'); assert.ok(run.gold > rich + SKIP_GOLD);
});

test('treasure, campfire and merchant', () => {
  const visit = (type, options) => { const run = newRun({ rng: noCrit, ...options }), node = run.availableNodes()[0]; node.type = type; delete node.enemyId; run.enterNode(node.id); return run; };
  const chest = visit('treasure'); assert.deepEqual([chest.mode, chest.draft.from, chest.draft.options.length, chest.gold, chest.room.gold], ['draft', 'treasure', 3, 25, 25]);
  assert.equal(visit('treasure', { difficulty: 'hard' }).gold, 31, 'richer gold on Hard');

  const rest = visit('campfire'); rest.hp = 20; refused(rest, r => r.useCampfire('dance'), 'choice'); assert.equal(rest.useCampfire('rest').healed, 28); assert.deepEqual([rest.hp, rest.mode], [48, 'map']); refused(rest, r => r.useCampfire('rest'), 'room');
  const forge = visit('campfire'); assert.equal(forge.useCampfire('forge').power, FORGE_POWER); forge.startBattle('leviathan_lord'); assert.equal(turn(forge, 'strike').dmg, STRIKE_DMG + FORGE_POWER);

  const shop = visit('merchant'); assert.deepEqual(shop.room.stock.map(s => [s.kind, s.price, s.sold]), [['relic', RELIC_PRICE, false], ['relic', RELIC_PRICE, false], ['potion', POTION_PRICE, false]]);
  refused(shop, r => r.buyMerchant(0), 'gold'); refused(shop, r => r.buyMerchant(9), 'item');
  shop.gold = 100; const relic = shop.room.stock[0].id; assert.equal(shop.buyMerchant(0).ok, true); assert.deepEqual([shop.gold, shop.relics], [45, [relic]]); refused(shop, r => r.buyMerchant(0), 'sold');
  shop.potions = MAX_POTIONS; refused(shop, r => r.buyMerchant(2), 'full'); shop.potions = 2; shop.buyMerchant(2); assert.deepEqual([shop.gold, shop.potions], [20, 3]);
  assert.deepEqual(shop.leaveRoom(), { ok: true }); assert.equal(shop.mode, 'map');
});

// ==================== whole runs ====================
test('whole runs end, and every tier can be won', () => {
  for (const difficulty of TIERS) {
    let wins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const run = playOut(newRun({ difficulty, seed }), seeded(seed * 97)); if (!run.won) continue;
      wins++; assert.deepEqual([run.act, run.floor, run.stats.bosses, run.stats.floors, run.hp > 0], [3, FLOORS, 3, FLOORS, true]);
    }
    assert.ok(wins >= { easy: 40, medium: 38, hard: 30, extreme: 8 }[difficulty], `${difficulty}: ${wins} of 40 with right answers`);
  }
  const guessed = TIERS.map(difficulty => { let wins = 0; for (let seed = 1; seed <= 40; seed++) wins += playOut(newRun({ difficulty, seed }), seeded(seed), 1 / 3).won; return wins; });
  assert.ok(guessed[1] === 0 && guessed[2] === 0 && guessed[3] === 0 && guessed[0] <= 8, `guessing does not win: ${guessed}`);
});

test('a loaded game is the same game: saved after every step, both go on identically', () => {
  for (const difficulty of TIERS) for (const seed of [3, 11, 29]) {
    const run = newRun({ difficulty, seed }), luck = seeded(seed), modes = new Set();
    for (let i = 0; !run.over; i++) {
      assert.ok(i < 2000); modes.add(run.mode);
      const text = JSON.stringify(run), twin = DungeonRun.fromJSON(JSON.parse(text), ITEMS, BAND9_UPGRADES);
      assert.ok(twin instanceof DungeonRun); assert.equal(JSON.stringify(twin), text);
      const a = 1000 + i, one = step(run, seeded(a), 0.85), two = step(twin, seeded(a), 0.85);
      assert.deepEqual(two, one); assert.equal(JSON.stringify(twin), JSON.stringify(run)); luck();
    }
    assert.ok(modes.has('map') && modes.has('battle'));
  }
  const run = fight('reaver', { rng: null }), saved = run.toJSON(); turn(run, 'strike'); assert.equal(saved.battle.enemy.hp, ENEMIES.reaver.hp, 'a save does not change with the run');
});

test('a broken or foreign save gives null, not half a dungeon', () => {
  const good = fight('reaver', { rng: null }).toJSON(), load = d => DungeonRun.fromJSON(d, ITEMS, BAND9_UPGRADES);
  assert.ok(load(good)); assert.ok(load({ runState: good }), 'a memory card slot works as it is'); assert.ok(DungeonRun.fromJSON(good), 'the words are found without help');
  for (const bad of [null, undefined, 'x', {}, [], { ...good, v: 2 }, { ...good, map: [] }, { ...good, map: undefined }, { ...good, difficulty: 'nope' }, { ...good, mode: 'party' }, { ...good, position: 'nowhere' }, { ...good, battle: null }, { ...good, battle: { enemy: { id: 'ghost' } } }, { ...good, hp: null }, { runState: null }]) assert.equal(load(bad), null);
  assert.deepEqual(load({ ...good, relics: ['lantern', 'gone'] }).relics, ['lantern']);
  const gone = load({ ...good, decks: { items: ['deleted-1', ITEMS[4].id], upgrades: [] } }); assert.equal(gone.buildChallenge('strike').item.id, ITEMS[4].id, 'a phrase that no longer exists is passed over');
  assert.equal(new DungeonRun(ITEMS.slice(0, 20), BAND9_UPGRADES, { difficulty: 'hard' }).difficulty, 'hard');
});

// ==================== memory card ====================
for (const place of ['in the browser', 'without storage']) test(`three slots and an automatic save, ${place}`, () => {
  const check = () => {
    for (let i = 0; i < SLOT_COUNT; i++) deleteSlot(i); clearAuto();
    assert.equal(SLOT_COUNT, 3); assert.deepEqual(listSlots(), [null, null, null]); assert.equal(hasAnySave(), false); assert.equal(loadAuto(), null);
    const run = newRun({ difficulty: 'hard' }); run.enterNode(run.availableNodes()[0].id); run.gold = 42; run.relics.push('lantern', 'coin');
    const before = Date.now(), saved = saveToSlot(1, run);
    assert.deepEqual(Object.keys(saved).sort(), ['act', 'difficulty', 'floor', 'gold', 'hp', 'maxHp', 'meta', 'relicsCount', 'runState', 'savedAt', 'score', 'slot', 'title']);
    assert.deepEqual([saved.slot, saved.difficulty, saved.act, saved.floor, saved.hp, saved.maxHp, saved.gold, saved.relicsCount, saved.score, saved.title], [1, 'hard', 1, 1, 75, 75, 42, 2, 0, 'Act 1 · Floor 1 · Hard']);
    assert.ok(saved.savedAt >= before && saved.savedAt <= Date.now());
    assert.deepEqual(listSlots(), [null, saved, null]); assert.deepEqual(loadFromSlot(1), saved); assert.equal(hasAnySave(), true);
    assert.equal(JSON.stringify(DungeonRun.fromJSON(loadFromSlot(1).runState, ITEMS, BAND9_UPGRADES)), JSON.stringify(run));
    run.gold = 99; assert.equal(loadFromSlot(1).gold, 42, 'a save does not follow the run');

    saveAuto({ runState: run.toJSON(), title: 'My run', meta: { island: 'health' } }); const auto = loadAuto();
    assert.deepEqual([auto.slot, auto.gold, auto.title, auto.meta], [-1, 99, 'My run', { island: 'health' }]);
    const copied = saveToSlot(0, auto); assert.deepEqual([copied.slot, copied.gold, copied.runState], [0, 99, auto.runState], 'the menu copies the automatic save into a slot');
    assert.equal(saveToSlot(2, { ...auto, gold: 1, relicsCount: 0 }).gold, 99, 'the run knows better than an old summary');

    assert.deepEqual([deleteSlot(0), deleteSlot(0), deleteSlot(1), deleteSlot(2)], [true, false, true, true]); assert.deepEqual(listSlots(), [null, null, null]); assert.equal(hasAnySave(), true, 'the automatic save is left');
    for (const odd of [-1, 3, 1.5, '1', null, undefined]) { assert.equal(saveToSlot(odd, run), null); assert.equal(loadFromSlot(odd), null); assert.equal(deleteSlot(odd), false); }
    for (const nothing of [null, undefined, 'x']) assert.equal(saveToSlot(0, nothing), null);
    assert.equal(loadFromSlot(0), null); assert.ok(loadAuto(), 'a wrong slot number never touches the automatic save');
    run.over = true; assert.equal(saveAuto(run), null); assert.equal(hasAnySave(), false, 'a finished run cannot be continued');
    const point = saveToSlot(0, { difficulty: 'easy', act: 1, floor: 1, hp: 90, maxHp: 90, relics: [], checkpointOnly: true }); assert.deepEqual([point.runState, point.checkpointOnly, point.hp], [null, true, 90]); deleteSlot(0);
  };
  if (place === 'in the browser') withStorage(check); else check();
});

test('a damaged card reads as empty, and a full one keeps the older save and says so', () => withStorage((kept, storage) => {
  const run = newRun(); run.gold = 5; saveToSlot(0, run); saveAuto(run); assert.equal(kept.size, 4 - 2);
  const [key] = [...kept.keys()]; kept.set(key.replace('_1_', '_2_'), '{"slot":'); kept.set(key.replace('_1_', '_3_'), '[1]');
  assert.deepEqual(listSlots().map(Boolean), [true, false, false]);
  run.gold = 6; storage.full = true; assert.equal(saveToSlot(0, run), false); assert.equal(saveAuto(run), false); assert.deepEqual([loadFromSlot(0).gold, loadAuto().gold], [5, 5]);
}));

// ==================== the files ====================
test('the files keep the house rules', () => {
  for (const file of ['dungeon-rules.js', 'slots.js']) {
    const src = readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8');
    assert.ok(!/speechSynthesis|https?:\/\/|[İı]/.test(src), file); assert.ok(!/\b(document|window|navigator)\b\s*[.?[]/.test(src), `${file} needs no screen`);
  }
});
