// Examiner-grade IELTS Band 8–9 Academic Power Upgrade cards (4 per island, 32 total).
// Pure British/academic IELTS English with curly punctuation, zero straight quotes in prose, and pure ASCII-I orthography.

export const BAND9_UPGRADES = [
  // -------------------- Education (4) --------------------
  {
    id: 'b9-edu-1',
    island: 'education',
    band6: 'Rich and poor students still have a very big gap in exam results.',
    band9: 'A stubborn attainment gap continues to separate pupils from affluent and low-income backgrounds.',
    phrase: 'stubborn attainment gap',
    trap: 'Using “very big gap” sounds conversational and mirrors a literal word-for-word translation; pairing “attainment gap” with a precise academic adjective lifts Lexical Resource.',
    drill: {
      prompt: 'Targeted funding for early-years literacy can help close a ___ between rural and urban schools.',
      options: ['stubborn attainment gap', 'very big exam difference', 'heavy learning distance'],
      right: 0,
      note: '“Attainment gap” is the standard IELTS Education collocation, strengthened by “stubborn” or “persistent”.',
    },
  },
  {
    id: 'b9-edu-2',
    island: 'education',
    band6: 'Schools give too much importance to memorising facts for exams.',
    band9: 'Many curricula place undue emphasis on rote memorisation at the expense of independent enquiry.',
    phrase: 'place undue emphasis on',
    trap: 'Writing “give too much importance to” is a classic Turkish-L1 literal translation that holds Lexical Resource at Band 6.',
    drill: {
      prompt: 'Critics warn that league tables ___ standardised test scores rather than genuine understanding.',
      options: ['give too much importance for', 'place undue emphasis on', 'put high value to'],
      right: 1,
      note: '“Place undue emphasis on” replaces “give too much importance to” with crisp Band 9 formality.',
    },
  },
  {
    id: 'b9-edu-3',
    island: 'education',
    band6: 'University should help students get skills they can use in real life.',
    band9: 'Higher education ought to equip graduates with transferable competencies suited to a volatile labour market.',
    phrase: 'equip graduates with',
    trap: 'Overusing general verbs like “get” flattens academic register; “equip [someone] with” conveys purposeful preparation with Band 9 precision.',
    drill: {
      prompt: 'Structured apprenticeships ___ practical expertise that lecture halls alone rarely provide.',
      options: ['give students to', 'make learners get', 'equip graduates with'],
      right: 2,
      note: '“Equip [someone] with [skills or competencies]” is natural, idiomatic academic English.',
    },
  },
  {
    id: 'b9-edu-4',
    island: 'education',
    band6: 'Online classes can make learning easier for people living far away.',
    band9: 'Digital platforms can broaden access to higher education for learners in remote communities.',
    phrase: 'broaden access to',
    trap: '“Make learning easier” is vague about what actually improves; “broaden access to” names the removal of geographical and financial barriers directly.',
    drill: {
      prompt: 'Open-source university lectures help ___ specialist training across underserved regions.',
      options: ['broaden access to', 'open easily', 'make wider the entry of'],
      right: 0,
      note: '“Broaden access to” collocates seamlessly with education, healthcare and public services.',
    },
  },

  // -------------------- Environment (4) --------------------
  {
    id: 'b9-env-1',
    island: 'environment',
    band6: 'Factories give serious damage to rivers and forests every year.',
    band9: 'Unregulated industrial discharge inflicts lasting ecological damage on fragile river basins.',
    phrase: 'inflicts lasting ecological damage on',
    trap: 'Turkish learners often write “give damage to” through direct L1 transfer, which is unidiomatic in English; “inflict damage on” is the natural Band 9 collocation.',
    drill: {
      prompt: 'Bottom trawling ___ seabed habitats that require centuries to regenerate.',
      options: ['gives serious damage to', 'inflicts lasting ecological damage on', 'makes heavy harm for'],
      right: 1,
      note: 'Never write “give damage”; pair “damage” with “inflict … on” or “cause … to”.',
    },
  },
  {
    id: 'b9-env-2',
    island: 'environment',
    band6: 'Governments must do something quickly to stop climate change getting worse.',
    band9: 'Policymakers must take decisive action to curb greenhouse gas emissions before tipping points are reached.',
    phrase: 'curb greenhouse gas emissions',
    trap: 'Vague expressions like “do something quickly” lack policy precision; pairing “curb” with “greenhouse gas emissions” demonstrates strong Band 9 control.',
    drill: {
      prompt: 'Carbon pricing remains one of the most reliable tools to ___ across heavy industry.',
      options: ['stop bad gases quickly', 'finish climate warming', 'curb greenhouse gas emissions'],
      right: 2,
      note: '“Curb emissions” is a high-frequency Band 9 collocation in IELTS Environment essays.',
    },
  },
  {
    id: 'b9-env-3',
    island: 'environment',
    band6: 'We should stop using coal and oil and start using clean power instead.',
    band9: 'Nations need to accelerate the transition away from fossil fuels towards renewable energy grids.',
    phrase: 'accelerate the transition away from',
    trap: 'Chaining simple verbs (“stop using … and start using”) creates a Band 6 rhythm; nominalising into “accelerate the transition away from” elevates academic style.',
    drill: {
      prompt: 'Public investment in grid-scale batteries can ___ coal-fired electricity generation.',
      options: ['accelerate the transition away from', 'speed up stopping to use', 'make faster leaving of'],
      right: 0,
      note: '“Accelerate the transition away from X towards Y” packs urgency and direction into one formal frame.',
    },
  },
  {
    id: 'b9-env-4',
    island: 'environment',
    band6: 'If we do not protect animals, many species will disappear forever.',
    band9: 'Without coordinated habitat conservation, countless vulnerable species face irreversible biodiversity loss.',
    phrase: 'irreversible biodiversity loss',
    trap: '“Disappear forever” is accurate but elementary; “irreversible biodiversity loss” expresses ecological permanence with examiner-level authority.',
    drill: {
      prompt: 'Rapid deforestation in tropical wetlands threatens coastal ecosystems with ___.',
      options: ['animals going away forever', 'irreversible biodiversity loss', 'nature finishing completely'],
      right: 1,
      note: '“Irreversible” collocates tightly with “loss”, “damage” and “decline” in Band 9 writing.',
    },
  },

  // -------------------- Technology (4) --------------------
  {
    id: 'b9-tech-1',
    island: 'technology',
    band6: 'Young people are very dependent to their phones these days.',
    band9: 'Adolescents have grown increasingly reliant on smartphones for both social interaction and daily navigation.',
    phrase: 'increasingly reliant on',
    trap: 'Turkish learners often write “dependent to” through direct L1 preposition transfer, losing accuracy marks; English requires “reliant on” or “dependent on”.',
    drill: {
      prompt: 'Small retailers have become ___ automated logistics platforms to meet next-day delivery promises.',
      options: ['very dependent to', 'strongly addicted with', 'increasingly reliant on'],
      right: 2,
      note: 'Both “reliant on” and “dependent on” take “on”, never “to”.',
    },
  },
  {
    id: 'b9-tech-2',
    island: 'technology',
    band6: 'Robots will take many people’s jobs in the near future.',
    band9: 'Widespread automation is poised to displace routine clerical and manufacturing roles.',
    phrase: 'poised to displace',
    trap: '“Will take jobs” sounds blunt and over-certain; hedging with “is poised to displace” conveys nuanced academic projection.',
    drill: {
      prompt: 'Generative software tools are ___ repetitive administrative tasks rather than eliminating entire professions.',
      options: ['poised to displace', 'going to steal away', 'making disappear'],
      right: 0,
      note: '“Displace roles” or “displace workers” is the exact economic verb examiners expect.',
    },
  },
  {
    id: 'b9-tech-3',
    island: 'technology',
    band6: 'Tech companies collect too much personal information without asking properly.',
    band9: 'Major technology firms routinely harvest personal data while eroding individual privacy.',
    phrase: 'eroding individual privacy',
    trap: '“Collect too much information” misses the critical precision of Band 9 English, where “harvest data” and “erode privacy” carry exact evaluative weight.',
    drill: {
      prompt: 'Unchecked facial-recognition cameras risk ___ across crowded public spaces.',
      options: ['breaking personal secrets', 'eroding individual privacy', 'taking away private life'],
      right: 1,
      note: '“Erode” collocates naturally with “privacy”, “trust” and “autonomy”.',
    },
  },
  {
    id: 'b9-tech-4',
    island: 'technology',
    band6: 'Some poor families cannot get fast internet, which is unfair for their children.',
    band9: 'Unequal broadband access deepens the digital divide and entrenches educational inequality.',
    phrase: 'deepens the digital divide',
    trap: 'Tacking on casual commentary (“which is unfair”) weakens cohesion; “deepens the digital divide” compresses the socio-economic consequence cleanly.',
    drill: {
      prompt: 'Moving vital public services online without local hubs ___ between older and younger citizens.',
      options: ['makes unfair computer distance', 'grows the internet problem', 'deepens the digital divide'],
      right: 2,
      note: 'Use “deepen”, “widen” or “bridge” with “the digital divide”.',
    },
  },

  // -------------------- Work (4) --------------------
  {
    id: 'b9-wrk-1',
    island: 'work',
    band6: 'Working very long hours makes employees tired and less productive.',
    band9: 'Chronic overwork precipitates employee burnout and undermines sustained productivity.',
    phrase: 'precipitates employee burnout',
    trap: 'Overusing “makes [someone] [adjective]” limits syntactic range; pairing “precipitates” with “employee burnout” demonstrates C2 verb control.',
    drill: {
      prompt: 'A culture of answering work messages at midnight inevitably ___ across high-pressure sectors.',
      options: ['precipitates employee burnout', 'makes workers get very tired', 'gives heavy exhaustion to staff'],
      right: 0,
      note: '“Precipitate” means to trigger an undesirable outcome rapidly and formally.',
    },
  },
  {
    id: 'b9-wrk-2',
    island: 'work',
    band6: 'Working from home helps people balance their job and family life better.',
    band9: 'Hybrid working arrangements foster a healthier work-life balance while boosting staff retention.',
    phrase: 'boosting staff retention',
    trap: 'Repeating the essay prompt’s wording (“balance job and family”) caps lexical variety; adding “boosting staff retention” introduces an employer-side collocation.',
    drill: {
      prompt: 'Flexible hours and transparent progression routes play a vital role in ___.',
      options: ['keeping workers not leaving', 'boosting staff retention', 'holding employees in place'],
      right: 1,
      note: '“Staff retention” is the crisp academic counterpart to “high staff turnover”.',
    },
  },
  {
    id: 'b9-wrk-3',
    island: 'work',
    band6: 'Many young people cannot find a good job even after finishing university.',
    band9: 'A growing share of university leavers face graduate underemployment despite holding formal degrees.',
    phrase: 'face graduate underemployment',
    trap: '“Cannot find a good job” blurs unemployment with working below one’s qualification level; “graduate underemployment” captures the exact labour-market problem.',
    drill: {
      prompt: 'When degree supply outstrips specialist vacancies, thousands of young adults ___.',
      options: ['meet bad work situations', 'fail to catch good salaries', 'face graduate underemployment'],
      right: 2,
      note: 'Examiners reward exact socio-economic terms such as “underemployment” versus “unemployment”.',
    },
  },
  {
    id: 'b9-wrk-4',
    island: 'work',
    band6: 'Workers should keep learning new things so they do not lose their jobs.',
    band9: 'Employees must engage in continuous upskilling to remain competitive amid rapid technological change.',
    phrase: 'continuous upskilling',
    trap: '“Keep learning new things” fits casual speech but feels underpowered in Task 2; “continuous upskilling” distils the idea into modern workplace lexis.',
    drill: {
      prompt: 'Forward-looking employers subsidise ___ rather than laying off mid-career staff whenever systems change.',
      options: ['continuous upskilling', 'always studying fresh things', 'non-stop new job learning'],
      right: 0,
      note: '“Continuous upskilling” and “reskilling” are standout Band 8–9 IELTS Work terms.',
    },
  },

  // -------------------- Health (4) --------------------
  {
    id: 'b9-hlt-1',
    island: 'health',
    band6: 'Sitting all day and eating junk food causes many serious illnesses.',
    band9: 'A sedentary lifestyle combined with ultra-processed diets fuels a surge in chronic illnesses.',
    phrase: 'fuels a surge in chronic illnesses',
    trap: 'Repeating “causes” in every body paragraph flattens style; “fuels a surge in” adds vivid academic causation alongside exact medical terminology.',
    drill: {
      prompt: 'Prolonged urban air pollution ___ respiratory conditions among children and older adults.',
      options: ['makes up many bad sicknesses', 'fuels a surge in chronic illnesses', 'gives rise of heavy diseases'],
      right: 1,
      note: '“Fuel a surge in” is punchy, natural and avoids the preposition slip “give rise of”.',
    },
  },
  {
    id: 'b9-hlt-2',
    island: 'health',
    band6: 'Governments should spend more money on stopping diseases before they start.',
    band9: 'Health ministries ought to prioritise preventive medicine to ease long-term pressure on hospitals.',
    phrase: 'prioritise preventive medicine',
    trap: 'Wordy paraphrases like “stopping diseases before they start” dilute academic focus; “prioritise preventive medicine” conveys the entire policy in three words.',
    drill: {
      prompt: 'Public health budgets achieve far greater long-term savings when they ___ over costly emergency care.',
      options: ['pay for stopping illness first', 'focus into early health', 'prioritise preventive medicine'],
      right: 2,
      note: '“Prioritise” takes a direct object with no preposition (never “prioritise on”).',
    },
  },
  {
    id: 'b9-hlt-3',
    island: 'health',
    band6: 'Too much stress at work is very bad for people’s mental health.',
    band9: 'Sustained occupational stress takes a severe toll on psychological wellbeing.',
    phrase: 'takes a severe toll on',
    trap: '“Is very bad for” is a Band 5–6 placeholder; “takes a severe toll on” is an idiomatic academic expression that upgrades any Health or Society argument.',
    drill: {
      prompt: 'Chronic sleep deprivation ___ both cognitive performance and immune resilience.',
      options: ['takes a severe toll on', 'makes a bad effect to', 'gives strong damage at'],
      right: 0,
      note: '“Take a severe toll on” is widely recognised by IELTS examiners as Band 8–9 idiom.',
    },
  },
  {
    id: 'b9-hlt-4',
    island: 'health',
    band6: 'Not having enough doctors makes patients wait a very long time.',
    band9: 'Acute staffing shortages place an unsustainable burden on public healthcare infrastructure.',
    phrase: 'place an unsustainable burden on',
    trap: 'Saying “makes patients wait a very long time” stays narrow and descriptive; framing systemic strain with “place an unsustainable burden on” deepens analysis.',
    drill: {
      prompt: 'An ageing population will ___ national hospitals unless community clinics are expanded.',
      options: ['give a heavy weight to', 'place an unsustainable burden on', 'make hard pressure for'],
      right: 1,
      note: '“Place an unsustainable burden on” transfers cleanly across Health, Cities and Environment essays.',
    },
  },

  // -------------------- Cities and transport (4) --------------------
  {
    id: 'b9-cit-1',
    island: 'cities',
    band6: 'Building bigger roads cannot really solve the traffic jam problem.',
    band9: 'Expanding urban motorways rarely alleviates chronic traffic congestion in the long run.',
    phrase: 'alleviates chronic traffic congestion',
    trap: '“Traffic jam problem” is redundant (“jam” already signals a problem); “alleviates chronic traffic congestion” uses exact urban-planning collocation.',
    drill: {
      prompt: 'Peak-hour congestion pricing ___ while generating steady revenue for cleaner bus fleets.',
      options: ['finishes the traffic jam issue', 'cures car crowding', 'alleviates chronic traffic congestion'],
      right: 2,
      note: '“Alleviate congestion” is the gold-standard Band 9 collocation for transport essays.',
    },
  },
  {
    id: 'b9-cit-2',
    island: 'cities',
    band6: 'Cities are growing too fast into the countryside and destroying farms.',
    band9: 'Unchecked urban sprawl encroaches upon fertile farmland and strains municipal utilities.',
    phrase: 'unchecked urban sprawl',
    trap: 'Calling expansion “growing too fast” misses both the geographical term “unchecked urban sprawl” and the formal verb “encroach upon”.',
    drill: {
      prompt: 'Strict green-belt zoning was introduced to halt ___ around rapidly expanding capitals.',
      options: ['unchecked urban sprawl', 'too fast city spreading', 'uncontrolled town enlarging'],
      right: 0,
      note: '“Unchecked urban sprawl” and “encroach upon” are hallmark Band 9 Cities phrases.',
    },
  },
  {
    id: 'b9-cit-3',
    island: 'cities',
    band6: 'House prices are so high that normal workers cannot live in the city centre.',
    band9: 'Soaring property prices are pricing essential workers out of central neighbourhoods.',
    phrase: 'pricing essential workers out of',
    trap: '“Cannot live in” omits the economic mechanism; the phrasal verb “price [someone] out of [an area]” demonstrates idiomatic C2 control.',
    drill: {
      prompt: 'Speculative luxury towers are gradually ___ historic working-class districts.',
      options: ['pushing costly rents to', 'pricing essential workers out of', 'making normal staff unable for'],
      right: 1,
      note: '“Price someone out of a neighbourhood” is authentic, high-scoring British English.',
    },
  },
  {
    id: 'b9-cit-4',
    island: 'cities',
    band6: 'Cities should have more parks and bike paths so people can live more comfortably.',
    band9: 'Investing in green corridors and cycling networks markedly enhances urban liveability.',
    phrase: 'enhances urban liveability',
    trap: '“Live more comfortably” feels personal and informal; “enhances urban liveability” hits the impersonal academic register expected in IELTS Task 2.',
    drill: {
      prompt: 'Turning congested riverside highways into shaded promenades significantly ___.',
      options: ['makes city life more comfy', 'gives better living feeling', 'enhances urban liveability'],
      right: 2,
      note: '“Urban liveability” neatly covers air quality, walkability, green space and safety.',
    },
  },

  // -------------------- Travel and tourism (4) --------------------
  {
    id: 'b9-trv-1',
    island: 'travel',
    band6: 'Too many tourists are damaging historic towns and making life hard for locals.',
    band9: 'Unregulated mass tourism erodes the cultural fabric of historic cities and alienates residents.',
    phrase: 'erodes the cultural fabric',
    trap: '“Damaging towns and making life hard” remains general; “erodes the cultural fabric” captures both social and heritage impact with crisp precision.',
    drill: {
      prompt: 'Replacing family bakeries with identical souvenir chains steadily ___ of old port towns.',
      options: ['erodes the cultural fabric', 'spoils the local mood', 'breaks down tradition style'],
      right: 0,
      note: '“Cultural fabric” pairs powerfully with verbs such as “erode”, “preserve” or “enrich”.',
    },
  },
  {
    id: 'b9-trv-2',
    island: 'travel',
    band6: 'Money from tourists can help poor areas build roads and create jobs.',
    band9: 'Well-managed visitor revenues can stimulate local economies and fund vital civic infrastructure.',
    phrase: 'stimulate local economies',
    trap: '“Help poor areas” can sound informal or imprecise; “stimulate local economies” uses clean economic collocation valued across Task 2 topics.',
    drill: {
      prompt: 'Community-owned guesthouses ensure that eco-tourism can ___ without displacing smallholders.',
      options: ['give money help to areas', 'stimulate local economies', 'grow up regional markets'],
      right: 1,
      note: '“Stimulate” collocates strongly with “economies”, “investment” and “regional growth”.',
    },
  },
  {
    id: 'b9-trv-3',
    island: 'travel',
    band6: 'Travelling to other countries helps people understand different cultures better.',
    band9: 'Meaningful international travel fosters cross-cultural empathy and challenges entrenched stereotypes.',
    phrase: 'fosters cross-cultural empathy',
    trap: '“Understand different cultures better” is one of the most overused clichés in IELTS Travel essays; “fosters cross-cultural empathy” refreshes the point at Band 9.',
    drill: {
      prompt: 'Student exchange programmes are prized because daily immersion ___ far more deeply than guidebooks.',
      options: ['makes good culture understanding', 'gives friendly international mind', 'fosters cross-cultural empathy'],
      right: 2,
      note: '“Foster” + abstract noun (“empathy”, “trust”, “dialogue”) is an examiner favourite.',
    },
  },
  {
    id: 'b9-trv-4',
    island: 'travel',
    band6: 'Cheap flights make people fly too much, which hurts the environment.',
    band9: 'Budget aviation has fuelled a surge in short-haul flights, carrying a steep environmental cost.',
    phrase: 'carrying a steep environmental cost',
    trap: '“Hurts the environment” sounds conversational; “carrying a steep environmental cost” expresses the trade-off with polished academic balance.',
    drill: {
      prompt: 'Weekend city breaks may appear inexpensive at checkout while quietly ___.',
      options: ['carrying a steep environmental cost', 'hurting the nature strongly', 'making big climate price'],
      right: 0,
      note: '“Carry a steep [environmental or social] cost” weighs benefits against drawbacks smoothly.',
    },
  },

  // -------------------- Media (4) --------------------
  {
    id: 'b9-med-1',
    island: 'media',
    band6: 'Social media spreads false news very fast and confuses ordinary people.',
    band9: 'Algorithmic feeds accelerate the spread of misinformation and undermine public trust in verified reporting.',
    phrase: 'accelerate the spread of misinformation',
    trap: '“False news” mirrors a direct L1 word-for-word translation; academic English uses uncountable “misinformation” paired with formal verbs like “accelerate”.',
    drill: {
      prompt: 'Rewarding outrage with wider reach tends to ___ during closely contested elections.',
      options: ['push fake newses fast', 'accelerate the spread of misinformation', 'make wrong stories go speedy'],
      right: 1,
      note: 'Remember “misinformation” and “news” are uncountable — never add a plural “-s”.',
    },
  },
  {
    id: 'b9-med-2',
    island: 'media',
    band6: 'People only read opinions they already agree with on the internet.',
    band9: 'Personalised news feeds trap citizens inside ideological echo chambers that deepen polarisation.',
    phrase: 'ideological echo chambers',
    trap: 'Describing this habit with basic clauses misses the domain-specific Band 9 metaphor “ideological echo chambers”.',
    drill: {
      prompt: 'When recommendation engines hide dissenting views, online platforms swiftly harden into ___.',
      options: ['same-opinion internet rooms', 'closed agreement boxes', 'ideological echo chambers'],
      right: 2,
      note: '“Echo chambers” and “deepen polarisation” are top-band Media and Society lexis.',
    },
  },
  {
    id: 'b9-med-3',
    island: 'media',
    band6: 'News websites often write shocking titles just to make people click.',
    band9: 'Commercial outlets frequently resort to sensationalist headlines to maximise advertising clicks.',
    phrase: 'resort to sensationalist headlines',
    trap: '“Shocking titles” confuses “title” with newspaper “headline” and misses the evaluative verb “resort to”.',
    drill: {
      prompt: 'Facing shrinking print subscriptions, some tabloids ___ rather than funding investigative journalism.',
      options: ['resort to sensationalist headlines', 'make shocking news titles', 'use loud story names'],
      right: 0,
      note: '“Resort to” signals reluctant or regrettable reliance on a low-quality tactic.',
    },
  },
  {
    id: 'b9-med-4',
    island: 'media',
    band6: 'Students should learn how to check if an online article is true or not.',
    band9: 'Secondary curricula should cultivate critical media literacy so young readers can scrutinise online sources.',
    phrase: 'cultivate critical media literacy',
    trap: '“Check if it is true or not” sounds spoken and informal; “cultivate critical media literacy” and “scrutinise sources” deliver unmistakable Band 9 control.',
    drill: {
      prompt: 'Fact-checking workshops in secondary schools help ___ before teenagers enter university or the electorate.',
      options: ['teach checking true news', 'cultivate critical media literacy', 'grow online reading truth'],
      right: 1,
      note: '“Cultivate” collocates effortlessly with habits, curiosity and “critical media literacy”.',
    },
  },
];

export function upgradesForIsland(islandId) {
  if (!islandId || islandId === 'all') return [...BAND9_UPGRADES];
  return BAND9_UPGRADES.filter(u => u.island === islandId);
}

export function pickCodexQuiz(islandId, count = 4, rnd = Math.random) {
  const pool = upgradesForIsland(islandId);
  const limit = Math.max(0, Math.min(pool.length, Math.floor(Number(count) || 0)));
  if (!limit) return [];
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, limit);
}
