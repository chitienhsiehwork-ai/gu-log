/**
 * 屬性測試：文章票號計數器的 git merge driver（scripts/merge-article-counter.mjs）。
 *
 * 對應修過的 bug：
 * - 31dbad26 兩條 branch 各自配號後合併，計數器取了其中一邊，另一邊配出去的號碼會被重配
 * - af257c6a 一邊把計數器往回調（回滾）時，合併照樣吃下去，號碼會重複
 *
 * 規則（對任意 base／ours／theirs）：
 * 1. 只要沒有一邊比 base 小，合併結果的 next = max(ours, theirs)，不會比任何一邊小。
 * 2. 有一邊比 base 小（回滾）就丟錯，不會默默合併。
 * 3. 交換 ours 和 theirs，結果一樣（要嘛一樣的結果，要嘛兩邊都丟錯）。
 * 4. 兩邊一樣時，合併結果就是那一份。
 *
 * max 有交換律、結合律、冪等律，而且結果 ≥ 兩邊，所以不管 branch 用什麼順序合併，
 * 計數器都不會倒退。但計數器不倒退不代表編號不重複，見最後一條。
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { mergeArticleCounter } from '../../scripts/merge-article-counter.mjs';

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 500) };
const PREFIXES = ['GP', 'MP', 'SD', 'Lv'] as const;

type Counter = Record<(typeof PREFIXES)[number], { next: number; label?: string }>;

const counter = (min: Partial<Record<string, number>> = {}) =>
  fc
    .tuple(
      ...PREFIXES.map((prefix) =>
        fc.record(
          {
            next: fc.integer({ min: min[prefix] ?? 0, max: 2_000 }),
            label: fc.constantFrom('Gu-log Picks', 'Mogu Picks', 'Level-Up'),
          },
          { requiredKeys: ['next'] }
        )
      )
    )
    .map((entries) => Object.fromEntries(PREFIXES.map((p, i) => [p, entries[i]])) as Counter);

// base 之後兩邊都只會往上加號（正常情況）。
const forward = counter().chain((base) => {
  const grow = () =>
    fc
      .tuple(...PREFIXES.map(() => fc.integer({ min: 0, max: 50 })))
      .map(
        (deltas) =>
          Object.fromEntries(
            PREFIXES.map((p, i) => [p, { ...base[p], next: base[p].next + deltas[i] }])
          ) as Counter
      );
  return fc.tuple(fc.constant(base), grow(), grow());
});

function attempt(base: Counter, ours: Counter, theirs: Counter) {
  try {
    return { ok: true as const, value: mergeArticleCounter(base, ours, theirs) };
  } catch (error) {
    return { ok: false as const, error: String(error) };
  }
}

describe('文章計數器合併的屬性', () => {
  it('兩邊都往前加號時，合併結果是兩邊的最大值', () => {
    fc.assert(
      fc.property(forward, ([base, ours, theirs]) => {
        const merged = mergeArticleCounter(base, ours, theirs) as Counter;
        for (const p of PREFIXES) {
          expect(merged[p].next).toBe(Math.max(ours[p].next, theirs[p].next));
          expect(merged[p].next).toBeGreaterThanOrEqual(base[p].next);
        }
      }),
      RUNS
    );
  });

  it('有一邊比 base 小（回滾）就丟錯', () => {
    fc.assert(
      fc.property(
        forward,
        fc.constantFrom(...PREFIXES),
        fc.integer({ min: 1, max: 20 }),
        fc.boolean(),
        ([base, ours, theirs], prefix, drop, rollOurs) => {
          fc.pre(base[prefix].next >= drop);
          const rolled = { ...(rollOurs ? ours : theirs) };
          rolled[prefix] = { ...rolled[prefix], next: base[prefix].next - drop };
          const result = rollOurs ? attempt(base, rolled, theirs) : attempt(base, ours, rolled);
          expect(result.ok).toBe(false);
        }
      ),
      RUNS
    );
  });

  it('交換 ours 和 theirs 結果一樣；兩邊相同時結果就是那一份', () => {
    fc.assert(
      fc.property(counter(), counter(), counter(), (base, ours, theirs) => {
        const ab = attempt(base, ours, theirs);
        const ba = attempt(base, theirs, ours);
        expect(ab.ok).toBe(ba.ok);
        if (ab.ok && ba.ok) expect(ab.value).toEqual(ba.value);
        const same = attempt(base, ours, ours);
        if (same.ok) expect(same.value).toEqual(ours);
      }),
      RUNS
    );
  });

  it('反例：計數器合得乾淨，不代表編號不重複', () => {
    // 兩條 branch 從同一個 base（MP.next = N）各自配號，兩邊都拿到 MP-N、都把 next 改成 N+1。
    // merge driver 照規則給 N+1，沒有衝突，但 repo 裡現在有兩篇 MP-N。
    // 真正擋重複的是 validate-posts 的 Rule 13（CI 在 main push 也會跑），不是計數器本身。
    const side = (mp: number) =>
      Object.fromEntries(PREFIXES.map((p) => [p, { next: p === 'MP' ? mp : 326 }])) as Counter;
    const merged = mergeArticleCounter(side(326), side(327), side(327)) as Counter;
    expect(merged.MP.next).toBe(327);
  });
});
