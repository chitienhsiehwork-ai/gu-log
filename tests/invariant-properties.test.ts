/**
 * 程式碼層級的不變量：用大量亂數輸入驗證「不管輸入長怎樣都該成立」的規則。
 * 語料層級（真實文章）的不變量在 tests/content-invariants.test.ts。
 *
 * 每條 describe 開頭寫的是規則本身和為什麼成立（或在哪裡不成立），測試只是把它釘住。
 */
import { describe, expect, it } from 'vitest';
import { normalizeUrl } from '../scripts/dedup-gate.mjs';
import { mergeArticleCounter } from '../scripts/merge-article-counter.mjs';
import { slugifyGlossaryTerm } from '../src/lib/glossary-anchor.mjs';
import { getSeriesPosition } from '../src/utils/series-nav';
import { groupPostsByTag } from '../src/utils/tag-groups';
import { forAll, type Random } from './helpers/property';

const PREFIXES = ['GP', 'MP', 'SD', 'Lv'] as const;
type Counter = Record<(typeof PREFIXES)[number], { next: number; label: string }>;

function counter(next: (prefix: string) => number): Counter {
  return Object.fromEntries(
    PREFIXES.map((prefix) => [prefix, { next: next(prefix), label: `${prefix} label` }])
  ) as Counter;
}

// merge-article-counter.mjs 是純 JS，回傳型別推不出來；這裡補上形狀。
const merge = (base: Counter, ours: Counter, theirs: Counter) =>
  mergeArticleCounter(base, ours, theirs) as Counter;

describe('article-counter merge driver：next 合併是 max，形成 join-semilattice', () => {
  // 證明：mergeArticleCounter 對每個 prefix 回傳 max(ours.next, theirs.next)（兩邊都不得小於 base）。
  // max 有交換律、結合律、冪等律，而且結果 ≥ 兩邊，所以不管 branch 用什麼順序合併，計數器都不會倒退。
  const sides = (random: Random) => {
    const base = counter(() => random.int(0, 400));
    const bump = () => counter((prefix) => base[prefix as keyof Counter].next + random.int(0, 3));
    return { base, ours: bump(), theirs: bump() };
  };

  it('merged.next = max(ours, theirs)，而且 ≥ 兩邊', () => {
    forAll(sides, ({ base, ours, theirs }) => {
      const merged = merge(base, ours, theirs);
      for (const prefix of PREFIXES) {
        expect(merged[prefix].next).toBe(Math.max(ours[prefix].next, theirs[prefix].next));
      }
    });
  });

  it('交換律與冪等律', () => {
    forAll(sides, ({ base, ours, theirs }) => {
      expect(merge(base, ours, theirs)).toEqual(merge(base, theirs, ours));
      expect(merge(base, ours, ours)).toEqual(ours);
    });
  });

  it('反例：計數器合得乾淨，不代表編號不重複', () => {
    // 兩條 branch 從同一個 base（MP.next = N）各自配號，兩邊都拿到 MP-N、都把 next 改成 N+1。
    // merge driver 照規則給 N+1，沒有衝突，但 repo 裡現在有兩篇 MP-N。
    // 真正擋重複的是 validate-posts 的 Rule 13（CI 在 main push 也會跑），不是計數器本身。
    const base = counter(() => 326);
    const ours = counter((prefix) => (prefix === 'MP' ? 327 : 326));
    const theirs = counter((prefix) => (prefix === 'MP' ? 327 : 326));
    expect(merge(base, ours, theirs).MP.next).toBe(327);
  });
});

describe('normalizeUrl：同一個來源只有一種寫法', () => {
  // dedup gate 用字串相等比對 normalizeUrl 的結果，所以它必須（1）冪等：存起來的結果再正規化一次
  // 不會變；（2）跟參數順序無關。這兩條原本都有反例：`?q=a%26b` 會變成 `?q=a&b`，再跑一次變成
  // `?q=a&b=`；`?a=1&b=2` 和 `?b=2&a=1` 被當成兩個來源。
  const KEYS = ['a', 'b', 'id', 'q', 'v', 'utm_source', 'ref', 't'];
  const VALUES = ['1', 'x', 'a&b', 'a=b', 'hello world', '中文', '%', '+', ''];
  const url = (random: Random) => {
    const host = `${random.pick(['', 'www.', 'm.'])}${random.pick(['example.com', 'A.com'])}`;
    const path = random.pick(['', '/', '/x', '/x/', '/Blog/Post', '/中文/']);
    const params = random.array(0, 4, () => [random.pick(KEYS), random.pick(VALUES)]);
    const search = new URLSearchParams(params).toString();
    return `${random.pick(['http', 'https'])}://${host}${path}${search ? `?${search}` : ''}`;
  };

  it('冪等：normalizeUrl(normalizeUrl(x)) = normalizeUrl(x)', () => {
    forAll(url, (input) => {
      const once = normalizeUrl(input);
      expect(normalizeUrl(once)).toBe(once);
    });
  });

  it('不同 key 的參數順序不影響結果', () => {
    // 同一個 key 出現多次時，值的先後本身有意義（?v=1&v=2 ≠ ?v=2&v=1），所以只打亂不同 key 的順序。
    forAll(url, (input) => {
      const parsed = new URL(input);
      const byKeyDescending = [...parsed.searchParams].sort(([a], [b]) => b.localeCompare(a));
      parsed.search = new URLSearchParams(byKeyDescending).toString();
      expect(normalizeUrl(parsed.href)).toBe(normalizeUrl(input));
    });
  });

  it('同一支 YouTube 影片不管從哪個網域來都一樣', () => {
    const forms = (id: string) => [
      `https://youtu.be/${id}`,
      `https://www.youtube.com/watch?v=${id}&t=42`,
      `https://m.youtube.com/watch?v=${id}&t=42`,
      `https://youtube.com/shorts/${id}`,
    ];
    for (const id of ['dQw4w9WgXcQ', 'abc_DEF-123']) {
      expect(new Set(forms(id).map(normalizeUrl)).size).toBe(1);
    }
  });

  it('alias 只比整段路徑：/blog/auto-mode-v2 不會被併到 /blog/auto-mode', () => {
    const alias = 'https://anthropic.com/engineering/claude-code-auto-mode';
    expect(normalizeUrl('https://claude.com/blog/auto-mode')).toBe(alias);
    expect(normalizeUrl('https://www.claude.com/blog/auto-mode/')).toBe(alias);
    expect(normalizeUrl('https://claude.com/blog/auto-mode-v2')).not.toBe(alias);
  });
});

