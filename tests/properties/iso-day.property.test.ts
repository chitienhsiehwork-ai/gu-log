/**
 * 屬性測試：YYYY-MM-DD 日期解析（scripts/lib/iso-day.mjs）。
 *
 * 對應修過的 bug：6805cb54。quarantine 到期日寫成 `2026-02-30` 這種不存在的日期時，
 * Date.parse 會默默滾到 3 月，過期檢查就算錯。
 *
 * 規則：每一個真實存在的日期都接受、而且換算回來還是同一天；每一個不存在的
 * 日期（2 月 30 日、13 月、非閏年的 2/29…）都拒絕。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { parseIsoDay } from '../../scripts/lib/iso-day.mjs';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 1000) };

const pad = (n: number, width: number) => String(n).padStart(width, '0');

function daysInMonth(year: number, month: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

describe('parseIsoDay 的屬性', () => {
  it('真實存在的日期都接受，而且換算回來是同一天', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1970, max: 2400 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        (year, month, rawDay) => {
          const day = ((rawDay - 1) % daysInMonth(year, month)) + 1;
          const text = `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
          const timestamp = parseIsoDay(text, 'date');
          expect(new Date(timestamp).toISOString().slice(0, 10)).toBe(text);
        }
      ),
      RUNS
    );
  });

  it('不存在的日期一律拒絕', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1970, max: 2400 }),
        fc.integer({ min: 0, max: 99 }),
        fc.integer({ min: 0, max: 99 }),
        (year, month, day) => {
          fc.pre(month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month));
          const text = `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
          expect(() => parseIsoDay(text, 'date')).toThrow();
        }
      ),
      RUNS
    );
  });
});
