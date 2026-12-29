// The Sunken Archipelago: the rules of the dungeon roguelike without a screen, tested in build/dungeon.test.mjs.
//
// How a screen uses it
//   const run = new DungeonRun({ items: ITEMS, upgrades: BAND9_UPGRADES, difficulty: 'medium' });
//   run.mode      'map' → availableNodes(), enterNode(id)
//                 'battle' → buildChallenge(action), resolvePlayerTurn({ action, right, fast })
//                 'draft' → run.draft.options (relic ids), pickRelic(id) or skipRelic()   (after a fight, or a treasure room)
//                 'campfire' → useCampfire('rest' | 'forge')
//                 'merchant' → run.room.stock, buyMerchant(index), then leaveRoom()
//                 'won' | 'lost' → run.over is true, run.won tells which
//   run.battle    is there exactly while a fight is on: { enemy, turn, … }; run.enemy is a short way to its enemy.
//   Every method that can be refused returns { ok: false, reason } and changes nothing.
//   run.toJSON() is plain data. DungeonRun.fromJSON(data, items, upgrades) goes on from the same point, with the same luck.
import { shuffle, question, fill, firstLetters } from './rules.js';
import { ITEMS } from './words.js';
import { BAND9_UPGRADES } from './content-extra.js';

// ==================== difficulty ====================
export const DIFF_KEY = 'voyage_difficulty_v1';
export const DIFFICULTIES = {
  easy: { id: 'easy', name: 'Easy', band: 'Band 6.0', desc: 'Forgiving enemies, 3 healing tonics, and gentle lexical hints.', enemyHp: 0.75, enemyDmg: 0.75, potions: 3, maxHp: 90, scoreMult: 0.85, hints: true, enrage: false },
  medium: { id: 'medium', name: 'Medium', band: 'Band 7.0', desc: 'Balanced IELTS Band 7 dungeon trek with tactical intent reads.', enemyHp: 1.0, enemyDmg: 1.0, potions: 2, maxHp: 80, scoreMult: 1.0, hints: false, enrage: false },
  hard: { id: 'hard', name: 'Hard', band: 'Band 8.0', desc: 'Fierce guardians, tougher shields, and richer relic gold.', enemyHp: 1.3, enemyDmg: 1.3, potions: 2, maxHp: 75, scoreMult: 1.4, hints: false, enrage: false },
  extreme: { id: 'extreme', name: 'Extreme', band: 'Band 9.0', desc: 'Nightmare Iron-Navigator trial: enraged bosses, harsh penalties, 2× score.', enemyHp: 1.65, enemyDmg: 1.65, potions: 1, maxHp: 68, scoreMult: 2.0, hints: false, enrage: true },
};
const known = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);
export const getDifficulty = id => DIFFICULTIES[known(DIFFICULTIES, id) ? id : 'medium'];

// The choice is one plain word in localStorage, because js/sail.js reads the same key. Without storage it lasts for the visit.
let chosen = 'medium';
export function readDifficulty() {
  try { const id = localStorage.getItem(DIFF_KEY); if (known(DIFFICULTIES, id)) return id; } catch (_) { /* no storage */ }
  return chosen;
}
export function saveDifficulty(id) {
  chosen = getDifficulty(id).id;
  try { localStorage.setItem(DIFF_KEY, chosen); } catch (_) { /* no storage */ }
  return chosen;
}

// ==================== numbers of a fight ====================
export const MAX_FOCUS = 3;
export const START_FOCUS = 1;
export const SKILL_COST = 2;
export const STRIKE_DMG = 14;
export const SKILL_DMG = 24;         // always a critical hit, so 36 before relics
export const GUARD_SHIELD = 14;
export const POTION_HEAL = 28;
export const MAX_POTIONS = 5;
export const CRIT_MULT = 1.5;
export const CRIT_CHANCE = 0.1;
export const FAST_CRIT = 0.1;        // added when the answer was fast
export const FAST_SECONDS = 4;       // the screen measures it and passes fast: true
export const VULNERABLE_MULT = 1.3;
export const VULNERABLE_TURNS = 2;   // the player's next two turns
export const SKILL_BURN = 4;
export const WEAK_MULT = 0.75;
export const REST_HEAL = 0.35;
export const FORGE_POWER = 4;
export const SKIP_GOLD = 25;
export const RELIC_PRICE = 55;
export const POTION_PRICE = 25;
export const FLOORS = 12;
const ENRAGE_MULT = 1.2;             // Extreme: a boss in its second phase
const PENALTY_MULT = 1.25;           // Extreme: the hit that follows a wrong answer
const GOLD_MULT = { hard: 1.25, extreme: 1.25 };
const RETRY_AFTER = 3;               // a missed phrase comes back this many questions later