describe('getSeriesPosition：上一篇／下一篇是一條鏈', () => {
  // 證明：同一系列的所有成員拿到的是同一個排序後陣列（只取決於 posts 和 series.name），
  // 所以 B = next(A) ⇔ A = prev(B)，從第一篇一直按「下一篇」會剛好走過每一篇一次。
  // 前提是 id 唯一（檔名唯一），order 撞號也不會破壞對稱，只會讓順序取決於輸入順序。
  const posts = (random: Random) => {
    const ids = new Set<string>();
    return random.array(0, 12, () => {
      let id = `p${random.int(0, 999)}`;
      while (ids.has(id)) id += 'x';
      ids.add(id);
      const series = random.bool(0.8)
        ? { name: random.pick(['A', 'B', 'C']), order: random.int(1, 6) }
        : undefined;
      return { id, data: { series } };
    });
  };

  it('prev/next 對稱、index 正確、依 order 排序、整條鏈走完每篇一次', () => {
    forAll(posts, (list) => {
      for (const post of list) {
        const position = getSeriesPosition(list, post.id);
        if (!post.data.series) {
          expect(position).toBeNull();
          continue;
        }
        expect(position).not.toBeNull();
        const { posts: members, index, prev, next } = position!;
        expect(members[index].id).toBe(post.id);
        expect(members.every((m) => m.data.series?.name === post.data.series!.name)).toBe(true);
        const orders = members.map((m) => m.data.series!.order);
        expect(orders).toEqual([...orders].sort((a, b) => a - b));
        if (next) expect(getSeriesPosition(list, next.id)!.prev?.id).toBe(post.id);
        if (prev) expect(getSeriesPosition(list, prev.id)!.next?.id).toBe(post.id);

        const seen: string[] = [];
        let cursor: (typeof members)[number] | null = members[0];
        while (cursor && seen.length <= members.length) {
          seen.push(cursor.id);
          cursor = getSeriesPosition(list, cursor.id)!.next;
        }
        expect(seen).toEqual(members.map((m) => m.id));
      }
    });
  });
});

describe('groupPostsByTag：每篇文章在每個 tag 頁剛好出現一次', () => {
  const posts = (random: Random) =>
    random.array(0, 15, (r) => ({
      id: `p${r.int(0, 9999)}`,
      data: {
        originalDate: `2026-0${r.int(1, 9)}-1${r.int(0, 9)}`,
        translatedDate: r.bool() ? `2026-1${r.int(0, 1)}-2${r.int(0, 8)}` : undefined,
        tags: r.bool(0.9) ? r.array(0, 5, (t) => t.pick(['ai', 'llm', 'agent', 'AI'])) : undefined,
      },
    }));

  it('群組 = 帶那個 tag 的文章（不重複），依日期新到舊排序', () => {
    forAll(posts, (list) => {
      const groups = groupPostsByTag(list);
      expect(new Set(groups.map((g) => g.tag)).size).toBe(groups.length);
      for (const { tag, posts: grouped } of groups) {
        expect(grouped).toEqual(
          expect.arrayContaining(list.filter((p) => p.data.tags?.includes(tag)))
        );
        expect(grouped.length).toBe(list.filter((p) => p.data.tags?.includes(tag)).length);
        const dates = grouped.map((p) => p.data.translatedDate || p.data.originalDate);
        expect(dates).toEqual([...dates].sort().reverse());
      }
    });
  });
});

describe('slugifyGlossaryTerm：錨點格式固定、冪等', () => {
  // 證明：輸出只剩 [a-z0-9-]，連續的 - 縮成一個，頭尾的 - 去掉；第二次跑時每一步都不會再改變字串。
  const term = (random: Random) =>
    random
      .array(0, 20, (r) => r.pick([...'aZ09 -&_.中/', ' ', '--', 'Claude Code', 'GPT-5.6']))
      .join('');

  it('只含 [a-z0-9-]、沒有頭尾或連續的 -，且 slug(slug(x)) = slug(x)', () => {
    forAll(term, (input) => {
      const slug = slugifyGlossaryTerm(input);
      expect(slug).toMatch(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/);
      expect(slugifyGlossaryTerm(slug)).toBe(slug);
    });
  });
});
