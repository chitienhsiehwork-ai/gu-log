// 暫時的 QA 工具：合併前刪除。
// 用 Playwright 的 WebKit（iPhone 13 模擬）和 Chromium 把 dist/ 的頁面量一遍，
// 找出「文字區塊第一個字沒貼在內容左緣」的地方，並拍前後對照截圖。
import { chromium, devices, webkit } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = process.env.QA_OUT || 'tmp-qa/local';
const SHOTS = join(OUT, 'shots');
mkdirSync(SHOTS, { recursive: true });

const OLD_RULE = "[lang='zh-TW'] p, [lang='zh-TW'] li { hanging-punctuation: first last; }";
const NO_HANG = '* { hanging-punctuation: none !important; }';
const MODE_CSS = { asbuilt: '', hang: OLD_RULE, nohang: NO_HANG };

// ── 頁面清單 ────────────────────────────────────────────────────────────
function listPages() {
  const root = existsSync('dist/index.html') ? 'dist' : 'dist/client';
  const urls = [];
  const walk = (dir, url) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_') || entry.name === 'api') continue;
        walk(join(dir, entry.name), `${url}${entry.name}/`);
      } else if (entry.name === 'index.html') {
        urls.push(url);
      }
    }
  };
  walk(root, '/');
  urls.sort();

  const every = (list, n) => {
    if (list.length <= n) return list;
    const step = list.length / n;
    return Array.from({ length: n }, (_, i) => list[Math.floor(i * step)]);
  };
  const zhPosts = urls.filter((u) => /^\/posts\/[^/]+\/$/.test(u));
  const enPosts = urls.filter((u) => /^\/en\/posts\/[^/]+\/$/.test(u));
  const others = urls.filter((u) => !zhPosts.includes(u) && !enPosts.includes(u));
  const mustHave = [
    '/',
    '/en/',
    '/about/',
    '/en/about/',
    '/friends/',
    '/en/friends/',
    '/tags/',
    '/glossary/',
    '/reading-tracker/',
    '/level-up/',
    '/mogu-picks/',
    '/shroomdog-originals/',
    '/gu-log-picks/',
    '/briefs/',
  ].filter((u) => others.includes(u));
  // 其他頁面：兩層以內的，同一層最多留 6 頁；更深的（標籤分頁之類）平均抽 25 頁。
  const depth = (u) => u.split('/').filter(Boolean).length;
  const perParent = new Map();
  const shallow = others.filter((u) => {
    if (depth(u) > 2 || mustHave.includes(u)) return false;
    const parent = u.replace(/[^/]+\/$/, '');
    const count = (perParent.get(parent) || 0) + 1;
    perParent.set(parent, count);
    return count <= 6;
  });
  const deep = every(
    others.filter((u) => depth(u) > 2),
    25
  );
  const otherSample = [...mustHave, ...shallow, ...deep];
  return {
    total: urls.length,
    pages: [...otherSample, ...every(zhPosts, 70), ...every(enPosts, 15)],
  };
}

// ── 頁面內的量測 ────────────────────────────────────────────────────────
function measureInPage() {
  const OPEN = /^[「『（《〈【〔〖〘〚［｛“‘"'([{«‹]/;
  const isInline = (display) => display === 'inline' || display === 'contents';
  const label = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    return el.tagName.toLowerCase() + (cls ? `.${cls}` : '');
  };
  const cssPath = (el) => {
    const parts = [];
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const tag = node.tagName.toLowerCase();
      let index = 1;
      for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
        if (s.tagName === node.tagName) index += 1;
      }
      parts.unshift(`${tag}:nth-of-type(${index})`);
    }
    return `body > ${parts.join(' > ')}`;
  };

  const results = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = node.nodeValue;
    const start = text.search(/\S/);
    if (start < 0) continue;
    let el = node.parentElement;
    if (!el || el.closest('script,style,noscript,template,svg,pre,textarea,select,[hidden]')) {
      continue;
    }
    while (el && isInline(getComputedStyle(el).display)) el = el.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);

    const cs = getComputedStyle(el);
    if (cs.direction !== 'ltr') continue;
    if (/center|right|end/.test(cs.textAlign)) continue;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
      continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;

    const codePoint = text.codePointAt(start);
    const length = codePoint > 0xffff ? 2 : 1;
    const charRange = document.createRange();
    charRange.setStart(node, start);
    charRange.setEnd(node, start + length);
    const charRect = charRange.getClientRects()[0];
    if (!charRect || charRect.width === 0) continue;

    // 這個字前面在同一個容器裡還有別的東西（圖示、徽章），就不是行首。
    const before = document.createRange();
    before.setStart(el, 0);
    before.setEnd(node, start);
    if (before.getBoundingClientRect().width > 1) continue;

    const contentLeft = box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
    const delta = Math.round((charRect.left - contentLeft) * 10) / 10;
    const ch = String.fromCodePoint(codePoint);
    const open = OPEN.test(ch);
    if (Math.abs(delta) < 0.75 && !open) continue;

    const parent = el.parentElement;
    const grand = parent && parent.parentElement;
    results.push({
      sig: [grand && label(grand), parent && label(parent), label(el)].filter(Boolean).join(' > '),
      ch,
      open,
      delta,
      fontSize: parseFloat(cs.fontSize),
      textIndent: cs.textIndent,
      display: cs.display,
      hanging: cs.hangingPunctuation || cs.getPropertyValue('hanging-punctuation') || '',
      snippet: text.slice(start, start + 16),
      path: cssPath(el),
      contentLeft: Math.round(contentLeft * 10) / 10,
    });
  }
  return results;
}

