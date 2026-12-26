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
    ],
  },
};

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
      return `Write me one short sentence using “${item.p}” (${item.def}).`;
    }
    return `TRADE CHALLENGE! Give me a real sentence using “${item.p}” — meaning: ${item.def}. Make it sparkle!`;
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
        ? `Careful — “${check.trap}” is a classic trap. The seagulls whisper that one to sink essays. Use the exact form “${item.p}” instead.`
        : `WHOA, HOLD THE ANCHOR! “${check.trap}” is counterfeit grammar! Swap it for genuine “${item.p}” and we have a deal!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item, trap: check.trap };
    }

    const targetWords = clean(item.p).split(' ').length;
    if (check.matched && words.length <= targetWords + 1) {
      const r = this.npc.id === 'barnaby'
        ? `You named “${item.p}” cleanly, yes — now put it inside a real sentence with a subject and a verb.`
        : `SO CLOSE! That’s just the label on the crate! Wrap “${item.p}” inside a full sentence (5+ words) and claim your reward!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, item };
    }

    if (check.matched) {
      this.completed += 1;
      const model = fill(item.s, item.p);
      const praise = this.npc.id === 'barnaby'
        ? `Clean work. “${item.p}” sits naturally in your sentence — the lamp burns brighter for it. (+2 oil, +18 readiness)`
        : `SOLD!! WHAT A SENTENCE!! Band 8 quality right off the pier! Here’s +2 lantern oil and +18 readiness!`;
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

    // 4. Constructive nudge with character voice
    const r = this.npc.id === 'barnaby'
      ? `Interesting thought, though I didn’t spot “${item.p}” in there. Work “${item.p}” (${item.def}) into a sentence — or type “hint”.`
      : `GREAT ENERGY, WRONG CARGO! I need “${item.p}” (${item.def}) inside your sentence! Type “hint” if you want a peek at the manifest!`;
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
