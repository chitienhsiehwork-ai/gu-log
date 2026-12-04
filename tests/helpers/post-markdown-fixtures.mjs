// post-markdown exporter 測試共用的假文章：MDX 原文、post.json 與 rendered 頁面外殼。

export function rawPost(body, extraFrontmatter = '') {
  return `---
ticketId: GP-999
title: Fixture title
summary: Fixture summary
originalDate: 2026-01-02
translatedDate: 2026-01-03
source: Fixture source
sourceUrl: https://example.com/source
author: Fixture Author
lang: zh-tw
tags: [testing]
${extraFrontmatter}---
${body}`;
}

function rawBody(rawMdx) {
  return rawMdx.replace(/^---\n[\s\S]*?\n---\n/, '');
}

export function postJson(rawMdx, overrides = {}) {
  return {
    schemaVersion: 2,
    slug: 'fixture',
    ticketId: 'GP-999',
    url: '/posts/fixture',
    title: 'Fixture title',
    summary: 'Fixture summary',
    tags: ['testing'],
    lang: 'zh-tw',
    originalDate: '2026-01-02',
    translatedDate: '2026-01-03',
    source: 'Fixture source',
    sourceUrl: 'https://example.com/source',
    authorshipNote: 'Human-authored note',
    translatedBy: null,
    headings: [],
    body: rawBody(rawMdx),
    ...overrides,
  };
}

export function pageHtml(
  content,
  {
    slug = 'fixture',
    lang = 'zh-tw',
    status = 'published',
    replacementTicketId = '',
    replacementUrl = '',
    banner = '',
  } = {}
) {
  const prefix = lang === 'en' ? '/en/posts/' : '/posts/';
  const canonical = `https://gu-log.vercel.app${prefix}${slug}`;
  return `<!doctype html>
<html>
  <head>
    <link rel="alternate" type="text/markdown" href="${canonical}.md" data-post-markdown-alternate>
  </head>
  <body>
    <article
      data-post-representation
      data-post-slug="${slug}"
      data-post-lang="${lang}"
      data-post-status="${status}"
      data-replacement-ticket-id="${replacementTicketId}"
      data-replacement-url="${replacementUrl}"
    >
      ${banner}
      <div class="post-content">${content}</div>
    </article>
  </body>
</html>`;
}
