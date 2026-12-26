// The chart, the island sheets and the settings. A voyage is in sail.js, the class race in race.js.
import { ISLANDS, ITEMS } from './words.js';
import { PER_VOYAGE, dayOf, dueItems, isLit, litOn, pickPhrases } from './rules.js';
import { save, settings, keep, keepSettings, canKeep, refresh, onOtherPage } from './store.js';
import { drawChart } from './chart.js';
import { createVoice, hasVoice } from './voice.js';
import { createSound } from './music.js';
import { openVoyage, soundSwitches } from './sail.js';
import { openCove } from './cove.js';
import { openDuelSetup } from './duel.js';
import { openRaceSetup } from './race.js';
import { el, esc, plural, dayName, openSheet, note, SPEAKER, LANTERN } from './dom.js';
import './install.js';

const $ = id => document.getElementById(id), day = () => dayOf();
let audio = null;
const getContext = () => { if (!audio) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; audio = new C(); } if (audio.state === 'suspended' || audio.state === 'interrupted') audio.resume().catch(() => {}); return audio; };
const sound = createSound(getContext), voice = createVoice(getContext, on => sound.duck(on));
Object.assign(sound, { music: settings.music, effects: settings.effects }); voice.on = settings.voice;
// The first tap wakes the sound: browsers do not allow it earlier.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => getContext(), { capture: true, once: true });

// If the device stops storing, the player hears about it once, and the notice goes as soon as saving works again.
let lost = null;
function keepProgress() { const ok = keep(); if (ok && lost) { lost(); lost = null; } else if (!ok && !lost && canKeep) lost = note('Your lanterns cannot be saved: this device is out of space. Keep this page open and free some space.', { time: 0, actions: [{ label: 'OK' }] }); host.stored = ok; return ok; }

const host = {
  save, settings, sound, voice, day, keep: keepProgress, keepSettings, stored: canKeep,
  dueCount: () => dueItems(save, ITEMS, day()).length,
  setSound(k, on) { settings[k] = on; keepSettings(); if (k === 'voice') { voice.on = on; if (!on) voice.hush(); } else { sound[k] = on; if (k === 'music' && !on) sound.stop(); } },
  closed(next, { island, review }) { draw(); if (next === 'again') review ? sailReview() : sail(island); else if (next === 'cove') visitCove(island); else $('log').querySelector('button')?.focus({ preventScroll: true }); },
};

function sail(island) { closeSheets(); openVoyage(host, island, pickPhrases(save, island.items, day())); }
function visitCove(island) { closeSheets(); openCove(host, island); }
function duelIsland(island) { closeSheets(); openDuelSetup(host); const sel = $('duel-island'); if (sel && island) sel.value = island.id; }
function sailReview() {
  const due = dueItems(save, ITEMS, day()).slice(0, PER_VOYAGE); if (!due.length) return draw(); closeSheets();
  const count = id => due.filter(i => i.island === id).length, island = ISLANDS.reduce((a, b) => (count(b.id) > count(a.id) ? b : a)); openVoyage(host, island, due, { review: true });
}
let sheet = null; const closeSheets = () => { if (sheet) { const s = sheet; sheet = null; s.close(); } };

const BAND_TIERS = [
  { min: 0.93, band: 'Band 9.0', title: 'Master Navigator' },
  { min: 0.78, band: 'Band 8.5', title: 'Grand Captain' },
  { min: 0.62, band: 'Band 8.0', title: 'Fleet Commander' },
  { min: 0.45, band: 'Band 7.5', title: 'Seasoned Helmsman' },
  { min: 0.28, band: 'Band 7.0', title: 'Chart Officer' },
  { min: 0.10, band: 'Band 6.5', title: 'Deck Navigator' },
  { min: 0, band: 'Band 6.0', title: 'Harbour Cadet' },
];
function bandReadiness(totalLit, totalStars, beacons, duelWins) {
  const score = (totalLit / ITEMS.length) * 0.70
    + (totalStars / (ISLANDS.length * 12)) * 0.12
    + (beacons / ISLANDS.length) * 0.12
    + Math.min(1, duelWins / 6) * 0.06;
  const tier = BAND_TIERS.find(t => score >= t.min) || BAND_TIERS[BAND_TIERS.length - 1];
  return { ...tier, score, pct: Math.round(Math.min(1, score) * 100) };
}

