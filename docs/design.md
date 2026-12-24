# Voyage of Vocabulary: design

Approved by Burçkan on 24 December 2026 ("Build it"). Sister game of Tower of Cohesion, for exam students and the 11 IELTS class.

**Why:** students know the IELTS topic words when they see them, but cannot write them. The game takes each phrase from recognising it to typing it from memory.

## Goals
- Eight islands, one IELTS topic each, 20 phrases an island (B2–C1), from the word lists on burckandereli.com.
- Every phrase in three steps: choose it in a sentence, spot the correct form, type it from memory. A typed phrase lights a lantern on its island; an island is the player's when all 20 are lit.
- Turkish meaning only when the player taps for it. Phrases come back after 1, 3, 7, 14 and 30 days, or tomorrow after a mistake.
- Class mode: two to four teams race their boats on the smartboard.
- Emma's voice, live music, works offline as an app.

**Not in this version:** accounts, sending results to the teacher, the seven other islands (Crime and law, Family and society, Food and diet, Economy and money, Culture and the arts, Government, Science). Those wait for the final check of their word lists on 15 January 2027 and are drawn as "unsurveyed" until then.

**It would be a failure if** the right answer could be guessed from its look, if two options were both right, or if a wrong form were good English.

## Approaches
1. *Copy Tower of Cohesion and change the questions.* Quick, but 10,000 lines about linkers, and no typing step.
2. *A second set of questions inside the tower game.* One app to look after, but it hides the new game.
3. **Its own small game, using what Tower Run taught us (chosen).** Same rules of play (three lanes, second chances, nobody loses for reading slowly), new world, new code of about a tenth of the size.

## The voyage
A voyage is five phrases of one island (or of the review list) and lasts four to five minutes.
1. **At sea:** the boat sails towards three channels, each under a sail with an option. New phrases get two gates (sentence, then form, with other gates between), phrases already met get one.
2. **Wrong channel:** the boat runs aground, a card shows the right answer and why, the hull loses one of three lifebuoys, and the phrase comes back three gates later. Right the second time repairs the hull. With no lifebuoys left the boat is towed to the harbour: the voyage goes on, there is no "game over".
3. **In the harbour (dusk):** the player types every phrase of the voyage from its meaning and a new sentence. Two tries, a hint (first letters), then the answer to copy. Right without help lights the lantern and starts the 1-3-7-14-30 day review.

## Look
The home page is a nautical chart in Burçkan's paper, ink and red pen: land is buff, shallows are blue, unsurveyed islands are dashed, the route is drawn in red. The sea is a low-poly day that passes from morning to dusk during the voyage, so the lanterns glow when the boat arrives.

## Parts
`js/words.js` content · `js/rules.js` rules without a screen, tested · `js/world.js` 3D · `js/music.js` music · `js/voice.js` recordings · `js/sail.js` a voyage · `js/race.js` class mode · `js/app.js` chart and saves · `sw.js` offline.
