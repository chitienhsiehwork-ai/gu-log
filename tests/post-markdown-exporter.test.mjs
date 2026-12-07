import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import os from 'node:os';
import path from 'node:path';

import { parse as parseYaml } from 'yaml';

import {
  COMPONENT_ADAPTERS,
  POST_JSON_V2_KEYS,
  assertPostJsonV2,
  inventoryMdx,
  normalizeRenderedText,
  serializeMarkdownArtifact,
  writeMarkdownArtifactAtomically,
} from '../scripts/lib/post-markdown-exporter.mjs';
import {
  getNeutralSummary,
  getTombstoneCopy,
  getTombstoneHeading,
  getTombstoneStoneLines,
} from '../src/lib/tombstone-copy.mjs';
import { pageHtml, postJson, rawPost } from './helpers/post-markdown-fixtures.mjs';
import {
  ALL_ADAPTERS_EXPECTED,
  ALL_ADAPTERS_HTML,
  ALL_ADAPTERS_MDX,
} from './helpers/all-adapters-fixture.mjs';

// 多數案例的 post.json 直接從 MDX 推出來；要改 post.json 才傳第四個參數。
const exportFixture = (rawMdx, html, sourceName, json = postJson(rawMdx)) =>
  serializeMarkdownArtifact({ rawMdx, postJson: json, html, sourceName });

test('inventory accepts the registered component set and static prop expressions', () => {
  const source = `
import MoguNote from '../../components/MoguNote.astro';
import LevelUpQuiz from '../../components/LevelUpQuiz.astro';

<MoguNote prefix="Mogu thinking:">先看清楚。</MoguNote>
<LevelUpQuiz
  question="答案？"
  options={[{ label: "A", text: "靜態值" }]}
  answer="A"
  explanation="因為是 A。"
/>
`;

  assert.deepEqual(inventoryMdx(source, { sourceName: 'fixture.mdx' }).components, [
    'LevelUpQuiz',
    'MoguNote',
  ]);
  assert.equal(COMPONENT_ADAPTERS.LevelUpQuiz, 'level-up-quiz');
});

test('inventory fails closed for unknown components', () => {
  assert.throws(
    () =>
      inventoryMdx('import Mystery from \'./Mystery.astro\';\n\n<Mystery secret="lost" />', {
        sourceName: 'unknown.mdx',
      }),
    /unknown\.mdx: unknown custom component <Mystery>/
  );
});

test('inventory fails closed for dynamic expressions', () => {
  assert.throws(
    () =>
      inventoryMdx(
        "import MoguNote from './MoguNote.astro';\n\n<MoguNote prefix={getPrefix()}>Nope</MoguNote>",
        { sourceName: 'dynamic.mdx' }
      ),
    /unsupported expression for <MoguNote> attribute prefix/
  );
});

test('inventory enforces each adapter prop and child contract', () => {
  assert.throws(
    () =>
      inventoryMdx(
        'import Toggle from \'./Toggle.astro\';\n\n<Toggle title="T" unregisteredSemanticProp="LOST">body</Toggle>',
        { sourceName: 'unknown-prop.mdx' }
      ),
    /unknown semantic attribute unregisteredSemanticProp on <Toggle>/
  );
  assert.throws(
    () =>
      inventoryMdx("import Toggle from './Toggle.astro';\n\n<Toggle>body</Toggle>", {
        sourceName: 'missing-prop.mdx',
      }),
    /<Toggle> is missing required attribute title/
  );
  assert.throws(
    () =>
      inventoryMdx(
        "import LevelUpProgress from './LevelUpProgress.astro';\n\n<LevelUpProgress current={1} total={2}>lost body</LevelUpProgress>",
        { sourceName: 'unknown-child.mdx' }
      ),
    /<LevelUpProgress> does not accept child content/
  );
  assert.throws(
    () =>
      inventoryMdx(
        'import LevelUpQuiz from \'./LevelUpQuiz.astro\';\n\n<LevelUpQuiz question="Q" options={[{ label: "A", lost: "B" }]} answer="A" explanation="E" />',
        { sourceName: 'bad-options.mdx' }
      ),
    /options must contain exact string label\/text fields/
  );
});

