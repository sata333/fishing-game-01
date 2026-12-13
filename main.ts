// Entry point for the make.fun bundle: copies game/ and screenshots/ into the
// output directory and writes dossier.json built by the vendored kit code.
// Run with Node 22+ (type stripping):  node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(root, {
  text_max_bytes: 1_000_000,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`dossier.json written to ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