// ==================== relics ====================
export const RELICS = {
  compass: { id: 'compass', name: 'Brass Compass', icon: '🧭', desc: '+25% critical chance when you answer in under 4 seconds.' },
  lantern: { id: 'lantern', name: 'Barnaby’s Lantern', icon: '🏮', desc: 'Heal 8 HP after every victory.' },
  aegis: { id: 'aegis', name: 'Aegis of Precision', icon: '🛡️', desc: 'Start every battle with 12 Shield.' },
  crown: { id: 'crown', name: 'Lexicon Crown', icon: '👑', desc: 'Band 9 Skills deal 40% more damage.' },
  spyglass: { id: 'spyglass', name: 'Captain’s Spyglass', icon: '🔭', desc: 'Easy and Medium: one wrong option is crossed out. Hard and Extreme: right answers deal 15% more damage.' },
  hourglass: { id: 'hourglass', name: 'Tide Hourglass', icon: '⏳', desc: 'Start every battle with 1 extra Focus.' },
  anchor: { id: 'anchor', name: 'Iron Anchor', icon: '⚓', desc: 'Guard gives 6 more Shield and reflects 6 damage when the enemy attacks.' },
  quill: { id: 'quill', name: 'Crimson Quill', icon: '🪶', desc: 'Each right answer in a row adds 4 damage to the next one, up to 20.' },
  chalice: { id: 'chalice', name: 'Harbour Chalice', icon: '🏆', desc: 'Tonics heal 14 more HP.' },
  helm: { id: 'helm', name: 'Golden Helm', icon: '☸️', desc: '+18 maximum HP, filled at once.' },
  bell: { id: 'bell', name: 'Storm Bell', icon: '🔔', desc: 'Interrupting a boss ultimate deals 20 more shock damage.' },
  coin: { id: 'coin', name: 'Doubloon Charm', icon: '🪙', desc: '+35% Gold from battles.' },
  feather: { id: 'feather', name: 'Albatross Feather', icon: '🕊️', desc: 'Once per run, survive a deadly hit with 10 HP.' },
  tome: { id: 'tome', name: 'Collocation Tome', icon: '📕', desc: 'Strike sets 4 Burn on the enemy.' },
  sextant: { id: 'sextant', name: 'Sextant of Clarity', icon: '📐', desc: 'Band 9 Skills cost 1 Focus less.' },
  pearl: { id: 'pearl', name: 'Abyssal Pearl', icon: '🦪', desc: 'The first successful Guard of each battle heals 8 HP.' },
  banner: { id: 'banner', name: 'Galleon Banner', icon: '🚩', desc: 'Start every battle with 1 extra Focus and 6 Shield.' },
  astrolabe: { id: 'astrolabe', name: 'Band 9 Astrolabe', icon: '🌟', desc: '+20% damage and +25% score.' },
};
const QUILL_STACKS = 5;

