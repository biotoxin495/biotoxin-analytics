// Verifies the committed dist/ is exactly what the current source compiles to (no hosted CI required).
// Usage: npm run dist:check   (fix a failure with: npm run build, then commit dist/)
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const out = mkdtempSync(join(tmpdir(), 'bt-analytics-dist-'));
const list = dir => readdirSync(dir, {recursive: true, withFileTypes: true}).filter(e => e.isFile()).map(e => relative(dir, join(e.parentPath ?? e.path, e.name))).sort();
try {
  const build = spawnSync(process.execPath, [tsc, '-p', join(root, 'tsconfig.json'), '--outDir', out], {cwd: root, encoding: 'utf8'});
  if (build.status !== 0) { console.error(build.stdout + build.stderr); process.exit(1); }
  const fresh = list(out), committed = list(join(root, 'dist'));
  const problems = [];
  for (const f of fresh) if (!committed.includes(f)) problems.push(`missing from dist/: ${f}`);
  for (const f of committed) if (!fresh.includes(f)) problems.push(`stale file in dist/: ${f}`);
  for (const f of fresh) if (committed.includes(f) && readFileSync(join(out, f), 'utf8') !== readFileSync(join(root, 'dist', f), 'utf8')) problems.push(`out of date: dist/${f}`);
  if (problems.length) { console.error(`dist/ does not match source:\n  ${problems.join('\n  ')}\nRun "npm run build" and commit dist/.`); process.exit(1); }
  console.log(`dist/ is current (${fresh.length} files).`);
} finally { rmSync(out, {recursive: true, force: true}); }
