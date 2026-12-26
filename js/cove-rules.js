// Pure rules for the Island Cove: stateful garden tiles, resource tradeoffs, Cargo Catch, Lantern Forge and Beacon Flight.
// Screen-free so every state transition and underflow guard is tested in build/cove.test.mjs.
import { clean, shuffle } from './rules.js';

export const CROPS = [
  { id: 'seed', name: 'Phrase Seed', key: '1', grow: 4.5, oil: 1, energy: 6, color: '#e2a43b', bloom: '#ffd86b' },
  { id: 'bulb', name: 'Collocation Bulb', key: '2', grow: 7.5, oil: 2, energy: 9, color: '#3b8c6e', bloom: '#6ee7b7' },
  { id: 'orchid', name: 'Band 9 Orchid', key: '3', grow: 10.5, oil: 3, energy: 14, color: '#bc2130', bloom: '#f79aa1' },
];
export const GRID_COLS = 4;
export const GRID_ROWS = 3;
export const MAX_ENERGY = 100;
export const MAX_READINESS = 100;
export const FORGE_OIL_COST = 2;
export const REST_BLOOM_COST = 1;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function newCoveSave() {
  return { oil: 2, blooms: 1, readiness: {}, beacons: {}, chats: 0, catches: 0, forges: 0 };
}

// ---------- stateful garden + cove economy ----------
// Every resource deduction is strictly clamped so rapid taps or key repeats can never underflow below zero.
export class CoveState {
  constructor(islandId, saved = null) {
    this.islandId = islandId;
    const base = { ...newCoveSave(), ...(saved || {}) };
    this.oil = Math.max(0, Number(base.oil) || 0);
    this.blooms = Math.max(0, Number(base.blooms) || 0);
    this.energy = MAX_ENERGY;
    this.readiness = clamp(Number((base.readiness && base.readiness[islandId]) || 0), 0, MAX_READINESS);
    this.beaconLit = !!(base.beacons && base.beacons[islandId]);
    this.selectedCrop = 0;
    this.tiles = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => ({
      index: i, stage: 'empty', crop: null, age: 0, grow: 0,
    }));
    // Start with two sprouts already growing so the cove feels alive on arrival.
    this.tiles[1] = { index: 1, stage: 'growing', crop: 'seed', age: 2.5, grow: CROPS[0].grow };
    this.tiles[6] = { index: 6, stage: 'ready', crop: 'seed', age: CROPS[0].grow, grow: CROPS[0].grow };
  }

  selectCrop(i) {
    if (i >= 0 && i < CROPS.length) this.selectedCrop = i;
    return CROPS[this.selectedCrop];
  }

  // Interact with one garden tile (SPACE): plant if empty, harvest if ready.
  interactTile(index) {
    const t = this.tiles[index];
    if (!t) return { ok: false, reason: 'none' };
    if (t.stage === 'empty') {
      if (this.energy < 4) return { ok: false, reason: 'tired' };
      const c = CROPS[this.selectedCrop];
      this.energy = clamp(this.energy - 4, 0, MAX_ENERGY);
      t.stage = 'planted';
      t.crop = c.id;
      t.age = 0;
      t.grow = c.grow;
      return { ok: true, action: 'plant', crop: c, tile: t };
    }
    if (t.stage === 'ready') {
      const c = CROPS.find(x => x.id === t.crop) || CROPS[0];
      t.stage = 'empty';
      t.crop = null;
      t.age = 0;
      t.grow = 0;
      this.oil += c.oil;
      this.blooms += 1;
      this.energy = clamp(this.energy + c.energy, 0, MAX_ENERGY);
      this.addReadiness(6);
      return { ok: true, action: 'harvest', crop: c, oil: c.oil, tile: t };
    }
    return { ok: false, reason: 'growing', left: Math.max(0, t.grow - t.age) };
  }

  tick(dt) {
    const step = Math.max(0, Math.min(0.25, dt));
    for (const t of this.tiles) {
      if (t.stage === 'planted' || t.stage === 'growing') {
        t.age += step;
        if (t.age >= t.grow) t.stage = 'ready';
        else if (t.age >= t.grow * 0.35) t.stage = 'growing';
      }
    }
  }

  spendOil(amount) {
    const n = Math.max(0, Math.floor(amount));
    if (this.oil < n) return false;
    this.oil -= n;
    return true;
  }

  spendEnergy(amount) {
    const n = Math.max(0, Math.floor(amount));
    if (this.energy < n) return false;
    this.energy = clamp(this.energy - n, 0, MAX_ENERGY);
    return true;
  }

  // Harbour Kettle: brew tea from a harvested bloom (or take a quiet breather) to refill energy.
  rest() {
    if (this.blooms >= REST_BLOOM_COST) {
      this.blooms -= REST_BLOOM_COST;
      this.energy = MAX_ENERGY;
      return { brewed: true, energy: this.energy, blooms: this.blooms };
    }
    this.energy = clamp(this.energy + 35, 0, MAX_ENERGY);
    return { brewed: false, energy: this.energy, blooms: this.blooms };
  }

  addReadiness(amount) {
    this.readiness = clamp(this.readiness + Math.max(0, amount), 0, MAX_READINESS);
    return this.readiness;
  }

  get canFlyBeacon() {
    return this.readiness >= MAX_READINESS || this.beaconLit;
  }

  completeBeacon() {
    this.beaconLit = true;
    this.readiness = MAX_READINESS;
    this.oil += 3;
  }

  exportTo(coveSave) {
    const out = { ...newCoveSave(), ...(coveSave || {}) };
    out.oil = Math.max(0, this.oil);
    out.blooms = Math.max(0, this.blooms);
    out.readiness = { ...(out.readiness || {}), [this.islandId]: this.readiness };
    out.beacons = { ...(out.beacons || {}), ...(this.beaconLit ? { [this.islandId]: true } : {}) };
    return out;
  }
}

