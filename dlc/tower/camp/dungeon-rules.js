// Pure rules for the Tower Cohesion Labyrinth: a 12-floor dungeon roguelike with turn-based IELTS combat.
// Screen-free, so every hit, relic, boss phase and save round trip is tested in build/dungeon.test.mjs.
//
// ---------- How a screen uses it ----------
//   const run = new TowerDungeonRun(items, { difficulty: 'medium' });      // items = host.items()
//   const run = TowerDungeonRun.fromJSON(savedData, items);                // null when the save is unusable
//
//   run.state     'map' | 'battle' | 'draft' | 'treasure' | 'campfire' | 'merchant' | 'victory' | 'defeat'
//   run.map       { nodes: [{ id, row, col, act, type, enemyId, next: [ids] }], rows: [[ids]] }  (rows 0-11, bosses on 3, 7, 11)
//   run.hp maxHp shield focus maxFocus potions gold score strikePower streak relics(ids) statuses{burn,vulnerable,weak}
//   run.act floor floors difficulty(id) diff(object) spellCost canCast accuracy relicList(objects) stats missed
//   run.battle    { enemyId, isBoss, turn, enemy: { name, icon, tier, hp, maxHp, shield, phase, enraged, statuses, intent } }
//   enemy.intent  { kind, name, icon, dmg, hits, shield, status, charge, interruptible, text }   (dmg is live: what will land)
//
//   run.availableNodes()  -> nodes you may enter now ([] outside the map)
//   run.enterNode(id)     -> { ok, node, state }
//   run.buildChallenge('strike' | 'guard' | 'skill')
//        -> { action, kind, lead, prompt (with ________), options: [3], right: index, trap, band6, hint, item,
//             after: { linker, rule, explain, sentence, band9 } }      show `after` only once the player has answered
//   run.resolvePlayerTurn({ action, right: boolean, fast: boolean, item })   ('potion' is free: the enemy does not move)
//        -> { ok, damage, absorbed, crit, shield, heal, focus, applied, interrupted, phaseShift, reflected, burn,
//             enemyAction: { kind, name, dmg, blocked, hpLost, ... } | null, survived, victory, defeat, reward }
//   run.pickRelic(id)     -> draft and treasure; pickRelic(null) takes gold instead
//   run.useCampfire('rest' | 'temper'), run.buyMerchant(index), run.leaveRoom()
//   run.toJSON()          -> plain data for camp/slots.js
import { playableContext, shuffle } from './rules.js';
import { COHESION_CATEGORIES, COHESION_MASTERCLASS } from './content-extra.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : fallback);

// A list that can also be read by id: RELICS.find(...), RELICS.map(...) and RELICS.red_pen all work.
const byId = list => {
  for (const x of list) Object.defineProperty(list, x.id, { value: x });
  return Object.freeze(list);
};

// ---------- Difficulty ----------
export const DIFF_KEY = 'ielts_tower_difficulty_v1';
export const DIFFICULTIES = byId([
  { id: 'easy', name: 'Easy', band: 'Band 6.0', desc: 'Forgiving guardians, 3 clarity tonics, and subtle grammar cues.', enemyHp: 0.75, enemyDmg: 0.75, potions: 3, maxHp: 90, scoreMult: 0.85, hints: true, enrage: false },
  { id: 'medium', name: 'Medium', band: 'Band 7.0', desc: 'Balanced IELTS Band 7 spire descent with tactical intent reads.', enemyHp: 1.0, enemyDmg: 1.0, potions: 2, maxHp: 80, scoreMult: 1.0, hints: false, enrage: false },
  { id: 'hard', name: 'Hard', band: 'Band 8.0', desc: 'Armored cohesion foes, sharper penalties, and richer relic gold.', enemyHp: 1.3, enemyDmg: 1.3, potions: 2, maxHp: 75, scoreMult: 1.4, hints: false, enrage: false },
  { id: 'extreme', name: 'Extreme', band: 'Band 9.0', desc: 'Nightmare Iron-Scholar trial: enraged Citadel bosses & 2× score.', enemyHp: 1.65, enemyDmg: 1.65, potions: 1, maxHp: 68, scoreMult: 2.0, hints: false, enrage: true },
]);
// What the Hard and Extreme descriptions promise: foes start armored, a wrong answer also costs Focus, gold is richer.
const TUNING = {
  easy: { armor: 0, slipFocus: 0, gold: 1 },
  medium: { armor: 0, slipFocus: 0, gold: 1 },
  hard: { armor: 6, slipFocus: 1, gold: 1.4 },
  extreme: { armor: 8, slipFocus: 1, gold: 1.75 },
};

// Takes an id or a difficulty object; anything unknown is Medium.
export function getDifficulty(id) {
  const key = id && typeof id === 'object' ? id.id : id;
  return DIFFICULTIES.find(d => d.id === key) || DIFFICULTIES.medium;
}

let sessionDifficulty = null; // for Node and for browsers that refuse storage

// Returns the saved difficulty id.
export function readDifficulty() {
  let saved = null;
  try { if (typeof localStorage !== 'undefined') saved = localStorage.getItem(DIFF_KEY); } catch (_) { /* storage refused */ }
  return getDifficulty(saved || sessionDifficulty).id;
}

export function saveDifficulty(id) {
  const clean = getDifficulty(id).id;
  sessionDifficulty = clean;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(DIFF_KEY, clean); } catch (_) { /* storage refused */ }
  return clean;
}

// ---------- Combat numbers ----------
export const FAST_SECONDS = 4;
export const MAX_FOCUS = 3;
export const SPELL_COST = 2;
export const STRIKE_DMG = 12;
export const SPELL_DMG = 20;
export const CRIT_MULT = 1.5;
export const VULNERABLE_MULT = 1.3;
export const WEAK_MULT = 0.75;
export const GUARD_SHIELD = 18;
export const GUARD_REFLECT = 4;
export const PARRY_SHARE = 0.5; // a correct ward also returns half of what it blocks, so guarding pays most against heavy blows
export const TONIC_HEAL = 22;
export const INTERRUPT_SHATTER = 14;
export const BOSS_PHASE_AT = 0.5;
export const SKIP_RELIC_GOLD = 25;
export const TEMPER_POWER = 4;
export const REST_SHARE = 0.35;
const ACT_CLEAR_HEAL = 0.4;
const STREAK_CAP = 5;
const START_GOLD = 40;

