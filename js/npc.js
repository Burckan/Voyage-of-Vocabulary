// Interactive Island NPCs inspired by lively village characters: deadpan Lighthouse Keeper Barnaby and hyperactive Trader Pip.
// Runs 100% offline with genuine IELTS phrase evaluation; optionally accepts an online aiEndpoint if ever enabled.
import { clean, fill, firstLetters, isLit } from './rules.js';
import { matchesPhraseLoose } from './cove-rules.js';

export const NPCS = {
  barnaby: {
    id: 'barnaby',
    name: 'Barnaby',
    role: 'Lighthouse Keeper',
    color: '#142238',
    accent: '#f5b530',
    hat: '#2c4a6e',
    greetings: {
      education: 'Evening. The seagulls have been trying to rewrite the syllabus again. Care to prove a human can still write a proper sentence?',
      environment: 'Ah, a sailor. Keep an eye on the gulls — I am fairly certain they are running a covert campaign against renewable energy.',
      technology: 'Welcome ashore. The lighthouse lamp runs on honest oil, not algorithms, though the radio insists on giving advice.',
      work: 'Step softly. Half the harbour is lecturing me about productivity while taking a four-hour tea break.',
      health: 'Good timing. I was just explaining to a pelican that staring at the horizon counts as mental rest.',
      cities: 'Quiet cove, isn’t it? Wait until you hear the ferries arguing about rush hour.',
      travel: 'Passport stamped? Good. The customs crab checks every preposition at the jetty.',
      media: 'Do not believe the harbour bulletin. Yesterday it claimed the tide was “cancelled due to vibes”.',
    },
    idle: [
      'A gull just stole my red pen. Clearly a Band 5 critic.',
      'Good sentences are like lighthouses: steady structure, clear beam, no fog.',
      'If you ever see “apply to a scholarship” written on a rock, wash it off immediately.',
      'The foghorn only sounds when somebody writes “nowadays, technology is very good”.',
      'Always “conduct research”, never “make a research” — the tide turns sour over loose verbs.',
      'One crisp preposition can turn a choppy Band 6 paragraph into calm Band 8 water.',
    ],
  },
  pip: {
    id: 'pip',
    name: 'Captain Pip',
    role: 'Harbour Trader',
    color: '#bc2130',
    accent: '#ffd86b',
    hat: '#bc2130',
    greetings: {
      education: 'AHOY! SPECIAL OFFER TODAY: 40% OFF THE CONCEPT OF “STUDYING HARD”! Trade me a real IELTS phrase and I’ll throw in free lantern oil!',
      environment: 'STEP RIGHT UP! Emergency Carbon-Footprint Insurance — only 19.95 seashells a month! Or pay me ONE crisp sentence!',
      technology: 'HOT OFF THE DOCK! Brand-new digital sails! Guaranteed 0% buffering! Show me a sharp sentence to unlock the VIP crate!',
      work: 'WELCOME, CAPTAIN! Today’s deal: BUNDLE YOUR CAREER AMBITIONS AND GET FREE OVERTIME! Just hit me with an IELTS phrase first!',
      health: 'FRESH TONICS! Certified by THREE seagulls! Swap a dull Band 5 sentence for a glossy Band 8 phrase and take my finest oil!',
      cities: 'PRIME HARBOUR REAL ESTATE! Only slightly underwater at high tide! Give me an urban IELTS sentence and we have a deal!',
      travel: 'LAST-MINUTE VOYAGE PASS! Unlimited horizon views! No refunds! Pay in crisp vocabulary and sail like royalty!',
      media: 'BREAKING DEAL! Subscribe to Pip’s Daily Bottle-Mail! 100% genuine rumours! First, prove you’ve got Band 8 headlines!',
    },
    idle: [
      'ASK ME ABOUT MY EMERGENCY PREPOSITION INSURANCE!',
      'BUY TWO COLLOCATIONS, GET A COMMA ABSOLUTELY FREE!',
      'LIMITED TIME: 50% OFF SAYING “VERY IMPORTANT”!',
      'BEST LANTERN OIL ON THE CHART — ONLY SLIGHTLY SMELLS OF COFFEE!',
      'HOT TIP: “POSE A THREAT”, NEVER “DO A THREAT” — COUNTERFEIT VERBS SINK SHIPS!',
    ],
  },
};