// ==================== enemies ====================
// moves: [type, name, weight] · attack 1× · heavy 1.6× · debuff 0.6×, takes 1 Focus and weakens the next turn · fortify gives shield
// A boss in its second phase follows its cycle, so that a player can learn it.
// Health and damage are set by simulated runs (29.12.2026): with sensible play Medium is won about 8 times in 10 at 70% right
// answers, Hard 7 in 10 at 80%, Extreme 2 in 10 at 90%. Raise dmg with care: Extreme multiplies it by almost two.
export const ENEMIES = {
  reaver: { id: 'reaver', name: 'Barnacle Reaver', act: 1, role: 'normal', hp: 40, dmg: 6, shield: 10, gold: 16, score: 100, desc: 'A drowned buccaneer who strikes hard and simply.', moves: [['attack', 'Rusted Sabre', 5], ['heavy', 'Hull Splitter', 2], ['fortify', 'Barnacle Shell', 2]] },
  siren: { id: 'siren', name: 'Mist Siren', act: 1, role: 'normal', hp: 34, dmg: 6, shield: 8, gold: 16, score: 100, desc: 'Her song takes your Focus before her claws take your health.', moves: [['attack', 'Salt Claws', 4], ['debuff', 'Song of Doubt', 3], ['heavy', 'Shrieking Wave', 2]] },
  mimic: { id: 'mimic', name: 'Gilded Mimic', act: 1, role: 'elite', hp: 60, dmg: 8, shield: 14, gold: 34, score: 220, desc: 'Not every treasure chest wants to be opened.', moves: [['attack', 'Brass Bite', 4], ['heavy', 'Lid Slam', 3], ['fortify', 'Lock Down', 2]] },
  reef_kraken: {
    id: 'reef_kraken', name: 'The Reef Kraken', act: 1, role: 'boss', hp: 108, dmg: 8, shield: 16, gold: 55, score: 500, desc: 'Six arms, one reef, and no patience.',
    moves: [['attack', 'Tentacle Lash', 4], ['heavy', 'Crushing Coil', 2], ['fortify', 'Coral Hide', 1]],
    phase2: { title: 'Tide Armour', shield: 18, ultimate: { name: 'Abyssal Surge', mult: 2.2, hits: 1 }, cycle: [['ultimate'], ['attack', 'Tentacle Lash'], ['heavy', 'Crushing Coil'], ['attack', 'Ink Whip']] },
  },
  phantom: { id: 'phantom', name: 'Phantom Lexicon', act: 2, role: 'normal', hp: 50, dmg: 8, shield: 12, gold: 20, score: 140, desc: 'A book of half-remembered words that bites.', moves: [['attack', 'Paper Cut', 4], ['debuff', 'Erase Meaning', 3], ['fortify', 'Closed Cover', 2]] },
  corsair: { id: 'corsair', name: 'Drowned Corsair', act: 2, role: 'normal', hp: 56, dmg: 8, shield: 12, gold: 20, score: 140, desc: 'He still fights the war he lost.', moves: [['attack', 'Boarding Slash', 5], ['heavy', 'Powder Shot', 3], ['fortify', 'Rigging Cover', 1]] },
  golem: { id: 'golem', name: 'Coral Sentinel', act: 2, role: 'elite', hp: 83, dmg: 9, shield: 20, gold: 40, score: 300, desc: 'A gate that learned to walk.', moves: [['attack', 'Stone Fist', 4], ['heavy', 'Reef Hammer', 3], ['fortify', 'Coral Bulwark', 3]] },
  mist_admiral: {
    id: 'mist_admiral', name: 'Admiral Dreadfog', act: 2, role: 'boss', hp: 144, dmg: 9, shield: 20, gold: 65, score: 700, desc: 'His fleet is gone. His orders are not.',
    moves: [['attack', 'Officer’s Rapier', 4], ['heavy', 'Broadside', 2], ['debuff', 'Fog of Doubt', 2]],
    phase2: { title: 'Shield Wall', shield: 24, ultimate: { name: 'Cannon Barrage', mult: 2.3, hits: 3 }, cycle: [['ultimate'], ['fortify', 'Shield Wall'], ['attack', 'Officer’s Rapier'], ['heavy', 'Broadside']] },
  },
  wraith: { id: 'wraith', name: 'Syntax Wraith', act: 3, role: 'normal', hp: 65, dmg: 9, shield: 14, gold: 24, score: 180, desc: 'It pulls sentences apart, then sailors.', moves: [['attack', 'Severed Clause', 4], ['debuff', 'Tangled Syntax', 3], ['heavy', 'Full Stop', 2]] },
  serpent: { id: 'serpent', name: 'Trench Serpent', act: 3, role: 'normal', hp: 72, dmg: 10, shield: 14, gold: 24, score: 180, desc: 'Longer than the anchor chain, and faster.', moves: [['attack', 'Trench Bite', 5], ['heavy', 'Tail Sweep', 3], ['fortify', 'Coiled Scales', 1]] },
  warden_elite: { id: 'warden_elite', name: 'Obsidian Keeper', act: 3, role: 'elite', hp: 104, dmg: 11, shield: 24, gold: 48, score: 380, desc: 'It keeps the vault, and everyone who came for it.', moves: [['attack', 'Obsidian Edge', 4], ['heavy', 'Vault Door', 3], ['fortify', 'Black Glass', 2], ['debuff', 'Lights Out', 2]] },
  leviathan_lord: {
    id: 'leviathan_lord', name: 'The Band-9 Leviathan Warden', act: 3, role: 'boss', hp: 189, dmg: 11, shield: 24, gold: 100, score: 1200, desc: 'The last examiner. It has read every excuse.',
    moves: [['attack', 'Examiner’s Gaze', 4], ['heavy', 'Tidal Verdict', 3], ['debuff', 'Time Pressure', 2]],
    phase2: { title: 'Storm Mantle', shield: 28, ultimate: { name: 'Exam Tempest', mult: 2.4, hits: 1 }, cycle: [['ultimate'], ['heavy', 'Tidal Verdict'], ['debuff', 'Time Pressure'], ['attack', 'Examiner’s Gaze']] },
  },
};
export const ACTS = [
  { id: 1, act: 1, numeral: 'I', name: 'The Sunken Reef', desc: 'Green light, broken hulls, and something with arms.', enemies: ['reaver', 'siren'], elite: 'mimic', boss: 'reef_kraken' },
  { id: 2, act: 2, numeral: 'II', name: 'The Mist Catacombs', desc: 'Flooded halls where old orders are still followed.', enemies: ['phantom', 'corsair'], elite: 'golem', boss: 'mist_admiral' },
  { id: 3, act: 3, numeral: 'III', name: 'Abyssal Lighthouse Vault', desc: 'The lamp at the bottom of the sea, and its warden.', enemies: ['wraith', 'serpent'], elite: 'warden_elite', boss: 'leviathan_lord' },
];
const HIT = { attack: 1, heavy: 1.6, debuff: 0.6 };

