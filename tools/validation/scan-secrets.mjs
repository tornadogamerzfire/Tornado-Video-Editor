// Scans the repository for likely secret material without printing values.
// Usage: node tools/validation/scan-secrets.mjs [root]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'release', 'build', '.git', 'out', 'coverage', '.hyperframes', 'checkpoints', 'generated']);
const SKIP_EXT = new Set(['.exe', '.apk', '.mp4', '.ico', '.png', '.jpg', '.jpeg', '.gif', '.jar', '.wav', '.zip', '.map', '.svg']);
const SKIP_FILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'package.json']);

const PATTERNS = [
  { name: 'Gemini API key', re: /\bAIza[0-9A-Za-z_-]{20,}\b/g },
  { name: 'Supabase service-role secret (sb_secret_)', re: /\bsb_secret_[0-9A-Za-z_-]{20,}\b/g },
  { name: 'Supabase publishable key', re: /\bsb_publishable_[0-9A-Za-z_-]{20,}\b/g, warnOnly: true },
  { name: 'JWT-like secret (eyJ...)', re: /\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}/g },
  // Long base64-looking blobs that are NOT pure hex, NOT lockfile integrity,
  // NOT file paths, NOT prose, NOT identifiers with mixed case words.
  { name: 'long base64-like blob',
    re: /\b[0-9A-Za-z+/]{43,}={0,2}\b/g,
    skip: (s) => /^[0-9a-fA-F]+$/.test(s) || /^sha(1|256|384|512)-/.test(s) || /[a-z]{30,}/.test(s) || /[\/\\()[\]{},:;|]/.test(s) || /[A-Za-z]{6,}[A-Z][a-z]+/.test(s) },
];

let files = 0;
let findings = 0;
const info = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name));
    } else {
      if (SKIP_FILES.has(entry.name)) continue;
      const ext = extname(entry.name).toLowerCase();
      if (SKIP_EXT.has(ext)) continue;
      const file = join(dir, entry.name);
      if (statSync(file).size > 2_000_000) continue;
      files += 1;
      let text;
      try { text = readFileSync(file, 'utf8'); } catch { continue; }
      for (const { name, re, warnOnly, skip } of PATTERNS) {
        for (const match of text.matchAll(re)) {
          const raw = match[0];
          if (skip && skip(raw)) continue;
          const masked = raw.length > 12 ? raw.slice(0, 4) + '…' + raw.slice(-4) : '***';
          const line = `[${name}] ${file} -> ${masked}`;
          if (warnOnly) info.push(line);
          else { console.log(`FOUND ${line}`); findings += 1; }
        }
      }
    }
  }
}

walk(root);
console.log(`\nScanned ${files} text files.`);
for (const line of info) console.log(`INFO  ${line}`);
if (findings > 0) {
  console.log(`${findings} potential secret value(s) found. Review each hit.`);
  process.exit(1);
}
console.log('No high-risk secret values found.');