const PREPOSITIONS = new Set([
  'to', 'for', 'of', 'in', 'on', 'at', 'with', 'from', 'by', 'about',
  'into', 'over', 'out', 'up', 'down', 'off', 'through', 'against',
  'between', 'under', 'across', 'around', 'upon', 'as',
]);
const ARTICLES = new Set(['a', 'an', 'the']);
const WEAK_VERBS = new Set([
  'make', 'makes', 'made', 'making',
  'do', 'does', 'did', 'doing', 'done',
  'get', 'gets', 'got', 'getting',
  'give', 'gives', 'gave', 'giving',
  'take', 'takes', 'took', 'taking',
  'have', 'has', 'had', 'having',
  'put', 'puts', 'putting',
  'go', 'goes', 'went', 'going',
]);
const IRREGULAR_FORMS = {
  take: ['took', 'taken'], make: ['made'], give: ['gave', 'given'],
  strike: ['struck'], hold: ['held'], lead: ['led'], fall: ['fell', 'fallen'],
  rise: ['rose', 'risen'], grow: ['grew', 'grown'], draw: ['drew', 'drawn'],
  bring: ['brought'], keep: ['kept'], build: ['built'], pay: ['paid'],
  spend: ['spent'], lose: ['lost'], win: ['won'], find: ['found'],
  feel: ['felt'], become: ['became'], begin: ['began', 'begun'],
  break: ['broke', 'broken'], choose: ['chose', 'chosen'], drive: ['drove', 'driven'],
  know: ['knew', 'known'], run: ['ran'], see: ['saw', 'seen'],
  sell: ['sold'], send: ['sent'], speak: ['spoke', 'spoken'],
  stand: ['stood'], teach: ['taught'], think: ['thought'],
  tell: ['told'], understand: ['understood'], write: ['wrote', 'written'],
  be: ['is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'],
  do: ['does', 'did', 'done', 'doing'],
};

function wordMatches(inputWord, targetWord) {
  if (inputWord === targetWord) return true;
  const irr = IRREGULAR_FORMS[targetWord];
  if (irr && irr.includes(inputWord)) return true;
  if (targetWord.length < 3) return false;
  if (inputWord === targetWord + 's' || inputWord === targetWord + 'es' || inputWord === targetWord + 'ed' || inputWord === targetWord + 'd' || inputWord === targetWord + 'ing') return true;
  if (targetWord.endsWith('e') && inputWord === targetWord.slice(0, -1) + 'ing') return true;
  if (targetWord.endsWith('y') && (inputWord === targetWord.slice(0, -1) + 'ies' || inputWord === targetWord.slice(0, -1) + 'ied')) return true;
  if (targetWord.length >= 4) {
    const last = targetWord[targetWord.length - 1];
    if (inputWord === targetWord + last + 'ing' || inputWord === targetWord + last + 'ed') return true;
  }
  return false;
}

function editDist(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
}

