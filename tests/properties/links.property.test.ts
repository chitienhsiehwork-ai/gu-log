/**
 * 屬性測試：連結抽取（scripts/lib/link-extraction.mjs）與站內連結檢查
 * （scripts/lib/internal-links.mjs）。
 *
 * 對應修過的 bug：
 * - c8f09b47 網址裡的成對括號被截斷（`…-(with-example)` 少一個括號、打過去 404）
 * - c5328c71 沒加引號的 sourceUrl 從來沒被檢查
 * - 54c73299 href 裡的 `&#x26;` 沒還原，`#` 被當成 fragment，路徑被截短
 * - dd573561 用 regex 刪 <script> 會漏掉 `</script >` 這類結尾
 * - 78013dca 只有目錄、沒有 index.html 的網址被當成有效
 * - 22c1e7c1 dist path traversal 假綠；網域藏在 query 裡的外部網址被當成站內
 *
 * 寫這組測試時新找到的：`/en%2F..%2Fabout/` 解碼後繞回 dist/about/index.html，
 * 檢查判有效，Vercel 卻回 404（同一類假綠）。
 */
import fc from 'fast-check';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { extractLinks } from '../../scripts/lib/link-extraction.mjs';
import {
  checkInternalLink,
  extractInternalAnchorHrefs,
  isInternalLink,
} from '../../scripts/lib/internal-links.mjs';
import { useTestTempDirectories } from '../helpers/temp-directories';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 300) };
const FILE = 'src/content/posts/mp-999-links.mdx';

// 網址的一段路徑：URL 合法、不含空白與括號的字元。
const pathChunk = fc.stringMatching(/^[A-Za-z0-9._~%-]{1,8}$/);
// 一段路徑可以帶一層成對括號，例如 Wikipedia 的 `Foo_(bar)`。
const pathSegment = fc.oneof(
  pathChunk,
  fc.tuple(pathChunk, pathChunk).map(([a, b]) => `${a}(${b})`),
  fc.tuple(pathChunk, pathChunk, pathChunk).map(([a, b, c]) => `${a}-(${b})${c}`)
);
const host = fc.constantFrom('promptarmor.com', 'en.wikipedia.org', 'docs.anthropic.com', 'x.dev');
const externalUrl = fc
  .tuple(host, fc.array(pathSegment, { minLength: 1, maxLength: 4 }))
  .map(([h, segments]) => `https://${h}/${segments.join('/')}`);
