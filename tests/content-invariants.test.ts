/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * 語料層級的不變量：對 src/content/posts 底下每一篇真實文章檢查「從來沒寫下來、但網站一直
 * 默默依賴」的規則。程式碼層級的不變量（亂數輸入）在 tests/invariant-properties.test.ts。
 *
 * 兩種寫法：
 * - 「成立」：現在整個語料都滿足，直接斷言，之後誰破壞就紅。
 * - 「已知反例」：現在就有違反的文章。反例列在 tests/fixtures/content-invariant-baselines.json，
 *   測試要求實際反例跟名單完全一樣：多出新的反例要修文章；修好一筆就從名單刪掉那筆。
 *   名單只會變短，不會變長。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import yaml from 'yaml';
import { normalizeUrl } from '../scripts/dedup-gate.mjs';
import { isExternalSource } from '../scripts/lib/external-source.mjs';
import { parseIsoDay } from '../scripts/lib/iso-day.mjs';
import { getListablePosts, resolvePostStatus } from '../src/utils/post-status';
import baselines from './fixtures/content-invariant-baselines.json';

const ROOT = path.join(import.meta.dirname, '..');
const POSTS_DIR = path.join(ROOT, 'src/content/posts');

interface Post {
  id: string;
  file: string;
  body: string;
  data: Record<string, any>;
}

const posts: Post[] = fs
  .readdirSync(POSTS_DIR)
  .filter((file) => /\.mdx?$/.test(file))
  .sort()
  .map((file) => {
    const content = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!match) throw new Error(`${file}: missing frontmatter`);
    const data = yaml.parse(match[1]) ?? {};
    return {
      id: file.replace(/\.mdx?$/, ''),
      file,
      body: content.slice(match[0].length),
      data: { lang: 'zh-tw', status: 'published', ...data },
    };
  });

const byId = new Map(posts.map((post) => [post.id, post]));
const status = (post: Post) => resolvePostStatus(post as any, posts as any).status;
const isLive = (post: Post | undefined) => !!post && status(post) === 'published';
const ticketParts = (ticketId: string) => ticketId.match(/^([A-Za-z]+)-(\d+)$/);