function diagnoseCollocationMiss(lowText, item) {
  const inputWords = lowText.split(' ').filter(Boolean);
  const targetWords = clean(item.p).split(' ').filter(Boolean);
  if (!inputWords.length || !targetWords.length) return null;

  const findIndex = tw => inputWords.findIndex(w => wordMatches(w, tw));
  const targetPreps = targetWords.filter(w => PREPOSITIONS.has(w));
  const targetArticles = targetWords.filter(w => ARTICLES.has(w));
  const contentWords = targetWords.filter(w => !PREPOSITIONS.has(w) && !ARTICLES.has(w));

  const matchedContent = [];
  const missingContent = [];
  for (const cw of contentWords) {
    const idx = findIndex(cw);
    if (idx >= 0) matchedContent.push({ word: cw, idx });
    else missingContent.push(cw);
  }

  // 1. All core content words are present, so inspect preposition or article slips
  if (contentWords.length > 0 && missingContent.length === 0) {
    const missingPreps = targetPreps.filter(p => !inputWords.includes(p));
    if (missingPreps.length > 0) {
      // Check if the student placed a different preposition adjacent to a matched content word
      let usedPrep = null;
      for (const mc of matchedContent) {
        for (const offset of [1, 2, -1]) {
          const cand = inputWords[mc.idx + offset];
          if (cand && PREPOSITIONS.has(cand) && !targetPreps.includes(cand)) {
            usedPrep = cand;
            break;
          }
        }
        if (usedPrep) break;
      }
      if (usedPrep) {
        return { kind: 'wrong-prep', usedPrep, needPrep: missingPreps[0] };
      }
      return { kind: 'missing-prep', needPrep: missingPreps.join(' / ') };
    }
    const missingArticles = targetArticles.filter(a => !inputWords.includes(a));
    if (missingArticles.length > 0) {
      return { kind: 'missing-article', needArticle: missingArticles[0] };
    }
  }

  // 2. Wrong partner verb before a matched noun/anchor (e.g. “make research” -> “conduct research”)
  let partialHead = null;
  if (targetWords.length >= 2 && missingContent.length >= 1 && matchedContent.length >= 1) {
    const head = targetWords[0];
    if (!PREPOSITIONS.has(head) && !ARTICLES.has(head) && missingContent.includes(head)) {
      const anchor = matchedContent[0];
      for (const offset of [-1, -2]) {
        const prev = inputWords[anchor.idx + offset];
        if (prev && WEAK_VERBS.has(prev) && !wordMatches(prev, head)) {
          return { kind: 'wrong-collocate', usedVerb: prev, needHead: head, anchor: anchor.word };
        }
      }
      partialHead = { kind: 'partial-head', needHead: head, anchor: anchor.word };
    }
  }

  // 3. Spelling near-miss on a missing key content word
  for (const mc of missingContent) {
    if (mc.length < 4) continue;
    const maxDist = mc.length >= 6 ? 2 : 1;
    for (const iw of inputWords) {
      if (iw.length < 4 || PREPOSITIONS.has(iw) || ARTICLES.has(iw)) continue;
      const d = editDist(iw, mc);
      if (d > 0 && d <= maxDist) {
        return { kind: 'spelling-near', typed: iw, expected: mc };
      }
    }
  }

  if (partialHead) return partialHead;

  // 4. Partial collocation match (student used part of a multi-word expression)
  if (targetWords.length >= 2 && matchedContent.length >= 1) {
    const strong = matchedContent.find(m => m.word.length >= 4) || matchedContent[0];
    return { kind: 'partial-phrase', matchedWord: strong.word };
  }

  return null;
}

const pick = (list, n) => list[((n % list.length) + list.length) % list.length];

function pickChallenge(island, save, usedIds) {
  const fresh = island.items.filter(i => !usedIds.has(i.id));
  const pool = fresh.length ? fresh : island.items;
  const dark = pool.filter(i => !isLit(save, i.id));
  const list = dark.length ? dark : pool;
  return list[Math.floor(Math.random() * list.length)];
}

export class NpcConversation {
  constructor(npcId, island, save, { aiEndpoint = null } = {}) {
    this.npc = NPCS[npcId] || NPCS.barnaby;
    this.island = island;
    this.save = save;
    this.aiEndpoint = aiEndpoint;
    this.usedIds = new Set();
    this.completed = 0;
    this.turns = 0;
    this.messages = [];
    this.target = pickChallenge(island, save, this.usedIds);
    this.usedIds.add(this.target.id);
    const intro = this.npc.greetings[island.id] || this.npc.greetings.education;
    this.messages.push({ who: 'npc', text: intro });
    this.messages.push({ who: 'npc', text: this.challengePrompt(this.target) });
  }

  challengePrompt(item) {
    if (this.npc.id === 'barnaby') {
      return pick([
        `Write me one short sentence using “${item.p}” (${item.def}).`,
        `Care for another? Work “${item.p}” (${item.def}) into a clean, natural sentence.`,
        `Next from the harbour log: give me a crisp sentence using “${item.p}” (${item.def}).`,
        `The kettle is still warm — try a natural sentence with “${item.p}” (${item.def}).`,
      ], this.usedIds.size - 1);
    }
    return pick([
      `TRADE CHALLENGE! Give me a real sentence using “${item.p}” — meaning: ${item.def}. Make it sparkle!`,
      `FRESH CRATE ON DECK! Pitch me a sentence with “${item.p}” (${item.def}) and earn prime lantern oil!`,
      `NEXT BARGAIN! Drop “${item.p}” (${item.def}) into a lively sentence and we’ll seal the deal!`,
    ], this.usedIds.size - 1);
  }

