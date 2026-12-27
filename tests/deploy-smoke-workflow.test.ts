import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { buildRedirectConfig } from '../vercel.mjs';

const WORKFLOW_URL = new URL('../.github/workflows/deploy-smoke-test.yml', import.meta.url);
const temporaryDirectories: string[] = [];

type Step = {
  if?: string;
  name?: string;
  run?: string;
  shell?: string;
  env?: Record<string, string>;
};

type Job = {
  if?: string;
  'timeout-minutes'?: number;
  steps: Step[];
};

const normalizeExpression = (value: string | undefined) => value?.replace(/\s+/g, ' ').trim();

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true });
  }
});

// vercel.mjs 的轉址 source 只有兩種特殊語法：結尾的 `{/}?` 與 `:name(regex)` 參數。
function redirectSourcePattern(source: string): RegExp {
  let pattern = '';
  for (const part of source.split(/(\{\/\}\?|:\w+\([^)]*\))/)) {
    const param = /^:(\w+)\((.*)\)$/.exec(part);
    if (part === '{/}?') pattern += '/?';
    else if (param) pattern += `(?<${param[1]}>${param[2]})`;
    else pattern += part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${pattern}$`);
}

describe('redirect smoke checks', () => {
  // 改系列或重新配號後，smoke test 的期望要跟著 vercel.mjs 產生的轉址走，不然上線後才紅。
  it('expects exactly the destination buildRedirectConfig produces for each old URL', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const run = (workflow.jobs['smoke-test'] as Job).steps.map((step) => step.run ?? '').join('\n');
    const checks = [...run.matchAll(/^\s*check_redirect "([^"]+)" "([^"]+)"\s*$/gm)];
    expect(checks.length).toBeGreaterThan(0);

    const manifest = JSON.parse(
      readFileSync(
        new URL('../quality/brand-taxonomy-post-migration.json', import.meta.url),
        'utf8'
      )
    );
    const { redirects } = buildRedirectConfig(manifest);
    const resolve = (pathname: string) => {
      for (const { source, destination } of redirects) {
        const match = redirectSourcePattern(source).exec(pathname);
        if (match) {
          return String(destination).replace(
            /:(\w+)/g,
            (_: string, name: string) => match.groups?.[name] ?? ''
          );
        }
      }
      return null;
    };
    for (const [, from, to] of checks) {
      expect(resolve(from), from).toBe(to);
    }
  });

  it('probes retired GP article aliases as 404s instead of accepting a redirect', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const run = (workflow.jobs['smoke-test'] as Job).steps.map((step) => step.run ?? '').join('\n');
    const checks = [...run.matchAll(/^\s*check_not_found "([^"]+)"\s*$/gm)].map(
      ([, pathname]) => pathname
    );
    expect(checks).toEqual([
      '/posts/gp-1-20260128-demo',
      '/en/posts/en-gp-1-20260128-demo',
      '/posts/gp-2-20260129-claude-code-vs-codex',
      '/en/posts/en-gp-2-20260129-claude-code-vs-codex',
      '/posts/sp-53-20260213-openclaw-setup-guide-review',
      '/en/posts/en-sp-53-20260213-openclaw-setup-guide-review',
      '/posts/sp-7-20260130-clawdbot-architecture-deep-dive',
      '/en/posts/en-sp-7-20260130-clawdbot-architecture-deep-dive',
      '/posts/gp-278-20260928-www-anthropic-agent',
      '/en/posts/en-gp-278-20260928-www-anthropic-agent',
    ]);

    const manifest = JSON.parse(
      readFileSync(
        new URL('../quality/brand-taxonomy-post-migration.json', import.meta.url),
        'utf8'
      )
    );
    const { redirects } = buildRedirectConfig(manifest);
    const resolve = (pathname: string) =>
      redirects.some(({ source }) => redirectSourcePattern(source).test(pathname));
    for (const pathname of checks) {
      expect(resolve(pathname), pathname).toBe(false);
      expect(resolve(`${pathname}/`), `${pathname}/`).toBe(false);
    }
  });

  it('keeps MP-316 canonical URLs in the live smoke checks while retiring its old GP aliases', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const run = (workflow.jobs['smoke-test'] as Job).steps.map((step) => step.run ?? '').join('\n');
    expect(run).toContain('check_live "/posts/mp-316-20260213-openclaw-setup-guide-audit"');
    expect(run).toContain('check_live "/en/posts/en-mp-316-20260213-openclaw-setup-guide-audit"');
    expect(run).toContain('check_not_found "/posts/sp-53-20260213-openclaw-setup-guide-review"');
    expect(run).toContain(
      'check_not_found "/en/posts/en-sp-53-20260213-openclaw-setup-guide-review"'
    );
  });
});

describe('picks listing smoke check', () => {
  // openspec gp-signature-picks〈GP 系列頁沒有可列的文章〉: the GP listing passes with
  // signature picks or with the neutral empty state, never with neither.
  async function runListingStep(gpBody: string) {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const job = workflow.jobs['smoke-test'] as Job;
    const step = job.steps.find(
      (candidate) => candidate.name === 'Smoke test — check picks listings contain canonical posts'
    );
    expect(step?.run).toBeDefined();
    expect(step?.run).not.toContain('gp-series-pause');

    const fixtureRoot = mkdtempSync(path.join(tmpdir(), 'gu-log-listing-smoke-'));
    temporaryDirectories.push(fixtureRoot);
    const postsDirectory = path.join(fixtureRoot, 'src/content/posts');
    const binDirectory = path.join(fixtureRoot, 'bin');
    mkdirSync(postsDirectory, { recursive: true });
    mkdirSync(binDirectory);
    writeFileSync(path.join(postsDirectory, 'mp-1-live.mdx'), '---\n---\n');
    writeFileSync(path.join(fixtureRoot, 'gp-body.html'), gpBody);
    const fakeCurl = path.join(binDirectory, 'curl');
    writeFileSync(
      fakeCurl,
      `#!/bin/sh
for argument in "$@"; do
  case "$argument" in
    */gu-log-picks) cat "$FIXTURE_ROOT/gp-body.html"; exit 0 ;;
    */mogu-picks) printf '<a href="/posts/mp-1-live">MP</a>'; exit 0 ;;
  esac