// ---------- Relics ----------
export const RELICS = byId([
  { id: 'red_pen', name: 'Beatrice’s Red Pen', icon: '🖋️', rarity: 'rare', price: 85, desc: '+25% critical chance on answers given in under 4 seconds.' },
  { id: 'semicolon', name: 'Semicolon Sigil', icon: '❡', rarity: 'epic', price: 110, desc: 'Band 9 Spells deal 40% more damage.' },
  { id: 'hearth', name: 'Kettle Ember', icon: '🫖', rarity: 'common', price: 60, desc: 'Heal 8 HP after every victory.' },
  { id: 'ward_stone', name: 'Citadel Ward', icon: '🪨', rarity: 'common', price: 60, desc: 'Start each fight with 12 Shield.' },
  { id: 'astrolabe', name: 'Astrolabe Lens', icon: '🔭', rarity: 'rare', price: 80, desc: 'Start each fight with 1 more Focus.' },
  { id: 'parchment', name: 'Scribe’s Folio', icon: '📜', rarity: 'rare', price: 85, desc: 'A correct Linker Strike applies 4 Arcane Burn.' },
  { id: 'quill_gold', name: 'Golden Quill', icon: '🪶', rarity: 'epic', price: 105, desc: 'Each correct answer in a row adds 4 bonus damage, up to 20.' },
  { id: 'bram_compass', name: 'Bram’s Rulebook', icon: '📘', rarity: 'rare', price: 80, desc: 'Grammar Ward gives 6 more Shield and reflects 6 more damage.' },
  { id: 'tonic_flask', name: 'Alchemist Flask', icon: '⚗️', rarity: 'common', price: 55, desc: 'Tonics heal 14 more HP.' },
  { id: 'diadem', name: 'Band 9 Diadem', icon: '👑', rarity: 'rare', price: 90, desc: 'Gain 18 maximum HP.' },
  { id: 'bell_spire', name: 'Spire Bell', icon: '🔔', rarity: 'common', price: 65, desc: 'Breaking a boss ultimate deals 20 more shatter damage.' },
  { id: 'coin_seal', name: 'Examiner’s Seal', icon: '🪙', rarity: 'common', price: 50, desc: 'Find 35% more gold.' },
  { id: 'phoenix_bookmark', name: 'Gilded Bookmark', icon: '🔖', rarity: 'epic', price: 115, desc: 'Once per run, survive a lethal hit with 10 HP.' },
  { id: 'crystal_ink', name: 'Crystal Inkwell', icon: '💧', rarity: 'epic', price: 115, desc: 'Band 9 Spells cost 1 less Focus.' },
  { id: 'lantern_relic', name: 'Tower Lantern', icon: '🏮', rarity: 'common', price: 55, desc: 'Your first Guard in each battle restores 8 HP.' },
  { id: 'cloak_crest', name: 'Archivist Crest', icon: '🧣', rarity: 'rare', price: 90, desc: 'Start each fight with 6 Shield and 1 more Focus.' },
  { id: 'scroll_case', name: 'Inversion Scroll', icon: '🌀', rarity: 'common', price: 60, desc: 'Vulnerable lasts 1 extra turn on your foes.' },
  { id: 'sovereign_halo', name: 'Sovereign Halo', icon: '🌟', rarity: 'epic', price: 130, desc: 'Deal 20% more damage and earn 25% more score.' },
]);

// ---------- Acts and enemies ----------
export const ACTS = Object.freeze([
  { id: 1, numeral: 'I', name: 'Crypt of Conjunctions', desc: 'Broken clauses rattle among the tombs.', enemies: ['splice_imp', 'fragment_shade'], elite: 'gargoyle', boss: 'crypt_warden' },
  { id: 2, numeral: 'II', name: 'Hall of Inversion', desc: 'Every sentence here is guarded, and half are upside down.', enemies: ['rhetoric_knight', 'ambiguity_wisp'], elite: 'obelisk_guard', boss: 'sentinel_boss' },
  { id: 3, numeral: 'III', name: 'Citadel Sanctum', desc: 'Only Band 9 cohesion opens the last door.', enemies: ['fallacy_hound', 'censor_automaton'], elite: 'band9_templar', boss: 'arch_examiner' },
]);

const attack = (name, dmg, more = {}) => ({ kind: 'attack', name, dmg, hits: 1, ...more });
const barrier = (name, shield) => ({ kind: 'block', name, shield });

