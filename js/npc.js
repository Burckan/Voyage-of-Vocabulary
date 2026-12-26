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
      'Say “discuss the issue”, never “discuss about” — the sea has no patience for spare prepositions.',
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
      'FREE HARBOUR TIP: “MAKE A DECISION”, NEVER “DO A DECISION” — AND “HEAVY TRAFFIC”, NOT “BIG TRAFFIC”!',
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
const WEAK_ADJECTIVES = new Set([
  'big', 'strong', 'good', 'bad', 'hard', 'high', 'large', 'small',
  'cheap', 'fast', 'nice', 'great', 'deep', 'much', 'many', 'heavy', 'serious',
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

const CONTRACTION_RE = /\b(don't|doesn't|didn't|can't|couldn't|won't|wouldn't|shouldn't|mustn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|ain't|i'm|i've|i'll|i'd|you're|you've|you'll|you'd|we're|we've|we'll|we'd|they're|they've|they'll|they'd|he's|she's|it's|that's|there's|here's|who's|what's|where's|let's)\b/;
const SLANG_RE = /\b(gonna|wanna|gotta|kinda|sorta|dunno|yeah|yep|nope|lol|omg|btw|tbh|stuff|guys)\b/;
const CLICHE_RE = /\b(very good|very bad|very big|very small|very important|very nice|really good|really bad|a lot of|lots of|nowadays)\b/;

const HIGH_LINKERS = [
  'although', 'even though', 'whereas', 'whilst', 'while', 'despite', 'in spite of',
  'however', 'consequently', 'therefore', 'nevertheless', 'nonetheless',
  'furthermore', 'moreover', 'additionally', 'in addition', 'thus', 'hence',
  'as a result', 'as a consequence', 'in order to', 'so that', 'provided that',
  'unless', 'whereby', 'conversely', 'on the other hand', 'in contrast', 'not only',
];
const BASIC_LINKERS = [
  'because', 'since', 'though', 'which', 'whose', 'whenever', 'whether',
  'rather than', 'instead of', 'due to', 'owing to', 'if', 'when', 'before', 'after', 'until', 'without',
];
const COMMON_LONG_WORDS = new Set([
  'because', 'although', 'whereas', 'however', 'without', 'through', 'between',
  'another', 'nothing', 'someone', 'everyone', 'anything', 'something', 'everything',
  'usually', 'actually', 'already', 'getting', 'looking', 'putting', 'leaving',
]);

// High-frequency IELTS & Turkish-learner transfer traps (checked with zero-lookbehind word-boundary regexes).
const IELTS_TRAPS = [
  {
    re: /\bdiscuss(?:es|ed|ing)? about\b/,
    fix: () => 'discuss (without ‘about’)',
    note: '‘discuss’ already carries ‘about’ — use it directly with the topic',
  },
  {
    re: /\bexplain(?:s|ed|ing)? (?:me|us|him|her|them)\b/,
    fix: m => {
      const pron = m[0].split(' ').pop();
      return `explain (something) to ${pron}`;
    },
    note: '‘explain’ needs ‘to’ before the person',
  },
  {
    re: /\bdepend(?:s|ed|ing)? to\b/,
    fix: () => 'depend on',
    note: '‘depend’ always pairs with ‘on’, never ‘to’',
  },
  {
    re: /\brel(?:y|ies|ied|ying) (?:to|in)\b/,
    fix: () => 'rely on',
    note: '‘rely’ always pairs with ‘on’',
  },
  {
    re: /\bemphasi[sz](?:e|es|ed|ing) on\b/,
    fix: () => 'emphasise (no ‘on’) or ‘put emphasis on’',
    note: 'use ‘emphasis on’ as a noun phrase, or the verb ‘emphasise’ directly without ‘on’',
  },
  {
    re: /\bmention(?:s|ed|ing)? about\b/,
    fix: () => 'mention (without ‘about’)',
    note: '‘mention’ takes a direct object without ‘about’',
  },
  {
    re: /\b(?:can|could|will|would|must|should|cannot|unable to) reach to\b|\breached to (?:the|a|an)\b/,
    fix: () => 'reach (without ‘to’)',
    note: '‘reach’ is transitive in English and takes no ‘to’',
  },
  {
    re: /\bconsist(?:s|ed|ing)? from\b/,
    fix: () => 'consist of',
    note: '‘consist’ pairs with ‘of’, not ‘from’',
  },
  {
    re: /\bresponsible from\b/,
    fix: () => 'responsible for',
    note: 'use ‘responsible for’, not ‘from’',
  },
  {
    re: /\b(?:afraid|scared) from\b/,
    fix: m => `${m[0].split(' ')[0]} of`,
    note: 'use ‘of’, not ‘from’, after afraid/scared',
  },
  {
    re: /\binterested (?:with|on)\b/,
    fix: () => 'interested in',
    note: '‘interested’ pairs with ‘in’',
  },
  {
    re: /\baccording to me\b/,
    fix: () => 'in my opinion / from my perspective',
    note: 'use ‘according to’ for other sources, and ‘in my view’ for yourself',
  },
  {
    re: /\b(?:do|does|did|doing|done) (?:a |an |the |good |bad |right |wrong |hard |difficult |important |major )?decisions?\b/,
    fix: () => 'make a decision',
    note: 'decisions are ‘made’, never ‘done’',
  },
  {
    re: /\b(?:do|does|did|doing|done) (?:a |the |big |huge |serious |common |costly |terrible )?mistakes?\b/,
    fix: () => 'make a mistake',
    note: 'mistakes are ‘made’, never ‘done’',
  },
  {
    re: /\b(?:do|does|did|doing|done) (?:an? |real |good |great )?(?:progress|effort|efforts)\b/,
    fix: m => (m[0].includes('progress') ? 'make progress' : 'make an effort'),
    note: 'pair progress and effort with ‘make’, not ‘do’',
  },
  {
    re: /\b(?:have|has|had|having|make|makes|made|making) (?:a |an |some |much |many )?research(?:es)?\b|\b(?:do|does|did|doing|done|conduct|conducts|conducted|conducting) a research\b/,
    fix: () => 'conduct research',
    note: '‘research’ is uncountable and pairs with ‘conduct’ or ‘carry out’',
  },
  {
    re: /\b(?:do|does|did|doing|done) (?:a )?threats?\b/,
    fix: () => 'pose a threat',
    note: 'in IELTS academic prose, problems ‘pose a threat’',
  },
  {
    re: /\b(?:make|makes|made|making|do|does|did|doing|done) a crime\b|\b(?:make|makes|made|making) crimes\b/,
    fix: () => 'commit a crime',
    note: 'crimes are ‘committed’, never ‘made’ or ‘done’',
  },
  {
    re: /\b(?:make|makes|made|making|enter|enters|entered|entering) (?:an |the )?exams?\b/,
    fix: () => 'take / sit an exam',
    note: 'students ‘take’ or ‘sit’ an exam, rather than ‘enter’ or ‘make’ one',
  },
  {
    re: /\b(?:make|makes|made|making) (?:my |your |his |her |our |their |the )?homework\b/,
    fix: () => 'do homework',
    note: 'homework is ‘done’, not ‘made’',
  },
  {
    re: /\bbig (problems?|issues?|threats?|challenges?)\b/,
    fix: m => `pressing / serious ${m[1]}`,
    note: '‘big’ feels informal in IELTS Task 2 — upgrade to ‘pressing’, ‘serious’, or ‘major’',
  },
  {
    re: /\b(?:strong|big) (traffic|rain|snow|workload)\b/,
    fix: m => `heavy ${m[1]}`,
    note: 'English collocates ‘heavy’ (not ‘strong’ or ‘big’) with this noun',
  },
  {
    re: /\b(?:strong|big) (pollution|congestion)\b/,
    fix: m => `severe ${m[1]}`,
    note: 'pair ‘severe’ or ‘heavy’ with pollution/congestion for Band 8+ tone',
  },
  {
    re: /\bbig (effects?|impacts?|influences?|differences?|roles?|advantages?|disadvantages?)\b/,
    fix: m => `significant / major ${m[1]}`,
    note: 'swap ‘big’ for ‘significant’ or ‘major’ in academic writing',
  },
  {
    re: /\b(an advice|advices|informations|equipments|homeworks)\b/,
    fix: m => {
      const w = m[1];
      if (w.includes('advice')) return 'advice / a piece of advice';
      return w.replace(/s$/, '');
    },
    note: 'this noun is uncountable in English (no ‘a’ and no plural ‘-s’)',
  },
];

const displayCasual = s => s.replace(/^i'/, 'I’').replace(/'/g, '’');

export function detectIeltsTrap(text) {
  const low = clean(text);
  if (!low) return null;
  for (const t of IELTS_TRAPS) {
    const m = low.match(t.re);
    if (m) {
      return {
        kind: 'l1-trap',
        used: m[0],
        fix: t.fix(m),
        note: t.note,
      };
    }
  }
  return null;
}

function findLinker(low, list) {
  for (const linker of list) {
    if (linker === 'while' && /\b(?:for|after|in) a while\b/.test(low)) continue;
    const re = new RegExp(`\\b${linker.replace(/\s+/g, '\\s+')}\\b`);
    if (re.test(low)) return linker;
  }
  return null;
}

export function scoreSentenceBand(text, item, check = null) {
  const raw = String(text || '').trim();
  const low = clean(raw);
  const words = low.split(' ').filter(Boolean);
  const wordCount = words.length;
  const matchInfo = check || (item ? matchesPhraseLoose(raw, item) : { matched: true, exact: true });
  const exact = !!matchInfo.exact;

  const highLinker = findLinker(low, HIGH_LINKERS);
  const basicLinker = highLinker ? null : findLinker(low, BASIC_LINKERS);
  const linkerUsed = highLinker || basicLinker;
  const hasClausePunct = /[,;:]|\s[—–]\s/.test(raw);
  const hasComplexClause = !!(highLinker || (basicLinker && wordCount >= 9) || (hasClausePunct && wordCount >= 11));

  const contractionMatch = low.match(CONTRACTION_RE);
  const slangMatch = contractionMatch ? null : low.match(SLANG_RE);
  const casualMatch = contractionMatch || slangMatch;
  const clicheMatch = low.match(CLICHE_RE);
  const trap = detectIeltsTrap(low);

  const startsCapital = /^[“"‘'(\[]*[A-Z]/.test(raw);
  const endsPunct = /[.!?][”"’')\]]*$/.test(raw);
  const formalRegister = !casualMatch && !trap;

  const targetSet = new Set(item ? clean(item.p).split(' ').filter(Boolean) : []);
  const academicSet = new Set();
  for (const w of words) {
    const bare = w.replace(/'s$/, '');
    if (bare.length >= 7 && !targetSet.has(bare) && !COMMON_LONG_WORDS.has(bare)) {
      academicSet.add(bare);
    }
  }
  const academicWords = academicSet.size;

  let score = 7.0;
  if (wordCount >= 9) score += 0.5;
  if (wordCount >= 14) score += 0.25;
  if (highLinker) score += 0.75;
  else if (basicLinker) score += 0.4;
  if (hasClausePunct && wordCount >= 9) score += 0.25;

  if (casualMatch) score -= 0.5;
  else if (!clicheMatch && !trap) score += 0.2;

  if (trap) score -= 0.5;

  if (startsCapital && endsPunct) score += 0.2;
  else if (!startsCapital && !endsPunct) score -= 0.2;

  if (exact) score += 0.15;
  if (academicWords >= 2) score += 0.25;

  let band = Math.round(Math.max(7.0, Math.min(9.0, score)) * 2) / 2;

  // Enforce authentic IELTS band ceilings for complexity, register, mechanics, and Band 9 development.
  if (!hasComplexClause) band = Math.min(band, 8.0);
  if (casualMatch || trap) band = Math.min(band, hasComplexClause ? 8.0 : 7.5);
  if (!startsCapital || !endsPunct) band = Math.min(band, 8.5);
  const band9Ready = wordCount >= 13 && !!highLinker && hasClausePunct && formalRegister && !clicheMatch && startsCapital && endsPunct && academicWords >= 2;
  if (!band9Ready) band = Math.min(band, 8.5);

  const label = `Band ${band.toFixed(1)}`;
  let tip = '';

  if (trap) {
    tip = `Watch out for “${trap.used}” — IELTS expects “${trap.fix}” (${trap.note}). Fixing that pushes this higher!`;
  } else if (casualMatch) {
    const shown = displayCasual(casualMatch[0]);
    tip = hasComplexClause
      ? `Strong clause structure! Replace informal “${shown}” with full academic phrasing to reach Band 8.5+.`
      : `Clear usage (${label}). Avoid informal “${shown}” in Task 2 essays and expand with a linker like ‘although’ or ‘whereas’.`;
  } else if (!startsCapital || !endsPunct) {
    const need = !startsCapital && !endsPunct
      ? 'a capital start and closing punctuation'
      : !startsCapital ? 'a capital letter at the start' : 'closing punctuation';
    tip = `Solid phrasing (${label}). Add ${need} for polished Band 8.5+ presentation.`;
  } else if (clicheMatch) {
    tip = `Clean usage (${label}). Upgrading “${clicheMatch[0]}” to sharper academic vocabulary will lift this straight to Band 8.5+.`;
  } else if (band >= 9.0) {
    tip = `Examiner-grade Band 9.0 prose — seamless “${highLinker}” clause, formal register, and natural collocation!`;
  } else if (band >= 8.5) {
    tip = linkerUsed
      ? `Strong complex clause with “${linkerUsed}” and crisp academic register — Band 8.5!`
      : `Well-crafted complex structure and academic register — Band 8.5!`;
  } else if (band >= 8.0) {
    if (!hasComplexClause) {
      tip = `Clean academic usage (${label}). Try adding a contrasting clause with ‘although’ or ‘whereas’ for Band 8.5+.`;
    } else if (!exact) {
      tip = `Natural inflection and smooth flow (${label}). Pair with a linker like ‘whereas’ or ‘consequently’ for Band 8.5+.`;
    } else {
      tip = `Polished Task 2 phrasing (${label}). Extend slightly with a contrasting or cause-effect clause for Band 8.5+.`;
    }
  } else if (band >= 7.5) {
    tip = `Clean usage (${label}). Try adding a contrasting clause with ‘although’ or ‘whereas’ for Band 8.5.`;
  } else {
    tip = `Accurate collocation (${label}). Expand to 9+ words with formal register and a linker like ‘because’ or ‘although’ for Band 8.0+.`;
  }

  return {
    band,
    label,
    tip,
    signals: {
      wordCount,
      exact,
      hasComplexClause,
      hasHighLinker: !!highLinker,
      linkerUsed,
      formalRegister,
      contraction: casualMatch ? displayCasual(casualMatch[0]) : null,
      cliche: clicheMatch ? clicheMatch[0] : null,
      trap: trap ? trap.used : null,
      startsCapital,
      endsPunct,
      hasClausePunct,
      academicWords,
    },
  };
}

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

export function diagnoseCollocationMiss(lowText, item) {
  const low = clean(lowText);
  const inputWords = low.split(' ').filter(Boolean);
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

  // 2. Wrong partner verb or weak adjective before a matched noun/anchor
  let partialHead = null;
  if (contentWords.length >= 2 && missingContent.length >= 1 && matchedContent.length >= 1) {
    const head = contentWords[0];
    const anchor = matchedContent[0];
    const anchorPhrase = matchedContent.length >= 2
      && matchedContent[matchedContent.length - 1].idx - anchor.idx <= matchedContent.length
      ? matchedContent.map(m => m.word).join(' ')
      : anchor.word;

    if (missingContent.includes(head)) {
      for (const offset of [-1, -2]) {
        const prev = inputWords[anchor.idx + offset];
        if (prev && WEAK_VERBS.has(prev) && !wordMatches(prev, head)) {
          return { kind: 'wrong-collocate', usedVerb: prev, needHead: head, anchor: anchorPhrase };
        }
      }
    }

    // Check weak adjective directly preceding a matched noun (e.g. “big workload” -> “heavy workload”)
    for (const missing of missingContent) {
      const mPos = targetWords.indexOf(missing);
      for (const mc of matchedContent) {
        const aPos = targetWords.indexOf(mc.word);
        if (aPos - mPos === 1) {
          const prev = inputWords[mc.idx - 1];
          if (prev && WEAK_ADJECTIVES.has(prev) && !wordMatches(prev, missing)) {
            return { kind: 'wrong-adj', usedAdj: prev, needHead: missing, anchor: mc.word };
          }
        }
      }
    }

    if (missingContent.includes(head)) {
      partialHead = { kind: 'partial-head', needHead: head, anchor: anchorPhrase };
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

  // 4. Classic IELTS & Turkish-learner transfer traps (discuss about, explain me, depend to, big problem, do a decision, have a research...)
  const l1Trap = detectIeltsTrap(low);
  if (l1Trap) return l1Trap;

  if (partialHead) return partialHead;

  // 5. Partial collocation match (student used part of a multi-word expression)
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
    this.streak = 0;
    this.bestStreak = 0;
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
    const model = item.s && item.s.includes('___') ? fill(item.s, item.p) : (item.s || item.p);
    const line = this.npc.id === 'barnaby'
      ? `Hint — Turkish: “${item.tr}”. Pattern: ${firstLetters(item.p)}. For example: “${model}” Now try one in your own words.`
      : `PSST! TRADE SECRET! Turkish: “${item.tr}”. Starts like: ${firstLetters(item.p)}. Model deal: “${model}” Now pitch me YOUR sentence!`;
    this.messages.push({ who: 'npc', text: line });
    return line;
  }

  nextChallenge({ keepStreak = false } = {}) {
    if (!keepStreak) this.streak = 0;
    this.target = pickChallenge(this.island, this.save, this.usedIds);
    this.usedIds.add(this.target.id);
    const prompt = this.challengePrompt(this.target);
    this.messages.push({ who: 'npc', text: prompt });
    return prompt;
  }

  // Evaluate player input locally (instant, offline). Returns { reply, rewarded, item, model, band, streak, rating }.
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
      const prompt = this.nextChallenge({ keepStreak: false });
      const r = this.npc.id === 'barnaby'
        ? `Fair enough. We will leave “${item.p}” for the tide. ${prompt}`
        : `NO PROBLEM! SWITCHING MERCHANDISE! ${prompt}`;
      this.messages[this.messages.length - 1].text = r;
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
      this.streak = 0;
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
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const model = item.s && item.s.includes('___') ? fill(item.s, item.p) : (item.s || item.p);
      const rating = scoreSentenceBand(text, item, check);
      const streakTag = this.streak >= 3
        ? ` · ${this.streak}× Streak!`
        : this.streak === 2
          ? ' · 2× Streak'
          : '';
      const streakCheer = this.streak >= 3
        ? (this.npc.id === 'barnaby'
          ? ` ${this.streak} in a row — even the seagulls are taking notes.`
          : ` ${this.streak} IN A ROW!! The harbour bell can barely keep up!`)
        : this.streak === 2
          ? (this.npc.id === 'barnaby'
            ? ' Two tidy sentences running — steady hands on the helm.'
            : ' Two in a row — you are on a harbour hot streak!')
          : '';
      const praise = (this.npc.id === 'barnaby'
        ? pick([
          `Clean work. “${item.p}” sits naturally in your sentence — the lamp burns brighter for it.`,
          `Quietly impressive. “${item.p}” lands with the poise of an examiner’s favourite paragraph.`,
          `Splendidly put. Not a wasted syllable, and “${item.p}” carries its weight like seasoned oak.`,
          `Now that is proper English. “${item.p}” fits so neatly the seagulls have nothing left to nitpick.`,
          `Steady hand, crisp phrasing. “${item.p}” belongs right where you placed it — well earned.`,
          `Rather fine, actually. If every sentence in the harbour read like that with “${item.p}”, I could retire the foghorn.`,
        ], this.completed - 1)
        : pick([
          `SOLD!! WHAT A SENTENCE!! ${rating.label} quality right off the pier!`,
          `STRIKE THE BELL!! “${item.p}” gleams like polished brass!`,
          `DEAL OF THE CENTURY!! Smooth as calm water — “${item.p}” sails like a dream!`,
          `TOP-SHELF VOCABULARY!! Even the harbour master would frame “${item.p}” on his wall!`,
        ], this.completed - 1)) + streakCheer;
      const fullReply = `★ ${rating.label}${streakTag} — ${praise}\n${rating.tip} (+2 oil, +18 readiness)\nBand 9 Model: “${model}”`;
      this.messages.push({
        who: 'npc',
        text: fullReply,
        good: true,
        model,
        band: rating.band,
        bandLabel: rating.label,
        streak: this.streak,
        tip: rating.tip,
      });
      const prev = item;
      this.nextChallenge({ keepStreak: true });
      return {
        reply: fullReply,
        rewarded: true,
        item: prev,
        model,
        band: rating.band,
        bandLabel: rating.label,
        tip: rating.tip,
        streak: this.streak,
        rating,
      };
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

    // 4. Sharper IELTS collocation, preposition & Turkish-learner transfer nudges for near-misses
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
      } else if (miss.kind === 'wrong-adj') {
        r = this.npc.id === 'barnaby'
          ? `Close — “${miss.usedAdj}” feels a touch loose beside “${miss.anchor}” in IELTS writing. Pair it with “${miss.needHead}” to form “${item.p}”.`
          : `ALMOST A BARGAIN! “${miss.usedAdj} ${miss.anchor}” won’t fool an IELTS examiner — swap “${miss.usedAdj}” for “${miss.needHead}” to lock in “${item.p}”!`;
      } else if (miss.kind === 'l1-trap') {
        this.streak = 0;
        r = this.npc.id === 'barnaby'
          ? `Careful with “${miss.used}” — ${miss.note}; write “${miss.fix}” instead. Tidy that up and weave “${item.p}” into your sentence.`
          : `CUSTOMS ALERT, CAPTAIN! “${miss.used}” is a classic IELTS trap — swap it for “${miss.fix}” (${miss.note}) and pack “${item.p}” into your line!`;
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
        return { reply: r, rewarded: false, item, ...(miss.kind === 'l1-trap' ? { trap: miss.used } : {}) };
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
