// Interactive Tower Mentors: deadpan Grammarian Beatrice and lively Essay Peddler Bram.
// Evaluates real IELTS linker sentences offline with punctuation, grammar-trap detection & live Cohesion Band scoring; optional aiEndpoint supported.
import { cleanText, playableContext } from './rules.js';

export const MENTORS = {
  beatrice: {
    id: 'beatrice',
    name: 'Beatrice',
    role: 'Citadel Grammarian',
    robe: '#273469',
    trim: '#ffd166',
    greeting: 'Welcome to Base Camp. Someone carved “despite of” onto the archway again, so I am trusting you with a genuine Band 8 sentence.',
  },
  bram: {
    id: 'bram',
    name: 'Bram',
    role: 'Essay Peddler',
    robe: '#b83244',
    trim: '#ffd166',
    greeting: 'STEP RIGHT UP!! SPECIAL OFFER: 40% OFF THE CONCEPT OF “ON THE OTHER HAND”!! Pay me ONE crisp Band 8-9 IELTS sentence and claim free Cohesion Sparks!',
  },
};

const COMMA_ADVERBS = new Set([
  'however', 'furthermore', 'moreover', 'nevertheless', 'nonetheless',
  'consequently', 'therefore', 'conversely', 'meanwhile', 'subsequently',
  'for instance', 'for example', 'in addition', 'in contrast', 'as a result',
  'on the other hand', 'first and foremost', 'to illustrate',
  'additionally', 'alternatively', 'admittedly', 'above all', 'accordingly',
  'afterwards', 'arguably', 'at first glance', 'at the same time',
  'be that as it may', 'by and large', 'by contrast', 'by the same token',
  'concurrently', 'crucially', 'finally', 'for this reason',
  'in a similar vein', 'in conclusion', 'in the interim', 'notably',
  'on balance', 'on the contrary', 'otherwise', 'overall', 'previously',
  'secondly', 'similarly', 'simultaneously', 'thereafter', 'to conclude',
  'to some extent', 'to this end',
]);

const SPLICE_ADVERBS = [
  'however', 'therefore', 'moreover', 'furthermore',
  'nevertheless', 'consequently', 'nonetheless',
];

const SUBORDINATORS = /\b(although|even though|though|whereas|whilst|while|because|since|unless|if|whether|given that|assuming that|now that|so that|in order that|inasmuch as|insofar as|despite the fact that|on condition that|on the grounds that|whereupon|lest|much as|as long as|before|after|until)\b/i;

const FORMAL_LEXIS = /\b(policy|policies|urban|rural|economic|economy|emissions?|infrastructure|investment|public|research|education|sustainable|sustainability|funding|commuters?|residents?|governments?|renewable|healthcare|clinics?|hospitals?|productivity|significant(?:ly)?|substantial(?:ly)?|evidence|impact|consequences?|inequality|population|technology|regulation|transport|transit|transition|efficiency|environmental|academic|societ(?:y|al)|consumption|development|innovation|global|curriculum|legislation|initiative|employment|affordable|congestion|climate|carbon|housing|universities|subsidies|taxation|automation|workforce|graduates?|patients?|citizens?|consumers?|industries|markets?|standards?|outcomes?|measures?|reforms?|strategies|challenges?|drawbacks?|mobility|biodiversity|conservation|recycling|storage|battery|solar)\b/i;

