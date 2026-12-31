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
import { openShipyard3D } from './shipyard3d.js';
import { createPsMenu } from './ps-menu.js';
import { openDungeon } from './dungeon.js';
import { createDlcManager } from './dlc.js';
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
  openBossVoyage(isle) { openBossVoyage(isle); },
  openShipyard(isle, opts) { return openShipyard(isle, opts); },
  closeSheets() { closeSheets(); },
  onReturnToTitle() { draw(); },
  openTitleMenu() { psMenu?.show(); },
  hideTitleMenu() { psMenu?.hide(); },
  refreshTitleMenu() { psMenu?.refresh(); },
  openDlc(opts = {}) { return dlc.open(opts); },
  closeDlc(opts = {}) { return dlc.close(opts); },
  openDungeon(opts = {}) {
    closeSheets();
    psMenu?.hide();
    return openDungeon(host, { onQuitToTitle: () => { draw(); psMenu?.show(); }, ...opts });
  },
  openClassic(mode) {
    if (mode === 'chart') { closeSheets(); psMenu?.hide(); draw(); return; }
    if (mode === 'cove') return visitCove(nextIsland());
    if (mode === 'shipyard') return openShipyard(nextIsland());
    if (mode === 'duel') { closeSheets(); psMenu?.hide(); return openDuelSetup(host); }
    if (mode === 'boss') return openBossVoyage(nextIsland());
    if (mode === 'gallery') return openGallery();
    if (mode === 'passport') return openPassport();
    if (mode === 'race') { closeSheets(); psMenu?.hide(); return openRaceSetup(host); }
    if (mode === 'help') { closeSheets(); psMenu?.hide(); return openHelp(); }
  },
  closed(next, { island, review, mode } = {}) { draw(); if (next === 'again') mode === 'boss' ? openBossVoyage(island) : review ? sailReview() : sail(island); else if (next === 'cove') visitCove(island); else if (next === 'shipyard') openShipyard(island); else $('log').querySelector('button')?.focus({ preventScroll: true }); },
};

let psMenu = null;
const dlc = createDlcManager(host);
function sail(island) { closeSheets(); psMenu?.hide(); openVoyage(host, island, pickPhrases(save, island.items, day())); }
function openBossVoyage(isle = nextIsland()) {
  const island = (typeof isle === 'string' ? ISLANDS.find(i => i.id === isle) : isle) || nextIsland();
  closeSheets();
  psMenu?.hide();
  openVoyage(host, island, pickPhrases(save, island.items, day()), { review: false, mode: 'boss' });
}
function openShipyard(isle = null, opts = {}) {
  const island = (typeof isle === 'string' ? ISLANDS.find(i => i.id === isle) : isle) || nextIsland();
  closeSheets();
  psMenu?.hide();
  const s = openShipyard3D(host, { ...opts, island, onClose: () => { if (sheet === s) sheet = null; } });
  sheet = s;
  return s;
}
function visitCove(island) { closeSheets(); psMenu?.hide(); openCove(host, island); }
function duelIsland(island) { closeSheets(); psMenu?.hide(); openDuelSetup(host); const sel = $('duel-island'); if (sel && island) sel.value = island.id; }
function sailReview() {
  const due = dueItems(save, ITEMS, day()).slice(0, PER_VOYAGE); if (!due.length) return draw(); closeSheets(); psMenu?.hide();
  const count = id => due.filter(i => i.island === id).length, island = ISLANDS.reduce((a, b) => (count(b.id) > count(a.id) ? b : a)); openVoyage(host, island, due, { review: true });
}
let sheet = null; const closeSheets = () => { if (sheet) { const s = sheet; sheet = null; s.close(); } };