// moves repeat in order. A boss enters phase 2 at half HP: it raises a barrier and starts to charge its ultimate.
export const ENEMIES = byId([
  { id: 'splice_imp', name: 'Comma-Splice Imp', act: 1, tier: 'normal', icon: '👺', hp: 38, taunt: 'Two clauses, one comma, who will stop me?',
    moves: [attack('Comma Slash', 8), attack('Splice Flurry', 4, { hits: 2 }), attack('Ink Smear', 5, { status: { weak: 1 } })] },
  { id: 'fragment_shade', name: 'Fragment Shade', act: 1, tier: 'normal', icon: '👻', hp: 42, taunt: 'Because the crypt. Although the dark.',
    moves: [attack('Broken Clause', 9), barrier('Fade to Dash', 8), attack('Half-Thought', 6, { status: { vulnerable: 1 } })] },
  { id: 'gargoyle', name: 'Run-On Gargoyle', act: 1, tier: 'elite', icon: '🗿', hp: 68, taunt: 'I never pause and I never stop and I never breathe.',
    moves: [attack('Stone Talon', 12), attack('Run-On Rush', 4, { hits: 3 }), barrier('Stone Skin', 12)] },
  { id: 'crypt_warden', name: 'The Crypt Grammarian', act: 1, tier: 'boss', icon: '💀', hp: 116, taunt: 'Your conjunctions will be buried here.',
    moves: [attack('Dusty Decree', 11), attack('Clause Cage', 8, { status: { weak: 1 } }), barrier('Grave Margin', 10), attack('Subordinate Slam', 13)],
    phase2: { barrierName: 'Clause Barrier', barrier: 16, ultimate: { name: 'Run-On Collapse', dmg: 28 }, moves: [attack('Bone Parenthesis', 6, { hits: 2 }), attack('Dusty Decree', 14)] } },

  { id: 'rhetoric_knight', name: 'Rhetoric Knight', act: 2, tier: 'normal', icon: '🛡️', hp: 62, taunt: 'Is this not, after all, my hall?',
    moves: [attack('Halberd Flourish', 12), barrier('Shield Wall', 10), attack('Loaded Question', 9, { status: { vulnerable: 1 } })] },
  { id: 'ambiguity_wisp', name: 'Ambiguity Wisp', act: 2, tier: 'normal', icon: '🔮', hp: 56, taunt: 'This shows it. Which this? What it?',
    moves: [attack('Flicker', 6, { hits: 2 }), attack('Vague Glow', 6, { status: { burn: 4 } }), attack('Haze', 8, { status: { weak: 1 } })] },
  { id: 'obelisk_guard', name: 'Obelisk Keeper', act: 2, tier: 'elite', icon: '🗼', hp: 98, taunt: 'Never have I let a scholar pass.',
    moves: [attack('Rune Slam', 16), attack('Rune Burn', 9, { status: { burn: 5 } }), barrier('Monolith', 16)] },
  { id: 'sentinel_boss', name: 'The Cohesion Sentinel', act: 2, tier: 'boss', icon: '👁️', hp: 168, taunt: 'Link your ideas, or be severed from them.',
    moves: [attack('Sentinel Lance', 14), attack('Twin Verdict', 7, { hits: 2 }), barrier('Rune Plating', 14), attack('Cold Logic', 11, { status: { vulnerable: 1 } })],
    phase2: { barrierName: 'Rune Aegis', barrier: 24, ultimate: { name: 'Arcane Severance', dmg: 36 }, moves: [attack('Rune Barrage', 5, { hits: 3 }), attack('Sentinel Lance', 17)] } },

  { id: 'fallacy_hound', name: 'Fallacy Stalker', act: 3, tier: 'normal', icon: '🐺', hp: 80, taunt: 'Everyone knows I am right, so I am right.',
    moves: [attack('Straw Bite', 15), attack('Circular Hunt', 5, { hits: 3 }), attack('False Cause', 10, { status: { vulnerable: 1 } })] },
  { id: 'censor_automaton', name: 'Censor Automaton', act: 3, tier: 'normal', icon: '🤖', hp: 88, taunt: 'Sentence rejected. Sentence rejected.',
    moves: [attack('Redaction', 13, { status: { weak: 1 } }), attack('Rejection Stamp', 17), barrier('Iron Plating', 14)] },
  { id: 'band9_templar', name: 'Sanctum Templar', act: 3, tier: 'elite', icon: '⚜️', hp: 132, taunt: 'Precision is mercy. You will receive neither.',
    moves: [attack('Sanctum Blade', 19), attack('Double Standard', 10, { hits: 2 }), barrier('Gilded Guard', 18)] },
  { id: 'arch_examiner', name: 'The Grand Arch-Examiner', act: 3, tier: 'boss', icon: '🧙', hp: 226, taunt: 'You may begin. You have very little time.',
    moves: [attack('Marking Stroke', 17), attack('Double Marking', 8, { hits: 2 }), barrier('Sealed Envelope', 18), attack('Harsh Descriptor', 13, { status: { vulnerable: 1 } })],
    phase2: { barrierName: 'Rubric Aegis', barrier: 30, ultimate: { name: 'Band 9 Rubric Tempest', dmg: 44 }, moves: [attack('Criterion Storm', 6, { hits: 3 }), attack('Marking Stroke', 20), attack('Red Ink Rain', 11, { status: { burn: 5 } })] } },
]);

const INTENT_ICON = { attack: '⚔️', block: '🛡️', ultimate: '☠️' };
const REWARDS = {
  normal: { gold: [18, 26], score: 150 },
  elite: { gold: [36, 48], score: 320 },
  boss: { gold: [65, 80], score: 700 },
};

// ---------- Branching map ----------
export const MAP_ROWS = 12;
export const ROOM_TYPES = ['combat', 'elite', 'treasure', 'campfire', 'merchant', 'boss'];
const pickOne = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

// Each act: a fight, then risk (elite) against comfort (treasure), then a last stop before the boss (rest or shop).
function rowTypes(local, size, rng) {
  if (local === 0) return Array(size).fill('combat');
  const always = local === 1 ? ['elite', 'treasure'] : ['campfire', 'merchant'];
  const extra = local === 1 ? ['combat', 'merchant'] : ['combat', 'elite', 'treasure'];
  return shuffle(size === 3 ? [...always, pickOne(extra, rng)] : always, rng);
}

export function generateTowerMap(rng = Math.random) {
  const rows = [];
  for (let row = 0; row < MAP_ROWS; row++) {
    const act = ACTS[Math.floor(row / 4)];
    const local = row % 4;
    const types = local === 3 ? ['boss'] : rowTypes(local, rng() < 0.5 ? 2 : 3, rng);
    const first = rng() < 0.5 ? 0 : 1;
    rows.push(types.map((type, col) => ({
      id: `r${row}c${col}`,
      row,
      col,
      act: act.id,
      type,
      enemyId: type === 'boss' ? act.boss : type === 'elite' ? act.elite : type === 'combat' ? act.enemies[(first + col) % 2] : null,
      next: [],
    })));
  }
  for (let row = 0; row < MAP_ROWS - 1; row++) {
    const from = rows[row], to = rows[row + 1];
    from.forEach((node, col) => {
      let cols;
      if (to.length < 3 || from.length === 1) cols = to.map((_, i) => i); // a small row, or the stair after a boss, is fully open
      else if (col === 0) cols = [0, 1];
      else if (col === from.length - 1) cols = [1, 2];
      else cols = pickOne([[0, 1], [1, 2], [0, 1, 2]], rng);
      node.next = cols.map(i => to[i].id);
    });
  }
  return { nodes: rows.flat(), rows: rows.map(r => r.map(n => n.id)) };
}

// ---------- Challenge helpers ----------
export const GAP = '________';

