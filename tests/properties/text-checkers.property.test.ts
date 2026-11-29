/**
 * 屬性測試：掃文章文字的兩個 checker。
 *
 * 1. 退役品牌名（scripts/check-brand-taxonomy.mjs）
 *    對應 ece9950c：泛型票號 `SP-N`／`CP-N` 沒被擋。規則：舊票號（SP／CP 加數字、N、
 *    PENDING，大寫或小寫 slug）不管前後接什麼標點都抓得到；新票號 GP／MP／SD／Lv、
 *    以及剛好含 SP 的別的字（ASP-1、CSP-2）都不算。
 *
 * 2. 代名詞檢查（scripts/check-pronoun-clarity.mjs）
 *    對應 ebd3e4d5：「迷你」裡的「你」被當成代名詞擋 commit。規則：在句子裡隨便插
 *    「迷你」「自我」不會多出違規；句子裡真的有「你」「我」就一定抓得到。
 *    這條找到一個新漏洞：「來自我們」裡的「自我」被整段遮掉，真的「我們」就漏抓了。
 *    還沒修（「自我」本身就有歧義，要改得連「來自我的」「出自我手」一起想），
 *    先用 it.fails 記下來：哪天修好，這條會轉紅提醒把 .fails 拿掉。
 */
import fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { scanText } from '../../scripts/check-brand-taxonomy.mjs';
import { findViolations } from '../../scripts/check-pronoun-clarity.mjs';
import { useTestTempDirectories } from '../helpers/temp-directories';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 300) };

const around = fc.constantFrom(
  '',
  ' ',
  '（',
  '）',
  '「',
  '」',
  '(',
  ')',
  '"',
  "'",
  '/',
  '.',
  '，',
  '\n',
  '-'
);
const plain = fc
  .array(fc.constantFrom('這篇', '延伸閱讀', 'Mogu', '文章', ' ', '，', 'and', '2026'), {
    maxLength: 4,
  })
  .map((parts) => parts.join(''));

describe('退役品牌名的屬性', () => {
  it('舊票號不管前後接什麼都抓得到', () => {
    const retired = fc.oneof(
      fc
        .tuple(
          fc.constantFrom('SP', 'CP'),
          fc.oneof(fc.nat(999).map(String), fc.constantFrom('N', 'PENDING'))
        )
        .map(([p, n]) => `${p}-${n}`),
      fc
        .tuple(
          fc.constantFrom('sp', 'cp'),
          fc.oneof(fc.nat(999).map(String), fc.constant('pending'))
        )
        .map(([p, n]) => `${p}-${n}`)
    );
    fc.assert(
      fc.property(plain, around, retired, around, plain, (a, l, token, r, b) => {
        // 小寫 slug 是網址或檔名，後面只認路徑、引號、空白邊界（`sp-12-foo`、`sp-12/`）。
        const next = `${r}${b}`[0];
        fc.pre(!/^[a-z]/.test(token) || next === undefined || /[-./"')\s]/.test(next));
        // 直接黏在英數字上（`andSP-1`）跟 `ASP-1` 是同一種情況，本來就不算。
        fc.pre(!(l === '' && /\w$/.test(a)) && !(r === '' && /^\w/.test(b)));
        const hits = scanText(`${a}${l}${token}${r}${b}`).map((h) => h.token);
        expect(hits).toContain(token);
      }),
      RUNS
    );
  });

  it('新票號和剛好含 SP 的別的字都不算', () => {
    const fine = fc.oneof(
      fc
        .tuple(fc.constantFrom('GP', 'MP', 'SD', 'Lv', 'gp', 'mp', 'sd', 'lv'), fc.nat(999))
        .map(([p, n]) => `${p}-${n}`),
      fc
        .tuple(fc.constantFrom('ASP', 'CSP', 'GSP', 'RSP', 'SPA', 'CPU'), fc.nat(99))
        .map(([p, n]) => `${p}-${n}`)
    );
    fc.assert(
      fc.property(plain, around, fine, around, plain, (a, l, token, r, b) => {
        expect(scanText(`${a}${l}${token}${r}${b}`)).toEqual([]);
      }),
      RUNS
    );
  });
});

describe('代名詞檢查的屬性', () => {
  const makeTempDir = useTestTempDirectories({ cleanup: 'afterAll' });
  const neutral = fc.constantFrom(
    '這台',
    '主機',
    '介紹',
    '很好用',
    '，',
    '。',
    '工程師',
    '來自',
    '台灣'
  );

  function violationsFor(line: string) {
    const file = join(makeTempDir('gu-log-pronoun-property-'), 'mp-999-property.mdx');
    writeFileSync(file, `---\ntitle: "t"\nlang: "zh-tw"\n---\n\n${line}\n`);
    return findViolations(file);
  }

  it('插進「迷你」「自我」不會多出違規', () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(neutral, fc.constantFrom('迷你', '自我')), {
          minLength: 1,
          maxLength: 8,
        }),
        (parts) => {
          // 「來自」接「我」會拼出「來自我」：那是真的代名詞，不屬於這條。
          fc.pre(!parts.join('').includes('自我們') && !parts.join('').includes('來自我'));
          expect(violationsFor(parts.join(''))).toEqual([]);
        }
      ),
      RUNS
    );
  });

  const realPronounLine = fc
    .tuple(
      fc.array(fc.oneof(neutral, fc.constantFrom('迷你', '自我')), { maxLength: 4 }),
      fc.constantFrom('你', '我', '我們', '你們'),
      fc.array(neutral, { maxLength: 4 })
    )
    .map(([before, pronoun, after]) => `${before.join('')}${pronoun}${after.join('')}`);

  it.fails('句子裡真的有「你」「我」就一定抓得到（已知漏洞：來自我們）', () => {
    fc.assert(
      fc.property(realPronounLine, (line) => {
        expect(violationsFor(line)).toHaveLength(1);
      }),
      { ...RUNS, examples: [['這些建議來自我們的經驗']] }
    );
  });
});