const GALLERY_ART = {
  education:   { sub: 'Scholar’s Headland',    sky1: '#1a3152', sky2: '#486c90', sky3: '#f2be7a', sea: '#1b4a69', acc: '#ffd86b', sun: [176, 52], motif: 'education' },
  environment: { sub: 'Emerald Pine Sound',    sky1: '#143838', sky2: '#357a6b', sky3: '#b9e6c4', sea: '#1a5d58', acc: '#86efac', sun: [168, 56], motif: 'environment' },
  technology:  { sub: 'Signal Horizon',        sky1: '#0f2340', sky2: '#225280', sky3: '#7dd3fc', sea: '#123a5e', acc: '#7dd3fc', sun: [174, 48], motif: 'technology' },
  work:        { sub: 'Foundry Harbour',       sky1: '#232840', sky2: '#6a4b52', sky3: '#f5aa48', sea: '#1d3c57', acc: '#fbbf24', sun: [178, 56], motif: 'work' },
  health:      { sub: 'Sea-Mist Sanctuary',    sky1: '#1a4250', sky2: '#478b8e', sky3: '#c8f2dc', sea: '#206570', acc: '#a7f3d0', sun: [166, 54], motif: 'health' },
  cities:      { sub: 'Harbour Bridge Dusk',   sky1: '#211c45', sky2: '#554787', sky3: '#eba97c', sea: '#1e355c', acc: '#fde68a', sun: [182, 50], motif: 'cities' },
  travel:      { sub: 'Tradewind Archipelago', sky1: '#2a264a', sky2: '#9c4c5c', sky3: '#fb9674', sea: '#204a6e', acc: '#fed7aa', sun: [174, 58], motif: 'travel' },
  media:       { sub: 'Broadcast Point',       sky1: '#211e42', sky2: '#6b3c69', sky3: '#f7b87a', sea: '#1b375c', acc: '#f9a8d4', sun: [172, 50], motif: 'media' },
};

function islandFramed(isl, cove = save.cove || {}) {
  const lit = litOn(save, isl);
  const stars = (cove.stars && Array.isArray(cove.stars[isl.id])) ? cove.stars[isl.id].length : 0;
  const beacon = !!(cove.beacons && cove.beacons[isl.id]);
  return { lit, stars, beacon, unlocked: lit >= 20 || beacon || stars >= 6 };
}
function galleryProgress(cove = save.cove || {}) {
  const islands = ISLANDS.map(isl => ({ isl, ...islandFramed(isl, cove) }));
  const beacons = islands.filter(x => x.beacon).length;
  const grandUnlocked = beacons >= 1;
  const unlockedCount = (grandUnlocked ? 1 : 0) + islands.filter(x => x.unlocked).length;
  return { islands, beacons, grandUnlocked, unlockedCount, totalCount: ISLANDS.length + 1 };
}

