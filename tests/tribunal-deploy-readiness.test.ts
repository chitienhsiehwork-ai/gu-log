import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'vitest';
import { expectPassed, runShellTest } from './helpers/shell-test-run';

// 這支只在自己的暫存 writer root 裡跑 tribunal（複製 scripts 過去），不碰 repo 裡的文章，
// 所以不必跟 tribunal-shell-safety-contract 的 runner-error-guard 一起排在最後序列跑。
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEPLOY_READINESS = path.join(ROOT, 'scripts/tests/test-tribunal-deploy-readiness.sh');

describe('Tribunal deploy readiness', () => {
  it('passes deployment readiness with the hermetic writer runner', async () => {
    expectPassed(await runShellTest(DEPLOY_READINESS, 60_000));
  }, 65_000);
});
