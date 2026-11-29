/**
 * 屬性測試：model id 轉顯示名稱（scripts/detect-model.mjs 的 formatModelName）。
 * frontmatter 的 translatedBy.model 等欄位記的就是這個名字，記錯就是記錯 model。
 *
 * 對應修過的 bug：
 * - 133ef3c2 claude-fable-5-2 被部分比對成「Fable 5」
 * - 8a6a7b46、841aa665 新 model 沒有對映，顯示成原始 id 或錯的名字（只守住一半：
 *   沒列的 id 至少不會被記成別的 model）
 *
 * 規則：
 * 1. 表上每個 id，加不加 provider 前綴、日期後綴、`[1m]` 這類標記，都顯示成表上的名字。
 * 2. 表上沒有的「小版本」（例如 claude-sonnet-5-5、claude-opus-4-9），不能被顯示成
 *    它的大版本（Sonnet 5、Opus 4）。寧可顯示原始 id，也不能記成另一個 model。
 * 3. 浮動 alias `opus`（可帶 provider 前綴）一律記成 OPUS_ALIAS_CURRENT 的名字。
 *
 * 寫這組測試時新找到的：claude-sonnet-5-5 被顯示成「Sonnet 5」；帶日期的
 * claude-fable-5-20261101 被顯示成「Fable 5.2」（子字串比對吃到 `5-2`）。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MODEL_MAP, OPUS_ALIAS_CURRENT, formatModelName } from '../../scripts/detect-model.mjs';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 500) };
const NAMES: Record<string, string> = MODEL_MAP;
const KEYS = Object.keys(NAMES);

const prefix = fc.constantFrom('', 'anthropic/', 'openai/', 'google/');
const suffix = fc.constantFrom('', '-20261101', '[1m]', '-latest');

describe('formatModelName 的屬性', () => {
  it('表上每個 id，不管加什麼前後綴，都顯示成表上的名字', () => {
    fc.assert(
      fc.property(fc.constantFrom(...KEYS), prefix, suffix, (key, pre, post) => {
        expect(formatModelName(`${pre}${key}${post}`)).toBe(NAMES[key]);
      }),
      RUNS
    );
  });

  it('表上沒有的小版本，不會被顯示成它的大版本', () => {
    const unknownPointRelease = fc
      .tuple(
        fc.constantFrom(...KEYS.filter((k) => /-\d+$/.test(k))),
        fc.integer({ min: 1, max: 9 })
      )
      .map(([key, minor]) => ({ key, id: `${key}-${minor}` }))
      .filter(({ id }) => !KEYS.includes(id));
    fc.assert(
      fc.property(unknownPointRelease, prefix, ({ key, id }, pre) => {
        expect(formatModelName(`${pre}${id}`)).not.toBe(NAMES[key]);
      }),
      RUNS
    );
  });

  it('浮動 alias `opus` 一律記成目前對應的具體版本，不會原樣留下 opus', () => {
    fc.assert(
      fc.property(prefix, (pre) => {
        const name = formatModelName(`${pre}opus`);
        expect(name).toBe(NAMES[OPUS_ALIAS_CURRENT]);
        expect(name.toLowerCase()).not.toBe('opus');
      }),
      RUNS
    );
  });
});
