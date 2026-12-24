// Runs sw.js on a pretend device: a player must never end up with files of two versions, and must get replaced recordings.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import { webcrypto, createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), text = fs.readFileSync(new URL('sw.js', root), 'utf8'), SCOPE = 'https://game.test/';
const lists = vm.runInNewContext(text.slice(text.indexOf('const SHELL ='), text.indexOf('const abs =')) + '; ({ SHELL, VOICE })'), sum = (b, n) => createHash('sha256').update(b).digest('hex').slice(0, n);

function device({ changed = {}, saved = {} } = {}) {
  const on = {}, asked = [], stores = new Map(Object.entries(saved).map(([n, o]) => [n, new Map(Object.entries(o))]));
  const caches = { keys: async () => [...stores.keys()], delete: async n => stores.delete(n), open: async n => { if (!stores.has(n)) stores.set(n, new Map()); const m = stores.get(n); return { keys: async () => [...m.keys()].map(url => ({ url })), put: async (u, r) => { m.set(u, r); }, match: async u => m.get(u), delete: async r => m.delete(r.url || r) }; } };
  const fetch = async r => { const url = new URL(r.url || r), f = url.pathname.slice(1); asked.push(url.pathname.slice(1) + url.search); const body = changed[f] ?? (fs.existsSync(new URL(f, root)) ? fs.readFileSync(new URL(f, root)) : null); return body === null ? new Response('', { status: 404 }) : new Response(body); };
  const self = { registration: { scope: SCOPE }, clients: { claim: async () => {}, matchAll: async () => [] }, skipWaiting: async () => {}, addEventListener: (n, f) => { on[n] = f; } };
  vm.runInNewContext(text, { self, caches, fetch, crypto: webcrypto, URL, Response, Request, setTimeout: f => f(), Uint8Array, Set, Promise });
  const run = async (name, extra = {}) => { let p; on[name]({ waitUntil: x => { p = x; }, respondWith: x => { p = x; }, ...extra }); return p; };
  return { run, stores, asked };
}
const build = /BUILD = '(\w+)'/.exec(text)[1], shell = 'voyage-shell-' + build, first = Object.keys(lists.VOICE)[0];

test('the sums in sw.js are the sums of the files', () => { for (const [f, s] of Object.entries(lists.SHELL)) assert.equal(sum(fs.readFileSync(new URL(f, root)), 12), s, f); for (const [k, s] of Object.entries(lists.VOICE)) assert.equal(sum(fs.readFileSync(new URL(`voice/${k}.mp3`, root)), 8), s, k); });
test('the whole game is saved when every file matches', async () => { const d = device(); await d.run('install'); assert.equal(d.stores.get(shell).size, Object.keys(lists.SHELL).length); });
test('one file of another version stops the update and saves nothing', async () => { const d = device({ changed: { 'js/rules.js': 'export const old = 1;' } }); await assert.rejects(d.run('install'), /another version/); assert.ok(!d.stores.has(shell)); });
test('a replaced recording is fetched again, the others stay', async () => {
  const url = (k, s) => `${SCOPE}voice/${k}.mp3?${s}`, saved = Object.fromEntries(Object.entries(lists.VOICE).map(([k, s]) => [url(k, k === first ? '00000000' : s), 'x'])), d = device({ saved: { 'voyage-voice-v1': saved, 'voyage-shell-old': {} } });
  await d.run('activate'); assert.ok(!d.stores.has('voyage-shell-old')); await d.run('message', { data: { type: 'save-voice' } });
  assert.deepEqual(d.asked, [`voice/${first}.mp3?${lists.VOICE[first]}`]); assert.equal(d.stores.get('voyage-voice-v1').size, Object.keys(lists.VOICE).length);
});
test('a wrong recording is never kept', async () => { const d = device({ changed: { [`voice/${first}.mp3`]: 'noise' } }); await d.run('message', { data: { type: 'save-voice' } }); assert.ok(![...d.stores.get('voyage-voice-v1').keys()].some(u => u.includes(first))); });
