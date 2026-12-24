// Emma's recordings. A recording is named after its text, so a changed sentence can never play the old words.
// Texts without a recording stay silent and get no Listen button (hasVoice). Browser voices are never used.
import { RECORDED } from './voice-index.js';

export function voiceKey(text) { // 64-bit FNV-1a, written in base 36
  let h = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(text.normalize('NFC'))) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(36).padStart(13, '0');
}
const have = new Set(RECORDED);
export const hasVoice = text => have.has(voiceKey(text));

export function createVoice(getContext, onTalk = () => {}) {
  const ready = new Map(); let now = null, turn = 0;
  const load = text => { const k = voiceKey(text); if (!ready.has(k)) ready.set(k, fetch(`voice/${k}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => getContext().decodeAudioData(b)).catch(() => { ready.delete(k); return null; })); if (ready.size > 40) ready.delete(ready.keys().next().value); return ready.get(k); };
  const voice = {
    on: true,
    prepare(text) { if (voice.on && getContext() && hasVoice(text)) load(text); },
    // Resolves when the words have been said, or at once when there is nothing to play.
    async say(text, force = false) {
      voice.hush(); if (!(voice.on || force) || !hasVoice(text) || !getContext()) return false;
      const mine = ++turn, buffer = await load(text), ctx = getContext(); if (!buffer || mine !== turn) return false;
      return new Promise(done => { const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 1.15; s.buffer = buffer; s.connect(g); g.connect(ctx.destination); now = s; onTalk(true); s.onended = () => { if (now === s) { now = null; onTalk(false); } done(true); }; s.start(); });
    },
    hush() { turn++; if (now) { const s = now; now = null; try { s.stop(); } catch (_) {} onTalk(false); } },
  };
  return voice;
}
