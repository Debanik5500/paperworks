// Regenerates the example project files in examples/ from the built-in samples.
// Run with: npm run samples:write
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSamples } from '../src/samples/samples';
import { serializeProjectFile } from '../src/model/validate';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'examples');
mkdirSync(outDir, { recursive: true });

for (const pub of buildSamples()) {
  const file = join(outDir, `${pub.id.replace(/^sample-/, '')}.paperworks.json`);
  writeFileSync(file, serializeProjectFile(pub));
  console.log(`wrote ${file}`);
}
