/**
 * 屬性測試：glossary 自動連結（fixer）和「只改連結」的證明（proof）。
 *
 * 2026-10-12 那一串 fix(glossary) 修的都是同一件事的不同邊角：fixer 插進去的連結，
 * 要嘛插在不該插的地方（code、圖片說明、別的連結裡、緊貼強調符號），要嘛 proof
 * 認不出來。這裡不再一個邊角寫一個例子，而是隨機拼出 MDX 片段，檢查三條規則永遠成立：
 *
 * 1. fixer 改出來的稿，proof 一定認（b6414e3d、7fdc10ad、24cfad21）。
 * 2. fixer 跑第二次不會再改（不會一直長新連結）。
 * 3. fixer 寫下的每個連結，用網站的 parser 解析後真的是一個 glossary 連結節點，
 *    不會落在 code、圖片說明或別的連結裡變成字面文字（7ef84e5a、54da49d4、
 *    1c0c488f、56585682、5b3d87ee）。
 * 4. proof 不會放過夾帶的內文修改：在 fixer 的成品上任意插一個字，proof 一定拒絕。
 * 5. 文章含 U+E000 時 proof 一律不成立（9278048d）。
 */
import fc from 'fast-check';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import * as checkerModule from '../../scripts/check-glossary-links.mjs';
import * as fixerModule from '../../scripts/apply-glossary-links.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
const checker = checkerModule as any;
const fixer = fixerModule as any;
/* eslint-enable @typescript-eslint/no-explicit-any */

const require = createRequire(import.meta.url);
const parser = require('unified')
  .unified()
  .use(require('remark-parse').default)
  .use(require('remark-mdx').default)
  .use(require('remark-gfm').default);

const glossary = [
  { term: 'Kubernetes', en: 'Kubernetes', aliases: ['K8s'], category: 'platforms' },
  {
    term: 'Codex',
    linking: { enabled: true, anchor: 'codex', match: ['Codex'], caseSensitive: true },
  },
  { term: 'Agent', linking: { enabled: true, anchor: 'agent', match: ['Agent'] } },
  { term: 'Claude Code', linking: { enabled: true, anchor: 'claude-code' } },
  { term: 'Thread', linking: { anchor: 'thread', enabled: false } },
];

const ZH_FILE = 'src/content/posts/mp-999-property.mdx';
const FRONTMATTER = 'ticketId: "MP-999"\ntitle: "屬性測試"\nlang: "zh-tw"';

function post(body: string): string {
  return `---\n${FRONTMATTER}\n---\n\nimport MoguNote from '../../components/MoguNote.astro';\n\n${body}\n`;
}

function validatePostLink(): void {
  // 隨機內文不會改站內文章連結；proof 若要求驗證，代表有東西動到了它。
  throw new Error('unexpected internal post link change');
}

function proof(before: string, after: string): boolean {
  return checker.isLinkOnlyChange(before, after, {
    filePath: ZH_FILE,
    glossary,
    validatePostLink,
  });
}

function apply(content: string) {
  return fixer.applyLinksToContent(content, { filePath: ZH_FILE, glossary });
}

// 拼文章用的積木：詞條本身、一般文字、容易讓 fixer 出錯的 Markdown／MDX 語法，
// 以及現成的連結、圖片、程式碼與 MDX 片段。詞條和一般文字給比較高的權重，
// 讓大部分樣本真的有地方可以插連結，不會全部卡在語法錯誤。
const TERMS = [
  'Kubernetes',
  'K8s',
  'Codex',
  'codex',
  'Agent',
  'agent',
  'AgentX',
  'Claude Code',
  'Thread',
];
const PROSE = ['中文', '是一種', ' ', 'foo', '-', '，', '。', '\n', '\n\n'];
const SYNTAX = [
  '# ',
  '> ',
  '- ',
  '1. ',
  '    ',
  '`',
  '``',
  '*',
  '**',
  '_',
  '~~',
  '\\',
  '!',
  '[',
  ']',
  '(',
  ')',
  '<',
  '>',
  '{',
  '}',
  '"',
  "'",
  '|',
  '&amp;',
  '\uE000',
];
const SNIPPETS = [
  '[外部連結](https://agent.dev/)',
  '[Agent 文件](https://docs.example.org/agent)',
  '![Agent 圖](agent.png)',
  '![Kubernetes]',
  '![Kubernetes 架構圖][img]',
  '![Agent][]',
  '[Agent](/glossary#agent)',
  '[Kubernetes](/glossary#kubernetes)',
  '[codex](/glossary#Codex)',
  '[MP-1: 舊文](/posts/mp-1-old/)',
  '[Agent][ref]',
  '[Kubernetes][]',
  '[Kubernetes]',
  '`Agent`',
  '``Codex ` Codex``',
  '\n```\nAgent\n```\n',
  '\n~~~\nKubernetes\n~~~\n',
  'https://agent.dev/Agent',
  'www.Codex.dev',
  'agent@Codex.dev',
  '<MoguNote>',
  '</MoguNote>',
  '\n<MoguNote>\nAgent\n</MoguNote>\n',
  '<a href="/x">',
  '</a>',
  '<br />',
  "{'Agent'}",
  '{/* Agent */}',
  '<https://Agent.dev>',
  '[^1]',
  '\n[^1]: Agent\n',
  '**Agent**',
  '_Codex_',
];

