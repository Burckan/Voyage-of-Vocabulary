// Tower Run: the rules of the game, without any graphics, so they can be tested with `node --test build/*.test.mjs`.
// A run is a chain of gates. Each gate is one sentence with a gap; three lanes carry three linkers.

export const HEARTS = 3;
export const FEVER_STREAK = 5;
export const GATES_PER_CHAPTER = 5;
export const SUMMIT_GATES = GATES_PER_CHAPTER * 5;
export const RETRY_AFTER = 3;            // other gates in between, so the player remembers the linker, not the lane
export const REVIEW_EVERY = 4;           // every fourth gate can be a question that is due for review today
export const MAX_LABEL = 26;             // longer linkers do not fit on a gate or a phone button
export const PACES = { calm: 1.5, steady: 1.1, fast: 0.78 };
const LEVEL_ORDER = {
  easy: ['easy', 'default', 'hard'], default: ['default', 'easy', 'hard'],
  hard: ['hard', 'default', 'easy'], extreme: ['extreme', 'hard', 'default', 'easy'],
};
export function runLevel(level) {
  // 29.12.2026 — Medium is stored as "default" in existing runs and in the question bank.
  return typeof level === 'string' && Object.hasOwn(LEVEL_ORDER, level) ? level : 'default';
}

const key = s => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const fits = o => o.length <= MAX_LABEL && !o.startsWith('[');

export function isPlayable(q) {
  return q.k === 'context' && q.q.split('________').length === 2 && fits(q.o[0]) && q.o.slice(1).filter(fits).length >= 2;
}

// Seconds a player gets before the gates: reading the sentence, then weighing three linkers.
export function readingSeconds(q, pace = 'steady') {
  const words = q.q.split(/\s+/).length;
  return (3.5 + words * 0.36) * (PACES[pace] || PACES.steady);
}

export function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Four options become three. The most tempting wrong one always stays: the same function, or a shared word (despite / despite of).
export function threeOptions(q, { sameFunction = () => false, rng = Math.random, lastLanes = [] } = {}) {
  const right = q.o[0];
  const words = new Set(key(right).split(' ').filter(w => w.length > 2));
  const closeness = o => (key(o).split(' ').some(w => words.has(w)) ? 3 : 0) + (sameFunction(q, o) ? 2 : 0);
  const wrong = shuffle(q.o.slice(1).filter(fits), rng).sort((a, b) => closeness(b) - closeness(a)).slice(0, 2);
  let options = shuffle([right, ...wrong], rng);
  // The right gate is never in the same lane three times running.
  const [a, b] = lastLanes.slice(-2);
  if (a !== undefined && a === b && options.indexOf(right) === a) options = [options[1], options[2], options[0]];
  return options;
}

export class Run {
  constructor({ items, level = 'default', due = [], recent = [], sameFunction, rng = Math.random }) {
    this.items = items.filter(isPlayable);
    this.level = runLevel(level);
    this.extreme = level === 'extreme';
    if (this.extreme) {
      // 29.12.2026 — The Observatory and Citadel carry the Band 8–9 material.
      // Borrow those questions from the first gate, keeping the climb and reviews intact.
      const hard = this.items.filter(q => q.d === 'hard' || q.d === 'extreme');
      const advanced = hard.filter(q => q.c >= 4 || q.band >= 8 || q.d === 'extreme');
      this.challenges = advanced.length ? advanced : hard;
    }
    this.byId = new Map(this.items.map(q => [q.id, q]));
    this.due = due.filter(id => this.byId.has(id));
    this.recent = new Set(recent);
    this.sameFunction = sameFunction;
    this.rng = rng;
    this.used = new Set();
    this.lanes = [];
    this.retries = [];                   // [{ q, at, missed }]
    this.missed = [];
    this.hearts = this.extreme ? 2 : HEARTS;
    this.passed = 0;                     // right answers: this is the climb
    this.asked = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.score = 0;
    this.coins = 0;
    this.log = [];                       // [{ linker, ok, topic }] for every answered gate in this run
    this.acrobats = 0;
    this.sentinels = 0;
    this.vaults = 0;
    this.gate = null;
  }

