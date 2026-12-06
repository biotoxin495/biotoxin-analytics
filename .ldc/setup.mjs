import { spawnSync } from 'node:child_process';
for (const args of [['install','--no-package-lock','--no-audit','--no-fund'],['run','build']]) {
  const r = spawnSync('npm', args, { stdio: 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}
