// Pure rules for Tower Camp: stateful Cohesion Garden, resource tradeoffs, Bridge Forge catch, Scribe's Desk rhythm and Sky Ascent finale.
// Screen-free so every state transition and underflow guard is tested in build/camp.test.mjs.

export const SEEDS = [
  { id: 'add', name: 'Addition Seed', key: '1', grow: 4.5, sparks: 1, stamina: 6, color: '#4cc9ff', bloom: '#9ee7ff' },
  { id: 'con', name: 'Contrast Bulb', key: '2', grow: 7.5, sparks: 2, stamina: 9, color: '#5ee6a8', bloom: '#a7f3d0' },
  { id: 'b9', name: 'Band 9 Orchid', key: '3', grow: 10.5, sparks: 3, stamina: 14, color: '#ffd166', bloom: '#fff0b3' },
];
export const GRID_COLS = 4;
export const GRID_ROWS = 3;
export const MAX_STAMINA = 100;
export const MAX_ASCENT = 100;
export const SCRIBE_SPARK_COST = 2;
export const WORLD_BOUNDS = { minX: 78, maxX: 882, minY: 88, maxY: 562 };
export const STAR_PICKUP_R = 32;

// 12 optional golden stars across Base Courtyard: 8 along the torchlit pathways & garden edge, 4 on scenic overlooks.
export const CAMP_STARS = [
  { id: 0, x: 236, y: 206, kind: 'road' },
  { id: 1, x: 356, y: 205, kind: 'road' },
  { id: 2, x: 604, y: 205, kind: 'road' },
  { id: 3, x: 724, y: 206, kind: 'road' },
  { id: 4, x: 236, y: 444, kind: 'road' },
  { id: 5, x: 356, y: 446, kind: 'road' },
  { id: 6, x: 604, y: 446, kind: 'road' },
  { id: 7, x: 724, y: 444, kind: 'road' },
  { id: 8, x: 480, y: 126, kind: 'overlook' },
  { id: 9, x: 480, y: 526, kind: 'overlook' },
  { id: 10, x: 122, y: 324, kind: 'overlook' },
  { id: 11, x: 838, y: 324, kind: 'overlook' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function stepWalker(pos, target, speed, dt) {
  const tx = target.x - pos.x, ty = target.y - pos.y, d = Math.hypot(tx, ty);
  const step = speed * Math.max(0, Math.min(0.1, dt));
  if (d <= step || d < 4) {
    pos.x = clamp(target.x, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
    pos.y = clamp(target.y, WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
    pos.vx = 0; pos.vy = 0;
    return true;
  }
  pos.vx = (tx / d) * speed;
  pos.vy = (ty / d) * speed;
  pos.x = clamp(pos.x + pos.vx * Math.max(0, Math.min(0.1, dt)), WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
  pos.y = clamp(pos.y + pos.vy * Math.max(0, Math.min(0.1, dt)), WORLD_BOUNDS.minY, WORLD_BOUNDS.maxY);
  return false;
}

export const cleanText = t => String(t || '')
  .replace(/İ/g, 'i')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/ı/g, 'i')
  .replace(/[‘’`´]/g, "'")
  .replace(/[^a-z0-9',.;:?! ]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newCampSave() {
  return { sparks: 2, leaves: 1, ascent: 0, summited: false, stars: [], chats: 0, bridges: 0, drafts: 0, duelWins: 0, dailyStreak: 0, daily: null };
}

export const DAILY_QUESTS = [
  { id: 'harvest', label: 'Harvest 2 cohesion blooms', goal: 2 },
  { id: 'chat', label: 'Write 1 live sentence with Beatrice or Bram', goal: 1 },
  { id: 'zone', label: 'Finish Bridge Forge, Scribe’s Desk or a Duel', goal: 1 },
];

export const GALLERY_FRAMES = [
  {
    id: 'foundation',
    title: 'Foundation Arch',
    band: 'Band 6.0',
    subtitle: 'Forge 1 Bridge (10+ Stones) or hold 2+ Sparks',
    art: 'art/camp-bg.jpg',
    accent: '#4cc9ff',
    check: s => s.bridgeStones >= 10 || s.bridges >= 1 || s.sparks >= 2,
  },
  {
    id: 'scribe',
    title: 'Scribe’s Folio',
    band: 'Band 7.0',
    subtitle: 'Complete 1 Scribe’s Desk Essay Surgery',
    art: 'svg:folio',
    accent: '#5ee6a8',
    check: s => s.drafts >= 1,
  },
  {
    id: 'constellation',
    title: 'Star Constellation',
    band: 'Band 7.5',
    subtitle: 'Collect 6+ Courtyard Stars',
    art: 'svg:constellation',
    accent: '#ffd166',
    check: s => s.starCount >= 6,
  },
  {
    id: 'duel',
    title: 'Duel Champion',
    band: 'Band 8.0',
    subtitle: 'Win 1+ IELTS Duel Arena match',
    art: 'art/npc-bram.jpg',
    accent: '#ff8596',
    check: s => s.duelWins >= 1,
  },
  {
    id: 'mentor',
    title: 'Master Mentor’s Seal',
    band: 'Band 8.5',
    subtitle: 'Earn 1 Daily Quest Seal or 3+ Mentor Chats',
    art: 'art/npc-beatrice.jpg',
    accent: '#c084fc',
    check: s => s.dailyStreak >= 1 || s.dailyClaimed || s.chats >= 3,
  },
  {
    id: 'citadel',
    title: 'Band 9 Citadel Reunion',
    band: 'Band 9.0',
    subtitle: 'Reach 100% Ascent & Summit the Citadel',
    art: 'art/reunion-citadel.jpg',
    accent: '#ffd166',
    check: s => s.summited || s.ascent >= MAX_ASCENT,
  },
];

export function unlockedGallery(saveOrState) {
  const src = saveOrState || {};
  const starCount = src.stars instanceof Set
    ? src.stars.size
    : Array.isArray(src.stars)
      ? src.stars.length
      : Math.max(0, Number(src.starCount) || 0);
  const snap = {
    sparks: Math.max(0, Number(src.sparks) || 0),
    bridges: Math.max(0, Number(src.bridges) || 0),
    bridgeStones: Math.max(0, Number(src.bridgeStones) || 0),
    drafts: Math.max(0, Number(src.drafts) || 0),
    starCount,
    duelWins: Math.max(0, Number(src.duelWins) || 0),
    chats: Math.max(0, Number(src.chats) || 0),
    dailyStreak: Math.max(0, Number(src.dailyStreak) || 0),
    dailyClaimed: !!(src.daily && src.daily.claimed),
    ascent: Math.max(0, Number(src.ascent) || 0),
    summited: !!src.summited,
  };
  return GALLERY_FRAMES.map(({ id, title, band, subtitle, art, accent, check }) => ({
    id,
    title,
    band,
    subtitle,
    unlocked: Boolean(check(snap)),
    art,
    accent,
  }));
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- stateful Cohesion Garden + camp economy ----------
export class CampState {
  constructor(saved = null, { today = localToday() } = {}) {
    this.today = today;
    const base = { ...newCampSave(), ...(saved || {}) };
    this.sparks = Math.max(0, Number(base.sparks) || 0);
    this.leaves = Math.max(0, Number(base.leaves) || 0);
    this.stamina = MAX_STAMINA;
    this.ascent = clamp(Number(base.ascent) || 0, 0, MAX_ASCENT);
    this.summited = !!base.summited;
    const savedStars = Array.isArray(base.stars) ? base.stars : [];
    this.stars = new Set(savedStars.filter(id => Number.isInteger(id) && id >= 0 && id < CAMP_STARS.length));
    this.dailyStreak = Math.max(0, Number(base.dailyStreak) || 0);
    const d = base.daily && base.daily.day === today ? base.daily : null;
    this.daily = {
      day: today,
      progress: {
        harvest: Math.min(2, Number(d && d.progress && d.progress.harvest) || 0),
        chat: Math.min(1, Number(d && d.progress && d.progress.chat) || 0),
        zone: Math.min(1, Number(d && d.progress && d.progress.zone) || 0),
      },
      claimed: !!(d && d.claimed),
    };
    this.selectedSeed = 0;
    this.tiles = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => ({
      index: i, stage: 'empty', seed: null, age: 0, grow: 0,
    }));
    // Start with two live tiles so the courtyard feels welcoming immediately.
    this.tiles[1] = { index: 1, stage: 'growing', seed: 'add', age: 2.4, grow: SEEDS[0].grow };
    this.tiles[6] = { index: 6, stage: 'ready', seed: 'add', age: SEEDS[0].grow, grow: SEEDS[0].grow };
  }

  selectSeed(i) {
    if (i >= 0 && i < SEEDS.length) this.selectedSeed = i;
    return SEEDS[this.selectedSeed];
  }

  interactTile(index) {
    const t = this.tiles[index];
    if (!t) return { ok: false, reason: 'none' };
    if (t.stage === 'empty') {
      if (this.stamina < 4) return { ok: false, reason: 'tired' };
      const s = SEEDS[this.selectedSeed];
      this.stamina = clamp(this.stamina - 4, 0, MAX_STAMINA);
      t.stage = 'planted';
      t.seed = s.id;
      t.age = 0;
      t.grow = s.grow;
      return { ok: true, action: 'plant', seed: s, tile: t };
    }
    if (t.stage === 'ready') {
      const s = SEEDS.find(x => x.id === t.seed) || SEEDS[0];
      t.stage = 'empty';
      t.seed = null;
      t.age = 0;
      t.grow = 0;
      this.sparks += s.sparks;
      this.leaves += 1;
      this.stamina = clamp(this.stamina + s.stamina, 0, MAX_STAMINA);
      this.addAscent(6);
      return { ok: true, action: 'harvest', seed: s, sparks: s.sparks, tile: t };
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

  spendSparks(amount) {
    const n = Math.max(0, Math.floor(amount));
    if (this.sparks < n) return false;
    this.sparks -= n;
    return true;
  }

  spendStamina(amount) {
    const n = Math.max(0, Math.floor(amount));
    if (this.stamina < n) return false;
    this.stamina = clamp(this.stamina - n, 0, MAX_STAMINA);
    return true;
  }

  rest() {
    if (this.leaves >= 1) {
      this.leaves -= 1;
      this.stamina = MAX_STAMINA;
      return { brewed: true, stamina: this.stamina, leaves: this.leaves };
    }
    this.stamina = clamp(this.stamina + 35, 0, MAX_STAMINA);
    return { brewed: false, stamina: this.stamina, leaves: this.leaves };
  }

  addAscent(amount) {
    this.ascent = clamp(this.ascent + Math.max(0, amount), 0, MAX_ASCENT);
    return this.ascent;
  }

  get canAscend() {
    return this.ascent >= MAX_ASCENT || this.summited;
  }

  get starCount() {
    return this.stars.size;
  }

  get starCollector() {
    return this.stars.size >= CAMP_STARS.length;
  }

  // Smooth 0..1 atmosphere shift: 0 = golden twilight dusk, 1 = starry midnight Citadel.
  get nightFactor() {
    const a = this.ascent / MAX_ASCENT;
    const s = this.stars.size / CAMP_STARS.length;
    return clamp(a * 0.78 + s * 0.22, 0, 1);
  }

  collectStarAt(x, y) {
    for (const s of CAMP_STARS) {
      if (this.stars.has(s.id)) continue;
      if (Math.hypot(x - s.x, y - s.y) <= STAR_PICKUP_R) {
        this.stars.add(s.id);
        const count = this.stars.size;
        const allDone = count === CAMP_STARS.length;
        const bonusSparks = allDone ? 2 : count % 4 === 0 ? 1 : 0;
        if (bonusSparks) this.sparks += bonusSparks;
        this.addAscent(2);
        return { star: s, count, total: CAMP_STARS.length, bonusSparks, allDone };
      }
    }
    return null;
  }

  get questsDone() {
    return DAILY_QUESTS.filter(q => (this.daily.progress[q.id] || 0) >= q.goal).length;
  }

  recordQuest(id, amount = 1) {
    const q = DAILY_QUESTS.find(x => x.id === id);
    if (!q) return { completedAll: false };
    this.daily.progress[id] = Math.min(q.goal, (this.daily.progress[id] || 0) + Math.max(1, amount));
    if (!this.daily.claimed && this.questsDone === DAILY_QUESTS.length) {
      this.daily.claimed = true;
      this.dailyStreak += 1;
      this.sparks += 3;
      this.addAscent(25);
      return { completedAll: true, streak: this.dailyStreak };
    }
    return { completedAll: false, done: this.questsDone, total: DAILY_QUESTS.length };
  }

  completeAscent() {
    this.summited = true;
    this.ascent = MAX_ASCENT;
    this.sparks += 3;
  }

  exportTo(prev = null) {
    const out = { ...newCampSave(), ...(prev || {}) };
    out.sparks = Math.max(0, this.sparks);
    out.leaves = Math.max(0, this.leaves);
    out.ascent = this.ascent;
    out.summited = this.summited;
    out.stars = [...this.stars].sort((a, b) => a - b);
    out.dailyStreak = this.dailyStreak;
    out.daily = { day: this.daily.day, progress: { ...this.daily.progress }, claimed: this.daily.claimed };
    return out;
  }
}

export function playableContext(items) {
  const all = items.filter(q =>
    q && q.k === 'context' && typeof q.q === 'string' && q.q.split('________').length === 2
    && Array.isArray(q.o) && q.o.length >= 3 && q.o[0].length <= 28
  );
  const core = all.filter(q => typeof q.id !== 'number' || q.id < 1000);
  return core.length >= 5 ? core : all;
}

// ---------- Mini-Game 1: Bridge Forge (Linker Catch) ----------
export class BridgeCatchGame {
  constructor(items, { rounds = 5, rng = Math.random } = {}) {
    const ok = playableContext(items);
    this.pool = shuffle(ok, rng).slice(0, Math.min(rounds, ok.length));
    this.rng = rng;
    this.index = 0;
    this.lane = 1;
    this.score = 0;
    this.caught = 0;
    this.missed = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.goldenCaught = 0;
    this.over = this.pool.length === 0;
    this.wave = null;
    if (!this.over) this.nextWave();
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
    const q = this.pool[this.index];
    const wrong = shuffle(q.o.slice(1).filter(o => o.length <= 28), this.rng).slice(0, 2);
    const labels = shuffle([q.o[0], ...wrong], this.rng);
    const right = labels.indexOf(q.o[0]);
    const round = this.index + 1;
    const golden = round % 4 === 0;
    this.wave = {
      round,
      total: this.pool.length,
      q,
      right,
      golden,
      stones: labels.map((text, lane) => ({ lane, text, right: lane === right, golden, y: 0 })),
      y: 0,
      speed: 0.135 + this.index * 0.012,
      resolved: false,
    };
    return this.wave;
  }

  step(dt) {
    if (this.over || !this.wave || this.wave.resolved) return null;
    this.wave.y += this.wave.speed * Math.max(0, Math.min(0.1, dt));
    for (const s of this.wave.stones) s.y = this.wave.y;
    if (this.wave.y >= 1) return this.resolve(this.lane);
    return null;
  }

  resolve(lane = this.lane) {
    if (!this.wave || this.wave.resolved) return null;
    this.wave.resolved = true;
    const chosen = this.wave.stones[clamp(lane, 0, 2)];
    const ok = !!chosen.right;
    const golden = !!this.wave.golden;
    let points = 0;
    let value = 0;
    if (ok) {
      this.caught += 1;
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      if (golden) this.goldenCaught += 1;
      value = golden ? 2 : 1;
      points = (100 + (this.streak - 1) * 25) * value;
      this.score += points;
    } else {
      this.missed += 1;
      this.streak = 0;
    }
    const res = {
      ok,
      chosen: chosen.text,
      right: this.wave.q.o[0],
      q: this.wave.q,
      golden,
      value,
      points,
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
    this.index += 1;
    if (this.index >= this.pool.length) this.over = true;
    return res;
  }
}

// ---------- Mini-Game 2: Scribe's Desk (Deep Work Rhythm) ----------
export class ScribeGame {
  constructor(items, { rounds = 4, rng = Math.random } = {}) {
    const ok = playableContext(items);
    this.pool = shuffle(ok, rng).slice(0, Math.min(rounds, ok.length));
    this.rng = rng;
    this.index = 0;
    this.score = 0;
    this.perfect = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.over = this.pool.length === 0;
    this.task = null;
    if (!this.over) this.nextTask();
  }

  nextTask() {
    if (this.index >= this.pool.length) {
      this.over = true;
      this.task = null;
      return null;
    }
    const q = this.pool[this.index];
    const wrong = q.o[1 + Math.floor(this.rng() * (q.o.length - 1))];
    const pair = shuffle([
      { text: q.o[0], right: true },
      { text: wrong, right: false },
    ], this.rng);
    this.task = {
      round: this.index + 1,
      total: this.pool.length,
      q,
      wrong,
      pair,
      step: 'diagnose', // 'diagnose' (cross out the mismatched linker) -> 'inscribe' (write in the Band 9 linker x3)
      strokes: 0,
      needStrokes: 3,
      clean: true,
    };
    return this.task;
  }

  diagnose(choiceIndex) {
    if (this.over || !this.task || this.task.step !== 'diagnose') return null;
    const picked = this.task.pair[choiceIndex];
    if (!picked) return null;
    if (!picked.right) {
      this.task.step = 'inscribe';
      return {
        ok: true,
        wrong: picked.text,
        right: this.task.q.o[0],
        clean: this.task.clean,
        streak: this.streak,
        bestStreak: this.bestStreak,
      };
    }
    this.task.clean = false;
    this.streak = 0;
    return {
      ok: false,
      message: `“${picked.text}” actually fits! Cross out the mismatched linker instead.`,
      clean: false,
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  inscribe() {
    if (this.over || !this.task || this.task.step !== 'inscribe') return null;
    this.task.strokes += 1;
    if (this.task.strokes < this.task.needStrokes) {
      return {
        done: false,
        strokes: this.task.strokes,
        need: this.task.needStrokes,
        streak: this.streak,
        bestStreak: this.bestStreak,
      };
    }
    const q = this.task.q;
    const clean = this.task.clean;
    if (clean) {
      this.perfect += 1;
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    } else {
      this.streak = 0;
    }
    const pts = clean ? 150 + (this.streak - 1) * 20 : 90;
    this.score += pts;
    this.index += 1;
    const finished = this.index >= this.pool.length;
    if (finished) this.over = true;
    return {
      done: true,
      finished,
      points: pts,
      clean,
      streak: this.streak,
      bestStreak: this.bestStreak,
      q,
    };
  }
}

// ---------- Mini-Game 3: Band 9 Citadel Sky Ascent Finale ----------
export class SkyAscent {
  constructor() {
    this.progress = 0;
    this.y = 0.56;
    this.vy = 0;
    this.ringsCaught = 0;
    this.done = false;
    this.rings = [
      { at: 20, y: 0.44, taken: false },
      { at: 44, y: 0.34, taken: false },
      { at: 66, y: 0.48, taken: false },
      { at: 85, y: 0.35, taken: false },
    ];
  }

  lift() {
    if (this.done) return;
    this.vy = -0.58;
  }

  step(dt) {
    if (this.done) return false;
    const d = Math.max(0, Math.min(0.06, dt));
    this.vy = clamp(this.vy + 1.16 * d, -0.75, 0.72);
    this.y = clamp(this.y + this.vy * d, 0.14, 0.84);
    if (this.y >= 0.84 && this.vy > 0) this.vy = -0.24; // warm updraft keeps the balloon aloft
    this.progress = clamp(this.progress + 11.5 * d, 0, 100);
    for (const r of this.rings) {
      if (!r.taken && Math.abs(this.progress - r.at) < 4.5 && Math.abs(this.y - r.y) < 0.17) {
        r.taken = true;
        this.ringsCaught += 1;
      }
    }
    if (this.progress >= 100) {
      this.done = true;
      return true;
    }
    return false;
  }
}
