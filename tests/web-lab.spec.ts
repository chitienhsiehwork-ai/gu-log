import { expect, test } from './fixtures';
import type { Locator } from '@playwright/test';

// WebLab：CSS 滑桿和五段路線動畫。用不靠文章 slug 的 fixture 頁測，時間用假時鐘推。
const FIXTURE = '/artifacts/web-lab-fixture/';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

const translate = async (el: Locator) => {
  const value = (await el.getAttribute('transform')) ?? '';
  const [x, y] = (value.match(/-?[\d.]+/g) ?? []).map(Number);
  return [x, y];
};

test.describe('WebLab', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto(FIXTURE);
    await expect(page.locator('.web-lab')).toHaveCount(6);
  });

  test('GIVEN the CSS lab WHEN the reader adds rules THEN the card restyles one rule at a time and the caption follows', async ({
    page,
  }) => {
    const lab = page.locator('.web-lab[data-scenario="css"]');
    const slider = lab.locator('input[type="range"]');
    const lines = lab.locator('.web-lab-text li');
    const say = lab.locator('.web-lab-say');
    const heading = lab.locator('.web-lab-host h2');

    await expect(lab.locator('.web-lab-prev')).toBeDisabled();
    await expect(say).toHaveText((await lines.nth(0).textContent()) ?? '');
    const plainFont = await heading.evaluate((el) => getComputedStyle(el).fontFamily);

    await lab.locator('.web-lab-next').tap();
    await expect(slider).toHaveValue('1');
    await expect(lab.locator('.web-lab-rule.is-on')).toHaveCount(1);
    await expect(say).toHaveText((await lines.nth(1).textContent()) ?? '');
    expect(await heading.evaluate((el) => getComputedStyle(el).fontFamily)).not.toBe(plainFont);

    await slider.fill('7');
    await expect(lab.locator('.web-lab-rule.is-on')).toHaveCount(7);
    await expect(lab.locator('.web-lab-next')).toBeDisabled();
    await lab.locator('.web-lab-prev').tap();
    await expect(slider).toHaveValue('6');
    await expect(lab.locator('.web-lab-rule.is-new')).toHaveCount(1);
  });

  test('GIVEN a route WHEN the reader steps or plays THEN the counter, caption and buttons follow, and play runs to the end', async ({
    page,
  }) => {
    const lab = page.locator('.web-lab[data-scenario="read"]');
    const steps = lab.locator('.web-lab-text li');
    const total = await steps.count();
    const count = lab.locator('.web-lab-count');
    const caption = lab.locator('.web-lab-cap');
    await lab.scrollIntoViewIfNeeded();

    await expect(count).toHaveText(`1 / ${total}`);
    await expect(caption).toContainText((await steps.nth(0).locator('strong').textContent()) ?? '');
    await lab.locator('.web-lab-next').tap();
    await expect(count).toHaveText(`2 / ${total}`);
    await expect(caption).toContainText((await steps.nth(1).locator('strong').textContent()) ?? '');

    const play = lab.locator('.web-lab-play');
    await play.tap();
    await expect(play).toHaveText('暫停');
    await page.clock.runFor(120_000);
    await expect(count).toHaveText(`${total} / ${total}`);
    await expect(play).toHaveText('重播');
    await expect(lab.locator('.web-lab-next')).toBeDisabled();
  });

  test('GIVEN the token is moving WHEN time passes THEN its speech label keeps the same offset (no jumping)', async ({
    page,
  }) => {
    const lab = page.locator('.web-lab[data-scenario="claude"]');
    await lab.scrollIntoViewIfNeeded();
    await lab.locator('.web-lab-next').tap();
    const tok = lab.locator('.wl-tok');
    const label = lab.locator('.wl-lab');
    const offsets: number[][] = [];
    const tokens: number[][] = [];
    for (let i = 0; i < 4; i++) {
      await page.clock.runFor(180);
      const [tx, ty] = await translate(tok);
      const [lx, ly] = await translate(label);
      tokens.push([tx, ty]);
      offsets.push([Math.round(lx - tx), Math.round(ly - ty)]);
    }
    // 小球真的在走，這個測試才有意義。
    expect(Math.hypot(tokens[3][0] - tokens[0][0], tokens[3][1] - tokens[0][1])).toBeGreaterThan(
      20
    );
    // 貼到舞台邊時對白框會被擋在框內，所以只要求「沒有一格跟別格差很多」。
    const xs = offsets.map(([x]) => x);
    const ys = offsets.map(([, y]) => y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(2);
  });

  test('GIVEN every route step on a phone THEN the speech label covers no box text and stays on stage, with no errors or overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    const labs = page.locator('.web-lab:not([data-scenario="css"])');
    const covered: string[] = [];

    for (let i = 0; i < (await labs.count()); i++) {
      const lab = labs.nth(i);
      const scenario = await lab.getAttribute('data-scenario');
      const total = await lab.locator('.web-lab-text li').count();
      await lab.scrollIntoViewIfNeeded();
      for (let step = 0; step < total; step++) {
        if (step) await lab.locator('.web-lab-next').tap();
        await page.clock.runFor(3000);
        const hits = await lab.evaluate((root) => {
          const pill = root.querySelector('.wl-lab rect')!.getBoundingClientRect();
          const stage = root.querySelector('svg')!.getBoundingClientRect();
          const area = (a: DOMRect, b: DOMRect) =>
            Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
            Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          const out = [...root.querySelectorAll('svg text')]
            .filter((text) => !text.closest('.wl-lab'))
            .filter((text) => area(pill, text.getBoundingClientRect()) > 4)
            .map((text) => text.textContent);
          const inside =
            pill.left >= stage.left - 1 &&
            pill.right <= stage.right + 1 &&
            pill.top >= stage.top - 1 &&
            pill.bottom <= stage.bottom + 1;
          return inside ? out : [...out, 'outside the stage'];
        });
        if (hits.length) covered.push(`${scenario} step ${step + 1}: ${hits.join(', ')}`);
      }
    }

    expect(covered).toEqual([]);
    expect(errors).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0);
  });
});
