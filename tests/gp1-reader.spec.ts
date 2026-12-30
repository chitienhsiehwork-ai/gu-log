import { expect, test } from './fixtures';

const zh = '/posts/gp-1-20260128-technical-writing';

for (const width of [390, 1440]) {
  test(`GP-1 at ${width}px keeps the full story, one equation and working reading controls`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const response = await page.goto(zh);
    expect(response?.status()).toBe(200);
    const story = page.locator('.gp1-reader .post-content');

    // Compare with the actual server-rendered MDX, not another copy of the article.
    const texts = await story.evaluate(
      (content, html) => {
        const original = new DOMParser().parseFromString(html, 'text/html');
        function passages(root: Element) {
          return Array.from(root.querySelectorAll('p, h2, li, pre, math'), (node) =>
            node.matches('math') ? node.getAttribute('aria-label') : node.textContent
          );
        }
        return [passages(original.querySelector('.post-content')!), passages(content)];
      },
      await response!.text()
    );
    expect(texts[1]).toEqual(texts[0]);
    await expect(story.locator('math mfrac')).toHaveCount(1);
    await expect(story.locator('.copy-button')).toHaveCount(1);
    await expect(story.locator('.shroomdog-note-toggle:visible')).toHaveCount(0);
    await expect(story.locator('.comparison b')).toHaveText(['50%。', '2.5%。']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    );

    const menu = page.locator('.site-header .toc-toggle-header');
    await menu.click();
    await page.getByRole('link', { name: '菇大的話' }).click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    const outro = story.locator('#gp1-shroomdog');
    await expect(outro.locator('.shroomdog-prefix')).toBeInViewport();
    const lastLine = outro.locator('p').last();
    await lastLine.scrollIntoViewIfNeeded();
    await expect(lastLine).toBeInViewport();

    const zoom = outro.getByRole('button', { name: /放大圖片/ });
    await zoom.click();
    const dialog = page.getByRole('dialog', { name: '放大圖片' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(zoom).toBeFocused();
  });
}

test('GP-1 typesetting stays out of the English edition and other series', async ({ request }) => {
  for (const path of [
    '/en/posts/en-gp-1-20260128-technical-writing',
    '/posts/mp-25-20260204-cursor-vibe-coding-lies',
    '/posts/sd-17-20260402-is-it-worth-the-time',
    '/posts/levelup-20260701-core-dump-anatomy',
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html, path).not.toContain('gp1-reader');
    expect(html, path).not.toContain('gp1-zoom');
  }
});
