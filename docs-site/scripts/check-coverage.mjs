// Checks the docs against the captured screens: missing or unused screenshots, screens whose
// markers failed, and numbered callout lists whose length differs from the markers on the image.
// Reads docs/**/*.md(x), static/img/screens/**/*.png and screenshots/.results/capture-report.json.
// Exits 1 when a page points at a missing image or a callout list does not match its markers.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const screensDir = join(root, 'static/img/screens');
const docsDir = join(root, 'docs');

const walk = (dir, test) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === 'api-reference' ? [] : walk(full, test);
    return test(name) ? [full] : [];
  });

const shots = new Set(walk(screensDir, (n) => n.endsWith('.png')).map((f) => relative(screensDir, f).replaceAll('\\', '/')));
const pages = walk(docsDir, (n) => /\.mdx?$/.test(n));

const reportFile = join(root, 'screenshots/.results/capture-report.json');
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : [];
const marksFor = new Map(report.map((r) => [`${r.name}.png`, r.marks]));

const used = new Set();
const missing = [];
const mismatched = [];

for (const page of pages) {
  const text = readFileSync(page, 'utf8');
  const rel = relative(root, page).replaceAll('\\', '/');
  const re = /<Screenshot[^>]*?src="([^"]+)"[^>]*\/>|\/img\/screens\/([^)"'\s]+\.png)/g;
  for (const m of text.matchAll(re)) {
    const src = m[1] ?? m[2];
    used.add(src);
    if (!shots.has(src)) missing.push(`${rel}: ${src}`);
    if (!m[1]) continue;
    // A callout list belongs to the screenshot when it starts before the next screenshot.
    const after = text.slice(m.index + m[0].length);
    const nextShot = after.search(/<Screenshot/);
    const list = after.match(/<ol className="callouts">([\s\S]*?)<\/ol>/);
    const marks = marksFor.get(src);
    const listHere = list && (nextShot === -1 || list.index < nextShot);
    const items = listHere ? (list[1].match(/<li[\s>]/g) ?? []).length : 0;
    if (marks !== undefined && listHere && items !== marks) {
      mismatched.push(`${rel}: ${src} has ${marks} markers but ${items} callouts`);
    }
  }
}

const unused = [...shots].filter((s) => !used.has(s)).sort();
const failed = report.filter((r) => !r.ok);

const section = (title, items) => {
  console.log(`\n${title} (${items.length})`);
  for (const i of items) console.log(`  - ${i}`);
};

console.log(`Pages: ${pages.length}  Screenshots: ${shots.size}  Used: ${used.size}`);
section('Referenced but missing', missing);
section('Callout lists that do not match the markers', mismatched);
section('Captured but not used in any page', unused);
section('Screens whose capture or markers failed', failed.map((r) => `${r.name}: ${r.error}`));

process.exitCode = missing.length || mismatched.length ? 1 : 0;
