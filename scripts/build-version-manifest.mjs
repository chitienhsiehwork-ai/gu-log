#!/usr/bin/env node
/**
 * build-version-manifest.mjs
 *
 * Counts git commits per post file and writes src/data/post-versions.json.
 * Run before `astro build`. On a shallow clone it cannot count history, so it
 * keeps the committed manifest only when the build declares that is expected
 * (`VERCEL`, or `POST_VERSIONS_ALLOW_SHALLOW=1`); anywhere else it fails closed.
 *
 * Output format: { "mp-231-20260331-pawelhuryn-vibe-engineering-vibe-coding": 3, ... }
 * Key = post id (filename without .mdx), Value = commit count.
 *
 * Merge-aware in two ways:
 * - while a merge is in progress, walk HEAD plus the incoming head(s) so their
 *   history is available, and take the post path set from those tips instead of
 *   the worktree. The custom merge driver runs before git writes MERGE_HEAD or
 *   the other merged files, so it passes the incoming heads explicitly via
 *   POST_VERSIONS_MERGE_HEADS (see scripts/merge-post-versions.sh);
 * - after a merge, inspect each parent diff (`git log -m`) for rename edges so
 *   a path canonicalised by the merge keeps its second-parent history.
 *
 * Merge commits provide lineage only. They are not counted as article touches,
 * matching the historical manifest semantics and avoiding version bumps from
 * ordinary PR merge commits.
 */
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  writeFileSync,
  mkdirSync,
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, '..');
const outPath = join(repoRoot, 'src', 'data', 'post-versions.json');
const postsDir = join(repoRoot, 'src', 'content', 'posts');
const checkOnly = process.argv.includes('--check');
const includeStaged = process.argv.includes('--include-staged');

function isShallowRepository() {
  const result = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
    encoding: 'utf-8',
    cwd: repoRoot,
  }).trim();

  if (result === 'true') return true;
  if (result === 'false') return false;
  throw new Error(`Invalid shallow repository probe result: ${JSON.stringify(result)}`);
}

function buildManifest() {
  // Detect merge-in-progress and include the incoming head(s) in the walk so the
  // regenerated manifest sees commits from both sides of the merge.
  // `git rev-parse --git-path` is required here: in a linked worktree `.git`
  // is a file and MERGE_HEAD lives under the worktree-specific gitdir.
  const revs = ['HEAD', ...getMergeHeads()];
  const versions = buildCurrentPostVersions(revs);

  const next = JSON.stringify(versions, null, 2) + '\n';
  const count = Object.keys(versions).length;
  const hints = [];
  if (revs.length > 1) hints.push('merge-aware');
  if (includeStaged) hints.push('including staged changes');
  const hintText = hints.length > 0 ? ` (${hints.join(', ')})` : '';

  if (checkOnly) {
    const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
    if (current !== next) {
      console.error('❌ post-versions.json is stale. Run: node scripts/build-version-manifest.mjs');
      process.exit(1);
    }
    console.log(`✅ post-versions.json fresh: ${count} posts tracked${hintText}`);
    return;
  }

  mkdirSync(dirname(outPath), { recursive: true });
  replaceManifest(next);
  console.log(`✅ post-versions.json: ${count} posts tracked${hintText}`);
}

function replaceManifest(next) {
  const tempPath = join(dirname(outPath), `.post-versions.json.${process.pid}.${randomUUID()}.tmp`);

  try {
    writeFileSync(tempPath, next);
    renameSync(tempPath, outPath);
  } catch (error) {
    try {
      unlinkSync(tempPath);
    } catch (cleanupError) {
      if (cleanupError?.code !== 'ENOENT') {
        console.error('⚠️  Failed to remove temporary post version manifest:', cleanupError);
      }
    }
    throw error;
  }
}

function getGitPath(name) {
  const path = execFileSync('git', ['rev-parse', '--git-path', name], {
    cwd: repoRoot,
    encoding: 'utf-8',
  }).trim();
  return isAbsolute(path) ? path : resolve(repoRoot, path);
}

function getMergeHeads() {
  // Set by the merge driver: git has not written MERGE_HEAD yet at that point.
  const fromDriver = (process.env.POST_VERSIONS_MERGE_HEADS ?? '').split(/\s+/).filter(Boolean);
  if (fromDriver.length > 0) return fromDriver;

  const mergeHeadPath = getGitPath('MERGE_HEAD');
  return mergeHeadPath && existsSync(mergeHeadPath) ? ['MERGE_HEAD'] : [];
}

