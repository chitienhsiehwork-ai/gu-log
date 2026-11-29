/**
 * 屬性測試：文章網址的 Accept 協商（src/lib/post-content-negotiation.ts）。
 *
 * 對應修過的 bug：f53cb95a。舊 parser 照 RFC 逐字驗，媒體範圍只要帶 q 以外的參數
 * （`text/markdown;charset=utf-8`）整個標頭就作廢、退回 HTML，要 Markdown 的 agent
 * 拿錯格式。
 *
 * 這裡用一個寫法完全不同的參考模型（先找最精確的那一層，再取該層最大的 q）對答案，
 * 再檢查三個不該影響結果的變化：多加 q 以外的參數、打亂順序、混進讀不懂的片段。
 *
 * 已知邊界（刻意不測）：參數值是帶逗號的引號字串（`foo="a,b"`）時，先用逗號切會切錯。
 * f53cb95a 刻意拿掉引號檢查換取寬鬆解析，實際 agent 不會送這種標頭。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { negotiatePostRepresentation } from '../../src/lib/post-content-negotiation';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 500) };

type Range = { type: string; subtype: string; q: number | null; params: string[] };

const mediaType = fc.constantFrom(
  ['text', 'markdown'],
  ['text', 'html'],
  ['text', '*'],
  ['*', '*'],
  ['application', 'json'],
  ['application', 'markdown'],
  ['image', '*'],
  ['*', 'markdown']
);
// q 只取三位小數以內，跟 RFC 的 qvalue 一樣。
const qvalue = fc.oneof(
  fc.constant(null),
  fc.integer({ min: 0, max: 1000 }).map((n) => n / 1000)
);
const otherParam = fc.oneof(
  fc.constantFrom('charset=utf-8', 'level=1', 'format=flowed', 'variant=gfm', 'charset="UTF-8"'),
  fc
    .tuple(fc.stringMatching(/^[a-pr-z][a-z-]{0,6}$/), fc.stringMatching(/^[A-Za-z0-9.-]{1,6}$/))
    .map(([name, value]) => `${name}=${value}`)
);
const range: fc.Arbitrary<Range> = fc
  .tuple(mediaType, qvalue, fc.array(otherParam, { maxLength: 2 }))
  .map(([[type, subtype], q, params]) => ({ type, subtype, q, params }));

function randomCase(text: string, seed: number): string {
  return [...text].map((c, i) => ((seed >> (i % 16)) & 1 ? c.toUpperCase() : c)).join('');
}

function render(ranges: Range[], { withParams = true, caseSeed = 0 } = {}): string {
  return ranges
    .map((r) => {
      const parts = [randomCase(`${r.type}/${r.subtype}`, caseSeed)];
      if (withParams) parts.push(...r.params);
      if (r.q !== null) parts.push(`q=${r.q}`);
      return parts.join(';');
    })
    .join(', ');
}

// 參考模型：精確度由高到低（text/<sub> → text/* → */*）找第一層有出現的，取那層最大的 q。
function referenceQuality(ranges: Range[], subtype: 'markdown' | 'html'): number {
  const layers = [
    ranges.filter((r) => r.type === 'text' && r.subtype === subtype),
    ranges.filter((r) => r.type === 'text' && r.subtype === '*'),
    ranges.filter((r) => r.type === '*' && r.subtype === '*'),
  ];
  const layer = layers.find((l) => l.length > 0);
  return layer ? Math.max(...layer.map((r) => r.q ?? 1)) : 0;
}

function reference(ranges: Range[]): 'markdown' | 'html' {
  const md = referenceQuality(ranges, 'markdown');
  return md > 0 && md > referenceQuality(ranges, 'html') ? 'markdown' : 'html';
}

describe('Accept 協商的屬性', () => {
  it('結果跟參考模型一致（大小寫不影響）', () => {
    fc.assert(
      fc.property(fc.array(range, { minLength: 1, maxLength: 6 }), fc.nat(), (ranges, seed) => {
        expect(negotiatePostRepresentation(render(ranges, { caseSeed: seed }))).toBe(
          reference(ranges)
        );
      }),
      RUNS
    );
  });

  it('q 以外的參數有沒有都不影響結果', () => {
    fc.assert(
      fc.property(fc.array(range, { minLength: 1, maxLength: 6 }), (ranges) => {
        expect(negotiatePostRepresentation(render(ranges))).toBe(
          negotiatePostRepresentation(render(ranges, { withParams: false }))
        );
      }),
      RUNS
    );
  });

  it('媒體範圍的順序不影響結果', () => {
    fc.assert(
      fc.property(
        fc
          .array(range, { minLength: 1, maxLength: 6 })
          .chain((ranges) =>
            fc.tuple(fc.constant(ranges), fc.shuffledSubarray(ranges, { minLength: ranges.length }))
          ),
        ([ranges, shuffled]) => {
          expect(negotiatePostRepresentation(render(shuffled))).toBe(
            negotiatePostRepresentation(render(ranges))
          );
        }
      ),
      RUNS
    );
  });

  it('混進讀不懂的片段時，讀得懂的部分照常協商', () => {
    const junk = fc.constantFrom('', ' ', 'garbage', 'text', '/markdown', 'text/', ';q=1', 'q=0.5');
    fc.assert(
      fc.property(
        fc.array(range, { minLength: 1, maxLength: 5 }),
        fc.array(fc.tuple(junk, fc.nat()), { minLength: 1, maxLength: 3 }),
        (ranges, junkParts) => {
          const pieces = ranges.map((r) => render([r]));
          for (const [text, at] of junkParts) pieces.splice(at % (pieces.length + 1), 0, text);
          expect(negotiatePostRepresentation(pieces.join(','))).toBe(reference(ranges));
        }
      ),
      RUNS
    );
  });
});
