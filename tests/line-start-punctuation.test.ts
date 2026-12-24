import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { friendSites } from '../src/data/friend-sites';

// `hanging-punctuation` 只有 Safari 支援。設成 first／last 之後，段落或清單項目開頭的
// 「、『、（、《、" 會被推到文字欄左邊外面（結尾的 」 則掉到右邊外面），那一行就不跟其他行
// 切齊；Chrome 完全不認這個屬性，所以 CI 的 Chromium 截圖和 E2E 都看不到，只有 iPhone 讀者
// 看得到。全站曾經用一條 `[lang='zh-TW'] p, li` 規則把它套到每一段中文，這個測試擋住它回來。

const root = fileURLToPath(new URL('../', import.meta.url));
const styleSourceDirs = ['src', 'public'];
const styleSourceExtensions = /\.(css|astro|mdx|html|js|mjs|ts|tsx|jsx|svg)$/;
const skippedDirs = new Set(['node_modules', '.astro', 'dist']);

function listStyleSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skippedDirs.has(entry.name) ? [] : listStyleSources(path);
    return styleSourceExtensions.test(entry.name) ? [path] : [];
  });
}

/** 找出把標點掛到文字欄外面的宣告：CSS 寫法和 JS style 物件寫法都算，值是 none 的不算。 */
export function findHangingPunctuation(source: string): string[] {
  const declarations = source.matchAll(
    /(?:hanging-punctuation|hangingPunctuation)\s*[:=]\s*['"`]?\s*([a-z-]+(?:\s+[a-z-]+)*)/gi
  );
  return [...declarations]
    .filter(([, value]) => !/^(none|initial|unset|revert|revert-layer)$/i.test(value.trim()))
    .map(([declaration]) => declaration);
}

describe('行首標點不外凸（Safari hanging-punctuation）', () => {
  it('抓得到 CSS 和 JS 兩種寫法，放過 none', () => {
    expect(findHangingPunctuation('p { hanging-punctuation: first last; }')).toHaveLength(1);
    expect(findHangingPunctuation('li{hanging-punctuation:allow-end}')).toHaveLength(1);
    expect(findHangingPunctuation("el.style.hangingPunctuation = 'first';")).toHaveLength(1);
    expect(findHangingPunctuation("style={{ hangingPunctuation: 'last' }}")).toHaveLength(1);
    expect(findHangingPunctuation('p { hanging-punctuation: none; }')).toHaveLength(0);
    expect(findHangingPunctuation('/* 標點懸掛 hanging punctuation 的說明 */')).toHaveLength(0);
  });

  it('全站樣式來源沒有任何一處把標點掛到文字欄外面', () => {
    const files = styleSourceDirs.flatMap((dir) => listStyleSources(join(root, dir)));
    // 掃不到檔案代表路徑壞了，不能當成「沒有違規」。
    expect(files.length).toBeGreaterThan(50);

    const offenders = files.flatMap((file) =>
      findHangingPunctuation(readFileSync(file, 'utf8')).map(
        (declaration) => `${relative(root, file)}: ${declaration}`
      )
    );

    expect(
      offenders,
      'hanging-punctuation 只有 Safari 支援，會讓開頭是引號或括號的那一行凸出文字欄、不跟其他行切齊。' +
        '要處理行首標點的留白，請改用不會把字推出欄外的作法。'
    ).toEqual([]);
  });
});

// 全形「『（《 的左半格是空白：就算不外凸，放在行首也會讓第一個字比其他行往右縮半個字。
// 友站頁的介紹句已經用引言線（blockquote）標示是引用，所以句子本身不再包引號。
describe('友站介紹句用引言線標示，不包引號', () => {
  const openingPunctuation = /^[「『（《〈【〔“‘"'([]/u;

  it('元件用 blockquote 顯示介紹句，前後不補引號', () => {
    const component = readFileSync(join(root, 'src/components/FriendSites.astro'), 'utf8');
    expect(component).toMatch(/<blockquote class="friend-quote">\s*<p>\{site\.quote\}<\/p>/);
  });

  // 中文字型沒有真正的斜體，全站引言的 italic 套在這句上只是瀏覽器把字硬推歪。
  it('介紹句是正的字，不沿用全站引言的斜體', () => {
    const component = readFileSync(join(root, 'src/components/FriendSites.astro'), 'utf8');
    expect(component).toMatch(/\.friend-card \.friend-quote \{[^}]*font-style: normal;/);
  });

  it('每個友站的介紹句都不是引號或括號開頭', () => {
    const quotes = friendSites.flatMap((site) => [site['zh-tw'].quote, site.en.quote]);
    expect(quotes.length).toBeGreaterThan(0);
    expect(quotes.filter((quote) => openingPunctuation.test(quote.trim()))).toEqual([]);
  });
});
