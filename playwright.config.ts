import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4321';
const useRemoteBaseURL = Boolean(process.env.PLAYWRIGHT_BASE_URL);
const vercelBypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

// CCC sandboxes pre-install a pinned Chromium under PLAYWRIGHT_BROWSERS_PATH whose
// build number can lag what playwright-core wants, and the on-demand download is
// blocked by the sandbox proxy (ECONNREFUSED). When that pre-installed binary
// exists, point Chromium projects at it instead of letting Playwright resolve a
// missing build. On mac / CI (where the path is absent) executablePath stays
// undefined and Playwright's default resolution is untouched.
const preinstalledChromium = '/opt/pw-browsers/chromium';
const chromiumExecutablePath = existsSync(preinstalledChromium) ? preinstalledChromium : undefined;

const reporter = [['list']] as NonNullable<ReturnType<typeof defineConfig>['reporter']>;

// V8 coverage 只有 nightly 的 coverage-ratchet 會讀，所以要明講 E2E_COVERAGE=1 才收
// （tests/fixtures.ts 同一個開關）。PR gate 不收：每個測試都要轉一次 coverage，白花時間。
const collectCoverage = process.env.E2E_COVERAGE === '1';

try {
  if (!collectCoverage) throw new Error('coverage collection is opt-in');
  await import('monocart-reporter');
  reporter.push([
    'monocart-reporter',
    {
      name: 'gu-log Coverage Report',
      outputFile: './quality/coverage/report.html',
      coverage: {
        reports: [
          ['v8'],
          ['console-details'],
          // Path is relative to outputFile's dir (quality/coverage/), not cwd —
          // the previous './quality/coverage/coverage.json' doubled the prefix.
          ['json', { file: './coverage.json' }],
        ],
        entryFilter: (entry: { url: string }) => {
          // Static build serves bundled/hashed output under /_astro/ (not the
          // /src/ paths that only exist in dev-server mode) plus first-party
          // inline <script> blocks, which V8 attributes to the page's own
          // URL — neither carries a stable path marker, but both share our
          // own origin. Match same-origin instead of hand-maintaining a
          // third-party host denylist that silently misses new embeds.
          try {
            return new URL(entry.url).origin === new URL(baseURL).origin;
          } catch {
            return true;
          }
        },
        sourceFilter: (sourcePath: string) => {
          return !sourcePath.includes('node_modules');
        },
      },
    },
  ]);
} catch {
  // Reporter is optional for local runs where devDependencies may be partial.
}

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // ubuntu-latest 的公開 repo runner 有 4 vCPU，CI 就開 4 個 worker（原本的 1 是 Playwright
  // 範本的預設）；E2E_WORKERS 可以另外指定。本機沒設就交給 Playwright 照核心數決定。
  workers: process.env.E2E_WORKERS
    ? Number(process.env.E2E_WORKERS)
    : process.env.CI
      ? 4
      : undefined,
  reporter,
  use: {
    baseURL,
    trace: 'on-first-retry',
    extraHTTPHeaders: vercelBypassSecret
      ? {
          'x-vercel-protection-bypass': vercelBypassSecret,
          'x-vercel-set-bypass-cookie': 'true',
        }
      : undefined,
  },
  projects: [
    {
      name: 'Desktop Chrome',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
          executablePath: chromiumExecutablePath,
        },
      },
    },
    {
      name: 'Mobile Chrome',
      use: {
        ...devices['Pixel 5'],
        launchOptions: { executablePath: chromiumExecutablePath },
      },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 13'] },
    },
  ],
  webServer: useRemoteBaseURL
    ? undefined
    : {
        // E2E_SERVER=dist：直接拿 `pnpm build` 產出的 dist/ 來測，跟正式站是同一份 HTML
        // （dev server 會照抄請求路徑、少了 build 才有的處理）。沒設就用 dev server，不必先 build。
        command:
          process.env.E2E_SERVER === 'dist'
            ? 'pnpm exec astro preview --host 127.0.0.1 --port 4321'
            : 'npm run dev -- --host 127.0.0.1',
        url: 'http://127.0.0.1:4321',
        reuseExistingServer: !process.env.CI,
        // Astro 7 偵測到 AI agent 時會自動把 dev / preview server 丟背景、前景行程立刻結束，
        // Playwright 會判定 webServer exited early；強制留在前景讓 Playwright 管生命週期。
        env: { ASTRO_DEV_BACKGROUND: '0', ASTRO_PREVIEW_BACKGROUND: '0' },
      },
});