// ---------- Mini-Game 1: Pier Cargo Catch ----------
// Word crates drift down three tide lanes toward the boat. Catch the true IELTS phrase; dodge wrong forms & distractors.
export class CargoGame {
  constructor(items, { rounds = 5, rnd = Math.random } = {}) {
    this.pool = shuffle(items, rnd).slice(0, Math.min(rounds, items.length));
    this.rnd = rnd;
    this.index = 0;
    this.lane = 1;
    this.score = 0;
    this.caught = 0;
    this.missed = 0;
    this.streak = 0;
    this.over = false;
    this.wave = null;
    this.nextWave();
  }

  steer(dir) {
    this.lane = clamp(this.lane + dir, 0, 2);
    return this.lane;
  }

  setLane(lane) {
    this.lane = clamp(lane, 0, 2);
    return this.lane;
  }

  nextWave() {
    if (this.index >= this.pool.length) {
      this.over = true;
      this.wave = null;
      return null;
    }
    const item = this.pool[this.index];
    const kind = this.index % 2 === 0 ? 'sentence' : 'form';
    const wrong = kind === 'form' ? item.f : item.d;
    const labels = shuffle([item.p, ...wrong], this.rnd);
    const right = labels.indexOf(item.p);
    this.wave = {
      round: this.index + 1,
      total: this.pool.length,
      item,
      kind,
      prompt: kind === 'form' ? item.def : item.s,
      crates: labels.map((text, lane) => ({ lane, text, right: lane === right, y: 0 })),
      right,
      resolved: false,
      y: 0,
      speed: 0.145 + this.index * 0.012,
    };
    return this.wave;
  }

  step(dt) {
    if (this.over || !this.wave || this.wave.resolved) return null;
    this.wave.y += this.wave.speed * Math.max(0, Math.min(0.1, dt));
    for (const c of this.wave.crates) c.y = this.wave.y;
    if (this.wave.y >= 1) return this.resolve(this.lane);
    return null;
  }

  resolve(lane = this.lane) {
    if (!this.wave || this.wave.resolved) return null;
    this.wave.resolved = true;
    const chosen = this.wave.crates[clamp(lane, 0, 2)];
    const ok = !!chosen.right;
    if (ok) {
      this.caught += 1;
      this.streak += 1;
      this.score += 100 + (this.streak - 1) * 25;
    } else {
      this.missed += 1;
      this.streak = 0;
    }
    const result = { ok, chosen: chosen.text, right: this.wave.item.p, item: this.wave.item, kind: this.wave.kind };
    this.index += 1;
    if (this.index >= this.pool.length) this.over = true;
    return result;
  }
}

// ---------- Mini-Game 2: Harbour Lantern Forge (Deep Work Rhythm) ----------
// Alternate cleanly between INSPECT (Q: spot the broken form) and FORGE (R: strike in the true IELTS phrase).
export class ForgeGame {
  constructor(items, { rounds = 4, rnd = Math.random } = {}) {
    this.pool = shuffle(items, rnd).slice(0, Math.min(rounds, items.length));
    this.rnd = rnd;
    this.index = 0;
    this.score = 0;
    this.perfect = 0;
    this.over = false;
    this.task = null;
    this.nextTask();
  }