done
exit 1
`
    );
    chmodSync(fakeCurl, 0o755);
    return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', step?.run ?? 'exit 1'], {
      cwd: fixtureRoot,
      env: {
        ...process.env,
        FIXTURE_ROOT: fixtureRoot,
        PATH: `${binDirectory}:${process.env.PATH}`,
      },
      stdio: 'pipe',
    });
  }

  it('accepts a GP listing with signature picks or with the empty state', async () => {
    const empty = await runListingStep('<p class="gp-empty-notice" data-gp-empty-notice>x</p>');
    expect(empty.status, empty.stdout.toString()).toBe(0);
    const listed = await runListingStep('<a href="/posts/gp-2-pick">Pick</a>');
    expect(listed.status, listed.stdout.toString()).toBe(0);
  });

  it('fails a GP listing that has neither posts nor the empty state', async () => {
    const broken = await runListingStep('<main></main>');
    expect(broken.status).not.toBe(0);
    expect(broken.stdout.toString()).toContain('gp listing has neither posts nor the empty state');
  });
});

describe('series listing smoke check', () => {
  // #1164: /en/level-up 在正式站 404 了一段時間都沒被發現，因為上線後的 smoke
  // test 只檢查部分系列列表頁。路由清單從 src/pages 推出來：頂層目錄底下有
  // [...page].astro 的就是系列列表頁，新增系列時這支測試會要求 smoke step 一起補上。
  const PAGES_URL = new URL('../src/pages/', import.meta.url);
  const seriesListingRoutes = ['', 'en/']
    .flatMap((prefix) =>
      readdirSync(new URL(prefix, PAGES_URL), { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() &&
            existsSync(new URL(`${prefix}${entry.name}/[...page].astro`, PAGES_URL))
        )
        .map((entry) => `${prefix}${entry.name}`)
    )
    .sort();

  async function runSeriesListingStep(failingRoute = '') {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const job = workflow.jobs['smoke-test'] as Job;
    const step = job.steps.find(
      (candidate) => candidate.name === 'Smoke test — check canonical series listing pages'
    );
    expect(step?.run).toBeDefined();

    const fixtureRoot = mkdtempSync(path.join(tmpdir(), 'gu-log-series-smoke-'));
    temporaryDirectories.push(fixtureRoot);
    const binDirectory = path.join(fixtureRoot, 'bin');
    const curlLog = path.join(fixtureRoot, 'curl.log');
    mkdirSync(binDirectory);
    const fakeCurl = path.join(binDirectory, 'curl');
    writeFileSync(
      fakeCurl,
      `#!/bin/sh
for argument in "$@"; do
  case "$argument" in
    https://*)
      printf '%s\\n' "$argument" >> "$CURL_LOG"
      if [ "$argument" = "https://gu-log.vercel.app/$FAILING_ROUTE" ]; then
        printf '404'
        exit 0
      fi
      ;;
  esac
