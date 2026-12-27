import { test, expect } from './fixtures';

// Scope boundary: local Astro never loads vercel.mjs (Vercel only evaluates
// it at its own edge), so every retired route here MUST stay a direct 404.
// The public 308 redirect contract lives in tests/vercel-routing-config.test.ts
// (config) and the deploy smoke test (real edge) — don't add 308s here.

const canonicalListings = ['/gu-log-picks', '/mogu-picks', '/en/gu-log-picks', '/en/mogu-picks'];

const retiredListings = [
  '/clawd-picks',
  '/shroomdog-picks',
  '/shroom-picks',
  '/en/clawd-picks',
  '/en/shroomdog-picks',
  '/en/shroom-picks',
];

test.describe('Mogu / GP / MP breaking route contract', () => {
  test('GIVEN canonical listing routes WHEN requested THEN each serves directly', async ({
    request,
  }) => {
    for (const route of canonicalListings) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.status(), route).toBe(200);
    }
  });

  test('GIVEN retired listing routes WHEN requested THEN each is a direct 404', async ({
    request,
  }) => {
    for (const route of retiredListings) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.status(), route).toBe(404);
      expect(response.headers().location, route).toBeUndefined();
    }
  });

  test('GIVEN formal GP-1 WHEN the new slug and retired slugs are requested THEN only the new slug resolves', async ({
    request,
  }) => {
    const canonical = [
      '/posts/gp-1-20260128-technical-writing',
      '/en/posts/en-gp-1-20260128-technical-writing',
    ];
    const retired = [
      '/posts/gp-1-20260128-demo',
      '/en/posts/en-gp-1-20260128-demo',
      '/posts/sp-1-20260128-demo',
      '/en/posts/en-sp-1-20260128-demo',
      '/posts/gp-2-20260129-claude-code-vs-codex',
      '/en/posts/en-gp-2-20260129-claude-code-vs-codex',
    ];

    for (const route of canonical) {
      expect((await request.get(route)).status(), route).toBe(200);
    }
    for (const route of retired) {
      const retiredResponse = await request.get(route, { maxRedirects: 0 });
      expect(retiredResponse.status(), route).toBe(404);
      expect(retiredResponse.headers().location, route).toBeUndefined();
    }
  });

  test('GIVEN retired GP companion artifacts WHEN requested THEN all three artifact families stay unavailable', async ({
    request,
  }) => {
    for (const route of [
      '/artifacts/gp-194-html-loop/',
      '/artifacts/gp-245-trim-noop/',
      '/artifacts/gp-251-unknowns/index.html',
      '/artifacts/sp-194-html-loop/',
      '/artifacts/sp-245-trim-noop/',
      '/artifacts/sp-251-unknowns/index.html',
    ]) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.status(), route).toBe(404);
      expect(response.headers().location, route).toBeUndefined();
    }
  });

  test('GIVEN public persona assets WHEN requested THEN only the Mogu icon remains', async ({
    request,
  }) => {
    expect((await request.get('/mogu-picks-icon.png')).status()).toBe(200);
    for (const route of ['/clawd-icon.png', '/clawd-picks-icon.png']) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.status(), route).toBe(404);
    }
  });

  test('GIVEN an unknown public route WHEN requested THEN the branded 404 keeps readers inside gu-log', async ({
    page,
  }) => {
    for (const route of ['/missing-rebrand-route', '/en/missing-rebrand-route']) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(404);
      await expect(page.locator('#not-found-title')).toContainText('Page not found');
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'noindex, nofollow'
      );
      await expect(page.locator('.recovery-links a[href="/"]')).toBeVisible();
      await expect(page.locator('[data-search-trigger]')).toBeVisible();
    }
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`GIVEN the ${theme} header WHEN navigating by keyboard THEN every control has a visible focus ring`, async ({
      page,
      browserName,
    }) => {
      test.skip(
        browserName === 'webkit',
        'iPhone Safari has no Tab navigation contract; desktop keyboard focus is covered by Chromium'
      );
      await page.addInitScript((selectedTheme) => {
        localStorage.setItem('theme', selectedTheme);
      }, theme);
      await page.goto('/');

      for (const selector of [
        '.site-title',
        '[data-search-trigger]',
        '.nav-icons .icon-btn',
        '.nav-icons .theme-toggle',
        '#hamburger-btn',
      ]) {
        await page.keyboard.press('Tab');
        const control = page.locator(selector);
        await expect(control).toBeFocused();
        const ring = await control.evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            style: style.outlineStyle,
            width: Number.parseFloat(style.outlineWidth),
          };
        });
        expect(ring.style, selector).toBe('solid');
        expect(ring.width, selector).toBeGreaterThanOrEqual(2);
      }
    });
  }

  test('GIVEN a localized header WHEN controls are announced THEN labels match the page language', async ({
    page,
  }) => {
    for (const [path, labels] of [
      [
        '/',
        {
          search: '開啟搜尋',
          dialog: '搜尋文章',
          results: '搜尋結果',
          language: '切換至英文',
          theme: '切換為淺色主題',
        },
      ],
      [
        '/en/',
        {
          search: 'Open search',
          dialog: 'Search articles',
          results: 'Search results',
          language: 'Switch to Chinese',
          theme: 'Switch to light theme',
        },
      ],
    ] as const) {
      await page.goto(path);
      await expect(page.locator('[data-search-trigger]')).toHaveAttribute(
        'aria-label',
        labels.search
      );
      await expect(page.locator('[data-search-dialog]')).toHaveAttribute(
        'aria-label',
        labels.dialog
      );
      await expect(page.locator('[data-search-results]')).toHaveAttribute(
        'aria-label',
        labels.results
      );
      await expect(page.locator('.nav-icons .icon-btn')).toHaveAttribute(
        'aria-label',
        labels.language
      );
      await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-label', labels.theme);
    }
  });

  test('GIVEN initial hydration WHEN page loads THEN theme storage is read once without a redundant write', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let reads = 0;
      let writes = 0;
      const getItem = Storage.prototype.getItem;
      const setItem = Storage.prototype.setItem;

      Storage.prototype.getItem = function (this: Storage, key: string) {
        if (this === window.localStorage && key === 'theme') reads += 1;
        return getItem.call(this, key);
      };
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (this === window.localStorage && key === 'theme') writes += 1;
        return setItem.call(this, key, value);
      };

      Object.defineProperty(window, '__themeStorageIo', {
        get: () => ({ reads, writes }),
      });
    });

    await page.goto('/');

    const storageIo = await page.evaluate(
      () =>
        (
          window as Window & {
            __themeStorageIo?: { reads: number; writes: number };
          }
        ).__themeStorageIo
    );
    expect(storageIo).toEqual({ reads: 1, writes: 0 });
  });

  test('GIVEN keyboard focus on the theme toggle WHEN activated THEN focus stays and the action label updates', async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === 'webkit',
      'iPhone Safari has no Tab navigation contract; desktop keyboard focus is covered by Chromium'
    );
    await page.goto('/');
    const toggle = page.locator('#theme-toggle');
    await toggle.focus();
    await page.keyboard.press('Space');

    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-label', '切換為深色主題');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('GIVEN the hamburger menu WHEN opened THEN the Mogu Picks link points directly at the canonical route per locale', async ({
    page,
  }) => {
    for (const [path, expectedHref] of [
      ['/', '/mogu-picks'],
      ['/en', '/en/mogu-picks'],
    ] as const) {
      await page.goto(path);
      await page.click('#hamburger-btn');
      await page.waitForSelector('#hamburger-menu.menu-open');

      const moguLink = page.locator('#hamburger-menu a[href$="mogu-picks"]');
      await expect(moguLink).toHaveAttribute('href', expectedHref);

      await moguLink.click();
      await page.waitForURL(`**${expectedHref}`);
      expect(new URL(page.url()).pathname).toBe(expectedHref);
    }
  });
});
