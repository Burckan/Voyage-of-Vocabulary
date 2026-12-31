// Tower Run: the music is played live by the browser, so it needs no file and can follow the run.
// "Morning Climb" (24.12.2026, it replaced a sad four-chord loop of nine seconds): a lute and a hammered dulcimer
// over a frame drum, in D major. The strings and drums are worked out once, on the first start, and then only replayed.
// While the player reads there is a thin lute, a soft bass, some air and one far note of the tune in a bar. Drums join
// as the streak grows, and the whole tune comes in when the bridge is built, always from the beginning of a phrase.
const BPM = 112, RATE = 24000;
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Steps of the D major scale: 0 is D5, 7 the D above it, -3 the A below it.
const degree = d => 74 + 12 * Math.floor(d / 7) + [0, 2, 4, 5, 7, 9, 11][((d % 7) + 7) % 7];
// name: [bass note, four notes for the lute]
const CHORDS = {
  D: [50, 57, 62, 66, 69], Cs: [49, 57, 61, 64, 69], A: [45, 57, 61, 64, 69], As: [45, 57, 62, 64, 69],
  Bm: [47, 59, 62, 66, 69], G: [43, 59, 62, 67, 71], Em: [40, 59, 62, 64, 67], Fm: [42, 57, 61, 64, 66],
};
// Eight bars each. The tune has eight half-beats a bar; a dot lets the last note ring.
const SECTIONS = {
  a: ['D Cs Bm G D A G As',
    '2 . 4 . 5 4 2 . | 1 . . 2 1 . -3 . | 0 . 2 . 4 . 2 . | 3 . 2 . 0 . -2 . | 0 . 2 . 4 . 7 . | 6 . 4 . 1 . . . | 5 . 4 3 2 . 3 . | 1 . . . . . -3 .'],
  b: ['D Cs Bm G Em G A D',
    '2 . 4 . 5 4 2 . | 1 . . 2 1 . -3 . | 0 . 2 . 4 . 5 . | 3 . 5 . 7 . 5 . | 3 . 4 3 1 . . . | 3 . 4 . 5 . 3 . | 4 . . 3 1 . -1 . | 0 . . . . . . .'],
  c: ['Bm G D A Bm G Em A',
    '5 . . . 4 . 2 . | 3 . . . 5 . 3 . | 4 . . . 2 . 0 . | 1 . . . . . 2 3 | 5 . . . 6 . 7 . | 7 . . 5 3 . . . | 3 . 4 . 3 . 1 . | 4 . . . 1 . . .'],
  d: ['G A Fm Bm G A D D',
    '. . 3 5 7 . . . | . . 4 6 8 . . . | 8 . 6 . 4 . . . | 5 . 7 . 5 . 4 . | . . 3 5 7 . 5 . | 4 . 6 . 4 . 1 . | 2 . . . 4 . . . | 0 . . . . . . .'],
};
const BARS = [...'abcbdcab'].flatMap(s => {
  const tune = SECTIONS[s][1].split('|').map(b => b.trim().split(/\s+/).map(x => (x === '.' ? null : Number(x))));
  return SECTIONS[s][0].split(' ').map((c, i) => ({ chord: CHORDS[c], tune: tune[i], last: i === 7 }));
});
const LUTE = [[0, 2, 1, 3, 2, 1, 3, 2], [0, 1, 2, 3, 2, 3, 1, 2]]; // which note of the chord on each half-beat
const THIN = [1, 0, 1, 1, 0, 1, 1, 0];                            // the half-beats that stay while the player reads
const ACCENT = [1, 0.66, 0.74, 0.92, 0.66, 0.74, 0.9, 0.66];
const DUM = [1, 0, 0, 0.7, 0.85, 0, 0, 0], TEK = [0, 0, 1, 0, 0, 0.45, 1, 0];

