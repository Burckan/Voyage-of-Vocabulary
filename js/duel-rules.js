// Pure rules for Voyage 2-Player IELTS Duel Arena (same keyboard or classroom smartboard).
// Screen-free so every round, combo, counter, special and KO transition is tested in build/duel.test.mjs.
import { question, shuffle } from './rules.js';

export const MAX_HP = 100;
export const ROUND_SECONDS = 60;
export const WINS_NEEDED = 2;
export const BASE_DMG = 18;
export const SPECIAL_DMG = 32;
export const COUNTER_BONUS = 6;
export const CRIT_BONUS = 4;
export const CRIT_WINDOW = 2.2;
export const LOCK_SECONDS = 0.85;
export const RIVALS = {
  cadet:   { id: 'cadet',   name: 'Captain Pip (Band 6.5)',  portrait: 'pip',     minSec: 4.8, maxSec: 7.2, accuracy: 0.72 },
  captain: { id: 'captain', name: 'Barnaby (Band 7.5)',      portrait: 'barnaby', minSec: 3.0, maxSec: 5.0, accuracy: 0.85 },
  master:  { id: 'master',  name: 'Admiral Examiner (Band 9)', portrait: 'barnaby', minSec: 2.0, maxSec: 3.4, accuracy: 0.94 },
};

export class DuelMatch {
  constructor(items, { names = ['Captain 1', 'Captain 2'], rival = null, rnd = Math.random } = {}) {
    this.pool = items.slice();
    this.rnd = rnd;
    this.rival = rival && RIVALS[rival] ? RIVALS[rival] : null;
    this.aiDelay = 0;
    this.aiElapsed = 0;
    this.aiChoice = 0;
    this.queue = [];
    this.lastRight = -1;
    this.round = 1;
    this.clock = ROUND_SECONDS;
    this.promptIndex = 0;
    this.prompt = null;
    this.promptAge = 0;
    this.promptTried = [false, false];
    this.suddenDeath = false;
    this.over = false;
    this.roundOver = false;
    this.winner = -1;
    this.missed = [];
    const p2Name = this.rival ? this.rival.name : (names[1] || 'Captain 2');
    this.fighters = [0, 1].map(i => ({
      id: i,
      name: i === 1 ? p2Name : (names[0] || 'Captain 1'),
      hp: MAX_HP,
      wins: 0,
      combo: 0,
      bestCombo: 0,
      hits: 0,
      misses: 0,
      attempts: 0,
      crits: 0,
      fastest: null,
      specials: 0,
      lock: 0,
    }));
    this.nextPrompt();
  }

  nextPrompt() {
    if (this.over || this.roundOver) return null;
    if (!this.queue.length) this.queue = shuffle(this.pool, this.rnd);
    const item = this.queue.shift();
    const kind = this.promptIndex++ % 2 === 0 ? 'sentence' : 'form';
    this.prompt = question(item, kind, this.rnd, this.lastRight);
    this.promptAge = 0;
    this.lastRight = this.prompt.right;
    this.promptTried = [false, false];
    this.fighters[0].lock = 0;
    this.fighters[1].lock = 0;
    if (this.rival) {
      this.aiElapsed = 0;
      this.aiDelay = this.rival.minSec + this.rnd() * (this.rival.maxSec - this.rival.minSec);
      const right = this.prompt.right;
      this.aiChoice = this.rnd() < this.rival.accuracy ? right : (right + 1 + Math.floor(this.rnd() * 2)) % 3;
    }
    return this.prompt;
  }

  get aiProgress() {
    if (!this.rival || !this.prompt || this.over || this.roundOver || this.promptTried[1] || this.aiDelay <= 0) return 0;
    return Math.max(0, Math.min(1, this.aiElapsed / this.aiDelay));
  }

  stepAI(dt) {
    if (!this.rival || !this.prompt || this.over || this.roundOver || this.promptTried[1]) return null;
    if (this.fighters[1].lock > 0) return null;
    this.aiElapsed += Math.max(0, Math.min(0.1, dt));
    if (this.aiElapsed >= this.aiDelay) return this.pick(1, this.aiChoice);
    return null;
  }

