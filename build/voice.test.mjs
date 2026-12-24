import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { ITEMS } from '../js/words.js'; import { fill } from '../js/rules.js'; import { voiceKey } from '../js/voice.js'; import { correct, spoken, afterPause, tidy } from './sounds.mjs';
const texts = new Set(ITEMS.flatMap(i => [i.p, fill(i.s, i.p), fill(i.h, i.p)])), files = fs.readdirSync(new URL('../voice/', import.meta.url)).filter(f => f.endsWith('.mp3'));
test('every phrase and both of its sentences have a recording', () => { const have = new Set(files); assert.deepEqual([...texts].filter(t => !have.has(voiceKey(t) + '.mp3')), []); });
test('no recording is left over from a changed sentence', () => { const need = new Set([...texts].map(t => voiceKey(t) + '.mp3')); assert.deepEqual(files.filter(f => !need.has(f)), []); });
test('no recording is empty or cut short', () => { for (const t of texts) { const bytes = fs.statSync(new URL(`../voice/${voiceKey(t)}.mp3`, import.meta.url)).size; assert.ok(bytes / 5000 > t.length / 25, `${t}: ${bytes} bytes`); } });
test('a phrase is cut out after the first sentence, not at a longer pause inside it', () => {
  const rate = 1000, sound = (ms, v) => new Array(ms).fill(0).map((_, i) => (i % 2 ? v : -v)), clip = Float32Array.from([...sound(50, 0), ...sound(900, 0.5), ...sound(150, 0), ...sound(600, 0.5), ...sound(80, 0), ...sound(250, 0.25), ...sound(200, 0), ...sound(180, 0.25), ...sound(300, 0)]);
  const cut = tidy(afterPause(clip, rate), rate); assert.ok(Math.abs(cut.length - (40 + 250 + 200 + 180 + 120)) < 3, `${cut.length}`); assert.throws(() => afterPause(Float32Array.from(sound(2500, 0.5)), rate), /No pause/);
});
test('the voice says words the British way', () => {
  assert.equal(correct('ðə ɡlˈas klˈas ˈaftə lˈast tˈasks'), 'ðə ɡlˈɑːs klˈɑːs ˈɑːftə lˈɑːst tˈɑːsks'); assert.equal(correct('klˈasɪk plˈastɪk pˈasɪndʒəz ɡˈas'), 'klˈasɪk plˈastɪk pˈasɪndʒəz ɡˈas');
  assert.equal(correct('ɪlˈɛktɹɪk wˌɒnz ˈɛvɹɪwˌɒn wˈɒnts'), 'ɪlˈɛktɹɪk wˌʌnz ˈɛvɹɪwˌʌn wˈɒnts');
  assert.equal(spoken('a tax of €2 per night'), 'a tax of 2 euros per night.'); assert.equal(spoken('Is it?'), 'Is it?');
});
