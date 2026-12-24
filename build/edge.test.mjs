// Runs edge/worker.js with a pretend GitHub: how long each file may be kept, and which address is asked for.
import test from 'node:test'; import assert from 'node:assert/strict'; import worker from '../edge/worker.js';
const SITE = 'https://voyage.burckandereli.com', PAGES = 'https://burckan.github.io/Voyage-of-Vocabulary';
async function ask(path, { status = 200, site = SITE, method = 'GET' } = {}) {
  const real = globalThis.fetch, asked = []; globalThis.fetch = async (url, o) => { asked.push({ url, cf: o.cf }); return new Response('x', { status, headers: { 'Content-Type': 'text/plain', via: 'varnish' } }); };
  try { const r = await worker.fetch(new Request(site + path, { method })); return { r, asked, kept: asked[0] ? asked[0].cf.cacheTtlByStatus?.['200-299'] ?? asked[0].cf.cacheTtl : null, age: +(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') || '') || [])[1] }; } finally { globalThis.fetch = real; }
}
test('a file asked for with its sum is never kept: an old one would hold up the update', async () => {
  for (const f of ['/index.html', '/js/app.js', '/icons/icon-192.png', '/fonts/caveat-latin.woff2']) { const { asked, kept, age } = await ask(f + '?1a2b3c4d5e6f'); assert.equal(asked[0].url, `${PAGES}${f}?1a2b3c4d5e6f`); assert.equal(kept, 0, f); assert.equal(age, 0, f); }
});
test('a recording asked for with its sum is kept for ten minutes at most', async () => { const { asked, kept, age } = await ask('/voice/00go6roo22jan.mp3?1a2b3c4d'); assert.equal(asked[0].url, `${PAGES}/voice/00go6roo22jan.mp3?1a2b3c4d`); assert.equal(kept, 600); assert.equal(age, 600); });
test('without a sum, recordings, fonts and pictures are kept for a day and code is not', async () => { for (const f of ['/voice/00go6roo22jan.mp3', '/fonts/caveat-latin.woff2', '/screenshots/share.jpg']) assert.equal((await ask(f)).kept, 86400, f); for (const f of ['/', '/sw.js', '/js/app.js']) assert.equal((await ask(f)).kept, 0, f); });
test('other questions in the address are not passed on', async () => { assert.equal((await ask('/js/app.js?x=1')).asked[0].url, `${PAGES}/js/app.js`); });
test('a missing file is not kept', async () => { const { r, asked } = await ask('/icons/none.png', { status: 404 }); assert.equal(r.status, 404); assert.equal(r.headers.get('Cache-Control'), 'no-store'); assert.equal(asked[0].cf.cacheTtlByStatus['300-599'], 0); });
test('http goes to https, and only reading is allowed', async () => { const { r, asked } = await ask('/?nosw', { site: 'http://voyage.burckandereli.com' }); assert.equal(r.status, 301); assert.equal(r.headers.get('Location'), SITE + '/?nosw'); assert.equal(asked.length, 0); assert.equal((await ask('/', { method: 'POST' })).r.status, 405); });
test('the page is passed on unchanged and without the headers of the machines on the way', async () => { const { r } = await ask('/'); assert.match(r.headers.get('Cache-Control'), /no-transform/); assert.equal(r.headers.get('via'), null); });
