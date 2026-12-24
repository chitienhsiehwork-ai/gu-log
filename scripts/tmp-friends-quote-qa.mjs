// 暫時的 QA 工具：合併前刪除。
// 用 Playwright 的 WebKit（iPhone 模擬）和 Chromium 看友站頁：介紹句是不是正的字、引言線和淡色還在不在、
// 新標籤有沒有斷行、每一行的第一個字有沒有留在文字欄裡、有沒有左右捲動、複製按鈕，並拍深色、淺色截圖。
import { chromium, devices, webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = process.env.QA_OUT || 'tmp-qa/local';
const SHOTS = join(OUT, 'shots');
mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  ['zh', '/friends/', '推薦先讀'],
  ['en', '/en/friends/', 'Read this first'],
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
  // 每一行的第一個字離文字欄左緣多遠（負的 = 凸出去）。
  const lineStarts = (el, contentLeft) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const lines = new Map();
    let node;
    while ((node = walker.nextNode())) {
      for (let i = 0; i < node.nodeValue.length; i++) {
        if (/\s/.test(node.nodeValue[i])) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getClientRects()[0];
        if (!rect) continue;
        const key = Math.round(rect.top);
        const known = lines.get(key);
        if (!known || rect.left < known.left) lines.set(key, { ch: node.nodeValue[i], left: rect.left });
      }
    }
    return [...lines.values()].map((l) => `${l.ch}${Math.round((l.left - contentLeft) * 10) / 10}`);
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
  const quoteP = getComputedStyle(quote.querySelector('p') || quote);
  const label = document.querySelector('.friend-label');
  const labelStyle = getComputedStyle(label);
  const url = getComputedStyle(document.querySelector('.friend-url'));
  const body = getComputedStyle(document.querySelector('.friend-note'));
  const first = rectOfFirstChar(quote);
  return {
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    contentLeft: round(contentLeft),
    quoteText: quote.textContent.trim(),
    quoteBoxDelta: round(quoteBox.left - contentLeft),
    quoteBorderLeft: quoteStyle.borderLeftWidth + ' ' + quoteStyle.borderLeftStyle + ' ' + quoteStyle.borderLeftColor,
    quotePaddingLeft: quoteStyle.paddingLeft,
    quoteFontStyle: quoteP.fontStyle,
    quoteColor: quoteP.color,
    noteColor: body.color,
    urlColor: url.color,
    quoteFontSize: quoteP.fontSize,
    quoteFirstChar: first && { ch: first.ch, delta: round(first.left - contentLeft) },
    quoteLines: lineStarts(quote, contentLeft),
    labelText: label.textContent.trim(),
    labelFontStyle: labelStyle.fontStyle,
    labelLines: lineStarts(label, contentLeft),
    lineStarts: ['.friend-card h2', '.friend-url', '.friend-article a', '.friend-note'].map(
      (sel) => `${sel}=[${lineStarts(document.querySelector(sel), contentLeft).join(' ')}]`
    ),
    cardBox: { x: cardBox.left, y: cardBox.top + window.scrollY, width: cardBox.width, height: cardBox.height },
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
      page.on('response', (response) => {
        if (response.status() >= 400)
          report.console.push({ engine, theme, width, text: `${response.status()} ${response.url()}` });
      });
      for (const [lang, url, oldLabel] of PAGES) {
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
            await page.locator('.friend-card').first().screenshot({ path: join(SHOTS, `${name}-card-after.png`) });
            // 重現修改前：把斜體加回去、標籤換回舊字，拍同一張卡片當對照。拍完再還原。
            await page.evaluate((old) => {
              const style = document.createElement('style');
              style.id = 'qa-before';
              style.textContent = '.friend-card .friend-quote{font-style:italic !important}';
              document.head.appendChild(style);
              const label = document.querySelector('.friend-label');
              label.dataset.now = label.textContent;
              label.textContent = old;
            }, oldLabel);
            await page.waitForTimeout(100);
            await page.locator('.friend-card').first().screenshot({ path: join(SHOTS, `${name}-card-before.png`) });
            await page.evaluate(() => {
              document.getElementById('qa-before').remove();
              const label = document.querySelector('.friend-label');
              label.textContent = label.dataset.now;
            });
            // 複製按鈕：按下去，記錄複製到的字和按鈕上的字。
            const button = page.locator('.copy-button').first();
            await button.scrollIntoViewIfNeeded();
            const before = (await button.innerText()).trim();
            await button.tap();
            await page.waitForTimeout(300);
            const after = (await button.innerText()).trim();
            const copied = await page.evaluate(() => window.__copied);
            report.copy.push({ name, before, after, copied });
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
const lines = ['# 友站頁介紹句（正的字）和新標籤 QA', ''];
for (const r of report.runs) {
  if (r.error) {
    lines.push(`- ${r.name}: ERROR ${r.error}`);
    continue;
  }
  lines.push(
    `- ${r.name}: 介紹句「${r.quoteText}」 ${r.quoteFontStyle} ${r.quoteFontSize} 顏色 ${r.quoteColor}（附註 ${r.noteColor}、網址 ${r.urlColor}）、` +
      `線 ${r.quoteBorderLeft}、內距 ${r.quotePaddingLeft}、框左緣 ${r.quoteBoxDelta}px、各行開頭 [${r.quoteLines.join(' ')}]；` +
      `標籤「${r.labelText}」 ${r.labelFontStyle} 各行開頭 [${r.labelLines.join(' ')}]；` +
      `其他 ${r.lineStarts.join(' ')}；頁寬 ${r.scrollWidth}/${r.innerWidth}`
  );
}
lines.push('', '## 複製按鈕', '');
for (const c of report.copy)
  lines.push(`- ${c.name}: ${c.before} → ${c.after}；複製到 ${JSON.stringify(c.copied)}`);
lines.push('', '## console 錯誤和 4xx/5xx 回應', '');
for (const c of report.console) lines.push(`- ${c.engine} ${c.theme} ${c.width}: ${c.text}`);
writeFileSync(join(OUT, 'summary.md'), lines.join('\n'));
console.log(lines.join('\n'));