test('inventory rejects a top-level span outside the exact artifact-callout hierarchy', () => {
  assert.throws(
    () => inventoryMdx('<span className="artifact-callout__meta">orphan</span>'),
    /unknown native JSX structure <span>/
  );
});

test('inventory accepts the exact artifact-callout hierarchy with corpus class syntax', () => {
  const source = `
<a class="artifact-callout" href="/artifact">
  <span class="artifact-callout__icon-wrap">
    <span class="artifact-callout__icon" aria-hidden="true">↗</span>
    <span class="artifact-callout__tap">open</span>
  </span>
  <span class="artifact-callout__body">
    <span class="artifact-callout__label">demo</span>
    <strong>Title</strong>
    <span class="artifact-callout__meta">metadata</span>
    <span class="artifact-callout__cta">
      <span>open</span>
      <span aria-hidden="true">→</span>
    </span>
  </span>
</a>`;
  assert.deepEqual(inventoryMdx(source).nativeElements, ['a.artifact-callout']);
});

test('inventory rejects drift inside the artifact-callout hierarchy', () => {
  const source = `
<a className="artifact-callout" href="/artifact">
  <span className="artifact-callout__icon-wrap">
    <span className="artifact-callout__icon" aria-hidden="true">↗</span>
    <span className="artifact-callout__tap">open</span>
  </span>
  <span className="artifact-callout__body">
    <span className="artifact-callout__label">demo</span>
    <strong>Title</strong>
    <span className="artifact-callout__unknown">lost</span>
    <span className="artifact-callout__cta">
      <span>open</span>
      <span aria-hidden="true">→</span>
    </span>
  </span>
</a>`;
  assert.throws(() => inventoryMdx(source), /artifact-callout__meta hierarchy/);
});

test('inventory rejects ambiguous artifact-callout class attributes', () => {
  assert.throws(
    () =>
      inventoryMdx(
        '<a class="artifact-callout" className="artifact-callout" href="/artifact"></a>'
      ),
    /exactly one of class or className/
  );
});

test('PostImage src identifier must resolve to a static image import', () => {
  const source = `
import PostImage from '../../components/PostImage.astro';
import arbitraryData from './fixture.json';

<PostImage src={arbitraryData} alt="bad" />
`;
  assert.throws(() => inventoryMdx(source), /unsupported expression for <PostImage> attribute src/);
});