function galleryMotifSvg(id, lit) {
  const fillMain = lit ? '#16273f' : '#111b2c';
  const fillSoft = lit ? '#243c5e' : '#18253a';
  const win = lit ? '#ffe082' : '#2a3a52';
  if (id === 'education') {
    return `<path d="M18 106q30-26 68-16t56 16z" fill="${fillSoft}"/>
      <rect x="34" y="84" width="34" height="16" rx="2" fill="${fillMain}"/>
      <path d="M36 84a15 11 0 0 1 30 0z" fill="${fillMain}"/>
      <rect x="41" y="89" width="4" height="6" fill="${win}"/><rect x="49" y="89" width="4" height="6" fill="${win}"/><rect x="57" y="89" width="4" height="6" fill="${win}"/>
      <path d="M150 118l16-3-3 6h-10z" fill="${fillMain}"/><path d="M158 115v-10l7 7z" fill="${lit ? '#fff7e0' : '#3a4b63'}"/>`;
  }
  if (id === 'environment') {
    return `<path d="M10 106q36-30 82-12t54 12z" fill="${fillSoft}"/>
      <path d="M32 95l6-16 6 16zm14 2l7-20 7 20zm16 1l5-14 5 14z" fill="${fillMain}"/>
      <path d="M114 97v-22" stroke="${lit ? '#d9f9e6' : '#31455e'}" stroke-width="1.8"/>
      <path d="M114 75l-7-5m7 5l8-3m-8 3l-1 9" stroke="${lit ? '#d9f9e6' : '#31455e'}" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  if (id === 'technology') {
    return `<path d="M14 106q34-24 76-14t52 14z" fill="${fillSoft}"/>
      <path d="M54 98l6-28 6 28z" fill="${fillMain}"/>
      <circle cx="60" cy="68" r="2.6" fill="${lit ? '#7dd3fc' : '#384b66'}"/>
      ${lit ? '<path d="M51 64a11 11 0 0 1 18 0M45 59a18 18 0 0 1 30 0" fill="none" stroke="#7dd3fc" stroke-width="1.4" stroke-linecap="round" opacity=".82"/>' : ''}`;
  }
  if (id === 'work') {
    return `<path d="M12 106q36-18 82-12t50 12z" fill="${fillSoft}"/>
      <rect x="28" y="84" width="28" height="16" fill="${fillMain}"/>
      <rect x="60" y="74" width="7" height="26" fill="${fillMain}"/>
      <path d="M96 98V74l22-7M112 69v11" stroke="${fillMain}" stroke-width="2" fill="none"/>
      <rect x="33" y="89" width="5" height="5" fill="${win}"/><rect x="43" y="89" width="5" height="5" fill="${win}"/>`;
  }
  if (id === 'health') {
    return `<path d="M14 106q40-28 84-10t46 10z" fill="${fillSoft}"/>
      <path d="M30 96q22-14 48 0z" fill="${fillMain}"/>
      <rect x="44" y="82" width="20" height="13" rx="2" fill="${fillMain}"/>
      <path d="M40 84l14-9 14 9z" fill="${lit ? '#28734a' : '#1b2b3d'}"/>
      <rect x="51" y="87" width="6" height="6" fill="${win}"/>`;
  }
  if (id === 'cities') {
    return `<path d="M10 106h136v-8q-34-12-74-8t-62 16z" fill="${fillSoft}"/>
      <rect x="24" y="76" width="12" height="24" fill="${fillMain}"/><rect x="40" y="68" width="14" height="32" fill="${fillMain}"/><rect x="58" y="80" width="11" height="20" fill="${fillMain}"/>
      <path d="M74 98V76m36 22V76M68 90h48M74 78q18 14 36 0" stroke="${fillMain}" stroke-width="1.8" fill="none"/>
      <rect x="43" y="74" width="3" height="3" fill="${win}"/><rect x="48" y="74" width="3" height="3" fill="${win}"/><rect x="43" y="81" width="3" height="3" fill="${win}"/><rect x="28" y="82" width="3" height="3" fill="${win}"/>`;
  }
  if (id === 'travel') {
    return `<path d="M12 106q30-24 64-10t40 10z" fill="${fillSoft}"/>
      <path d="M126 116h34l-5 7h-24z" fill="${fillMain}"/>
      <path d="M143 116V88m0 2l13 18h-13zm0 4l-11 14h11z" fill="${lit ? '#fff6e0' : '#32435b'}" stroke="${fillMain}" stroke-width="1"/>`;
  }
  return `<path d="M12 106q38-26 78-12t52 12z" fill="${fillSoft}"/>
    <rect x="44" y="82" width="22" height="18" rx="2" fill="${fillMain}"/>
    <path d="M55 82V66" stroke="${fillMain}" stroke-width="2.2"/>
    <circle cx="55" cy="64" r="2.8" fill="${lit ? '#f9a8d4' : '#354761'}"/>
    ${lit ? '<path d="M46 60a12 12 0 0 1 18 0M41 55a18 18 0 0 1 28 0" fill="none" stroke="#ffd86b" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>' : ''}
    <rect x="49" y="88" width="4" height="5" fill="${win}"/><rect x="57" y="88" width="4" height="5" fill="${win}"/>`;
}

function galleryIslandSvg(isl, { unlocked, beacon, stars }) {
  const art = GALLERY_ART[isl.id] || GALLERY_ART.education;
  const uid = esc(isl.id);
  const s1 = unlocked ? art.sky1 : '#111b2b';
  const s2 = unlocked ? art.sky2 : '#1c2b40';
  const s3 = unlocked ? art.sky3 : '#2c3d54';
  const sea = unlocked ? art.sea : '#122136';
  const [sx, sy] = art.sun;
  return `<svg class="gallery-svg" viewBox="0 0 240 150" width="240" height="150" aria-hidden="true">
    <defs>
      <linearGradient id="gal-sky-${uid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${s1}"/><stop offset="58%" stop-color="${s2}"/><stop offset="100%" stop-color="${s3}"/>
      </linearGradient>
      <linearGradient id="gal-beam-${uid}" x1="1" y1="0" x2="0" y2="0">
        <stop offset="0%" stop-color="${art.acc}" stop-opacity=".75"/><stop offset="100%" stop-color="${art.acc}" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="gal-glow-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff8d6" stop-opacity=".9"/><stop offset="100%" stop-color="${art.acc}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="240" height="150" fill="url(#gal-sky-${uid})"/>
    <image href="art/cove-bg.jpg" x="0" y="0" width="240" height="150" preserveAspectRatio="xMidYMid slice" opacity="${unlocked ? '0.18' : '0.07'}"/>
    ${unlocked ? `<circle cx="${sx}" cy="${sy}" r="34" fill="url(#gal-glow-${uid})" opacity=".52"/><circle cx="${sx}" cy="${sy}" r="11" fill="#fff6d4" opacity=".92"/>` : `<circle cx="${sx}" cy="${sy}" r="10" fill="#8ca2bf" opacity=".24"/>`}
    ${unlocked && (beacon || stars >= 6) ? `<g fill="#fff5cc" opacity=".88"><circle cx="34" cy="24" r="1.4"/><circle cx="72" cy="18" r="1.1"/><circle cx="118" cy="28" r="1.5"/><circle cx="212" cy="22" r="1.3"/><circle cx="144" cy="16" r="1.1"/></g>` : ''}
    <rect x="0" y="102" width="240" height="48" fill="${sea}"/>
    ${unlocked ? `<path d="M${sx - 18} 108h36M${sx - 26} 118h52M${sx - 14} 129h28" stroke="${art.acc}" stroke-width="2.2" stroke-linecap="round" opacity=".48"/>` : ''}
    <path d="M0 112q30-4 60 0t60 0 60 0 60 0M0 128q30-4 60 0t60 0 60 0 60 0" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="${unlocked ? '0.24' : '0.1'}"/>
    ${galleryMotifSvg(art.motif, unlocked)}
    <path d="M174 106q24-18 54-10l12 10z" fill="${unlocked ? '#1a2f4d' : '#101a2a'}"/>
    ${unlocked ? `<polygon points="198,64 78,34 78,82" fill="url(#gal-beam-${uid})"/>` : ''}
    <path d="M192 98l3-30h6l3 30z" fill="${unlocked ? '#fffdf6' : '#25354d'}" stroke="#142238" stroke-width="1.2"/>
    <rect x="193.5" y="77" width="9" height="6" fill="${unlocked ? '#bc2130' : '#1b283b'}"/>
    <circle cx="198" cy="64" r="${unlocked ? 5.2 : 4}" fill="${unlocked ? '#ffd86b' : '#3a4b63'}" stroke="#142238" stroke-width="1.2"/>
    ${unlocked && beacon ? `<circle cx="198" cy="64" r="15" fill="url(#gal-glow-${uid})" opacity=".85"/>` : ''}
  </svg>`;
}

function galleryGrandLockedSvg() {
  return `<svg class="gallery-svg" viewBox="0 0 240 150" width="240" height="150" aria-hidden="true">
    <defs><linearGradient id="gal-sky-reunion" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f1b2e"/><stop offset="65%" stop-color="#1d324f"/><stop offset="100%" stop-color="#2c4666"/></linearGradient></defs>
    <rect width="240" height="150" fill="url(#gal-sky-reunion)"/>
    <image href="art/cove-bg.jpg" x="0" y="0" width="240" height="150" preserveAspectRatio="xMidYMid slice" opacity="0.1"/>
    <g fill="#cddbf0" opacity=".32"><circle cx="42" cy="26" r="1.4"/><circle cx="94" cy="18" r="1.1"/><circle cx="164" cy="24" r="1.4"/><circle cx="204" cy="34" r="1.2"/></g>
    <rect x="0" y="102" width="240" height="48" fill="#102238"/>
    <path d="M62 106q58-28 116 0z" fill="#142338"/>
    <path d="M112 96l4-46h8l4 46z" fill="#253650" stroke="#0d1726" stroke-width="1.4"/>
    <circle cx="120" cy="46" r="6" fill="#415775" stroke="#0d1726" stroke-width="1.4"/>
    <path d="M0 118q30-4 60 0t60 0 60 0 60 0" fill="none" stroke="#ffffff" stroke-width="1.2" opacity=".12"/>
  </svg>`;
}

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
    <div class="row"><button type="button" class="main" data-first data-go>${lit === 20 ? 'Sail here again' : `Set sail with ${plural(five.length, 'phrase')}`}</button><button type="button" class="plain" data-cove>Explore cove</button><button type="button" class="plain" data-duel>IELTS Duel</button><button type="button" class="plain" data-shipyard>3D Shipyard &amp; Codex</button></div>${fresh && fresh < five.length ? `<p class="count">${fresh} new, ${five.length - fresh} you have met before.</p>` : ''}
    <h3>The phrases</h3><ul class="phrases">${island.items.map(i => `<li><details name="phrase"><summary>${LANTERN(isLit(save, i.id))}<span>${esc(i.p)}</span></summary><div class="inside"><p>${esc(i.def[0].toUpperCase() + i.def.slice(1))}.</p><p class="eg">${esc(i.s).replace('___', `<b>${esc(i.s.startsWith('___') ? i.p[0].toUpperCase() + i.p.slice(1) : i.p)}</b>`)}</p><div class="aids">${hasVoice(i.p) ? `<button type="button" class="quiet" data-say="${esc(i.p)}">${SPEAKER}Listen</button>` : ''}<button type="button" class="quiet" data-tr aria-expanded="false">Turkish</button><p class="tr" lang="tr" hidden>${esc(i.tr)}</p></div></div></details></li>`).join('')}</ul></div>`);
  box.querySelector('[data-go]').addEventListener('click', () => sail(island));
  box.querySelector('[data-cove]').addEventListener('click', () => visitCove(island));
  box.querySelector('[data-duel]').addEventListener('click', () => duelIsland(island));
  box.querySelector('[data-shipyard]').addEventListener('click', () => openShipyard(island));
  box.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => voice.say(b.dataset.say, true)));
  box.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => { const p = b.nextElementSibling; p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); }));
  closeSheets();
  const s = openSheet(box, { label: island.name, onClose: () => { voice.hush(); if (sheet === s) sheet = null; } });
  sheet = s;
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
function openGallery() {
  closeSheets();
  psMenu?.hide();
  const cove = save.cove || {};
  const totalLit = ITEMS.filter(i => isLit(save, i.id)).length;
  const totalStars = ISLANDS.reduce((sum, isl) => sum + ((cove.stars && Array.isArray(cove.stars[isl.id])) ? cove.stars[isl.id].length : 0), 0);
  const progress = galleryProgress(cove);
  if (progress.unlockedCount > 0) {
    if (sound.bell) sound.bell();
    else sound.tap();
  } else {
    sound.tap();
  }
  const grandCard = `<button type="button" class="gallery-frame is-grand ${progress.grandUnlocked ? 'is-lit' : 'is-locked'}" data-reunion>
    <span class="gallery-lamp" aria-hidden="true"></span>
    <span class="gallery-art">
      ${progress.grandUnlocked
        ? '<img src="art/reunion-beacon.jpg" alt="Grand Beacon Reunion lighthouse shining over the harbour" width="800" height="450" decoding="async"><span class="gallery-sheen" aria-hidden="true"></span>'
        : galleryGrandLockedSvg()}
    </span>
    <span class="gallery-plaque">
      <b>Grand Beacon Reunion</b>
      <small>${progress.beacons}/8 Beacons · ${totalLit}/160 lanterns · ★ ${totalStars}/96</small>
      ${progress.grandUnlocked ? '' : '<span class="gallery-hint">Light any Cove Beacon to frame this painting</span>'}
    </span>
  </button>`;
  const islandCards = progress.islands.map(({ isl, lit, stars, beacon, unlocked }) => {
    const meta = GALLERY_ART[isl.id] || GALLERY_ART.education;
    const status = beacon ? 'Beacon shining' : lit >= 20 ? 'Mastered' : stars >= 6 ? 'Cove framed' : 'Beacon unlit';
    return `<button type="button" class="gallery-frame ${unlocked ? 'is-lit' : 'is-locked'}" data-island="${esc(isl.id)}">
      <span class="gallery-lamp" aria-hidden="true"></span>
      <span class="gallery-art">
        ${galleryIslandSvg(isl, { unlocked, beacon, stars })}
        ${unlocked ? '<span class="gallery-sheen" aria-hidden="true"></span>' : ''}
      </span>
      <span class="gallery-plaque">
        <b>${esc(isl.name)}</b>
        <small>${lit}/20 lanterns · ★ ${stars}/12 · ${status}</small>
        ${unlocked ? `<span class="gallery-sub">${esc(meta.sub)}</span>` : '<span class="gallery-hint">Light 20 lanterns or the Cove Beacon to frame this painting</span>'}
      </span>
    </button>`;
  }).join('');
  const box = el(`<div>
    <h2>Voyage Trophy Gallery</h2>
    <p class="means">Illuminated nautical paintings framed as you master islands, collect Cove stars, and light Grand Beacons.</p>
    <div class="row" style="align-items:center;margin-top:.7rem">
      <span class="pass-band gallery-tally">${progress.unlockedCount}/${progress.totalCount} Paintings Framed</span>
    </div>
    <div class="gallery-wall">
      <h3>Framed Nautical Collection</h3>
      <div class="gallery-grid">${grandCard}${islandCards}</div>
    </div>
    <div class="row">
      <button type="button" class="plain" data-passport>Passport</button>
      <button type="button" class="main" data-first data-close>Back to the chart</button>
    </div>
  </div>`);
  const s = openSheet(box, { label: 'Voyage Trophy Gallery', wide: true, onClose: () => { if (sheet === s) sheet = null; } });
  sheet = s;
  box.querySelector('[data-reunion]')?.addEventListener('click', () => {
    const target = progress.islands.find(x => x.beacon)?.isl || nextIsland();
    s.close();
    if (target) openIsland(target);
  });
  box.querySelectorAll('[data-island]').forEach(b => b.addEventListener('click', () => {
    const isl = ISLANDS.find(x => x.id === b.dataset.island);
    s.close();
    if (isl) openIsland(isl);
  }));
  box.querySelector('[data-passport]')?.addEventListener('click', () => { s.close(); openPassport(); });
  box.querySelector('[data-close]')?.addEventListener('click', () => s.close());
}