const CASUAL_REGISTER = /\b(don't|doesn't|didn't|can't|couldn't|won't|wouldn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|shouldn't|mustn't|it's|that's|there's|they're|we're|you're|i'm|i've|we've|they've|he's|she's|let's|gonna|wanna|gotta|kinda|sorta|lots of|a lot of|stuff|things|super|cool|awesome|kids|okay|yeah|nope|pretty much)\b/i;

const AUX_FINITE = /\b(am|is|are|was|were|has|have|had|do|does|did|will|would|can|could|shall|should|may|might|must|don't|doesn't|didn't|can't|couldn't|won't|wouldn't|isn't|aren't|wasn't|weren't|hasn't|haven't|hadn't|shouldn't|mustn't)\b/i;

const CLAUSE_VERBS = /\b(went|came|fell|grew|rose|ran|began|became|lost|left|kept|felt|found|built|spent|paid|said|meant|took|gave|made|got|saw|knew|held|brought|thought|bought|caught|taught|wrote|drove|spoke|broke|chose|led|met|sent|sat|stood|put|set|cut|let|hit|cost|hurt|offer|offers|provide|provides|need|needs|want|wants|use|uses|show|shows|help|helps|save|saves|spend|spends|invest|invests|grow|grows|fall|falls|rise|rises|cause|causes|reduce|reduces|increase|increases|improve|improves|lack|lacks|face|faces|prefer|prefers|require|requires|support|supports|create|creates|build|builds|allow|allows|enable|enables|affect|affects|depend|depends|struggle|struggles|work|works|live|lives|study|studies|travel|travels|commute|commutes|remain|remains|continue|continues|persist|persists|fail|fails|succeed|succeeds|exist|exists|occur|occurs|happen|happens|decline|declines|expand|expands|shrink|shrinks|drop|drops|surge|surges|soar|soars|stay|stays|keep|keeps|make|makes|take|takes|give|gives|get|gets|see|sees|know|knows|think|thinks|believe|believes|argue|argues|claim|claims|suggest|suggests|agree|agrees|disagree|disagrees|pay|pays|buy|buys|sell|sells|earn|earns|lose|loses|win|wins|drive|drives|walk|walks|play|plays|read|reads|write|writes|learn|learns|teach|teaches|move|moves|change|changes|shift|shifts|wait|waits|try|tries|start|starts|stop|stops|end|ends|open|opens|close|closes|pass|passes|reach|reaches|leave|leaves|bring|brings|hold|holds|run|runs|feel|feels|seem|seems|appear|appears|become|becomes|turn|turns|lead|leads|mean|means|harm|harms|benefit|benefits|protect|protects|pollute|pollutes|consume|consumes|produce|produces|generate|generates|deliver|delivers|attract|attracts|encourage|encourages|discourage|discourages|prevent|prevents|limit|limits|boost|boosts|curb|curbs|raise|raises|lower|lowers|slow|slows|ease|eases|worsen|worsens|threaten|threatens|solve|solves|address|addresses|tackle|tackles|fund|funds|tax|taxes|ban|bans|regulate|regulates|promote|promotes|adopt|adopts|embrace|embraces|reject|rejects|ignore|ignores|neglect|neglects|enjoy|enjoys|suffer|suffers|experience|experiences|rained|snowed)\b/i;

const BECAUSE_OF_FINITE_VERBS = /\b(rained|snowed|happened|occurred|became|went|came|rose|fell|grew|surged|plummeted|persisted|remained|continued|lacked|lacks|wanted|lived|drove|took|made|gave|stopped|started|succeeded|failed|declined|dropped|increased|decreased)\b/i;

const DETERMINERS_OR_MODS = new Set([
  'the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'our', 'their',
  'its', 'his', 'her', 'some', 'many', 'much', 'more', 'most', 'less', 'few',
  'such', 'any', 'no', 'very', 'so', 'too', 'quite', 'rather', 'extremely',
  'rapidly', 'sharply', 'heavily', 'greatly', 'newly', 'recently', 'poorly', 'well',
]);

const LEADING_PREPS = /^(?:in|on|at|by|for|with|from|to|of|during|after|before|under|over|through|across|between|among|around|beyond|within|without|despite|unlike|regarding|concerning)\b/i;

const CONCESSIVE_HOWEVER_ADJ = /^(?:hard|difficult|small|large|much|many|far|fast|long|soon|often|well|high|low|expensive|costly|complex|simple|strong|weak|late|early|great|little|few|bad|good|slow|quick|challenging|limited|scarce|strict|heavy|severe|minor|brief|distant|unlikely|imperfect|painful|modest|gradual)\b/i;

const escapeRegex = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const capFirst = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const wordsOf = s => cleanText(s).replace(/[,.;:?!]/g, '').split(' ').filter(Boolean);

function looksLikeFiniteClause(segment) {
  const cleaned = cleanText(segment).replace(/[,.;:?!]/g, '').trim();
  const ws = cleaned.split(' ').filter(Boolean);
  if (ws.length < 2) return false;
  if (AUX_FINITE.test(cleaned)) return true;
  const startsPrep = LEADING_PREPS.test(cleaned);
  for (let i = 1; i < ws.length; i++) {
    const w = ws[i];
    if (CLAUSE_VERBS.test(w)) {
      if (startsPrep && i < 2) continue;
      return true;
    }
    if (/^[a-z]{3,}ed$/.test(w) && !DETERMINERS_OR_MODS.has(ws[i - 1])) {
      if (startsPrep && i < 3) continue;
      return true;
    }
  }
  return false;
}

function detectBecauseOfClause(raw) {
  const norm = String(raw || '').replace(/[‘’`´]/g, "'");
  const m = norm.match(/\bbecause\s+of\s+([^,.;:?!]+)/i);
  if (!m) return null;
  const rawPhrase = m[1].trim();
  if (!rawPhrase || /^the\s+fact\s+that\b/i.test(rawPhrase)) return null;
  // Truncate before any relative clause ("because of policies that reduce waste")
  const main = rawPhrase.split(/\b(?:that|which|who|whom|whose|where)\b/i)[0].trim();
  const ws = wordsOf(main);
  if (ws.length < 2) return null;

  // Nominative pronoun or existential "there" + clause
  if (/^(?:i|he|she|we|they|there)\b/.test(ws[0])) return true;
  if (/^(?:it|you)$/.test(ws[0])) {
    const next = ws[1];
    if (AUX_FINITE.test(next) || CLAUSE_VERBS.test(next) || /^[a-z]{2,}(?:ed|s)$/.test(next)) return true;
  }

  // Subject noun phrase + finite auxiliary/copula/modal ("because of the weather was bad")
  for (let i = 1; i < ws.length; i++) {
    if (AUX_FINITE.test(ws[i])) return true;
  }

  // Subject noun phrase + unambiguous finite verb ("because of prices rose sharply")
  for (let i = 1; i < ws.length; i++) {
    if (BECAUSE_OF_FINITE_VERBS.test(ws[i]) && !DETERMINERS_OR_MODS.has(ws[i - 1])) {
      return true;
    }
  }
  return false;
}

function detectCommaSplice(trimmed, want) {
  const candidates = [...SPLICE_ADVERBS];
  if (want && COMMA_ADVERBS.has(want) && !candidates.includes(want)) candidates.push(want);
  const pattern = candidates.map(escapeRegex).join('|');
  const rx = new RegExp(`^(.+),\\s*(${pattern})\\b(\\s*,)?(.*)$`, 'i');

  const segments = trimmed.split(/[.;?!]+/);
  for (const rawSeg of segments) {
    const seg = rawSeg.trim();
    if (!seg) continue;
    const m = seg.match(rx);
    if (!m) continue;
    const beforeRaw = m[1].trim();
    const adv = cleanText(m[2]).replace(/[,.;:?!]/g, '').trim();
    const hasAfterComma = Boolean(m[3]);
    const afterRaw = m[4].trim();

    const beforeWs = wordsOf(beforeRaw);
    const afterWs = wordsOf(afterRaw);
    if (beforeWs.length < 2 || afterWs.length < 2) continue;

    // Allow concessive "however + adj/adv" without a following comma ("We will succeed, however hard it seems")
    if (adv === 'however' && !hasAfterComma && CONCESSIVE_HOWEVER_ADJ.test(afterRaw)) continue;

    // If beforeRaw begins with an introductory phrase + comma, check the clause after it
    const parts = beforeRaw.split(',').map(p => p.trim()).filter(Boolean);
    const beforeClause = parts.length > 1 && wordsOf(parts[parts.length - 1]).length >= 2
      ? parts[parts.length - 1]
      : beforeRaw;
    const beforeIsClause = looksLikeFiniteClause(beforeClause)
      || (parts.length === 1 && !LEADING_PREPS.test(beforeClause) && beforeWs.length >= 4 && !hasAfterComma);

    if (!beforeIsClause) continue;

    // Allow parenthetical adverb between a complex subject and its main predicate ("The policy that passed, however, was unpopular")
    if (hasAfterComma && /^(?:am|is|are|was|were|has|have|had|will|would|can|could|shall|should|may|might|must|do|does|did)\b/i.test(afterRaw)) {
      continue;
    }

    // Non-core discourse markers (e.g. "for instance", "in contrast") can legally introduce a trailing noun phrase;
    // only flag them as comma splices when a second finite clause follows.
    if (!SPLICE_ADVERBS.includes(adv) && !looksLikeFiniteClause(afterRaw)) {
      continue;
    }

    return {
      adv,
      note: `Avoid a comma splice before “${adv}” — join two full clauses with a semicolon (“; ${adv},”) or start a new sentence (“. ${capFirst(adv)},”).`,
    };
  }
  return null;
}

function hasTwoBalancedClauses(trimmed) {
  // Two sentences or semicolon-joined clauses with >= 3 words each
  const majorParts = trimmed.split(/[.;?!]+/).map(s => wordsOf(s)).filter(ws => ws.length > 0);
  if (majorParts.length >= 2 && majorParts.filter(ws => ws.length >= 3).length >= 2) return true;

  // Comma-separated clauses/structures with >= 3 words on each side
  const commaParts = trimmed.split(',').map(s => wordsOf(s)).filter(ws => ws.length > 0);
  if (commaParts.length >= 2 && commaParts.filter(ws => ws.length >= 3).length >= 2) return true;

  // Mid-sentence subordinator joining two balanced clauses (>= 3 words on each side)
  const subMatch = trimmed.match(new RegExp(`^(.+?)\\s+${SUBORDINATORS.source}\\s+(.+)$`, 'i'));
  if (subMatch && wordsOf(subMatch[1]).length >= 3 && wordsOf(subMatch[3]).length >= 3) return true;

  return false;
}

export function scoreCohesionBand(text, item = null) {
  const trimmed = String(text || '').trim();
  const targetLinker = typeof item === 'string'
    ? item
    : (item && Array.isArray(item.o) && item.o[0]) || '';
  const want = cleanText(targetLinker).replace(/[,.;:?!]/g, '').trim();
  const escaped = want ? escapeRegex(want) : '';
  const words = wordsOf(trimmed);
  const wordCount = words.length;

  const longEnough = wordCount >= 10;
  const twoBalancedClauses = hasTwoBalancedClauses(trimmed);
  const isCommaAdverb = Boolean(want && COMMA_ADVERBS.has(want));

  const startsWithAdverb = Boolean(isCommaAdverb && new RegExp(`^${escaped}\\b`, 'i').test(trimmed));
  const missingFrontedComma = Boolean(startsWithAdverb && !new RegExp(`^${escaped}\\s*,`, 'i').test(trimmed));
  const missingMidAdverbComma = Boolean(isCommaAdverb && new RegExp(`[.;?!]\\s*${escaped}\\b(?!\\s*,)`, 'i').test(trimmed));
  const hasProperFrontedComma = Boolean(
    isCommaAdverb
    && (new RegExp(`^${escaped}\\s*,`, 'i').test(trimmed) || new RegExp(`[.;?!]\\s*${escaped}\\s*,`, 'i').test(trimmed))
  );
  const punctClean = !missingFrontedComma && !missingMidAdverbComma;

  // Clean semicolon mastery: two >= 3-word clauses joined by ";", especially "; however,"
  const semiParts = trimmed.split(';');
  const hasBalancedSemi = semiParts.length >= 2
    && wordsOf(semiParts[0]).length >= 3
    && wordsOf(semiParts.slice(1).join(' ')).length >= 3;
  const adverbSemiList = [...COMMA_ADVERBS].map(escapeRegex).join('|');
  const hasAdverbSemicolon = Boolean(hasBalancedSemi && new RegExp(`;\\s*(?:${adverbSemiList})\\s*,`, 'i').test(trimmed));
  const semicolonMastery = Boolean(hasBalancedSemi && punctClean && (hasAdverbSemicolon || !new RegExp(`;\\s*(?:${adverbSemiList})\\b(?!\\s*,)`, 'i').test(trimmed)));

  const casualMatch = trimmed.replace(/[‘’`´]/g, "'").match(CASUAL_REGISTER);
  const hasCasual = Boolean(casualMatch);
  const hasCapStart = /^[“"'(]*[A-Z]/.test(trimmed);
  const hasTerminalPunct = /[.?!][”"')]*$/.test(trimmed);
  const hasFormalLexis = FORMAL_LEXIS.test(trimmed);
  const cleanMechanics = hasCapStart && hasTerminalPunct;
  const formalRegister = !hasCasual && cleanMechanics;

  let score = 7.0;
  if (cleanMechanics) score += 0.5;
  if (longEnough) score += 0.5;
  if (twoBalancedClauses) score += 0.5;
  if (punctClean && (hasProperFrontedComma || hasFormalLexis)) score += 0.5;

  const band9Earned = punctClean && formalRegister && (
    semicolonMastery
    || (twoBalancedClauses && wordCount >= 12 && hasFormalLexis && !isCommaAdverb)
  );
  if (semicolonMastery && punctClean && formalRegister) score = Math.max(score + 0.5, 9.0);
  if (missingFrontedComma || missingMidAdverbComma) score = Math.min(score - 0.5, 7.5);
  if (hasCasual) score = Math.min(score - 0.5, 7.5);
  if (!cleanMechanics) score = Math.min(score, 7.5);
  if (!band9Earned) score = Math.min(score, 8.5);

  const band = Math.max(7.0, Math.min(9.0, Math.round(score * 2) / 2));
  const label = `Band ${band.toFixed(1)}`;

  let praise;
  if (band >= 9.0) {
    praise = semicolonMastery
      ? 'Semicolon mastery with crisp academic register and balanced clause control.'
      : 'Seamless multi-clause cohesion with formal lexical precision.';
  } else if (band >= 8.5) {
    praise = twoBalancedClauses
      ? 'Balanced two-clause structure with clean academic register.'
      : 'Formal register and accurate punctuation elevate the transition.';
  } else if (band >= 8.0) {
    praise = 'Clear, accurate linker use in clean formal register.';
  } else if (band >= 7.5) {
    praise = 'Logical progression with solid control of the target linker.';
  } else {
    praise = 'Clear core meaning; tightening mechanics will raise your cohesion band.';
  }

  let nudge = null;
  if (missingFrontedComma) {
    nudge = `Put a comma right after sentence-initial “${targetLinker},” in IELTS Academic Writing.`;
  } else if (missingMidAdverbComma) {
    nudge = `Add a comma right after “${targetLinker},” following the clause boundary.`;
  } else if (hasCasual) {
    nudge = `Replace informal phrasing (“${casualMatch[0]}”) with full academic forms for Band 8+.`;
  } else if (!hasCapStart || !hasTerminalPunct) {
    nudge = 'Begin with a capital letter and end with a full stop so the sentence reads as finished IELTS prose.';
  } else if (band < 8.5) {
    nudge = isCommaAdverb
      ? `Pair two balanced clauses (10+ words) using “; ${want},” to reach Band 8.5–9.0.`
      : 'Develop two balanced clauses (10+ words) with academic vocabulary to reach Band 8.5–9.0.';
  } else if (band < 9.0) {
    nudge = isCommaAdverb && !semicolonMastery
      ? `Join two closely related clauses with “; ${want},” to unlock a Band 9.0 rating.`
      : 'Expand to 12+ words with richer academic vocabulary to clinch Band 9.0.';
  }

  return {
    band,
    label,
    signals: {
      wordCount,
      longEnough,
      twoBalancedClauses,
      punctClean,
      semicolonMastery,
      formalRegister,
      hasFormalLexis,
      hasCasual,
      hasCapStart,
      hasTerminalPunct,
      missingFrontedComma,
      missingMidAdverbComma,
    },
    praise,
    nudge,
  };
}

export function evaluateLinkerSentence(raw, targetLinker) {
  const trimmed = String(raw || '').trim();
  const low = cleanText(trimmed);
  const want = cleanText(targetLinker).replace(/[,.;:?!]/g, '').trim();
  const words = low.replace(/[,.;:?!]/g, '').split(' ').filter(Boolean);

  if (!trimmed) return { ok: false, reason: 'empty' };

  // Classic IELTS Band-6 linker & cohesion traps checked before accepting
  if (/\bdespite\s+of\b/.test(low)) {
    return {
      ok: false,
      reason: 'trap',
      trap: 'despite of',
      note: 'Never write “despite of” — use “despite + noun/V-ing” or “in spite of”.',
    };
  }
  if (/\bin\s+spite\s+that\b/.test(low)) {
    return {
      ok: false,
      reason: 'trap',
      trap: 'in spite that',
      note: 'Never write “in spite that” — use “in spite of + noun/V-ing” or “in spite of the fact that + clause”.',
    };
  }
  if (/\bin\s+spite\b(?!\s+of\b)/.test(low)) {
    return {
      ok: false,
      reason: 'trap',
      trap: 'in spite (missing of)',
      note: '“In spite” always needs “of” before the noun or -ing phrase.',
    };
  }
  const dblConj = low.match(/\b(although|even though|though|whereas|whilst)\b[^.?!]*?\bbut\b(?!\s+also\b)/);
  if (dblConj && !/\b(?:nothing|anything|all|none)\s+but\b/.test(dblConj[0])) {
    return {
      ok: false,
      reason: 'trap',
      trap: `${dblConj[1]} ... but`,
      note: `Use either “${dblConj[1]}” OR “but” — never both in the same sentence.`,
    };
  }
  if (detectBecauseOfClause(trimmed)) {
    return {
      ok: false,
      reason: 'trap',
      trap: 'because of + clause',
      note: '“Because of” takes a noun phrase or -ing form, not a finite verb clause — switch to “because + clause” or “because of + noun phrase”.',
    };
  }
  const splice = detectCommaSplice(trimmed, want);
  if (splice) {
    return {
      ok: false,
      reason: 'trap',
      trap: `comma splice (, ${splice.adv})`,
      note: splice.note,
    };
  }

  const escaped = escapeRegex(want);
  const hasLinker = new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`).test(low.replace(/[,.;:?!]/g, ''));
  if (!hasLinker) return { ok: false, reason: 'missing' };

  if (words.length < Math.max(5, want.split(' ').length + 3)) {
    return { ok: false, reason: 'short' };
  }

  const score = scoreCohesionBand(trimmed, targetLinker);
  let polish = null;
  if (score.signals.missingFrontedComma) {
    polish = `Band 8-9 tip: put a comma right after sentence-initial “${targetLinker},” in IELTS Academic Writing.`;
  } else if (score.signals.missingMidAdverbComma) {
    polish = `Band 8-9 tip: put a comma right after “${targetLinker},” following the clause break.`;
  }

  return { ok: true, polish, band: score.band, bandLabel: score.label, score };
}

function pickQuestion(items, dueIds, usedIds) {
  const all = playableContext(items).filter(q => q.o[0].length <= 24 && !q.o[0].includes('urban sprawl'));
  // Prefer core cohesive linkers (ids < 1000) before preposition/collocation extras in BEYOND.
  const core = all.filter(q => typeof q.id !== 'number' || q.id < 1000);
  const pool = core.length ? core : all;
  const fresh = pool.filter(q => !usedIds.has(q.id));
  const list = fresh.length ? fresh : pool;
  const dueSet = new Set(dueIds || []);
  const dueMatch = list.filter(q => dueSet.has(q.id));
  const pickFrom = dueMatch.length ? dueMatch : list;
  return pickFrom[Math.floor(Math.random() * pickFrom.length)];
}

export class MentorChat {
  constructor(mentorId, { items, due = [], aiEndpoint = null }) {
    this.mentor = MENTORS[mentorId] || MENTORS.beatrice;
    this.items = items;
    this.due = due;
    this.aiEndpoint = aiEndpoint;
    this.usedIds = new Set();
    this.completed = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.messages = [];
    this.q = pickQuestion(items, due, this.usedIds);
    this.usedIds.add(this.q.id);
    this.messages.push({ who: 'npc', text: this.mentor.greeting });
    this.messages.push({ who: 'npc', text: this.promptFor(this.q) });
  }

  get linker() { return this.q.o[0]; }

  promptFor(q) {
    const rule = String(q.g || '').replace(/`([^`]+)`/g, '“$1”').replace(/[,.;:\s]+$/, '');
    return this.mentor.id === 'beatrice'
      ? `Write one academic sentence using “${q.o[0]}”. Rule: ${rule}.`
      : `DEAL TIME!! Drop “${q.o[0]}” into a real IELTS sentence (Rule: ${rule}) and claim +2 Sparks!`;
  }

  modelSentence(q = this.q) {
    return q && typeof q.q === 'string' && Array.isArray(q.o) && q.o[0]
      ? q.q.replace('________', q.o[0])
      : '';
  }

  hint() {
    const model = this.modelSentence();
    const want = cleanText(this.linker).replace(/[,.;:?!]/g, '').trim();
    const punctCue = COMMA_ADVERBS.has(want)
      ? ` Pair it with a full stop or semicolon (“; ${this.linker.toLowerCase()},”) rather than a comma splice.`
      : '';
    const line = this.mentor.id === 'beatrice'
      ? `Study this pattern: “${model}”${punctCue} Now compose one of your own using “${this.linker}”.`
      : `INSIDER SAMPLE!! “${model}”${punctCue} Now pitch me YOUR original sentence with “${this.linker}”!`;
    this.messages.push({ who: 'npc', text: line, model });
    return line;
  }

  nextChallenge({ keepStreak = false } = {}) {
    if (!keepStreak) this.streak = 0;
    this.q = pickQuestion(this.items, this.due, this.usedIds);
    this.usedIds.add(this.q.id);
    const p = this.promptFor(this.q);
    this.messages.push({ who: 'npc', text: p });
    return p;
  }

  formatPraise(doneQ, score, ev) {
    const linker = doneQ.o[0];
    const model = this.modelSentence(doneQ);
    const isBeatrice = this.mentor.id === 'beatrice';
    const header = this.streak >= 2
      ? `★ ${score.label} · ${this.streak}× Streak${this.streak >= 3 ? '!' : ''}`
      : `★ ${score.label}`;

    let body;
    if (score.band >= 9.0 && score.signals.semicolonMastery) {
      body = isBeatrice
        ? `Exquisite semicolon discipline — not a comma splice in sight. “${linker}” pivots the clause boundary with true Band 9 authority.`
        : `A LIVE SEMICOLON IN THE WILD!! ZERO COMMA SPLICES!! “${linker}” JUST EARNED STANDING EXAMINER APPLAUSE!!`;
    } else if (score.band >= 9.0) {
      body = isBeatrice
        ? `Measured, balanced, and unmistakably academic. “${linker}” binds both clauses with quiet Band 9 poise.`
        : `STOP THE PRESSES!! TWO BALANCED CLAUSES, FORMAL LEXIS, AND “${linker}” LOCKED RIGHT ON THE LOAD-BEARING JOINT!!`;
    } else if (score.band >= 8.5) {
      body = isBeatrice
        ? `Disciplined syntax and formal register — “${linker}” guides the reader cleanly across the argument.`
        : `FIVE-STAR RHETORIC ARCHITECTURE!! “${linker}” holds that clause boundary like gilded marble!!`;
    } else if (score.band >= 8.0) {
      const b8Beatrice = [
        `Well constructed. “${linker}” links your idea with crisp Band 8 clarity.`,
        `Measured and logical. “${linker}” guides the reader cleanly — examiners reward cohesion that never shouts.`,
      ];
      const b8Bram = [
        `CRISP AND CLEAN!! “${linker}” clicked right into place — solid Band 8 craftsmanship!!`,
        `SOLD!! THAT “${linker}” TRANSITION BELONGS ON AN EXAMINER’S DESK!!`,
      ];
      body = isBeatrice
        ? b8Beatrice[(this.completed - 1) % b8Beatrice.length]
        : b8Bram[(this.completed - 1) % b8Bram.length];
    } else if (score.band >= 7.5) {
      body = isBeatrice
        ? `Sound logical control with “${linker}” — one polish pass will lift this firmly into Band 8+.`
        : `PROMISING BLUEPRINT!! “${linker}” lands on cue — one quick upgrade sends it straight to Band 8+!!`;
    } else {
      body = isBeatrice
        ? `The logical direction behind “${linker}” holds, though the mechanics need examiner-grade tightening.`
        : `WE HAVE A DEAL ON “${linker}”!! Tighten the polish below and watch that Band score soar!!`;
    }

    let streakFlair = '';
    if (this.streak === 2) {
      streakFlair = isBeatrice
        ? ' Two clean transitions in succession — steady composure.'
        : ' BACK-TO-BACK COHESION COMBO!!';
    } else if (this.streak === 3) {
      streakFlair = isBeatrice
        ? ' Three spotless turns in a row — the Citadel Examiners are taking notes.'
        : ' TRIPLE-STREAK MASTERCLASS!! YOU ARE ARCHITECTING BAND 9 PARAGRAPHS!!';
    } else if (this.streak >= 4) {
      streakFlair = isBeatrice
        ? ` ${this.streak} consecutive passes without a single slip — formidable precision.`
        : ` ${this.streak}× UNSTOPPABLE STREAK!! PURE RHETORIC ROYALTY!!`;
    }

    const rewardTag = isBeatrice
      ? '(+2 sparks, +18% ascent)'
      : '(+2 Cohesion Sparks, +18% Citadel Ascent)';
    const lines = [`${header} — ${body}${streakFlair} ${rewardTag}`];
    const upgrade = score.nudge || (ev.polish ? ev.polish.replace(/^Band 8-9 tip:\s*/i, '') : null);
    if (upgrade) lines.push(`▸ Upgrade: ${upgrade}`);
    if (model) lines.push(`✦ Band 9 Model: “${model}”`);
    return lines.join('\n');
  }

  replyOffline(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    this.messages.push({ who: 'player', text });
    const low = cleanText(text).replace(/[,.;:?!]/g, '');
    const words = low.split(' ').filter(Boolean);

    if (/^(help|hint|clue|example)$/.test(low)) {
      const r = this.hint();
      return { reply: r, rewarded: false, q: this.q };
    }
    if (/^(skip|next|another|new)$/.test(low)) {
      const prevLinker = this.linker;
      const hadStreak = this.streak >= 2;
      const nextPrompt = this.nextChallenge();
      const prefix = this.mentor.id === 'beatrice'
        ? `Very well — we shall save “${prevLinker}” for the next floor${hadStreak ? ' (streak reset)' : ''}. `
        : `SWITCHING STOCK${hadStreak ? ' (STREAK RESET)' : ''}!! `;
      const r = prefix + nextPrompt;
      this.messages[this.messages.length - 1].text = r;
      return { reply: r, rewarded: false, q: this.q, streak: this.streak };
    }
    if (/^(hi|hello|hey|good morning|good evening)\b/.test(low) && words.length <= 4) {
      const r = this.mentor.id === 'beatrice'
        ? `Good day. Polite climbers reach Band 8 faster. Try a sentence with “${this.linker}”.`
        : `HELLO FELLOW SCHOLAR!! Ready for our UNLIMITED COHESION BUNDLE?! Give me a sentence with “${this.linker}”!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, q: this.q };
    }

    const ev = evaluateLinkerSentence(text, this.linker);
    if (ev.reason === 'missing') {
      if (low.includes('semicolon') || low.includes('comma splice') || low.includes('conspiracy') || low.includes('plants')) {
        const r = this.mentor.id === 'beatrice'
          ? `That is precisely what a rogue comma splice would want you to believe. Between two full clauses, “; however,” beats “, however,” every time — now prove your loyalty with “${this.linker}”.`
          : `SEMICOLONS?! I SELL THOSE IN BULK — THREE FOR THE PRICE OF FOUR!! Drop “; however,” to obliterate comma splices on sight! First, show me “${this.linker}” in a sentence!`;
        this.messages.push({ who: 'npc', text: r });
        return { reply: r, rewarded: false, q: this.q };
      }
      if (low.includes('insurance') || low.includes('subscription') || low.includes('price') || low.includes('buy')) {
        const r = this.mentor.id === 'bram'
          ? `EMERGENCY COMMA INSURANCE IS NORMALLY 19.95 GOLD COINS — BUT WRITE ONE SENTENCE WITH “${this.linker}” AND IT’S ON THE HOUSE!!`
          : `Ignore Bram’s “Comma Insurance”. You only need clear syntax and formal register — use “${this.linker}” in a full sentence.`;
        this.messages.push({ who: 'npc', text: r });
        return { reply: r, rewarded: false, q: this.q };
      }
      if (low.includes('register') || low.includes('formal') || low.includes('band 8') || low.includes('band 9')) {
        const r = this.mentor.id === 'beatrice'
          ? `Band 8-9 cohesion feels invisible: expand contractions, link full clauses with semicolons rather than comma splices, and vary your transitions. Now craft a sentence with “${this.linker}”.`
          : `SECRET BAND 9 FORMULA!! Formal vocabulary + ZERO comma splices + effortless transitions = EXAMINER APPLAUSE!! Prove it right now with “${this.linker}”!`;
        this.messages.push({ who: 'npc', text: r });
        return { reply: r, rewarded: false, q: this.q };
      }
    }
    if (ev.reason === 'trap') {
      const hadStreak = this.streak > 0;
      this.streak = 0;
      const r = this.mentor.id === 'beatrice'
        ? `Hold on — I spotted “${ev.trap}”${hadStreak ? ' (streak reset)' : ''}. ${ev.note} Try once more with “${this.linker}”.`
        : `RED ALERT!! “${ev.trap}” ${hadStreak ? 'BROKE THE STREAK AND ' : ''}VOIDED THE WARRANTY!! ${ev.note} Fix it and try again!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, q: this.q, trap: ev.trap, streak: this.streak };
    }
    if (ev.reason === 'short') {
      const r = this.mentor.id === 'beatrice'
        ? `You included “${this.linker}”, yes — now build a complete academic sentence (at least five words) so the logical shift shows.`
        : `ALMOST A DEAL!! Wrap “${this.linker}” inside a full sentence of five or more words to unlock your Sparks!`;
      this.messages.push({ who: 'npc', text: r });
      return { reply: r, rewarded: false, q: this.q };
    }
    if (ev.ok) {
      this.completed += 1;
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const doneQ = this.q;
      const model = this.modelSentence(doneQ);
      const score = scoreCohesionBand(text, doneQ);
      const praise = this.formatPraise(doneQ, score, ev);
      this.messages.push({ who: 'npc', text: praise, good: true, model, band: score.band, streak: this.streak });
      this.nextChallenge({ keepStreak: true });
      return { reply: praise, rewarded: true, q: doneQ, model, band: score.band, bandLabel: score.label, streak: this.streak, score };
    }

    const r = this.mentor.id === 'beatrice'
      ? `Readable prose, though “${this.linker}” didn’t appear. Work “${this.linker}” into your sentence — or type “hint”.`
      : `LOVE THE ENTHUSIASM, MISSING THE LINKER!! Drop “${this.linker}” into a full sentence, or type “hint” for a sample!`;
    this.messages.push({ who: 'npc', text: r });
    return { reply: r, rewarded: false, q: this.q };
  }

  async send(rawText) {
    if (this.aiEndpoint && typeof fetch === 'function' && navigator.onLine) {
      try {
        const res = await fetch(this.aiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mentor: this.mentor.id, linker: this.linker, rule: this.q.g, text: rawText }),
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