function buildCurrentPostVersions(revs) {
  const cache = openHistoryCache();
  const commits = readPostHistory(revs, cache, { mergeDiffs: false });
  const mergeCommits = readPostHistory(revs, cache, { mergeDiffs: true });
  cache.save();
  const mergeInProgress = revs.length > 1;
  const staged = includeStaged ? getStagedPostChanges(revs) : null;
  const lineage = new PathLineage();

  for (const commit of commits) {
    for (const [before, after] of commit.renames) lineage.union(before, after);
  }
  for (const commit of mergeCommits) {
    for (const [before, after] of commit.renames) lineage.union(before, after);
  }
  if (staged) {
    for (const [before, after] of staged.renames) lineage.union(before, after);
  }

  const countsByLineage = new Map();
  for (const commit of commits) incrementTouchedLineages(countsByLineage, lineage, commit.paths);
  // A regular staged commit is a future article touch. During a merge, however,
  // the index describes the merge resolution: the eventual merge commit only
  // contributes rename lineage, so counting the same index here would make the
  // pre-commit manifest one version newer than the post-commit manifest.
  if (staged && !mergeInProgress) {
    incrementTouchedLineages(countsByLineage, lineage, staged.paths);
  }

  const versions = {};
  for (const postPath of getCurrentPostPaths(revs)) {
    const count = countsByLineage.get(lineage.find(postPath)) ?? 0;
    if (count > 0) versions[postIdFromPath(postPath)] = count;
  }
  return versions;
}

// 逐 commit 的改檔紀錄（name-status + rename）只看 commit 本身，commit 不會變，所以算過
// 就存起來。整段歷史開 rename 偵測跑一次 git log 要好幾秒（merge 對每個 parent 都要比），
// 每次 prebuild、pre-commit、pre-push 都重跑；有快取之後只需要列出 commit 清單，再補算
// 新出現的那幾個。清單本身每次都照原本的 git log 條件重列，所以哪些 commit 算進來不受
// 快取影響。快取放在 .git 底下（不進版控、各 worktree 共用），格式或 git 版本不同就整份重算。
const HISTORY_CACHE_FORMAT = 1;
// 缺太多就直接跑一次完整的 git log（冷快取時比逐一補算快）
const FULL_LOG_THRESHOLD = 200;

function postHistoryLogArgs({ mergeDiffs }) {
  const args = ['-c', 'diff.renameLimit=0', 'log', '--format=%x1e%H', '--name-status'];
  if (mergeDiffs) args.push('--merges', '-m');
  return args;
}

function gitText(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
    cwd: repoRoot,
    ...options,
  });
}

function listPostHistoryCommits(revs, { mergeDiffs }) {
  const args = ['log', ...revs, '--format=%H'];
  if (mergeDiffs) args.push('--merges', '-m');
  args.push('--', 'src/content/posts/');
  return [...new Set(gitText(args).split('\n').filter(Boolean))];
}

function readPostHistory(revs, cache, { mergeDiffs }) {
  const section = mergeDiffs ? cache.merges : cache.commits;
  const shas = listPostHistoryCommits(revs, { mergeDiffs });
  const missing = shas.filter((sha) => !section.has(sha));
  if (missing.length > 0) {
    const args = postHistoryLogArgs({ mergeDiffs });
    let output;
    if (missing.length > FULL_LOG_THRESHOLD) {
      output = gitText([...args, ...revs, '-M', '--', 'src/content/posts/']);
    } else {
      output = gitText(
        [...args, '--no-walk=unsorted', '--stdin', '-M', '--', 'src/content/posts/'],
        {
          input: `${missing.join('\n')}\n`,
        }
      );
    }
    // 沒有任何改檔的 commit 在輸出裡可能只有標頭，先記成空的，下次就不必再算
    for (const sha of missing) section.set(sha, { paths: [], renames: [] });
    for (const [sha, changes] of parseHistory(output)) {
      const entry = section.get(sha) ?? { paths: [], renames: [] };
      // `-m` 會對每個 parent 各印一次同一個 merge，合併成一筆
      entry.paths = [...new Set([...entry.paths, ...changes.paths])];
      entry.renames = [...entry.renames, ...changes.renames];
      section.set(sha, entry);
    }
    cache.dirty = true;
  }
  return shas.map((sha) => {
    const entry = section.get(sha);
    return { paths: new Set(entry.paths), renames: entry.renames };
  });
}

