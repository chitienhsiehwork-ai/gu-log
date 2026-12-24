// 暫時的 QA 工具：合併前刪除。
// 用 Playwright 的 WebKit（iPhone 模擬）和 Chromium 看友站頁：量介紹句的左緣和行數、
// 檢查有沒有左右捲動、按複製按鈕看複製到什麼，並拍深色、淺色截圖。
import { chromium, devices, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = process.env.QA_OUT || 'tmp-qa/local';
const SHOTS = join(OUT, 'shots');
mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  ['zh', '/friends/'],
  ['en', '/en/friends/'],
];
const WIDTHS = [320, 375, 390, 430];

function measureInPage() {
  const rectOfFirstChar = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const start = node.nodeValue.search(/\S/);
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + 1);
      const rect = range.getClientRects()[0];
      if (rect) return { ch: node.nodeValue[start], left: rect.left, top: rect.top };
    }
    return null;
  };
  const lineCount = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  };
  const round = (n) => Math.round(n * 10) / 10;
  const card = document.querySelector('.friend-card');
  const cardStyle = getComputedStyle(card);
  const cardBox = card.getBoundingClientRect();
  const contentLeft =
    cardBox.left + parseFloat(cardStyle.borderLeftWidth) + parseFloat(cardStyle.paddingLeft);
  const quote = document.querySelector('.friend-quote');
  const quoteStyle = getComputedStyle(quote);
  const quoteBox = quote.getBoundingClientRect();
  const url = document.querySelector('.friend-url').getBoundingClientRect();
  const article = document.querySelector('.friend-article').getBoundingClientRect();
  const first = rectOfFirstChar(quote);
  const others = ['.friend-card h2', '.friend-url', '.friend-label', '.friend-note'].map((sel) => {
    const f = rectOfFirstChar(document.querySelector(sel));
    return { sel, ch: f.ch, delta: round(f.left - contentLeft) };
  });
  const range = document.createRange();
  range.selectNodeContents(quote);
  const lines = [];
  for (const r of range.getClientRects()) {
    const key = Math.round(r.top);
    if (!lines.some((l) => l === key)) lines.push(key);
  }
  return {
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    theme: document.documentElement.getAttribute('data-theme'),
    contentLeft: round(contentLeft),
    quoteTag: quote.tagName.toLowerCase(),
    quoteText: quote.textContent.trim(),
    quoteBoxDelta: round(quoteBox.left - contentLeft),
    quoteBorderLeft: quoteStyle.borderLeftWidth + ' ' + quoteStyle.borderLeftColor,
    quotePaddingLeft: quoteStyle.paddingLeft,
    quoteFontStyle: getComputedStyle(quote.querySelector('p') || quote).fontStyle,
    quoteColor: getComputedStyle(quote.querySelector('p') || quote).color,
    quoteFontSize: getComputedStyle(quote.querySelector('p') || quote).fontSize,
    quoteLineHeight: getComputedStyle(quote.querySelector('p') || quote).lineHeight,
    quoteFirstChar: first && { ch: first.ch, delta: round(first.left - contentLeft) },
    quoteLines: lineCount(quote),
    quoteHeight: round(quoteBox.height),
    gapAbove: round(quoteBox.top - url.bottom),
    gapBelow: round(article.top - quoteBox.bottom),
    quoteRight: round(quoteBox.right),
    cardContentRight: round(
      cardBox.right - parseFloat(cardStyle.borderRightWidth) - parseFloat(cardStyle.paddingRight)
    ),
    others,
  };
}

const report = { runs: [], copy: [], console: [] };

