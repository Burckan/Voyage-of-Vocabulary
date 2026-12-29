// The memory card of the dungeon: three slots and one automatic save, on this device. Tested in build/dungeon.test.mjs.
//
// What is given to saveToSlot and saveAuto: a DungeonRun, its toJSON(), a saved slot (to copy the automatic save into a slot),
// or { runState, title, meta, … }. What comes back:
//   { slot, savedAt, difficulty, act, floor, hp, maxHp, gold, relicsCount, score, title, runState, meta }
// slot is 0–2, or -1 for the automatic save; savedAt is in milliseconds; runState goes into DungeonRun.fromJSON.
// null means there was nothing to save or the slot does not exist; false means the browser refused, and the older save is still there.
import { getDifficulty } from './dungeon-rules.js';

export const SLOT_COUNT = 3;
const AUTO = -1, keyOf = slot => (slot === AUTO ? 'voyage_dungeon_auto_v1' : `voyage_dungeon_slot_${slot + 1}_v1`);
const isSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < SLOT_COUNT;

// Tests, and browsers with storage switched off, have no localStorage: then the saves live in memory until the page closes.
const memory = new Map();
const disk = () => { try { return typeof localStorage?.getItem === 'function' ? localStorage : null; } catch (_) { return null; } };
function read(slot) {
  const key = keyOf(slot);
  try {
    const d = disk(), save = JSON.parse((d ? d.getItem(key) : memory.get(key)) || 'null');
    return save && typeof save === 'object' && !Array.isArray(save) ? { ...save, slot } : null;
  } catch (_) { return null; }
}
function write(slot, save) {
  const d = disk(), text = JSON.stringify(save);
  if (!d) { memory.set(keyOf(slot), text); return true; }
  try { d.setItem(keyOf(slot), text); return true; } catch (_) { return false; }
}
function remove(slot) {
  const had = !!read(slot), d = disk();
  try { if (d) d.removeItem(keyOf(slot)); else memory.delete(keyOf(slot)); } catch (_) { return false; }
  return had;
}

function snapshot(slot, payload) {
  if (!payload || typeof payload !== 'object') return null;
  const plain = JSON.parse(JSON.stringify(payload)), run = plain.runState || (Array.isArray(plain.map) ? plain : null);
  const of = (key, other) => run?.[key] ?? plain[key] ?? other; // the run knows better than a summary beside it
  const difficulty = getDifficulty(of('difficulty')).id, act = of('act', 1), floor = of('floor', 1);
  return {
    ...(run ? {} : plain), // no run inside, such as the menu's checkpoint: keep what it says about itself
    slot, savedAt: Date.now(), difficulty, act, floor, hp: of('hp', 0), maxHp: of('maxHp', 0), gold: of('gold', 0),
    relicsCount: run?.relics?.length ?? plain.relicsCount ?? plain.relics?.length ?? 0, score: of('score', 0),
    title: plain.title || `Act ${act} · Floor ${floor} · ${getDifficulty(difficulty).name}`, runState: run, meta: plain.meta || {},
  };
}
function store(slot, payload) {
  const save = snapshot(slot, payload); if (!save) return null;
  return write(slot, save) && read(slot);
}

export const listSlots = () => Array.from({ length: SLOT_COUNT }, (_, slot) => read(slot));
export const hasAnySave = () => !!loadAuto() || listSlots().some(Boolean);
export const saveToSlot = (slotIndex, payload) => (isSlot(slotIndex) ? store(slotIndex, payload) : null);
export const loadFromSlot = slotIndex => (isSlot(slotIndex) ? read(slotIndex) : null);
export const deleteSlot = slotIndex => isSlot(slotIndex) && remove(slotIndex);

// A finished run cannot be continued: saving it clears the automatic save instead, so Continue never opens a lost or won run.
export function saveAuto(payload) {
  const run = payload?.runState || payload;
  if (run?.over || run?.won) { clearAuto(); return null; }
  return store(AUTO, payload);
}
export const loadAuto = () => read(AUTO);
export const clearAuto = () => remove(AUTO);
