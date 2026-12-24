# Voyage of Vocabulary: plan

**Goal:** the game in docs/design.md, playable on this Mac, before anything is published.
**Stack:** plain ES modules, three.js 0.188 (the build from Tower Run), no bundler. Node's test runner.

## Constraints
- Works on iPhone Safari 15+, offline after the first visit. No outside requests, no browser speech.
- Interface in English, sentence case, never a Turkish capital "İ" in English text; "Prepared by Burçkan" in the footer.
- Phrase ids (`education-1`) are in players' saves: never renumber.

## Review focus
1. A Turkish keyboard types "ı", "İ" or curly quotes: the answer still counts.
2. A synonym that also fits the harbour sentence ("retake an exam"): the player is told to look for another phrase and loses no try.
3. Two phrases or fewer left on an island: the voyage is shorter, never empty.
4. The page is closed in the middle of a voyage: nothing already typed is lost.
5. Private browsing without storage, or a device without WebGL: a plain message, no blank page.

## Tasks
- [x] 1. `js/words.js` + `build/words.test.mjs`: 8 × 20 phrases, all fields, one gap a sentence, no duplicate options, no "İ"
- [x] 2. `js/rules.js` + `build/rules.test.mjs`: `pickPhrases`, `Voyage` (gates, hull, second chances), `checkTyped`, `review`, `Race`
- [x] 3. `js/world.js`: sea, boat, sail gates, reef, islands, lanterns, several boats
- [x] 4. `index.html`, `app.css`, `js/app.js`, `js/sail.js`: chart, island sheet, voyage, harbour
- [x] 5. `js/race.js`: class mode
- [x] 6. `js/music.js`, `js/voice.js`, recordings (479 clips, every one checked with the Mac's speech recognition)
- [x] 7. `sw.js`, manifest, icons, `build/release.mjs`
- [x] 8. Checks: blind solve of all gates, computer, iPhone simulator, returning visitor, offline
- [x] 9. Published on 24 December 2026 at voyage.burckandereli.com (GitHub Pages + the Worker in `edge/`)
- [ ] 10. The seven other islands, after their word lists are checked on 15 January 2027