  nextTask() {
    if (this.index >= this.pool.length) {
      this.over = true;
      this.task = null;
      return null;
    }
    const item = this.pool[this.index];
    const flaw = item.f[Math.floor(this.rnd() * item.f.length)];
    const pair = shuffle([
      { text: item.p, right: true },
      { text: flaw, right: false },
    ], this.rnd);
    this.task = {
      round: this.index + 1,
      total: this.pool.length,
      item,
      flaw,
      pair,
      step: 'inspect', // 'inspect' (spot the flawed form) -> 'forge' (hammer the clean form x3)
      strikes: 0,
      needStrikes: 3,
      clean: true,
    };
    return this.task;
  }

  // Step 1: pick which of the two cards is the BROKEN form to strip away.
  inspect(choiceIndex) {
    if (this.over || !this.task || this.task.step !== 'inspect') return null;
    const picked = this.task.pair[choiceIndex];
    if (!picked) return null;
    if (!picked.right) {
      this.task.step = 'forge';
      return { ok: true, step: 'forge', flaw: picked.text, right: this.task.item.p };
    }
    this.task.clean = false;
    return { ok: false, step: 'inspect', message: `“${picked.text}” is actually the clean IELTS phrase! Strip away the flawed one.` };
  }

  // Step 2: hammer the glowing lantern 3 times (R / tap Forge) to lock the clean phrase into the glass.
  strike() {
    if (this.over || !this.task || this.task.step !== 'forge') return null;
    this.task.strikes += 1;
    if (this.task.strikes < this.task.needStrikes) {
      return { done: false, strikes: this.task.strikes, need: this.task.needStrikes };
    }
    const item = this.task.item;
    const pts = this.task.clean ? 150 : 90;
    this.score += pts;
    if (this.task.clean) this.perfect += 1;
    this.index += 1;
    const finished = this.index >= this.pool.length;
    if (finished) this.over = true;
    return { done: true, finished, points: pts, item };
  }
}

// ---------- Mini-Game 3: Grand Beacon Flight Finale ----------
// Gentle soaring finale: lift the lantern gull up through night-sky thermals to reach the Lighthouse Crown.
export class BeaconFlight {
  constructor() {
    this.progress = 0; // 0..100 distance to lighthouse crown
    this.y = 0.52;     // 0 = top, 1 = sea
    this.vy = 0;
    this.sparks = 0;
    this.done = false;
    this.rings = [
      { at: 20, y: 0.42, taken: false },
      { at: 42, y: 0.34, taken: false },
      { at: 64, y: 0.48, taken: false },
      { at: 84, y: 0.36, taken: false },
    ];
  }

  flap() {
    if (this.done) return;
    this.vy = -0.58;
  }

  step(dt) {
    if (this.done) return false;
    const d = Math.max(0, Math.min(0.06, dt));
    this.vy = clamp(this.vy + 1.18 * d, -0.75, 0.72);
    this.y = clamp(this.y + this.vy * d, 0.14, 0.84);
    if (this.y >= 0.84 && this.vy > 0) this.vy = -0.22; // gentle sea breeze catches you; never a cruel game over
    this.progress = clamp(this.progress + 11.5 * d, 0, 100);
    for (const r of this.rings) {
      if (!r.taken && Math.abs(this.progress - r.at) < 4.5 && Math.abs(this.y - r.y) < 0.17) {
        r.taken = true;
        this.sparks += 1;
      }
    }
    if (this.progress >= 100) {
      this.done = true;
      return true;
    }
    return false;
  }
}

export function matchesPhraseLoose(sentence, item) {
  const s = clean(sentence);
  if (!s) return { matched: false, trap: null };
  for (const wrong of item.f || []) {
    if (s.includes(clean(wrong))) return { matched: false, trap: wrong };
  }
  const targets = [item.p, ...(item.ok || [])].map(clean);
  for (const t of targets) {
    if (s.includes(t)) return { matched: true, exact: true, trap: null };
    // Allow natural English inflection on the first verb (e.g. "applied for a scholarship", "acquiring skills").
    const words = t.split(' ');
    if (words.length >= 2) {
      const head = words[0];
      const stem = head.length > 4 ? head.slice(0, -1) : head;
      const tail = words.slice(1).join(' ');
      if (s.includes(tail) && new RegExp(`\\b${stem}[a-z]{0,4}\\b`).test(s)) {
        return { matched: true, exact: false, trap: null };
      }
    }
  }
  return { matched: false, trap: null };
}