// ==================== the map ====================
// Twelve rows: three rows of two or three rooms and a boss, three times. Columns are 0–2, a boss stands in the middle.
// Paths never cross, every room can be reached, and every path ends at the boss of its act.
export function generateDungeonMap(rng = Math.random) {
  const pick = list => list[Math.floor(rng() * list.length)], map = [];
  const finds = shuffle(['treasure', 'merchant', pick(['treasure', 'merchant'])], rng); // both kinds are in every map
  let boss = null;
  ACTS.forEach((a, i) => {
    const extra = () => pick(['combat', 'treasure', 'merchant', 'elite']);
    const rows = [
      i ? ['combat', pick(['combat', 'treasure', 'merchant']), 'combat'] : ['combat', 'combat', 'combat'],
      [finds[i], pick(['combat', 'elite']), extra()],
      ['campfire', pick(['combat', 'elite']), pick(['campfire', 'merchant', 'combat'])],
    ].map(types => types.slice(0, 2 + Math.floor(rng() * 2)));
    if (!rows.flat().includes('elite')) rows[2][1] = 'elite'; // an elite waits in every act
    const foes = shuffle(a.enemies, rng);
    const nodes = rows.map((types, r) => {
      const row = i * 4 + r, cols = types.length === 3 ? [0, 1, 2] : [0, 2];
      return shuffle(types, rng).map((type, n) => {
        const node = { id: `a${a.id}-r${row}-c${cols[n]}`, act: a.id, row, col: cols[n], type, next: [], visited: false };
        if (type === 'combat') node.enemyId = foes[(r + n) % foes.length];
        if (type === 'elite') node.enemyId = a.elite;
        return node;
      });
    });
    const end = { id: `a${a.id}-r${i * 4 + 3}-c1`, act: a.id, row: i * 4 + 3, col: 1, type: 'boss', next: [], visited: false, enemyId: a.boss };
    if (boss) boss.next = nodes[0].map(n => n.id);
    weave(nodes[0], nodes[1], rng); weave(nodes[1], nodes[2], rng);
    for (const n of nodes[2]) n.next = [end.id];
    map.push(...nodes.flat(), end); boss = end;
  });
  return map;
}
// Walks both rows from left to right, so that no path crosses another, and leaves at least one real choice.
function weave(from, to, rng) {
  let i = 0, j = 0; from[0].next.push(to[0].id);
  while (i < from.length - 1 || j < to.length - 1) {
    const luck = rng(), down = i < from.length - 1, right = j < to.length - 1;
    if (right && (!down || luck < 0.75)) j++;
    if (down && (!right || luck >= 0.5)) i++;
    from[i].next.push(to[j].id);
  }
  if (from.some(n => n.next.length > 1)) return;
  const k = from.findIndex((n, at) => from[at + 1] && from[at + 1].next[0] !== n.next[0]);
  from[k].next.push(from[k + 1].next[0]);
}

// ==================== a run ====================
const SAVE_VERSION = 1;
const FIELDS = ['difficulty', 'seed', 'mode', 'act', 'floor', 'position', 'map', 'room', 'draft', 'battle', 'hp', 'maxHp', 'shield', 'focus', 'gold', 'score', 'potions',
  'power', 'relics', 'streak', 'weak', 'fights', 'featherUsed', 'over', 'won', 'missed', 'stats', 'decks', 'lastRight'];
const MODES = ['map', 'battle', 'draft', 'campfire', 'merchant', 'won', 'lost'];
const copy = data => JSON.parse(JSON.stringify(data));
const no = reason => ({ ok: false, reason });

