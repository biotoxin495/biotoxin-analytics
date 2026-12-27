import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('the copy-in consumer regression example runs offline through the public "@biotoxin/analytics/testing" export', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'examples/consumer-regression/privacy.test.mjs'], {cwd: root, encoding: 'utf8', env: {...process.env, NODE_TEST_CONTEXT: undefined, HTTPS_PROXY: 'http://127.0.0.1:1', HTTP_PROXY: 'http://127.0.0.1:1'}});
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /# fail 0/);
  assert.match(run.stdout, /# pass (1[5-9]|[2-9]\d)/);
});
