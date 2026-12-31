// Unit tests for Voyage of Vocabulary's built-in Story Expansion DLC (Tower of Cohesion) and polish hygiene.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DLC_INFO, getDlcSummary } from '../js/dlc.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dlcDir = path.join(root, 'dlc', 'tower');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    clear: () => map.clear(),
  };
}

test('DLC_INFO metadata points to valid built-in same-origin assets', () => {
  assert.equal(DLC_INFO.id, 'tower-of-cohesion');
  assert.equal(DLC_INFO.title, 'Tower of Cohesion');
  assert.ok(DLC_INFO.entry.startsWith('dlc/tower/'));
  assert.ok(DLC_INFO.cover.startsWith('dlc/tower/'));
  assert.ok(Array.isArray(DLC_INFO.features) && DLC_INFO.features.length >= 4);
  assert.ok(fs.existsSync(path.join(root, DLC_INFO.entry)), 'DLC entry HTML must exist');
  assert.ok(fs.existsSync(path.join(root, DLC_INFO.cover)), 'DLC cover art must exist');
});

test('dlc/tower/dlc-manifest.json matches every synced shell file SHA-256', () => {
  const manifestPath = path.join(dlcDir, 'dlc-manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'dlc-manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.id, 'tower-of-cohesion');
  assert.match(manifest.build, /^[0-9a-f]{10}$/);
  assert.ok(manifest.voiceCount >= 1000, 'Expected full Tower British voice library');
  for (const [rel, sum] of Object.entries(manifest.shell)) {
    const p = path.join(dlcDir, rel);
    assert.ok(fs.existsSync(p), `Missing DLC file: ${rel}`);
    const got = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 12);
    assert.equal(got, sum, `Checksum mismatch for dlc/tower/${rel}`);
  }
});

test('getDlcSummary reads empty, active auto-save, slot, camp, and blocked storage cleanly', () => {
  const prev = globalThis.localStorage;
  try {
    // 1. Fresh state
    globalThis.localStorage = makeStorage();
    const fresh = getDlcSummary();
    assert.equal(fresh.hasSave, false);
    assert.match(fresh.statusLabel, /Ready/i);

    // 2. Active mid-run auto-save (wrapped in Tower slots.js { v: 1, payload } envelope) + slot + camp progress
    globalThis.localStorage = makeStorage({
      ielts_tower_difficulty_v1: 'extreme',
      ielts_tower_auto_v1: JSON.stringify({
        v: 1,
        savedAt: 1798536571828,
        payload: {
          difficulty: 'extreme',
          act: 3,
          floor: 12,
          hp: 48,
          maxHp: 68,
          score: 17750,
          relics: ['red_pen', 'kettle_ember', 'citadel_ward'],
          state: 'battle',
        },
      }),
      ielts_tower_slot_v1_0: JSON.stringify({
        v: 1,
        savedAt: 1798536571828,
        payload: {
          difficulty: 'extreme',
          act: 3,
          floor: 12,
          hp: 48,
          maxHp: 68,
          score: 17750,
          relics: ['red_pen', 'kettle_ember', 'citadel_ward'],
          state: 'battle',
        },
      }),
      ielts_tower_camp_v1: JSON.stringify({ ascent: 100, summited: true, duelWins: 4 }),
    });
    const active = getDlcSummary();
    assert.equal(active.hasSave, true);
    assert.equal(active.slotCount, 1);
    assert.equal(active.act, 3);
    assert.equal(active.floor, 12);
    assert.equal(active.hp, 48);
    assert.equal(active.maxHp, 68);
    assert.equal(active.relicsCount, 3);
    assert.equal(active.difficulty, 'extreme');
    assert.equal(active.summited, true);
    assert.match(active.statusLabel, /Act 3/i);

    // 3. Storage refused (throws)
    globalThis.localStorage = { getItem() { throw new Error('denied'); } };
    const blocked = getDlcSummary();
    assert.equal(blocked.hasSave, false);
    assert.equal(typeof blocked.statusLabel, 'string');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('new DLC and polish files respect house rules (no speechSynthesis, external URLs, or Turkish İ/ı)', () => {
  const files = ['js/dlc.js', 'js/ps-menu.js', 'js/dungeon.js', 'js/app.js', 'sw.js'];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/\bspeechSynthesis\b/.test(src), false, `${rel} must not use speechSynthesis`);
    assert.equal(/https?:\/\//.test(src), false, `${rel} must not embed external http(s) URLs`);
    assert.equal(/[İı]/.test(src), false, `${rel} must not contain Turkish İ/ı`);
  }
});
