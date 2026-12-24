// The voice program gets some words wrong, or says them in the northern way. Each line corrects its phonetic letters:
// the word it is for, what the program writes, what Emma should say (standard British English).
export const SOUNDS = [
  ['schools close', /skˈuːlz klˈəʊs/g, 'skˈuːlz klˈəʊz'], ['students graduate', /ɡɹˈadjuːət(?= wɪð)/g, 'ɡɹˈadjuːˌeɪt'], ['grandparents use', /(?<=ɡɹˈandpeəɹənts )jˈuːs/g, 'jˈuːz'], ['uses', /jˈuːsɪz/g, 'jˈuːzɪz'],
  ['syllabus', /sˈɪlabəs/g, 'sˈɪləbəs'], ['resit', /ɹɪsˈɪt/g, 'ɹiːsˈɪt'], ['recycle', /ɹɪsˈaɪk/g, 'ɹiːsˈaɪk'], ['algorithms', /ɹˌɪθəmz/g, 'ɹˌɪðəmz'], ['faced', /fˈeɪsd/g, 'fˈeɪst'], ['glaciers', /ɡlˈeɪʃəz/g, 'ɡlˈasiəz'],
  ['make-up', /mˌeɪkˌʌp/g, 'mˈeɪkʌp'], ['socioeconomic', /sˌəʊsɪˌəʊkənˈɒmɪk/g, 'sˌəʊsiəʊˌiːkənˈɒmɪk'], ['they’re', /ðeɪəɹ/g, 'ðeəɹ'], ['vegetables', /vˈɛdʒɪtəb/g, 'vˈɛdʒtəb'], ['can', /(?<!\S)kan(?= \S)/g, 'kən'],
  ['single-use, mixed-use', /(sˈɪŋɡəl|mˈɪkst)jˈuːs/g, '$1 jˈuːs'], ['one, everyone', /w([ˈˌ]?)ɒn(?=z?(?!\p{L}))/gu, 'w$1ʌn'],
  ['tech-savvy', /tˈɛksˈavi/g, 'tˈɛk sˈavi'], ['park-and-ride', /pˈɑːkandɹˈaɪd/g, 'pˈɑːk ənd ɹˈaɪd'],
  // the long vowel of "bath"
  ['paragraphs', /ɡɹˌafz/g, 'ɡɹˌɑːfs'], ['paragraph, photograph', /ɡɹˌaf(?!\p{L})/gu, 'ɡɹˌɑːf'], ['after', /(?<!\S)([ˈˌ])aftə/g, '$1ɑːftə'], ['answers', /ˈansə/g, 'ˈɑːnsə'], ['ask', /(?<!\S)ˈask/g, 'ˈɑːsk'], ['castle', /kˈasəl/g, 'kˈɑːsəl'],
  ['class, glass', /(klˈ|ɡlˈ)as(?!i|ɪk)/g, '$1ɑːs'], ['example', /ɛɡzˈamp/g, 'ɛɡzˈɑːmp'], ['fast', /(?<!\S)fˈast/g, 'fˈɑːst'], ['grant', /(?<!\S)ɡɹˈant(?!\p{L})/gu, 'ɡɹˈɑːnt'], ['grass', /ɡɹˈas(?!\p{L})/gu, 'ɡɹˈɑːs'], ['crafts', /kɹˈaft/g, 'kɹˈɑːft'], ['demanded', /dɪmˈand/g, 'dɪmˈɑːnd'], ['broadcasters', /bɹˈɔːdkast/g, 'bɹˈɔːdkɑːst'], ['master’s', /(?<!\S)mˈastə/g, 'mˈɑːstə'],
  ['last', /(?<!\S)lˈast/g, 'lˈɑːst'], ['pass, past', /(?<!\S)pˈas(?!ɪndʒ)/g, 'pˈɑːs'], ['plant', /plˈant/g, 'plˈɑːnt'], ['staff', /stˈaf/g, 'stˈɑːf'], ['task', /(?<!\S)tˈask/g, 'tˈɑːsk'],
];
export const correct = (ipa, count = {}) => SOUNDS.reduce((t, [word, from, to]) => t.replace(from, (...a) => { count[word] = (count[word] || 0) + 1; return to.replace('$1', () => a[1]); }), ipa);
// Signs the program reads in the wrong order.
export const spoken = text => (/[.?!]$/.test(text) ? text : text + '.').replace(/€(\d+)/g, '$1 euros');
// A phrase recorded on its own often ends with a sound it does not have ("footprinter", "learnings"). So Emma says a
// short sentence first, which always takes about 1.7 seconds, and the phrase is cut out after the pause that follows it.
export const LEAD = 'Now listen to this phrase. ';
export function afterPause(audio, rate) {
  const step = Math.round(rate * 0.01); let best = [0, 0], from = -1;
  for (let i = 0; i + step < audio.length; i += step) {
    let loud = 0; for (let k = 0; k < step; k++) loud = Math.max(loud, Math.abs(audio[i + k]));
    if (loud < 0.012) { if (from < 0) from = i; } else { if (from > rate * 1.55 && from < rate * 1.95 && i - from > best[1] - best[0]) best = [from, i]; from = -1; }
  }
  if (best[1] - best[0] < rate * 0.05) throw new Error('No pause found after the first sentence'); return audio.slice((best[0] + best[1]) >> 1);
}
// Cuts the silence at both ends and brings every recording to the same loudness.
export function tidy(audio, rate) {
  let a = 0, b = audio.length - 1; while (a < b && Math.abs(audio[a]) < 0.01) a++; while (b > a && Math.abs(audio[b]) < 0.01) b--;
  const cut = audio.slice(Math.max(0, a - rate * 0.04), Math.min(audio.length, b + rate * 0.12)), rms = Math.sqrt(cut.reduce((s, v) => s + v * v, 0) / cut.length), peak = cut.reduce((m, v) => Math.max(m, Math.abs(v)), 0), gain = Math.min(0.085 / rms, 0.95 / peak);
  return cut.map(v => v * gain);
}