async function run(browserType, engine) {
  const browser = await browserType.launch();
  for (const theme of ['dark', 'light']) {
    for (const width of engine === 'webkit' ? WIDTHS : [390]) {
      const context = await browser.newContext({
        ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 5']),
        viewport: { width, height: 844 },
        deviceScaleFactor: 2,
        colorScheme: theme,
      });
      await context.addInitScript((value) => {
        try {
          localStorage.setItem('theme', value);
        } catch {
          // 沒有 localStorage 就照 colorScheme。
        }
        window.__copied = [];
        const record = (text) => {
          window.__copied.push(text);
          return Promise.resolve();
        };
        try {
          Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: record },
            configurable: true,
          });
        } catch {
          // 換不掉就照瀏覽器原本的行為。
        }
      }, theme);
      const page = await context.newPage();
      page.on('console', (msg) => {
        if (msg.type() === 'error')
          report.console.push({ engine, theme, width, text: msg.text().slice(0, 300) });
      });
      page.on('pageerror', (error) =>
        report.console.push({ engine, theme, width, text: String(error).slice(0, 300) })
      );
      for (const [lang, url] of PAGES) {
        const name = `${engine}-${lang}-${width}-${theme}`;
        try {
          await page.goto(BASE + url, { waitUntil: 'load', timeout: 30000 });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(300);
          const info = await page.evaluate(measureInPage);
          report.runs.push({ name, ...info });
          await page.screenshot({ path: join(SHOTS, `${name}.png`) });
          if (width === 390 || width === 320) {
            await page.screenshot({ path: join(SHOTS, `${name}-full.png`), fullPage: true });
          }
          if (width === 390) {
            // 複製按鈕：按下去，記錄複製到的字和按鈕上的字。
            const button = page.locator('.copy-button').first();
            await button.scrollIntoViewIfNeeded();
            const before = (await button.innerText()).trim();
            await button.tap();
            await page.waitForTimeout(300);
            const after = (await button.innerText()).trim();
            const copied = await page.evaluate(() => window.__copied);
            report.copy.push({ name, before, after, copied });
            await page.screenshot({ path: join(SHOTS, `${name}-copied.png`) });
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.evaluate((left) => {
              const guide = document.createElement('div');
              guide.style.cssText = `position:fixed;top:0;bottom:0;left:${left - 1}px;width:1px;background:#4da3ff;z-index:2147483647;pointer-events:none`;
              document.body.appendChild(guide);
            }, info.contentLeft);
            await page.waitForTimeout(100);
            await page.screenshot({ path: join(SHOTS, `${name}-guide.png`) });
          }
        } catch (error) {
          report.runs.push({ name, error: String(error).slice(0, 300) });
        }
      }
      await context.close();
    }
  }
  await browser.close();
}

await run(webkit, 'webkit');
await run(chromium, 'chromium');

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
const lines = ['# 友站頁引言線 QA', ''];
for (const r of report.runs) {
  if (r.error) {
    lines.push(`- ${r.name}: ERROR ${r.error}`);
    continue;
  }
  lines.push(
    `- ${r.name}: <${r.quoteTag}> 「${r.quoteText}」 框左緣 ${r.quoteBoxDelta}px、第一個字「${r.quoteFirstChar?.ch}」${r.quoteFirstChar?.delta}px、` +
      `${r.quoteLines} 行、線 ${r.quoteBorderLeft}、內距 ${r.quotePaddingLeft}、${r.quoteFontStyle} ${r.quoteFontSize}/${r.quoteLineHeight} ${r.quoteColor}、` +
      `上距 ${r.gapAbove} 下距 ${r.gapBelow}、右緣 ${r.quoteRight}/${r.cardContentRight}、頁寬 ${r.scrollWidth}/${r.innerWidth}、` +
      `其他行 ${r.others.map((o) => `${o.sel}=${o.delta}`).join(' ')}`
  );
}
lines.push('', '## 複製按鈕', '');
for (const c of report.copy)
  lines.push(`- ${c.name}: ${c.before} → ${c.after}；複製到 ${JSON.stringify(c.copied)}`);
lines.push('', '## console 錯誤', '');
for (const c of report.console) lines.push(`- ${c.engine} ${c.theme} ${c.width}: ${c.text}`);
writeFileSync(join(OUT, 'summary.md'), lines.join('\n'));
console.log(lines.join('\n'));
