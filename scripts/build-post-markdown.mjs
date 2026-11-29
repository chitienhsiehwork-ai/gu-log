#!/usr/bin/env node

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

import { WORKER_KIND, exportPostMarkdown } from './lib/post-markdown-batch.mjs';
import { writeMarkdownArtifactAtomically } from './lib/post-markdown-exporter.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const POSTS_DIR = path.join(ROOT, 'src/content/posts');
const DIST_DIR = path.join(ROOT, 'dist');
const JSON_DIR = path.join(DIST_DIR, 'api/posts');
const SITE_ORIGIN = 'https://gu-log.vercel.app';

function sameSet(left, right) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function describeSetDifference(label, expected, actual) {
  const missing = [...expected].filter((value) => !actual.has(value)).sort();
  const extra = [...actual].filter((value) => !expected.has(value)).sort();
  return `${label}: missing=[${missing.join(', ')}] extra=[${extra.join(', ')}]`;
}

async function fileSlugs(directory, extension) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  return new Set(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => entry.name.slice(0, -extension.length))
  );
}

async function sourceFilesBySlug(postsDir) {
  const entries = await fs.readdir(postsDir, { withFileTypes: true });
  const files = new Map();
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.mdx')) continue;
    const slug = entry.name.slice(0, -'.mdx'.length).toLowerCase();
    if (files.has(slug)) {
      throw new Error(
        `case-insensitive source slug collision: ${files.get(slug)} and ${entry.name}`
      );
    }
    files.set(slug, entry.name);
  }
  return files;
}

async function htmlSlugs(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const slugs = new Set();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const stat = await fs.stat(path.join(directory, entry.name, 'index.html'));
      if (stat.isFile()) slugs.add(entry.name);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  return slugs;
}

export async function assertInputSlugSets({
  postsDir = POSTS_DIR,
  distDir = DIST_DIR,
  jsonDir = JSON_DIR,
} = {}) {
  const sourceFiles = await sourceFilesBySlug(postsDir);
  const source = new Set(sourceFiles.keys());
  const json = await fileSlugs(jsonDir, '.json');
  const zhHtml = await htmlSlugs(path.join(distDir, 'posts'));
  const enHtml = await htmlSlugs(path.join(distDir, 'en/posts'));
  const html = new Set([...zhHtml, ...enHtml]);

  const errors = [];
  if (!sameSet(source, json)) {
    errors.push(describeSetDifference('source/json slug mismatch', source, json));
  }
  if (!sameSet(source, html)) {
    errors.push(describeSetDifference('source/html slug mismatch', source, html));
  }
  const overlap = [...zhHtml].filter((slug) => enHtml.has(slug));
  if (overlap.length > 0) {
    errors.push(`zh/en HTML slug collision: ${overlap.sort().join(', ')}`);
  }
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return { source, sourceFiles, json, html, zhHtml, enHtml };
}

async function markdownSlugs(distDir) {
  const zh = await fileSlugs(path.join(distDir, 'posts'), '.md');
  const en = await fileSlugs(path.join(distDir, 'en/posts'), '.md');
  return { zh, en, all: new Set([...zh, ...en]) };
}

// 每篇文章都要 parse 一次 MDX 跟一次整頁 HTML，一篇約 10ms、1,259 篇單執行緒要 13 秒多。
// 文章之間互不相干，所以分給幾個 worker thread 一起做。文章太少時開 worker 的成本比省下
// 的多，直接在主執行緒跑。
const MIN_POSTS_PER_WORKER = 64;
const POSTS_PER_REQUEST = 8;
const WRITE_BATCH = 32;

function defaultConcurrency(postCount) {
  const cores = os.availableParallelism?.() ?? os.cpus().length;
  return Math.max(1, Math.min(cores, 8, Math.floor(postCount / MIN_POSTS_PER_WORKER)));
}

async function exportInline(posts, options) {
  const results = [];
  for (const post of posts) results.push(await exportPostMarkdown(post, options));
  return results;
}

