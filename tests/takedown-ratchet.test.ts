import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  collectRatchetInput,
  evaluateTakedownRatchet,
} from '../scripts/check-takedown-ratchet.mjs';
import { normalizeUrl } from '../scripts/dedup-gate.mjs';
import { parseTakedownSourceBlocklist } from '../scripts/lib/takedown-source-blocklist.mjs';
import { useTestTempDirectories } from './helpers/temp-directories';

const makeTempDirectory = useTestTempDirectories({ cleanup: 'afterAll' });

const tombstone = (ticketId: string, sourceUrl: string, body = '') =>
  [
    '---',
    `ticketId: "${ticketId}"`,
    'title: "標題"',
    `sourceUrl: "${sourceUrl}"`,
    'summary: "這篇翻譯已下架。"',
    'status: "taken-down"',
    'takenDownAt: "2026-09-27"',
    'sourceTitle: "Source title"',
    '---',
    body,
  ].join('\n');

const livePost = (ticketId: string, sourceUrl: string, extra: string[] = []) =>
  [
    '---',
    `ticketId: "${ticketId}"`,
    'title: "新文章"',
    `sourceUrl: "${sourceUrl}"`,
    'summary: "摘要"',
    ...extra,
    '---',
    '正文 (◕‿◕)',
    '',
  ].join('\n');

const GP35 = 'src/content/posts/gp-35-20260206-agent-teams.mdx';
const GP35_URL = 'https://code.claude.com/docs/en/agent-teams';
const historicalBlocklist = (url: string) =>
  parseTakedownSourceBlocklist(JSON.stringify([`u:${normalizeUrl(url)}`])) ?? [];

function baseInput(overrides: Partial<Parameters<typeof evaluateTakedownRatchet>[0]> = {}) {
  return {
    baseTakenDown: [{ path: GP35, content: tombstone('GP-35', GP35_URL) }],
    headContents: new Map([[GP35, tombstone('GP-35', GP35_URL)]]),
    addedPosts: [],
    headTakenDown: [{ path: GP35, content: tombstone('GP-35', GP35_URL) }],
    addedSourcePaths: [],
    ...overrides,
  };
}