// ---------- the instruments, each note worked out into a short recording ----------
// A plucked string: a burst of noise goes round a loop as long as the string and loses its high tones on the way.
function string(freq, seconds, { bright, ring, pick }) {
  const size = Math.floor(seconds * RATE), y = new Float32Array(size), soft = 0.5 - bright * 0.32;
  const whole = RATE / freq - soft, loop = Math.floor(whole - 0.1), rest = whole - loop, c = (1 - rest) / (1 + rest);
  const keep = Math.pow(0.001, 1 / (freq * ring)), burst = new Float32Array(loop);
  let low = 0, sum = 0;
  for (let i = 0; i < loop; i++) { low += (Math.random() * 2 - 1 - low) * (0.3 + bright * 0.5); burst[i] = low; sum += low; }
  const comb = Math.max(1, Math.floor(loop * pick));
  let before = 0, passed = 0, peak = 0;
  for (let i = 0; i < size; i++) {
    const x = i < loop ? burst[i] - sum / loop - (i >= comb ? burst[i - comb] - sum / loop : 0) : 0;
    const a = i >= loop ? y[i - loop] : 0, b = i > loop ? y[i - loop - 1] : 0, damped = keep * ((1 - soft) * a + soft * b);
    passed = c * damped + before - c * passed; before = damped;
    y[i] = x + passed;
  }
  for (let i = 0; i < size; i++) peak = Math.max(peak, Math.abs(y[i]));
  const fade = Math.floor(RATE * 0.06);
  for (let i = 0; i < size; i++) y[i] *= (i < 24 ? i / 24 : 1) * (i > size - fade ? (size - i) / fade : 1) / peak;
  return y;
}
// Two strings a hair apart, like a dulcimer or an old lute.
function pair(freq, seconds, tone, apart) {
  const a = string(freq * 2 ** (-apart / 2400), seconds, tone), b = string(freq * 2 ** (apart / 2400), seconds, tone);
  return a.map((v, i) => (v + b[i]) * 0.5);
}
function sound(seconds, f) {
  const y = new Float32Array(Math.floor(seconds * RATE));
  for (let i = 0; i < y.length; i++) y[i] = f(i / RATE) * Math.min(1, (y.length - i) / 200);
  return y;
}
const random = () => Math.random() * 2 - 1;
function makeKit(ctx) {
  const store = data => { const b = ctx.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return b; };
  const kit = { lute: {}, tune: {}, bass: {} };
  for (const { chord, tune } of BARS) {
    kit.bass[chord[0]] ||= store(string(hz(chord[0]), 1.5, { bright: 0.12, ring: 1.7, pick: 0.28 }));
    for (const n of chord.slice(1)) kit.lute[n] ||= store(pair(hz(n), 1.5, { bright: 0.42, ring: 1.5, pick: 0.17 }, 4));
    for (const d of tune) if (d !== null) for (const n of [degree(d), degree(d - 2)]) kit.tune[n] ||= store(pair(hz(n), 1.7, { bright: 0.74, ring: 2, pick: 0.11 }, 6));
  }
  let phase = 0, low = 0, high = 0;
  kit.dum = store(sound(0.5, t => { phase += (74 + 46 * Math.exp(-t * 34)) / RATE * 6.2832; low += (random() - low) * 0.12; return (Math.sin(phase) + 0.32 * Math.sin(phase * 1.59) * Math.exp(-t * 16)) * Math.exp(-t * 9.5) * 0.86 + low * Math.exp(-t * 60) * 0.7; }));
  kit.tek = store(sound(0.16, t => { const r = random(); high += (r - high) * 0.5; return (r - high) * Math.exp(-t * 62) * 0.7 + Math.sin(t * 6.2832 * 415) * Math.exp(-t * 46) * 0.4; }));
  kit.shake = store(sound(0.09, t => { const r = random(); high += (r - high) * 0.42; return (r - high) * Math.min(1, t / 0.014) * Math.exp(-Math.max(0, t - 0.014) * 58) * 0.7; }));
  kit.clap = store(sound(0.2, t => { const r = random(); high += (r - high) * 0.36; low += (high - low) * 0.12; const k = t < 0.022 ? t % 0.011 : t - 0.022; return (high - low) * Math.exp(-k * (t < 0.022 ? 210 : 30)) * 1.2; }));
  // The air round the tower: a short, dark echo.
  kit.room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.7), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = kit.room.getChannelData(c); let v = 0;
    for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; v += (random() - v) * (0.5 * Math.exp(-t * 2.4) + 0.05); d[i] = v * Math.exp(-t * 4) * Math.min(1, t / 0.012); }
  }
  kit.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = kit.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random();
  // Cozy pink-filtered raindrop loop, seamlessly crossfaded at the boundary.
  const rainLen = Math.floor(ctx.sampleRate * 2.4), fadeLen = Math.floor(ctx.sampleRate * 0.16);
  const tmp = new Float32Array(rainLen + fadeLen);
  let b0 = 0, b1 = 0, b2 = 0, peak = 0.001;
  for (let i = 0; i < tmp.length; i++) {
    const w = random();
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.950 * b2 + w * 0.048;
    tmp[i] = b0 + b1 + b2 + w * 0.018;
    peak = Math.max(peak, Math.abs(tmp[i]));
  }
  kit.rain = ctx.createBuffer(1, rainLen, ctx.sampleRate);
  const rd = kit.rain.getChannelData(0);
  for (let i = 0; i < rainLen; i++) rd[i] = (tmp[i] / peak) * 0.72;
  for (let i = 0; i < fadeLen; i++) {
    const k = i / fadeLen;
    rd[i] = rd[i] * k + (tmp[rainLen + i] / peak) * 0.72 * (1 - k);
  }
  return kit;
}

