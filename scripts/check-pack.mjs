// Dry-runs `npm pack` and verifies the tarball contents without publishing or writing a file.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const run = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {cwd: root, encoding: 'utf8'});
if (run.status !== 0) { console.error(run.stderr); process.exit(1); }
const files = JSON.parse(run.stdout)[0].files.map(f => f.path);
const required = ['package.json', 'README.md', 'docs/INTEGRATION.md', 'dist/index.js', 'dist/index.d.ts', 'dist/diagnostics.js', 'dist/routes.js', 'dist/testing.js', 'dist/testing.d.ts', 'react/index.js', 'react/index.d.ts', 'styles/consent.css'];
const forbidden = [/^src\//, /^tests\//, /^scripts\//, /^\.ldc\//, /^node_modules\//, /(^|\/)\.env/, /\.tgz$/];
const problems = [
  ...required.filter(f => !files.includes(f)).map(f => `missing from package: ${f}`),
  ...files.filter(f => forbidden.some(re => re.test(f))).map(f => `unexpected file in package: ${f}`),
];
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`npm pack dry run ok (${files.length} files).`);
