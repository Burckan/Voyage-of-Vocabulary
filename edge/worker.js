// voyage.burckandereli.com: passes the game on from GitHub Pages, with its own caching and headers.
const ORIGIN = 'https://burckan.github.io/Voyage-of-Vocabulary';
const DAY = 86400, YEAR = 31536000;
const HIDE = ['x-github-request-id', 'x-fastly-request-id', 'x-served-by', 'x-cache', 'x-cache-hits', 'x-timer', 'via', 'x-proxy-cache', 'x-origin-cache', 'x-xss-protection', 'expires', 'access-control-allow-origin'];
const plain = (text, status, extra = {}) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...extra } });

// How long a file may be kept. Recordings asked for with their version (?voyage-voice-v1) never change under that address.
// Everything the game is built from is checked again each time, so an update never mixes old and new files.
function keep(path, version) {
  if (/^\/voice\/[^/]+\.mp3$/.test(path)) return version ? YEAR : DAY;
  return /^\/(icons|screenshots|fonts)\//.test(path) ? DAY : 0;
}

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return plain('Method not allowed', 405, { Allow: 'GET, HEAD' });
    const url = new URL(request.url); let path = url.pathname;
    if (/%2e|%5c|%25|\\|\.\./i.test(path)) return plain('Bad request', 400);
    if (path === '/') path = '/index.html';
    if (path === '/favicon.ico') path = '/icons/favicon-32.png';
    const version = /^\?voyage-voice-v\d+$/.test(url.search), age = keep(path, version);
    const ask = new Headers(); for (const h of ['range', 'if-none-match', 'if-modified-since', 'accept']) if (request.headers.has(h)) ask.set(h, request.headers.get(h));
    let from;
    try {
      from = await fetch(ORIGIN + path + (version ? url.search : ''), { method: request.method, headers: ask, redirect: 'manual', cf: age ? { cacheEverything: true, cacheTtlByStatus: { '200-299': age, '300-599': 0 } } : { cacheTtl: 0 } });
    } catch (e) {
      console.error(JSON.stringify({ event: 'upstream_fetch_failed', path, error: String(e) }));
      return plain('The game cannot be reached right now. Please try again in a minute.', 502, { 'Cache-Control': 'no-store' });
    }
    const headers = new Headers(from.headers); for (const h of HIDE) headers.delete(h);
    const to = headers.get('location'); if (to && to.startsWith(ORIGIN)) headers.set('location', to.slice(ORIGIN.length) || '/');
    headers.set('Cache-Control', [200, 206, 304].includes(from.status) ? (age ? `public, max-age=${age}${version ? ', immutable' : ''}` : 'public, max-age=0, must-revalidate') : 'no-store');
    if (path === '/manifest.webmanifest') headers.set('Content-Type', 'application/manifest+json; charset=utf-8');
    headers.set('X-Content-Type-Options', 'nosniff'); headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('X-Frame-Options', 'SAMEORIGIN'); headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    return new Response(request.method === 'HEAD' ? null : from.body, { status: from.status, headers });
  },
};