const linkText = fc.stringMatching(/^[^\]\n`]{0,12}$/);

describe('Markdown 連結抽取', () => {
  it('網址裡一層成對括號完整保留，連結後面接什麼都在正確位置結束', () => {
    fc.assert(
      fc.property(
        linkText,
        externalUrl,
        fc.constantFrom('', ' (說明)', ')', '）', '，', ' 和 (另一個括號', '>'),
        (text, url, suffix) => {
          const links = extractLinks(`前文 [${text}](${url})${suffix}\n`, FILE);
          expect(links.map((link) => link.url)).toContain(url);
        }
      ),
      RUNS
    );
  });

  it('前面不管有什麼殘缺的語法，換行後的完整連結都抓得到', () => {
    const junk = fc
      .array(fc.constantFrom('[', ']', '(', ')', '](', '[a](b', '\\', '中文', ' ', 'x', '!'), {
        maxLength: 12,
      })
      .map((parts) => parts.join(''));
    fc.assert(
      fc.property(junk, linkText, externalUrl, (prefix, text, url) => {
        const links = extractLinks(`${prefix}\n[${text}](${url})\n`, FILE);
        expect(links.map((link) => link.url)).toContain(url);
      }),
      RUNS
    );
  });

  it('frontmatter 的 sourceUrl 加不加引號、用哪種引號，抓到的都一樣', () => {
    fc.assert(
      fc.property(externalUrl, fc.constantFrom('', '"', "'"), (url, quote) => {
        const content = `---\ntitle: "t"\nsourceUrl: ${quote}${url}${quote}\n---\n\n內文\n`;
        const sources = extractLinks(content, FILE).filter((link) => link.type === 'sourceUrl');
        expect(sources.map((link) => link.url)).toEqual([url]);
      }),
      RUNS
    );
  });
});

// 站內路徑：含 `&`、`#` 以外的各種字元（`#` 本來就是 fragment），也有中文標籤。
const internalPath = fc
  .array(
    fc.oneof(
      fc.stringMatching(/^[a-z0-9-]{1,8}$/),
      fc.constantFrom('R&D', 'Q&A', 'a"b', "it's", '<x>', '斷詞', 'Claude Code', '&amp;', '&#38;')
    ),
    { minLength: 1, maxLength: 4 }
  )
  .map((segments) => `/${segments.join('/')}/`);

// 把一個字元寫成 HTML 屬性裡合法的樣子：`&` 和 `"` 一定要編碼，其他隨機挑寫法。
function encodeChar(char: string, style: number): string {
  const code = char.codePointAt(0)!;
  const named: Record<string, string> = {
    '&': 'amp',
    '"': 'quot',
    "'": 'apos',
    '<': 'lt',
    '>': 'gt',
  };
  const mustEncode = char === '&' || char === '"';
  if (!mustEncode && style % 4 === 0) return char;
  if (named[char] && style % 4 === 1) return `&${named[char]};`;
  if (style % 4 === 2) return `&#x${code.toString(16)};`;
  if (style % 4 === 3) return `&#${code};`;
  return mustEncode ? `&#${code};` : char;
}

describe('dist HTML 的 <a href> 抽取', () => {
  it('不管字元參照怎麼寫，還原出來的路徑都跟原本一樣', () => {
    fc.assert(
      fc.property(
        internalPath,
        fc.array(fc.nat(), { minLength: 64, maxLength: 64 }),
        (path, styles) => {
          const encoded = [...path]
            .map((char, i) => encodeChar(char, styles[i % styles.length]))
            .join('');
          expect(
            extractInternalAnchorHrefs(`<p><a class="x" href="${encoded}">連結</a></p>`)
          ).toEqual([path]);
        }
      ),
      RUNS
    );
  });

  it('<script> 裡的連結一律不算，外面的一個都不漏，不管 script 標籤怎麼寫', () => {
    const scriptOpen = fc.constantFrom(
      '<script>',
      '<SCRIPT>',
      '<Script type="module">',
      '<script\n>'
    );
    const scriptClose = fc.constantFrom('</script>', '</SCRIPT >', '</script foo>', '</Script\n>');
    const segment = fc.oneof(
      fc.stringMatching(/^[a-z0-9-]{1,6}$/).map((slug) => ({ kind: 'outside' as const, slug })),
      fc
        .tuple(scriptOpen, scriptClose, fc.stringMatching(/^[a-z0-9-]{1,6}$/))
        .map(([open, close, slug]) => ({ kind: 'script' as const, open, close, slug })),
      fc.constantFrom('<p>文字</p>', '<scripts>', '<div data-x="<script>">').map((html) => ({
        kind: 'noise' as const,
        html,
      }))
    );
    fc.assert(
      fc.property(fc.array(segment, { maxLength: 8 }), (segments) => {
        const html = segments
          .map((s) => {
            if (s.kind === 'outside') return `<a href="/out/${s.slug}/">x</a>`;
            if (s.kind === 'script')
              return `${s.open}el.innerHTML = '<a href="/in/${s.slug}/">x</a>';${s.close}`;
            return s.html;
          })
          .join('\n');
        const hrefs = extractInternalAnchorHrefs(html);
        expect(hrefs.filter((href) => href.startsWith('/in/'))).toEqual([]);
        // `<div data-x="<script>">` 會讓後面的內容整段被當成 script（沒有結尾就吃到底），
        // 所以只在沒有這種雜訊時要求外面的連結一個不漏。
        const scriptLikeNoise = segments.some(
          (s) => s.kind === 'noise' && s.html.includes('<script>')
        );
        if (!scriptLikeNoise) {
          expect(hrefs).toEqual(
            segments
              .filter((s) => s.kind === 'outside')
              .map((s) => `/out/${(s as { slug: string }).slug}/`)
          );
        }
      }),
      RUNS
    );
  });
});

describe('站內連結判斷', () => {
  it('網域只出現在 query、子網域、帳密或別的 port／scheme 時，都不算站內', () => {
    const hostile = fc.oneof(
      fc.constantFrom(
        'https://gu-log.vercel.app.evil.test/posts/x/',
        'https://evil.test/?u=https://gu-log.vercel.app/posts/x/',
        'https://gu-log.vercel.app@evil.test/posts/x/',
        'http://gu-log.vercel.app/posts/x/',
        'https://gu-log.vercel.app:8443/posts/x/',
        '//gu-log.vercel.app/posts/x/',
        'https://api.qrserver.com/v1/create-qr-code/?data=https://gu-log.vercel.app'
      ),
      fc
        .tuple(fc.stringMatching(/^[a-z]{1,8}$/), fc.stringMatching(/^[a-z0-9/-]{0,12}$/))
        .map(([sub, rest]) => `https://${sub}.gu-log.vercel.app.test/${rest}`)
    );
    fc.assert(
      fc.property(hostile, (url) => {
        expect(isInternalLink(url)).toBe(false);
      }),
      RUNS
    );
  });
});

describe('站內連結對到 dist 檔案', () => {
  const makeTempDir = useTestTempDirectories({ cleanup: 'afterAll' });
  let distDir: string;
  // dist 裡真的有的檔案（相對 dist 的路徑）。
  const files = [
    'index.html',
    'posts/mp-1/index.html',
    'en/posts/en-mp-1/index.html',
    'tags/Claude Code/index.html',
    'tags/斷詞/index.html',
    'rss.xml',
    '404.html',
  ];
  // 只有目錄、沒有 index.html：Vercel 上是 404。
  const bareDirectories = ['en', 'en/posts', 'posts', 'tags'];

  beforeAll(() => {
    const root = makeTempDir('gu-log-links-property-');
    distDir = join(root, 'dist');
    for (const file of files) {
      mkdirSync(join(distDir, file, '..'), { recursive: true });
      writeFileSync(join(distDir, file), 'ok');
    }
    for (const dir of bareDirectories) mkdirSync(join(distDir, dir), { recursive: true });
    // dist 外面、以及名字以 dist 開頭的兄弟目錄裡的檔案，都不能被借用。
    writeFileSync(join(root, 'secret.html'), 'secret');
    mkdirSync(join(root, 'dist-evil'), { recursive: true });
    writeFileSync(join(root, 'dist-evil', 'index.html'), 'evil');
  });

  // 把 dist 檔案寫成讀者會點的網址：去掉 index.html、可能加斜線、可能 percent-encode。
  const urlForFile = fc
    .tuple(
      fc.constantFrom(...files),
      fc.boolean(),
      fc.boolean(),
      fc.constantFrom('', '#top', '?ref=x')
    )
    .map(([file, encode, absolute, tail]) => {
      let path = `/${file}`.replace(/index\.html$/, '').replace(/\.html$/, '');
      if (encode) path = path.split('/').map(encodeURIComponent).join('/');
      return `${absolute ? 'https://gu-log.vercel.app' : ''}${path}${tail}`;
    });

  it('對得到檔案的網址一定是有效連結', () => {
    fc.assert(
      fc.property(urlForFile, (url) => {
        expect(checkInternalLink(url, distDir)).toBe(true);
      }),
      RUNS
    );
  });

  it('只有目錄、或要繞出 dist 才找得到的網址，一律無效', () => {
    const dotSegment = fc.constantFrom('..', '%2e%2e', '.%2E', '%2E.', '..%2F..', '%2F..');
    const escaping = fc
      .tuple(
        fc.array(dotSegment, { minLength: 1, maxLength: 4 }),
        fc.constantFrom('secret.html', 'secret', 'dist-evil/', 'dist-evil')
      )
      .map(([dots, target]) => `/${dots.join('/')}/${target}`);
    const bare = fc
      .tuple(fc.constantFrom(...bareDirectories), fc.boolean())
      .map(([dir, slash]) => `/${dir}${slash ? '/' : ''}`);
    // 編碼過的斜線拼出來的 `..`：解碼後雖然繞回 dist 裡的檔案，Vercel 卻回 404
    // （實測 /en%2F..%2Fabout/ → 404，/about/ → 200）。
    const encodedDotSegment = fc
      .tuple(
        fc.constantFrom('en', 'posts', 'xyz'),
        fc.constantFrom(...files),
        fc.constantFrom('%2F', '%2f')
      )
      .map(([dir, file, slash]) => `/${dir}${slash}..${slash}${file.replace(/index\.html$/, '')}`);
    fc.assert(
      fc.property(fc.oneof(escaping, bare, encodedDotSegment), (url) => {
        expect(checkInternalLink(url, distDir)).toBe(false);
      }),
      RUNS
    );
  });
});
