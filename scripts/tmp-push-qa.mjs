// 暫時的 QA 工具：合併前刪除。把 tmp-qa/<sha>/ 的輸出用 GitHub API 存回這條 branch，
// 讓沙盒裡的 agent 用 git fetch 拿得到（沙盒下載不了 Actions artifact）。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = process.env.GITHUB_REPOSITORY;
const branch = process.env.GITHUB_REF_NAME;
const dir = process.env.QA_OUT;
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
  if (!response.ok)
    throw new Error(`${method} ${path} → ${response.status} ${await response.text()}`);
  return response.json();
};

const files = [];
const walk = (current) => {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) walk(path);
    else files.push(path);
  }
};
walk(dir);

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
  message: `tmp: QA 輸出 ${dir}（合併前刪除）`,
  tree: newTree.sha,
  parents: [head],
});
await api('PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha });
console.log(`pushed ${files.length} files as ${commit.sha}`);
