// Scans the repository for remaining Windows/Electron/installer references.
// Usage: node tools/validation/scan-windows-refs.mjs [root]
// Exit code 0 = no actionable references (only labelled historical/harmless hits),
// 1 = one or more actionable references found.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '.');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'release', 'build', '.git', 'out', 'coverage', '.gradle', 'legacy', '.hyperframes', 'checkpoints', 'generated']);
const SKIP_EXT = new Set(['.exe', '.apk', '.mp4', '.ico', '.png', '.jpg', '.jpeg', '.gif', '.jar', '.wav', '.zip', '.map', '.svg']);

const PATTERNS = [
  { name: 'Windows platform', re: /\bwindows\b|\bWindows\b/gi },
  { name: 'Electron', re: /\belectron\b|\bElectron\b|\belectron-builder\b|\bwin-unpacked\b|\bwin32\b/gi },
  { name: 'NSIS installer', re: /\bnsis\b|\bNSIS\b|\binstaller\b/gi },
  { name: 'Windows exe', re: /\.exe\b/gi },
  { name: 'HyperFrames/FFmpeg render path', re: /\bhyperframes\b|\bHyperFrames\b|\bffmpeg\b|\bffprobe\b|\bgsap\b|\bGSAP\b/gi },
  { name: 'Desktop app', re: /\bdesktop\b|\bDesktop\b/gi },
];

// Files where matches are explicitly allowed (labelled historical, generic
// tooling, or intentionally-reference-the-removal).
const ALLOWED_FILES = [
  'CHANGELOG.md',
  'releases/README.md',
  'README.md',
  'docs/FINAL_CODEBASE_AUDIT.md',
  'docs/audit/completion-pass-2026-11-04.md',
  'docs/audit/completion-pass-2026-11-06.md',
  'docs/audit/completion-pass-admob-2026-11-06.md',
  'docs/audit/SECOND_PASS_REPAIR_REPORT.md',
  'docs/legacy/HYPERFRAMES_RESEARCH.md',
  'docs/SUPABASE_INTEGRATION_HANDOFF.md',
  'docs/SUPABASE_DATABASE_SPECIFICATION.md',
  'docs/TESTING.md',
  'docs/DEVELOPMENT_CHECKLIST.md',
  'docs/PROJECT_ARCHITECTURE.md',
  'Android Application/README.md',
  'Android Application/Converter app.bat',
  'Android Application/gradlew.bat',
  'Application/README.md',
  'tools/setup/README.md',
  'tools/validation/scan-secrets.mjs',
  'tools/validation/scan-windows-refs.mjs',
  'Website/package-lock.json',
  'Website/src/pages/ReleaseNotes.tsx',
  'Website/src/tests/Downloads.test.tsx',
  'docs/HYPERFRAMES_ANDROID_FEASIBILITY.md',
  'docs/legacy/HYPERFRAMES_RESEARCH.md',
  'Android Application/app/src/main/java/com/tornado/videoeditor/rendering/HyperFramesComposition.kt',
  'Android Application/app/src/main/java/com/tornado/videoeditor/rendering/RenderPipeline.kt',
  'Android Application/app/src/main/java/com/tornado/videoeditor/PoCRenderActivity.kt',
  'Android Application/app/src/main/res/values/strings.xml',
];

// Historical migrations that intentionally reference the removed platform.
const ALLOWED_PREFIXES = ['supabase/migrations/'];

let files = 0;
const findings = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name));
    } else {
      const ext = extname(entry.name).toLowerCase();
      if (SKIP_EXT.has(ext)) continue;
      const file = join(dir, entry.name);
      if (statSync(file).size > 2_000_000) continue;
      files += 1;
      let text;
      try { text = readFileSync(file, 'utf8'); } catch { continue; }
      const rel = file.slice(root.length + 1).replace(/\\/g, '/');
      for (const { name, re } of PATTERNS) {
        let m;
        while ((m = re.exec(text)) !== null) {
          findings.push({ file: rel, term: name, match: m[0], line: text.slice(0, m.index).split('\n').length });
          // avoid infinite loops on empty matches
          if (m[0].length === 0) re.lastIndex += 1;
        }
      }
    }
  }
}

walk(root);
console.log(`Scanned ${files} text files (excluding build/dependency dirs).`);

const isAllowed = (f) =>
  ALLOWED_FILES.includes(f.file) || ALLOWED_PREFIXES.some((p) => f.file.startsWith(p));
const actionable = findings.filter((f) => !isAllowed(f));
const allowed = findings.filter(isAllowed);

if (actionable.length > 0) {
  console.log(`\nACTIONABLE references (${actionable.length}):`);
  const grouped = {};
  for (const f of actionable) (grouped[f.file] ??= []).push(f);
  for (const [file, hits] of Object.entries(grouped)) {
    console.log(`\n${file}`);
    for (const h of hits.slice(0, 12)) console.log(`  L${h.line}: [${h.term}] ${h.match}`);
    if (hits.length > 12) console.log(`  … +${hits.length - 12} more`);
  }
  process.exit(1);
}

console.log(`\nAllowed (labelled historical / harmless): ${allowed.length} hit(s).`);
if (allowed.length > 0) {
  const filesSet = new Set(allowed.map((f) => f.file));
  console.log('  files:', [...filesSet].join(', '));
}
console.log('No actionable Windows/Electron/installer references remain.');