function openPassport() {
  closeSheets();
  psMenu?.hide();
  const cove = save.cove || {};
  const totalLit = ITEMS.filter(i => isLit(save, i.id)).length;
  const totalStars = ISLANDS.reduce((sum, isl) => sum + ((cove.stars && Array.isArray(cove.stars[isl.id])) ? cove.stars[isl.id].length : 0), 0);
  const beacons = ISLANDS.filter(isl => cove.beacons && cove.beacons[isl.id]).length;
  const duelWins = Number(cove.duelWins) || 0;
  const bossWins = Number(cove.bossWins) || 0;
  const streak = Number(cove.dailyStreak) || 0;
  const mastered = ISLANDS.filter(isl => litOn(save, isl) === 20).length;
  const voyages = Number(save.voyages) || 0;
  const studyDays = Array.isArray(save.days) ? save.days.length : 0;
  const readiness = bandReadiness(totalLit, totalStars, beacons, duelWins);
  const gallery = galleryProgress(cove);
  const box = el(`<div class="passport">
    <h2>Voyage Passport</h2>
    <p class="means">Your mastery stamps across all eight IELTS islands, coves and duels.</p>
    <div class="row pass-actions">
      <button type="button" class="plain" data-gallery>Gallery</button>
      <span class="pass-band">${gallery.unlockedCount}/${gallery.totalCount} Paintings Framed</span>
    </div>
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
      ${bossWins > 0 ? `<div><dt>Boss wins</dt><dd>${bossWins}</dd></div>` : ''}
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
  const s = openSheet(box, { label: 'Voyage Passport', wide: true, onClose: () => { if (sheet === s) sheet = null; } });
  sheet = s;
  box.querySelector('[data-gallery]')?.addEventListener('click', () => { s.close(); openGallery(); });
  box.querySelectorAll('[data-island]').forEach(b => b.addEventListener('click', () => {
    const isl = ISLANDS.find(x => x.id === b.dataset.island);
    s.close();
    if (isl) openIsland(isl);
  }));
}

$('to-cove').addEventListener('click', () => visitCove(nextIsland()));
$('to-duel').addEventListener('click', () => openDuelSetup(host));
$('to-passport').addEventListener('click', openPassport);
if ($('to-passport') && !$('to-gallery')) {
  const galleryLink = el('<button type="button" id="to-gallery">Gallery</button>');
  $('to-passport').insertAdjacentElement('afterend', galleryLink);
}
const shipyardAnchor = $('to-gallery') || $('to-passport');
if (shipyardAnchor && !$('to-shipyard')) {
  shipyardAnchor.insertAdjacentElement('afterend', el('<button type="button" id="to-shipyard">3D Shipyard</button>'));
}
if ($('to-shipyard') && !$('to-boss')) {
  $('to-shipyard').insertAdjacentElement('afterend', el('<button type="button" id="to-boss">Boss Voyage</button>'));
}
$('to-gallery')?.addEventListener('click', openGallery);
$('to-shipyard')?.addEventListener('click', () => openShipyard(nextIsland()));
$('to-boss')?.addEventListener('click', () => openBossVoyage(nextIsland()));
$('to-help').addEventListener('click', openHelp);
$('to-sound').addEventListener('click', () => { const box = el('<div><h2>Sound</h2></div>'); box.append(soundSwitches(host)); openSheet(box, { label: 'Sound' }); });
$('to-race').addEventListener('click', () => openRaceSetup(host));
window.__openGallery = openGallery;
window.__openShipyard = (a, b) => {
  if (a && typeof a === 'object' && a.save && a.keep) return openShipyard3D(a, b);
  if (a && typeof a === 'object' && ('initialTab' in a || 'island' in a)) return openShipyard(a.island || null, a);
  return openShipyard(a || null, b || {});
};
window.__openBoss = openBossVoyage;
window.__openDungeon = (opts = {}) => host.openDungeon(opts);
window.__openDlc = opts => dlc.open(opts);

draw();
const homeEl = $('home');
if (homeEl && !$('to-ps-menu')) {
  const returnBtn = el('<button type="button" id="to-ps-menu" class="ps-return-btn" aria-label="Return to Title Menu"><span aria-hidden="true">◂</span> Title Menu</button>');
  returnBtn.addEventListener('click', () => {
    sound.menuMove ? sound.menuMove() : sound.tap?.();
    closeSheets();
    psMenu?.show();
  });
  homeEl.prepend(returnBtn);
}
psMenu = createPsMenu(host);
psMenu.show();

if (!canKeep) note('This browser does not store anything, so your lanterns will be gone when you close the page. Private windows do this.', { time: 0, actions: [{ label: 'OK' }] });
if (document.fonts && document.fonts.load) document.fonts.load('40px "Young Serif"').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('stage').hidden) { refresh(); draw(); psMenu?.refresh(); } }); // a new day may have begun
onOtherPage(() => { if ($('stage').hidden) { draw(); psMenu?.refresh(); } });
