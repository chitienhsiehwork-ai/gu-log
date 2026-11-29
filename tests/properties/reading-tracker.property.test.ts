/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * 屬性測試：已讀紀錄（src/lib/reading-tracker.ts）。
 *
 * 對應修過的 bug：
 * - c248aa74 讀過紀錄壞一筆就整包清空，下一次標記已讀把讀者整份紀錄覆寫掉
 * - bca62030 slug 叫 `__proto__` 之類的名字時污染物件原型
 *
 * 做法：
 * 1. 隨機產生合法紀錄，再隨機插進各種壞掉的資料，解析後合法的一筆都不能少。
 * 2. 解析是冪等的：解析結果存回去再解析，內容不變。
 * 3. 對一串隨機操作（標已讀、標未讀、切換）跑一個最簡單的模型（一個 Map），
 *    每一步都比對已讀清單和每篇的狀態；slug 會刻意混進 `__proto__`、`constructor`。
 */
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';

class MemStorage {
  private store = new Map<string, string>();
  getItem(k: string) {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.store.set(k, v);
  }
  removeItem(k: string) {
    this.store.delete(k);
  }
  clear() {
    this.store.clear();
  }
}

(globalThis as any).localStorage = new MemStorage();

let tracker: typeof import('../../src/lib/reading-tracker');
beforeAll(async () => {
  tracker = await import('../../src/lib/reading-tracker');
});

const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 200) };

const PROTOTYPE_NAMES = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'];
const slug = fc.oneof(
  fc.constantFrom('mp-1-a', 'gp-2-b', 'sd-3-c', 'lv-4-d', ...PROTOTYPE_NAMES),
  fc.stringMatching(/^[a-z0-9-]{1,10}$/)
);
const isoTime = fc
  .date({ min: new Date('2024-01-01'), max: new Date('2027-01-01'), noInvalidDate: true })
  .map((d) => d.toISOString());
const revision = fc.oneof(fc.constant(null), fc.stringMatching(/^[0-9a-f]{4}$/));
const method = fc.constantFrom('manual_mark_read', 'legacy_import', 'active_scroll_end');

const validRecord = fc.record({
  slug,
  method,
  readAt: isoTime,
  lastReadAt: isoTime,
  readRevision: revision,
  revisionState: fc.constantFrom('current', 'stale', 'unknown'),
});

// 壞掉的紀錄：型別不對、缺 slug、欄位亂填。
const junkRecord = fc.oneof(
  fc.constantFrom(null, 0, 'mp-1', [], true),
  fc.record({ slug: fc.constantFrom('', 42, null) }),
  fc.record({ method: fc.string() }),
  fc.record({ slug, method: fc.string(), readAt: fc.string(), readRevision: fc.integer() })
);

describe('已讀紀錄解析', () => {
  it('壞掉的紀錄不會連累合法的紀錄，slugs 裡列的文章也都留著', () => {
    fc.assert(
      fc.property(
        fc.array(validRecord, { maxLength: 8 }),
        fc.array(fc.tuple(junkRecord, fc.nat()), { maxLength: 6 }),
        fc.array(slug, { maxLength: 5 }),
        (valid, junk, extraSlugs) => {
          const records: unknown[] = [...valid];
          for (const [bad, at] of junk) records.splice(at % (records.length + 1), 0, bad);
          const parsed = tracker.parseReadStore({
            version: 2,
            slugs: extraSlugs,
            records,
            lastUpdated: '2026-01-01T00:00:00.000Z',
          });
          expect(parsed?.version).toBe(2);
          const kept = new Set(parsed!.slugs);
          for (const record of valid) expect(kept.has(record.slug)).toBe(true);
          for (const s of extraSlugs) expect(kept.has(s)).toBe(true);
          // 每一筆 record 都對到 slugs，而且不重複。
          const recordSlugs = (parsed as any).records.map((r: any) => r.slug);
          expect(new Set(recordSlugs).size).toBe(recordSlugs.length);
          expect([...kept].sort()).toEqual([...recordSlugs].sort());
        }
      ),
      RUNS
    );
  });

  it('解析結果存回去再解析，內容不變', () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(validRecord, junkRecord), { maxLength: 8 }),
        fc.array(slug, { maxLength: 4 }),
        (records, slugs) => {
          const once = tracker.parseReadStore({
            version: 2,
            slugs,
            records,
            lastUpdated: '2026-01-01T00:00:00.000Z',
          });
          const twice = tracker.parseReadStore(JSON.parse(JSON.stringify(once)));
          expect(twice).toEqual(once);
        }
      ),
      RUNS
    );
  });
});

type Op =
  | { kind: 'read'; slug: string; revision: string | null; method: string }
  | { kind: 'unread'; slug: string }
  | { kind: 'toggle'; slug: string; revision: string | null };

const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('read' as const), slug, revision, method }),
  fc.record({ kind: fc.constant('unread' as const), slug }),
  fc.record({ kind: fc.constant('toggle' as const), slug, revision })
);

function expectedState(readRevision: string | null | undefined, current: string | null) {
  if (readRevision === undefined) return 'unread';
  if (!readRevision || !current) return 'unknown';
  return readRevision === current ? 'current' : 'stale';
}

describe('已讀紀錄的操作跟簡單模型一致', () => {
  it('一連串標已讀／未讀／切換之後，清單與每篇狀態都對', () => {
    fc.assert(
      fc.property(
        fc.array(op, { minLength: 1, maxLength: 20 }),
        fc.dictionary(slug, revision, { maxKeys: 6, noNullPrototype: false }),
        (ops, currentRevisions) => {
          (globalThis as any).localStorage.clear();
          const model = new Map<string, string | null>();
          for (const step of ops) {
            if (step.kind === 'read') {
              tracker.markAsRead(step.slug, step.method as any, step.revision);
              model.set(step.slug, step.revision || null);
            } else if (step.kind === 'unread') {
              tracker.markAsUnread(step.slug);
              model.delete(step.slug);
            } else if (model.has(step.slug)) {
              tracker.toggleRead(step.slug, step.revision);
              model.delete(step.slug);
            } else {
              tracker.toggleRead(step.slug, step.revision);
              model.set(step.slug, step.revision || null);
            }
          }
          expect(new Set(tracker.getReadSlugs())).toEqual(new Set(model.keys()));
          for (const s of new Set([...model.keys(), ...PROTOTYPE_NAMES])) {
            const current = Object.hasOwn(currentRevisions, s) ? currentRevisions[s] : null;
            expect(tracker.getReadState(s, current)).toBe(expectedState(model.get(s), current));
            expect(tracker.isRead(s)).toBe(model.has(s));
          }
          // 統計用的版本對照表只看自己有的 key，原型上的 constructor 之類不算。
          const stats = tracker.getStats(currentRevisions);
          for (const record of stats.records) {
            const current = Object.hasOwn(currentRevisions, record.slug)
              ? currentRevisions[record.slug]
              : null;
            expect(record.revisionState).toBe(expectedState(model.get(record.slug), current));
          }
          expect(Object.prototype).not.toHaveProperty('slug');
        }
      ),
      RUNS
    );
  });
});
