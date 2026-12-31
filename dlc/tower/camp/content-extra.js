// Examiner-grade offline IELTS Writing Task 2 Cohesion Masterclass bank:
// 40 original Band 6 -> Band 9 cohesion upgrade drills across 5 thematic chapters.

export const COHESION_CATEGORIES = [
  {
    id: 'concession',
    name: 'Concession & Contrast',
    band: 'Band 6.0 → 8.5',
    tip: 'Replace mechanical “However” openers and “Although … but” errors with embedded concession and crisp prepositional contrast.',
  },
  {
    id: 'consequence',
    name: 'Cause & Consequence',
    band: 'Band 6.0 → 8.5',
    tip: 'Move beyond repetitive “So” and “Because of” by deploying participial results, “thereby”, and precise causal verbs.',
  },
  {
    id: 'synthesis',
    name: 'Comparison & Synthesis',
    band: 'Band 6.5 → 9.0',
    tip: 'Weave opposing arguments inside a single balanced sentence with “whereas”, “by the same token”, and “on balance”.',
  },
  {
    id: 'hedging',
    name: 'Hedging & Reference',
    band: 'Band 7.0 → 9.0',
    tip: 'Eliminate vague “This” openers and sweeping claims by pairing summary nouns (“such disparities”) with calibrated hedges.',
  },
  {
    id: 'inversion',
    name: 'Academic Inversion & Emphasis',
    band: 'Band 7.5 → 9.0',
    tip: 'Use negative inversion, cleft framing, and formal inverted conditionals sparingly to spotlight decisive Band 9 arguments.',
  },
];

