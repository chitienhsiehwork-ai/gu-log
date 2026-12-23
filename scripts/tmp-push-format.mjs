// 暫時的工具：合併前刪除。把 Prettier 改過的檔案和檢查結果用 GitHub API 存回 branch。
import { execSync } from 'node:child_process';
import { copyFileSync, readFileSync } from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const branch = process.env.GITHUB_REF_NAME;
const api = async (method, path, body) => {
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`${method} ${path} → ${response.status} ${await response.text()}`);
  }
  return response.json();
};

copyFileSync('/tmp/prettier-check.txt', 'tmp-prettier-check.txt');
const changed = execSync('git diff --name-only', { encoding: 'utf8' }).split('\n').filter(Boolean);
const files = [...changed, 'tmp-prettier-check.txt'];
const head = (await api('GET', `/git/ref/heads/${branch}`)).object.sha;
const baseTree = (await api('GET', `/git/commits/${head}`)).tree.sha;
const tree = [];
for (const file of files) {
  const blob = await api('POST', '/git/blobs', {
    content: readFileSync(file).toString('base64'),
    encoding: 'base64',
  });
  tree.push({ path: file, mode: '100644', type: 'blob', sha: blob.sha });
}
const newTree = await api('POST', '/git/trees', { base_tree: baseTree, tree });
const commit = await api('POST', '/git/commits', {
  message: 'tmp: Prettier 排版結果（合併前整理）',
  tree: newTree.sha,
  parents: [head],
});
await api('PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha });
console.log(`pushed ${files.join(', ')} as ${commit.sha}`);