export function fillGap(sentence, text) {
  return String(sentence).replace(GAP, () => text).replace(/\s+([,;.])/g, '$1');
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Most grammar rules in the bank name the linker itself, so the Easy cue hides it: a cue must never show the answer.
export function maskLinker(rule, linker) {
  let out = String(rule || '').replace(new RegExp(escapeRe(linker), 'gi'), '…');
  for (const word of linker.split(/[^A-Za-z]+/)) {
    if (word.length > 3) out = out.replace(new RegExp(`\\b${escapeRe(word)}\\b`, 'gi'), '…');
  }
  return out;
}

// Saved runs repeat their random numbers, so reloading a slot cannot re-roll a draft or a shop.
function seededRng(state) {
  const next = () => {
    next.state = (next.state + 0x6d2b79f5) >>> 0;
    let t = next.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = state >>> 0;
  return next;
}

const itemKey = (item, i) => String(item.id ?? `i${i}`);
const noStatus = () => ({ burn: 0, vulnerable: 0, weak: 0 });
const cleanStatus = s => ({ burn: Math.max(0, num(s?.burn)), vulnerable: Math.max(0, num(s?.vulnerable)), weak: Math.max(0, num(s?.weak)) });

// ---------- The run ----------
export class TowerDungeonRun {
  // new TowerDungeonRun(items, { difficulty, masterclass, rng })
  // (items, masterclass, { ... }) and ({ items, difficulty, ... }) are read the same way.
  constructor(...args) {
    const lists = args.filter(Array.isArray);
    const opts = args.find(a => a && typeof a === 'object' && !Array.isArray(a)) || {};
    this._bindContent(opts.items || lists[0] || [], opts.masterclass || lists[1] || COHESION_MASTERCLASS);
    this.rng = typeof opts.rng === 'function' ? opts.rng : seededRng(num(opts.seed, Math.floor(Math.random() * 4294967296)));

    this.difficulty = getDifficulty(opts.difficulty).id;
    this.map = generateTowerMap(this.rng);
    this.nodeId = null;
    this.path = [];
    this.state = 'map';
    this.maxHp = this.diff.maxHp;
    this.hp = this.maxHp;
    this.shield = 0;
    this.focus = 1;
    this.maxFocus = MAX_FOCUS;
    this.potions = this.diff.potions;
    this.strikePower = 0;
    this.statuses = noStatus();
    this.gold = START_GOLD;
    this.score = 0;
    this.streak = 0;
    this.relics = [];
    this.phoenixUsed = false;
    this.battle = null;
    this.room = null; // { type, relicChoices: [ids], stock: [...], used }
    this.decks = { linker: [], drill: [] };
    this.stats = { answered: 0, right: 0, fast: 0, bestStreak: 0, crits: 0, damage: 0, battles: 0, elites: 0, bosses: 0, interrupts: 0, floors: 0 };
    this.missed = []; // [{ id, linker, sentence, rule, explain }]
  }

  _bindContent(items, masterclass) {
    this.linkers = new Map(playableContext(items).map((q, i) => [itemKey(q, i), q]));
    this.drills = new Map(masterclass.filter(m => m?.drill?.options?.length >= 3).map((m, i) => [itemKey(m, i), m]));
  }

  // ----- read-outs -----
  get diff() { return getDifficulty(this.difficulty); }
  get node() { return this._node(this.nodeId); }
  get floors() { return MAP_ROWS; }
  get floor() { return this.node ? this.node.row + 1 : 1; }
  get act() { return this.node ? this.node.act : 1; }
  get actInfo() { return ACTS[this.act - 1]; }
  get spellCost() { return Math.max(1, SPELL_COST - (this.has('crystal_ink') ? 1 : 0)); }
  get canCast() { return this.focus >= this.spellCost; }
  get accuracy() { return this.stats.answered ? Math.round((this.stats.right / this.stats.answered) * 100) : 0; }
  get relicList() { return this.relics.map(id => RELICS.find(r => r.id === id)); }
  get relicChoices() { return (this.room?.relicChoices || []).map(id => RELICS.find(r => r.id === id)); }
  get over() { return this.state === 'victory' || this.state === 'defeat'; }
  has(relicId) { return this.relics.includes(relicId); }
  _node(id) { return this.map.nodes.find(n => n.id === id) || null; }

  // ----- the map -----
  availableNodes() {
    if (this.state !== 'map') return [];
    const ids = this.node ? this.node.next : this.map.rows[0];
    return ids.map(id => this._node(id));
  }

  enterNode(nodeId) {
    const node = this.availableNodes().find(n => n.id === nodeId);
    if (!node) return { ok: false, reason: 'unreachable' };
    this.nodeId = node.id;
    this.path.push(node.id);
    if (node.enemyId) this.startBattle(node.enemyId, node.type === 'boss');
    else this._openRoom(node.type);
    return { ok: true, node, state: this.state };
  }

  _openRoom(type) {
    this.state = type;
    this.room = { type, used: false };
    if (type === 'treasure') {
      this.room.gold = this._addGold(20);
      this.room.relicChoices = this._drawRelics(2);
    }
    if (type === 'merchant') {
      const relics = this._drawRelics(2).map(id => {
        const { name, icon, desc, price } = RELICS.find(r => r.id === id);
        return { kind: 'relic', id, name, icon, desc, price, sold: false };
      });
      this.room.stock = [
        ...relics,
        { kind: 'tonic', id: 'tonic', name: 'Clarity Tonic', icon: '🧪', desc: `One more tonic: heals ${this.tonicHeal} HP in battle.`, price: 30, sold: false },
        { kind: 'temper', id: 'temper', name: 'Quill Whetstone', icon: '🗡️', desc: `Linker Strikes deal ${TEMPER_POWER} more damage.`, price: 55, sold: false },
      ];
    }
  }

  _clearFloor() {
    this.stats.floors += 1;
    this.room = null;
    this.state = 'map';
  }

  // ----- battle -----
  startBattle(enemyId, isBoss = ENEMIES.find(e => e.id === enemyId)?.tier === 'boss') {
    const def = ENEMIES.find(e => e.id === enemyId);
    if (!def || this.over) return null;
    const maxHp = Math.round(def.hp * this.diff.enemyHp);
    this.state = 'battle';
    this.room = null;
    this.shield = (this.has('ward_stone') ? 12 : 0) + (this.has('cloak_crest') ? 6 : 0);
    this.focus = Math.min(this.maxFocus, 1 + (this.has('astrolabe') ? 1 : 0) + (this.has('cloak_crest') ? 1 : 0));
    this.statuses = noStatus();
    this.battle = {
      enemyId: def.id,
      isBoss: !!isBoss,
      turn: 1,
      guarded: false,
      challenges: {},
      enemy: {
        id: def.id,
        name: def.name,
        icon: def.icon,
        tier: def.tier,
        hp: maxHp,
        maxHp,
        shield: TUNING[this.difficulty].armor,
        phase: 1,
        enraged: !!isBoss && this.diff.enrage,
        statuses: noStatus(),
        step: 0,
        intent: null,
      },
    };
    this._nextIntent();
    return this.battle;
  }

  _nextIntent() {
    const { enemy } = this.battle;
    const def = ENEMIES.find(e => e.id === enemy.id);
    const second = enemy.phase === 2 ? def.phase2 : null;
    // Extreme bosses are enraged: they skip a move and reach the next ultimate a turn sooner.
    const cycle = second ? [...second.moves.slice(this.diff.enrage ? 1 : 0), 'ultimate'] : def.moves;
    const move = cycle[enemy.step % cycle.length];
    enemy.step += 1;
    if (move === 'ultimate') this._chargeUltimate();
    else enemy.intent = { status: null, shield: 0, hits: 0, base: move.dmg || 0, ...move, icon: INTENT_ICON[move.kind], charge: 0, interruptible: false };
    this._syncIntent();
  }

  // charge 2 = the enemy gathers power for one turn and strikes on the next, so there are two answers in which to break it.
  _chargeUltimate() {
    const { enemy } = this.battle;
    const { ultimate } = ENEMIES.find(e => e.id === enemy.id).phase2;
    enemy.intent = { kind: 'ultimate', name: ultimate.name, icon: INTENT_ICON.ultimate, base: ultimate.dmg, hits: 1, shield: 0, status: null, charge: 2, interruptible: true };
  }

  // The telegraph always shows the number that will land, before Shield.
  _syncIntent() {
    const { enemy } = this.battle;
    const it = enemy.intent;
    if (it.kind === 'block') {
      it.dmg = 0;
      it.text = `${it.name} +${it.shield}`;
      return;
    }
    // Rage lifts ordinary blows only, so an unbroken ultimate stays survivable behind a ward.
    const rage = it.kind !== 'ultimate' && enemy.phase === 2 ? 1.15 : 1;
    const each = Math.max(1, Math.round(it.base * this.diff.enemyDmg * rage
      * (enemy.statuses.weak > 0 ? WEAK_MULT : 1)
      * (this.statuses.vulnerable > 0 ? VULNERABLE_MULT : 1)));
    it.perHit = each;
    it.dmg = each * it.hits;
    it.text = it.kind === 'ultimate'
      ? `${it.name.toUpperCase()} ${it.dmg}${it.charge > 1 ? ' next turn' : ''} — break it with a Band 9 Spell!`
      : `${it.name} ${it.hits > 1 ? `${each}×${it.hits}` : each}`;
  }

  // ----- questions -----
  _draw(deck, pool) {
    const live = this.decks[deck].filter(id => pool.has(id));
    this.decks[deck] = live.length ? live : shuffle([...pool.keys()], this.rng);
    return pool.get(this.decks[deck].shift());
  }

  // An open question stays open: leaving an action and coming back does not swap it for an easier one.
  buildChallenge(actionType) {
    if (!['strike', 'guard', 'skill'].includes(actionType)) return null;
    const open = this.battle?.challenges || {};
    if (!open[actionType]) {
      const useDrill = this.drills.size && (actionType === 'skill' || !this.linkers.size);
      if (!useDrill && !this.linkers.size) return null;
      open[actionType] = useDrill ? this._drillChallenge(actionType) : this._linkerChallenge(actionType);
    }
    return open[actionType];
  }

  _challenge(action, item, { prompt, answer, options, lead, hint, trap = null, band6 = null, after }) {
    const order = shuffle(options, this.rng);
    return {
      action,
      kind: action === 'skill' ? 'spell' : action === 'guard' ? 'trap' : 'linker',
      lead,
      prompt,
      options: order,
      right: order.indexOf(answer),
      trap,
      band6,
      hint: this.diff.hints ? hint : null,
      itemId: item.id ?? null,
      item,
      after: { sentence: fillGap(prompt, answer), ...after },
    };
  }

  // guard: the foe forces one wrong linker into the sentence, and that trap is not among the three repairs on offer.
  _linkerChallenge(action) {
    const q = this._draw('linker', this.linkers);
    const answer = q.o[0];
    const wrong = shuffle(q.o.slice(1), this.rng);
    const trap = action === 'guard' ? (wrong.length > 2 ? wrong.pop() : wrong[0]) : null;
    return this._challenge(action, q, {
      prompt: q.q,
      answer,
      options: [answer, ...wrong.slice(0, 2)],
      trap,
      lead: trap ? `Band 6 trap: “${trap}” does not hold here. Which linker repairs the sentence?` : 'Choose the exact linker.',
      hint: maskLinker(q.g, answer),
      after: { linker: answer, rule: q.g || '', explain: q.x || '', band9: null },
    });
  }

  _drillChallenge(action) {
    const m = this._draw('drill', this.drills);
    const { prompt, options, right, explain } = m.drill;
    const answer = options[right];
    const wrong = options.filter((_, i) => i !== right);
    const trap = action === 'guard' ? pickOne(wrong, this.rng) : null;
    return this._challenge(action, m, {
      prompt,
      answer,
      options: [answer, ...wrong.slice(0, 2)],
      trap,
      band6: m.band6,
      lead: trap ? `Band 6 trap: “${trap}” does not hold here. Which choice repairs the sentence?` : 'Band 6 → Band 9: complete this Band 9 sentence.',
      hint: COHESION_CATEGORIES.find(c => c.id === m.category)?.name || null,
      after: { linker: m.linker, rule: m.why || '', explain, band9: m.band9 },
    });
  }

  _recordAnswer(action, right, fast, item) {
    const ch = this.battle.challenges[action];
    const source = item || ch?.item || null;
    this.stats.answered += 1;
    if (right) {
      this.stats.right += 1;
      if (fast) this.stats.fast += 1;
      this.streak += 1;
      this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
      this._addScore(100 + (fast ? 25 : 0) + 10 * Math.min(STREAK_CAP, this.streak - 1));
      return;
    }
    this.streak = 0;
    if (!source) return;
    const drill = source.drill;
    const linker = drill ? drill.options[drill.right] : source.o?.[0];
    if (!linker) return;
    const id = source.id ?? linker;
    if (!this.missed.some(m => m.id === id)) {
      this.missed.push({
        id,
        linker,
        sentence: fillGap(drill ? drill.prompt : source.q, linker),
        rule: (drill ? source.why : source.g) || '',
        explain: (drill ? drill.explain : source.x) || '',
      });
    }
    // A missed question comes back a few turns later in the same run.
    const deck = this.decks[drill ? 'drill' : 'linker'];
    const key = String(id);
    if ((drill ? this.drills : this.linkers).has(key) && !deck.includes(key)) deck.splice(Math.min(4, deck.length), 0, key);
  }

  // ----- damage -----
  _hurtEnemy(amount, { pierce = false } = {}) {
    const { enemy } = this.battle;
    const absorbed = pierce ? 0 : Math.min(enemy.shield, amount);
    enemy.shield -= absorbed;
    const dealt = Math.min(enemy.hp, amount - absorbed);
    enemy.hp -= dealt;
    this.stats.damage += dealt;
    return { dealt, absorbed };
  }

  _hurtPlayer(amount, { pierce = false } = {}) {
    const blocked = pierce ? 0 : Math.min(this.shield, amount);
    this.shield -= blocked;
    const before = this.hp;
    this.hp = Math.max(0, this.hp - (amount - blocked));
    let survived = false;
    if (this.hp === 0 && this.has('phoenix_bookmark') && !this.phoenixUsed) {
      this.phoenixUsed = true;
      this.hp = 10;
      survived = true;
    }
    return { blocked, hpLost: Math.max(0, before - this.hp), survived };
  }

  _heal(amount) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.round(amount));
    return this.hp - before;
  }

  _shiftPhase(out) {
    const { enemy, isBoss } = this.battle;
    const second = ENEMIES.find(e => e.id === enemy.id).phase2;
    if (!isBoss || !second || enemy.phase !== 1 || enemy.hp <= 0 || enemy.hp > enemy.maxHp * BOSS_PHASE_AT) return false;
    enemy.phase = 2;
    enemy.enraged = true;
    const wall = Math.round(second.barrier * this.diff.enemyHp);
    enemy.shield += wall;
    enemy.step = 0;
    this._chargeUltimate();
    // One Focus from the Tower: whatever the player has spent, one strike and one spell can still break the ultimate.
    this.focus = Math.min(this.maxFocus, this.focus + 1);
    this._syncIntent();
    out.phaseShift = { phase: 2, name: second.barrierName, barrier: wall, ultimate: second.ultimate.name, focus: 1 };
    return true;
  }

  // ----- one turn -----
  get tonicHeal() { return TONIC_HEAL + (this.has('tonic_flask') ? 14 : 0); }

  resolvePlayerTurn({ action, right = false, fast = false, item = null } = {}) {
    if (this.state !== 'battle') return { ok: false, reason: 'no-battle' };
    if (action === 'potion') return this._drinkTonic();
    if (!['strike', 'guard', 'skill'].includes(action)) return { ok: false, reason: 'unknown-action' };
    if (action === 'skill' && !this.canCast) return { ok: false, reason: 'focus', need: this.spellCost };

    const { battle } = this;
    const { enemy } = battle;
    const out = {
      ok: true, action, right: !!right, fast: !!right && !!fast, crit: false,
      damage: 0, absorbed: 0, shield: 0, heal: 0, focus: 0, applied: [],
      interrupted: null, phaseShift: null, reflected: 0, burn: { enemy: 0, player: 0 },
      enemyAction: null, survived: false, victory: false, defeat: false, reward: null,
    };
    const focusBefore = this.focus;
    this._recordAnswer(action, !!right, !!fast, item);
    delete battle.challenges[action];

    if (action === 'guard') this._guard(out);
    else this._attack(action, out);
    if (!right) this.focus = Math.max(0, this.focus - TUNING[this.difficulty].slipFocus);

    let shifted = enemy.hp > 0 && this._shiftPhase(out);
    if (enemy.hp > 0 && enemy.statuses.burn > 0) {
      out.burn.enemy = this._hurtEnemy(enemy.statuses.burn, { pierce: true }).dealt;
      enemy.statuses.burn = Math.floor(enemy.statuses.burn / 2);
      shifted = this._shiftPhase(out) || shifted;
    }
    if (enemy.hp > 0) {
      this._enemyTurn(out, shifted);
      if (this.hp > 0 && enemy.hp > 0) this._shiftPhase(out); // a reflected hit can also break the first phase
    }
    out.focus = this.focus - focusBefore;

    if (this.hp <= 0) return this._lose(out);
    if (enemy.hp <= 0) return this._win(out);
    this.shield = Math.floor(this.shield / 2); // a ward fades: half of what is left carries over
    battle.turn += 1;
    this._syncIntent();
    return out;
  }

  _drinkTonic() {
    if (this.potions <= 0) return { ok: false, reason: 'no-tonic' };
    if (this.hp >= this.maxHp) return { ok: false, reason: 'full-hp' };
    this.potions -= 1;
    return { ok: true, action: 'potion', free: true, heal: this._heal(this.tonicHeal), potions: this.potions, enemyAction: null, victory: false, defeat: false };
  }

  _attack(action, out) {
    const { enemy } = this.battle;
    const spell = action === 'skill';
    if (spell) this.focus -= this.spellCost;
    if (out.right) {
      const critChance = (out.fast ? 0.2 : 0.05) + (out.fast && this.has('red_pen') ? 0.25 : 0);
      out.crit = spell || this.rng() < critChance;
      let dmg = spell ? SPELL_DMG : STRIKE_DMG + this.strikePower;
      if (this.has('quill_gold')) dmg += 4 * Math.min(STREAK_CAP, this.streak - 1);
      if (out.crit) { dmg *= CRIT_MULT; this.stats.crits += 1; }
      if (spell && this.has('semicolon')) dmg *= 1.4;
      out.damage = dmg;
    } else {
      out.damage = spell ? 6 : 3; // a wrong linker only glances off
    }
    if (enemy.statuses.vulnerable > 0) { out.damage *= VULNERABLE_MULT; enemy.statuses.vulnerable -= 1; }
    if (this.statuses.weak > 0) { out.damage *= WEAK_MULT; this.statuses.weak -= 1; }
    if (this.has('sovereign_halo')) out.damage *= 1.2;

    const breaks = spell && out.right && enemy.intent.interruptible;
    if (breaks) {
      const shatter = INTERRUPT_SHATTER + (this.has('bell_spire') ? 20 : 0);
      out.interrupted = { name: enemy.intent.name, shatter };
      out.damage += shatter;
      this.stats.interrupts += 1;
    }
    const hit = this._hurtEnemy(Math.round(out.damage));
    out.damage = hit.dealt;
    out.absorbed = hit.absorbed;
    if (!out.right || enemy.hp <= 0) return;
    if (spell) {
      this._applyToEnemy(out, 'vulnerable', 2 + (this.has('scroll_case') ? 1 : 0));
      this._applyToEnemy(out, 'burn', 4);
    } else {
      this.focus = Math.min(this.maxFocus, this.focus + 1);
      if (this.has('parchment')) this._applyToEnemy(out, 'burn', 4);
    }
  }

  _guard(out) {
    const { battle } = this;
    const rulebook = this.has('bram_compass');
    out.shield = out.right ? GUARD_SHIELD + (rulebook ? 6 : 0) : 4;
    this.shield += out.shield;
    if (out.right) out.reflect = GUARD_REFLECT + (rulebook ? 6 : 0);
    if (out.fast) this._applyToEnemy(out, 'weak', 1); // a parry in time also blunts the blow
    if (!battle.guarded && this.has('lantern_relic')) out.heal = this._heal(8);
    battle.guarded = true;
  }

  _applyToEnemy(out, status, amount) {
    const s = this.battle.enemy.statuses;
    s[status] = status === 'burn' ? s.burn + amount : Math.max(s[status], amount);
    out.applied.push({ target: 'enemy', status, amount });
  }

  _enemyTurn(out, shifted) {
    const { enemy } = this.battle;
    const it = enemy.intent;
    const act = { kind: it.kind, name: it.name, dmg: 0, hits: it.hits, blocked: 0, hpLost: 0, shield: 0, status: null };
    out.enemyAction = act;

    if (shifted) {
      act.kind = 'phase-shift'; // raising the barrier is its whole turn
      act.name = out.phaseShift.name;
      act.shield = out.phaseShift.barrier;
      return;
    }
    if (out.interrupted) {
      act.kind = 'stagger';
      this._nextIntent();
      return;
    }
    if (it.kind === 'ultimate' && it.charge > 1) {
      it.charge -= 1;
      act.kind = 'charge';
      this._syncIntent();
      return;
    }
    if (it.kind === 'block') {
      act.shield = it.shield;
      enemy.shield += it.shield;
    } else {
      this._syncIntent(); // the guard may have weakened it this turn
      act.dmg = it.dmg;
      const hit = this._hurtPlayer(it.dmg);
      act.blocked = hit.blocked;
      act.hpLost = hit.hpLost;
      out.survived = hit.survived;
      if (enemy.statuses.weak > 0) enemy.statuses.weak -= 1;
      if (this.statuses.vulnerable > 0) this.statuses.vulnerable -= 1;
      if (out.reflect && this.hp > 0) out.reflected = this._hurtEnemy(out.reflect + Math.round(hit.blocked * PARRY_SHARE), { pierce: true }).dealt;
      if (it.status && this.hp > 0) {
        act.status = { ...it.status };
        for (const [name, amount] of Object.entries(it.status)) {
          this.statuses[name] = name === 'burn' ? this.statuses.burn + amount : Math.max(this.statuses[name], amount);
          out.applied.push({ target: 'player', status: name, amount });
        }
      }
    }
    if (this.hp > 0 && enemy.hp > 0 && this.statuses.burn > 0) {
      const burn = this._hurtPlayer(this.statuses.burn, { pierce: true });
      out.burn.player = burn.hpLost;
      out.survived = out.survived || burn.survived;
      this.statuses.burn = Math.floor(this.statuses.burn / 2);
    }
    if (enemy.hp > 0) this._nextIntent();
  }

  // ----- after the battle -----
  _addGold(amount) {
    const g = Math.round(amount * TUNING[this.difficulty].gold * (this.has('coin_seal') ? 1.35 : 1));
    this.gold += g;
    return g;
  }

  _addScore(points) {
    const s = Math.round(points * this.diff.scoreMult * (this.has('sovereign_halo') ? 1.25 : 1));
    this.score += s;
    return s;
  }

  _lose(out) {
    this.state = 'defeat';
    this.battle = null;
    this.shield = 0;
    this.statuses = noStatus();
    out.defeat = true;
    return out;
  }

  _win(out) {
    const { tier } = this.battle.enemy;
    const { isBoss } = this.battle;
    const { gold: [low, high], score } = REWARDS[tier];
    this.stats.battles += 1;
    if (tier === 'elite') this.stats.elites += 1;
    if (isBoss) this.stats.bosses += 1;
    this.battle = null;
    this.shield = 0;
    this.statuses = noStatus();
    out.victory = true;
    out.reward = { gold: this._addGold(low + Math.floor(this.rng() * (high - low + 1))), score: this._addScore(score), heal: 0, relics: [], skipGold: SKIP_RELIC_GOLD, final: false };
    if (this.has('hearth')) out.reward.heal += this._heal(8);

    if (isBoss && this.node && this.node.row === MAP_ROWS - 1) {
      this.stats.floors += 1;
      out.reward.score += this._addScore(1500 + this.hp * 5);
      out.reward.final = true;
      this.state = 'victory';
      return out;
    }
    if (isBoss) out.reward.heal += this._heal(this.maxHp * ACT_CLEAR_HEAL); // the stair between acts is a place to breathe
    this.state = 'draft';
    this.room = { type: 'draft', used: false, relicChoices: this._drawRelics(3) };
    out.reward.relics = this.relicChoices;
    return out;
  }

  _drawRelics(count) {
    return shuffle(RELICS.filter(r => !this.has(r.id)).map(r => r.id), this.rng).slice(0, count);
  }

  _gainRelic(id) {
    this.relics.push(id);
    if (id === 'diadem') { this.maxHp += 18; this.hp += 18; }
  }

  pickRelic(id = null) {
    if (this.state !== 'draft' && this.state !== 'treasure') return { ok: false, reason: 'no-draft' };
    if (id === null) {
      this.gold += SKIP_RELIC_GOLD; // never scaled: the button names this exact sum
      this._clearFloor();
      return { ok: true, relic: null, gold: SKIP_RELIC_GOLD };
    }
    if (!this.room.relicChoices.includes(id)) return { ok: false, reason: 'not-offered' };
    this._gainRelic(id);
    this._clearFloor();
    return { ok: true, relic: RELICS.find(r => r.id === id), gold: 0 };
  }

  useCampfire(choice) {
    if (this.state !== 'campfire') return { ok: false, reason: 'no-campfire' };
    if (this.room.used) return { ok: false, reason: 'used' };
    if (choice !== 'rest' && choice !== 'temper') return { ok: false, reason: 'unknown-choice' };
    this.room.used = true;
    if (choice === 'rest') return { ok: true, choice, heal: this._heal(this.maxHp * REST_SHARE) };
    this.strikePower += TEMPER_POWER;
    return { ok: true, choice, strikePower: this.strikePower };
  }

  buyMerchant(index) {
    if (this.state !== 'merchant') return { ok: false, reason: 'no-merchant' };
    const offer = this.room.stock[index];
    if (!offer) return { ok: false, reason: 'no-offer' };
    if (offer.sold) return { ok: false, reason: 'sold' };
    if (this.gold < offer.price) return { ok: false, reason: 'gold', need: offer.price - this.gold };
    this.gold -= offer.price;
    offer.sold = true;
    if (offer.kind === 'relic') this._gainRelic(offer.id);
    else if (offer.kind === 'tonic') this.potions += 1;
    else this.strikePower += TEMPER_POWER;
    return { ok: true, offer, gold: this.gold };
  }

  // Back to the map. Leaving a relic draft takes the gold; a fight cannot be left.
  leaveRoom() {
    if (this.state === 'map') return { ok: true };
    if (this.state === 'draft' || this.state === 'treasure') return this.pickRelic(null);
    if (this.state !== 'campfire' && this.state !== 'merchant') return { ok: false, reason: 'cannot-leave' };
    this._clearFloor();
    return { ok: true };
  }

  // ----- save and load -----
  toJSON() {
    const plain = {
      v: 1,
      difficulty: this.difficulty,
      act: this.act, // act and floor are for the slot card; loading reads nodeId
      floor: this.floor,
      state: this.state,
      map: this.map,
      nodeId: this.nodeId,
      path: this.path,
      hp: this.hp,
      maxHp: this.maxHp,
      shield: this.shield,
      focus: this.focus,
      maxFocus: this.maxFocus,
      potions: this.potions,
      strikePower: this.strikePower,
      statuses: this.statuses,
      gold: this.gold,
      score: this.score,
      streak: this.streak,
      relics: this.relics,
      phoenixUsed: this.phoenixUsed,
      battle: this.battle,
      room: this.room,
      decks: this.decks,
      stats: this.stats,
      accuracy: this.accuracy,
      missed: this.missed,
      rng: this.rng.state ?? null,
    };
    // The question bank is not part of a save: an open question keeps its text and finds its source again by id.
    return JSON.parse(JSON.stringify(plain, (key, value) => (key === 'item' ? undefined : value)));
  }

  static fromJSON(data, items = [], masterclass = COHESION_MASTERCLASS) {
    const d = data && typeof data === 'object' ? JSON.parse(JSON.stringify(data)) : null;
    if (!d || d.v !== 1 || !Array.isArray(d.map?.nodes) || d.map.rows?.length !== MAP_ROWS) return null;
    if (d.state === 'battle' ? !ENEMIES.some(e => e.id === d.battle?.enemy?.id) || !d.battle.enemy.intent : !['map', 'victory', 'defeat'].includes(d.state) && d.room?.type !== d.state) return null;

    const run = new TowerDungeonRun(items, masterclass, { difficulty: d.difficulty, seed: num(d.rng, 1) });
    run.map = d.map;
    run.nodeId = run._node(d.nodeId) ? d.nodeId : null;
    run.path = Array.isArray(d.path) ? d.path : [];
    run.state = d.state;
    run.maxHp = Math.max(1, num(d.maxHp, run.maxHp));
    run.hp = clamp(num(d.hp, run.maxHp), d.state === 'defeat' ? 0 : 1, run.maxHp);
    run.maxFocus = Math.max(1, num(d.maxFocus, MAX_FOCUS));
    run.focus = clamp(num(d.focus, 1), 0, run.maxFocus);
    for (const key of ['shield', 'potions', 'strikePower', 'gold', 'score', 'streak']) run[key] = Math.max(0, num(d[key]));
    run.statuses = cleanStatus(d.statuses);
    run.relics = RELICS.map(r => r.id).filter(id => d.relics?.includes(id)).sort((a, b) => d.relics.indexOf(a) - d.relics.indexOf(b));
    run.phoenixUsed = !!d.phoenixUsed;
    run.battle = d.state === 'battle' ? { challenges: {}, ...d.battle } : null;
    run.room = d.room || null;
    run.decks = { linker: d.decks?.linker || [], drill: d.decks?.drill || [] };
    run.stats = { ...run.stats, ...d.stats };
    run.missed = Array.isArray(d.missed) ? d.missed : [];
    run.rng = seededRng(num(d.rng, 1));
    for (const ch of Object.values(run.battle?.challenges || {})) {
      const id = String(ch.itemId);
      ch.item = run.linkers.get(id) || run.drills.get(id) || null;
    }
    return run;
  }
}
