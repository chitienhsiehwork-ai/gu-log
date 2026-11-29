import {
  test as testBase,
  expect,
  type BrowserContext,
  type Page,
  type TestInfo,
} from '@playwright/test';

let addCoverageReport: ((coverageData: unknown, testInfo: TestInfo) => Promise<unknown>) | null =
  null;

try {
  const monocart = await import('monocart-reporter');
  addCoverageReport = monocart.addCoverageReport;
} catch {
  // Coverage reporting is optional in local/dev environments.
}

// 頁面會載站外資源（Google Fonts、文章頁的 giscus 留言區）。每個測試都開新的 browser
// context、不共用 HTTP 快取，所以每次 page.goto 都要重新從網路抓一次（實測文章頁光等
// 這些就要 0.5 秒以上，佔掉大部分測試時間）。同一個 worker 裡第一次抓到就留在記憶體，
// 之後原封不動回給瀏覽器：畫面用的還是同一份資源，只是不必每個測試都重新下載。
// 測試自己用 page.route 攔的請求優先於這裡（page route 先於 context route）。
type CachedResponse = { status: number; headers: Record<string, string>; body: Buffer };
const thirdPartyResponses = new Map<string, Promise<CachedResponse>>();

export async function serveThirdPartyFromCache(
  context: BrowserContext,
  siteOrigin: string
): Promise<void> {
  await context.route(
    (url) => /^https?:$/.test(url.protocol) && url.origin !== siteOrigin,
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const url = route.request().url();
      let cached = thirdPartyResponses.get(url);
      if (!cached) {
        cached = route.fetch().then(async (response) => ({
          status: response.status(),
          headers: response.headers(),
          body: await response.body(),
        }));
        thirdPartyResponses.set(url, cached);
        // 抓失敗不留在快取，下一個測試重抓
        cached.catch(() => thirdPartyResponses.delete(url));
      }
      try {
        await route.fulfill(await cached);
      } catch {
        await route.abort().catch(() => {});
      }
    }
  );
}

const test = testBase.extend<{ autoTestFixture: string }>({
  context: async ({ context, baseURL }, use) => {
    if (baseURL) await serveThirdPartyFromCache(context, new URL(baseURL).origin);
    await use(context);
  },
  autoTestFixture: [
    async ({ page }: { page: Page }, use: (arg: string) => Promise<void>) => {
      await page.addInitScript(() => {
        const hideDevToolbar = () => {
          const styleId = 'codex-hide-astro-dev-toolbar';
          if (document.getElementById(styleId)) return;

          const style = document.createElement('style');
          style.id = styleId;
          style.textContent = 'astro-dev-toolbar { display: none !important; }';
          document.head.appendChild(style);
        };

        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', hideDevToolbar, { once: true });
        } else {
          hideDevToolbar();
        }
      });

      // Coverage API is chromium only. Project configs here set browserName
      // via devices['Desktop Chrome'] etc., which only carries
      // defaultBrowserType — browserName itself is left undefined, so check
      // both instead of silently never starting coverage collection.
      const projectUse = test.info().project.use as {
        browserName?: string;
        defaultBrowserType?: string;
      };
      const isChromium =
        projectUse.browserName === 'chromium' || projectUse.defaultBrowserType === 'chromium';

      let coverageStarted = false;
      // 跟 playwright.config.ts 一樣：只有 E2E_COVERAGE=1（nightly 的 coverage ratchet）才收
      if (isChromium && process.env.E2E_COVERAGE === '1') {
        try {
          await Promise.all([
            page.coverage.startJSCoverage({
              resetOnNavigation: false,
            }),
            page.coverage.startCSSCoverage({
              resetOnNavigation: false,
            }),
          ]);
          coverageStarted = true;
        } catch {
          // Coverage start failed, skip collection
        }
      }

      await use('autoTestFixture');

      if (isChromium && coverageStarted) {
        try {
          // Add timeout to prevent hanging on failed tests
          const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
          const coveragePromise = (async () => {
            const [jsCoverage, cssCoverage] = await Promise.all([
              page.coverage.stopJSCoverage(),
              page.coverage.stopCSSCoverage(),
            ]);
            return [...jsCoverage, ...cssCoverage];
          })();

          const coverageList = await Promise.race([coveragePromise, timeout]);
          if (coverageList && coverageList.length > 0 && addCoverageReport) {
            await addCoverageReport(coverageList, test.info());
          }
        } catch {
          // Coverage collection failed (page may have crashed), skip
        }
      }
    },
    {
      scope: 'test',
      auto: true,
    },
  ],
});

export { test, expect };