const token = fc.oneof(
  { weight: 4, arbitrary: fc.constantFrom(...TERMS) },
  { weight: 4, arbitrary: fc.constantFrom(...PROSE) },
  { weight: 2, arbitrary: fc.constantFrom(...SYNTAX) },
  { weight: 2, arbitrary: fc.constantFrom(...SNIPPETS) }
);
// reference 連結與圖片要有定義才會成立；一半的樣本在文末附上定義。
const DEFINITIONS =
  '\n\n[img]: /x.png\n[ref]: https://agent.dev\n[kubernetes]: /k8s.png\n[agent]: /agent.png\n';
const body = fc
  .tuple(fc.array(token, { minLength: 1, maxLength: 24 }), fc.boolean())
  .map(([parts, withDefinitions]) => parts.join('') + (withDefinitions ? DEFINITIONS : ''));

// 解析後的 glossary 連結節點數；用網站的 parser 判斷「讀者看到的是不是連結」。
function renderedGlossaryLinks(content: string): number {
  let tree;
  try {
    tree = parser.parse(checker.parseFrontmatter(content).body);
  } catch {
    return -1;
  }
  let count = 0;
  type MdNode = { type: string; url?: string; children?: MdNode[] };
  const visit = (node: MdNode) => {
    if (node.type === 'link' && /^\/(en\/)?glossary#/.test(node.url ?? '')) count += 1;
    for (const child of node.children ?? []) visit(child);
  };
  visit(tree);
  return count;
}

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 300) };

describe('glossary fixer 與 link-only proof 的屬性', () => {
  it('fixer 改出來的稿，proof 一定認', () => {
    fc.assert(
      fc.property(body, (text) => {
        const before = post(text);
        const result = apply(before);
        if (result.changed) expect(proof(before, result.content)).toBe(true);
      }),
      RUNS
    );
  });

  it('fixer 跑第二次不會再加連結', () => {
    fc.assert(
      fc.property(body, (text) => {
        const once = apply(post(text)).content;
        const twice = apply(once);
        expect(twice.edits).toEqual([]);
      }),
      RUNS
    );
  });

  it('fixer 寫下的每個連結，解析後都真的是 glossary 連結', () => {
    fc.assert(
      fc.property(body, (text) => {
        const before = post(text);
        const result = apply(before);
        if (!result.changed) return;
        expect(renderedGlossaryLinks(result.content)).toBe(
          renderedGlossaryLinks(before) + result.edits.length
        );
      }),
      RUNS
    );
  });

  it('在 fixer 成品上任意插一個字，proof 一定拒絕', () => {
    fc.assert(
      fc.property(
        body,
        fc.nat(),
        fc.constantFrom('x', ' ', '\n', '*', '[', ']', '(', ')', '`', '!', '\\', '中'),
        (text, rawIndex, char) => {
          const before = post(text);
          const after = apply(before).content;
          const index = rawIndex % (after.length + 1);
          const tampered = after.slice(0, index) + char + after.slice(index);
          expect(proof(before, tampered)).toBe(false);
        }
      ),
      RUNS
    );
  });

  it('文章含 U+E000 時 proof 不成立', () => {
    fc.assert(
      fc.property(body, body, (head, tail) => {
        const before = post(`${head}${tail}`);
        const after = apply(post(`${head}${tail}`)).content;
        fc.pre(before !== after);
        expect(proof(before, after)).toBe(false);
        expect(proof(after, before)).toBe(false);
      }),
      { numRuns: 100 }
    );
  });
});