// 29.12.2026: short cues get their own lazy cache so opening the menu never
// builds the string instruments, reverb or music scheduler.
function cueSamples(name) {
  const tau = 2 * Math.PI;
  // Gothic tower bell partial model: hum, prime, detuned octave, quint & fleeting shimmer.
  function bell(note, t, length, gain, bright = 1) {
    if (t <= 0 || t >= length) return 0;
    const p = tau * hz(note) * t;
    const env = Math.min(1, t / 0.0035) * (1 - t / length) ** 2.1;
    const body = Math.sin(p) + 0.14 * Math.sin(0.5 * p) * Math.exp(-5 * t);
    const over = (0.28 * Math.sin(2.006 * p) * Math.exp(-9 * t)
      + 0.14 * Math.sin(2.996 * p) * Math.exp(-18 * t)
      + 0.07 * Math.sin(4.014 * p) * Math.exp(-28 * t)) * bright;
    return gain * env * (body + over);
  }
  // Crystalline ward / shimmer voice with gently beating twin partials.
  function crystal(note, t, length, gain) {
    if (t <= 0 || t >= length) return 0;
    const p = tau * hz(note) * t;
    const env = Math.min(1, t / 0.011) * (1 - t / length) ** 1.85;
    const shimmer = 0.62 * Math.sin(p) + 0.38 * Math.sin(1.0036 * p)
      + 0.24 * Math.sin(2.005 * p) * Math.exp(-6.5 * t)
      + 0.11 * Math.sin(3.009 * p) * Math.exp(-15 * t);
    return gain * env * shimmer;
  }
  // Deep Gothic pipe organ principal + octave + nazard fifth + swelling upper reed.
  function organ(freq, t, length, gain, swellExp = 0.72) {
    if (t <= 0 || t >= length) return 0;
    const u = t / length, p = tau * freq * t;
    const swell = Math.sin(Math.PI * u ** swellExp) ** 1.8;
    const pipes = 0.56 * Math.sin(p) + 0.34 * Math.sin(1.0022 * p)
      + 0.44 * Math.sin(2 * p)
      + 0.26 * Math.sin(3.005 * p) * (0.45 + 0.55 * swell)
      + 0.15 * Math.sin(4 * p) * swell
      + 0.08 * Math.sin(5.012 * p) * swell * swell;
    return gain * swell * pipes;
  }
  // Subtle cathedral early-reflection diffusion + peak safety + click-free tail fade.
  function hallTail(raw, wet = 0.22) {
    const out = new Float32Array(raw.length);
    const taps = [
      [Math.floor(RATE * 0.023), 0.34 * wet],
      [Math.floor(RATE * 0.041), 0.26 * wet],
      [Math.floor(RATE * 0.067), 0.19 * wet],
      [Math.floor(RATE * 0.103), 0.13 * wet],
    ];
    let lp = 0, peak = 0;
    for (let i = 0; i < raw.length; i++) {
      let echo = 0;
      for (let k = 0; k < taps.length; k++) {
        const idx = i - taps[k][0];
        if (idx >= 0) echo += raw[idx] * taps[k][1];
      }
      lp += (echo - lp) * 0.28;
      const v = raw[i] + lp;
      out[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    const fade = Math.min(Math.floor(RATE * 0.015), Math.floor(out.length * 0.25));
    const norm = peak > 0.88 ? 0.88 / peak : 1;
    for (let i = 0; i < out.length; i++) {
      const tail = i > out.length - fade ? (out.length - i) / fade : 1;
      out[i] *= norm * tail;
    }
    return out;
  }
  switch (name) {
    case 'move': {
      let click = 0;
      return hallTail(sound(0.055, t => {
        const r = random();
        click += (r - click) * 0.45;
        const tick = (r - click) * Math.exp(-t * 360) * 0.055;
        const toneEnv = Math.sin(Math.PI * Math.min(1, t / 0.042));
        const p = tau * t * (680 + 160 * Math.min(1, t / 0.042));
        return tick + 0.072 * toneEnv * (Math.sin(p) + 0.18 * Math.sin(2.005 * p) * Math.exp(-55 * t));
      }), 0.08);
    }
    case 'select': {
      let click = 0;
      return hallTail(sound(0.28, t => {
        const r = random();
        click += (r - click) * 0.4;
        const seal = (r - click) * Math.exp(-t * 310) * 0.06;
        return seal + bell(74, t, 0.23, 0.082) + bell(81, t - 0.014, 0.24, 0.064)
          + crystal(86, t - 0.024, 0.21, 0.024);
      }), 0.16);
    }
    case 'moveBack': {
      let click = 0, bodyPhase = 0;
      return hallTail(sound(0.22, t => {
        const r = random();
        click += (r - click) * 0.34;
        const quill = (r - click) * Math.exp(-t * 280) * 0.055;
        bodyPhase += ((190 - 65 * Math.min(1, t / 0.06)) / RATE) * tau;
        const stone = Math.sin(bodyPhase) * Math.exp(-t * 48) * 0.032;
        return quill + stone + bell(76, t, 0.095, 0.054, 0.72)
          + bell(74, t - 0.044, 0.155, 0.060, 0.65);
      }), 0.13);
    }
    case 'shield': {
      let thudPhase = 0;
      return hallTail(sound(0.74, t => {
        thudPhase += ((152 - 78 * Math.min(1, t / 0.09)) / RATE) * tau;
        const ward = Math.sin(thudPhase) * Math.min(1, t / 0.004) * Math.exp(-t * 26) * 0.09;
        return ward + bell(78, t, 0.52, 0.058, 0.9) + crystal(78, t, 0.56, 0.038)
          + crystal(81, t - 0.02, 0.56, 0.044) + crystal(86, t - 0.042, 0.58, 0.046)
          + crystal(93, t - 0.072, 0.55, 0.030) + crystal(98, t - 0.105, 0.54, 0.022);
      }), 0.26);
    }
    case 'relic':
      return hallTail(sound(1.06, t => bell(62, t, 0.72, 0.042, 0.45)
        + bell(74, t, 0.48, 0.076) + bell(78, t - 0.074, 0.50, 0.074)
        + bell(81, t - 0.148, 0.52, 0.072) + bell(86, t - 0.222, 0.60, 0.074)
        + bell(90, t - 0.296, 0.66, 0.062)
        + crystal(93, t - 0.28, 0.58, 0.024) + crystal(98, t - 0.36, 0.62, 0.022)), 0.28);
    case 'roar': {
      let phase = 0, rumble1 = 0, rumble2 = 0, grit = 0;
      return hallTail(sound(1.56, t => {
        const u = t / 1.56;
        const freq = 73.4 * (1 - 0.18 * u);
        phase += (freq / RATE) * tau;
        const swell = Math.sin(Math.PI * u ** 0.72) ** 1.85;
        const pipes = 0.56 * Math.sin(phase) + 0.34 * Math.sin(1.5 * phase)
          + 0.42 * Math.sin(2 * phase) + 0.28 * Math.sin(3.01 * phase) * swell
          + 0.14 * Math.sin(4 * phase) * swell;
        const r = random();
        rumble1 += (r - rumble1) * 0.045;
        rumble2 += (rumble1 - rumble2) * 0.05;
        grit += (r - grit) * 0.18;
        const tremor = 0.72 + 0.28 * Math.sin(tau * 5.8 * t);
        const stone = (rumble2 * 0.48 + (grit - rumble1) * 0.11) * swell * tremor;
        const shock = Math.sin(tau * 54 * t) * Math.exp(-t * 14) * 0.12;
        return shock + swell * 0.19 * pipes + stone;
      }), 0.26);
    }
    case 'phaseShift': {
      let shockPhase = 0, crack = 0, airHi = 0, airLo = 0;
      return hallTail(sound(1.68, t => {
        shockPhase += ((96 - 56 * Math.min(1, t / 0.24)) / RATE) * tau;
        const shock = Math.sin(shockPhase) * Math.min(1, t / 0.005) * Math.exp(-t * 9.5) * 0.16;
        const r = random();
        crack += (r - crack) * 0.35;
        const shatter = (r - crack) * Math.exp(-t * 44) * 0.09;
        // Rising crystalline surge air
        const surge = Math.exp(-((t - 0.52) ** 2) * 10);
        airHi += (r - airHi) * (0.24 + 0.5 * surge);
        airLo += (airHi - airLo) * (0.08 + 0.2 * surge);
        const dust = (airHi - airLo) * surge * 0.09;
        // Dramatic Gothic pipe-organ fifth + dark modal tension
        const pipes = organ(hz(38), t, 1.56, 0.15, 0.68)
          + organ(hz(45), t - 0.03, 1.52, 0.11, 0.70)
          + organ(hz(50), t - 0.06, 1.48, 0.08, 0.72)
          + organ(hz(53), t - 0.14, 1.36, 0.045, 0.78);
        // Shimmering crystal surge crest
        const crystals = crystal(81, t - 0.22, 0.92, 0.038)
          + crystal(86, t - 0.29, 0.96, 0.042)
          + crystal(89, t - 0.36, 0.98, 0.036)
          + crystal(93, t - 0.44, 1.02, 0.040)
          + crystal(98, t - 0.53, 1.06, 0.034);
        return shock + shatter + dust + pipes + crystals;
      }), 0.28);
    }
    case 'slash':
    case 'crit': {
      let low = 0, high = 0, subPhase = 0;
      const crit = name === 'crit';
      return hallTail(sound(crit ? 0.72 : 0.40, t => {
        const sweep = Math.exp(-((t - 0.056) ** 2) * 650);
        high += (random() - high) * (0.21 + 0.68 * sweep);
        low += (high - low) * (0.055 + 0.32 * sweep);
        const wind = (high - low) * Math.min(1, t / 0.008) * sweep * 0.28;
        const dt = t - 0.046;
        let impact = 0;
        if (dt > 0) {
          const f = crit ? 124 - 82 * Math.min(1, dt / 0.16) : 148 - 92 * Math.min(1, dt / 0.08);
          subPhase += (f / RATE) * tau;
          impact = Math.sin(subPhase) * Math.min(1, dt / 0.003) * Math.exp(-dt * (crit ? 14 : 32)) * (crit ? 0.21 : 0.085);
        }
        return wind + impact + bell(86, t - 0.054, crit ? 0.42 : 0.30, crit ? 0.064 : 0.060, 0.95)
          + (crit ? bell(90, t - 0.066, 0.48, 0.056) + bell(93, t - 0.082, 0.54, 0.050)
            + crystal(98, t - 0.10, 0.56, 0.030) : 0);
      }), crit ? 0.26 : 0.16);
    }
  }
  return null;
}

export function createMusic(getContext) {
  let ctx = null, out = null, bus = null, kit = null, kitFor = null, band = null, dry = null, wet = null, timer = null;
  const cues = new Map();
  let step = 0, next = 0, level = 0, target = 0.25, quiet = 1, singing = false, feverOn = false, effectsOn = true;
  let rainWanted = false, rainNodes = null, cathedralNodes = null;
  let drone = null;

  function ensureAudio() {
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      const nextCtx = getContext ? getContext() : (ctx && ctx.state !== 'closed' ? ctx : Audio && new Audio());
      if (!nextCtx || nextCtx.state === 'closed') return false;
      if (nextCtx !== ctx) {
        ctx = nextCtx;
        bus = null;
        cues.clear();
      }
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume()?.catch(() => {});
    } catch (_) { return false; }
    if (!bus) {
      let comp = null;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        try {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 3.5;
          comp.attack.value = 0.006;
          comp.release.value = 0.18;
          comp.connect(ctx.destination);
        } catch (_) { comp = null; }
      }
      bus = { node: comp || ctx.destination, comp, users: 0 };
    }
    return true;
  }

  // A cue can overlap the soundtrack's fade-out or a quick stop/start.
  function releaseBus(b) {
    if (!b || --b.users > 0) return;
    try { b.comp?.disconnect(); } catch (_) {}
    if (bus === b) bus = null;
  }
  function cue(name) {
    if (!effectsOn || !ensureAudio()) return;
    if (!cues.has(name)) {
      const data = cueSamples(name);
      if (!data) return;
      const buffer = ctx.createBuffer(1, data.length, RATE);
      buffer.getChannelData(0).set(data);
      cues.set(name, buffer);
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain(), b = bus;
    src.buffer = cues.get(name);
    gain.gain.value = quiet;
    src.connect(gain); gain.connect(b.node);
    b.users++;
    src.onended = () => {
      try { src.disconnect(); gain.disconnect(); } catch (_) {}
      releaseBus(b);
    };
    try {
      src.start(ctx.currentTime);
    } catch (_) {
      try { src.disconnect(); gain.disconnect(); } catch (_) {}
      releaseBus(b);
    }
  }

  // Gentle cathedral-air harmonic warmth behind the lute & dulcimer; cleanly torn down on stop().
  function startCathedralAir() {
    if (!ctx || !dry || !wet || !kit || cathedralNodes) return;
    const t = ctx.currentTime, sources = [], nodes = [];
    const lfo = ctx.createOscillator(), lfoCut = ctx.createGain(), lfoAir = ctx.createGain();
    lfo.type = 'sine'; lfo.frequency.value = 0.075;
    lfoCut.gain.value = 115;
    lfoAir.gain.value = 0.005;

    const padLp = ctx.createBiquadFilter(), padGain = ctx.createGain(), padWet = ctx.createGain();
    padLp.type = 'lowpass'; padLp.frequency.value = 410; padLp.Q.value = 0.45;
    padGain.gain.value = 0.013;
    padWet.gain.value = 0.55;
    lfo.connect(lfoCut); lfoCut.connect(padLp.frequency);
    padLp.connect(padGain); padGain.connect(dry); padGain.connect(padWet); padWet.connect(wet);
    nodes.push(lfo, lfoCut, lfoAir, padLp, padGain, padWet);

    for (const [freq, type, weight] of [
      [hz(50) - 0.18, 'triangle', 0.46],
      [hz(57) + 0.24, 'sine', 0.34],
      [hz(62) - 0.20, 'sine', 0.20],
    ]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      og.gain.value = weight;
      o.connect(og); og.connect(padLp);
      o.start(t);
      sources.push(o);
      nodes.push(o, og);
    }

    const airSrc = ctx.createBufferSource(), airBp = ctx.createBiquadFilter(), airLp = ctx.createBiquadFilter();
    const airGain = ctx.createGain(), airWet = ctx.createGain();
    airSrc.buffer = kit.rain; airSrc.loop = true;
    airBp.type = 'bandpass'; airBp.frequency.value = 340; airBp.Q.value = 0.72;
    airLp.type = 'lowpass'; airLp.frequency.value = 680; airLp.Q.value = 0.5;
    airGain.gain.value = 0.015;
    airWet.gain.value = 0.45;
    lfo.connect(lfoAir); lfoAir.connect(airGain.gain);
    airSrc.connect(airBp); airBp.connect(airLp); airLp.connect(airGain);
    airGain.connect(dry); airGain.connect(airWet); airWet.connect(wet);
    airSrc.start(t, 0.4);
    lfo.start(t);
    sources.push(airSrc, lfo);
    nodes.push(airSrc, airBp, airLp, airGain, airWet);

    cathedralNodes = { sources, nodes };
  }
  function cleanupCathedralAir(c) {
    if (!c) return;
    for (const s of c.sources) { try { s.stop(); } catch (_) {} }
    for (const n of c.nodes) { try { n.disconnect(); } catch (_) {} }
  }

  // 29.12.2026: keep the guardian under the spoken sentence. Both oscillators
  // share the music's ducking gain and compressor, even during the release.
  function sentinel(on) {
    if (on && ctx && out && !drone) {
      const t = ctx.currentTime, bus = ctx.createGain();
      bus.gain.setValueAtTime(0, t);
      bus.gain.setTargetAtTime(0.038, t, 0.38);
      bus.connect(out);
      const tones = [hz(38), hz(50) + 0.52].map((frequency, i) => {
        const tone = ctx.createOscillator();
        tone.type = i ? 'sine' : 'triangle'; tone.frequency.value = frequency;
        tone.connect(bus); tone.start(t);
        return tone;
      });
      drone = { bus, tones };
    } else if (!on && drone) {
      const { bus, tones } = drone, t = ctx.currentTime;
      drone = null;
      bus.gain.setTargetAtTime(0, t, 0.052);
      tones[1].onended = () => { for (const tone of tones) tone.disconnect(); bus.disconnect(); };
      for (const tone of tones) tone.stop(t + 0.32);
    }
  }

  function startRainNodes() {
    if (!ctx || !out || !kit || rainNodes) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = kit.rain; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 920; bp.Q.value = 0.65;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1650; lp.Q.value = 0.5;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.038, now + 0.45);
    src.connect(bp); bp.connect(lp); lp.connect(bus); bus.connect(out);
    src.start(now, Math.random() * 1.2);
    rainNodes = { src, bp, lp, bus };
  }
  function stopRainNodes() {
    if (!rainNodes) return;
    const { src, bp, lp, bus } = rainNodes;
    rainNodes = null;
    try {
      const now = ctx ? ctx.currentTime : 0;
      bus.gain.cancelScheduledValues(now);
      if (ctx) {
        bus.gain.setTargetAtTime(0.0001, now, 0.08);
        setTimeout(() => {
          try { src.stop(); } catch (_) {}
          try { src.disconnect(); bp.disconnect(); lp.disconnect(); bus.disconnect(); } catch (_) {}
        }, 420);
      } else {
        try { src.stop(); } catch (_) {}
        try { src.disconnect(); bp.disconnect(); lp.disconnect(); bus.disconnect(); } catch (_) {}
      }
    } catch (_) {}
  }
  function rainDrop(t) {
    if (!ctx || !rainNodes || !kit) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = kit.noise;
    f.type = 'bandpass'; f.frequency.value = 1250 + Math.random() * 1150; f.Q.value = 5.2;
    const amp = 0.28 + Math.random() * 0.34;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0006, t + 0.026);
    s.connect(f); f.connect(g); g.connect(rainNodes.bus);
    s.start(t, Math.random() * 0.6, 0.032);
  }

  function play(buffer, t, volume, side = 0, echo = 0.3, rate = 1) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); let end = g;
    s.buffer = buffer; if (rate !== 1) s.playbackRate.value = rate;
    g.gain.value = volume; s.connect(g);
    if (side && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = side; g.connect(end); }
    end.connect(dry);
    if (echo) { const e = ctx.createGain(); e.gain.value = echo; end.connect(e); e.connect(wet); }
    s.start(Math.max(ctx.currentTime, t));
  }
  function shimmer(freq, t, length, volume) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0006, t + length);
    o.connect(g); g.connect(dry);
    const e = ctx.createGain(); e.gain.value = 0.65; g.connect(e); e.connect(wet);
    o.start(t); o.stop(t + length + 0.04);
  }
  // Soft strings behind everything: two slightly different saws a note, with the edge taken off.
  function air(chord, t, length, volume) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 520 + level * 900; f.Q.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + length * 0.35); g.gain.setValueAtTime(volume, t + length * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + length * 1.3);
    f.connect(g); g.connect(dry); g.connect(wet);
    for (const n of [chord[1], chord[2], chord[3]]) for (const cents of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = cents;
      o.connect(f); o.start(t); o.stop(t + length * 1.3 + 0.05);
    }
  }
  function ping(freq, t, length, volume) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0006, t + length);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + length + 0.03);
  }
  function hit(t, length, volume, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = kit.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0006, t + length);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, length + 0.02);
  }

  function beat(t) { // one sixteenth note
    if (step % 8 === 0) {
      // Reading never goes above 0.5. The tune starts with a phrase, never in the middle of one, and finishes its two bars unless the bridge falls.
      if (!singing && target > 0.52) { singing = true; step = Math.ceil(step / 64) * 64; }
      else if (singing && (target < 0.1 || (target <= 0.52 && step % 32 === 0))) singing = false;
    }
    const bars = Math.floor(step / 16), bar = BARS[bars % BARS.length], i = step % 16, h = i / 2, chord = bar.chord;
    const human = () => t + Math.random() * 0.007, touch = () => 0.9 + Math.random() * 0.2;
    if (i === 0) air(chord, t, 240 / BPM, 0.008 + level * 0.006);
    if (i % 2 === 0) {
      const n = chord[1 + LUTE[bars % 2][h]];
      if (level > 0.34 || THIN[h]) play(kit.lute[n], human(), (0.13 + level * 0.07) * ACCENT[h] * touch(), -0.28);
      if (i === 0 && level > 0.5) for (let k = 1; k < 4; k++) play(kit.lute[chord[1 + k]], t + k * 0.013, 0.1 * touch(), -0.28); // a strum on the first beat
      if (h === 0 || (level > 0.4 && (h === 3 || h === 6))) play(kit.bass[chord[0]], t, (h ? 0.2 : 0.27) + level * 0.08, 0, 0.08);
      if (singing && bar.tune[h] !== null) {
        const long = bar.tune[h + 1] === null || h === 7;
        play(kit.tune[degree(bar.tune[h])], human(), (long ? 0.2 : 0.16) + level * 0.06, 0.2, 0.5);
        if (level > 0.8) play(kit.tune[degree(bar.tune[h] - 2)], human(), 0.1, 0.42, 0.5); // a second dulcimer a third below
      } else if (h === 0 && bar.tune[0] !== null) play(kit.tune[degree(bar.tune[0])], human(), 0.075, 0.2, 0.9); // the tune from far away: one note a bar
      if (feverOn && (h === 0 || h === 4)) {
        if (singing && bar.tune[h] !== null) {
          play(kit.tune[degree(bar.tune[h])], human(), (h === 0 ? 0.072 : 0.052) * touch(), h === 0 ? -0.34 : 0.34, 0.65, 2);
        } else if (h === 0) {
          play(kit.lute[chord[4]], human(), 0.058 * touch(), 0.32, 0.6, 2);
        }
        if (h === 0) shimmer(hz(chord[4] + 12), t + 0.01, 0.52, 0.024);
      }
      if (level > 0.4 && DUM[h]) play(kit.dum, t, DUM[h] * 0.3 * level, 0, 0.12);
      if (level > 0.4 && TEK[h]) play(kit.tek, t, TEK[h] * 0.17 * level * touch(), 0.12, 0.25);
      if (level > 0.62 && (h === 2 || h === 6)) play(kit.clap, t, 0.13 * level, -0.1, 0.4);
    } else if (level > 0.6 && (i === 5 || i === 13)) play(kit.lute[chord[3]], human(), 0.07 * touch(), -0.28);
    if (level > 0.28 && (i % 2 === 0 || level > 0.7)) play(kit.shake, t, (i % 4 === 2 ? 0.13 : 0.075) * level * (i % 2 ? 0.6 : 1) * touch(), 0.36, 0.1);
    if (bar.last && level > 0.5 && i > 11) play(kit.tek, t, (i - 10) * 0.03 * level, 0.12, 0.3); // a short roll into the next section
    if (rainWanted && rainNodes && Math.random() < 0.36) rainDrop(t + Math.random() * 0.11);
    step += 1;
  }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.18) { level += (target - level) * (target > level ? 0.2 : 0.12); beat(next); next += 60 / BPM / 4; }
  }
  return {
    get effects() { return effectsOn; },
    set effects(v) { effectsOn = !!v; },
    menuMove() { cue('move'); },
    menuSelect() { cue('select'); },
    moveBack() { cue('moveBack'); },
    slash(crit = false) { cue(crit ? 'crit' : 'slash'); },
    shield() { cue('shield'); },
    bossRoar() { cue('roar'); },
    phaseShift() { cue('phaseShift'); },
    relic() { cue('relic'); },
    start() {
      if (timer || !ensureAudio()) return;
      if (kitFor !== ctx) { kit = makeKit(ctx); kitFor = ctx; }
      bus.users++;
      out = ctx.createGain(); out.gain.value = 0; out.connect(bus.node);
      out.gain.linearRampToValueAtTime(0.75 * quiet, ctx.currentTime + 1.2);
      band = ctx.createGain(); band.gain.value = 0.72; band.connect(out); // the effects below go straight to out
      dry = ctx.createGain(); dry.connect(band);
      wet = ctx.createConvolver(); wet.buffer = kit.room; wet.connect(band);
      startCathedralAir();
      next = ctx.currentTime + 0.1; step = 0; singing = false;
      timer = setInterval(tick, 60);
      if (rainWanted) startRainNodes();
    },
    stop() {
      clearInterval(timer); timer = null;
      feverOn = false; rainWanted = false;
      sentinel(false);
      stopRainNodes();
      const c = cathedralNodes;
      cathedralNodes = null;
      if (out) {
        const o = out, b = bus, bn = band, d = dry, w = wet;
        out = null; band = null; dry = null; wet = null;
        o.gain.cancelScheduledValues(ctx.currentTime);
        o.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
        setTimeout(() => {
          cleanupCathedralAir(c);
          try { d?.disconnect(); w?.disconnect(); bn?.disconnect(); o.disconnect(); } catch (_) {}
          releaseBus(b);
        }, 900);
      } else {
        cleanupCathedralAir(c);
      }
    },
    energy(v) { target = v; },
    sentinel,
    shatter() {
      if (!ctx || !out || !kit) return;
      const t = ctx.currentTime;
      hit(t, 0.18, 0.19, 3900, 1.1);
      hit(t + 0.046, 0.24, 0.12, 1650, 2.6);
      for (let i = 0; i < 5; i++) {
        const f = hz(62) * (i + 2), at = t + i * 0.046;
        shimmer(f, at, 0.79 - i * 0.07, 0.064 - i * 0.007);
        shimmer(f * 2.013, at, 0.26, 0.012);
      }
    },
    fever(on) {
      const nextOn = !!on;
      if (nextOn === feverOn) return;
      feverOn = nextOn;
      if (feverOn && ctx && out && dry && wet) {
        const now = ctx.currentTime;
        shimmer(hz(86), now, 0.36, 0.03);
        shimmer(hz(93), now + 0.06, 0.42, 0.025);
      }
    },
    duck(on) { quiet = on ? 0.3 : 1; if (out) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(0.75 * quiet, ctx.currentTime, 0.15); } },
    sweep(up) { // stones flying in, or falling
      if (!ctx || !out) return;
      for (let i = 0; i < 9; i++) hit(ctx.currentTime + i * 0.055, 0.09, 0.16, up ? 260 + i * 70 : 620 - i * 50, 2.4);
    },
    coin(n) { if (ctx && out) ping(hz(81 + [0, 2, 5, 7, 9, 12][Math.min(5, n)]), ctx.currentTime, 0.2, 0.09); }, // up the scale of the tune
    jump() { if (ctx && out) hit(ctx.currentTime, 0.16, 0.12, 900, 0.7); },
    whoosh() { // crisp airy bandpass noise sweep + subtle harmonic ping for Slide & Acrobat Combo
      if (!ctx || !out || !kit) return;
      const t = ctx.currentTime;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = kit.noise;
      f.type = 'bandpass'; f.Q.value = 1.8;
      f.frequency.setValueAtTime(520, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + 0.1);
      f.frequency.exponentialRampToValueAtTime(1150, t + 0.21);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.21);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t, Math.random() * 0.4, 0.23);
      ping(hz(86), t + 0.02, 0.18, 0.048);
      ping(hz(93), t + 0.055, 0.15, 0.026);
    },
    rain(on) {
      rainWanted = !!on;
      if (rainWanted) startRainNodes();
      else stopRainNodes();
    },
    land() { // subtle crisp stone landing thud on touchdown
      if (!ctx || !out || !kit) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(145, t);
      o.frequency.exponentialRampToValueAtTime(56, t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.095);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.11);
      hit(t, 0.055, 0.095, 580, 1.4);
      hit(t, 0.024, 0.042, 1650, 2.2);
    },
    step() { if (ctx && out) hit(ctx.currentTime, 0.035, 0.05, 420, 1.6); },
  };
}
