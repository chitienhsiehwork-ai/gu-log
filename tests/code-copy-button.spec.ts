import { test, expect } from './fixtures';

const TEST_URL = '/posts/lv-18-20261011-livingdevops-kubernetes/';

test.describe('Code copy button theme contract', () => {
  test('resets copied feedback two seconds after the latest successful copy', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.resolve(),
        },
      });
    });
    await page.clock.install();

    await page.goto(TEST_URL);

    const copyButton = page.locator('.copy-button').first();
    const copyText = copyButton.locator('.copy-text');
    await copyButton.click();
    await expect(copyButton).toHaveClass(/copied/);
    await expect(copyText).toHaveText('Copied!');

    await page.clock.fastForward(1000);
    await copyButton.click();
    await expect(copyText).toHaveText('Copied!');

    await page.clock.fastForward(1001);
    await expect(copyButton).toHaveClass(/copied/);
    await expect(copyText).toHaveText('Copied!');

    await page.clock.fastForward(999);
    await expect(copyButton).not.toHaveClass(/copied/);
    await expect(copyText).toHaveText('Copy');
  });

  test('GIVEN a successful copy THEN the icon swaps to a checkmark and the result is announced politely', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.resolve() },
      });
    });
    await page.goto(TEST_URL);

    const copyButton = page.locator('.copy-button').first();
    const status = copyButton.locator('xpath=following-sibling::*[@aria-live="polite"]');
    await expect(status).toHaveText('');
    await expect(copyButton.locator('.icon-check')).toHaveCSS('opacity', '0');

    const before = await copyButton.boundingBox();
    await copyButton.click();
    await expect(copyButton).toHaveClass(/copied/);
    await expect(copyButton.locator('.icon-check')).toHaveCSS('opacity', '1');
    await expect(copyButton.locator('.icon-copy')).toHaveCSS('opacity', '0');
    await expect(status).toHaveText('Code copied to clipboard');
    const after = await copyButton.boundingBox();
    expect(after?.height).toBe(before?.height);
  });

  test('GIVEN the clipboard rejects THEN the button shows a visible failure state and announces it', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
    });
    await page.clock.install();
    await page.goto(TEST_URL);

    const copyButton = page.locator('.copy-button').first();
    const status = copyButton.locator('xpath=following-sibling::*[@aria-live="polite"]');
    await copyButton.click();
    await expect(copyButton).toHaveClass(/failed/);
    await expect(copyButton).not.toHaveClass(/copied/);
    await expect(copyButton.locator('.copy-text')).toHaveText('Copy failed');
    await expect(copyButton).toHaveCSS('opacity', '1');
    await expect(status).toContainText('Copy failed');

    await page.clock.fastForward(2001);
    await expect(copyButton).not.toHaveClass(/failed/);
    await expect(copyButton.locator('.copy-text')).toHaveText('Copy');
  });

  test('GIVEN a slow earlier copy settles after a newer one THEN the stale result is ignored', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let calls = 0;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => {
            calls += 1;
            if (calls === 1) {
              return new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 500));
            }
            return Promise.resolve();
          },
        },
      });
    });
    await page.clock.install();
    await page.goto(TEST_URL);
    // 暫停假時鐘，只讓下面的 fastForward 推進時間。這個測試只留 100ms 的餘裕
    // （1,900ms 還要是「已複製」、2,000ms 就清掉），不暫停的話，機器一忙，真實經過的
    // 時間就會偷偷算進去，提早清掉而失敗。
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));

    const copyButton = page.locator('.copy-button').first();
    await copyButton.click();
    await copyButton.click();
    await expect(copyButton).toHaveClass(/copied/);

    await page.clock.fastForward(600);
    await expect(copyButton).toHaveClass(/copied/);
    await expect(copyButton).not.toHaveClass(/failed/);

    await page.clock.fastForward(1300);
    await expect(copyButton).toHaveClass(/copied/);
    await page.clock.fastForward(200);
    await expect(copyButton).not.toHaveClass(/copied/);
  });

  test('GIVEN prefers-reduced-motion THEN the icon swap has no transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(TEST_URL);
    const durations = await page
      .locator('.copy-button')
      .first()
      .evaluate((button) => [
        getComputedStyle(button).transitionDuration,
        getComputedStyle(button.querySelector('.icon-check')!).transitionDuration,
      ]);
    expect(durations.every((d) => d.split(',').every((part) => parseFloat(part) === 0))).toBe(true);
  });

  test('re-running the Astro page-load initializer keeps existing wrappers and initializes new code blocks', async ({
    page,
  }) => {
    await page.goto(TEST_URL);

    const wrappers = page.locator('.code-block-wrapper');
    const buttons = page.locator('.copy-button');
    const initialCount = await wrappers.count();
    expect(initialCount).toBeGreaterThan(0);
    await expect(buttons).toHaveCount(initialCount);

    await page.evaluate(() => {
      const pre = document.createElement('pre');
      pre.dataset.copyInitFixture = '';
      const code = document.createElement('code');
      code.textContent = 'new code block';
      pre.append(code);
      document.querySelector('main')?.append(pre);
      document.dispatchEvent(new Event('astro:page-load'));
    });

    await expect(wrappers).toHaveCount(initialCount + 1);
    await expect(buttons).toHaveCount(initialCount + 1);
    await expect(page.locator('.code-block-wrapper .code-block-wrapper')).toHaveCount(0);
    const addedWrapper = page.locator('pre[data-copy-init-fixture]').locator('..');
    await expect(addedWrapper).toHaveClass(/code-block-wrapper/);
    await expect(addedWrapper.locator('.copy-button')).toHaveCount(1);
  });

  test('GIVEN both themes WHEN code blocks render THEN the copy button uses the matching palette and exposes keyboard focus', async ({
    page,
  }) => {
    const response = await page.goto(TEST_URL, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);

    const buttons = page.locator('.copy-button');
    await expect(buttons).toHaveCount(2);

    const expected = {
      light: {
        background: 'rgba(253, 246, 227, 0.96)',
        color: 'rgb(51, 65, 85)',
      },
      dark: {
        background: 'rgba(39, 41, 52, 0.96)',
        color: 'rgb(217, 222, 242)',
      },
    };

    for (const theme of ['light', 'dark'] as const) {
      await page.mouse.move(0, 0);
      await page.evaluate((activeTheme) => {
        document.documentElement.dataset.theme = activeTheme;
      }, theme);

      const button = buttons.first();
      await expect(button).toHaveCSS('background-color', expected[theme].background);
      await expect(button).toHaveCSS('color', expected[theme].color);

      const styles = await button.evaluate((button) => {
        const style = getComputedStyle(button);
        return {
          opacity: style.opacity,
          hoverNone: matchMedia('(hover: none)').matches,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });

      expect(styles.opacity, theme).toBe(styles.hoverNone ? '1' : '0');
      expect(styles.overflow, theme).toBe(0);

      if (!styles.hoverNone) {
        await buttons
          .first()
          .locator('..')
          .hover({ position: { x: 10, y: 10 } });
        await expect(buttons.first()).toHaveCSS('opacity', '1');
      }

      await page.mouse.move(0, 0);
      await button.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS('opacity', '1');

      await button.evaluate((element) => element.blur());
      if (!styles.hoverNone) {
        await expect(button).toHaveCSS('opacity', '0');
      }
    }
  });
});