function parseHistory(output) {
  const commits = [];
  for (const record of output.split('\x1e')) {
    const lines = record.split('\n').filter(Boolean);
    if (lines.length === 0) continue;
    const sha = lines.shift();
    const changes = parseNameStatusLines(lines);
    commits.push([sha, { paths: [...changes.paths], renames: changes.renames }]);
  }
  return commits;
}

function openHistoryCache() {
  const disabled = process.env.POST_VERSIONS_HISTORY_CACHE === '0';
  const gitVersion = gitText(['version']).trim();
  const cachePath = join(
    resolve(repoRoot, gitText(['rev-parse', '--git-common-dir']).trim()),
    'gu-log',
    'post-history-cache.json'
  );
  const cache = {
    commits: new Map(),
    merges: new Map(),
    dirty: false,
    save() {
      if (disabled || !this.dirty) return;
      const payload = JSON.stringify({
        format: HISTORY_CACHE_FORMAT,
        gitVersion,
        commits: Object.fromEntries(this.commits),
        merges: Object.fromEntries(this.merges),
      });
      try {
        mkdirSync(dirname(cachePath), { recursive: true });
        const tempPath = `${cachePath}.${process.pid}.${randomUUID()}.tmp`;
        writeFileSync(tempPath, payload);
        renameSync(tempPath, cachePath);
      } catch (error) {
        // 快取寫不進去只是下次再算一次，不影響這次的結果
        console.warn(`⚠️  post history cache not saved: ${error.message}`);
      }
    },
  };
  if (disabled || !existsSync(cachePath)) return cache;
  try {
    const stored = JSON.parse(readFileSync(cachePath, 'utf8'));
    if (stored.format === HISTORY_CACHE_FORMAT && stored.gitVersion === gitVersion) {
      cache.commits = new Map(Object.entries(stored.commits ?? {}));
      cache.merges = new Map(Object.entries(stored.merges ?? {}));
    }
  } catch {
    // 壞掉的快取當作沒有，整份重算後覆寫
  }
  return cache;
}

function getStagedPostChanges(revs) {
  // In an ordinary commit HEAD is the only useful comparison. During a merge,
  // compare the index with both parents: a resolution that renames an incoming
  // path can look like a plain add relative to HEAD but like a rename relative
  // to the incoming head. Both views are needed to preserve lineage before the merge
  // commit exists.
  const bases = revs;
  const combined = { paths: new Set(), renames: [] };

  for (const base of bases) {
    const staged = execFileSync(
      'git',
      [
        '-c',
        'diff.renameLimit=0',
        'diff',
        '--cached',
        base,
        '--name-status',
        '-M',
        '--',
        'src/content/posts/',
      ],
      {
        encoding: 'utf-8',
        cwd: repoRoot,
      }
    );
    const changes = parseNameStatusLines(staged.split('\n').filter(Boolean));
    for (const path of changes.paths) combined.paths.add(path);
    combined.renames.push(...changes.renames);
  }

  return combined;
}

function parseNameStatusLines(lines) {
  const paths = new Set();
  const renames = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = parts[0] ?? '';
    if (status.startsWith('R')) {
      const before = parts[1];
      const after = parts[2];
      if (!isPostPath(before) || !isPostPath(after)) continue;
      renames.push([before, after]);
      paths.add(after);
      continue;
    }

    // A copy starts a new article identity, so it must not inherit the source
    // path's history. Only the copy destination is touched by this commit.
    const postPath = status.startsWith('C') ? parts[2] : parts[1];
    if (isPostPath(postPath)) paths.add(postPath);
  }

  return { paths, renames };
}

function incrementTouchedLineages(counts, lineage, paths) {
  const touched = new Set([...paths].map((path) => lineage.find(path)));
  for (const root of touched) counts.set(root, (counts.get(root) ?? 0) + 1);
}