export const COHESION_MASTERCLASS = [
  // ==================== 1. CONCESSION & CONTRAST (8) ====================
  {
    id: 'cm-con-1',
    category: 'concession',
    band6: 'Remote work saves commuting time, however it can make junior employees feel isolated.',
    band9: 'Remote work saves substantial commuting time, albeit at the risk of leaving junior employees professionally isolated.',
    linker: 'Albeit',
    why: 'Using “albeit” condenses a wordy concessive clause into a sleek prepositional qualifier and eliminates the Band 6 comma splice.',
    drill: {
      prompt: 'Municipal bike-sharing schemes curb short car journeys, ________ with limited impact during severe winter months.',
      options: ['although', 'albeit', 'however'],
      right: 1,
      explain: '“Albeit” introduces a verbless concessive phrase (“with limited impact”), whereas “although” expects a full clause and “however” creates a comma splice.',
    },
  },
  {
    id: 'cm-con-2',
    category: 'concession',
    band6: 'Despite of the huge construction budget, the new rail line reduced regional traffic jams.',
    band9: 'Notwithstanding its substantial capital outlay, the new rail corridor markedly eased regional congestion.',
    linker: 'Notwithstanding',
    why: 'Replacing the ungrammatical “Despite of” with formal “Notwithstanding + noun phrase” signals Band 9 lexical and grammatical control.',
    drill: {
      prompt: '________ stringent privacy legislation, data brokers still harvest behavioural profiles across mobile applications.',
      options: ['Notwithstanding', 'Despite of', 'Although'],
      right: 0,
      explain: '“Notwithstanding” functions as a formal concessive preposition before a noun phrase, whereas “Despite of” is ungrammatical and “Although” takes a clause.',
    },
  },
  {
    id: 'cm-con-3',
    category: 'concession',
    band6: 'Solar panels have become far cheaper, nevertheless many countries still burn coal during peak evening hours.',
    band9: 'Solar installations have fallen sharply in price; nevertheless, many national grids still rely on fossil fuels during evening peaks.',
    linker: '; nevertheless,',
    why: 'Joining two independent clauses with “; nevertheless,” repairs the comma splice and frames unexpected persistence cleanly.',
    drill: {
      prompt: 'Early literacy software engages reluctant readers ________ it cannot replace sustained dialogue with a skilled teacher.',
      options: [', however,', '; although,', '; nevertheless,'],
      right: 2,
      explain: 'A semicolon followed by “nevertheless,” joins two independent clauses accurately, avoiding both the comma splice and faulty punctuation with “although”.',
    },
  },
  {
    id: 'cm-con-4',
    category: 'concession',
    band6: 'Although university tuition is free in some nations, but graduates still face fierce competition for entry-level jobs.',
    band9: 'While tuition-free higher education widens initial access, graduates still confront intense competition for entry-level positions.',
    linker: 'While … (no “but”)',
    why: 'Dropping the redundant “but” after a subordinating conjunction removes a textbook Band 6 structural error and sharpens flow.',
    drill: {
      prompt: 'While congestion charges deter non-essential driving, ________.',
      options: [
        'suburban commuters still require affordable rail alternatives',
        'but suburban commuters still require affordable rail alternatives',
        'however suburban commuters require affordable rail alternatives',
      ],
      right: 0,
      explain: 'Once “While” subordinates the opening clause, the main clause must begin directly with its subject rather than adding a redundant “but” or “however”.',
    },
  },
  {
    id: 'cm-con-5',
    category: 'concession',
    band6: 'Even though governments want to protect historic districts, they must also build affordable flats for young families.',
    band9: 'Much as policymakers wish to preserve historic architecture, they cannot ignore the acute shortage of affordable urban housing.',
    linker: 'Much as',
    why: 'Opening with “Much as” acknowledges the conceded priority with nuance before pivoting cleanly to the decisive counter-claim.',
    drill: {
      prompt: '________ conservationists advocate strict logging bans, rural communities often depend on certified forestry for livelihoods.',
      options: ['Despite', 'Much as', 'Regardless of'],
      right: 1,
      explain: '“Much as” is a formal concessive conjunction taking a finite clause (“conservationists advocate…”), whereas “Despite” and “Regardless of” take noun phrases.',
    },
  },
  {
    id: 'cm-con-6',
    category: 'concession',
    band6: 'It is true that sugary drink taxes are unpopular. On the other hand, they lower hospital admissions over time.',
    band9: 'Admittedly, excise duties on sugary beverages provoke public resistance; yet, over a decade, they measurably curb diet-related admissions.',
    linker: 'Admittedly … yet',
    why: 'Pairing “Admittedly” with a concise “yet” counter-pivot embeds concession organically rather than announcing both sides mechanically.',
    drill: {
      prompt: '________, expanding airport runways stimulates short-term trade; yet the added emissions undermine national climate targets.',
      options: ['Consequently', 'Namely', 'Admittedly'],
      right: 2,
      explain: '“Admittedly” concedes a legitimate opposing point up front so the following “yet” clause can outweigh it persuasively.',
    },
  },
  {
    id: 'cm-con-7',
    category: 'concession',
    band6: 'No matter what their family income is, every child should receive the same quality of primary schooling.',
    band9: 'Irrespective of household income, every child warrants access to well-resourced primary schooling.',
    linker: 'Irrespective of',
    why: 'Condensing a wordy “No matter what” clause into “Irrespective of + noun phrase” elevates register and tightens sentence rhythm.',
    drill: {
      prompt: '________ geographic remoteness, rural patients deserve diagnostic standards comparable to those in metropolitan hospitals.',
      options: ['Irrespective of', 'Although', 'Even if'],
      right: 0,
      explain: '“Irrespective of” governs the noun phrase “geographic remoteness”, whereas “Although” and “Even if” both require a subject and finite verb.',
    },
  },
  {
    id: 'cm-con-8',
    category: 'concession',
    band6: 'Even with all the money spent on classroom tablets, student reading scores did not improve very much.',
    band9: 'For all the capital poured into classroom tablets, standardised reading attainment barely shifted.',
    linker: 'For all',
    why: 'Idiomatic academic “For all + noun phrase” delivers high-impact concession in two words instead of a clunky conversational opener.',
    drill: {
      prompt: '________ its celebrated cost efficiency, just-in-time manufacturing proved deeply vulnerable to port disruptions.',
      options: ['Because of', 'For all', 'Whereas'],
      right: 1,
      explain: '“For all + noun phrase” carries the concessive meaning “despite all of”, matching the sharp contrast between efficiency and vulnerability.',
    },
  },

  // ==================== 2. CAUSE & CONSEQUENCE (8) ====================
  {
    id: 'cm-cau-1',
    category: 'consequence',
    band6: 'Cities planted thousands of street trees. So the summer pavement temperature went down a lot.',
    band9: 'Municipalities expanded urban tree canopies, thereby lowering peak summer pavement temperatures significantly.',
    linker: ', thereby + V-ing',
    why: 'Replacing a conversational “So” sentence starter with “, thereby + V-ing” binds cause and mechanism into one cohesive Band 9 clause.',
    drill: {
      prompt: 'Governments subsidised electric heat pumps for older homes, ________ household reliance on imported gas.',
      options: ['thereby reduced', 'so reducing', 'thereby reducing'],
      right: 2,
      explain: '“, thereby + present participle” attaches a direct outcome cleanly to the main clause; finite “reduced” creates a comma splice.',
    },
  },
  {
    id: 'cm-cau-2',
    category: 'consequence',
    band6: 'Because of housing prices are rising fast, young teachers cannot live near inner-city schools.',
    band9: 'Owing to escalating urban property prices, early-career teachers are increasingly priced out of inner-city districts.',
    linker: 'Owing to',
    why: 'Nominalising the cause after “Owing to” repairs the ungrammatical “Because of + clause” structure and sharpens formal tone.',
    drill: {
      prompt: '________ chronic underinvestment in coastal flood defences, low-lying towns suffered severe infrastructure damage.',
      options: ['Owing to', 'Because', 'Since'],
      right: 0,
      explain: '“Owing to” is a formal causal preposition taking the noun phrase “chronic underinvestment”, whereas “Because” and “Since” require finite clauses.',
    },
  },
  {
    id: 'cm-cau-3',
    category: 'consequence',
    band6: 'Factories released untreated waste into the river, therefore local fisheries collapsed within five years.',
    band9: 'Factories discharged untreated effluent into the estuary; consequently, local fisheries collapsed within half a decade.',
    linker: '; consequently,',
    why: 'Correcting the comma splice with “; consequently,” establishes an unambiguous, examiner-ready causal transition between clauses.',
    drill: {
      prompt: 'Antibiotics were routinely added to commercial livestock feed; ________, drug-resistant pathogens spread into community hospitals.',
      options: ['however', 'consequently', 'meanwhile'],
      right: 1,
      explain: 'Drug-resistant pathogens are the direct causal outcome of routine antibiotic overuse, requiring “consequently” rather than contrast or simultaneity.',
    },
  },
  {
    id: 'cm-cau-4',
    category: 'consequence',
    band6: 'Long working hours cause burnout. And this makes experienced nurses quit their jobs more often.',
    band9: 'Chronic overwork triggers widespread burnout, which, in turn, accelerates staff turnover across public hospitals.',
    linker: 'which, in turn,',
    why: 'Using “which, in turn,” builds a seamless multi-step causal chain without beginning a new sentence with “And this”.',
    drill: {
      prompt: 'Prolonged drought shrinks regional grain harvests, which, ________, inflates staple food prices for low-income households.',
      options: ['in contrast', 'for instance', 'in turn'],
      right: 2,
      explain: '“In turn” marks the next sequential link in a causal chain running from drought to harvests to household food prices.',
    },
  },
  {
    id: 'cm-cau-5',
    category: 'consequence',
    band6: 'Because people live much longer today, pension systems must change their retirement rules.',
    band9: 'Given that life expectancy has risen steadily for half a century, state pension frameworks require structural reform.',
    linker: 'Given that',
    why: '“Given that” frames a well-established factual premise with greater analytical authority than overused “Because”.',
    drill: {
      prompt: '________ urban populations are projected to double across several developing regions, transit corridors must be planned decades ahead.',
      options: ['Given that', 'Due to', 'Despite'],
      right: 0,
      explain: '“Given that” introduces a full finite premise clause (“urban populations are projected…”), whereas “Due to” and “Despite” govern noun phrases.',
    },
  },
  {
    id: 'cm-cau-6',
    category: 'consequence',
    band6: 'Youth unemployment happens because of skills do not match what modern employers need.',
    band9: 'Persistent youth unemployment is largely attributable to a widening mismatch between university curricula and labour-market demand.',
    linker: 'Attributable to',
    why: 'Replacing clumsy “happens because of + clause” with “is largely attributable to + noun phrase” upgrades both syntax and lexical precision.',
    drill: {
      prompt: 'Much of the decline in wild pollinator diversity is ________ intensive pesticide application and habitat fragmentation.',
      options: ['consequently', 'attributable to', 'resulting'],
      right: 1,
      explain: '“Be attributable to + noun phrase” accurately links an observed trend back to its underlying causes.',
    },
  },
  {
    id: 'cm-cau-7',
    category: 'consequence',
    band6: 'Purely online degrees have no lab classes. So they are not suitable for training future surgeons.',
    band9: 'Fully remote curricula cannot replicate hands-on clinical practice; hence, they remain unsuitable for surgical training.',
    linker: '; hence,',
    why: 'Using “; hence,” distils a tight logical deduction in formal prose, replacing the repetitive conversational linker “So”.',
    drill: {
      prompt: 'Microplastics resist biological breakdown for centuries; ________, upstream production limits are far more effective than coastal clean-ups.',
      options: ['whereas', 'nevertheless', 'hence'],
      right: 2,
      explain: '“Hence” introduces the logical policy conclusion deduced directly from the persistence of microplastics.',
    },
  },
  {
    id: 'cm-cau-8',
    category: 'consequence',
    band6: 'The city started a new policy and because of it drivers pay higher fees during rush hour.',
    band9: 'The municipality introduced a dynamic pricing framework whereby motorists incur higher tolls during peak congestion.',
    linker: 'Whereby',
    why: 'Relative adverb “whereby” connects a policy mechanism directly to its operation, removing loose “and because of it” chaining.',
    drill: {
      prompt: 'Several Nordic universities run an apprenticeship track ________ trainees alternate between lecture halls and engineering firms.',
      options: ['whereby', 'therefore', 'moreover'],
      right: 0,
      explain: '“Whereby” (“by means of which”) seamlessly connects an institutional system to the clause explaining how it operates.',
    },
  },

  // ==================== 3. COMPARISON & SYNTHESIS (8) ====================
  {
    id: 'cm-syn-1',
    category: 'synthesis',
    band6: 'Traditional newspapers check facts carefully. On the other hand, social media posts spread rumours very fast.',
    band9: 'Whereas legacy newsrooms rely on editorial verification, algorithmic feeds frequently amplify unverified claims within minutes.',
    linker: 'Whereas',
    why: 'Subordinating the first perspective with “Whereas” synthesises both halves into one incisive contrastive sentence.',
    drill: {
      prompt: '________ wind generation fluctuates with atmospheric conditions, geothermal plants supply steady baseload electricity year-round.',
      options: ['However', 'Whereas', 'Furthermore'],
      right: 1,
      explain: '“Whereas” opens a subordinate clause to create a direct point-by-point contrast within a single sentence.',
    },
  },
  {
    id: 'cm-syn-2',
    category: 'synthesis',
    band6: 'Unregulated monopolies hurt buyers with high prices. Also, giant single employers can hurt workers with low wages.',
    band9: 'Unregulated monopolies harm consumers through inflated prices; by the same token, dominant employers can suppress regional wages.',
    linker: 'By the same token',
    why: '“By the same token” signals symmetrical logical reasoning under the same principle, far exceeding generic “Also”.',
    drill: {
      prompt: 'Overly rigid curricula can stifle student curiosity; ________, excessive administrative auditing often discourages teachers from innovating.',
      options: ['on the contrary', 'for instance', 'by the same token'],
      right: 2,
      explain: 'Both clauses illustrate the exact same underlying principle (rigid oversight stifling creativity), calling for “by the same token”.',
    },
  },
  {
    id: 'cm-syn-3',
    category: 'synthesis',
    band6: 'Strict zoning laws keep neighbourhoods quiet. On the opposite side, they stop new affordable homes from being built.',
    band9: 'Restrictive zoning preserves neighbourhood tranquillity; conversely, it can severely constrain the supply of affordable housing.',
    linker: 'Conversely',
    why: 'Replacing non-idiomatic “On the opposite side” with “; conversely,” captures opposing policy trade-offs cleanly.',
    drill: {
      prompt: 'Generous parental leave boosts workforce retention among mothers; ________, inadequate childcare subsidies often push skilled workers out of full-time roles.',
      options: ['conversely', 'moreover', 'subsequently'],
      right: 0,
      explain: '“Conversely” signals an inverse outcome produced by the opposite policy environment.',
    },
  },
  {
    id: 'cm-syn-4',
    category: 'synthesis',
    band6: 'Carbon taxes are useful. And together with green public transit, they work much better.',
    band9: 'Carbon pricing achieves its deepest emissions cuts when deployed in tandem with reliable public transit.',
    linker: 'In tandem with',
    why: 'Embedding “in tandem with” fuses two complementary policies into a cohesive, high-scoring synthesis statement.',
    drill: {
      prompt: 'Digital literacy lessons prove most effective when delivered ________ parental guidance on healthy screen habits.',
      options: ['as opposed to', 'in tandem with', 'contrary to'],
      right: 1,
      explain: '“In tandem with” expresses coordinated synergy between two complementary measures rather than opposition.',
    },
  },
  {
    id: 'cm-syn-5',
    category: 'synthesis',
    band6: 'Governments should not just punish factories with fines. Instead, they should fund clean manufacturing technology.',
    band9: 'Rather than relying solely on punitive fines, policymakers should co-finance low-carbon industrial retrofits.',
    linker: 'Rather than',
    why: 'Fronting “Rather than + V-ing” merges rejection and constructive recommendation into one authoritative sentence.',
    drill: {
      prompt: '________ banning generative software outright, universities should redesign assessments to test live analytical reasoning.',
      options: ['Instead', 'On the contrary', 'Rather than'],
      right: 2,
      explain: '“Rather than” directly governs the gerund phrase “banning…”, whereas “Instead” requires “of” and “On the contrary” cannot take a gerund.',
    },
  },
  {
    id: 'cm-syn-6',
    category: 'synthesis',
    band6: 'Physical exercise keeps the body healthy. In the same way, lifelong learning keeps the brain sharp.',
    band9: 'Just as regular physical activity preserves cardiovascular resilience, so too does lifelong study sustain cognitive agility.',
    linker: 'Just as … so too',
    why: 'Correlative “Just as …, so too …” constructs an elevated parallel analogy far above mechanical “In the same way”.',
    drill: {
      prompt: 'Just as transparent accounting underpins investor trust, ________ peer review safeguards the credibility of scientific research.',
      options: ['so too does', 'however', 'otherwise'],
      right: 0,
      explain: '“Just as …” pairs naturally with inverted “so too does” to complete a balanced Band 9 parallel analogy.',
    },
  },
  {
    id: 'cm-syn-7',
    category: 'synthesis',
    band6: 'Vocational courses teach practical job skills, not like theoretical degrees that mostly focus on textbooks.',
    band9: 'Vocational programmes prioritise applied workplace competencies, as opposed to purely theoretical degrees centred on abstract research.',
    linker: 'As opposed to',
    why: 'Substituting informal “not like” with “as opposed to” sharpens nominal contrast while maintaining academic precision.',
    drill: {
      prompt: 'Preventative clinics focus on early lifestyle intervention, ________ emergency wards that treat acute crises after they escalate.',
      options: ['as well as', 'as opposed to', 'in addition to'],
      right: 1,
      explain: '“As opposed to” sets two noun phrases in direct functional contrast rather than adding them together.',
    },
  },
  {
    id: 'cm-syn-8',
    category: 'synthesis',
    band6: 'Both sides have good points, so in the end I think rail funding is better than building wider highways.',
    band9: 'On balance, while highway expansion offers temporary relief, sustained investment in rail delivers superior long-term urban mobility.',
    linker: 'On balance',
    why: 'Replacing casual “in the end I think” with “On balance, while …” provides an authoritative evaluative synthesis for conclusions.',
    drill: {
      prompt: '________, although remote learning lowers geographic barriers, hybrid instruction yields the strongest academic outcomes for adolescents.',
      options: ['For instance', 'Subsequently', 'On balance'],
      right: 2,
      explain: '“On balance” signals a weighed judgement synthesising competing perspectives into a clear overall conclusion.',
    },
  },

  // ==================== 4. HEDGING & REFERENCE (8) ====================
  {
    id: 'cm-hed-1',
    category: 'hedging',
    band6: 'Wealthier districts collect more local tax and hire more specialist teachers. This makes the gap between schools worse.',
    band9: 'Affluent municipalities raise higher local revenues and attract specialist educators; such structural disparities inevitably widen attainment gaps.',
    linker: 'Such + summary noun',
    why: 'Replacing a bare “This” opener with “such + summary noun” anchors backward reference and boosts Lexical Resource simultaneously.',
    drill: {
      prompt: 'Automated recruitment tools can inherit historical hiring prejudices. ________ can quietly exclude qualified candidates unless audited.',
      options: ['Such algorithmic biases', 'This', 'Those things'],
      right: 0,
      explain: 'A specific demonstrative summary noun (“Such algorithmic biases”) clarifies exact reference far better than bare “This” or informal “Those things”.',
    },
  },
  {
    id: 'cm-hed-2',
    category: 'hedging',
    band6: 'Cities can build underground metros or bus rapid transit. Underground metros cost more, while bus rapid transit is faster to build.',
    band9: 'Planners often weigh underground metros against bus rapid transit: the former demands heavier capital outlay, whereas the latter can be deployed far more swiftly.',
    linker: 'The former … the latter',
    why: 'Using “the former … the latter” removes heavy noun repetition while keeping dual reference crisp and unmistakable.',
    drill: {
      prompt: 'Urban planners debate high-density flats versus suburban estates; ________ reduce per-capita commuting emissions, whereas the latter consume far more arable land.',
      options: ['the second', 'the former', 'they both'],
      right: 1,
      explain: '“The former” cleanly refers back to the first option (“high-density flats”) and balances “the latter” in the contrasting clause.',
    },
  },
  {
    id: 'cm-hed-3',
    category: 'hedging',
    band6: 'Every traffic problem in big cities is completely caused by lazy commuters who refuse to walk.',
    band9: 'Urban congestion is, to a large extent, driven by inadequate suburban transit links rather than mere commuter preference.',
    linker: 'To a large extent',
    why: 'Calibrated hedging (“to a large extent”) replaces Band 6 overgeneralisation (“Every … completely”) with defensible academic nuance.',
    drill: {
      prompt: 'Rising housing costs in capital cities are, ________, attributable to decades of underbuilding rather than short-term speculation alone.',
      options: ['always completely', 'for example', 'to a large extent'],
      right: 2,
      explain: '“To a large extent” qualifies a complex socioeconomic claim accurately without making an indefensible absolute assertion.',
    },
  },
  {
    id: 'cm-hed-4',
    category: 'hedging',
    band6: 'More young adults now delay buying homes until their late thirties. It has changed how banks design mortgages.',
    band9: 'Younger cohorts increasingly defer homeownership until their late thirties; this demographic shift has compelled lenders to redesign mortgage products.',
    linker: 'This demographic shift',
    why: 'Replacing an ambiguous pronoun “It” with a precise encapsulating noun phrase binds the consequence cleanly to the whole preceding trend.',
    drill: {
      prompt: 'Consumers increasingly prefer repairing durable appliances over replacing them. ________ has encouraged manufacturers to offer modular spare parts.',
      options: ['This shift in consumption', 'It', 'However'],
      right: 0,
      explain: 'Anaphoric “This shift in consumption” encapsulates the entire preceding sentence with far greater clarity than bare “It”.',
    },
  },
  {
    id: 'cm-hed-5',
    category: 'hedging',
    band6: 'People who study two languages early often switch tasks easily, and people who only speak one language may find it harder.',
    band9: 'Children raised bilingually often excel at cognitive task-switching, whereas those who acquire only one language may display less mental flexibility.',
    linker: 'Those who',
    why: 'Pronominal reference “those who” avoids repeating “people who” and creates tighter parallel cohesion across clauses.',
    drill: {
      prompt: 'Employees with predictable schedules report lower burnout rates than ________ face last-minute shift changes each week.',
      options: ['them who', 'those who', 'which'],
      right: 1,
      explain: '“Those who” is the standard formal pronominal reference avoiding awkward repetition of “employees”.',
    },
  },
  {
    id: 'cm-hed-6',
    category: 'hedging',
    band6: 'Preventative health programmes save public money. About this topic, school nutrition standards are very helpful.',
    band9: 'Preventative healthcare markedly reduces public expenditure. In this regard, mandatory school nutrition standards represent a high-return intervention.',
    linker: 'In this regard',
    why: '“In this regard” ties a specific supporting point smoothly back to the topic sentence, replacing informal “About this topic”.',
    drill: {
      prompt: 'Public trust depends on transparent environmental reporting. ________, independent third-party audits play an indispensable role.',
      options: ['By contrast', 'Otherwise', 'In this regard'],
      right: 2,
      explain: '“In this regard” connects a specific institutional mechanism directly back to the theme established in the preceding sentence.',
    },
  },
  {
    id: 'cm-hed-7',
    category: 'hedging',
    band6: 'Nuclear power will definitely solve climate change if governments never make any safety mistakes.',
    band9: 'Nuclear energy can play a substantial decarbonisation role, provided that stringent safety oversight and waste frameworks are maintained.',
    linker: 'Provided that',
    why: 'Combining modal hedging (“can”) with conditional “provided that” expresses a realistic, balanced IELTS policy claim.',
    drill: {
      prompt: 'Autonomous shuttles can expand rural mobility, ________ clear liability standards and winter sensor reliability are rigorously verified.',
      options: ['provided that', 'despite', 'consequently'],
      right: 0,
      explain: '“Provided that” introduces the essential condition qualifying the hedged modal claim (“can expand”).',
    },
  },
  {
    id: 'cm-hed-8',
    category: 'hedging',
    band6: 'The carbon footprint of air freight is much higher than the carbon footprint of maritime shipping.',
    band9: 'The per-tonne carbon intensity of air freight vastly exceeds that of maritime shipping.',
    linker: 'That of',
    why: 'Demonstrative reference “that of” eliminates repetitive noun phrasing while preserving exact grammatical parallelism.',
    drill: {
      prompt: 'In many coastal cities, the annual cost of flood recovery now rivals ________ preventative seawall maintenance.',
      options: ['those of', 'that of', 'what of'],
      right: 1,
      explain: 'Singular “that of” cleanly substitutes for the singular head noun “the annual cost of”, avoiding clumsy repetition.',
    },
  },

  // ==================== 5. ACADEMIC INVERSION & EMPHASIS (8) ====================
  {
    id: 'cm-inv-1',
    category: 'inversion',
    band6: 'Urban parks make the air cleaner, and they also improve residents’ mental wellbeing.',
    band9: 'Not only do urban parks filter airborne particulates, but they also deliver measurable gains in mental wellbeing.',
    linker: 'Not only do … but',
    why: 'Fronting “Not only” with subject-auxiliary inversion turns a plain compound sentence into an authoritative Band 9 topic sentence.',
    drill: {
      prompt: '________ chronic sleep deprivation impair memory consolidation, but it also elevates cardiovascular risk.',
      options: ['Not only', 'Not only is', 'Not only does'],
      right: 2,
      explain: 'Fronted “Not only” triggers subject-auxiliary inversion before the base verb “impair”, requiring “Not only does”.',
    },
  },
  {
    id: 'cm-inv-2',
    category: 'inversion',
    band6: 'Countries can stop marine plastic pollution only if they redesign packaging from the very start.',
    band9: 'Only by redesigning packaging at the source can nations stem the flow of marine plastic waste.',
    linker: 'Only by + V-ing + Aux + S',
    why: 'Fronting “Only by + V-ing” with main-clause inversion places emphatic rhetorical weight on the decisive policy lever.',
    drill: {
      prompt: 'Only by investing in teacher mentorship ________ retain experienced educators in underserved regions.',
      options: ['can school districts', 'school districts can', 'do school districts can'],
      right: 0,
      explain: 'When a restrictive “Only by…” phrase opens a sentence, the main clause must invert the modal auxiliary before the subject (“can school districts”).',
    },
  },
  {
    id: 'cm-inv-3',
    category: 'inversion',
    band6: 'Governments have rarely faced two huge shifts like demographic ageing and automation at the same time.',
    band9: 'Seldom have policymakers confronted two structural transformations as simultaneous as demographic ageing and workplace automation.',
    linker: 'Seldom have',
    why: 'Fronted negative adverb “Seldom have…” lends resonant academic emphasis ideally suited to an introduction or concluding claim.',
    drill: {
      prompt: 'Rarely ________ a single technological shift reshaped both blue-collar logistics and white-collar knowledge work so swiftly.',
      options: ['did', 'has', 'was'],
      right: 1,
      explain: 'With the active past participle “reshaped”, fronted “Rarely” requires the inverted perfect auxiliary “has” before the subject.',
    },
  },
  {
    id: 'cm-inv-4',
    category: 'inversion',
    band6: 'Lack of affordable childcare, not lack of ambition, stops many parents from returning to work.',
    band9: 'It is the scarcity of affordable childcare, rather than any lack of ambition, that prevents many parents from re-entering the workforce.',
    linker: 'It is … that',
    why: 'An “It is … that” cleft sentence spotlights the exact causal driver while explicitly dismissing a common misconception.',
    drill: {
      prompt: '________ consistent daily exposure, rather than occasional intensive cramming, that builds lasting second-language fluency.',
      options: ['What is', 'There is', 'It is'],
      right: 2,
      explain: 'The cleft frame “It is [focus], rather than [contrast], that [verb]” cleanly isolates the decisive cause.',
    },
  },
  {
    id: 'cm-inv-5',
    category: 'inversion',
    band6: 'If governments invested more in preventive dental care, emergency hospital costs would fall sharply.',
    band9: 'Were governments to prioritise preventive dental care, emergency hospital expenditure would decline markedly.',
    linker: 'Were … to',
    why: 'Inverted second conditional “Were + subject + to-infinitive” delivers polished hypothetical reasoning without repetitive “If” openers.',
    drill: {
      prompt: '________ municipalities to convert vacant office towers into residences, inner-city housing shortages would ease considerably.',
      options: ['Were', 'If were', 'Should be'],
      right: 0,
      explain: 'The formal inverted second conditional uses “Were + subject + to + infinitive” without “If”.',
    },
  },
  {
    id: 'cm-inv-6',
    category: 'inversion',
    band6: 'The tax cut did not create factory jobs, and it also did not raise household savings.',
    band9: 'The fiscal package failed to revive domestic manufacturing, nor did it bolster household savings.',
    linker: ', nor did it',
    why: 'Coordinating a second negation with “, nor did it …” eliminates repetitive “and … also did not” phrasing with crisp Band 9 syntax.',
    drill: {
      prompt: 'Widening the ring road failed to shorten peak commute times, ________ noticeably reduce inner-city air pollution.',
      options: ['nor it did', 'nor did it', 'neither it did'],
      right: 1,
      explain: 'After a negative main clause, “, nor” coordinates the second negative clause and requires auxiliary inversion (“nor did it”).',
    },
  },
  {
    id: 'cm-inv-7',
    category: 'inversion',
    band6: 'If airlines do not curb emissions voluntarily, international regulators will have to impose strict quotas.',
    band9: 'Should carriers fail to curb emissions voluntarily, international regulators will have little choice but to enforce binding quotas.',
    linker: 'Should + S + V',
    why: 'Fronting “Should + subject + base verb” frames a formal policy contingency with crisp Band 9 academic elegance.',
    drill: {
      prompt: '________ coastal aquifers become further salinised, agricultural yields across the delta will decline precipitously.',
      options: ['Were', 'Unless', 'Should'],
      right: 2,
      explain: '“Should + subject + base verb” (“become”) forms a formal inverted conditional matching the future main clause (“will decline”).',
    },
  },
  {
    id: 'cm-inv-8',
    category: 'inversion',
    band6: 'Struggling regional towns really need reliable broadband and commuter rail more than tax breaks.',
    band9: 'What struggling regional towns require most urgently is reliable broadband and commuter rail, rather than temporary tax concessions.',
    linker: 'What … is',
    why: 'A “What … is” pseudo-cleft defers the key policy recommendation to the focal end of the sentence for maximum clarity.',
    drill: {
      prompt: '________ distinguishes enduring urban reforms from short-lived campaigns is sustained funding across electoral cycles.',
      options: ['What', 'That', 'Which'],
      right: 0,
      explain: '“What” (“the factor that”) opens a formal pseudo-cleft subject clause resolved cleanly by the singular verb “is”.',
    },
  },
];

export function masterclassByCategory(catId) {
  if (!catId || catId === 'all') return COHESION_MASTERCLASS.slice();
  return COHESION_MASTERCLASS.filter(item => item.category === catId);
}

export function pickMasterclassDrill(catId, count = 5, rng = null) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return [];
  const pool = masterclassByCategory(catId);
  if (!pool.length) return [];

  if (typeof rng === 'function') {
    const shuffled = pool.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, Math.min(n, shuffled.length));
  }

  // Deterministic selection: balanced round-robin across all 5 chapters when 'all'/omitted,
  // or ordered slice within a specific category.
  if (!catId || catId === 'all') {
    const buckets = COHESION_CATEGORIES.map(c => COHESION_MASTERCLASS.filter(item => item.category === c.id));
    const out = [];
    for (let depth = 0; out.length < Math.min(n, pool.length); depth++) {
      let added = false;
      for (const bucket of buckets) {
        if (depth < bucket.length && out.length < n) {
          out.push(bucket[depth]);
          added = true;
        }
      }
      if (!added) break;
    }
    return out;
  }

  return pool.slice(0, Math.min(n, pool.length));
}