  get chapter() { return Math.min(5, 1 + Math.floor(this.passed / GATES_PER_CHAPTER)); }
  get fever() { return this.streak >= FEVER_STREAK; }
  get over() { return this.hearts <= 0; }

  nextGate() {
    let q = null, retryOf = null, review = false;
    const back = this.retries.findIndex(r => r.at <= this.asked);
    if (back >= 0) {
      retryOf = this.retries.splice(back, 1)[0].q;
      q = this.sibling(retryOf) || retryOf;
    } else if (this.asked % REVIEW_EVERY === 1) {
      const id = this.due.find(i => !this.used.has(i));
      if (id !== undefined) { q = this.byId.get(id); review = true; }
    }
    if (!q) q = this.fresh();
    this.used.add(q.id);
    const options = threeOptions(q, { sameFunction: this.sameFunction, rng: this.rng, lastLanes: this.lanes });
    const right = options.indexOf(q.o[0]);
    this.lanes.push(right);
    this.asked += 1;
    this.gate = { q, options, right, retryOf, review, answered: false };
    return this.gate;
  }

  // Another sentence for the same linker shows whether the player learned the linker or only this sentence.
  sibling(q) {
    const want = key(q.o[0]);
    return shuffle(this.items.filter(x => x.id !== q.id && !this.used.has(x.id) && key(x.o[0]) === want), this.rng)[0] || null;
  }

  fresh() {
    const source = this.challenges?.length ? this.challenges : this.items.filter(q => q.c === this.chapter);
    const open = source.filter(q => !this.used.has(q.id));
    for (const avoidRecent of [true, false]) {
      for (const d of LEVEL_ORDER[this.level]) {
        const pool = open.filter(q => q.d === d && !(avoidRecent && this.recent.has(q.id)));
        if (pool.length) return pool[Math.floor(this.rng() * pool.length)];
      }
    }
    // A very long run has used the whole pool: start it again.
    source.forEach(q => this.used.delete(q.id));
    return source[Math.floor(this.rng() * source.length)];
  }

  answer(lane, { swift = false, topic } = {}) {
    const g = this.gate;
    if (!g || g.answered || this.over) return null;
    g.answered = true;
    const before = this.chapter;
    const ok = lane === g.right;
    this.log.push({ linker: g.q.o[0], ok, topic: topic || g.q.pack || g.q.funcCat || g.q.t || '' });
    if (this.log.length > 120) this.log.shift();
    if (ok) {
      this.passed += 1;
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const points = this.award(100 + 20 * Math.min(5, this.streak - 1) + (swift ? 50 : 0));
      const heartBack = !!g.retryOf && this.hearts < HEARTS;
      if (heartBack) this.hearts += 1;
      return { ok: true, points, swift, heartBack, newChapter: this.chapter > before ? this.chapter : 0, summit: this.passed === SUMMIT_GATES, bonus: this.streak % 3 === 0, fever: this.fever, feverStart: this.streak === FEVER_STREAK };
    }
    const hadStreak = this.streak;
    this.streak = 0;
    this.hearts -= 1;
    const chosen = g.options[lane];
    const entry = this.missed.find(m => key(m.right) === key(g.q.o[0]));
    if (!entry) this.missed.push({ q: g.q, right: g.q.o[0], chosen });
    const comesBack = !g.retryOf && !this.over;
    if (comesBack) this.retries.push({ q: g.q, at: this.asked + RETRY_AFTER });
    return { ok: false, chosen, hadStreak, comesBack, over: this.over };
  }

  award(base) {
    const points = this.extreme ? base * 2 : base;
    this.score += points;
    return points;
  }
  coin() { this.coins += 1; this.award(this.fever ? 10 : 5); }
  // 29.12.2026: a missed gate costs a heart but never skips the chapter guardian.
  isSentinelGate(gateNum = this.passed + 1) { return gateNum > 0 && gateNum % GATES_PER_CHAPTER === 0; }
  recordSentinel() { this.sentinels += 1; return this.award(50); }
  recordVault() { this.vaults += 1; return this.award(30); }
  recordAcrobat() { this.acrobats += 1; return this.award(25); }
}