  hint() {
    const item = this.target;
    const model = fill(item.s, item.p);
    const line = this.npc.id === 'barnaby'
      ? `Hint — Turkish: “${item.tr}”. Pattern: ${firstLetters(item.p)}. For example: “${model}” Now try one in your own words.`
      : `PSST! TRADE SECRET! Turkish: “${item.tr}”. Starts like: ${firstLetters(item.p)}. Model deal: “${model}” Now pitch me YOUR sentence!`;
    this.messages.push({ who: 'npc', text: line });
    return line;
  }

  nextChallenge() {
    this.target = pickChallenge(this.island, this.save, this.usedIds);
    this.usedIds.add(this.target.id);
    const prompt = this.challengePrompt(this.target);
    this.messages.push({ who: 'npc', text: prompt });
    return prompt;
  }

  // Evaluate player input locally (instant, offline). Returns { reply, rewarded, item, model }.
  replyOffline(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    this.turns += 1;
    this.messages.push({ who: 'player', text });
    const low = clean(text);
    const item = this.target;
    const words = low.split(' ').filter(Boolean);

    // 1. Check playful banter / help requests first
    if (/^(help|hint|clue|turkish|tr)$/.test(low) || low.includes('give me a hint')) {
      const r = this.hint();
      return { reply: r, rewarded: false, item };
    }
    if (/^(skip|another|next|new phrase)$/.test(low)) {
      const r = this.npc.id === 'barnaby'
        ? `Fair enough. We will leave “${item.p}” for the tide. ` + this.nextChallenge()
        : `NO PROBLEM! SWITCHING MERCHANDISE! ` + this.nextChallenge();
      return { reply: r, rewarded: false, item: this.target };
    }
    if (low.includes('seagull') || low.includes('bird') || low.includes('gull') || low.includes('plants are not real')) {
      const r = this.npc.id === 'barnaby'
        ? `That is exactly what the seagulls want you to think. It is all part of the preposition cover-up. Now — slip “${item.p}” into a sentence before they listen in.`
        : `SEAGULLS?! NEVER TRUST THEM! They tried to pay me in wet pebbles! Now hand over a sentence with “${item.p}” and I’ll seal the crate!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item };
    }
    if (/^(hi|hello|hey|ahoy|good morning|good evening)\b/.test(low) && words.length <= 4) {
      const r = this.npc.id === 'barnaby'
        ? `Polite. Already ahead of half the fleet. Go on — write a sentence with “${item.p}”.`
        : `AHOY RIGHT BACK AT YOU! Pleasure doing business! Hit me with a sentence containing “${item.p}”!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item };
    }
    if (low.includes('insurance') || low.includes('price') || low.includes('buy') || low.includes('discount')) {
      const r = this.npc.id === 'pip'
        ? `YOU’RE SPEAKING MY LANGUAGE! Normally Basket-and-Collocation Insurance is 29.95, but write ONE sentence with “${item.p}” and it is FREE!`
        : `Pip has been trying to sell you insurance again, hasn’t he? Ignore him and show me “${item.p}” in a proper sentence.`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item };
    }

    // 2. Check IELTS phrase usage and wrong-form traps
    const check = matchesPhraseLoose(text, item);
    if (check.trap) {
      const r = this.npc.id === 'barnaby'
        ? pick([
          `Careful — “${check.trap}” is a classic trap. The seagulls whisper that one to sink essays. Use the exact form “${item.p}” instead.`,
          `Easy on the tiller — “${check.trap}” is a well-worn IELTS trap. Swap it for the natural collocation “${item.p}” and you’re golden.`,
          `Ah, the old “${check.trap}” slip — catches half the fleet at low tide. Steady the phrasing to “${item.p}” instead.`,
        ], this.turns - 1)
        : pick([
          `WHOA, HOLD THE ANCHOR! “${check.trap}” is counterfeit grammar! Swap it for genuine “${item.p}” and we have a deal!`,
          `STOP THE PRESSES! “${check.trap}” won’t pass harbour customs! Trade it in for authentic “${item.p}”!`,
        ], this.turns - 1);
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item, trap: check.trap };
    }

    const targetWords = clean(item.p).split(' ').length;
    if (check.matched && words.length <= targetWords + 1) {
      const r = this.npc.id === 'barnaby'
        ? pick([
          `You named “${item.p}” cleanly, yes — now put it inside a real sentence with a subject and a verb.`,
          `Spot-on collocation, though a touch brief for IELTS. Give “${item.p}” a full sentence to stretch its legs in.`,
          `Good eye for “${item.p}” — now build a proper thought around it so an examiner can see it at work.`,
        ], this.turns - 1)
        : pick([
          `SO CLOSE! That’s just the label on the crate! Wrap “${item.p}” inside a full sentence (5+ words) and claim your reward!`,
          `HALFWAY TO GOLD! Give “${item.p}” a full sentence with a subject and verb so I can stamp the manifest!`,
        ], this.turns - 1);
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item };
    }

    if (check.matched) {
      this.completed += 1;
      const model = fill(item.s, item.p);
      const praise = this.npc.id === 'barnaby'
        ? pick([
          `Clean work. “${item.p}” sits naturally in your sentence — the lamp burns brighter for it. (+2 oil, +18 readiness)`,
          `Quietly impressive. “${item.p}” lands with the poise of an examiner’s favourite paragraph. (+2 oil, +18 readiness)`,
          `Splendidly put. Not a wasted syllable, and “${item.p}” carries its weight like seasoned oak. (+2 oil, +18 readiness)`,
          `Now that is proper English. “${item.p}” fits so neatly the seagulls have nothing left to nitpick. (+2 oil, +18 readiness)`,
          `Steady hand, crisp phrasing. “${item.p}” belongs right where you placed it — well earned. (+2 oil, +18 readiness)`,
          `Rather fine, actually. If every sentence in the harbour read like that with “${item.p}”, I could retire the foghorn. (+2 oil, +18 readiness)`,
        ], this.completed - 1)
        : pick([
          `SOLD!! WHAT A SENTENCE!! Band 8 quality right off the pier! Here’s +2 lantern oil and +18 readiness!`,
          `STRIKE THE BELL!! “${item.p}” gleams like polished brass! Take +2 lantern oil and +18 readiness!`,
          `DEAL OF THE CENTURY!! Smooth as calm water — “${item.p}” earns you +2 lantern oil and +18 readiness!`,
          `TOP-SHELF VOCABULARY!! Even the harbour master would frame “${item.p}” on his wall! +2 lantern oil and +18 readiness!`,
        ], this.completed - 1);
      this.messages.push({ who: 'npc', text: praise, good: true, model });
      const prev = item;
      this.nextChallenge();
      return { reply: praise, rewarded: true, item: prev, model };
    }

    // 3. Check if they used an accepted synonym from item.also
    for (const syn of item.also || []) {
      if (low.includes(clean(syn))) {
        const r = this.npc.id === 'barnaby'
          ? `“${syn}” makes good sense, though today I am collecting “${item.p}”. Swap it in and try once more.`
          : `NICE SYNONYM (“${syn}”), CAPTAIN! Almost bought it — now trade me the exact target phrase “${item.p}” for the bonus!`;
        this.messages.push({ who: 'npc', text: r });
        return { reply: r, rewarded: false, item };
      }
    }

    // 4. Sharper IELTS collocation & preposition nudges for near-misses
    const miss = diagnoseCollocationMiss(low, item);
    if (miss) {
      let r = '';
      if (miss.kind === 'wrong-prep') {
        r = this.npc.id === 'barnaby'
          ? `Nearly there — mind the preposition. You used “${miss.usedPrep}”, whereas IELTS expects “${miss.needPrep}” in “${item.p}”. Swap it in and try once more.`
          : `SO CLOSE, CAPTAIN! Wrong preposition on the manifest — ditch “${miss.usedPrep}” and pair it with “${miss.needPrep}” to nail “${item.p}”!`;
      } else if (miss.kind === 'missing-prep') {
        r = this.npc.id === 'barnaby'
          ? `Almost spotless, though you dropped the preposition “${miss.needPrep}”. Keep the full collocation “${item.p}” intact and give it another go.`
          : `HOLD EVERYTHING! You forgot the glue word “${miss.needPrep}”! Lock in the full phrase “${item.p}” and the oil is yours!`;
      } else if (miss.kind === 'missing-article') {
        r = this.npc.id === 'barnaby'
          ? `Sharp thought, just mind the small word “${miss.needArticle}” — keep the complete collocation “${item.p}” together.`
          : `TINY LEAK IN THE HULL! Slip “${miss.needArticle}” back in so “${item.p}” sails as one crisp Band 8 unit!`;
      } else if (miss.kind === 'wrong-collocate') {
        r = this.npc.id === 'barnaby'
          ? `Close — “${miss.usedVerb}” does not naturally pair with “${miss.anchor}” in academic English. Examiners look for “${miss.needHead}” in “${item.p}”.`
          : `NEAR MISS ON THE QUAY! “${miss.usedVerb}” is the wrong partner for “${miss.anchor}” — upgrade to “${item.p}” for instant Band 8 sheen!`;
      } else if (miss.kind === 'partial-head') {
        r = this.npc.id === 'barnaby'
          ? `You have “${miss.anchor}” on deck, which is half the craft — now pair it with “${miss.needHead}” to form the exact collocation “${item.p}”.`
          : `HALF THE TREASURE SPOTTED! You’ve got “${miss.anchor}” — now team it up with “${miss.needHead}” to lock in “${item.p}”!`;
      } else if (miss.kind === 'spelling-near') {
        r = this.npc.id === 'barnaby'
          ? `Almost slipped past the lighthouse — check the spelling of “${miss.typed}”. Try “${miss.expected}” inside “${item.p}”.`
          : `EYES ON THE SPELLING, SAILOR! “${miss.typed}” is one letter adrift — tidy it up to “${miss.expected}” in “${item.p}” and claim your oil!`;
      } else if (miss.kind === 'partial-phrase') {
        r = this.npc.id === 'barnaby'
          ? `You’re circling the right harbour with “${miss.matchedWord}” — now weave in the full collocation “${item.p}” (${item.def}).`
          : `WARM, CAPTAIN, VERY WARM! I spotted “${miss.matchedWord}” — now give me the complete “${item.p}” to seal the crate!`;
      }
      if (r) {
        this.messages.push({ who: 'npc', text: r });
        return { reply: r, rewarded: false, item };
      }
    }

    // 5. Constructive nudge with character voice
    const r = this.npc.id === 'barnaby'
      ? pick([
        `Interesting thought, though I didn’t spot “${item.p}” in there. Work “${item.p}” (${item.def}) into a sentence — or type “hint”.`,
        `Sound reasoning, yet “${item.p}” seems to have stayed ashore. Bring “${item.p}” (${item.def}) aboard, or ask for a “hint”.`,
        `A decent start, though the lighthouse log needs “${item.p}” (${item.def}) in the sentence. Type “hint” if you’d like a model.`,
      ], this.turns - 1)
      : pick([
        `GREAT ENERGY, WRONG CARGO! I need “${item.p}” (${item.def}) inside your sentence! Type “hint” if you want a peek at the manifest!`,
        `LOVE THE SPIRIT, SAILOR, BUT “${item.p}” MISSED THE BOAT! Pack “${item.p}” (${item.def}) into your line — or shout “hint”!`,
      ], this.turns - 1);
    this.messages.push({ who: 'npc', text: r });
    return { reply: r, rewarded: false, item };
  }

  // Optional async wrapper so an online Workers AI endpoint can plug in later with automatic offline fallback.
  async send(rawText) {
    if (this.aiEndpoint && typeof fetch === 'function' && navigator.onLine) {
      try {
        const res = await fetch(this.aiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            npc: this.npc.id,
            island: this.island.name,
            phrase: this.target.p,
            def: this.target.def,
            text: rawText,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.reply) {
            const local = this.replyOffline(rawText);
            if (local) {
              this.messages[this.messages.length - (local.rewarded ? 2 : 1)].text = data.reply;
              return { ...local, reply: data.reply, live: true };
            }
          }
        }
      } catch (_) {}
    }
    return this.replyOffline(rawText);
  }
}
