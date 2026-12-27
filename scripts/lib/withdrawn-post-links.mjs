// 只接受「基準版本已下架、這次確實移除」的文章引用維護。用原檔重算
// 唯一允許的結果，不從新稿擷取網址，也不接受夾帶其他改寫。
import { execFileSync } from 'node:child_process';
import { isTakenDownData, splitPostSource } from './taken-down-posts.mjs';

const POSTS = 'src/content/posts';
const FILE = /\/(en-)?(gp-\d+)-[a-z0-9-]+\.mdx$/iu;
const LINK = /\[([^\]\n]+)\]\(([^)\n]+)\)/g;
const RECOMMENDATION = /^[ \t]*[-*+]\s+\[[^\]\n]+\]\(([^)\n]+)\)[ \t]*$/u;
const ROUTE =
  /^(?:https:\/\/gu-log\.vercel\.app)?\/(en\/)?posts\/((?:en-)?gp-\d+-[a-z0-9-]+)\/?$/iu;

export function withdrawnPostFileFromHref(href) {
  const match = ROUTE.exec(href);
  if (!match || Boolean(match[1]) !== match[2].startsWith('en-')) return null;
  return POSTS + '/' + match[2].toLowerCase() + '.mdx';
}

export function withdrawnPostMetadata(file, source) {
  const match = FILE.exec(file);
  if (!match) return null;
  const { data } = splitPostSource(source, file);
  const ticket = match[2].toUpperCase();
  if (!isTakenDownData(data) || data.ticketId !== ticket) return null;
  const url = data.sourceUrl?.trim() ?? '';
  if (url && !/^https?:\/\/[^\s()]+$/u.test(url)) return null;
  return { file, ticket, url, english: Boolean(match[1]) };
}

function removedTargets(text, { baseRef, isPresent }) {
  const tickets = new Set([...text.matchAll(/\bgp-\d+\b/gi)].map(([id]) => id.toUpperCase()));
  if (!tickets.size) return [];
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const paths = git('ls-tree', '-r', '--name-only', baseRef, '--', POSTS).split('\n');
  const posts = [];
  for (const path of paths) {
    const id = FILE.exec(path)?.[2].toUpperCase();
    if (!id || !tickets.has(id) || isPresent(path)) continue;
    const metadata = withdrawnPostMetadata(path, git('show', baseRef + ':' + path));
    if (metadata) posts.push(metadata);
  }
  return posts;
}

function replaceLinks(body, byPath, english) {
  const lookup = (href) => byPath.get(withdrawnPostFileFromHref(href));
  const lines = body.split('\n');
  const output = [];
  for (const [i, line] of lines.entries()) {
    const item = RECOMMENDATION.exec(line);
    if (item && lookup(item[1])) {
      if (output.at(-1) === '' && lines[i + 1] === '' && lines[i + 2]?.trim()) output.pop();
      continue;
    }
    output.push(
      line.replace(LINK, (raw, label, href) => {
        const target = lookup(href);
        if (!target) return raw;
        const title =
          label
            .replace(/\bGP-\d+\s*[:：]?\s*/gi, '')
            .replace(/\s{2,}/g, ' ')
            .trim() || (english ? 'original source' : '原始來源');
        return target.url ? '[' + title + '](' + target.url + ')' : title;
      })
    );
  }
  return output.join('\n');
}

// Only the numeric order can move forward when earlier chapters are withdrawn.
// The series name and every other byte are checked by the caller.
export function alignSeriesOrder(metadata, next) {
  const order = /^(series:\n {2}name: [^\n]+\n {2}order: )([1-9]\d*)$/m;
  const current = next.match(order);
  if (!current) return metadata;
  return metadata.replace(order, (raw, prefix, n) =>
    prefix === current[1] && Number(current[2]) < Number(n) ? current[0] : raw
  );
}

export function isWithdrawnPostReferenceCleanup(before, after, targets, english = false) {
  if (!targets.length || before === after) return false;
  const byPath = new Map(targets.map((t) => [t.file, t]));
  const byTicket = new Map(
    targets.filter((t) => t.english === english).map((t) => [t.ticket, t.url])
  );
  const parts = before.match(/^(---\n[\s\S]*?\n---\n)?([\s\S]*)$/);
  let metadata = parts[1] ?? '';
  const body = replaceLinks(parts[2], byPath, english);
  if (body !== parts[2]) {
    const next = after.match(/^(---\n[\s\S]*?\n---\n)/)?.[1];
    if (next) metadata = alignSeriesOrder(metadata, next);
  }
  // 移除已撤文章的取代關係時，仍須保留 deprecated，不能順便復刊。
  const id = metadata.match(/^deprecatedBy: ["']?(GP-\d+)["']?$/m)?.[1];
  if (id && byTicket.has(id)) {
    const reason = english ? 'The former replacement article was withdrawn.' : '原替代文章已撤除。';
    metadata = metadata
      .replace(/^status: ["']deprecated["']$/m, 'status: deprecated')
      .replace(/^deprecatedBy: .*\n/m, '')
      .replace(/^deprecatedReason: .*$/m, 'deprecatedReason: "' + reason + '"');
  }
  if (metadata + body === after) return true;
  if (!english)
    metadata = metadata.replace(/^summary: .*$/m, (line) =>
      line.replace(/\bGP-\d+\b ?/g, (s) => (byTicket.has(s.trim()) ? '原始來源' : s))
    );

  // 內文的純票號引用可換成來源；敘述舊編號的歷史案例則保留序號。
  // 不改程式碼範例。兩種轉法都要整份檔案逐字相符。
  for (const historical of [false, true]) {
    let inFence = false;
    const result = body
      .split('\n')
      .map((line) => {
        if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
        if (inFence) return line;
        if (english) {
          return line.replace(/\bGP-(\d+)\b/g, (ticket, n, i) => {
            const url = byTicket.get(ticket);
            if (!url) return ticket;
            if (historical) return (i ? 'archived' : 'Archived') + ' article no. ' + n;
            return '[the original source](' + url + ')';
          });
        }
        return line.replace(/( ?)\bGP-(\d+)\b( ?)(那篇|的)?/g, (raw, left, n, right, suffix) => {
          const url = byTicket.get('GP-' + n);
          if (!url) return raw;
          if (historical) return '舊版第 ' + n + ' 篇' + (suffix ?? '');
          const label = suffix === '的' ? '原始來源' : '原先那篇';
          return (
            left + '[' + label + '](' + url + ')' + (suffix === '的' ? '的' : suffix ? '' : right)
          );
        });
      })
      .join('\n');
    if (metadata + result === after) return true;
  }
  return false;
}

export function isWithdrawnLinkMaintenance(before, after, options) {
  return isWithdrawnPostReferenceCleanup(
    before,
    after,
    removedTargets(before, options),
    options.file.includes('/en-')
  );
}