done
printf '200'
`
    );
    chmodSync(fakeCurl, 0o755);
    const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', step?.run ?? 'exit 1'], {
      cwd: fixtureRoot,
      env: {
        ...process.env,
        CURL_LOG: curlLog,
        FAILING_ROUTE: failingRoute,
        PATH: `${binDirectory}:${process.env.PATH}`,
      },
      stdio: 'pipe',
    });
    const requestedRoutes = readFileSync(curlLog, 'utf8')
      .trim()
      .split('\n')
      .map((url) => url.replace('https://gu-log.vercel.app/', ''));
    return { result, requestedRoutes };
  }

  it('requests every zh-tw and en series listing page', async () => {
    expect(seriesListingRoutes).toContain('level-up');
    expect(seriesListingRoutes).toContain('en/level-up');

    const { result, requestedRoutes } = await runSeriesListingStep();
    expect(result.status, result.stdout.toString()).toBe(0);
    expect([...requestedRoutes].sort()).toEqual(seriesListingRoutes);
  });

  it('fails when one listing page, such as /en/level-up, is not 200', async () => {
    const { result } = await runSeriesListingStep('en/level-up');
    expect(result.status).not.toBe(0);
    expect(result.stdout.toString()).toContain('::error::🚨 /en/level-up returned HTTP 404');
  });
});

describe('post-deploy smoke workflow hardening', () => {
  it('runs only terminal Production states and fails closed on deployment errors', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const job = workflow.jobs['smoke-test'] as Job;
    const report = job.steps.find((step) => step.name === 'Report deployment failure');
    const notify = job.steps.find((step) => step.name === 'Notify Telegram — deploy failed');

    expect(normalizeExpression(job.if)).toBe(
      "github.event.deployment.environment == 'Production' && (github.event.deployment_status.state == 'success' || github.event.deployment_status.state == 'failure' || github.event.deployment_status.state == 'error')"
    );
    expect(normalizeExpression(report?.if)).toBe(
      "github.event.deployment_status.state == 'failure' || github.event.deployment_status.state == 'error'"
    );
    expect(report?.run).toContain('exit 1');
    expect(normalizeExpression(notify?.if)).toBe(
      "always() && (github.event.deployment_status.state == 'failure' || github.event.deployment_status.state == 'error')"
    );
  });

  it('keeps event payloads out of shell source under least privilege and a bounded runtime', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const job = workflow.jobs['smoke-test'] as Job;

    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(job['timeout-minutes']).toBe(10);

    const report = job.steps.find((step) => step.name === 'Report deployment failure');
    const notify = job.steps.find((step) => step.name === 'Notify Telegram — deploy failed');

    expect(report?.env).toMatchObject({
      DEPLOYMENT_SHA: '${{ github.event.deployment.sha }}',
      DEPLOYMENT_URL: '${{ github.event.deployment_status.target_url }}',
    });
    expect(report?.run).toContain('"$DEPLOYMENT_SHA"');
    expect(report?.run).toContain('"$DEPLOYMENT_URL"');

    expect(notify?.env).toMatchObject({
      TG_TOKEN: '${{ secrets.TELEGRAM_BOT_TOKEN }}',
      TG_CHAT: '${{ secrets.TELEGRAM_CHAT_ID }}',
      DEPLOYMENT_URL: '${{ github.event.deployment_status.target_url }}',
    });
    expect(notify?.run).toContain('${DEPLOYMENT_URL}');

    const shellSource = job.steps
      .flatMap((step) => (typeof step.run === 'string' ? [step.run] : []))
      .join('\n');

    expect(shellSource).not.toMatch(/\$\{\{\s*github\.event\b/);
  });

  it('selects the latest article routes from frontmatter instead of filename order', async () => {
    const workflow = parse(await readFile(WORKFLOW_URL, 'utf8'));
    const job = workflow.jobs['smoke-test'] as Job;
    const latestArticles = job.steps.find(
      (step) => step.name === 'Smoke test — check latest articles are live'
    );

    expect(latestArticles?.run).toContain('/^translatedDate:/');
    expect(latestArticles?.run).toContain("LC_ALL=C sort -t '|' -k1,1r -k2,2");
    expect(latestArticles?.run).toContain('while IFS= read -r filename');
    expect(latestArticles?.run).not.toMatch(/\bls src\/content\/posts|\bsort -r\b/);
    expect(latestArticles?.shell).toBe('bash');

    const fixtureRoot = mkdtempSync(path.join(tmpdir(), 'gu-log-deploy-smoke-'));
    temporaryDirectories.push(fixtureRoot);
    const postsDirectory = path.join(fixtureRoot, 'src/content/posts');
    const binDirectory = path.join(fixtureRoot, 'bin');
    const curlLog = path.join(fixtureRoot, 'curl.log');
    mkdirSync(postsDirectory, { recursive: true });
    mkdirSync(binDirectory);

    const fixtures = [
      ['gp-1-newest-by-frontmatter.mdx', '2026-07-25'],
      ['gp-2-alpha-tie.mdx', '2026-07-24'],
      ['gp-3-beta-tie.mdx', '2026-07-24'],
      ['gp-4-fourth.mdx', '2026-07-23'],
      ['gp-5-fifth.mdx', '2026-07-22'],
      ['gp-6-sixth.mdx', '2026-07-21'],
      ['gp-7-seventh.mdx', '2026-07-20'],
      ['gp-8-eighth.mdx', '2026-07-19'],
      ['gp-9-ninth.mdx', '2026-07-18'],
      ['mp-1-tenth.mdx', '2026-07-17'],
      ['sd-99-filename-sorts-first.mdx', '2026-01-01'],
      ['en-gp-999-english-is-not-a-zh-route.mdx', '2026-07-27'],
    ] as const;
    for (const [filename, translatedDate] of fixtures) {
      const quote = filename === 'gp-1-newest-by-frontmatter.mdx' ? "'" : '"';
      writeFileSync(
        path.join(postsDirectory, filename),
        `---\ntranslatedDate: ${quote}${translatedDate}${quote}\n---\n`
      );
    }
    // A taken-down post is a tombstone, not a live article (post-takedown):
    // even the newest one must not take a latest-article slot.
    writeFileSync(
      path.join(postsDirectory, 'gp-0-taken-down-newest.mdx'),
      '---\ntranslatedDate: "2026-07-30"\nstatus: "taken-down"\n---\n'
    );

    const fakeCurl = path.join(binDirectory, 'curl');
    writeFileSync(
      fakeCurl,
      `#!/bin/sh