export class DungeonRun {
  // new DungeonRun({ items, upgrades, difficulty, seed, rng }) or new DungeonRun(items, upgrades, { difficulty, seed, rng })
  constructor(first = {}, upgrades, options) {
    const o = Array.isArray(first) ? { ...options, items: first, upgrades } : first || {};
    this.content(o.items, o.upgrades);
    this.luck(o.rng);
    this.seed = Number.isFinite(o.seed) ? o.seed | 0 : Math.floor(Math.random() * 2 ** 32) | 0;
    const d = getDifficulty(o.difficulty?.id ?? o.difficulty);
    this.difficulty = d.id;
    this.hp = this.maxHp = d.maxHp; this.potions = d.potions;
    this.shield = 0; this.focus = 0; this.gold = 0; this.score = 0; this.power = 0; this.relics = [];
    this.streak = 0; this.weak = 0; this.fights = 0; this.featherUsed = false;
    this.act = 1; this.floor = 1; this.position = null; this.mode = 'map';
    this.room = null; this.draft = null; this.battle = null; this.over = false; this.won = false;
    this.missed = []; this.decks = { items: [], upgrades: [] }; this.lastRight = -1;
    this.stats = { answered: 0, right: 0, fast: 0, crits: 0, bestStreak: 0, floors: 0, battles: 0, elites: 0, bosses: 0, interrupts: 0, potions: 0, dealt: 0, taken: 0 };
    this.map = generateDungeonMap(this.rng);
  }
  content(items, upgrades) {
    this.items = items?.length ? items : ITEMS; this.upgrades = upgrades?.length ? upgrades : BAND9_UPGRADES;
    this.byId = { items: new Map(this.items.map(i => [i.id, i])), upgrades: new Map(this.upgrades.map(u => [u.id, u])) };
  }
  // The seed moves with every throw and is saved, so loading a game does not change what comes next.
  luck(rng) {
    this.rng = rng || (() => {
      this.seed = (this.seed + 0x6D2B79F5) | 0;
      let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
  }

  get diff() { return getDifficulty(this.difficulty); }
  get enemy() { return this.battle?.enemy || null; }
  get maxFocus() { return MAX_FOCUS; }
  get skillCost() { return SKILL_COST - (this.has('sextant') ? 1 : 0); }
  get accuracy() { return this.stats.answered ? Math.round(this.stats.right / this.stats.answered * 100) : 0; }
  has(relicId) { return this.relics.includes(relicId); }
  node(id) { return this.map.find(n => n.id === id) || null; }

  // ---------- saving ----------
  toJSON() { return copy({ v: SAVE_VERSION, ...Object.fromEntries(FIELDS.map(k => [k, this[k]])) }); }
  // null when the data is not a run we can go on with, so a broken save never opens half a dungeon.
  static fromJSON(data, items, upgrades, { rng } = {}) {
    const d = data?.runState || data;
    if (!d || d.v !== SAVE_VERSION || FIELDS.some(k => d[k] === undefined) || !known(DIFFICULTIES, d.difficulty) || !MODES.includes(d.mode)) return null;
    if (!Array.isArray(d.map) || !d.map.length || !Array.isArray(d.relics) || !(d.maxHp > 0) || !Number.isFinite(d.hp)) return null;
    if (d.position && !d.map.some(n => n.id === d.position)) return null;
    if ((d.mode === 'battle') !== !!d.battle || (d.battle && !known(ENEMIES, d.battle.enemy?.id))) return null;
    const run = new DungeonRun({ items, upgrades, difficulty: d.difficulty, rng });
    Object.assign(run, copy(Object.fromEntries(FIELDS.map(k => [k, d[k]]))));
    run.relics = run.relics.filter(id => known(RELICS, id));
    return run;
  }

  // ---------- moving ----------
  availableNodes() {
    if (this.mode !== 'map') return [];
    const here = this.position && this.node(this.position);
    return here ? here.next.map(id => this.node(id)) : this.map.filter(n => n.row === 0);
  }
  enterNode(nodeId) {
    if (this.mode !== 'map') return no(this.over ? 'over' : 'room');
    const node = this.availableNodes().find(n => n.id === nodeId); if (!node) return no('path');
    node.visited = true; this.position = node.id; this.act = node.act; this.floor = node.row + 1;
    this.room = { type: node.type, nodeId: node.id };
    if (node.enemyId) this.startBattle(node.enemyId, node.type === 'boss');
    else {
      this.stats.floors++; this.points(25); this.mode = node.type;
      if (node.type === 'treasure') { this.room.gold = this.earn(20 + this.act * 5); this.offer('treasure'); }
      if (node.type === 'merchant') this.room.stock = this.stock();
    }
    return { ok: true, type: node.type, node, room: this.room, battle: this.battle, draft: this.draft };
  }
  leaveRoom() {
    if (this.mode === 'battle') return no('battle');
    if (this.over) return no('over');
    if (this.mode === 'draft') return this.skipRelic();
    return this.toMap();
  }
  toMap() {
    const here = this.position && this.node(this.position);
    this.mode = 'map'; this.room = null; this.draft = null;
    if (here?.type === 'boss') this.act = Math.min(ACTS.length, here.act + 1);
    return { ok: true };
  }

  // ---------- rooms ----------
  earn(gold) { const g = Math.round(gold * (GOLD_MULT[this.difficulty] || 1)); this.gold += g; return g; }
  points(n) { const s = Math.round(n * this.diff.scoreMult * (this.has('astrolabe') ? 1.25 : 1)); this.score += s; return s; }
  heal(n) { const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + Math.round(n)); return this.hp - before; }
  freshRelics(n) { return shuffle(Object.keys(RELICS).filter(id => !this.has(id)), this.rng).slice(0, n); }
  offer(from) {
    const options = this.freshRelics(3);
    if (!options.length) { this.gold += SKIP_GOLD; this.toMap(); return; } // every relic is on board already
    this.draft = { from, options }; this.mode = 'draft';
  }
  own(id) { this.relics.push(id); if (id === 'helm') { this.maxHp += 18; this.hp += 18; } return RELICS[id]; }
  pickRelic(relicId) {
    if (this.mode !== 'draft') return no('room');
    if (!this.draft.options.includes(relicId)) return no('relic');
    const relic = this.own(relicId); this.toMap();
    return { ok: true, relic };
  }
  skipRelic() {
    if (this.mode !== 'draft') return no('room');
    this.gold += SKIP_GOLD; this.toMap();
    return { ok: true, gold: SKIP_GOLD };
  }
  useCampfire(choice) {
    if (this.mode !== 'campfire') return no('room');
    if (choice !== 'rest' && choice !== 'forge') return no('choice');
    const out = { ok: true, choice, healed: 0, power: 0 };
    if (choice === 'rest') out.healed = this.heal(this.maxHp * REST_HEAL); else out.power = this.power += FORGE_POWER;
    this.toMap();
    return out;
  }
  stock() {
    return [...this.freshRelics(2).map(id => ({ kind: 'relic', ...RELICS[id], price: RELIC_PRICE, sold: false })),
      { kind: 'potion', id: 'potion', name: 'Healing Tonic', icon: '🧪', desc: `One more tonic: heals ${POTION_HEAL} HP and does not use your turn.`, price: POTION_PRICE, sold: false }];
  }
  buyMerchant(index) {
    if (this.mode !== 'merchant') return no('room');
    const item = this.room.stock[index]; if (!item) return no('item');
    if (item.sold) return no('sold');
    if (item.kind === 'potion' && this.potions >= MAX_POTIONS) return no('full');
    if (this.gold < item.price) return no('gold');
    this.gold -= item.price; item.sold = true;
    if (item.kind === 'potion') this.potions++; else this.own(item.id);
    return { ok: true, item };
  }

  // ---------- a battle ----------
  startBattle(enemyId, isBoss = ENEMIES[enemyId]?.role === 'boss') {
    if (this.over) return no('over');
    if (!known(ENEMIES, enemyId)) return no('enemy');
    const e = ENEMIES[enemyId], d = this.diff, hp = Math.round(e.hp * d.enemyHp);
    this.mode = 'battle'; this.draft = null; this.weak = 0;
    this.shield = (this.has('aegis') ? 12 : 0) + (this.has('banner') ? 6 : 0);
    this.focus = Math.min(MAX_FOCUS, START_FOCUS + (this.has('hourglass') ? 1 : 0) + (this.has('banner') ? 1 : 0));
    this.battle = {
      enemy: { id: e.id, name: e.name, role: e.role, act: e.act, isBoss, hp, maxHp: hp, dmg: Math.round(e.dmg * d.enemyDmg), shield: 0, phase: 1, burn: 0, vulnerable: 0, step: 0, gathering: false, intent: null },
      isBoss, turn: 1, guarded: false, reflect: 0, challenges: {},
    };
    this.rollIntent();
    return { ok: true, battle: this.battle };
  }

  // What the enemy will do after the player's turn. The numbers on it are the ones that will be used.
  rollIntent() {
    const foe = this.battle.enemy, e = ENEMIES[foe.id];
    if (foe.phase === 2) { const [type, name] = e.phase2.cycle[foe.step++ % e.phase2.cycle.length]; foe.intent = this.intent(type, name); return; }
    const moves = e.moves.filter(m => m[0] === 'attack' || m[0] !== foe.intent?.type); // only a plain attack may come twice running
    let at = this.rng() * moves.reduce((sum, m) => sum + m[2], 0);
    const [type, name] = moves.find(m => (at -= m[2]) < 0) || moves[0];
    foe.intent = this.intent(type, name);
  }
  intent(type, name) {
    const foe = this.battle.enemy, e = ENEMIES[foe.id], ult = type === 'ultimate' ? e.phase2.ultimate : null;
    const out = { type, name: ult ? ult.name : name, dmg: 0, hits: ult ? ult.hits : 1, shield: 0, interruptible: !!ult };
    if (type === 'fortify') out.shield = Math.round(e.shield * this.diff.enemyHp);
    else out.dmg = Math.max(1, Math.round(foe.dmg * (ult ? ult.mult : HIT[type] * (0.9 + this.rng() * 0.2)) * (this.diff.enrage && foe.phase === 2 ? ENRAGE_MULT : 1)));
    out.label = out.shield ? `${out.name} +${out.shield}` : `${out.name} ${out.dmg}`;
    out.desc = {
      attack: `Deals ${out.dmg} damage.`, heavy: `A heavy blow: ${out.dmg} damage.`, fortify: `Raises ${out.shield} Shield.`,
      debuff: `Deals ${out.dmg} damage, takes 1 Focus and weakens your next turn.`, ultimate: `Deals ${out.dmg} damage. Break it with a Band 9 Skill!`,
    }[type];
    return out;
  }

  // ---------- questions ----------
  canUse(action) {
    if (action === 'potion') return !this.over && this.potions > 0 && this.hp < this.maxHp;
    return this.mode === 'battle' && ['strike', 'guard', 'skill'].includes(action) && (action !== 'skill' || this.focus >= this.skillCost);
  }
  draw(kind) {
    const all = this.byId[kind], deck = this.decks[kind];
    for (;;) {
      if (!deck.length) deck.push(...shuffle([...all.keys()], this.rng));
      const id = deck.shift(); if (all.has(id)) return all.get(id);
    }
  }
  // Asking again in the same turn gives the same question: nobody shops around for an easier one. null when the action cannot be used.
  buildChallenge(action) {
    if (!['strike', 'guard', 'skill'].includes(action) || !this.canUse(action)) return null;
    const ready = this.battle.challenges[action]; if (ready) return ready;
    const q = action === 'skill' ? this.upgradeQuestion() : this.phraseQuestion(action);
    this.lastRight = q.right;
    const wrong = [0, 1, 2].filter(i => i !== q.right), help = this.has('spyglass') && ['easy', 'medium'].includes(this.difficulty);
    Object.assign(q, { action, answer: q.options[q.right], hint: this.diff.hints ? q.hint : null, eliminated: help ? wrong[Math.floor(this.rng() * wrong.length)] : -1 });
    return this.battle.challenges[action] = q;
  }
  phraseQuestion(action) {
    const item = this.draw('items'), q = question(item, action === 'guard' ? 'form' : 'sentence', this.rng, this.lastRight);
    return {
      kind: q.kind, title: action === 'guard' ? 'Parry the broken forms: which one is correct?' : 'Strike with the right collocation',
      prompt: q.text, options: q.options, right: q.right, full: fill(item.s, item.p), note: item.def,
      hint: action === 'guard' ? `Its shape: ${firstLetters(item.p)}` : `It means: ${item.def}`,
      item: { id: item.id, p: item.p, tr: item.tr, def: item.def, kind: 'phrase' },
    };
  }
  upgradeQuestion() {
    const u = this.draw('upgrades'), key = u.drill.options[u.drill.right];
    let options = shuffle(u.drill.options, this.rng);
    if (options.indexOf(key) === this.lastRight) options = [...options.slice(1), options[0]];
    return {
      kind: 'upgrade', title: 'Upgrade Band 6 to Band 9', prompt: u.drill.prompt, options, right: options.indexOf(key), full: fill(u.drill.prompt, key), note: u.drill.note,
      hint: `Its shape: ${firstLetters(key)}`, band6: u.band6, band9: u.band9, trap: u.trap,
      item: { id: u.id, p: u.phrase, def: u.drill.note, kind: 'upgrade' },
    };
  }

  // ---------- a turn ----------
  // One turn: what the player did, then what the enemy did (report.enemyTurn, null after a tonic or a victory).
  // The run already stands after both, so a screen shows report first and the run's own numbers at the end.
  resolvePlayerTurn({ action, right, fast = false, item = null } = {}) {
    if (this.over) return no('over');
    if (action === 'potion') return this.drink();
    if (this.mode !== 'battle') return no('room');
    if (!['strike', 'guard', 'skill'].includes(action)) return no('action');
    if (!this.canUse(action)) return no('focus');
    const b = this.battle, foe = b.enemy, hit = right === true;
    const out = {
      ok: true, action, right: hit, fast: hit && !!fast, crit: false, dmg: 0, absorbed: 0, shield: 0, healed: 0, burn: 0, interrupted: false, phaseShift: false,
      enemy: { id: foe.id, name: foe.name, isBoss: foe.isBoss }, enemyTurn: null, victory: false, defeat: false, won: false, reward: null, draft: null,
    };
    if (action === 'skill') this.focus -= this.skillCost;
    this.answer(hit, out.fast, item || b.challenges[action]?.item);
    b.challenges = {}; b.reflect = 0;
    const phase = foe.phase;
    if (hit) { if (action === 'guard') this.guard(out); else this.attack(action, out); }
    if (this.weak) this.weak--;
    if (foe.hp > 0) out.enemyTurn = this.enemyTurn({ staggered: out.interrupted, punished: !hit && this.diff.enrage });
    out.phaseShift = foe.phase !== phase;
    if (foe.hp <= 0) this.win(out); else if (this.hp <= 0) this.lose(out); else b.turn++;
    return out;
  }
  answer(hit, fast, item) {
    const s = this.stats; s.answered++;
    if (hit) {
      this.streak++; s.right++; if (fast) s.fast++; s.bestStreak = Math.max(s.bestStreak, this.streak);
      this.points(10 + Math.min(10, this.streak - 1) + (fast ? 5 : 0));
      return;
    }
    this.streak = 0;
    if (!item?.id) return;
    const kind = this.byId.upgrades.has(item.id) ? 'upgrades' : 'items', deck = this.decks[kind];
    if (this.byId[kind].has(item.id) && !deck.includes(item.id)) deck.splice(RETRY_AFTER, 0, item.id);
    if (!this.missed.some(m => m.id === item.id)) this.missed.push({ id: item.id, p: item.p || item.phrase || '', tr: item.tr || '', def: item.def || item.drill?.note || '', kind: kind === 'upgrades' ? 'upgrade' : 'phrase' });
  }
  gainFocus() { this.focus = Math.min(MAX_FOCUS, this.focus + 1); }
  guard(out) {
    out.shield = GUARD_SHIELD + (this.has('anchor') ? 6 : 0); this.shield += out.shield; this.gainFocus();
    if (this.has('anchor')) this.battle.reflect = 6;
    if (this.has('pearl') && !this.battle.guarded) out.healed = this.heal(8);
    this.battle.guarded = true;
  }
  attack(action, out) {
    const foe = this.battle.enemy, skill = action === 'skill';
    out.crit = skill || this.rng() < CRIT_CHANCE + (out.fast ? FAST_CRIT + (this.has('compass') ? 0.25 : 0) : 0);
    let dmg = skill ? SKILL_DMG : STRIKE_DMG + this.power;
    if (this.has('quill')) dmg += 4 * Math.min(QUILL_STACKS, this.streak - 1);
    if (skill && this.has('crown')) dmg *= 1.4;
    if (this.has('astrolabe')) dmg *= 1.2;
    if (this.has('spyglass') && !['easy', 'medium'].includes(this.difficulty)) dmg *= 1.15;
    if (foe.vulnerable) { dmg *= VULNERABLE_MULT; foe.vulnerable--; }
    if (this.weak) dmg *= WEAK_MULT;
    if (out.crit) { dmg *= CRIT_MULT; this.stats.crits++; }
    dmg = Math.round(dmg);
    if (skill && foe.intent.interruptible) { // the skill breaks the charge, and the armour with it
      out.interrupted = true; foe.shield = 0; this.stats.interrupts++; this.points(50);
      if (this.has('bell')) dmg += 20;
    }
    out.burn = skill ? SKILL_BURN : this.has('tome') ? 4 : 0;
    foe.burn += out.burn;
    if (skill) foe.vulnerable = VULNERABLE_TURNS; else this.gainFocus();
    out.dmg = dmg; out.absorbed = this.wound(dmg);
  }
  // Takes health from the enemy and turns a boss to its second phase at half health. Returns what the shield stopped.
  wound(dmg, { pierce = false } = {}) {
    const foe = this.battle.enemy, absorbed = pierce ? 0 : Math.min(foe.shield, dmg);
    foe.shield -= absorbed; const lost = Math.min(foe.hp, dmg - absorbed); foe.hp -= lost; this.stats.dealt += lost;
    if (foe.isBoss && foe.phase === 1 && foe.hp > 0 && foe.hp <= foe.maxHp * 0.5) {
      const p = ENEMIES[foe.id].phase2;
      foe.phase = 2; foe.step = 0; foe.gathering = true;
      foe.shield += Math.round(p.shield * this.diff.enemyHp);
      this.rollIntent(); this.gainFocus(); // the player's second wind: a fair chance to break the ultimate
    }
    return absorbed;
  }

  // The enemy does what it showed. A boss that has just changed phase only gathers its ultimate, so the player always gets one
  // turn to break it.
  enemyTurn({ staggered = false, punished = false } = {}) {
    const b = this.battle, foe = b.enemy;
    const out = { type: 'none', name: '', dmg: 0, hits: 1, blocked: 0, lost: 0, reflected: 0, shield: 0, burn: 0, drained: 0, weak: false, punished: false, survived: false };
    if (foe.burn) { out.burn = Math.min(foe.burn, foe.hp); this.wound(foe.burn, { pierce: true }); foe.burn = Math.floor(foe.burn / 2); if (foe.hp <= 0) return out; }
    if (foe.gathering) { foe.gathering = false; return Object.assign(out, { type: 'gather', name: ENEMIES[foe.id].phase2.title }); }
    if (staggered) { this.rollIntent(); return Object.assign(out, { type: 'staggered', name: 'Staggered' }); }
    const i = foe.intent, phase = foe.phase;
    Object.assign(out, { type: i.type, name: i.name, hits: i.hits });
    if (i.type === 'fortify') { out.shield = i.shield; foe.shield += i.shield; }
    else {
      out.punished = punished; out.dmg = Math.round(i.dmg * (punished ? PENALTY_MULT : 1));
      out.blocked = Math.min(this.shield, out.dmg); this.shield -= out.blocked;
      out.lost = Math.min(this.hp, out.dmg - out.blocked); this.hp -= out.lost; this.stats.taken += out.lost;
      if (this.hp <= 0 && this.has('feather') && !this.featherUsed) { this.featherUsed = true; out.survived = true; this.hp = 10; }
      if (i.type === 'debuff') { out.drained = Math.min(1, this.focus); this.focus -= out.drained; out.weak = true; this.weak = 1; }
      if (this.hp > 0 && b.reflect) { out.reflected = b.reflect; this.wound(b.reflect); }
    }
    if (foe.phase !== phase) foe.gathering = false; // changed by the reflected hit: the player's turn comes first anyway
    else if (foe.hp > 0) this.rollIntent();
    return out;
  }
  drink() {
    if (!this.potions) return no('potions');
    if (this.hp >= this.maxHp) return no('healthy');
    this.potions--; this.stats.potions++;
    return { ok: true, action: 'potion', free: true, healed: this.heal(POTION_HEAL + (this.has('chalice') ? 14 : 0)), enemyTurn: null, victory: false, defeat: false, won: false };
  }

  win(out) {
    const e = ENEMIES[this.battle.enemy.id], s = this.stats;
    this.battle = null; this.shield = 0; this.focus = 0; this.weak = 0;
    s.battles++; s.floors++; if (e.role === 'elite') s.elites++; if (e.role === 'boss') s.bosses++; else if (e.role === 'normal') this.fights++;
    out.victory = true;
    out.reward = { gold: this.earn(e.gold * (this.has('coin') ? 1.35 : 1)), score: this.points(e.score), healed: this.has('lantern') ? this.heal(8) : 0 };
    if (e.id === ACTS.at(-1).boss) { out.won = this.won = this.over = true; this.mode = 'won'; return; }
    if (e.role !== 'normal' || this.fights % 2 === 0) this.offer(e.role); else this.toMap();
    out.draft = this.draft;
  }
  lose(out) { out.defeat = this.over = true; this.mode = 'lost'; this.battle = null; }
}
