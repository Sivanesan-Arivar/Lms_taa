// Writes the API's OpenAPI document (api/src/docs/openapi.ts) to static/openapi.json for the API reference.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = resolve(here, '../../api');
const out = resolve(here, '../static/openapi.json');

// Runs inside the api project so its own dependencies (zod, tsx) are used.
const code =
  "import('./src/docs/openapi.ts').then(m => process.stdout.write(JSON.stringify(m.openApiDocument)))";
const json = execFileSync('npx', ['tsx', '-e', JSON.stringify(code)], {
  cwd: apiDir,
  encoding: 'utf8',
  shell: true,
  maxBuffer: 64 * 1024 * 1024,
});

const doc = JSON.parse(json);
// The API serves everything under /api/v1; make that explicit for readers of the reference.
doc.servers = [{ url: 'http://localhost:4000/api/v1', description: 'Local development API' }];
writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
console.log(`Wrote ${Object.keys(doc.paths).length} paths to ${out}`);
