# Voyage of Vocabulary

**Play or install:** https://voyage.burckandereli.com/

A browser game for learning IELTS topic phrases (B2 to C1). Eight islands, 160 phrases. Prepared by Burçkan.

**A voyage** is five phrases. At sea the player chooses the right phrase for a sentence, then its correct form, by sailing through one of three channels. In the harbour every phrase is typed from memory. A phrase typed without help lights its lantern; an island with 20 lanterns belongs to the player. Phrases return for review after 1, 3, 7, 14 and 30 days.

**Race in class** is for the smartboard: two to four teams answer every question together, and every fourth round is written on paper.

## Run it

```bash
node build/serve.mjs          # http://localhost:8795
node --test build/*.test.mjs  # word list, rules and saving
node build/release.mjs        # after every change: new build id for the offline copy
```

No framework and no bundler. Only `localStorage` on the player's device is used; nothing is sent anywhere.

## Files

| File | What it does |
|---|---|
| `js/words.js` | The islands and their phrases: meaning, Turkish, two sentences, wrong options, wrong forms |
| `js/rules.js` | Picking phrases, checking typed answers, review days, the voyage and the race |
| `js/sail.js`, `js/race.js` | The two ways to play |
| `js/world.js` | The 3D sea, boats, gates and islands (three.js) |
| `js/chart.js`, `js/app.js` | The chart, the island lists, help and settings |
| `js/music.js`, `js/voice.js` | The tune and effects (made live) and Emma's recordings |
| `js/store.js` | Progress and settings on the device |
| `js/install.js`, `sw.js` | The game as an app that works without a connection |
| `build/voice.mjs`, `build/sounds.mjs` | Lists the recordings the words need; `--make` records them, with corrected sounds for words the voice program gets wrong |

## Emma's voice

Emma is the open Kokoro voice `bf_emma` (Apache-2.0), recorded on the Mac. A recording is named after its text, so new or changed sentences only need:

```bash
(mkdir -p .lab/tts && cd .lab/tts && npm init -y && npm install kokoro-js @breezystack/lamejs)   # once; the voice model (326 MB) downloads on the first run
node build/voice.mjs --make
node build/release.mjs
```

Short phrases are recorded after a lead-in sentence and cut out, because on their own they end with a sound they do not have. A word that sounds wrong gets a line in `build/sounds.mjs`; then delete its recordings and record again. Installed copies fetch a replaced recording by themselves, because `sw.js` lists every file with its sum.

## Publishing

GitHub Pages serves `main`, and a small Cloudflare Worker (`edge/`) shows it at voyage.burckandereli.com. After a change: run the tests, `node build/release.mjs`, `node build/release.mjs --check`, then push `main`. Players get the new version the next time they open the game. An installed copy refuses files that do not match the sums in `sw.js`, so without `release.mjs` nobody gets the change. The Worker only needs `npx wrangler deploy --config edge/wrangler.jsonc` when `edge/` itself changes.

Phrase ids (`education-1`) are in players' saves: edit phrases in place, never renumber them.

## Credits

[three.js](https://threejs.org) (MIT), the fonts [Young Serif](https://github.com/noirblancrouge/YoungSerif) and [Caveat](https://github.com/googlefonts/caveat) (SIL Open Font License 1.1), and the voice [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0).

`docs/design.md` explains the decisions, `docs/plan.md` the steps.
