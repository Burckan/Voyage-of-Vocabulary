// "Eight Islands": the music of the voyage, played live by the browser, so it needs no file and can follow the game.
// A slow sea dance in six-eight time, in G with the soft F of old sailors' tunes: a cittern, a hammered dulcimer, a small
// squeeze box and a hand drum over the wash of the sea. The strings are worked out once, on the first start.
// While the player reads there is the sea, a thin cittern and a soft bass. The tune comes in when the sails fill.
const RATE = 24000, EIGHTH = 60 / 252;
const hz = n => 440 * 2 ** ((n - 69) / 12);
const degree = d => 67 + 12 * Math.floor(d / 7) + [0, 2, 4, 5, 7, 9, 10][((d % 7) + 7) % 7]; // 0 is G4
const CHORDS = { G: [43, 59, 62, 67, 71], Gb: [47, 59, 62, 67, 71], F: [41, 57, 60, 65, 69], C: [48, 60, 64, 67, 72], Ce: [40, 60, 64, 67, 72], Em: [40, 59, 64, 67, 71], Dm: [50, 57, 62, 65, 69] };
// Eight bars a section, six eighths a bar; a dot lets the last note ring.
const SECTIONS = {
  a: ['G Gb F C G Em F G', '4 . 2 0 . 2 | 4 . 5 4 . 2 | 3 . 1 -1 . 1 | 3 . 4 3 . . | 4 . 2 0 . 2 | 4 . 5 7 . 5 | 6 . 5 3 . 1 | 0 . . . . .'],
  b: ['C G F Ce Em G F G', '7 . 5 3 . 5 | 4 . 2 4 . . | 6 . 3 1 . 3 | 5 . 3 5 . . | 7 . 8 9 . 7 | 4 . 5 4 . 2 | 3 . 1 -1 . 1 | 0 . . . . .'],
  c: ['Em Dm C G Em Dm F G', '5 . . 7 . 5 | 4 . . 1 . . | 3 . . 5 . 3 | 2 . . . . . | 5 . . 7 . 9 | 8 . . 4 . . | 6 . 5 3 . 1 | 0 . . . . .'],
};
const BARS = [...'abcbab'].flatMap(s => { const tune = SECTIONS[s][1].split('|').map(b => b.trim().split(/\s+/).map(x => (x === '.' ? null : Number(x)))); return SECTIONS[s][0].split(' ').map((c, i) => ({ chord: CHORDS[c], tune: tune[i], last: i === 7 })); });
const PICK = [[1, 3, 2, 4, 3, 2], [1, 2, 3, 4, 2, 3]], THIN = [1, 0, 1, 1, 0, 0], ACCENT = [1, 0.6, 0.72, 0.9, 0.6, 0.72], FEVER_ARP = [1, 3, 4, 2, 4, 3];