test('serializes fixed metadata/status/source/body order and keeps inline code with angle brackets', () => {
  const raw = rawPost(`
import MoguNote from '../../components/MoguNote.astro';

Run \`claude --resume <session-id>\`.

<MoguNote>Kaomoji stays visible.</MoguNote>
`);
  const html = pageHtml(`
    <p>Run <code>claude --resume &lt;session-id&gt;</code>. (⌐■_■)\u2060 A\u00a0B</p>
    <blockquote class="mogu-note" data-mogu-note data-markdown-adapter="mogu-note" data-has-summary="false">
      <strong class="mogu-prefix">
        <a href="/glossary#mogu" class="mogu-prefix-link" aria-label="Mogu glossary">
          <img src="/mogu-picks-icon.png" alt="" class="mogu-prefix-icon" width="20" height="20">
          <span>Mogu</span>
        </a>
        <span> says:</span>
      </strong>
      <div class="mogu-note-content" id="mogu-note-content-fixture"><p>Kaomoji stays visible. (◕‿◕)</p></div>
    </blockquote>
  `);
  const result = exportFixture(raw, html, 'fixture');

  const frontmatter = parseYaml(result.markdown.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '');
  assert.deepEqual(Object.keys(frontmatter), [
    'schemaVersion',
    'slug',
    'ticketId',
    'lang',
    'title',
    'summary',
    'originalDate',
    'translatedDate',
    'source',
    'sourceUrl',
    'author',
    'authorshipNote',
    'canonicalUrl',
    'status',
    'replacementTicketId',
    'replacementUrl',
  ]);
  assert.equal(frontmatter.author, 'Fixture Author');
  assert.equal(frontmatter.status, 'published');
  assert.equal(frontmatter.replacementUrl, null);
  assert.match(result.markdown, /^# Fixture title$/m);
  assert.match(result.markdown, /> \*\*來源:\*\* \[Fixture source\]/);
  assert.match(result.markdown, /`claude --resume <session-id>`/);
  assert.match(result.markdown, /\(⌐■\\_■\) A B/);
  assert.match(result.markdown, /> \*\*Mogu says:\*\*/);
  assert.doesNotMatch(result.markdown, /hidden interaction|\u2060|\u00a0|<MoguNote>/);
  assert.equal(normalizeRenderedText('A\u2060 B\u00a0C'), 'A B C');
});

test('escapes literal backslashes together with Markdown inline punctuation', () => {
  const raw = rawPost('\nEscaping fixture.\n');
  const html = pageHtml(String.raw`<p>Path C:\tmp and *literal*.</p>`);
  const result = exportFixture(raw, html, 'backslash-escaping');

  assert.ok(result.markdown.includes(String.raw`Path C:\\tmp and \*literal\*.`));
});

test('projects post link semantics without leaking the visual external marker', () => {
  const raw = rawPost('\n[Example](https://example.com) and [About](/about).\n');
  const html = pageHtml(`
    <p>
      <a href="https://example.com" data-link-kind="external">Example<span class="external-link-marker" aria-hidden="true">⁠↗</span></a>
      and <a href="/about" data-link-kind="internal">About</a>.
    </p>
  `);
  const result = exportFixture(raw, html, 'post-link-semantics');

  assert.match(result.markdown, /\[Example\]\(https:\/\/example\.com\/\) and \[About\]/);
  assert.doesNotMatch(result.markdown, /↗|data-link-kind|external-link-marker/);
});

test('projects every registered adapter and the exact artifact callout without hidden duplicates', () => {
  const raw = rawPost(ALL_ADAPTERS_MDX);
  const html = pageHtml(ALL_ADAPTERS_HTML);
  const { markdown, inventory } = exportFixture(raw, html, 'all-adapters');

  assert.deepEqual(inventory.components, Object.keys(COMPONENT_ADAPTERS).sort());
  for (const expected of ALL_ADAPTERS_EXPECTED) {
    assert.ok(markdown.includes(expected), `missing projection: ${expected}`);
  }
  assert.doesNotMatch(
    markdown,
    /duplicate summary|duplicate explanation|hidden expand|hidden close|duplicate\.png|hidden CTA|hidden on|hidden hint|hidden play/
  );
});

test('status marker and banner must agree, including English inherited status', () => {
  const raw = rawPost('\nA retired body.\n');
  const replacement = 'https://gu-log.vercel.app/en/posts/en-replacement';
  const goodBanner = `<div
    data-post-status-banner
    data-status="deprecated"
    data-replacement-ticket-id="GP-1000"
    data-replacement-url="${replacement}"
  >Deprecated</div>`;
  const enJson = postJson(raw, { slug: 'en-fixture', url: '/en/posts/en-fixture', lang: 'en' });
  const good = exportFixture(
    raw,
    pageHtml('<p>A retired body.</p>', {
      slug: 'en-fixture',
      lang: 'en',
      status: 'deprecated',
      replacementTicketId: 'GP-1000',
      replacementUrl: replacement,
      banner: goodBanner,
    }),
    'en-fixture',
    enJson
  );
  assert.equal(good.metadata.status, 'deprecated');
  assert.equal(good.metadata.replacementUrl, replacement);
  assert.match(good.markdown, /> \*\*Status: deprecated\.\*\*/);

  const retiredBanner =
    '<div data-post-status-banner data-status="retired" data-replacement-ticket-id="" data-replacement-url="">Retired</div>';
  const retired = exportFixture(
    raw,
    pageHtml('<p>A retired body.</p>', {
      status: 'retired',
      banner: retiredBanner,
    }),
    'retired-fixture'
  );
  assert.equal(retired.metadata.status, 'retired');
  assert.equal(retired.metadata.replacementUrl, null);

  assert.throws(
    () =>
      exportFixture(
        raw,
        pageHtml('<p>A retired body.</p>', {
          slug: 'en-fixture',
          lang: 'en',
          status: 'deprecated',
          replacementTicketId: 'GP-1000',
          replacementUrl: replacement,
          banner: goodBanner.replace('data-status="deprecated"', 'data-status="retired"'),
        }),
        'en-fixture',
        enJson
      ),
    /status marker and visible banner disagree/
  );
  assert.throws(
    () => exportFixture(raw, pageHtml('<p>A body.</p>', { status: '' }), 'missing-status'),
    /status marker is invalid/
  );
});

// ─── taken-down（openspec: post-takedown）────────────────────────────────
// The copy comes from src/lib/tombstone-copy.mjs and is compared word for word
// only in tests/tombstone-copy.test.ts; these tests pin how the exporter lays
// it out and escapes it.
function takenDownRaw({ ticketId = 'GP-273', lang = 'zh-tw', author = 'Brent Fitzgerald' } = {}) {
  return `---
ticketId: ${ticketId}
title: Fixture title
summary: "${getNeutralSummary({ ticketId, lang })}"
originalDate: "2026-08-10"
translatedDate: "2026-08-13"
source: Fixture source
sourceUrl: https://www.example.com/source
${author ? `author: ${author}\n` : ''}lang: ${lang}
tags: [testing]
status: taken-down
takenDownAt: "2026-09-27"
sourceTitle: The human is the loop
---
`;
}

function tombstoneHtml({
  slug = 'fixture',
  lang = 'zh-tw',
  status = 'taken-down',
  series = 'GP',
  tombstones = 1,
  extra = '',
  afterArticle = '',
  sourceTitle = 'The human is the loop',
  robots = '<meta name="robots" content="noindex">',
} = {}) {
  const prefix = lang === 'en' ? '/en/posts/' : '/posts/';
  const canonical = `https://gu-log.vercel.app${prefix}${slug}`;
  const heading = getTombstoneHeading({ ticketId: `${series}-1`, lang, title: 'Fixture title' });
  const tombstone = `<div data-post-tombstone data-tombstone-series="${series}">
        <h1>${heading}</h1>
        <p>(－\u2060人\u2060－)</p>
        <a href="https://www.example.com/source"><span>${sourceTitle}</span></a>
      </div>`;
  return `<!doctype html>
<html>
  <head>
    ${robots}
    <link rel="alternate" type="text/markdown" href="${canonical}.md" data-post-markdown-alternate>
  </head>
  <body>
    <article
      data-post-representation
      data-post-slug="${slug}"
      data-post-lang="${lang}"
      data-post-status="${status}"
      data-replacement-ticket-id=""
      data-replacement-url=""
    >
      ${tombstone.repeat(tombstones)}
      ${extra}
    </article>
    ${afterArticle}
  </body>
</html>`;
}

function takenDownJson(raw, overrides = {}) {
  const lang = raw.includes('lang: en') ? 'en' : 'zh-tw';
  const ticketId = raw.match(/^ticketId: (\S+)$/m)[1];
  const summary = raw.match(/^summary: "(.*)"$/m)[1];
  return postJson(raw, {
    ticketId,
    lang,
    summary,
    translatedDate: '2026-08-13',
    originalDate: '2026-08-10',
    sourceUrl: 'https://www.example.com/source',
    ...overrides,
  });
}

/** Copy and stone lines of a fixture tombstone, straight from the copy module. */
function tombstoneOf(ticketId, lang) {
  const [owner, epitaph, dates, rest] = getTombstoneStoneLines({
    ticketId,
    lang,
    translatedDate: '2026-08-13',
    takenDownAt: '2026-09-27',
  });
  return { copy: getTombstoneCopy({ ticketId, lang }), owner, epitaph, dates, rest };
}

test('taken-down posts export tombstone Markdown built from copy and frontmatter only', () => {
  const raw = takenDownRaw();
  const result = exportFixture(raw, tombstoneHtml(), 'tombstone-fixture', takenDownJson(raw));
  const { copy, owner, epitaph, dates, rest } = tombstoneOf('GP-273', 'zh-tw');

  assert.equal(result.metadata.status, 'taken-down');
  assert.equal(result.metadata.replacementTicketId, null);
  assert.equal(result.metadata.replacementUrl, null);
  assert.equal(result.metadata.summary, copy.neutralSummary);
  const body = result.markdown.replace(/^---\n[\s\S]*?\n---\n/, '');
  // One stone line (zh-tw joins owner and epitaph without a space; parts are
  // separated by " · "), the bubble title, one paragraph per bubble line, the
  // card label linking to the source, the source title and the byline.
  const escaped = (line) => line.replaceAll('_', '\\_');
  assert.equal(
    body,
    [
      '',
      '# Fixture title',
      '',
      '> **狀態：taken-down。**',
      '',
      '> **來源:** [Fixture source](https://www.example.com/source) · Brent Fitzgerald · Human-authored note',
      '',
      `${owner}${epitaph} · ${dates} · ${rest}`,
      '',
      `**${copy.bubbleTitle}**`,
      '',
      ...copy.bubbleLines.flatMap((line) => [escaped(line), '']),
      `[${copy.cardLabel}](https://www.example.com/source)`,
      '',
      'The human is the loop',
      '',
      'Brent Fitzgerald · example.com',
      '',
    ].join('\n')
  );
  // The kaomoji's underscore is escaped so Markdown does not read it as emphasis.
  assert.match(body, /ಥ\\_ಥ/);
});

test('English MP tombstone uses the source label and a domain-only byline without author', () => {
  const raw = takenDownRaw({ ticketId: 'MP-114', lang: 'en', author: '' });
  const result = exportFixture(
    raw,
    tombstoneHtml({ slug: 'en-fixture', lang: 'en', series: 'MP' }),
    'en-mp-tombstone',
    takenDownJson(raw, { slug: 'en-fixture', url: '/en/posts/en-fixture' })
  );
  const { copy, owner, epitaph, dates, rest } = tombstoneOf('MP-114', 'en');
  const lines = result.markdown.split('\n');
  assert.match(result.markdown, /> \*\*Status: taken-down\.\*\*/);
  // English joins the stone's owner and epitaph with a space.
  for (const line of [
    `${owner} ${epitaph} · ${dates} · ${rest}`,
    `[${copy.cardLabel}](https://www.example.com/source)`,
    'example.com',
  ]) {
    assert.ok(lines.includes(line), `missing line: ${line}`);
  }
  assert.doesNotMatch(result.markdown, /\u2060|\u00a0/);
});

test('taken-down export fails closed when frontmatter, marker and tombstone disagree', () => {
  const raw = takenDownRaw();
  const json = takenDownJson(raw);
  const run = (overrides) =>
    serializeMarkdownArtifact({
      sourceName: 'bad-tombstone',
      rawMdx: raw,
      postJson: json,
      ...overrides,
    });

  assert.throws(
    () => run({ html: tombstoneHtml({ status: 'published' }) }),
    /taken-down status disagrees/
  );
  assert.throws(() => {
    const liveRaw = rawPost('\nLive body.\n');
    exportFixture(liveRaw, tombstoneHtml(), 'marker-only');
  }, /taken-down status disagrees/);
  assert.throws(() => run({ html: tombstoneHtml({ tombstones: 0 }) }), /exactly one tombstone/);
  assert.throws(() => run({ html: tombstoneHtml({ tombstones: 2 }) }), /exactly one tombstone/);
  for (const leak of [
    { extra: '<div class="post-content"><p>leak</p></div>' },
    { afterArticle: '<div class="post-content"><p>leak</p></div>' },
  ]) {
    assert.throws(() => run({ html: tombstoneHtml(leak) }), /must not render post-content/);
  }
  assert.throws(
    () =>
      run({
        html: tombstoneHtml({ extra: '<div data-post-status-banner data-status="retired"></div>' }),
      }),
    /must not render a status banner/
  );
  assert.throws(() => run({ html: tombstoneHtml({ robots: '' }) }), /content="noindex"/);
  assert.throws(
    () => run({ html: tombstoneHtml({ robots: '<meta name="robots" content="index">' }) }),
    /content="noindex"/
  );
  assert.throws(
    () => run({ postJson: { ...json, body: '\n' }, html: tombstoneHtml() }),
    /JSON body must be an empty string/
  );
  assert.throws(() => run({ html: tombstoneHtml({ series: 'MP' }) }), /series marker/);
  assert.throws(() => run({ html: tombstoneHtml({ sourceTitle: 'Other' }) }), /sourceTitle/);
  assert.throws(
    () =>
      run({
        postJson: { ...json, headings: [{ depth: 2, slug: 'x', text: 'X' }] },
        html: tombstoneHtml(),
      }),
    /headings must be empty/
  );
  assert.throws(
    () => run({ postJson: { ...json, summary: 'Old summary' }, html: tombstoneHtml() }),
    /neutral sentence/
  );

  const leftover = `${raw}\nLeftover translation.\n`;
  assert.throws(
    () => exportFixture(leftover, tombstoneHtml(), 'leftover-body', takenDownJson(leftover)),
    /raw MDX body must be empty/
  );
});

test('JSON v2 keys/body remain exact and reject a synthetic status field', () => {
  const raw = rawPost('\nBody stays raw.\n');
  const json = postJson(raw);
  assert.deepEqual(Object.keys(json).sort(), POST_JSON_V2_KEYS);
  assert.doesNotThrow(() => assertPostJsonV2(json, raw, { sourceName: 'fixture' }));
  assert.throws(
    () => assertPostJsonV2({ ...json, status: 'published' }, raw, { sourceName: 'fixture' }),
    /post JSON v2 keys changed/
  );
});

test('rendered links fail closed on unsafe URL protocols', () => {
  const raw = rawPost('\n[unsafe](javascript:alert(1))\n');
  assert.throws(
    () =>
      exportFixture(raw, pageHtml('<p><a href="javascript:alert(1)">unsafe</a></p>'), 'unsafe-url'),
    /unsupported protocol/
  );
});

test('source, rendered, and replacement URLs reject control characters before parsing', () => {
  const raw = rawPost('\nA body.\n');
  assert.throws(
    () =>
      exportFixture(
        raw,
        pageHtml('<p>A body.</p>'),
        'source-control-url',
        postJson(raw, { sourceUrl: 'https://example.com/a\nb' })
      ),
    /source URL contains a control character/
  );
  assert.throws(
    () =>
      exportFixture(
        raw,
        pageHtml('<p><a href="https://example.com/a&#x9;b">unsafe</a></p>'),
        'rendered-control-url'
      ),
    /rendered link href contains a control character/
  );
  assert.throws(
    () =>
      exportFixture(
        raw,
        pageHtml('<p>A body.</p>', {
          status: 'deprecated',
          replacementTicketId: 'GP-1000',
          replacementUrl: 'https://gu-log.vercel.app/posts/a\nb',
          banner:
            '<div data-post-status-banner data-status="deprecated" data-replacement-ticket-id="GP-1000" data-replacement-url="https://gu-log.vercel.app/posts/a&#xA;b">Deprecated</div>',
        }),
        'replacement-control-url'
      ),
    /article replacement URL contains a control character/
  );
});

test('atomic writer preserves the prior artifact when the temporary write fails', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'post-markdown-exporter-'));
  const outputPath = path.join(directory, 'fixture.md');
  try {
    await fs.writeFile(outputPath, 'previous');
    await assert.rejects(() => writeMarkdownArtifactAtomically(outputPath, { invalid: true }));
    assert.equal(await fs.readFile(outputPath, 'utf8'), 'previous');
    assert.deepEqual(await fs.readdir(directory), ['fixture.md']);

    await writeMarkdownArtifactAtomically(outputPath, 'replacement');
    assert.equal(await fs.readFile(outputPath, 'utf8'), 'replacement');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