for argument in "$@"; do
  case "$argument" in
    https://*) printf '%s\\n' "$argument" >> "$CURL_LOG" ;;
  esac
done
printf '200'
`
    );
    chmodSync(fakeCurl, 0o755);

    const result = spawnSync(
      'bash',
      ['-e', '-o', 'pipefail', '-c', latestArticles?.run ?? 'exit 1'],
      {
        cwd: fixtureRoot,
        env: {
          ...process.env,
          CURL_LOG: curlLog,
          PATH: `${binDirectory}:${process.env.PATH}`,
        },
        stdio: 'pipe',
      }
    );
    if (result.status !== 0) {
      throw new Error(`latest article smoke fixture failed: ${result.stderr.toString()}`);
    }

    const requestedUrls = readFileSync(curlLog, 'utf8').trim().split('\n');
    expect(requestedUrls).toHaveLength(10);
    expect(requestedUrls.slice(0, 3)).toEqual([
      'https://gu-log.vercel.app/posts/gp-1-newest-by-frontmatter',
      'https://gu-log.vercel.app/posts/gp-2-alpha-tie',
      'https://gu-log.vercel.app/posts/gp-3-beta-tie',
    ]);
    expect(requestedUrls).not.toContain(
      'https://gu-log.vercel.app/posts/sd-99-filename-sorts-first'
    );
    expect(requestedUrls).not.toContain('https://gu-log.vercel.app/posts/gp-0-taken-down-newest');

    const invalidFixtureRoot = mkdtempSync(path.join(tmpdir(), 'gu-log-deploy-smoke-invalid-'));
    temporaryDirectories.push(invalidFixtureRoot);
    const invalidPostsDirectory = path.join(invalidFixtureRoot, 'src/content/posts');
    mkdirSync(invalidPostsDirectory, { recursive: true });
    writeFileSync(
      path.join(invalidPostsDirectory, 'gp-1-missing-date.mdx'),
      '---\ntitle: Missing date\n---\n'
    );

    const invalidResult = spawnSync(
      'bash',
      ['-e', '-o', 'pipefail', '-c', latestArticles?.run ?? 'exit 1'],
      {
        cwd: invalidFixtureRoot,
        env: process.env,
        stdio: 'pipe',
      }
    );
    expect(invalidResult.status).toBe(1);
    expect(invalidResult.stderr.toString()).toContain(
      'Missing or invalid translatedDate for latest article smoke selection'
    );
  });
});
