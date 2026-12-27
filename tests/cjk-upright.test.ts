import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import rehypeQuoteLang, { detectQuoteLang } from '../src/plugins/rehype-quote-lang.mjs';

// 中文字型沒有設計斜體，font-style: italic 套到中文上只是瀏覽器把方塊字硬推歪，排版上看起來不專業。
// 全站規則：英文維持斜體，中文用正的字。做法是 rehype-quote-lang 依內容幫引言、強調字標 lang，
// 再由 `:lang(zh)` 的樣式把中文改回正的。這個測試擋住三件事：
//   1. 判斷語言的規則跑掉（例如中文頁裡的英文引言被當成中文）
//   2. astro.config、quotes.css 裡那條規則，或 BaseLayout 載入 quotes.css 被拿掉
//   3. 新加一條 italic 卻沒有替中文改回正的

const root = fileURLToPath(new URL('../', import.meta.url));
const styleSourceDirs = ['src', 'public'];
const styleSourceExtensions = /\.(css|astro|html)$/;
const scriptSourceExtensions = /\.(js|mjs|ts|tsx|jsx)$/;
const skippedDirs = new Set(['node_modules', '.astro', 'dist']);

// 不檢查的檔案：英文頁的斜體照留；public/artifacts/ 是文章裡嵌的獨立示範頁，保留原本的設計。
const skippedPaths = [/^src\/pages\/en\//, /^public\/artifacts\//];
// 確定內容是英文的 italic 規則：「檔案 選擇器」→ 為什麼可以留。
const allowedItalic: Record<string, string> = {
  'src/pages/about.astro .credit': '內容是英文的 by ShroomDog and Mogu',
};

const wj = (text: string) => [...text].join('\u2060');

function listFiles(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skippedDirs.has(entry.name) ? [] : listFiles(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

/** 取出 CSS 的規則（最內層的「選擇器 { 宣告 }」），.astro／.html 只看 <style> 裡面。 */
export function cssRules(source: string, styleTagsOnly = false) {
  const css = styleTagsOnly
    ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
    : source;
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...withoutComments.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selectors: selector
      .trim()
      .split(/,(?![^(]*\))/)
      .map((part) => part.trim().replace(/\s+/g, ' '))
      .filter(Boolean),
    body,
  }));
}

/** 找出設了斜體、卻沒有替中文改回正字的選擇器。 */
export function findItalicWithoutUprightZh(source: string, styleTagsOnly = false): string[] {
  const rules = cssRules(source, styleTagsOnly);
  const isItalic = (body: string) => /font-style\s*:\s*(italic|oblique)/i.test(body);
  const overrides = rules
    .filter((rule) => /font-style\s*:\s*normal/i.test(rule.body))
    .flatMap((rule) => rule.selectors)
    .filter((selector) => selector.includes(':lang(zh)'));
  return rules
    .filter((rule) => isItalic(rule.body))
    .flatMap((rule) => rule.selectors)
    .filter((selector) => !overrides.some((override) => containsSelector(override, selector)));
}

