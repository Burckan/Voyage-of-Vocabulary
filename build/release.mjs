// Run after every change, before publishing: lists the recordings and the game files, and gives js/install.js and sw.js the
// same new build id, so installed copies notice the update.
//   node build/release.mjs          update the files
//   node build/release.mjs --check  only check that they are up to date (exit 1 if not)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = f => path.join(root, f), read = f => fs.readFileSync(at(f), 'utf8');
const dir = (d, ok = () => true) => fs.readdirSync(at(d)).filter(f => !f.startsWith('.') && ok(f)).sort().map(f => `${d}/${f}`);
const swap = (t, re, to) => { if (!re.test(t)) throw new Error('Not found: ' + re); return t.replace(re, (_, a, b) => a + to + b); };
const voice = dir('voice', f => f.endsWith('.mp3')).map(f => f.slice(6, -4));
const next = { 'js/voice-index.js': `// Made by build/release.mjs: the recordings in voice/.\nexport const RECORDED = ${JSON.stringify(voice)};\n` };
const shell = ['index.html', 'app.css', 'manifest.webmanifest', ...dir('js'), ...dir('fonts'), ...dir('icons'), ...dir('art')];
const ID = /(APP_BUILD = ')[0-9a-f]+(')/, SW_ID = /(const BUILD = ')[0-9a-f]+(')/;
const sum = (data, n) => crypto.createHash('sha256').update(data).digest('hex').slice(0, n), bytes = f => next[f] || fs.readFileSync(at(f));
const LIST = name => new RegExp(`(const ${name} = )[\\[{][^\\]}]*[\\]}](;)`), sw = read('sw.js');
// The build id comes from the content of everything; the ids themselves count as 0. Then every file gets its own sum.
const hash = crypto.createHash('sha256').update(swap(swap(swap(sw, LIST('SHELL'), '{}'), LIST('VOICE'), '{}'), SW_ID, '0'));
for (const f of [...shell, ...dir('voice')]) hash.update(f).update(f === 'js/install.js' ? swap(read(f), ID, '0') : bytes(f));
const id = hash.digest('hex').slice(0, 10); next['js/install.js'] = swap(read('js/install.js'), ID, id);
const sums = (names, path, n) => JSON.stringify(Object.fromEntries(names.map(k => [k, sum(bytes(path(k)), n)])));
next['sw.js'] = swap(swap(swap(sw, LIST('SHELL'), sums(shell, f => f, 12)), LIST('VOICE'), sums(voice, k => `voice/${k}.mp3`, 8)), SW_ID, id);
const old = Object.keys(next).filter(f => read(f) !== next[f]);
if (process.argv.includes('--check')) { console.log(old.length ? 'Out of date: run node build/release.mjs' : `Up to date: build ${id}, ${voice.length} recordings`); process.exit(old.length ? 1 : 0); }
for (const f of old) fs.writeFileSync(at(f), next[f]);
console.log(`Build ${id}, ${shell.length} files, ${voice.length} recordings`);
