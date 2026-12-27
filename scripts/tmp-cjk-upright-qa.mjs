// 暫時的 QA 工具：合併前刪除。
// 用 Playwright 的 WebKit（iPhone 模擬）和 Chromium 看文章頁：每一個引言、強調字的 lang 和 font-style，
// 有漢字的必須是正的、沒漢字的英文要維持斜體；拍深色、淺色截圖和「修改前／修改後」對照。
import { chromium, devices, webkit } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = process.env.QA_OUT || 'tmp-qa/local';
const SHOTS = join(OUT, 'shots');
mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  {
    key: 'zh-mp90',
    urls: ['/posts/mp-90-20260217-nicbstme-vertical-saas-selloff/'],
    focus: ['I built the kind of software', '我們是 FactSet shop', 'Agent 讀你的 SharePoint'],
  },
  {
    key: 'en-mp90',
    urls: [
      '/en/posts/en-mp-90-20260217-nicbstme-vertical-saas-selloff/',
      '/en/posts/mp-90-20260217-nicbstme-vertical-saas-selloff/',
    ],
    focus: ['I built the kind of software', 'FactSet shop'],
  },
  {
    key: 'zh-murmur',
    urls: ['/posts/levelup-20260213-03-one-domain-multi-services/'],
    focus: ['.mogu-note--murmur'],
  },
  { key: 'zh-friends', urls: ['/friends/'], focus: ['.friend-quote'] },
];

// 修改前：把舊規則加回去（引言、強調字、碎碎念都斜體）。
const BEFORE_CSS =
  'blockquote:not(.mogu-note):not([data-mogu-note]):not([data-shroomdog-note]), em, .mogu-note--murmur, .mogu-note--murmur em { font-style: italic !important }';

function measure() {
  const han = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
  const items = [...document.querySelectorAll('main blockquote, main em, main figcaption')];
  return items.map((el) => {
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    const style = getComputedStyle(el);
    const isNote = el.matches('.mogu-note, [data-mogu-note], [data-shroomdog-note]');
    const isMurmur = el.matches('.mogu-note--murmur');
    const isFriend = el.matches('.friend-quote');
    const hasHan = han.test(text.replace(/(?:\S\u2060)+\S?/g, ' '));
    let expected;
    if (hasHan) expected = 'normal';
    else if (isFriend || (isNote && !isMurmur)) expected = 'normal';
    else if (/[A-Za-z]/.test(text)) expected = 'italic';
    else expected = 'any';
    return {
      tag: el.tagName.toLowerCase() + (isMurmur ? '.murmur' : isNote ? '.note' : ''),
      lang: el.getAttribute('lang') || '',
      inherited: el.closest('[lang]')?.getAttribute('lang') || '',
      fontStyle: style.fontStyle,
      expected,
      ok: expected === 'any' || style.fontStyle === expected,
      text: text.slice(0, 50),
    };
  });
}

const report = { runs: [], console: [] };
const shotPairs = [];

async function findTarget(page, focus) {
  if (focus.startsWith('.')) return page.locator(focus).first();
  return page.locator('main blockquote', { hasText: focus }).first();
}

async function run(browserType, engine) {
  const browser = await browserType.launch();
  for (const theme of ['dark', 'light']) {
    const context = await browser.newContext({
      ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 5']),
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      colorScheme: theme,
    });
    await context.addInitScript((value) => {
      try {
        localStorage.setItem('theme', value);
      } catch {
        // 沒有 localStorage 就照 colorScheme。
      }
    }, theme);
    const page = await context.newPage();
    page.on('pageerror', (error) =>
      report.console.push({ engine, theme, text: String(error).slice(0, 300) })
    );
    for (const { key, urls, focus } of PAGES) {
      const name = `${engine}-${key}-${theme}`;
      let loaded = null;
      for (const url of urls) {
        const response = await page.goto(BASE + url, { waitUntil: 'load', timeout: 30000 });
        if (response && response.status() < 400) {
          loaded = url;
          break;
        }
      }
      if (!loaded) {
        report.runs.push({ name, error: `都打不開：${urls.join(' ')}` });
        continue;
      }
      try {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const items = await page.evaluate(measure);
        report.runs.push({
          name,
          url: loaded,
          scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth),
          items,
        });
        if (engine !== 'webkit') continue;
        for (const [index, text] of focus.entries()) {
          const target = await findTarget(page, text);
          if (!(await target.count())) {
            report.runs.push({ name, error: `找不到 ${text}` });
            continue;
          }
          await target.scrollIntoViewIfNeeded();
          await page.evaluate(() => window.scrollBy(0, -120));
          await page.waitForTimeout(150);
          const after = join(SHOTS, `${name}-${index}-after.png`);
          const before = join(SHOTS, `${name}-${index}-before.png`);
          await page.screenshot({ path: after });
          await page.addStyleTag({ content: BEFORE_CSS });
          await page.waitForTimeout(150);
          await page.screenshot({ path: before });
          await page.reload({ waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          shotPairs.push({ name: `${name}-${index}`, before, after, theme });
        }
        await page.screenshot({ path: join(SHOTS, `${name}-full.png`), fullPage: false });
      } catch (error) {
        report.runs.push({ name, error: String(error).slice(0, 300) });
      }
    }
    await context.close();
  }
  await browser.close();
}

await run(webkit, 'webkit');
await run(chromium, 'chromium');

// 左邊修改前、右邊修改後的對照圖。
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 820, height: 900 }, deviceScaleFactor: 1 });
for (const pair of shotPairs) {
  const img = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`;
  const bg = pair.theme === 'dark' ? '#111' : '#eee';
  await page.setContent(
    `<body style="margin:0;background:${bg};display:flex;gap:20px;padding:10px">` +
      `<img src="${img(pair.before)}" style="width:390px">` +
      `<img src="${img(pair.after)}" style="width:390px"></body>`
  );
  await page.waitForTimeout(100);
  await page.screenshot({ path: join(SHOTS, `${pair.name}-compare.png`), fullPage: true });
}
await browser.close();

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
const lines = ['# 全站中文引言正字 QA', ''];
for (const r of report.runs) {
  if (r.error) {
    lines.push(`- ${r.name}: ERROR ${r.error}`);
    continue;
  }
  const bad = r.items.filter((i) => !i.ok);
  lines.push(
    `- ${r.name} ${r.url}: ${r.items.length} 個元素，不符合 ${bad.length}，頁寬 ${r.scrollWidth}`
  );
  for (const i of bad) lines.push(`  - 不符合 ${JSON.stringify(i)}`);
  for (const i of r.items.slice(0, 40))
    lines.push(`  - ${i.tag} lang=${i.lang}/${i.inherited} ${i.fontStyle} 「${i.text}」`);
}
lines.push('', '## pageerror', '');
for (const c of report.console) lines.push(`- ${c.engine} ${c.theme}: ${c.text}`);
writeFileSync(join(OUT, 'summary.md'), lines.join('\n'));
console.log(lines.join('\n'));
