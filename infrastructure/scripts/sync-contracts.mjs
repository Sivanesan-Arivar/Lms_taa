#!/usr/bin/env node
/*
 * Each application is a separate project and carries its own copy of the API contracts
 * (response schemas and role types) in src/contracts. The API's copy is the canonical one.
 *
 *   node infrastructure/scripts/sync-contracts.mjs          copy api -> the portals and the welcome site
 *   node infrastructure/scripts/sync-contracts.mjs --check  exit 1 if any copy has drifted
 *
 * Run --check in CI so a portal can never ship against an out-of-date contract.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = join(root, 'api', 'src', 'contracts');
const portals = ['admin-web', 'student-web', 'guardian-web', 'welcome-web'];
const checkOnly = process.argv.includes('--check');

if (!existsSync(source)) {
  console.error(`Canonical contracts folder not found: ${source}`);
  process.exit(1);
}

const sourceFiles = readdirSync(source).sort();
let drifted = false;

for (const portal of portals) {
  const target = join(root, portal, 'src', 'contracts');

  if (!checkOnly) {
    rmSync(target, { recursive: true, force: true });
    cpSync(source, target, { recursive: true });
    console.log(`synced  ${portal}/src/contracts`);
    continue;
  }

  const targetFiles = existsSync(target) ? readdirSync(target).sort() : [];
  const sameList = JSON.stringify(sourceFiles) === JSON.stringify(targetFiles);
  const sameContent =
    sameList &&
    sourceFiles.every(
      (file) => readFileSync(join(source, file), 'utf8') === readFileSync(join(target, file), 'utf8'),
    );

  if (sameContent) {
    console.log(`ok      ${portal}/src/contracts`);
  } else {
    console.error(`DRIFT   ${portal}/src/contracts differs from api/src/contracts`);
    drifted = true;
  }
}

if (drifted) {
  console.error('\nRun: node infrastructure/scripts/sync-contracts.mjs');
  process.exit(1);
}
