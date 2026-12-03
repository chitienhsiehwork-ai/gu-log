import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect } from 'vitest';

export const RECOVER_FIXTURES = '--recover-fixtures';
export const RECOVERY_TIMEOUT = 30_000;
const ROOT = path.resolve(__dirname, '../..');

export type ShellRun = {
  status: number | null;
  output: string;
  timedOut: boolean;
  restored: string[];
};

// 逾時只能用 SIGKILL 砍（不然可能卡住），腳本的 EXIT trap 不會跑；只砍 bash 的話，
// 底下還在跑的 tribunal.sh 也會繼續寫檔。所以逾時就砍整個 process group，等全部
// 結束後，有改寫追蹤文章的腳本（runner-error-guard）再用 --recover-fixtures 照它在
// 鎖底下記的 journal 還原。
export function runShellTest(
  script: string,
  timeout: number,
  { root = ROOT, recover = false } = {}
): Promise<ShellRun> {
  return new Promise((resolve, reject) => {
    const child = spawn('bash', [script], { cwd: root, env: process.env, detached: true });
    let output = '';
    let timedOut = false;
    let settled = false;
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (output += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (output += chunk));
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid!, 'SIGKILL');
      } catch {
        // group 已經結束
      }
    }, timeout);
    const finish = (status: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let restored: string[] = [];
      if (timedOut && recover) {
        // 還原要先拿 fixture 鎖：另開 process group（set -m、setsid）逃過砍除的子行程
        // 還拿著鎖時，會等它們結束，不會搶在它們最後一次寫檔之前還原
        const recovery = spawnSync('bash', [script, RECOVER_FIXTURES], {
          cwd: root,
          env: process.env,
          encoding: 'utf8',
          timeout: RECOVERY_TIMEOUT,
        });
        output += `\n[${RECOVER_FIXTURES}]\n${recovery.stdout}${recovery.stderr}`;
        if (recovery.status !== 0) {
          output += `\n${RECOVER_FIXTURES} 沒有完成；journal 留著，下一次跑 guard 會先還原`;
        }
        restored = [...recovery.stdout.matchAll(/^recovered (.+)$/gm)].map((match) =>
          path.relative(root, match[1])
        );
      }
      resolve({ status, output, timedOut, restored });
    };
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    // 逾時後逃過砍除的子行程可能還拿著輸出管線，不等管線關閉
    child.on('exit', (status) => {
      if (!timedOut) return;
      child.stdout.destroy();
      child.stderr.destroy();
      finish(status);
    });
    child.on('close', (status) => finish(status));
  });
}

export function expectPassed(run: ShellRun): void {
  const detail = run.restored.length
    ? `逾時被砍，已還原：${run.restored.join(', ')}\n${run.output}`
    : run.output;
  expect(run.timedOut, detail).toBe(false);
  expect(run.status, detail).toBe(0);
}
