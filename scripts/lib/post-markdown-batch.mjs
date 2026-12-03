// 把一批文章轉成 Markdown 成品：讀原始 MDX、/api/posts JSON 跟 build 好的 HTML，回傳 Markdown
// 內容（不寫檔，全部成功後才由 build-post-markdown.mjs 一起寫出去）。
// build-post-markdown.mjs 會開幾個 worker thread 平行跑這支（每篇各自獨立，不共用狀態）；
// 文章少的時候（例如測試）就在主執行緒直接呼叫 exportPostMarkdown。
import fs from 'node:fs/promises';
import path from 'node:path';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';

import { serializeMarkdownArtifact } from './post-markdown-exporter.mjs';

export const WORKER_KIND = 'gu-log-post-markdown-batch';

export async function exportPostMarkdown(
  { slug, sourceFile },
  { root, postsDir, distDir, jsonDir, siteOrigin }
) {
  const sourcePath = path.join(postsDir, sourceFile);
  const jsonPath = path.join(jsonDir, `${slug}.json`);
  const [rawMdx, jsonText] = await Promise.all([
    fs.readFile(sourcePath, 'utf8'),
    fs.readFile(jsonPath, 'utf8'),
  ]);
  const postJson = JSON.parse(jsonText);
  if (postJson.slug !== slug) {
    throw new Error(`${slug}: JSON slug ${JSON.stringify(postJson.slug)} does not match filename`);
  }
  if (!['zh-tw', 'en'].includes(postJson.lang)) {
    throw new Error(`${slug}: unsupported JSON lang ${JSON.stringify(postJson.lang)}`);
  }

  const languageRoot = postJson.lang === 'en' ? 'en/posts' : 'posts';
  const htmlPath = path.join(distDir, languageRoot, slug, 'index.html');
  const html = await fs.readFile(htmlPath, 'utf8');
  const result = serializeMarkdownArtifact({
    rawMdx,
    postJson,
    html,
    siteOrigin,
    sourceName: path.relative(root, sourcePath),
  });
  if (result.markdown.trim().length === 0) {
    throw new Error(`${slug}: generated Markdown is empty`);
  }

  return {
    slug,
    markdown: result.markdown,
    outputPath: path.join(distDir, languageRoot, `${slug}.md`),
    inventory: {
      components: [...result.inventory.components],
      nativeElements: [...result.inventory.nativeElements],
      expressionForms: [...result.inventory.expressionForms],
    },
  };
}

// Worker 協定：worker 回 ready 就領一小批，做完回 result 再領下一批；主執行緒回 done 就收工。
// 用小批領工而不是一開始平均切：文章長短差很多，先做完的 worker 會自己多拿。
if (!isMainThread && workerData?.kind === WORKER_KIND) {
  parentPort.on('message', async (message) => {
    if (message.type === 'done') {
      parentPort.close();
      return;
    }
    try {
      const items = [];
      for (const post of message.posts) items.push(await exportPostMarkdown(post, workerData));
      parentPort.postMessage({ type: 'result', items });
    } catch (error) {
      parentPort.postMessage({ type: 'error', message: error?.stack ?? String(error) });
    }
  });
  parentPort.postMessage({ type: 'ready' });
}
