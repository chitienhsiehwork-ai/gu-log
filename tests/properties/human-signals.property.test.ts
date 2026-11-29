/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * 屬性測試：讀者訊號（src/lib/human-signals.ts）與同步（src/lib/human-signal-sync.ts）。
 *
 * 對應修過的 bug：
 * - 89c322d7 後端回了不在本機的 id 時，同步迴圈無限 POST；批次只按筆數切，
 *   序列化後可能超過 keepalive 的 64 KB 上限
 * - c97b05af 已同步的「中途離開」事件更新時沿用舊 eventId，後端以 eventId 去重、
 *   保留第一筆，更新的指標永遠送不上去；沿用 sync_failed 的 id 還會讓被拒收的事件復活
 *
 * 做法：用一個假後端（以 eventId 去重、保留第一筆，隨機收下／拒收／裝沒看到，
 * 還會回一些本機沒有的 id）跑隨機的「記錄、更新、同步」序列，檢查：
 * 1. 同步一定會停，POST 次數不超過待送事件數 + 1。
 * 2. 每一批不超過 50 筆，序列化後不超過 60,000 bytes（單筆本身就超過的除外）。
 * 3. 被拒收的事件永遠不會再送。
 * 4. 後端最後全部收下時，每篇文章「中途離開」的最新指標一定送得上去。
 */
import fc from 'fast-check';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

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

const API = 'https://api.example.test';
const RUNS = { numRuns: Number(process.env.FC_NUM_RUNS ?? 100) };
const MAX_POSTS = 1_000;

let signals: typeof import('../../src/lib/human-signals');
let sync: typeof import('../../src/lib/human-signal-sync');
beforeAll(async () => {
  signals = await import('../../src/lib/human-signals');
  sync = await import('../../src/lib/human-signal-sync');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function snapshot(post: number, pathPadding: number) {
  return {
    postId: `mp-${post}.mdx`,
    lang: 'zh-tw' as const,
    // 拉長 pathname 讓事件變大，才碰得到按位元組切批次的邊界。
    pathname: `/posts/mp-${post}/${'x'.repeat(pathPadding)}`,
    postVersion: 1,
    readerRevision: `rev${post}`,
  };
}

type Decision = 'accept' | 'reject' | 'ignore';

// 假後端：以 eventId 去重、保留第一筆；決策照隨機序列輪流取。
function fakeBackend(decisions: Decision[], junkIds: string[]) {
  const stored = new Map<string, any>();
  const rejected = new Set<string>();
  const bodies: string[] = [];
  const resentAfterReject: string[] = [];
  let cursor = 0;
  let acceptAll = false;
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    // 舊版遇到本機沒有的 id 會無限 POST；設個上限讓它變成測試失敗，而不是卡住。
    if (bodies.length >= MAX_POSTS) throw new Error('too many POSTs');
    const body = String(init.body);
    bodies.push(body);
    const { events } = JSON.parse(body) as { events: any[] };
    for (const event of events)
      if (rejected.has(event.eventId)) resentAfterReject.push(event.eventId);
    const accepted: string[] = [...junkIds];
    const rejectedNow: { eventId: string }[] = junkIds.map((eventId) => ({ eventId }));
    for (const event of events) {
      const decision = acceptAll ? 'accept' : decisions[cursor++ % decisions.length];
      if (decision === 'accept') {
        if (!stored.has(event.eventId)) stored.set(event.eventId, event);
        accepted.push(event.eventId);
      } else if (decision === 'reject') {
        rejected.add(event.eventId);
        rejectedNow.push({ eventId: event.eventId });
      }
    }
    return new Response(JSON.stringify({ accepted, rejected: rejectedNow }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return {
    fetchMock,
    stored,
    rejected,
    bodies,
    resentAfterReject,
    acceptEverything() {
      acceptAll = true;
    },
  };
}

type Step =
  | { kind: 'abandon'; post: number; activeReadMs: number; padding: number }
  | { kind: 'comment'; post: number; padding: number }
  | { kind: 'sync' };

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant('abandon' as const),
      post: fc.integer({ min: 1, max: 3 }),
      activeReadMs: fc.integer({ min: 1, max: 600_000 }),
      padding: fc.constantFrom(0, 10, 2_000),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('comment' as const),
      post: fc.integer({ min: 1, max: 3 }),
      padding: fc.constantFrom(0, 10, 2_000),
    }),
  },
  { weight: 2, arbitrary: fc.constant({ kind: 'sync' as const }) }
);