// ---------- what to do next ----------
const nextIsland = () => { const here = ISLANDS.find(i => i.id === save.here) || ISLANDS[0]; if (litOn(save, here) < 20) return here; return ISLANDS.find(i => litOn(save, i) < 20) || here; };
function drawLog() {
  const due = host.dueCount(), lit = ITEMS.filter(i => isLit(save, i.id)).length, isle = nextIsland(), box = $('log'), fresh = !Object.keys(save.words).length;
  const upcoming = ITEMS.map(i => save.words[i.id]?.due).filter(Boolean).sort()[0], when = upcoming && upcoming > day() ? dayName(upcoming, day()) : '';
  box.innerHTML = `${due ? `<button type="button" class="main" data-review>Review ${plural(due, 'phrase')}</button><button type="button" class="plain" data-sail>Sail to ${esc(isle.name)}</button>` : `<button type="button" class="main" data-sail>${fresh ? 'Set sail for' : 'Sail to'} ${esc(isle.name)}</button>`}
    <p class="count">${fresh ? 'A voyage is five phrases and takes about five minutes.' : `${plural(lit, 'lantern')} of 160 lit.${due ? '' : when ? ` Next review ${when}.` : ''}`}</p>`;
  box.querySelector('[data-review]')?.addEventListener('click', sailReview); box.querySelector('[data-sail]').addEventListener('click', () => sail(isle));
}
const wide = matchMedia('(min-width: 900px)');
function draw() { drawLog(); drawChart($('chart'), save, { wide: wide.matches, here: nextIsland().id, onOpen: openIsland }); }
wide.addEventListener ? wide.addEventListener('change', draw) : wide.addListener(draw);

// ---------- an island ----------
function openIsland(island) {
  const lit = litOn(save, island), five = pickPhrases(save, island.items, day()), fresh = five.filter(i => !save.words[i.id]).length;
  const beacon = !!(save.cove && save.cove.beacons && save.cove.beacons[island.id]);
  const starCount = (save.cove && save.cove.stars && Array.isArray(save.cove.stars[island.id])) ? save.cove.stars[island.id].length : 0;
  const starNote = starCount >= 12 ? ' ★ Star Collector.' : '';
  const box = el(`<div class="island"><h2>${esc(island.name)}</h2><p class="means">${lit === 20 ? 'All 20 lanterns are lit. The island is yours.' : `${lit} of 20 lanterns ${lit === 1 ? 'is' : 'are'} lit.`}${beacon ? ' Grand Beacon shining.' : ''}${starNote}</p>
    <dl class="pass-stats island-progress" aria-label="Island progress">
      <div><dt>Lanterns</dt><dd>${lit}/20</dd></div>
      <div><dt>Cove stars</dt><dd>★ ${starCount}/12</dd></div>
      <div><dt>Beacon</dt><dd>${beacon ? 'Shining' : 'Unlit'}</dd></div>
    </dl>
    <div class="row"><button type="button" class="main" data-first data-go>${lit === 20 ? 'Sail here again' : `Set sail with ${plural(five.length, 'phrase')}`}</button><button type="button" class="plain" data-cove>Explore cove</button><button type="button" class="plain" data-duel>IELTS Duel</button></div>${fresh && fresh < five.length ? `<p class="count">${fresh} new, ${five.length - fresh} you have met before.</p>` : ''}
    <h3>The phrases</h3><ul class="phrases">${island.items.map(i => `<li><details name="phrase"><summary>${LANTERN(isLit(save, i.id))}<span>${esc(i.p)}</span></summary><div class="inside"><p>${esc(i.def[0].toUpperCase() + i.def.slice(1))}.</p><p class="eg">${esc(i.s).replace('___', `<b>${esc(i.s.startsWith('___') ? i.p[0].toUpperCase() + i.p.slice(1) : i.p)}</b>`)}</p><div class="aids">${hasVoice(i.p) ? `<button type="button" class="quiet" data-say="${esc(i.p)}">${SPEAKER}Listen</button>` : ''}<button type="button" class="quiet" data-tr aria-expanded="false">Turkish</button><p class="tr" lang="tr" hidden>${esc(i.tr)}</p></div></div></details></li>`).join('')}</ul></div>`);
  box.querySelector('[data-go]').addEventListener('click', () => sail(island));
  box.querySelector('[data-cove]').addEventListener('click', () => visitCove(island));
  box.querySelector('[data-duel]').addEventListener('click', () => duelIsland(island));
  box.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => voice.say(b.dataset.say, true)));
  box.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { const p = b.nextElementSibling; p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); }));
  sheet = openSheet(box, { label: island.name, onClose: () => { voice.hush(); sheet = null; } });
}

