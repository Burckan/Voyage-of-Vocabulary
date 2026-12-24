// Emma's recordings: every phrase, and both of its sentences with the phrase filled in.
//   node build/voice.mjs          say what is missing
//   node build/voice.mjs --make   record what is missing and remove recordings no longer used (--make 10: only the next ten; --part 1/2: every second one, so that two can run side by side)
// Recording needs two packages and the open Kokoro voice model, kept outside the game in .lab/tts (see README).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { ITEMS } from '../js/words.js'; import { fill } from '../js/rules.js'; import { voiceKey } from '../js/voice.js'; import { correct, spoken, tidy, LEAD, afterPause } from './sounds.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), file = k => path.join(root, 'voice', k + '.mp3');
const texts = new Map(ITEMS.flatMap(i => [i.p, fill(i.s, i.p), fill(i.h, i.p)]).map(t => [voiceKey(t), t]));
const phrases = new Set(ITEMS.map(i => i.p));
const missing = [...texts].filter(([k]) => !fs.existsSync(file(k))), unused = fs.readdirSync(path.join(root, 'voice')).filter(f => f.endsWith('.mp3') && !texts.has(f.slice(0, -4)));
console.log(`${texts.size} recordings needed, ${missing.length} missing, ${unused.length} no longer used`);
if (process.argv.includes('--make')) {
  const need = createRequire(path.join(root, '.lab/tts/package.json')), load = n => import(pathToFileURL(need.resolve(n)).href);
  const { KokoroTTS } = await load('kokoro-js'), lame = await import(pathToFileURL(path.join(path.dirname(need.resolve('@breezystack/lamejs')), 'lamejs.js')).href);
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' }); let n = 0;
  const after = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] || '' : '', [part, parts] = (after('--part') || '1/1').split('/').map(Number), todo = missing.filter((_, i) => i % parts === part - 1).slice(0, Number(after('--make')) || Infinity);
  const letters = tts.tokenizer; tts.tokenizer = (ipa, o) => letters(correct(ipa), o); // put the corrected sounds in before Emma speaks
  for (const [k, text] of todo) {
    const alone = phrases.has(text), { audio, sampling_rate: rate } = await tts.generate(alone ? LEAD + spoken(text[0].toUpperCase() + text.slice(1)) : spoken(text), { voice: 'bf_emma', speed: 0.95 });
    const pcm = Int16Array.from(tidy(alone ? afterPause(audio, rate) : audio, rate), v => Math.round(v * 32767)), enc = new lame.Mp3Encoder(1, rate, 40), parts = []; for (let i = 0; i < pcm.length; i += 1152) parts.push(Buffer.from(enc.encodeBuffer(pcm.subarray(i, i + 1152)))); parts.push(Buffer.from(enc.flush()));
    fs.writeFileSync(file(k), Buffer.concat(parts)); if (++n % 20 === 0) console.log(`${n} of ${todo.length}`);
  }
  for (const f of unused) fs.unlinkSync(path.join(root, 'voice', f)); console.log(`${n} recorded, ${unused.length} removed`);
}
