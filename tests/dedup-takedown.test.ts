import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dedupModule from '../scripts/dedup-gate.mjs';
import { useTestTempDirectories } from './helpers/temp-directories';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dedup = dedupModule as any;
const { loadPublishedArticles, layer1Match, layer1Block, formatLayer1Block, layer2Match } = dedup;
const __dirname = path.dirname(new URL(import.meta.url).pathname);

// ════════════════════════════════════════════════════════════════════════════
// taken-down（openspec: post-takedown）：下架文章是「來源已封鎖」，不是「不存在」。
// ════════════════════════════════════════════════════════════════════════════
describe('taken-down posts are blocked sources', () => {
  const makeTempDirectory = useTestTempDirectories({ cleanup: 'afterAll' });
  const postsDir = makeTempDirectory('gu-log-dedup-takedown-');
  const write = (file: string, fm: string[]) =>
    fs.writeFileSync(path.join(postsDir, file), `---\n${fm.join('\n')}\n---\n`);
  write('gp-35-agent-teams.mdx', [
    'ticketId: "GP-35"',
    'title: "Claude Code Agent Teams 官方文件深入解析"',
    'sourceUrl: "https://code.claude.com/docs/en/agent-teams"',
    'tags: ["claude-code", "agent-teams"]',
    'status: "taken-down"',
  ]);
  write('mp-9-live.mdx', [
    'ticketId: "MP-9"',
    'title: "Codex CLI sandbox 設定筆記"',
    'sourceUrl: "https://example.com/codex-sandbox"',
    'tags: ["codex"]',
  ]);
  write('mp-8-deprecated.mdx', [
    'ticketId: "MP-8"',
    'title: "舊文"',
    'sourceUrl: "https://example.com/old"',
    'status: "deprecated"',
    'deprecatedBy: "MP-9"',
  ]);
  const articles = loadPublishedArticles(postsDir);

  it('keeps taken-down posts for identity matching and flags them', () => {
    const byTicket = Object.fromEntries(
      articles.map((article: { ticketId: string; takenDown: boolean }) => [
        article.ticketId,
        article.takenDown,
      ])
    );
    expect(byTicket).toEqual({ 'GP-35': true, 'MP-9': false });
  });

  it('Layer 1 BLOCKs a candidate from a taken-down source and says why', () => {
    const [match] = layer1Match(
      'https://code.claude.com/docs/en/agent-teams/?utm_source=x',
      articles
    );
    expect(match?.article.ticketId).toBe('GP-35');
    expect(formatLayer1Block(match)).toBe(
      'BLOCK: Source blocked — GP-35 was taken down (URL match): Claude Code Agent Teams 官方文件深入解析'
    );
    const [live] = layer1Match('https://example.com/codex-sandbox', articles);
    expect(formatLayer1Block(live)).toBe(
      'BLOCK: Duplicate of MP-9 (URL match): Codex CLI sandbox 設定筆記'
    );
  });

  it('Layer 2 never compares against a taken-down post', () => {
    const result = layer2Match(
      'Claude Code Agent Teams 官方文件深入解析',
      ['claude-code', 'agent-teams'],
      articles
    );
    expect(result.article?.ticketId).not.toBe('GP-35');
    expect(result.verdict).toBe('PASS');
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 下架來源一律擋（openspec: post-takedown〈自動化 SHALL 依狀態處理下架文章〉）：
// 不分候選的系列、也不分下架文章的系列，沒有例外；公開的重複優先回報。
// ════════════════════════════════════════════════════════════════════════════
describe('Layer 1 blocks every taken-down source', () => {
  const article = (ticketId: string, sourceUrl: string, takenDown: boolean) => ({
    file: `${ticketId.toLowerCase()}.mdx`,
    ticketId,
    title: `${ticketId} title`,
    tags: [],
    ...dedup.sourceIdentity(sourceUrl),
    takenDown,
    keywordText: '',
  });
  const URL = 'https://code.claude.com/docs/en/agent-teams';
  const gp35 = article('GP-35', URL, true);
  const gp36 = article('GP-36', `${URL}?ref=x`, true);
  const mp114 = article('MP-114', URL, true);
  const mp9 = article('MP-9', URL, false);

  it('blocks a source taken down only as GP', () => {
    expect(layer1Block(layer1Match(URL, [gp35, gp36]))).toMatch(
      /^BLOCK: Source blocked — GP-35 was taken down/
    );
  });

  it('blocks a source taken down as MP', () => {
    expect(layer1Block(layer1Match(URL, [mp114]))).toMatch(
      /^BLOCK: Source blocked — MP-114 was taken down/
    );
  });

  it('reports a live duplicate before a taken-down source', () => {
    expect(layer1Block(layer1Match(URL, [gp35, mp9]))).toMatch(/^BLOCK: Duplicate of MP-9/);
  });

  const makeTempDirectory = useTestTempDirectories({ cleanup: 'afterAll' });

  it('keeps that contract through the CLI exit codes', () => {
    const root = makeTempDirectory('gu-log-dedup-cli-');
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.copyFileSync(
      path.join(__dirname, '..', 'scripts', 'dedup-gate.mjs'),
      path.join(root, 'scripts', 'dedup-gate.mjs')
    );
    fs.mkdirSync(path.join(root, 'scripts', 'lib'));
    fs.copyFileSync(
      path.join(__dirname, '..', 'scripts', 'lib', 'takedown-source-blocklist.mjs'),
      path.join(root, 'scripts', 'lib', 'takedown-source-blocklist.mjs')
    );
    fs.symlinkSync(path.join(__dirname, '..', 'node_modules'), path.join(root, 'node_modules'));
    const postsDir = path.join(root, 'src', 'content', 'posts');
    fs.mkdirSync(postsDir, { recursive: true });
    const tombstone = (file: string, ticketId: string, url: string) =>
      fs.writeFileSync(
        path.join(postsDir, file),
        `---\nticketId: "${ticketId}"\ntitle: "${ticketId}"\nsourceUrl: "${url}"\nstatus: "taken-down"\n---\n`
      );
    tombstone('gp-35-a.mdx', 'GP-35', URL);
    tombstone('gp-40-b.mdx', 'GP-40', 'https://paid.example.org/story');
    tombstone('mp-114-b.mdx', 'MP-114', 'https://paid.example.org/story');
    const gate = (series: string, url: string) =>
      spawnSync(
        process.execPath,
        [
          path.join(root, 'scripts', 'dedup-gate.mjs'),
          '--series',
          series,
          '--url',
          url,
          '--identity-only',
        ],
        { encoding: 'utf8' }
      );

    const mp = gate('MP', URL); // 〈Pipeline 用已下架的來源〉
    expect(mp.status).toBe(1);
    expect(mp.stdout).toMatch(/^BLOCK: Source blocked — GP-35/);
    const gp = gate('GP', URL); // 〈GP 候選用下架 GP 的來源〉：回 BLOCK，不回 WARN
    expect(gp.status).toBe(1);
    expect(gp.stdout).toMatch(/^BLOCK: Source blocked — GP-35/);
    const gpMp = gate('GP', 'https://paid.example.org/story'); // 〈GP 候選撞到下架的 MP〉
    expect(gpMp.status).toBe(1);
    expect(gpMp.stdout).toMatch(/^BLOCK: Source blocked — /);
    const sd = gate('SD', URL);
    expect(sd.status).toBe(1);
    expect(sd.stdout).toMatch(/^BLOCK: Source blocked — GP-35/);
  });
});
