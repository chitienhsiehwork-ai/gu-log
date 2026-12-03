/**
 * 屬性測試：kaomoji 不斷行（src/plugins/remark-kaomoji-nowrap.mjs）與文章 emoji 檢查
 * （scripts/lib/emoji-sequences.mjs）。
 *
 * 對應修過的 bug：
 * - f3527a79 prod 上 w(ﾟДﾟ)w 從中間斷行：偵測漏了 ﾟ／Д，保護只管空格和手臂
 * - 7ae8c401、bdb19808 emoji 檢查和 kaomoji 範圍：kaomoji 裡的愛心可以放行，
 *   但 kaomoji 殼裡塞真的 emoji 要擋
 *
 * 規則：
 * 1. 處理過的 kaomoji 裡面沒有任何斷行機會；拿掉插入的 Word Joiner、NBSP 換回空格，
 *    就是原文（只加不改）。再處理一次不會再變。
 * 2. 一般的括號說明（中文、英文、數字、inline code）原封不動。
 * 3. 文字裡隨便插一個真的 emoji，檢查一定抓得到；kaomoji 裡的 ♥ 不算。
 *
 * 已知取捨（不測）：
 * - 片假名中點 `・` 在偵測字元裡，所以（史蒂夫・賈伯斯）這種括號會被當成 kaomoji 加上
 *   不斷行。目前文章裡只有 (・_・) 這種真的 kaomoji 靠 `・` 被認出來。
 * - 全 ASCII 或只多一個希臘字母的臉（(^_^)、(^ε^)、(^ ^)）不會被偵測。前兩種裡面沒有斷行
 *   機會所以沒差；(^ ^) 會在空格斷開。目前文章裡沒有這種臉。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  findKaomojiSpans,
  hasBreakOpportunity,
  protectKaomoji,
} from '../../src/plugins/remark-kaomoji-nowrap.mjs';
import { findEmojiSequences } from '../../scripts/lib/emoji-sequences.mjs';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 500) };
const WJ = '⁠';
const NBSP = ' ';

const ARMS = ['', '', 'ヽ', 'ﾉ', '╯', '╰', '٩', '۶', 'w', 'ノ', '┐', '┌', '*:･ﾟ✧'];
// 眼睛都取自偵測器認得的字元；全 ASCII 的臉（(^_^)）刻意不偵測，見檔頭說明。
const EYES = ['ﾟ', '°', '◕', '´', '・', 'ಠ', '≧', '≦', '⊙', '￣', '╥'];
const MOUTHS = ['Д', 'ω', '▽', '∀', '‿', '□', 'ヮ', '﹏', 'ᴗ', '_', ' '];
const kaomoji = fc
  .tuple(
    fc.constantFrom(...ARMS),
    fc.constantFrom('(', '（'),
    fc.constantFrom(...EYES),
    fc.constantFrom(...MOUTHS),
    fc.constantFrom(...EYES),
    fc.constantFrom(')', '）'),
    fc.constantFrom(...ARMS)
  )
  .map(([l, open, e1, m, e2, close, r]) => `${l}${open}${e1}${m}${e2}${close}${r}`);

const prose = fc
  .array(fc.constantFrom('Mogu 說', '這招很好用', 'OK', '，', '。', ' ', 'a', '中文', '\n'), {
    maxLength: 5,
  })
  .map((parts) => parts.join(''));

const parenthetical = fc
  .array(
    fc.constantFrom(
      '三人',
      '見下方',
      'see note',
      '2026-11-29',
      '`Cmd+D`',
      'A/B',
      '約 3 成',
      'v1.2',
      'GP-1'
    ),
    { minLength: 1, maxLength: 3 }
  )
  .chain((parts) =>
    fc
      .constantFrom('（', '(')
      .map((open) => `${open}${parts.join('，')}${open === '（' ? '）' : ')'}`)
  );

describe('kaomoji 不斷行的屬性', () => {
  it('處理過的 kaomoji 沒有斷行機會，而且只加 Word Joiner、不改內容', () => {
    fc.assert(
      fc.property(prose, kaomoji, prose, (before, face, after) => {
        const text = `${before} ${face} ${after}`;
        const out = protectKaomoji(text);
        expect(out.replaceAll(WJ, '').replaceAll(NBSP, ' ')).toBe(text);
        expect(protectKaomoji(out)).toBe(out);
        const protectedFace = protectKaomoji(face);
        expect(hasBreakOpportunity(protectedFace)).toBe(false);
        expect(findKaomojiSpans(text).length).toBeGreaterThan(0);
      }),
      RUNS
    );
  });

  it('一般的括號說明原封不動', () => {
    fc.assert(
      fc.property(prose, parenthetical, prose, (before, paren, after) => {
        const text = `${before}${paren}${after}`;
        expect(protectKaomoji(text)).toBe(text);
      }),
      RUNS
    );
  });
});

describe('文章 emoji 檢查的屬性', () => {
  const emoji = fc.constantFrom('🚀', '🎉', '👨‍💻', '👍🏽', '🇹🇼', '😀', '#️⃣', '❤️');

  it('文字裡插一個真的 emoji 一定抓得到，kaomoji 本身不算', () => {
    fc.assert(
      fc.property(prose, kaomoji, prose, emoji, fc.nat(), (before, face, after, e, at) => {
        const text = `${before} ${face} ${after}`;
        expect(findEmojiSequences(text)).toEqual([]);
        const index = at % (text.length + 1);
        // 不要把 emoji 插進 kaomoji 中間的代理對或組合序列裡：插在字元邊界上。
        const chars = Array.from(text);
        const cut = Math.min(chars.length, index);
        const withEmoji = [...chars.slice(0, cut), e, ...chars.slice(cut)].join('');
        expect(findEmojiSequences(withEmoji).map((m) => m.emoji)).toContain(e);
      }),
      RUNS
    );
  });

  it('愛心只有在 kaomoji 裡面才放行', () => {
    fc.assert(
      fc.property(prose, fc.constantFrom('♥', '♡', '❤'), (before, heart) => {
        expect(findEmojiSequences(`${before} (${heart}ω${heart})`)).toEqual([]);
        expect(findEmojiSequences(`${before} ${heart} `).map((m) => m.emoji)).toContain(heart);
      }),
      RUNS
    );
  });
});