function getCurrentPostPaths(revs) {
  const mergeInProgress = revs.length > 1;
  let paths;
  if (!mergeInProgress) {
    paths = readdirSync(postsDir)
      .filter((file) => file.endsWith('.mdx'))
      .map((file) => `src/content/posts/${file}`);
  } else if (includeStaged) {
    // Pre-commit of a merge commit: the index already holds the resolution
    // (including renames/deletes the resolver staged), so it is authoritative.
    paths = listGitPosts(['ls-files', '--', 'src/content/posts/']);
  } else {
    // The merge driver runs before git writes the other merged files to the
    // worktree, so readdir would miss posts that are new on the incoming side.
    // Derive the merged path set from the tips instead: their union, minus
    // anything any side deleted (or renamed away) relative to the merge-base.
    const tips = revs.map((rev) => new Set(listTreePosts(rev)));
    const mergeBase = getMergeBase(revs);
    const base = mergeBase ? listTreePosts(mergeBase) : [];
    const deleted = new Set(base.filter((path) => tips.some((tip) => !tip.has(path))));
    paths = [...new Set(tips.flatMap((tip) => [...tip]))].filter((path) => !deleted.has(path));
  }

  return paths.sort().filter((postPath) => !isPendingPost(postIdFromPath(postPath), revs));
}

function listTreePosts(rev) {
  return listGitPosts(['ls-tree', '-r', '--name-only', rev, '--', 'src/content/posts/']);
}

function listGitPosts(args) {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
  })
    .split('\n')
    .filter(isPostPath);
}

function getMergeBase(revs) {
  try {
    return execFileSync('git', ['merge-base', '--octopus', ...revs], {
      cwd: repoRoot,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch (error) {
    // Exit 1 = unrelated histories (no common ancestor): nothing was deleted.
    if (error?.status === 1) return '';
    throw error;
  }
}

function isPostPath(path) {
  return path?.startsWith('src/content/posts/') && path.endsWith('.mdx');
}

function postIdFromPath(path) {
  return path.replace('src/content/posts/', '').replace(/\.mdx$/, '');
}

class PathLineage {
  constructor() {
    this.parents = new Map();
  }

  find(path) {
    const parent = this.parents.get(path);
    if (!parent) {
      this.parents.set(path, path);
      return path;
    }
    if (parent === path) return path;
    const root = this.find(parent);
    this.parents.set(path, root);
    return root;
  }

  union(left, right) {
    const leftRoot = this.find(left);
    const rightRoot = this.find(right);
    if (leftRoot !== rightRoot) this.parents.set(leftRoot, rightRoot);
  }
}

function isPendingPost(postId, revs) {
  if (postId.includes('-pending-')) return true;

  const content = readPostContent(postId, revs);
  if (content === null) return false;
  return /^[ \t]*ticketId:[ \t]*["']?[A-Za-z]+-PENDING["']?[ \t]*$/m.test(content);
}

function readPostContent(postId, revs) {
  const postPath = join(postsDir, `${postId}.mdx`);
  if (existsSync(postPath)) return readFileSync(postPath, 'utf8');
  if (revs.length < 2) return null;

  // Mid-merge, a post that exists only on one side may not be in the worktree
  // yet. Read it from the index or one of the merge tips instead.
  const relPath = `src/content/posts/${postId}.mdx`;
  for (const spec of [`:${relPath}`, ...revs.toReversed().map((rev) => `${rev}:${relPath}`)]) {
    try {
      return execFileSync('git', ['show', spec], {
        cwd: repoRoot,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      // Not present at this spec; try the next one.
    }
  }
  return null;
}

try {
  if (isShallowRepository()) {
    // Only build environments that cannot fetch history may fall back to the
    // committed manifest. Everywhere else (merge driver, --check, hooks) a
    // silent skip would keep a stale manifest, so fail closed.
    if (process.env.VERCEL || process.env.POST_VERSIONS_ALLOW_SHALLOW === '1') {
      console.log('⏭️  Shallow clone detected — using committed post-versions.json');
    } else {
      console.error(
        '❌ Shallow clone detected — cannot count post history, refusing to keep a possibly stale post-versions.json.\n' +
          '   Run: git fetch --unshallow origin'
      );
      process.exitCode = 1;
    }
  } else {
    buildManifest();
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`❌ Failed to build post-versions.json: ${message}`);
  process.exitCode = 1;
}
