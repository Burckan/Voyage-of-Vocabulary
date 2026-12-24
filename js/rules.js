// The rules of the game without a screen, so that they can be tested (build/rules.test.mjs).

export const LIFEBUOYS = 3;         // wrong channels the boat survives
export const PER_VOYAGE = 5;        // phrases in one voyage
export const RETRY_AFTER = 3;       // a missed phrase comes back this many gates later
export const MAX_RETRIES = 2;       // after that it waits for the harbour
export const REVIEW_DAYS = [1, 3, 7, 14, 30];

// ==================== small helpers ====================
export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// What the player typed and what we look for, in the same plain form. A Turkish keyboard gives ı and İ, a phone gives
// curly quotes, and nobody should lose a lantern for a hyphen, a capital or a full stop.
export const clean = t => String(t).replace(/İ/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i')
  .replace(/[‘’`´]/g, "'").replace(/[-‐‑–—_]/g, ' ').replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
export const fill = (sentence, phrase) => {
  const [a, b] = sentence.split('___');
  return a + (/^$|[.?!]\s*$/.test(a) ? phrase[0].toUpperCase() + phrase.slice(1) : phrase) + b;
};
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const pad = n => String(n).padStart(2, '0');
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

// ==================== typing ====================
// 'right' · 'other' fits, but another phrase is wanted, costs nothing · 'close' a letter or a small word away · 'wrong' · 'empty'
export function checkTyped(item, text) {
  const t = clean(text), all = [item.p, ...(item.ok || [])].map(clean);
  if (!t) return 'empty';
  if (all.includes(t)) return 'right';
  if ((item.also || []).map(clean).includes(t)) return 'other';
  const bare = s => s.replace(/\b(an?|the)\b/g, '').replace(/\s+/g, ' ').trim();
  if (all.some(a => bare(a) === bare(t) || distance(a, t) <= Math.max(1, Math.min(3, Math.floor(a.length / 7))))) return 'close';
  return 'wrong';
}
// First letters only: "a____ f__ a s__________"
export const firstLetters = p => p.replace(/[A-Za-z]+/g, w => (w.length === 1 ? w : w[0] + '_'.repeat(w.length - 1)));

// ==================== what a player knows ====================
// save.words[id] = { met: day, lit: day | undefined, box: 0…5, due: day | null }
export const newSave = () => ({ v: 1, words: {}, voyages: 0, days: [] });
export const isLit = (save, id) => !!save.words[id]?.lit;
export const litOn = (save, island) => island.items.filter(i => isLit(save, i.id)).length;
export const isDue = (save, id, day) => { const w = save.words[id]; return !!(w && w.due && w.due <= day); };
export const dueItems = (save, items, day) => items.filter(i => isDue(save, i.id, day)).sort((a, b) => save.words[a.id].due.localeCompare(save.words[b.id].due));

export function meet(save, id, day) { if (!save.words[id]) save.words[id] = { met: day, box: 0, due: null }; return save.words[id]; }
// how: 'clean' typed without help · 'helped' typed after a miss or a hint · 'copied' the answer had to be shown
export function settle(save, id, how, day) {
  const w = meet(save, id, day);
  if (how === 'clean') {
    if (!w.lit) w.lit = day;
    // Typing a phrase again before its day is good practice, but it does not push the next review away.
    if (!w.due || w.due <= day) { w.due = w.box < REVIEW_DAYS.length ? addDays(day, REVIEW_DAYS[w.box]) : null; w.box = Math.min(REVIEW_DAYS.length, w.box + 1); }
  } else { w.box = 0; w.due = addDays(day, 1); }
  return w;
}

// Five phrases of an island: up to two that are due, then phrases met but not typed, then new ones in the order of the
// list. On a finished island, whatever is due next.
export function pickPhrases(save, items, day, n = PER_VOYAGE) {
  const all = dueItems(save, items, day), due = all.filter(i => isLit(save, i.id)), dark = items.filter(i => !isLit(save, i.id)), w = i => save.words[i.id];
  // Missed phrases have a day of their own: before it, new phrases come first, so nobody sails the same five again and again.
  const waiting = [...all.filter(i => !isLit(save, i.id)), ...dark.filter(i => w(i) && !w(i).due), ...dark.filter(i => !w(i)), ...dark.filter(i => w(i)?.due > day)], first = due.slice(0, waiting.length ? Math.max(2, n - waiting.length) : n);
  const out = [...first, ...waiting].slice(0, n);
  if (out.length < n) {
    const rest = items.filter(i => !out.includes(i) && isLit(save, i.id)).sort((a, b) => (save.words[a.id].due || '9999').localeCompare(save.words[b.id].due || '9999'));
    if (!out.length) out.push(...rest.slice(0, n));
  }
  return out;
}

// ==================== a gate ====================
export function question(item, kind, rnd = Math.random, lastRight = -1) {
  const wrong = kind === 'form' ? item.f : item.d;
  let options = shuffle([item.p, ...wrong], rnd);
  if (options.indexOf(item.p) === lastRight) options = [...options.slice(1), options[0]]; // never the same channel twice running
  return { item, kind, text: kind === 'form' ? item.def : item.s, options, right: options.indexOf(item.p) };
}

export class Voyage {
  constructor(items, save, rnd = Math.random) {
    this.items = items; this.rnd = rnd;
    this.hull = LIFEBUOYS; this.points = 0; this.streak = 0; this.best = 0; this.passed = 0; this.clean = 0; this.towed = false;
    this.seen = new Set(); this.missed = new Set(); this.lastRight = -1;
    // New phrases are met twice, sentence first and form two gates later: S1 S2 F1 S3 F2 … Known ones pass one gate.
    const list = [];
    items.forEach((item, i) => {
      const known = !!save.words[item.id];
      list.push({ item, kind: known && rnd() < 0.5 ? 'form' : 'sentence', at: i * 2 });
      if (!known) list.push({ item, kind: 'form', at: i * 2 + 3 });
    });
    this.queue = list.sort((a, b) => a.at - b.at).map(({ item, kind }) => ({ item, kind, tries: 0 }));
    this.total = this.queue.length;
    this.gate = null;
  }
  get over() { return this.towed || !this.queue.length; }
  next() {
    if (this.over) return null;
    const q = this.queue.shift();
    this.gate = { ...question(q.item, q.kind, this.rnd, this.lastRight), tries: q.tries };
    this.lastRight = this.gate.right; this.seen.add(q.item.id);
    return this.gate;
  }
  answer(channel) {
    const g = this.gate, right = channel === g.right;
    this.gate = null;
    if (right) {
      this.passed++; this.streak++; this.best = Math.max(this.best, this.streak); if (!g.tries) this.clean++;
      const points = 100 + 20 * Math.min(5, this.streak - 1), repaired = g.tries > 0 && this.hull < LIFEBUOYS;
      this.points += points; if (repaired) this.hull++;
      return { right, points, repaired, streak: this.streak };
    }
    this.streak = 0; this.hull--; this.missed.add(g.item.id);
    if (g.tries < MAX_RETRIES) this.queue.splice(Math.min(RETRY_AFTER - 1, this.queue.length), 0, { item: g.item, kind: g.kind, tries: g.tries + 1 });
    if (this.hull <= 0) this.towed = true;
    return { right, points: 0, repaired: false, streak: 0, chosen: g.options[channel], hull: this.hull, towed: this.towed };
  }
  // Only phrases the player has met can be typed in the harbour.
  get harbour() { return this.items.filter(i => this.seen.has(i.id)); }
}

// Delayed events that follow the clock of the game: a pause holds them back, and closing the game forgets them.
export class Later {
  constructor() { this.list = []; }
  in(seconds, fn) { const t = { left: seconds, fn }; this.list.push(t); return t; }
  drop(t) { this.list = this.list.filter(x => x !== t); }
  run(dt) { const now = this.list.filter(t => (t.left -= dt) <= 0); this.list = this.list.filter(t => !now.includes(t)); for (const t of now) t.fn(); }
}

// ==================== the class race ====================
// Every round is one question for all teams. A right answer moves a boat one leg, three in a row one leg more.
export const LEGS = 10;
export const DECIDERS = 2;
export class Race {
  constructor(items, teams, rnd = Math.random, legs = LEGS) {
    this.teams = teams.map(name => ({ name, at: 0, streak: 0, right: 0 }));
    this.legs = legs; this.rnd = rnd; this.pool = items; this.queue = []; this.round = 0; this.lastRight = -1; this.log = []; this.deciders = 0; this.rivals = null;
  }
  // sentence, form, sentence, write: the last one is answered on paper
  next() {
    if (!this.queue.length) this.queue = shuffle(this.pool, this.rnd);
    const item = this.queue.shift(), kind = ['sentence', 'form', 'sentence', 'write'][this.round++ % 4];
    if (kind === 'write') return (this.gate = { item, kind, text: item.def, options: null, right: null });
    this.gate = question(item, kind, this.rnd, this.lastRight); this.lastRight = this.gate.right;
    return this.gate;
  }
  // got: for every team true, false or null (no answer)
  settle(got) {
    this.log.push({ item: this.gate.item, got: got.filter((_, i) => this.plays(i)) }); const level = this.level;
    const moves = this.teams.map((t, i) => {
      const from = t.at; if (!this.plays(i)) return { from, to: from, bonus: false };
      if (got[i]) { t.right++; t.streak++; t.at += t.streak % 3 === 0 ? 2 : 1; } else t.streak = 0;
      return { from, to: t.at, bonus: t.at - from === 2 };
    });
    if (level) this.deciders++; if (this.front.length > 1) this.rivals = this.front;
    return moves;
  }
  // Only the boats that crossed the line together sail the deciding rounds.
  plays(i) { return !this.rivals || this.rivals.includes(this.teams[i]); }
  get front() { const best = Math.max(...this.teams.map(t => t.at)); return best >= this.legs ? this.teams.filter(t => t.at === best) : []; }
  // Two or more boats side by side over the line: there is a deciding round.
  get level() { return this.front.length > 1 && this.deciders < DECIDERS; }
  // One boat alone in front over the line wins. After two deciding rounds the boats that are still level share the win.
  get winners() { return this.level ? [] : this.front; }
  get winner() { return this.winners[0] || null; }
  get hardest() { return this.log.filter(r => r.got.some(g => !g)).sort((a, b) => a.got.filter(Boolean).length - b.got.filter(Boolean).length).map(r => r.item).filter((x, i, a) => a.indexOf(x) === i); }
}