/** 實際反例必須跟名單一模一樣；訊息直接告訴下一個人該做什麼。 */
function expectMatchesBaseline(name: keyof typeof baselines, actual: string[]) {
  const baseline = new Set<string>(baselines[name] as string[]);
  const found = new Set(actual);
  const added = [...found].filter((item) => !baseline.has(item)).sort();
  const fixed = [...baseline].filter((item) => !found.has(item)).sort();
  const message = [
    added.length ? `新的反例（請修文章，不要加進名單）：\n  ${added.join('\n  ')}` : '',
    fixed.length
      ? `已經修好（請從 tests/fixtures/content-invariant-baselines.json 的 ${name} 刪掉）：\n  ${fixed.join('\n  ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  expect(message, message).toBe('');
}

describe('日期', () => {
  it('所有日期都是真的存在的日子（regex 擋不到 2026-02-30）', () => {
    const bad = posts.flatMap((post) => {
      const { originalDate, translatedDate, takenDownAt, retiredAt, scores } = post.data;
      const dates: [string, unknown][] = [
        ['originalDate', originalDate],
        ['translatedDate', translatedDate],
        ...(takenDownAt ? [['takenDownAt', takenDownAt] as [string, unknown]] : []),
        ...(retiredAt ? [['retiredAt', retiredAt] as [string, unknown]] : []),
        ...Object.entries(scores ?? {}).flatMap(([judge, block]: [string, any]) =>
          block?.date ? [[`scores.${judge}.date`, block.date] as [string, unknown]] : []
        ),
      ];
      return dates.flatMap(([field, value]) => {
        try {
          parseIsoDay(value, field);
          return [];
        } catch (error) {
          return [`${post.file}: ${(error as Error).message}`];
        }
      });
    });
    expect(bad).toEqual([]);
  });

  it('translatedDate ≥ originalDate（來源還沒發表，不可能先翻好）', () => {
    const bad = posts
      .filter((post) => post.data.translatedDate < post.data.originalDate)
      .map((post) => `${post.file}: ${post.data.originalDate} > ${post.data.translatedDate}`);
    expect(bad).toEqual([]);
  });

  it('中英配對的 originalDate 一樣（同一個來源只有一個發表日）', () => {
    const mismatched = posts
      .filter((post) => post.data.lang === 'en')
      .flatMap((en) => {
        const zh = byId.get(en.id.replace(/^en-/, ''));
        return zh && zh.data.originalDate !== en.data.originalDate ? [en.data.ticketId] : [];
      });
    expectMatchesBaseline('pairOriginalDateMismatch', mismatched);
  });
});

describe('編號', () => {
  const counter = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'scripts/article-counter.json'), 'utf8')
  );

  it('article-counter 的 next 大於每個已用過的號碼（配號永遠不會發出舊號碼）', () => {
    for (const prefix of Object.keys(counter)) {
      const used = posts
        .map((post) => ticketParts(post.data.ticketId))
        .filter((parts) => parts?.[1] === prefix)
        .map((parts) => Number(parts![2]));
      expect(counter[prefix].next, prefix).toBeGreaterThan(Math.max(0, ...used));
    }
  });

  it('同一個 (系列, 數字) 只有一種寫法（Lv-4 和 Lv-04 不能並存；Rule 13 只比字串）', () => {
    const spellings = new Map<string, Set<string>>();
    for (const { data } of posts) {
      const parts = ticketParts(data.ticketId);
      if (!parts) continue;
      const key = `${parts[1]}-${Number(parts[2])}`;
      spellings.set(key, (spellings.get(key) ?? new Set()).add(data.ticketId));
    }
    const ambiguous = [...spellings].filter(([, set]) => set.size > 1).map(([key]) => key);
    expect(ambiguous).toEqual([]);
  });

  it('檔名全小寫、由 [a-z0-9] 組成的段落用單一 - 隔開（網址就是檔名）', () => {
    // 大寫的網址區分大小寫、在 macOS 不分大小寫的磁碟上又可能跟別篇撞名；結尾多一個 - 是產生 slug 時
    // 中文標題被整段濾掉留下的痕跡。改檔名會改網址，所以既有的兩篇先列在名單上。
    const bad = posts.filter((post) => !/^(?:en-)?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.id));
    expectMatchesBaseline(
      'nonCanonicalFilenames',
      bad.map((post) => post.file)
    );
  });
});

describe('分數', () => {
  // 只看四個評審。2026-04 以前的 ralph 舊分數沒有一致的公式（47 筆裡 floor(平均) 和 min 各對 45 筆），
  // 網站也不顯示，所以不算在內。
  const JUDGES = ['librarian', 'factCheck', 'freshEyes', 'vibe'];

  it('每個評審的 score = floor(各維度平均)（網站顯示的總分不會跟維度對不上）', () => {
    const bad = posts.flatMap((post) =>
      Object.entries(post.data.scores ?? {}).flatMap(([judge, block]: [string, any]) => {
        if (!JUDGES.includes(judge) || typeof block?.score !== 'number') return [];
        const dims = Object.entries(block)
          .filter(([key, value]) => key !== 'score' && typeof value === 'number')
          .map(([, value]) => value as number);
        if (dims.length === 0) return [];
        const expected = Math.floor(dims.reduce((sum, value) => sum + value, 0) / dims.length);
        return block.score === expected
          ? []
          : [`${post.file} ${judge}: ${block.score} ≠ ${expected}`];
      })
    );
    expect(bad).toEqual([]);
  });
});

describe('唯一性', () => {
  it('同一種語言裡標題不重複', () => {
    const seen = new Map<string, string>();
    const dupes = posts.flatMap((post) => {
      const key = `${post.data.lang}\u0000${post.data.title}`;
      const other = seen.get(key);
      seen.set(key, post.file);
      return other ? [`${other} / ${post.file}`] : [];
    });
    expect(dupes).toEqual([]);
  });

  it('上架中的 GP/MP，一個外部來源只對應一個編號（重複的已用 deprecated 收掉）', () => {
    const owners = new Map<string, Set<string>>();
    for (const post of posts) {
      const { ticketId, sourceUrl } = post.data;
      if (!/^(GP|MP)-\d+$/.test(ticketId) || !isLive(post) || !isExternalSource(sourceUrl)) {
        continue;
      }
      const key = normalizeUrl(sourceUrl);
      owners.set(key, (owners.get(key) ?? new Set()).add(ticketId));
    }
    const shared = [...owners].filter(([, set]) => set.size > 1);
    expect(shared.map(([url, set]) => `${url}: ${[...set].join(', ')}`)).toEqual([]);
  });
});

describe('已知反例（只減不增）', () => {
  it('上架中的 GP/MP/SD/Lv 都有中英兩個版本', () => {
    const unpaired = posts
      .filter((post) => isLive(post) && /^(GP|MP|SD|Lv)-\d+$/.test(post.data.ticketId))
      .filter((post) => {
        const twin = post.id.startsWith('en-') ? post.id.slice(3) : `en-${post.id}`;
        return !byId.has(twin);
      })
      .map((post) => post.data.ticketId);
    expectMatchesBaseline('unpairedPublished', unpaired);
  });

  it('deprecated 文章的 deprecatedBy 指向一篇還看得到的文章（不是墓碑）', () => {
    const deadEnds = posts
      .filter((post) => post.data.status === 'deprecated' && post.data.deprecatedBy)
      .filter((post) => {
        const replacement = posts.filter(
          (other) =>
            other.data.ticketId === post.data.deprecatedBy && other.data.lang === post.data.lang
        );
        return !replacement.some(isLive);
      })
      .map((post) => `${post.file} -> ${post.data.deprecatedBy}`);
    expectMatchesBaseline('deprecatedToNonLive', deadEnds);
  });

  it('同一種語言的 tag 不會只差大小寫（不然會拆成兩個 tag 頁）', () => {
    const collisions = (['zh-tw', 'en'] as const).flatMap((lang) => {
      const spellings = new Map<string, Set<string>>();
      for (const post of getListablePosts(posts as any, lang) as unknown as Post[]) {
        for (const tag of post.data.tags ?? []) {
          const key = String(tag).toLowerCase();
          spellings.set(key, (spellings.get(key) ?? new Set()).add(tag));
        }
      }
      // 把所有寫法都放進去：已列名單的 tag 再多一種寫法（llm／LLM 之外又來 Llm）也會被抓到。
      return [...spellings.values()]
        .filter((set) => set.size > 1)
        .map((set) => `${lang}: ${[...set].sort().join(' | ')}`);
    });
    expectMatchesBaseline('tagCaseDuplicates', collisions);
  });

  it('英文文章的站內連結：有上架中的英文版就連英文版', () => {
    const link = /(?:\]\(|href=["'{`]+)(?:https:\/\/gu-log\.vercel\.app)?\/posts\/([a-z0-9-]+)\/?/g;
    const found = new Set<string>();
    for (const post of posts) {
      if (post.data.lang !== 'en' || status(post) === 'taken-down') continue;
      const body = post.body.replace(/```[\s\S]*?```/g, '');
      for (const [, slug] of body.matchAll(link)) {
        if (isLive(byId.get(`en-${slug}`))) found.add(`${post.file} -> /posts/${slug}`);
      }
    }
    expectMatchesBaseline('enLinksToZhWithLiveEnTwin', [...found]);
  });
});