describe('讀者訊號同步的屬性', () => {
  it('同步一定會停，批次大小有上限，被拒收的不再送，最新的中途離開指標送得上去', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(step, { minLength: 1, maxLength: 25 }),
        fc.array(fc.constantFrom<Decision>('accept', 'reject', 'ignore'), {
          minLength: 1,
          maxLength: 8,
        }),
        fc.array(fc.constantFrom('ghost-1', 'ghost-2'), { maxLength: 2 }),
        async (steps, decisions, junkIds) => {
          (globalThis as any).localStorage.clear();
          localStorage.setItem('gu-log-jwt', 'jwt-token');
          const backend = fakeBackend(decisions, junkIds);
          vi.stubGlobal('fetch', backend.fetchMock);
          const latestAbandon = new Map<string, number>();

          const runSync = async () => {
            const pendingBefore = signals.getPendingHumanSignalEvents().length;
            const postsBefore = backend.fetchMock.mock.calls.length;
            await sync.syncPendingHumanSignals(API);
            const posts = backend.fetchMock.mock.calls.length - postsBefore;
            expect(posts).toBeLessThanOrEqual(pendingBefore + 1);
          };

          for (const s of steps) {
            if (s.kind === 'abandon') {
              signals.recordReadAbandonCandidate(snapshot(s.post, s.padding), {
                activeReadMs: s.activeReadMs,
                maxScrollPercent: 40,
              });
              const snap = snapshot(s.post, s.padding);
              latestAbandon.set(`${snap.postId}|${snap.pathname}`, s.activeReadMs);
            } else if (s.kind === 'comment') {
              signals.recordFeedbackComment(snapshot(s.post, s.padding), {
                source: 'first_party',
                commentText: '讚'.repeat(280),
              });
            } else {
              await runSync();
            }
          }

          // 每一批：最多 50 筆；超過 60,000 bytes 的只能是單筆本身就太大。
          const encoder = new TextEncoder();
          for (const body of backend.bodies) {
            const { events } = JSON.parse(body);
            expect(events.length).toBeLessThanOrEqual(sync.HUMAN_SIGNAL_SYNC_BATCH_SIZE);
            if (events.length > 1) {
              expect(encoder.encode(body).length).toBeLessThanOrEqual(
                sync.HUMAN_SIGNAL_SYNC_MAX_BATCH_BYTES
              );
            }
          }

          // 被拒收的事件不會再出現在待送清單，也不會再被送出去。
          const pendingIds = new Set(signals.getPendingHumanSignalEvents().map((e) => e.eventId));
          for (const id of backend.rejected) expect(pendingIds.has(id)).toBe(false);
          expect(backend.resentAfterReject).toEqual([]);

          // 後端最後全部收下：沒有事件還卡在待送；每篇文章本機留著的是最新的中途離開指標，
          // 而且只要是已同步，後端那份（以第一筆為準）就是這個最新值。
          backend.acceptEverything();
          await runSync();
          expect(signals.getPendingHumanSignalEvents()).toEqual([]);
          const local = signals
            .getHumanSignalEvents()
            .filter((e) => e.kind === 'read_abandon_candidate') as any[];
          for (const [key, activeReadMs] of latestAbandon) {
            const event = local.find((e) => `${e.postId}|${e.pathname}` === key);
            expect(event?.activeReadMs).toBe(activeReadMs);
            if (event.syncStatus === 'synced') {
              expect(backend.stored.get(event.eventId)?.activeReadMs).toBe(activeReadMs);
            }
          }
        }
      ),
      RUNS
    );
  });
});
