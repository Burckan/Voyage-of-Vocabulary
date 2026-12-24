// A small local server for trying the game: node build/serve.mjs [port], then http://localhost:8795
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), port = Number(process.argv[2]) || 8795;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  const data = fs.readFileSync(file), head = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }, r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && data.length) { const a = r[1] ? Number(r[1]) : data.length - Number(r[2]), b = r[1] && r[2] ? Math.min(Number(r[2]), data.length - 1) : data.length - 1; res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${data.length}`, 'content-length': b - a + 1 }); return res.end(data.subarray(a, b + 1)); }
  res.writeHead(200, { ...head, 'content-length': data.length }); res.end(data);
}).listen(port, () => console.log(`Voyage of Vocabulary: http://localhost:${port}`));