  // Player (0 or 1) picks option (0, 1, or 2).
  pick(player, choice) {
    if (this.over || this.roundOver || !this.prompt) return null;
    const me = this.fighters[player];
    const foe = this.fighters[1 - player];
    if (!me || me.lock > 0 || this.promptTried[player]) return null;
    this.promptTried[player] = true;
    me.attempts += 1;

    const q = this.prompt;
    if (choice === q.right) {
      me.hits += 1;
      me.combo += 1;
      me.bestCombo = Math.max(me.bestCombo, me.combo);
      const special = me.combo >= 3;
      const counter = this.promptTried[1 - player];
      const crit = this.promptAge > 0 && this.promptAge <= CRIT_WINDOW + 1e-9;
      const dmg = (special ? SPECIAL_DMG : BASE_DMG + Math.min(2, me.combo - 1) * 4)
        + (counter ? COUNTER_BONUS : 0)
        + (crit ? CRIT_BONUS : 0);
      if (crit) me.crits += 1;
      if (this.promptAge > 0 && (me.fastest === null || this.promptAge < me.fastest)) {
        me.fastest = this.promptAge;
      }
      if (special) { me.specials += 1; me.combo = 0; }
      foe.combo = 0;
      foe.hp = Math.max(0, foe.hp - dmg);
      const ko = foe.hp <= 0;
      let matchWinner = -1;
      if (ko) {
        this.roundOver = true;
        me.wins += 1;
        if (me.wins >= WINS_NEEDED) { this.over = true; this.winner = player; matchWinner = player; }
      }
      this.prompt = null;
      return {
        type: 'hit',
        attacker: player,
        defender: 1 - player,
        dmg,
        special,
        counter,
        crit,
        combo: special ? 3 : me.combo,
        ko,
        matchWinner,
        item: q.item,
        kind: q.kind,
      };
    }

    // Wrong pick: brief recoil lock, combo broken, opponent gets counter window.
    me.misses += 1;
    me.combo = 0;
    me.lock = LOCK_SECONDS;
    if (!this.missed.some(m => m.id === q.item.id)) this.missed.push(q.item);

    // If both players missed the same prompt, reveal answer and advance cleanly.
    if (this.promptTried[0] && this.promptTried[1]) {
      this.prompt = null;
      return { type: 'both-miss', player, chosen: q.options[choice], right: q.item.p, item: q.item, kind: q.kind };
    }
    return { type: 'miss', player, chosen: q.options[choice], item: q.item };
  }

  tick(dt) {
    if (this.over || this.roundOver) return null;
    const d = Math.max(0, Math.min(0.1, dt));
    if (this.prompt) this.promptAge += d;
    for (const f of this.fighters) if (f.lock > 0) f.lock = Math.max(0, f.lock - d);
    this.clock = Math.max(0, this.clock - d);
    if (this.clock <= 0) {
      // Higher HP wins on timeout; if equal, sudden death adds 15s!
      if (this.fighters[0].hp === this.fighters[1].hp) {
        this.clock = 15;
        this.suddenDeath = true;
        return { type: 'sudden-death' };
      }
      const win = this.fighters[0].hp > this.fighters[1].hp ? 0 : 1;
      this.roundOver = true;
      this.fighters[win].wins += 1;
      let matchWinner = -1;
      if (this.fighters[win].wins >= WINS_NEEDED) { this.over = true; this.winner = win; matchWinner = win; }
      this.prompt = null;
      return { type: 'timeout', winner: win, matchWinner };
    }
    return null;
  }

  startNextRound() {
    if (this.over) return null;
    this.round += 1;
    this.clock = ROUND_SECONDS;
    this.roundOver = false;
    this.suddenDeath = false;
    for (const f of this.fighters) { f.hp = MAX_HP; f.combo = 0; f.lock = 0; }
    return this.nextPrompt();
  }
}
