import { test, ok } from './harness.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('account: a guest with data is asked before Sign in, others are not', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./account.flow.mjs', import.meta.url))], { encoding: 'utf8', timeout: 60000 });
  ok(r.status === 0, (r.stdout + r.stderr).slice(0, 400));
});
