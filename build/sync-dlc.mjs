// Syncs the polished runtime bundle of IELTS-Tower into dlc/tower/ for Voyage of Vocabulary's built-in Story Expansion DLC.
// Usage:
//   node build/sync-dlc.mjs          sync files and update dlc/tower/dlc-manifest.json
//   node build/sync-dlc.mjs --check  verify dlc/tower/ matches ../IELTS-Tower (exit 1 if out of date)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.resolve(root, '..', 'IELTS-Tower');
const destRoot = path.join(root, 'dlc', 'tower');

const COPY_FILES = ['index.html', 'manifest.webmanifest'];
const COPY_DIRS = ['art', 'camp', 'run', 'icons', 'voice'];

function sha(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function collectFiles(baseDir) {
  const out = [];
  for (const rel of COPY_FILES) {
    const full = path.join(baseDir, rel);
    if (!fs.existsSync(full)) throw new Error(`Missing source file: ${full}`);
    out.push(rel);
  }
  for (const dir of COPY_DIRS) {
    const fullDir = path.join(baseDir, dir);
    if (!fs.existsSync(fullDir)) throw new Error(`Missing source dir: ${fullDir}`);
    const entries = fs.readdirSync(fullDir).filter(f => !f.startsWith('.')).sort();
    for (const name of entries) {
      const full = path.join(fullDir, name);
      if (fs.statSync(full).isFile()) out.push(`${dir}/${name}`);
    }
  }
  return out.sort();
}

function walkExisting(dir, relPrefix = '') {
  if (!fs.existsSync(dir)) return [];
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) list.push(...walkExisting(full, rel));
    else if (entry.isFile()) list.push(rel);
  }
  return list.sort();
}

if (!fs.existsSync(sourceRoot)) {
  console.error(`IELTS-Tower repo not found at ${sourceRoot}`);
  process.exit(1);
}

const files = collectFiles(sourceRoot);
const indexHtml = fs.readFileSync(path.join(sourceRoot, 'index.html'), 'utf8');
const buildMatch = /const APP_BUILD = '([0-9a-f]+)'/.exec(indexHtml);
const towerBuild = buildMatch ? buildMatch[1] : 'unknown';
const voiceCount = files.filter(f => f.startsWith('voice/') && f.endsWith('.mp3')).length;
const shellFiles = files.filter(f => !f.startsWith('voice/'));

const shellSums = Object.fromEntries(
  shellFiles.map(rel => [rel, sha(fs.readFileSync(path.join(sourceRoot, rel))).slice(0, 12)]),
);
const manifestObj = {
  id: 'tower-of-cohesion',
  title: 'Tower of Cohesion',
  build: towerBuild,
  shellCount: shellFiles.length,
  voiceCount,
  totalFiles: files.length,
  shell: shellSums,
};
const manifestJson = JSON.stringify(manifestObj, null, 2) + '\n';

const checkOnly = process.argv.includes('--check');
const expectedSet = new Set([...files, 'dlc-manifest.json']);
const existing = walkExisting(destRoot);
const stale = existing.filter(rel => !expectedSet.has(rel));

let changed = 0;
let copied = 0;
const diffs = [];

for (const rel of files) {
  const srcPath = path.join(sourceRoot, rel);
  const dstPath = path.join(destRoot, rel);
  const srcBuf = fs.readFileSync(srcPath);
  const dstBuf = fs.existsSync(dstPath) ? fs.readFileSync(dstPath) : null;
  if (!dstBuf || !srcBuf.equals(dstBuf)) {
    changed++;
    diffs.push(rel);
    if (!checkOnly) {
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.writeFileSync(dstPath, srcBuf);
      copied++;
    }
  }
}

const manifestPath = path.join(destRoot, 'dlc-manifest.json');
const oldManifest = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null;
if (oldManifest !== manifestJson) {
  changed++;
  diffs.push('dlc-manifest.json');
  if (!checkOnly) {
    fs.mkdirSync(destRoot, { recursive: true });
    fs.writeFileSync(manifestPath, manifestJson);
    copied++;
  }
}

if (!checkOnly && stale.length) {
  for (const rel of stale) {
    fs.rmSync(path.join(destRoot, rel), { force: true });
  }
}

if (checkOnly) {
  if (changed || stale.length) {
    console.log(`DLC out of date: ${changed} changed (${diffs.slice(0, 8).join(', ')}), ${stale.length} stale. Run node build/sync-dlc.mjs`);
    process.exit(1);
  }
  console.log(`DLC up to date: Tower build ${towerBuild}, ${shellFiles.length} shell files, ${voiceCount} recordings`);
  process.exit(0);
}

console.log(`Synced DLC Tower of Cohesion (build ${towerBuild}): ${copied} updated, ${stale.length} removed, ${files.length} total files (${voiceCount} recordings)`);