// ── 掃描 ────────────────────────────────────────────────────────────────
async function sweep(browserType, deviceName, mode, pages) {
  const browser = await browserType.launch();
  const context = await browser.newContext({ ...devices[deviceName], colorScheme: 'dark' });
  const page = await context.newPage();
  const rows = [];
  const errors = [];
  for (const url of pages) {
    try {
      await page.goto(BASE + url, { waitUntil: 'load', timeout: 30000 });
      if (MODE_CSS[mode]) await page.addStyleTag({ content: MODE_CSS[mode] });
      await page.evaluate(() => document.fonts.ready);
      const found = await page.evaluate(measureInPage);
      for (const row of found) rows.push({ url, ...row });
    } catch (error) {
      errors.push({ url, error: String(error).slice(0, 200) });
    }
  }
  await browser.close();
  return { rows, errors };
}

function summarize(rows) {
  const groups = new Map();
  for (const row of rows) {
    const side = row.delta <= -0.75 ? 'LEFT-OUT' : row.delta >= 0.75 ? 'indented' : 'flush';
    const key = `${side} | ${row.open ? '開頭是引號/括號' : '一般字'} | ${row.sig}`;
    const group = groups.get(key) || {
      key,
      side,
      open: row.open,
      count: 0,
      pages: new Set(),
      min: row.delta,
      max: row.delta,
      examples: [],
    };
    group.count += 1;
    group.pages.add(row.url);
    group.min = Math.min(group.min, row.delta);
    group.max = Math.max(group.max, row.delta);
    if (group.examples.length < 3) {
      group.examples.push({
        url: row.url,
        ch: row.ch,
        snippet: row.snippet,
        delta: row.delta,
        fontSize: row.fontSize,
        textIndent: row.textIndent,
        display: row.display,
        hanging: row.hanging,
        path: row.path,
      });
    }
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, pages: g.pages.size }))
    .sort((a, b) => a.side.localeCompare(b.side) || b.count - a.count);
}

