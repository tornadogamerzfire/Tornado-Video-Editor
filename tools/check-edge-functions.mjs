// Bundle-checks every Supabase Edge Function with esbuild.
// Usage: node tools/check-edge-functions.mjs
import { build } from './../Website/node_modules/esbuild/lib/main.js';
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const functionsDir = join(root, 'supabase', 'functions');
const outDir = join(root, 'docs', 'audit', 'edge-bundle-check');
mkdirSync(outDir, { recursive: true });

const entries = readdirSync(functionsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== '_shared')
  .map((entry) => entry.name)
  .sort();

let failed = 0;
for (const name of entries) {
  const entry = join(functionsDir, name, 'index.ts');
  try {
    const result = await build({
      entryPoints: [entry],
      bundle: true,
      format: 'esm',
      platform: 'neutral',
      external: ['https://*'],
      write: false,
      logLevel: 'silent',
    });
    const out = result.outputFiles[0];
    writeFileSync(join(outDir, `${name}.js`), out.contents);
    console.log(`OK   ${name} (${out.contents.length} bytes)`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} Edge Function(s) failed to bundle.`);
  process.exit(1);
}
console.log(`\nAll ${entries.length} Edge Functions bundled successfully.`);
