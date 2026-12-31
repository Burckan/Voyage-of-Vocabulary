// Three PlayStation-style memory-card slots and one auto-save for the Tower dungeon.
// A payload is run.toJSON() from camp/dungeon-rules.js; loading gives back exactly what was saved.
//
//   listSlots()            -> 3 cards: { index, label, empty: true }
//                             or { index, label, empty: false, savedAt, difficulty, act, floor, hp, maxHp, gold, relics, score, state }
//   saveToSlot(0, payload) -> true when it is really stored. false means the browser refused: it then lasts only until the page closes.
//   loadFromSlot(0)        -> payload, or null for an empty or damaged card
export const SLOT_COUNT = 3;
const SLOT_KEY = 'ielts_tower_slot_v1_';
const AUTO_KEY = 'ielts_tower_auto_v1';

// Holds saves where there is no localStorage (Node) or where the browser refuses it.
const memory = new Map();

function write(key, text) {
  try {
    if (typeof localStorage === 'undefined') {
      memory.set(key, text);
    } else {
      localStorage.setItem(key, text);
      memory.delete(key);
    }
    return true;
  } catch (_) {
    memory.set(key, text);
    return false;
  }
}

function read(key) {
  if (memory.has(key)) return memory.get(key); // only set when the browser refused a newer save
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch (_) { return null; }
}

function erase(key) {
  memory.delete(key);
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); } catch (_) { return false; }
  return true;
}

const isSlot = i => Number.isInteger(i) && i >= 0 && i < SLOT_COUNT;

function store(key, payload) {
  if (!payload || typeof payload !== 'object') return false;
  return write(key, JSON.stringify({ v: 1, savedAt: Date.now(), payload }));
}

function open(key) {
  try {
    const card = JSON.parse(read(key));
    return card && card.v === 1 && card.payload && typeof card.payload === 'object' ? card : null;
  } catch (_) {
    return null; // a damaged card reads as empty
  }
}

export function listSlots() {
  return Array.from({ length: SLOT_COUNT }, (_, index) => {
    const label = `Slot ${index + 1}`;
    const card = open(SLOT_KEY + index);
    if (!card) return { index, label, empty: true };
    const { difficulty, act, floor, hp, maxHp, gold, relics, score, state } = card.payload;
    return { index, label, empty: false, savedAt: card.savedAt, difficulty, act, floor, hp, maxHp, gold, relics: Array.isArray(relics) ? relics.length : 0, score, state };
  });
}

export function saveToSlot(slotIndex, payload) {
  return isSlot(slotIndex) && store(SLOT_KEY + slotIndex, payload);
}

export function loadFromSlot(slotIndex) {
  return isSlot(slotIndex) ? open(SLOT_KEY + slotIndex)?.payload ?? null : null;
}

export function deleteSlot(slotIndex) {
  return isSlot(slotIndex) && erase(SLOT_KEY + slotIndex);
}

export function saveAuto(payload) {
  return store(AUTO_KEY, payload);
}

export function loadAuto() {
  return open(AUTO_KEY)?.payload ?? null;
}

export function clearAuto() {
  return erase(AUTO_KEY);
}

export function hasAnySave() {
  return loadAuto() !== null || listSlots().some(s => !s.empty);
}