describe('takedown ratchet — pure rules (post-takedown design D8)', () => {
  it('passes when every tombstone stays a tombstone', () => {
    expect(evaluateTakedownRatchet(baseInput())).toEqual([]);
  });

  it('blocks writing the article back, reviving the status, or deleting the tombstone', () => {
    const rewritten = evaluateTakedownRatchet(
      baseInput({
        headContents: new Map([[GP35, tombstone('GP-35', GP35_URL, '整篇譯文又回來了\n')]]),
      })
    );
    expect(rewritten.join('\n')).toMatch(/body must stay empty/);

    const revived = evaluateTakedownRatchet(
      baseInput({
        headContents: new Map([
          [GP35, tombstone('GP-35', GP35_URL).replace('"taken-down"', '"published"')],
        ]),
      })
    );
    expect(revived.join('\n')).toMatch(/cannot change status to "published"/);

    const deleted = evaluateTakedownRatchet(baseInput({ headContents: new Map([[GP35, null]]) }));
    expect(deleted.join('\n')).toMatch(/was deleted or renamed/);
  });

  it('no longer refuses new GP posts for being GP', () => {
    const errors = evaluateTakedownRatchet(
      baseInput({
        addedPosts: [
          {
            path: 'src/content/posts/gp-pending-x.mdx',
            content: livePost('GP-PENDING', 'https://a.example/1'),
          },
          {
            path: 'src/content/posts/gp-400-x.mdx',
            content: livePost('GP-400', 'https://a.example/2'),
          },
        ],
      })
    );
    expect(errors).toEqual([]);
  });

  it('blocks a new post that reuses a taken-down source (URL, share link, tweet or video ID)', () => {
    const tweetTombstone = 'src/content/posts/gp-50-x.mdx';
    const errors = evaluateTakedownRatchet(
      baseInput({
        headTakenDown: [
          { path: GP35, content: tombstone('GP-35', GP35_URL) },
          {
            path: tweetTombstone,
            content: tombstone('GP-50', 'https://x.com/karpathy/status/12345'),
          },
          {
            path: 'src/content/posts/gp-88-video.mdx',
            content: tombstone('GP-88', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
          },
          {
            path: 'src/content/posts/mp-114-nyt.mdx',
            content: tombstone('MP-114', 'https://www.nytimes.com/2026/02/23/opinion/ai.html'),
          },
        ],
        addedPosts: [
          {
            path: 'src/content/posts/mp-500-a.mdx',
            content: livePost('MP-500', `${GP35_URL}/?utm_source=x`),
          },
          {
            path: 'src/content/posts/mp-501-b.mdx',
            content: livePost('MP-501', 'https://twitter.com/karpathy/status/12345'),
          },
          {
            path: 'src/content/posts/mp-502-c.mdx',
            content: livePost('MP-502', 'https://fresh.example/post'),
          },
          {
            path: 'src/content/posts/mp-503-d.mdx',
            content: livePost('MP-503', 'https://youtu.be/dQw4w9WgXcQ'),
          },
          {
            path: 'src/content/posts/mp-504-e.mdx',
            content: livePost(
              'MP-504',
              'https://nytimes.com/2026/02/23/opinion/ai.html?smid=url-share'
            ),
          },
        ],
      })
    );
    expect(errors).toHaveLength(4);
    expect(errors[0]).toMatch(/mp-500-a\.mdx: source is blocked .* taken down as GP-35/);
    expect(errors[1]).toMatch(/mp-501-b\.mdx: source is blocked .* taken down as GP-50/);
    expect(errors[2]).toMatch(
      /mp-503-d\.mdx: source is blocked .* taken down as GP-88 \(YouTube video ID match/
    );
    expect(errors[3]).toMatch(/mp-504-e\.mdx: source is blocked .* taken down as MP-114/);
  });

  it('blocks a new GP post from a source taken down only as GP, with no exception', () => {
    const errors = evaluateTakedownRatchet(
      baseInput({
        addedPosts: [
          { path: 'src/content/posts/gp-400-guide.mdx', content: livePost('GP-400', GP35_URL) },
        ],
      })
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/gp-400-guide\.mdx: source is blocked .* taken down as GP-35/);
  });

  it('allows only the approved GP batch to remove tombstones into the frozen blocklist', () => {
    const blocklist = historicalBlocklist(GP35_URL);
    const errors = evaluateTakedownRatchet(
      baseInput({
        headContents: new Map([[GP35, null]]),
        headSourceBlocklist: blocklist,
      })
    );
    expect(errors).toEqual([]);
  });

  it('rejects a shrunk frozen blocklist and blocks deletion of a non-GP tombstone', () => {
    const blocklist = historicalBlocklist(GP35_URL);
    const shrunk = evaluateTakedownRatchet(
      baseInput({ baseSourceBlocklist: blocklist, headSourceBlocklist: [] })
    );
    expect(shrunk.join('\n')).toMatch(/frozen source blocklist was changed/);

    const laterDelete = evaluateTakedownRatchet(
      baseInput({
        headContents: new Map([[GP35, null]]),
        baseSourceBlocklist: blocklist,
        headSourceBlocklist: blocklist,
      })
    );
    expect(laterDelete.join('\n')).toMatch(/taken-down post was deleted/);

    const mpPath = 'src/content/posts/mp-114-20260223-nyt.mdx';
    const deletedMp = evaluateTakedownRatchet(
      baseInput({
        baseTakenDown: [{ path: mpPath, content: tombstone('MP-114', GP35_URL) }],
        headContents: new Map([[mpPath, null]]),
        headSourceBlocklist: blocklist,
      })
    );
    expect(deletedMp.join('\n')).toMatch(/taken-down post was deleted/);
  });

  // 〈改系列的文章不算新增〉〈不算改系列的改名或語言版本〉
  describe('reclassified posts', () => {
    const OLD_ZH = 'src/content/posts/gp-276-20261001-guide.mdx';
    const NEW_ZH = 'src/content/posts/mp-900-20261001-guide.mdx';
    const NEW_EN = 'src/content/posts/en-mp-900-20261001-guide.mdx';
    const entry = {
      lang: 'zh-tw',
      oldTicketId: 'GP-276',
      newTicketId: 'MP-900',
      oldFilename: 'gp-276-20261001-guide.mdx',
      newFilename: 'mp-900-20261001-guide.mdx',
      oldSlug: 'gp-276-20261001-guide',
      newSlug: 'mp-900-20261001-guide',
    };
    const reclassified = (overrides = {}) =>
      baseInput({
        addedPosts: [{ path: NEW_ZH, content: livePost('MP-900', GP35_URL) }],
        manifestEntries: [entry],
        basePosts: new Map([
          [OLD_ZH, livePost('GP-276', GP35_URL)],
          [NEW_ZH, null],
        ]),
        headPosts: new Map([
          [OLD_ZH, null],
          [NEW_ZH, livePost('MP-900', GP35_URL)],
        ]),
        ...overrides,
      });

    it('treats a recorded move with the same sourceUrl as an existing post', () => {
      expect(evaluateTakedownRatchet(reclassified())).toEqual([]);
    });

    it('lets a later missing language version of the reclassified post through', () => {
      const english = livePost('MP-900', GP35_URL, ['lang: "en"']);
      const later = baseInput({
        addedPosts: [{ path: NEW_EN, content: english }],
        manifestEntries: [entry],
        basePosts: new Map([
          [OLD_ZH, null],
          [NEW_ZH, livePost('MP-900', GP35_URL)],
        ]),
        headPosts: new Map([
          [OLD_ZH, null],
          [NEW_ZH, livePost('MP-900', GP35_URL)],
        ]),
      });
      expect(evaluateTakedownRatchet(later)).toEqual([]);
      // 同一個變更裡改系列又補英文版也一樣。
      expect(
        evaluateTakedownRatchet(
          reclassified({
            addedPosts: [
              { path: NEW_ZH, content: livePost('MP-900', GP35_URL) },
              { path: NEW_EN, content: english },
            ],
          })
        )
      ).toEqual([]);
    });

    it('blocks a move that changes sourceUrl, is not recorded, or leaves the old file', () => {
      const moved = (overrides = {}) => evaluateTakedownRatchet(reclassified(overrides));
      expect(
        moved({ basePosts: new Map([[OLD_ZH, livePost('GP-276', 'https://other.example/a')]]) })
      ).toHaveLength(1);
      expect(moved({ manifestEntries: [] })).toHaveLength(1);
      expect(moved({ headPosts: new Map([[OLD_ZH, livePost('GP-276', GP35_URL)]]) })).toHaveLength(
        1
      );
    });

    it('blocks a language file next to a taken-down sibling or from a brand-cutover entry', () => {
      const english = (ticket: string) => livePost(ticket, GP35_URL, ['lang: "en"']);
      // 新的公開英文檔，旁邊是同 sourceUrl 的繁中墓碑：這是把下架文章救回來。
      const nextToTombstone = baseInput({
        addedPosts: [{ path: 'src/content/posts/en-gp-35-x.mdx', content: english('GP-35') }],
        manifestEntries: [
          {
            ...entry,
            oldTicketId: 'SP-35',
            newTicketId: 'GP-35',
            newFilename: path.basename(GP35),
          },
        ],
        basePosts: new Map([[GP35, tombstone('GP-35', GP35_URL)]]),
        headPosts: new Map([[GP35, tombstone('GP-35', GP35_URL)]]),
      });
      expect(evaluateTakedownRatchet(nextToTombstone)).toHaveLength(1);
      // 即使改成 GP→MP 的項目，旁邊的墓碑也不能放行。
      const tombstoneSibling = baseInput({
        addedPosts: [{ path: NEW_EN, content: english('MP-900') }],
        manifestEntries: [entry],
        basePosts: new Map([[NEW_ZH, tombstone('MP-900', GP35_URL)]]),
        headPosts: new Map([[NEW_ZH, tombstone('MP-900', GP35_URL)]]),
      });
      expect(evaluateTakedownRatchet(tombstoneSibling)).toHaveLength(1);
      // 活著的兄弟檔，但遷移項目是 SP→GP 的品牌改名，不是 reclassify-post 的改系列。
      const cutover = baseInput({
        addedPosts: [{ path: NEW_EN, content: english('MP-900') }],
        manifestEntries: [{ ...entry, oldTicketId: 'SP-276' }],
        basePosts: new Map([[NEW_ZH, livePost('MP-900', GP35_URL)]]),
        headPosts: new Map([[NEW_ZH, livePost('MP-900', GP35_URL)]]),
      });
      expect(evaluateTakedownRatchet(cutover)).toHaveLength(1);
    });

    it('blocks a language file that does not belong to the reclassified post', () => {
      const errors = evaluateTakedownRatchet(
        baseInput({
          addedPosts: [
            {
              path: 'src/content/posts/en-mp-901-x.mdx',
              content: livePost('MP-901', GP35_URL, ['lang: "en"']),
            },
            {
              path: NEW_EN,
              content: livePost('MP-900', `${GP35_URL}?ref=other`, ['lang: "en"']),
            },
          ],
          manifestEntries: [entry],
          basePosts: new Map([[NEW_ZH, livePost('MP-900', GP35_URL)]]),
          headPosts: new Map([[NEW_ZH, livePost('MP-900', GP35_URL)]]),
        })
      );
      expect(errors).toHaveLength(2);
      expect(errors.join('\n')).toMatch(/en-mp-901-x\.mdx: source is blocked/);
      expect(errors.join('\n')).toMatch(/en-mp-900-20261001-guide\.mdx: source is blocked/);
    });
  });

  it('blocks an existing post whose sourceUrl moves to a taken-down source', () => {
    const errors = evaluateTakedownRatchet(
      baseInput({
        changedSourcePosts: [
          {
            path: 'src/content/posts/mp-7-existing.mdx',
            content: livePost('MP-7', `${GP35_URL}?utm_medium=share`),
          },
        ],
      })
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/mp-7-existing\.mdx: source is blocked .* taken down as GP-35/);
  });

  it('only lets sources/chatgpt/ grow', () => {
    const errors = evaluateTakedownRatchet(
      baseInput({
        addedSourcePaths: ['sources/chatgpt/2026-09-27-idea.md', 'sources/x/thread.md'],
      })
    );
    expect(errors).toEqual([
      'sources/x/thread.md: third-party source captures stay outside the repo; only sources/chatgpt/ may grow',
    ]);
  });
});

describe('takedown ratchet — git adapter', () => {
  const run = (cwd: string, args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  function repoWithTombstone() {
    const cwd = makeTempDirectory('gu-log-ratchet-');
    run(cwd, ['init', '-q', '-b', 'main']);
    run(cwd, ['config', 'user.email', 'test@example.com']);
    run(cwd, ['config', 'user.name', 'Ratchet Test']);
    fs.mkdirSync(path.join(cwd, 'src/content/posts'), { recursive: true });
    fs.writeFileSync(path.join(cwd, GP35), tombstone('GP-35', GP35_URL));
    fs.writeFileSync(
      path.join(cwd, 'src/content/posts/gp-1-demo.mdx'),
      livePost('GP-1', 'https://example.com/demo')
    );
    run(cwd, ['add', '-A']);
    run(cwd, ['commit', '-q', '-m', 'base']);
    return cwd;
  }

  it('reads HEAD → index for pre-commit', () => {
    const cwd = repoWithTombstone();
    fs.writeFileSync(path.join(cwd, GP35), tombstone('GP-35', GP35_URL, '寫回的全文\n'));
    fs.mkdirSync(path.join(cwd, 'sources/x'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'sources/x/capture.md'), 'third-party text\n');
    fs.writeFileSync(
      path.join(cwd, 'src/content/posts/mp-9-blocked.mdx'),
      livePost('MP-9', GP35_URL)
    );
    run(cwd, ['add', '-A']);

    const input = collectRatchetInput({ mode: 'staged', cwd });
    expect(input.baseTakenDown.map((post: { path: string }) => post.path)).toEqual([GP35]);
    const errors = evaluateTakedownRatchet(input);
    expect(errors.join('\n')).toMatch(
      /gp-35-20260206-agent-teams\.mdx: taken-down post body must stay empty/
    );
    expect(errors.join('\n')).toMatch(/mp-9-blocked\.mdx: source is blocked/);
    expect(errors.join('\n')).toMatch(/sources\/x\/capture\.md: third-party source captures/);
  });

  it('reads base...HEAD for CI', () => {
    const cwd = repoWithTombstone();
    const base = run(cwd, ['rev-parse', 'HEAD']).trim();
    fs.rmSync(path.join(cwd, GP35));
    fs.writeFileSync(
      path.join(cwd, 'src/content/posts/gp-400-new.mdx'),
      livePost('GP-400', 'https://fresh.example/new')
    );
    // 既有文章改用下架文章的來源；只改正文、不動 sourceUrl 的不算。
    fs.writeFileSync(path.join(cwd, 'src/content/posts/gp-1-demo.mdx'), livePost('GP-1', GP35_URL));
    run(cwd, ['add', '-A']);
    run(cwd, ['commit', '-q', '-m', 'head']);

    const input = collectRatchetInput({ mode: 'range', base, cwd });
    expect(input.changedSourcePosts.map((post: { path: string }) => post.path)).toEqual([
      'src/content/posts/gp-1-demo.mdx',
    ]);
    const errors = evaluateTakedownRatchet(input);
    expect(errors.join('\n')).toMatch(
      /gp-35-20260206-agent-teams\.mdx: taken-down post was deleted/
    );
    expect(errors.join('\n')).not.toMatch(/gp-400-new\.mdx/);
  });

  it('accepts a recorded reclassification and its later language version in both modes', () => {
    const cwd = repoWithTombstone();
    const oldZh = 'src/content/posts/gp-276-20261001-guide.mdx';
    fs.writeFileSync(path.join(cwd, oldZh), livePost('GP-276', GP35_URL));
    run(cwd, ['add', '-A']);
    run(cwd, ['commit', '-q', '-m', 'existing GP']);
    const base = run(cwd, ['rev-parse', 'HEAD']).trim();

    const newZh = 'src/content/posts/mp-900-20261001-guide.mdx';
    run(cwd, ['mv', oldZh, newZh]);
    fs.writeFileSync(
      path.join(cwd, newZh),
      livePost('GP-276', GP35_URL).replace('GP-276', 'MP-900')
    );
    fs.mkdirSync(path.join(cwd, 'quality'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'quality/brand-taxonomy-post-migration.json'),
      JSON.stringify({
        entries: [
          {
            lang: 'zh-tw',
            oldTicketId: 'GP-276',
            newTicketId: 'MP-900',
            oldFilename: 'gp-276-20261001-guide.mdx',
            newFilename: 'mp-900-20261001-guide.mdx',
            oldSlug: 'gp-276-20261001-guide',
            newSlug: 'mp-900-20261001-guide',
          },
        ],
      })
    );
    run(cwd, ['add', '-A']);
    expect(evaluateTakedownRatchet(collectRatchetInput({ mode: 'staged', cwd }))).toEqual([]);
    run(cwd, ['commit', '-q', '-m', 'reclassify']);

    fs.writeFileSync(
      path.join(cwd, 'src/content/posts/en-mp-900-20261001-guide.mdx'),
      livePost('MP-900', GP35_URL, ['lang: "en"'])
    );
    run(cwd, ['add', '-A']);
    expect(evaluateTakedownRatchet(collectRatchetInput({ mode: 'staged', cwd }))).toEqual([]);
    run(cwd, ['commit', '-q', '-m', 'english']);
    expect(evaluateTakedownRatchet(collectRatchetInput({ mode: 'range', base, cwd }))).toEqual([]);

    // 清單沒記的改名照樣擋。
    fs.writeFileSync(
      path.join(cwd, 'quality/brand-taxonomy-post-migration.json'),
      '{"entries":[]}'
    );
    run(cwd, ['add', '-A']);
    run(cwd, ['commit', '-q', '-m', 'drop manifest entry']);
    const errors = evaluateTakedownRatchet(collectRatchetInput({ mode: 'range', base, cwd }));
    expect(errors.join('\n')).toMatch(/mp-900-20261001-guide\.mdx: source is blocked/);
  });

  it('does not re-check an existing post whose sourceUrl stayed the same', () => {
    const cwd = repoWithTombstone();
    const base = run(cwd, ['rev-parse', 'HEAD']).trim();
    fs.writeFileSync(
      path.join(cwd, 'src/content/posts/gp-1-demo.mdx'),
      livePost('GP-1', 'https://example.com/demo').replace('正文', '改過的正文')
    );
    run(cwd, ['add', '-A']);
    run(cwd, ['commit', '-q', '-m', 'body edit']);
    expect(collectRatchetInput({ mode: 'range', base, cwd }).changedSourcePosts).toEqual([]);
  });
});