/** override 裡有沒有完整出現 selector（`i` 不能算在 `figcaption` 裡）。 */
function containsSelector(override: string, selector: string): boolean {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[\\s,(>+~])${escaped}(?=$|[\\s,):.[>+~])`).test(override);
}

describe('判斷引言和強調字的語言', () => {
  it.each([
    ['The measurement might not be telling you what you think.', 'en'],
    ['原文：「Claude would append extra sentences.」', 'zh-TW'],
    ['Claude Code 的 agent loop 很強', 'zh-TW'],
    [`Prompt engineering is spec-writing ${wj('┐(￣ヘ￣)┌')}`, 'en'],
    [`這句太繞了 ${wj('┐(￣ヘ￣)┌')}`, 'zh-TW'],
    ['123 → 456', null],
    [wj('(－人－)'), null],
  ])('%s → %s', (text, expected) => {
    expect(detectQuoteLang(text)).toBe(expected);
  });

  it('幫 blockquote 和 em 標 lang，已經有 lang 的不動', () => {
    const text = (value: string) => ({ type: 'text', value });
    const el = (tagName: string, value: string, properties: Record<string, unknown> = {}) => ({
      type: 'element',
      tagName,
      properties,
      children: [{ type: 'element', tagName: 'p', properties: {}, children: [text(value)] }],
    });
    const zhQuote = el('blockquote', '這是一段中文引言');
    const enQuote = el('blockquote', 'This is an English quote.');
    const enEm = el('em', 'Project Hail Mary');
    const zhEm = el('em', '原文連結：Andrej Karpathy on X');
    const kept = el('blockquote', '中文', { lang: 'ja' });
    const paragraph = el('p', 'Plain paragraph');
    const tree = { type: 'root', children: [zhQuote, enQuote, enEm, zhEm, kept, paragraph] };

    (rehypeQuoteLang() as (tree: unknown) => void)(tree);

    const lang = (node: { properties: Record<string, unknown> }) => node.properties.lang;
    expect(lang(zhQuote)).toBe('zh-TW');
    expect(lang(enQuote)).toBe('en');
    expect(lang(enEm)).toBe('en');
    expect(lang(zhEm)).toBe('zh-TW');
    expect(lang(kept)).toBe('ja');
    expect(lang(paragraph)).toBeUndefined();
  });
});

describe('中文不推成斜體', () => {
  it('抓得到沒替中文改回正字的 italic，放過有 :lang(zh) 對應規則的', () => {
    expect(findItalicWithoutUprightZh('blockquote { font-style: italic; }')).toEqual([
      'blockquote',
    ]);
    expect(
      findItalicWithoutUprightZh(
        'blockquote { font-style: italic; } :is(blockquote, em):lang(zh) { font-style: normal; }'
      )
    ).toEqual([]);
    expect(
      findItalicWithoutUprightZh(
        '<style>.a, .b { font-style: italic } .a:lang(zh) { font-style: normal }</style>',
        true
      )
    ).toEqual(['.b']);
    expect(findItalicWithoutUprightZh('/* font-style: italic */ p { color: red }')).toEqual([]);
  });

  it('文章的 rehype 流程有掛 rehype-quote-lang', () => {
    const config = readFileSync(join(root, 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/rehypePlugins:\s*\[[^\]]*\brehypeQuoteLang\b/);
  });

  it('quotes.css 的引言和強調字在中文時是正的字', () => {
    const rules = cssRules(readFileSync(join(root, 'src/styles/quotes.css'), 'utf8'));
    const upright = rules.filter(
      (rule) =>
        /font-style\s*:\s*normal/.test(rule.body) &&
        rule.selectors.some((s) => s.includes(':lang(zh)') && /\bblockquote\b/.test(s))
    );
    expect(upright.length, '找不到讓中文引言變正字的 :lang(zh) 規則').toBeGreaterThan(0);
    const selector = upright[0].selectors.join(', ');
    expect(selector).toMatch(/\bem\b/);
    const layout = readFileSync(join(root, 'src/layouts/BaseLayout.astro'), 'utf8');
    expect(layout).toMatch(/@import '\.\.\/styles\/quotes\.css'/);
  });

  it('全站每一條 italic 都有替中文改回正的字（英文頁和確定是英文的內容除外）', () => {
    const styleFiles = styleSourceDirs.flatMap((dir) =>
      listFiles(join(root, dir), styleSourceExtensions)
    );
    // 掃不到檔案代表路徑壞了，不能當成「沒有違規」。
    expect(styleFiles.length).toBeGreaterThan(50);

    const offenders = styleFiles.flatMap((file) => {
      const path = relative(root, file);
      if (skippedPaths.some((pattern) => pattern.test(path))) return [];
      return findItalicWithoutUprightZh(readFileSync(file, 'utf8'), !file.endsWith('.css'))
        .map((selector) => `${path} ${selector}`)
        .filter((key) => !(key in allowedItalic));
    });

    const scriptOffenders = styleSourceDirs
      .flatMap((dir) => listFiles(join(root, dir), scriptSourceExtensions))
      .filter((file) => /fontStyle\s*[:=]\s*['"`](italic|oblique)/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(root, file));

    expect(
      [...offenders, ...scriptOffenders],
      '中文字型沒有斜體，italic 會把中文硬推歪。新加 italic 時請在同一個檔案加一條 ' +
        '`<同一個選擇器>:lang(zh) { font-style: normal; }`；確定只會顯示英文的，加進 allowedItalic 並寫原因。'
    ).toEqual([]);
  });
});
