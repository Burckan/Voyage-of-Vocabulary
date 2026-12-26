// The player's progress and settings stay on this device.
import { newSave } from './rules.js';
const KEY = 'voyage-of-vocabulary', SETTINGS = 'voyage-of-vocabulary-settings';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };

const old = read(KEY);
export const save = old && old.v === 1 && old.words && typeof old.words === 'object' ? { ...newSave(), ...old } : newSave();
export const settings = { music: true, effects: true, voice: true, teams: ['Team 1', 'Team 2'], ...(read(SETTINGS) || {}) };
// The game may be open twice. Before saving, whatever the other page has changed since our last look is taken over.
let seen = JSON.parse(JSON.stringify(save)); const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function refresh() {
  const theirs = read(KEY); if (!theirs || theirs.v !== 1 || !theirs.words) return;
  for (const id of Object.keys(theirs.words)) if (same(save.words[id], seen.words[id])) save.words[id] = theirs.words[id];
  if (same(save.here, seen.here)) save.here = theirs.here;
  if (same(save.cove, seen.cove) && theirs.cove) save.cove = theirs.cove;
  save.voyages = Math.max(0, (theirs.voyages || 0) + save.voyages - seen.voyages); save.days = [...new Set([...(theirs.days || []), ...save.days])].sort().slice(-400); seen = JSON.parse(JSON.stringify(theirs));
}
export function keep() { refresh(); const ok = write(KEY, save); if (ok) seen = JSON.parse(JSON.stringify(save)); return ok; }
export const onOtherPage = fn => addEventListener('storage', e => { if (e.key === KEY) { refresh(); fn(); } });
export const keepSettings = () => write(SETTINGS, settings);
// Private windows may refuse to store anything: the player should know before typing twenty phrases.
export const canKeep = (() => { try { localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); return true; } catch (_) { return false; } })();
