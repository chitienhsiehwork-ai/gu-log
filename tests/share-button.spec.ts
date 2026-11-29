import { expect, test } from './fixtures';

test.describe('ShareButton fallback', () => {
  test('uses the public canonical URL for every share target', async ({ page }) => {
    await page.addInitScript(() => {
      const captured: { shared?: string; copied?: string } = {};
      Object.defineProperty(window, '__shareButtonCapturedUrls', { value: captured });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data: ShareData) => {
          captured.shared = data.url;
          return Promise.resolve();
        },
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (value: string) => {
            captured.copied = value;
            return Promise.resolve();
          },
        },
      });
    });

    // 用正式站的網址形狀（結尾斜線）進來：dev server 會照抄請求的路徑，build 出來的頁面
    // 一律帶結尾斜線，兩邊都要拿到跟正式站一樣的 canonical
    await page.goto('/posts/mp-25-20260204-cursor-vibe-coding-lies/?token=private#access-token');

    const expected = await page.locator('link[rel~="canonical"]').getAttribute('href');
    expect(expected).toBe(
      'https://gu-log.vercel.app/posts/mp-25-20260204-cursor-vibe-coding-lies/'
    );

    await page.locator('.share-native').click();
    await page.locator('.share-copy').evaluate((button: HTMLButtonElement) => button.click());

    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as Window & {
                __shareButtonCapturedUrls?: { shared?: string; copied?: string };
              }
            ).__shareButtonCapturedUrls
        )
      )
      .toEqual({ shared: expected, copied: expected });

    for (const { selector, parameter } of [
      { selector: '.share-x', parameter: 'url' },
      { selector: '.share-fb', parameter: 'u' },
      { selector: '.share-line', parameter: 'url' },
    ]) {
      const href = await page.locator(selector).getAttribute('href');
      expect(href).not.toBeNull();
      expect(new URL(href!).searchParams.get(parameter)).toBe(expected);
    }
  });

  test('resets copied feedback two seconds after the latest successful copy', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: undefined,
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.resolve(),
        },
      });
    });
    await page.clock.install();

    await page.goto('/posts/mp-25-20260204-cursor-vibe-coding-lies');

    const copyButton = page.locator('.share-copy');
    const copyText = copyButton.locator('.copy-text');
    await copyButton.click();
    await expect(copyText).toHaveText('已複製！');

    await page.clock.fastForward(1000);
    await copyButton.click();
    await expect(copyText).toHaveText('已複製！');

    await page.clock.fastForward(1001);
    await expect(copyText).toHaveText('已複製！');

    await page.clock.fastForward(999);
    await expect(copyText).toHaveText('複製連結');
  });

  const legacyCases = [
    {
      name: 'records failure when legacy copy throws',
      outcome: 'throw',
      expectedResult: 'failed',
    },
    {
      name: 'records failure when legacy copy returns false',
      outcome: 'false',
      expectedResult: 'failed',
    },
    {
      name: 'keeps legacy copy success conservative',
      outcome: 'true',
      expectedResult: 'attempted',
    },
  ] as const;

  for (const { name, outcome, expectedResult } of legacyCases) {
    test(name, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));

      await page.addInitScript((legacyOutcome) => {
        let clipboardCalls = 0;
        let legacyCalls = 0;

        Object.defineProperty(window, '__shareButtonClipboardCalls', {
          get: () => clipboardCalls,
        });
        Object.defineProperty(window, '__shareButtonLegacyCalls', {
          get: () => legacyCalls,
        });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: undefined,
        });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: () => {
              clipboardCalls += 1;
              return Promise.reject(new DOMException('clipboard denied', 'NotAllowedError'));
            },
          },
        });
        Object.defineProperty(document, 'execCommand', {
          configurable: true,
          value: () => {
            legacyCalls += 1;
            if (legacyOutcome === 'throw') {
              throw new DOMException('legacy copy denied', 'NotAllowedError');
            }
            return legacyOutcome === 'true';
          },
        });
      }, outcome);

      await page.goto('/posts/mp-25-20260204-cursor-vibe-coding-lies');

      const copyButton = page.locator('.share-copy');
      await expect(copyButton).toBeVisible();
      await copyButton.click();
      await page.waitForTimeout(100);

      expect(
        await page.evaluate(
          () =>
            (
              window as Window & {
                __shareButtonClipboardCalls?: number;
              }
            ).__shareButtonClipboardCalls
        )
      ).toBe(1);
      expect(
        await page.evaluate(
          () =>
            (
              window as Window & {
                __shareButtonLegacyCalls?: number;
              }
            ).__shareButtonLegacyCalls
        )
      ).toBe(1);
      await expect(copyButton.locator('.copy-text')).toHaveText('複製連結');
      await expect(page.locator('body > input')).toHaveCount(0);
      expect(pageErrors).toEqual([]);

      const latestSignal = await page.evaluate(() => {
        const raw = localStorage.getItem('gu-log-human-signals');
        if (!raw) return null;
        const store = JSON.parse(raw) as { events?: unknown[] };
        return store.events?.at(-1) ?? null;
      });
      expect(latestSignal).toMatchObject({
        kind: 'share_intent',
        target: 'copy_link',
        result: expectedResult,
        resultConfidence: expectedResult,
      });
    });
  }
});