// ---------- help, sound and the class race ----------
function openHelp() {
  const box = el(`<div><h2>How to play</h2><ol class="steps">
    <li><b>At sea, choose.</b> Read the sentence and tap a channel to try its phrase in the gap. Tap it again to sail through. Nobody hurries you: the boat waits until you decide.</li>
    <li><b>Spot the correct form.</b> Each phrase comes back with two wrong forms, for example <i>apply <s>to</s> a scholarship</i>.</li>
    <li><b>In the harbour, type it.</b> You see the meaning and a new sentence. A phrase typed without help lights its lantern.</li>
    <li><b>Explore each Island Cove.</b> Tend the Lantern Garden (Space), catch IELTS crates at the Pier, forge clean forms at the Workshop (E), talk to Barnaby and Captain Pip in live sentence challenges (T), track your 3 Daily Quests (Q), and unlock the Lighthouse Beacon Flight.</li>
    <li><b>IELTS Duel &amp; Passport.</b> Battle Captain Pip, Barnaby, or Admiral Examiner solo (or challenge a friend 2-player on one keyboard: A/S/D vs J/K/L), and inspect all your island stamps in the <b>Passport</b>.</li></ol>
    <p>A wrong channel costs a lifebuoy, but the phrase comes back, and getting it right repairs the boat. With no lifebuoys left you go straight to the harbour.</p>
    <p>Your phrases return for review after 1, 3, 7, 14 and 30 days. A phrase you miss returns the next day. The Turkish meaning is there whenever you tap <b>Turkish</b>.</p>
    <p>On a computer, use 1, 2, 3 or the arrow keys, and Enter to sail. Your progress is kept on this device only.</p></div>`);
  openSheet(box, { label: 'How to play' });
}
function openPassport() {
  const cove = save.cove || {};
  const totalLit = ITEMS.filter(i => isLit(save, i.id)).length;
  const totalStars = ISLANDS.reduce((sum, isl) => sum + ((cove.stars && Array.isArray(cove.stars[isl.id])) ? cove.stars[isl.id].length : 0), 0);
  const beacons = ISLANDS.filter(isl => cove.beacons && cove.beacons[isl.id]).length;
  const duelWins = Number(cove.duelWins) || 0;
  const streak = Number(cove.dailyStreak) || 0;
  const mastered = ISLANDS.filter(isl => litOn(save, isl) === 20).length;
  const voyages = Number(save.voyages) || 0;
  const studyDays = Array.isArray(save.days) ? save.days.length : 0;
  const readiness = bandReadiness(totalLit, totalStars, beacons, duelWins);
  const box = el(`<div class="passport">
    <h2>Voyage Passport</h2>
    <p class="means">Your mastery stamps across all eight IELTS islands, coves and duels.</p>
    <div class="pass-summary" aria-label="IELTS readiness overview">
      <div class="is-band"><span>Estimated IELTS</span><strong>${readiness.band}</strong><small>${readiness.title}</small></div>
      <div><span>Mastery</span><strong>${readiness.pct}%</strong><small>${mastered}/8 islands</small></div>
      <div><span>Voyages</span><strong>${voyages}</strong><small>${plural(studyDays, 'study day')}</small></div>
    </div>
    ${streak > 0 ? `<p class="star-badge pass-streak">Daily Quest Streak: ${plural(streak, 'day')} running</p>` : ''}
    <dl class="pass-stats">
      <div><dt>Lanterns</dt><dd>${totalLit}/160</dd></div>
      <div><dt>Cove stars</dt><dd>★ ${totalStars}/96</dd></div>
      <div><dt>Beacons</dt><dd>${beacons}/8</dd></div>
      <div><dt>Duel wins</dt><dd>${duelWins}</dd></div>
      <div><dt>Quest streak</dt><dd>${streak}d</dd></div>
    </dl>
    <div class="pass-grid">${ISLANDS.map(isl => {
      const lit = litOn(save, isl);
      const stars = (cove.stars && Array.isArray(cove.stars[isl.id])) ? cove.stars[isl.id].length : 0;
      const beacon = !!(cove.beacons && cove.beacons[isl.id]);
      return `<button type="button" class="pass-card${lit === 20 ? ' is-mastered' : ''}" data-island="${esc(isl.id)}">
        <b>${esc(isl.name)}</b>
        <span class="pass-bar"><i style="width:${Math.round((lit / 20) * 100)}%"></i></span>
        <small>${lit}/20 lanterns · ★ ${stars}/12${beacon ? ' · Beacon' : ''}</small>
      </button>`;
    }).join('')}</div>
  </div>`);
  const s = openSheet(box, { label: 'Voyage Passport', wide: true });
  box.querySelectorAll('[data-island]').forEach(b => b.addEventListener('click', () => {
    const isl = ISLANDS.find(x => x.id === b.dataset.island);
    s.close();
    if (isl) openIsland(isl);
  }));
}

$('to-cove').addEventListener('click', () => visitCove(nextIsland()));
$('to-duel').addEventListener('click', () => openDuelSetup(host));
$('to-passport').addEventListener('click', openPassport);
$('to-help').addEventListener('click', openHelp);
$('to-sound').addEventListener('click', () => { const box = el('<div><h2>Sound</h2></div>'); box.append(soundSwitches(host)); openSheet(box, { label: 'Sound' }); });
$('to-race').addEventListener('click', () => openRaceSetup(host));

draw(); if (!canKeep) note('This browser does not store anything, so your lanterns will be gone when you close the page. Private windows do this.', { time: 0, actions: [{ label: 'OK' }] });
if (document.fonts && document.fonts.load) document.fonts.load('40px "Young Serif"').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('stage').hidden) { refresh(); draw(); } }); // a new day may have begun
onOtherPage(() => { if ($('stage').hidden) draw(); });