// A plucked string: a burst of noise goes round a loop as long as the string and loses its high tones on the way.
function string(freq, seconds, { bright, ring, pick }) {
  const size = Math.floor(seconds * RATE), y = new Float32Array(size), soft = 0.5 - bright * 0.32;
  const whole = RATE / freq - soft, loop = Math.floor(whole - 0.1), rest = whole - loop, c = (1 - rest) / (1 + rest);
  const keep = Math.pow(0.001, 1 / (freq * ring)), burst = new Float32Array(loop); let low = 0, sum = 0;
  for (let i = 0; i < loop; i++) { low += (Math.random() * 2 - 1 - low) * (0.3 + bright * 0.5); burst[i] = low; sum += low; }
  const comb = Math.max(1, Math.floor(loop * pick)); let before = 0, passed = 0, peak = 0;
  for (let i = 0; i < size; i++) {
    const x = i < loop ? burst[i] - sum / loop - (i >= comb ? burst[i - comb] - sum / loop : 0) : 0, a = i >= loop ? y[i - loop] : 0, b = i > loop ? y[i - loop - 1] : 0, damped = keep * ((1 - soft) * a + soft * b);
    passed = c * damped + before - c * passed; before = damped; y[i] = x + passed;
  }
  for (let i = 0; i < size; i++) peak = Math.max(peak, Math.abs(y[i]));
  const fade = Math.floor(RATE * 0.06); for (let i = 0; i < size; i++) y[i] *= (i < 24 ? i / 24 : 1) * (i > size - fade ? (size - i) / fade : 1) / peak;
  return y;
}
function pair(freq, seconds, tone, apart) { const a = string(freq * 2 ** (-apart / 2400), seconds, tone), b = string(freq * 2 ** (apart / 2400), seconds, tone); return a.map((v, i) => (v + b[i]) * 0.5); }
function sound(seconds, f) { const y = new Float32Array(Math.floor(seconds * RATE)); for (let i = 0; i < y.length; i++) y[i] = f(i / RATE) * Math.min(1, (y.length - i) / 200); return y; }
const random = () => Math.random() * 2 - 1;
function makeKit(ctx) {
  const store = data => { const b = ctx.createBuffer(1, data.length, RATE); b.getChannelData(0).set(data); return b; }, kit = { cittern: {}, tune: {}, bass: {} };
  for (const { chord, tune } of BARS) {
    for (const n of [chord[0], chord[0] + 7]) kit.bass[n] ||= store(string(hz(n), 1.4, { bright: 0.1, ring: 1.6, pick: 0.3 }));
    for (const n of chord.slice(1)) kit.cittern[n] ||= store(pair(hz(n), 1.3, { bright: 0.5, ring: 1.3, pick: 0.14 }, 7));
    for (const d of tune) if (d !== null) for (const n of [degree(d), degree(d) + 12]) kit.tune[n] ||= store(pair(hz(n), 1.8, { bright: 0.7, ring: 2.1, pick: 0.12 }, 5));
  }
  let phase = 0, low = 0, high = 0;
  kit.dum = store(sound(0.45, t => { phase += (68 + 40 * Math.exp(-t * 30)) / RATE * 6.2832; low += (random() - low) * 0.1; return (Math.sin(phase) + 0.25 * Math.sin(phase * 1.6) * Math.exp(-t * 18)) * Math.exp(-t * 10) * 0.85 + low * Math.exp(-t * 55) * 0.6; }));
  kit.tap = store(sound(0.12, t => { const r = random(); high += (r - high) * 0.4; return (r - high) * Math.exp(-t * 70) * 0.55 + Math.sin(t * 6.2832 * 300) * Math.exp(-t * 50) * 0.4; }));
  kit.room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = kit.room.getChannelData(c); let v = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate; v += (random() - v) * (0.5 * Math.exp(-t * 2.6) + 0.05); d[i] = v * Math.exp(-t * 4.4) * Math.min(1, t / 0.01); } }
  // The sea: four seconds of dark noise whose end melts into its beginning.
  const n = ctx.sampleRate * 4, over = ctx.sampleRate; kit.sea = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const raw = new Float32Array(n + over), d = kit.sea.getChannelData(c); let v = 0; for (let i = 0; i < raw.length; i++) { v += (random() - v) * 0.09; raw[i] = v; } for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; d[i] = raw[i] * Math.sqrt(k) + (i < over ? raw[n + i] * Math.sqrt(1 - k) : 0); } }
  // Warm ocean rain bed (two-pole smoothed, never harsh static white noise) + soft raindrop impulse.
  kit.rainBed = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const raw = new Float32Array(n + over), d = kit.rainBed.getChannelData(c); let v1 = 0, v2 = 0; for (let i = 0; i < raw.length; i++) { v1 += (random() - v1) * 0.16; v2 += (v1 - v2) * 0.22; raw[i] = v2; } for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; d[i] = raw[i] * Math.sqrt(k) + (i < over ? raw[n + i] * Math.sqrt(1 - k) : 0); } }
  const dropLen = Math.floor(ctx.sampleRate * 0.045); kit.drop = ctx.createBuffer(1, dropLen, ctx.sampleRate);
  { const d = kit.drop.getChannelData(0); let v = 0; for (let i = 0; i < dropLen; i++) { const t = i / ctx.sampleRate, att = Math.min(1, t / 0.0025); v += (random() - v) * 0.28; d[i] = v * att * Math.exp(-t * 95); } }
  return kit;
}
export function createSound(getContext) {
  let ctx = null, kit = null, kitFor = null, out = null, dry = null, wet = null, fxOut = null, sea = null, timer = null, step = 0, next = 0, level = 0, target = 0.25, quiet = 1, singing = false, feverOn = false, feverMix = 0;
  let bossOn = false, strings = null, effectsBus = null;
  let rainOn = false, rainBus = null, rainBed = null, rainLfo = null, rainTimer = null;
  const RAIN_VOL = 0.042;
  const state = { music: true, effects: true };
  const canRain = () => state.music && state.effects;
  const fxGain = () => (state.effects ? (quiet < 1 ? 0.45 : 1) : 0);
  function syncEffectsGain(tau = 0.08) {
    if (!effectsBus || !kitFor) return;
    effectsBus.gain.cancelScheduledValues?.(kitFor.currentTime);
    effectsBus.gain.setTargetAtTime(fxGain(), kitFor.currentTime, tau);
  }
  const ready = () => {
    ctx = getContext(); if (!ctx) return false;
    if (kitFor !== ctx) {
      kit = makeKit(ctx); kitFor = ctx;
      if (ctx.createDynamicsCompressor) {
        fxOut = ctx.createDynamicsCompressor();
        fxOut.threshold.value = -10; fxOut.knee.value = 12; fxOut.ratio.value = 6; fxOut.attack.value = 0.003; fxOut.release.value = 0.12;
        fxOut.connect(ctx.destination);
      } else fxOut = ctx.destination;
      // 29.12.2026 — Fade scheduled chime tails on mute without touching the score or rain.
      effectsBus = ctx.createGain();
      effectsBus.gain.value = fxGain();
      effectsBus.connect(fxOut);
    }
    return true;
  };
  function syncRainGain() {
    if (!rainBus || !ctx) return;
    const goal = rainOn && canRain() ? RAIN_VOL * quiet : 0;
    rainBus.gain.cancelScheduledValues(ctx.currentTime);
    rainBus.gain.setTargetAtTime(goal, ctx.currentTime, 0.18);
  }
  function rainDrop(at) {
    if (!rainBus || !ctx || !kit) return;
    const t = Math.max(ctx.currentTime, at);
    if (Math.random() < 0.22) {
      // Soft water-plip harmonic droplet
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      const f0 = 560 + Math.random() * 440;
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (1.28 + Math.random() * 0.25), t + 0.036);
      f.type = 'lowpass'; f.frequency.value = 1550; f.Q.value = 0.5;
      const v = 0.18 + Math.random() * 0.16;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.042);
      o.connect(f); f.connect(g);
      let end = g;
      if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = (Math.random() * 2 - 1) * 0.65; g.connect(end); }
      end.connect(rainBus); o.start(t); o.stop(t + 0.048);
      return;
    }
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = kit.drop;
    bp.type = 'bandpass'; bp.frequency.value = 640 + Math.random() * 1150; bp.Q.value = 2.0 + Math.random() * 1.8;
    lp.type = 'lowpass'; lp.frequency.value = 1850; lp.Q.value = 0.5;
    g.gain.value = 0.45 + Math.random() * 0.5;
    src.connect(bp); bp.connect(lp); lp.connect(g);
    let end = g;
    if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = (Math.random() * 2 - 1) * 0.72; g.connect(end); }
    end.connect(rainBus); src.start(t);
  }
  function rainTick() {
    if (!rainOn || !canRain() || !rainBus || !ctx || ctx.state !== 'running') return;
    const count = 2 + (Math.random() < 0.55 ? 1 : 0);
    for (let i = 0; i < count; i++) rainDrop(ctx.currentTime + Math.random() * 0.13);
  }
  function startRain() {
    if (rainBus || !canRain() || !ready()) return;
    rainBus = ctx.createGain();
    rainBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    rainBus.connect(fxOut || ctx.destination);
    rainBus.gain.setTargetAtTime(RAIN_VOL * quiet, ctx.currentTime, 0.35);
    // Warm filtered coastal rain patter bed (bandpass + lowpass, gently modulated so it breathes)
    const bed = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), bg = ctx.createGain();
    const lfo = ctx.createOscillator(), lfoDepth = ctx.createGain();
    bed.buffer = kit.rainBed; bed.loop = true;
    bp.type = 'bandpass'; bp.frequency.value = 920; bp.Q.value = 0.65;
    lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 0.5;
    bg.gain.value = 0.52;
    lfo.frequency.value = 0.09; lfoDepth.gain.value = 160;
    lfo.connect(lfoDepth); lfoDepth.connect(bp.frequency);
    bed.connect(bp); bp.connect(lp); lp.connect(bg); bg.connect(rainBus);
    bed.start(); lfo.start();
    rainBed = { bed, lfo, nodes: [bed, bp, lp, bg, lfo, lfoDepth] }; rainLfo = lfo;
    rainTimer = setInterval(rainTick, 130);
  }
  function stopRain(keepWanted = false) {
    if (!keepWanted) rainOn = false;
    clearInterval(rainTimer); rainTimer = null;
    if (rainBus) {
      const rb = rainBus, bed = rainBed, lfo = rainLfo;
      rainBus = null; rainBed = null; rainLfo = null;
      if (ctx) { rb.gain.cancelScheduledValues(ctx.currentTime); rb.gain.setTargetAtTime(0, ctx.currentTime, 0.14); }
      setTimeout(() => {
        try { bed?.bed?.stop(); lfo?.stop(); } catch (_) {}
        if (bed?.nodes) for (const n of bed.nodes) { try { n.disconnect(); } catch (_) {} }
        try { rb.disconnect(); } catch (_) {}
      }, 800);
    }
  }
  function syncRain() {
    if (rainOn && canRain()) {
      if (!rainBus) startRain();
      else syncRainGain();
    } else if (rainBus) {
      stopRain(true);
    }
  }
  function play(buffer, t, volume, side = 0, echo = 0.3) {
    const src = ctx.createBufferSource(), g = ctx.createGain(); let end = g; src.buffer = buffer; g.gain.value = volume; src.connect(g);
    if (side && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = side; g.connect(end); }
    end.connect(dry); if (echo) { const e = ctx.createGain(); e.gain.value = echo; end.connect(e); e.connect(wet); } src.start(Math.max(ctx.currentTime, t));
  }
  // The squeeze box: two reeds a hair apart with the edge taken off.
  function reed(n, t, length, volume, side = 0.15) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500 + feverMix * 650; f.Q.value = 0.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + 0.05); g.gain.setValueAtTime(volume, t + Math.max(0.06, length - 0.07)); g.gain.linearRampToValueAtTime(0.0001, t + length + 0.05); f.connect(g);
    let end = g; if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = side; g.connect(end); } end.connect(dry); end.connect(wet);
    for (const cents of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(n); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + length + 0.07); }
  }
  // Tradewind Fever harmonic shimmer: soft low-passed upper chime routed through the compressed music bus.
  function shimmer(n, t, length, volume, side = 0) {
    if (!out || !dry || !wet || !ctx) return;
    const start = Math.max(ctx.currentTime, t), o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(hz(n > 96 ? n - 12 : n), start);
    f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 0.4;
    g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(volume, start + 0.018); g.gain.exponentialRampToValueAtTime(0.0002, start + length); g.gain.linearRampToValueAtTime(0.00001, start + length + 0.02);
    o.connect(f); f.connect(g);
    let end = g; if (side && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = side; g.connect(end); }
    end.connect(dry); const e = ctx.createGain(); e.gain.value = 0.55; end.connect(e); e.connect(wet);
    o.start(start); o.stop(start + length + 0.03);
  }
  // 29.12.2026 — Bowed bass shares the six-eight clock and the voice ducking
  // bus. A short release silences even notes already scheduled by tick().
  function boss(on) {
    bossOn = !!on;
    sea?.setBoss?.(bossOn);
    if (!bossOn && strings) {
      const bus = strings;
      strings = null;
      if (ctx) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
      setTimeout(() => { try { bus.disconnect(); } catch (_) {} }, 180);
    }
  }
  // Subtle multi-layered ocean tide + coastal/crypt breeze bed, smoothly filtered so it breathes without clipping.
  function startAmbientBed() {
    const t = ctx.currentTime, sources = [], nodes = [];
    const tide = ctx.createBufferSource(), tideLp = ctx.createBiquadFilter(), tideGain = ctx.createGain();
    const swell = ctx.createOscillator(), swellAmp = ctx.createGain(), swellCut = ctx.createGain();
    tide.buffer = kit.sea; tide.loop = true;
    tideLp.type = 'lowpass'; tideLp.frequency.value = bossOn ? 380 : 480; tideLp.Q.value = 0.65;
    tideGain.gain.value = 0.145;
    swell.type = 'sine'; swell.frequency.value = 0.11;
    swellAmp.gain.value = 0.062;
    swellCut.gain.value = 175;
    swell.connect(swellAmp); swellAmp.connect(tideGain.gain);
    swell.connect(swellCut); swellCut.connect(tideLp.frequency);
    tide.connect(tideLp); tideLp.connect(tideGain); tideGain.connect(out);
    tide.start(t); swell.start(t);
    sources.push(tide, swell);
    nodes.push(tide, tideLp, tideGain, swell, swellAmp, swellCut);

    const breeze = ctx.createBufferSource(), breezeBp = ctx.createBiquadFilter(), breezeLp = ctx.createBiquadFilter();
    const breezeGain = ctx.createGain(), breezeWet = ctx.createGain();
    const airLfo = ctx.createOscillator(), airAmp = ctx.createGain(), airCut = ctx.createGain();
    breeze.buffer = kit.sea; breeze.loop = true;
    breezeBp.type = 'bandpass'; breezeBp.frequency.value = bossOn ? 520 : 760; breezeBp.Q.value = 0.85;
    breezeLp.type = 'lowpass'; breezeLp.frequency.value = bossOn ? 1150 : 1550; breezeLp.Q.value = 0.5;
    breezeGain.gain.value = 0.04;
    breezeWet.gain.value = 0.24;
    airLfo.type = 'sine'; airLfo.frequency.value = 0.067;
    airAmp.gain.value = 0.02;
    airCut.gain.value = 210;
    airLfo.connect(airAmp); airAmp.connect(breezeGain.gain);
    airLfo.connect(airCut); airCut.connect(breezeBp.frequency);
    breeze.connect(breezeBp); breezeBp.connect(breezeLp); breezeLp.connect(breezeGain);
    let breezeEnd = breezeGain;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner(), panDepth = ctx.createGain();
      pan.pan.value = 0; panDepth.gain.value = 0.28;
      airLfo.connect(panDepth); panDepth.connect(pan.pan);
      breezeGain.connect(pan);
      breezeEnd = pan;
      nodes.push(pan, panDepth);
    }
    breezeEnd.connect(out);
    breezeEnd.connect(breezeWet);
    breezeWet.connect(wet);
    breeze.start(t, 1.7); airLfo.start(t);
    sources.push(breeze, airLfo);
    nodes.push(breeze, breezeBp, breezeLp, breezeGain, breezeWet, airLfo, airAmp, airCut);

    return {
      setBoss(on) {
        if (!ctx) return;
        const now = ctx.currentTime;
        tideLp.frequency.setTargetAtTime(on ? 380 : 480, now, 0.35);
        breezeBp.frequency.setTargetAtTime(on ? 520 : 760, now, 0.35);
        breezeLp.frequency.setTargetAtTime(on ? 1150 : 1550, now, 0.35);
      },
      cleanup() {
        for (const s of sources) { try { s.stop(); } catch (_) {} }
        for (const n of nodes) { try { n.disconnect(); } catch (_) {} }
      },
    };
  }
  function lowStrings(n, at, strong) {
    if (!strings) { strings = ctx.createGain(); strings.connect(dry); }
    const f = ctx.createBiquadFilter(), g = ctx.createGain(), amplitude = strong ? 0.035 : 0.024;
    f.type = 'lowpass'; f.Q.value = 0.56;
    f.frequency.setValueAtTime(280, at); f.frequency.linearRampToValueAtTime(590, at + 0.11);
    f.frequency.exponentialRampToValueAtTime(200, at + 0.49);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(amplitude, at + 0.085);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.58);
    f.connect(g); g.connect(strings);
    for (const cents of [-4, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = hz(n - 12); o.detune.value = cents;
      o.connect(f); o.start(at); o.stop(at + 0.61);
    }
  }
  function beat(t) { // one eighth note
    const h = step % 6;
    if (h === 0) { if (!singing && target > 0.52) { singing = true; step = Math.ceil(step / 48) * 48; } else if (singing && (target < 0.1 || (target <= 0.52 && step % 12 === 0))) singing = false; }
    const bars = Math.floor(step / 6), bar = BARS[bars % BARS.length], chord = bar.chord, touch = () => 0.9 + Math.random() * 0.2, human = () => t + Math.random() * 0.008;
    if (bossOn && state.music && (h === 0 || h === 3)) lowStrings(chord[0], t, h === 0);
    if (level > 0.34 || THIN[h]) play(kit.cittern[chord[PICK[bars % 2][h]]], human(), (0.11 + level * 0.07) * ACCENT[h] * touch(), -0.3);
    if (h === 0) play(kit.bass[chord[0]], t, 0.25 + level * 0.08, 0, 0.08); else if (h === 3 && level > 0.35) play(kit.bass[chord[0] + 7], t, 0.14 + level * 0.06, 0, 0.08);
    if (h === 0 && level > 0.55) for (const n of chord.slice(1, 4)) reed(n, t, EIGHTH * 5.6, 0.007 + level * 0.005, -0.1);
    const d = bar.tune[h];
    if (singing && d !== null) { let len = 1; while (h + len < 6 && bar.tune[h + len] === null) len++; play(kit.tune[degree(d) + 12], human(), 0.12 + level * 0.05 + (len > 1 ? 0.03 : 0), 0.24, 0.5); if (level > 0.5) reed(degree(d) + 12, t, EIGHTH * len * 0.94, 0.012 + level * 0.008); }
    else if (h === 0 && d !== null && bars % 2 === 0) play(kit.tune[degree(d) + 12], human(), 0.06, 0.24, 0.9);
    if (feverMix > 0.02) {
      if (h === 0 || h === 2 || h === 3 || h === 5) shimmer(chord[FEVER_ARP[h]] + 12, human(), h % 3 === 0 ? 0.52 : 0.36, (0.013 + level * 0.008) * ACCENT[h] * feverMix, h < 3 ? -0.32 : 0.32);
      if (h === 0 || (h === 3 && level > 0.45)) shimmer(chord[3] + 24, human(), 0.55, 0.01 * feverMix, h === 0 ? 0.22 : -0.22);
      if (singing && d !== null && (h === 0 || h === 3)) shimmer(degree(d) + 24, human(), 0.42, 0.009 * feverMix, 0.26);
    }
    if (level > 0.4) { if (h === 0) play(kit.dum, t, 0.3 * level, 0, 0.12); if (h === 3) play(kit.dum, t, 0.2 * level, 0, 0.12); if (h === 2 || h === 5) play(kit.tap, t, 0.12 * level * touch(), 0.14, 0.25); if (level > 0.75 && (h === 1 || h === 4)) play(kit.tap, t, 0.06 * level, 0.14, 0.2); }
    step += 1;
  }
  function tick() { if (!ctx || ctx.state !== 'running') return; if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05; while (next < ctx.currentTime + 0.18) { level += (target - level) * (target > level ? 0.28 : 0.16); feverMix += ((feverOn ? 1 : 0) - feverMix) * (feverOn ? 0.18 : 0.15); if (feverMix < 0.005 && !feverOn) feverMix = 0; beat(next); next += EIGHTH; } }
  // ---------- effects ----------
  function connectPan(node, side, dest) {
    if (side && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = side;
      node.connect(p);
      p.connect(dest);
      return p;
    }
    node.connect(dest);
    return null;
  }
  function cleanupOnEnd(src, nodes) {
    src.onended = () => {
      for (const n of nodes) {
        if (n) try { n.disconnect(); } catch (_) {}
      }
    };
  }
  function ping(freq, at, length, volume, type = 'triangle', slide = 1) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0002, t + length); g.gain.linearRampToValueAtTime(0.00001, t + length + 0.02);
    o.connect(g); g.connect(effectsBus); cleanupOnEnd(o, [o, g]); o.start(t); o.stop(t + length + 0.03);
  }
  function warmPing(freq, at, length, volume, { type = 'triangle', slide = 1, cutoff = 2800, attack = 0.014, pan = 0, q = 0.5 } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
    f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + attack); g.gain.exponentialRampToValueAtTime(0.0002, t + length); g.gain.linearRampToValueAtTime(0.00001, t + length + 0.02);
    o.connect(f); f.connect(g);
    const p = connectPan(g, pan, effectsBus);
    cleanupOnEnd(o, [o, f, g, p]);
    o.start(t); o.stop(t + length + 0.03);
  }
  function brassSwell(freq, at, length, volume, { cutoffFrom = 220, cutoffTo = 920, attack = 0.28, slide = 1, pan = 0 } = {}) {
    const t = ctx.currentTime + at, f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.Q.value = 0.72;
    f.frequency.setValueAtTime(cutoffFrom, t);
    f.frequency.exponentialRampToValueAtTime(cutoffTo, t + Math.min(length * 0.55, attack + 0.16));
    f.frequency.exponentialRampToValueAtTime(Math.max(90, cutoffFrom * 0.85), t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0002, t + length);
    g.gain.linearRampToValueAtTime(0.00001, t + length + 0.02);
    f.connect(g);
    const p = connectPan(g, pan, effectsBus);
    const oscs = [-5.5, 5.5].map(cents => {
      const o = ctx.createOscillator(), f0 = freq * 2 ** (cents / 1200);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t);
      if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f0 * slide, t + length);
      o.connect(f);
      return o;
    });
    cleanupOnEnd(oscs[1], [...oscs, f, g, p]);
    for (const o of oscs) { o.start(t); o.stop(t + length + 0.03); }
  }
  function wash(at, length, volume, from, to, q = 0.8, pan = 0) {
    const t = ctx.currentTime + at, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = kit.sea; n.loop = true; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + length * 0.18); g.gain.exponentialRampToValueAtTime(0.0006, t + length);
    n.connect(f); f.connect(g);
    const p = connectPan(g, pan, effectsBus);
    cleanupOnEnd(n, [n, f, g, p]);
    n.start(t, Math.random() * 3); n.stop(t + length + 0.05);
  }
  function thump(at, volume) {
    const b = ctx.createBufferSource(), g = ctx.createGain();
    b.buffer = kit.dum; g.gain.value = volume;
    b.connect(g); g.connect(effectsBus);
    cleanupOnEnd(b, [b, g]);
    b.start(ctx.currentTime + at);
  }
  function tapHit(at, volume, freq = 1650, q = 1.8, pan = 0) {
    const b = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    b.buffer = kit.tap;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = volume;
    b.connect(f); f.connect(g);
    const p = connectPan(g, pan, effectsBus);
    cleanupOnEnd(b, [b, f, g, p]);
    b.start(ctx.currentTime + at);
  }
  const effect = f => (...a) => { if (state.effects && ready() && ctx.state === 'running') f(...a); };
  const api = {
    get music() { return state.music; },
    set music(v) { state.music = !!v; syncRain(); },
    get effects() { return state.effects; },
    set effects(v) {
      state.effects = !!v;
      syncEffectsGain(0.005);
      syncRain();
    },
    start() {
      if (timer || !state.music || !ready()) return;
      out = ctx.createGain(); out.gain.value = 0; out.connect(fxOut || ctx.destination); out.gain.linearRampToValueAtTime(1.05 * quiet, ctx.currentTime + 1.4);
      dry = ctx.createGain(); dry.connect(out); wet = ctx.createConvolver(); wet.buffer = kit.room; wet.connect(out);
      sea = startAmbientBed();
      next = ctx.currentTime + 0.15; step = 0; singing = false; level = 0; feverMix = 0; timer = setInterval(tick, 60);
    },
    boss,
    stop() {
      boss(false); clearInterval(timer); timer = null; feverOn = false; feverMix = 0; stopRain(false);
      if (out) {
        const o = out, d = dry, w = wet, s = sea;
        out = null; dry = null; wet = null; sea = null;
        o.gain.cancelScheduledValues(ctx.currentTime);
        o.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
        setTimeout(() => {
          try { s?.cleanup(); } catch (_) {}
          try { d?.disconnect(); w?.disconnect(); o.disconnect(); } catch (_) {}
        }, 1100);
      }
    },
    rain(on) {
      rainOn = !!on;
      if (rainOn) syncRain();
      else stopRain(false);
    },
    energy(v) { target = v; },
    fever(on) { feverOn = !!on; if (!feverOn) feverMix = Math.min(feverMix, 0.15); },
    duck(on) { quiet = on ? 0.3 : 1; if (out) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(1.05 * quiet, ctx.currentTime, 0.15); } syncEffectsGain(0.12); syncRainGain(); },
    tap: effect(() => ping(520, 0, 0.07, 0.05)),
    menuMove: effect(() => {
      tapHit(0, 0.046, 1750, 2.2);
      warmPing(hz(79), 0.002, 0.052, 0.050, { type: 'sine', slide: 1.09, cutoff: 2500, attack: 0.002 });
      warmPing(hz(91), 0.003, 0.028, 0.017, { type: 'triangle', cutoff: 3400, attack: 0.002 });
    }),
    menuSelect: effect(() => {
      tapHit(0, 0.056, 1550, 1.9);
      warmPing(hz(62), 0, 0.075, 0.034, { type: 'sine', slide: 0.96, cutoff: 700, attack: 0.003 });
      warmPing(hz(74), 0, 0.21, 0.072, { type: 'triangle', cutoff: 2700, attack: 0.004, pan: -0.1 });
      warmPing(hz(81), 0.015, 0.23, 0.056, { type: 'sine', cutoff: 3200, attack: 0.006, pan: 0.12 });
      warmPing(hz(86), 0.024, 0.17, 0.021, { type: 'sine', cutoff: 3600, attack: 0.006 });
    }),
    moveBack: effect(() => {
      tapHit(0, 0.048, 1220, 2.1);
      warmPing(hz(79), 0, 0.068, 0.046, { type: 'triangle', slide: 0.88, cutoff: 2100, attack: 0.003, pan: 0.1 });
      warmPing(hz(74), 0.036, 0.10, 0.042, { type: 'sine', slide: 0.94, cutoff: 1850, attack: 0.004, pan: -0.1 });
    }),
    slash: effect((crit = false) => {
      wash(0, 0.13, 0.78, 860, 5200, 0.75, -0.18);
      wash(0.032, 0.20, 0.68, 4200, 320, 0.9, 0.18);
      tapHit(0.044, 0.14, 1950, 1.3);
      warmPing(138, 0.046, 0.11, 0.072, { type: 'sine', slide: 0.48, cutoff: 420, attack: 0.003 });
      warmPing(1660, 0.046, 0.23, 0.046, { type: 'sine', slide: 0.88, cutoff: 3400, attack: 0.002 });
      ping(2480, 0.050, 0.16, 0.020, 'sine', 0.976);
      if (crit) {
        thump(0.048, 0.26);
        warmPing(118, 0.045, 0.28, 0.19, { type: 'sine', slide: 0.36, cutoff: 260, attack: 0.003 });
        wash(0.055, 0.34, 0.24, 2200, 4800, 1.4);
        const pans = [-0.34, 0.34, -0.2, 0.2];
        [79, 83, 86, 91].forEach((note, i) => {
          const at = 0.056 + i * 0.018;
          warmPing(hz(note), at, 0.46 + i * 0.05, 0.042 - i * 0.004, { type: 'triangle', cutoff: 3200 + i * 280, attack: 0.006, pan: pans[i] });
          warmPing(hz(note) * 2.004, at + 0.008, 0.34, 0.015, { type: 'sine', cutoff: 4600, attack: 0.008, pan: -pans[i] });
        });
      }
    }),
    shield: effect(() => {
      tapHit(0, 0.11, 2100, 1.8);
      warmPing(165, 0, 0.14, 0.09, { type: 'sine', slide: 0.62, cutoff: 420, attack: 0.003 });
      [76, 83].forEach((note, i) => {
        const side = i ? 0.22 : -0.22;
        warmPing(hz(note), 0, 0.58, 0.058, { type: 'triangle', cutoff: 2600, attack: 0.006, pan: side });
        warmPing(hz(note - 12), 0.006, 0.42, 0.032, { type: 'sawtooth', cutoff: 980, attack: 0.014, slide: 1.003, pan: -side * 0.5 });
        warmPing(hz(note) * 2.005, 0.016, 0.62, 0.022, { type: 'sine', cutoff: 4400, attack: 0.005, slide: 1.003, pan: -side });
        warmPing(hz(note) * 2.756, 0.008, 0.28, 0.011, { type: 'sine', cutoff: 5200, attack: 0.003 });
      });
    }),
    bossRoar: effect(() => {
      thump(0.02, 0.24);
      warmPing(68, 0, 1.72, 0.22, { type: 'sine', slide: 0.72, cutoff: 220, attack: 0.18 });
      warmPing(136, 0, 1.48, 0.074, { type: 'sawtooth', slide: 0.74, cutoff: 580, attack: 0.17, pan: -0.28 });
      warmPing(137.4, 0.012, 1.48, 0.070, { type: 'sawtooth', slide: 0.74, cutoff: 620, attack: 0.19, pan: 0.28 });
      warmPing(204, 0.045, 1.26, 0.055, { type: 'sawtooth', slide: 0.75, cutoff: 920, attack: 0.22 });
      warmPing(271, 0.09, 0.96, 0.025, { type: 'triangle', slide: 0.78, cutoff: 1100, attack: 0.20 });
      wash(0.015, 1.62, 0.80, 580, 84, 0.75);
      wash(0.06, 0.95, 0.32, 1180, 260, 1.2);
    }),
    phaseShift: effect(() => {
      thump(0, 0.25);
      wash(0, 1.35, 0.52, 220, 1950, 0.95);
      brassSwell(hz(43), 0, 1.45, 0.115, { cutoffFrom: 180, cutoffTo: 560, attack: 0.30 });
      brassSwell(hz(50), 0.04, 1.38, 0.070, { cutoffFrom: 240, cutoffTo: 860, attack: 0.32, pan: -0.26 });
      brassSwell(hz(55), 0.08, 1.32, 0.056, { cutoffFrom: 300, cutoffTo: 1080, attack: 0.34, pan: 0.26 });
      [67, 74, 77, 81, 86].forEach((note, i) => {
        const at = 0.26 + i * 0.045, side = (i - 2) * 0.18;
        warmPing(hz(note), at, 0.68 + i * 0.06, 0.040 - i * 0.003, { type: 'triangle', cutoff: 3000 + i * 260, attack: 0.018, pan: side });
        warmPing(hz(note) * 2.004, at + 0.018, 0.52, 0.016, { type: 'sine', cutoff: 4800, attack: 0.022, pan: -side });
      });
    }),
    relic: effect(() => {
      warmPing(hz(67), 0, 0.85, 0.052, { type: 'sine', cutoff: 1400, attack: 0.01 });
      [79, 83, 86, 91, 95].forEach((note, i) => {
        const at = i * 0.068, side = -0.34 + i * 0.17;
        warmPing(hz(note), at, 0.56 + i * 0.11, 0.058 - i * 0.004, { type: 'triangle', cutoff: 3100 + i * 240, attack: 0.005, pan: side });
        warmPing(hz(note) * 2, at + 0.003, 0.22 + i * 0.03, 0.021 - i * 0.002, { type: 'sine', cutoff: 4800, attack: 0.003, slide: 1.001, pan: side });
      });
      warmPing(hz(98), 0.34, 0.72, 0.016, { type: 'sine', cutoff: 4600, attack: 0.025, slide: 1.002 });
    }),
    sail: effect(() => { wash(0, 0.7, 0.9, 300, 1300); }),
    right: effect(n => { const base = 67 + Math.min(5, Math.max(0, n || 0)); [0, 4, 7, 12].forEach((k, i) => warmPing(hz(base + k), i * 0.068, 0.38, 0.072 - i * 0.005, { cutoff: 2600 })); }),
    repair: effect(() => { [[67, 0.36, 0.064], [71, 0.42, 0.066], [74, 0.48, 0.068], [79, 0.72, 0.072]].forEach(([m, len, vol], i) => warmPing(hz(m), i * 0.075, len, vol, { cutoff: 3100 })); ping(hz(91), 0.225, 0.52, 0.022, 'sine'); }),
    cannon: effect(() => {
      thump(0, 0.6);
      wash(0, 0.19, 1.05, 2350, 270, 0.56);
      ping(128, 0, 0.71, 0.32, 'sine', 0.31);
      wash(0.035, 1.24, 0.84, 460, 78, 1.15);
      warmPing(582, 0.047, 0.48, 0.049, { type: 'sawtooth', slide: 0.96, cutoff: 1760, attack: 0.006 });
      ping(1174, 0.09, 0.65, 0.034, 'triangle', 0.991);
      thump(0.56, 0.35);
    }),
    crash: effect(() => { thump(0, 0.5); thump(0.09, 0.28); wash(0.02, 1.1, 0.8, 900, 260); ping(110, 0, 0.35, 0.08, 'sawtooth', 0.6); }),
    coin: effect(n => { const idx = Math.min(5, Math.max(0, n || 0)), f = hz(79 + [0, 2, 4, 7, 9, 12][idx]); ping(f, 0, 0.24, 0.064, 'sine'); ping(f * 2, 0.028, 0.16 + idx * 0.015, 0.022 + idx * 0.002, 'sine'); }),
    lantern: effect(n => { [0, 7, 12, 16].forEach((k, i) => ping(hz(67 + [0, 2, 4, 5, 7][n % 5] + k), i * 0.05, 1.1 - i * 0.12, 0.075, 'sine')); }),
    miss: effect(() => { ping(330, 0, 0.18, 0.07); ping(262, 0.12, 0.3, 0.07); }),
    horn: effect(() => { for (const f of [146.8, 220, 293.7]) ping(f, 0, 1.5, 0.05, 'sawtooth', 0.995); }),
    bell: effect(() => { [[293.7, 0.068, 1.95], [587.3, 0.048, 1.45], [880, 0.026, 1.05], [1174.7, 0.015, 0.72], [1480, 0.008, 0.4]].forEach(([f, v, len]) => ping(f, 0, len, v, 'sine', 0.9985)); }),
  };
  return api;
}