// ── 截圖 ────────────────────────────────────────────────────────────────
async function shoot(targets) {
  const browser = await webkit.launch();
  const log = [];
  for (const theme of ['dark', 'light']) {
    const context = await browser.newContext({
      ...devices['iPhone 13'],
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
    for (const target of targets) {
      if (target.themes && !target.themes.includes(theme)) continue;
      for (const mode of target.modes) {
        try {
          await page.goto(BASE + target.url, { waitUntil: 'load', timeout: 30000 });
          if (MODE_CSS[mode]) await page.addStyleTag({ content: MODE_CSS[mode] });
          await page.evaluate(() => document.fonts.ready);
          const info = await page.evaluate(
            ({ selector, anchor }) => {
              const el = document.querySelector(selector);
              if (!el) return null;
              const anchorEl = (anchor && document.querySelector(anchor)) || el;
              const top = anchorEl.getBoundingClientRect().top + window.scrollY;
              window.scrollTo(0, Math.max(0, top - 150));
              const cs = getComputedStyle(el);
              const box = el.getBoundingClientRect();
              return {
                contentLeft: box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
                theme: document.documentElement.getAttribute('data-theme'),
                width: window.innerWidth,
              };
            },
            { selector: target.selector, anchor: target.anchor }
          );
          if (!info) {
            log.push({ target: target.name, theme, mode, error: 'selector not found' });
            continue;
          }
          await page.waitForTimeout(250);
          const file = `${target.name}-${theme}-${mode}`;
          await page.screenshot({ path: join(SHOTS, `${file}.png`) });
          await page.evaluate((left) => {
            const guide = document.createElement('div');
            guide.style.cssText = `position:fixed;top:0;bottom:0;left:${left - 1}px;width:1px;background:#4da3ff;z-index:2147483647;pointer-events:none`;
            document.body.appendChild(guide);
          }, info.contentLeft);
          await page.screenshot({ path: join(SHOTS, `${file}-guide.png`) });
          log.push({ target: target.name, theme, mode, ...info });
        } catch (error) {
          log.push({ target: target.name, theme, mode, error: String(error).slice(0, 200) });
        }
      }
    }
    await context.close();
  }
  await browser.close();
  return log;
}

// ── 主流程 ──────────────────────────────────────────────────────────────
const { total, pages } = listPages();
console.log(`dist 共有 ${total} 頁，抽 ${pages.length} 頁來量`);

const report = { totalPages: total, sampled: pages.length, runs: {} };
const runs = [
  ['webkit-asbuilt', webkit, 'iPhone 13', 'asbuilt'],
  ['webkit-hang', webkit, 'iPhone 13', 'hang'],
  ['webkit-nohang', webkit, 'iPhone 13', 'nohang'],
  ['chromium-asbuilt', chromium, 'Pixel 5', 'asbuilt'],
];
let hangRows = [];
for (const [name, type, device, mode] of runs) {
  const started = Date.now();
  const { rows, errors } = await sweep(type, device, mode, pages);
  if (name === 'webkit-hang') hangRows = rows;
  const groups = summarize(rows);
  const leftOut = rows.filter((r) => r.delta <= -0.75);
  report.runs[name] = {
    seconds: Math.round((Date.now() - started) / 1000),
    blocksMeasured: rows.length,
    leftOutBlocks: leftOut.length,
    leftOutPages: new Set(leftOut.map((r) => r.url)).size,
    openPunctBlocks: rows.filter((r) => r.open).length,
    errors,
    groups,
  };
  console.log(
    `${name}: 凸出左緣 ${leftOut.length} 處（${report.runs[name].leftOutPages} 頁），` +
      `開頭是引號/括號的區塊 ${report.runs[name].openPunctBlocks} 個，錯誤 ${errors.length}`
  );
}

// 截圖目標：友站頁固定拍；另外從「套回舊規則」的掃描裡挑幾種不同版位。
const targets = [
  {
    name: 'friends-zh',
    url: '/friends/',
    selector: '.friend-quote',
    anchor: 'h1',
    modes: ['asbuilt', 'hang', 'nohang'],
  },
  {
    name: 'friends-en',
    url: '/en/friends/',
    selector: '.friend-quote',
    anchor: 'h1',
    modes: ['asbuilt'],
  },
];
const picked = new Set();
for (const row of hangRows.filter((r) => r.delta <= -0.75 && r.url !== '/friends/')) {
  const kind = /^\/posts\//.test(row.url) ? 'post' : 'page';
  const key = `${kind}|${row.sig}`;
  if (picked.has(key) || picked.size >= 8) continue;
  picked.add(key);
  targets.push({
    name: `${kind}-${picked.size}`,
    url: row.url,
    selector: row.path,
    modes: ['asbuilt', 'hang', 'nohang'],
    themes: picked.size <= 3 ? undefined : ['dark'],
    sig: row.sig,
    snippet: row.snippet,
  });
}
report.targets = targets;
report.shots = await shoot(targets);

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));

const lines = [`# 左緣切齊 QA（抽 ${pages.length} / ${total} 頁）`, ''];
for (const [name, run] of Object.entries(report.runs)) {
  lines.push(
    `## ${name}`,
    `凸出左緣 ${run.leftOutBlocks} 處、${run.leftOutPages} 頁；開頭是引號/括號的區塊 ${run.openPunctBlocks} 個；錯誤 ${run.errors.length}；${run.seconds}s`,
    ''
  );
  for (const group of run.groups.filter((g) => g.side !== 'flush').slice(0, 40)) {
    const example = group.examples[0];
    lines.push(
      `- ${group.key} ×${group.count}（${group.pages} 頁，${group.min}…${group.max}px）例：${example.url}「${example.snippet}」 indent=${example.textIndent} display=${example.display}`
    );
  }
  lines.push('');
}
writeFileSync(join(OUT, 'summary.md'), lines.join('\n'));
console.log(lines.join('\n'));
