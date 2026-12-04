import { expect, test } from './fixtures';

// FeelDiff 只用在 Lv-20。開關切到「懂了」，同一個畫面要換成做到那個詞的版本；
// 時間用假時鐘推，才不會因為 CI 機器慢一點就誤判。
const ARTICLE = '/posts/lv-20-20261204-poteto-twelve-words/';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test.describe('FeelDiff', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto(ARTICLE);
    await expect(page.locator('.feel-diff')).toHaveCount(4);
  });

  test('GIVEN optimistic UI is off WHEN the reader taps submit THEN nothing shows for a second and taps pile up; on THEN it registers at once', async ({
    page,
  }) => {
    const demo = page.locator('.feel-diff[data-scenario="submit"]');
    const send = demo.locator('[data-act="send"]');
    const status = demo.locator('.feel-diff-status');

    await send.tap();
    await send.tap();
    await page.clock.runFor(500);
    await expect(status).toHaveText('');
    await page.clock.runFor(800);
    await expect(status).toHaveText('已登記！');
    await expect(demo.locator('.feel-diff-mine')).toHaveCount(2);

    await demo.locator('.feel-diff-switch').tap();
    await expect(demo.locator('.feel-diff-switch')).toHaveAttribute('aria-checked', 'true');
    await expect(demo.locator('.feel-diff-mine')).toHaveCount(0);
    await send.tap();
    await expect(status).toHaveText('已登記！');
    await expect(send).toBeDisabled();
    await expect(demo.locator('.feel-diff-mine')).toHaveCount(1);
  });

  test('GIVEN the network is pulled WHEN graceful degradation is off THEN the game crashes; on THEN it still plays', async ({
    page,
  }) => {
    const demo = page.locator('.feel-diff[data-scenario="offline"]');
    const screen = demo.locator('.feel-diff-screen');

    await demo.locator('[data-act="net"]').tap();
    await expect(screen).toHaveClass(/feel-diff-crashed/);
    await expect(demo.locator('[data-act="play"]')).toBeHidden();

    await demo.locator('.feel-diff-switch').tap();
    await expect(screen).not.toHaveClass(/feel-diff-crashed/);
    await demo.locator('[data-act="play"]').tap();
    await expect(demo.locator('.feel-diff-status')).toHaveText('遊戲開始了，照樣可以玩');
  });

  test('GIVEN the canvas demos WHEN the reader taps them THEN they run without errors or page overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));

    for (const scenario of ['coyote', 'stomp']) {
      const canvas = page.locator(`.feel-diff[data-scenario="${scenario}"] canvas`);
      await canvas.scrollIntoViewIfNeeded();
      await canvas.tap();
      await page.clock.runFor(2000);
      await canvas.tap();
      await page.clock.runFor(500);
    }

    expect(errors).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0);
  });
});
