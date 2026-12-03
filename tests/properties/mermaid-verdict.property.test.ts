/**
 * 屬性測試：Mermaid 視覺評審回覆的判讀（scripts/check-mermaid-visual.mjs 的 parseVerdict）。
 *
 * 對應修過的 bug：
 * - e326c6a6 判定沒放在開頭（「判定：FAIL，字太小」）被歸成 judge error，hook 只警告不擋
 * - 4ba0c5f4 回 `FAILED`、或大小寫混用的 `Fail` 也被歸成 error，gate 變鬆
 *
 * 規則：開頭的判定說了算；開頭沒有時，只要出現 FAIL 就是 FAIL，只出現 PASS 才是 PASS；
 * 都沒有才算 judge error。判定字不分大小寫，可以帶 ED，可以包在 Markdown 強調裡
 * （`**FAIL**`、`__FAIL__`、`_FAIL_`）；`failure`、`passing`、`bypass` 這種不完整的字不算。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { parseVerdict } from '../../scripts/check-mermaid-visual.mjs';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 1000) };

const verdictWord = fc
  .tuple(fc.constantFrom('PASS', 'FAIL'), fc.boolean(), fc.nat())
  .map(([word, ed, caseSeed]) => {
    const full = ed ? `${word}ED` : word;
    const text = [...full].map((c, i) => ((caseSeed >> i) & 1 ? c.toLowerCase() : c)).join('');
    return { verdict: word, text };
  });
// 判定字外面可能包的 Markdown 強調。
const emphasis = fc.constantFrom(['', ''], ['**', '**'], ['__', '__'], ['_', '_'], ['`', '`']);
// 不含完整判定字的雜訊：中文、英文句子、像判定但不是的字。
const filler = fc
  .array(
    fc.constantFrom(
      '字太小',
      '條件 1',
      '，',
      '。',
      '：',
      ' ',
      '\n',
      '判定',
      '結論',
      'Looks fine to me',
      'failure analysis',
      'passing',
      'bypass',
      'passport',
      'PASSWORD',
      'fail-safe'.replace('-', ''),
      '#',
      '>',
      '-'
    ),
    { maxLength: 6 }
  )
  .map((parts) => parts.join(''));

describe('parseVerdict 的屬性', () => {
  it('開頭的判定說了算，不管後面寫什麼', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('', '  ', '**', '# ', '> ', '- ', ':'),
        verdictWord,
        emphasis,
        fc.constantFrom(':', '：', ' ', '\n', '，'),
        filler,
        fc.option(verdictWord, { nil: undefined }),
        (lead, word, [open, close], separator, rest, later) => {
          const reply = `${lead}${open}${word.text}${close}${separator}${rest}${later ? ` ${later.text}` : ''}`;
          expect(parseVerdict(reply)).toBe(word.verdict === 'PASS');
        }
      ),
      RUNS
    );
  });

  it('判定不在開頭時，出現任何 FAIL 就是 FAIL，只有 PASS 才是 PASS', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('判定：', '結論是 ', '條件 1 ', 'Overall: ', '看起來'),
        fc.array(fc.tuple(verdictWord, emphasis, filler), { minLength: 1, maxLength: 4 }),
        (lead, words) => {
          const reply =
            lead +
            words.map(([w, [open, close], rest]) => `${open}${w.text}${close} ${rest}`).join(' ');
          const anyFail = words.some(([w]) => w.verdict === 'FAIL');
          expect(parseVerdict(reply)).toBe(!anyFail);
        }
      ),
      RUNS
    );
  });

  it('沒有完整的 PASS／FAIL 字樣就是 judge error', () => {
    fc.assert(
      fc.property(filler, (reply) => {
        expect(() => parseVerdict(reply)).toThrow();
      }),
      RUNS
    );
  });
});
