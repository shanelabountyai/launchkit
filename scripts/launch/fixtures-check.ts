// fixtures:check — each golden file's SHA-256 must match fixtures/golden/MANIFEST.json, and no file may be missing
// from or added to the manifest.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '..', '..', 'fixtures', 'golden');
const manifest: Record<string, string> = JSON.parse(readFileSync(join(DIR, 'MANIFEST.json'), 'utf8')).files;
const files = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'MANIFEST.json').sort();
const problems: string[] = [];
for (const f of files) {
  const h = createHash('sha256').update(readFileSync(join(DIR, f))).digest('hex');
  if (!(f in manifest)) problems.push(`${f}: not in MANIFEST.json`);
  else if (manifest[f] !== h) problems.push(`${f}: sha256 ${h} differs from the manifest`);
}
for (const f of Object.keys(manifest)) if (!files.includes(f)) problems.push(`${f}: in MANIFEST.json but missing`);
for (const p of problems) console.log(p);
console.log(`fixtures:check: ${files.length} files, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