function exportWithWorkers(posts, options, concurrency) {
  const queue = [...posts];
  const results = [];
  const workers = [];
  return new Promise((resolve, reject) => {
    let running = concurrency;
    let failed = false;
    const fail = (error) => {
      if (failed) return;
      failed = true;
      Promise.allSettled(workers.map((worker) => worker.terminate())).then(() => reject(error));
    };
    for (let index = 0; index < concurrency; index += 1) {
      const worker = new Worker(new URL('./lib/post-markdown-batch.mjs', import.meta.url), {
        workerData: { kind: WORKER_KIND, ...options },
      });
      workers.push(worker);
      worker.on('message', (message) => {
        if (failed) return;
        if (message.type === 'error') {
          fail(new Error(message.message));
          return;
        }
        if (message.type === 'result') results.push(...message.items);
        const batch = queue.splice(0, POSTS_PER_REQUEST);
        worker.postMessage(batch.length > 0 ? { type: 'work', posts: batch } : { type: 'done' });
      });
      worker.on('error', fail);
      worker.on('exit', (code) => {
        if (failed) return;
        if (code !== 0) {
          fail(new Error(`Markdown export worker exited with code ${code}`));
          return;
        }
        running -= 1;
        if (running > 0) return;
        if (results.length !== posts.length) {
          fail(new Error(`Markdown export finished ${results.length}/${posts.length} posts`));
          return;
        }
        resolve(results);
      });
    }
  });
}

export async function buildPostMarkdown({
  postsDir = POSTS_DIR,
  distDir = DIST_DIR,
  jsonDir = JSON_DIR,
  siteOrigin = SITE_ORIGIN,
  concurrency,
} = {}) {
  const inputs = await assertInputSlugSets({ postsDir, distDir, jsonDir });
  const inventory = {
    components: new Set(),
    nativeElements: new Set(),
    expressionForms: new Set(),
  };
  const posts = [...inputs.source]
    .sort()
    .map((slug) => ({ slug, sourceFile: inputs.sourceFiles.get(slug) }));
  const options = { root: ROOT, postsDir, distDir, jsonDir, siteOrigin };
  const workerCount = concurrency ?? defaultConcurrency(posts.length);

  // 全部文章都轉成功才開始寫檔：中途有一篇失敗就整批不寫，不會留下一半新一半舊的 dist
  const artifacts =
    workerCount > 1
      ? await exportWithWorkers(posts, options, workerCount)
      : await exportInline(posts, options);
  for (const artifact of artifacts) {
    for (const name of artifact.inventory.components) inventory.components.add(name);
    for (const name of artifact.inventory.nativeElements) inventory.nativeElements.add(name);
    for (const name of artifact.inventory.expressionForms) inventory.expressionForms.add(name);
  }

  // 一千多個小檔，一次寫一批讓 libuv 的 I/O threads 一起動
  for (let index = 0; index < artifacts.length; index += WRITE_BATCH) {
    await Promise.all(
      artifacts
        .slice(index, index + WRITE_BATCH)
        .map((artifact) => writeMarkdownArtifactAtomically(artifact.outputPath, artifact.markdown))
    );
  }

  const markdown = await markdownSlugs(distDir);
  if (!sameSet(inputs.source, markdown.all)) {
    throw new Error(
      describeSetDifference('source/Markdown slug mismatch', inputs.source, markdown.all)
    );
  }
  if (!sameSet(inputs.zhHtml, markdown.zh) || !sameSet(inputs.enHtml, markdown.en)) {
    throw new Error('Markdown language path sets do not match their canonical HTML path sets');
  }

  const summary = {
    artifacts: artifacts.length,
    components: [...inventory.components].sort(),
    nativeElements: [...inventory.nativeElements].sort(),
    expressionForms: [...inventory.expressionForms].sort(),
  };
  console.log(`Markdown artifacts: ${JSON.stringify(summary)}`);
  return summary;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  buildPostMarkdown().catch((error) => {
    console.error(`Markdown artifact build failed: ${error.stack ?? error.message}`);
    process.exitCode = 1;
  });
}
