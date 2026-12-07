import assert from 'node:assert/strict';
import test from 'node:test';

import { fromHtml } from 'hast-util-from-html';

import { assertRenderedAdapterDomContract } from '../scripts/lib/post-markdown-dom-contract.mjs';

function fixture(markup) {
  const tree = fromHtml(markup, { fragment: true });
  return tree.children.find((child) => child.type === 'element');
}

const FIXTURES = {
  'mogu-note': `
    <blockquote class="mogu-note" data-mogu-note data-markdown-adapter="mogu-note"
      data-has-summary="false" data-astro-cid-fixture>
      <strong class="mogu-prefix">
        <a href="/glossary#mogu" class="mogu-prefix-link" aria-label="Mogu glossary">
          <img src="/mogu-picks-icon.png" alt="" class="mogu-prefix-icon" width="20" height="20">
          <span>Mogu</span>
        </a>
        <span> says:</span>
      </strong>
      <div class="mogu-note-content" id="mogu-note-content-1">
        <p><a href="/safe">Authored content</a></p>
      </div>
    </blockquote>`,
  'shroomdog-note': `
    <blockquote class="shroomdog-note" data-shroomdog-note
      data-markdown-adapter="shroomdog-note" data-auto-fold="false"
      data-collapse-threshold="260" data-min-expandable-overflow="72">
      <strong class="shroomdog-prefix">
        <img src="/shroomdog-icon-128.png" alt="ShroomDog"
          class="shroomdog-prefix-icon" width="22" height="22">
        ShroomDog says:
      </strong>
      <div class="shroomdog-note-content" id="shroomdog-note-content-1">
        <p>Authored content</p>
      </div>
    </blockquote>`,
  toggle: `
    <div class="toggle-container" data-open="false" data-markdown-adapter="toggle">
      <button class="toggle-header" aria-expanded="false" data-astro-cid-fixture>
        <span class="toggle-icon"></span>
        <span class="toggle-title">Details</span>
      </button>
      <div class="toggle-wrapper">
        <div class="toggle-inner">
          <div class="toggle-content"><p>Authored content</p></div>
        </div>
      </div>
    </div>`,
  'level-up-progress': `
    <div class="levelup-progress" data-markdown-adapter="level-up-progress">
      <div class="progress-header">
        <span class="progress-level">Level 1 / 2</span>
      </div>
      <div class="progress-bar-track" role="progressbar"
        aria-valuenow="1" aria-valuemin="0" aria-valuemax="2">
        <div class="progress-bar-fill" style="width: 50%"></div>
      </div>
      <div class="progress-percentage">50%</div>
    </div>`,
  'level-up-quiz': `
    <div class="levelup-quiz" data-quiz-id="quiz-one" data-answer="A"
      data-markdown-adapter="level-up-quiz">
      <div class="quiz-header">
        <span class="quiz-label">Quiz</span>
      </div>
      <p class="quiz-question">Question?</p>
      <div class="quiz-options">
        <button class="quiz-option" data-label="A" type="button">
          <span class="option-label">A</span>
          <span class="option-text">Answer</span>
        </button>
      </div>
      <div class="quiz-result" aria-live="polite">
        <div class="result-correct" hidden>
          <strong>Correct</strong>
          <p class="result-explanation">Explanation</p>
        </div>
        <div class="result-wrong" hidden>
          <strong>Wrong</strong>
          <p class="result-answer">Answer: <strong>A</strong></p>
          <p class="result-explanation">Explanation</p>
        </div>
      </div>
    </div>`,
  'analogy-box': `
    <aside class="analogy-box" role="note" data-markdown-adapter="analogy-box">
      <div class="analogy-header">
        <span class="analogy-title">Analogy</span>
        <span class="analogy-badge">Badge</span>
      </div>
      <div class="analogy-content"><p>Authored content</p></div>
    </aside>`,
  mermaid: `
    <div class="mermaid-wrapper" data-markdown-adapter="mermaid">
      <div class="mermaid-scroll">
        <div class="mermaid-source" style="display:none;" data-mermaid>graph TD</div>
        <div class="mermaid-render" data-loading-label="Loading diagram..."></div>
      </div>
      <button type="button" class="mermaid-expand-btn" aria-label="Expand"
        aria-haspopup="dialog" title="Zoom">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path>
        </svg>
      </button>
    </div>`,
  'post-image': `
    <figure class="post-image" data-post-image data-markdown-adapter="post-image">
      <button type="button" class="post-image-open" aria-label="Enlarge"
        aria-haspopup="dialog" aria-controls="post-image-1-dialog" data-post-image-open>
        <img src="/image.webp" alt="Meaningful alt" loading="lazy" decoding="async"
          width="1200" height="520">
        <span class="post-image-zoom-hint" aria-hidden="true">Zoom</span>
      </button>
      <div id="post-image-1-dialog" class="post-image-dialog" role="dialog"
        aria-modal="true" aria-label="Enlarge" hidden data-post-image-dialog>
        <div class="post-image-dialog-surface" data-post-image-surface>
          <button type="button" class="post-image-close" aria-label="Close"
            data-post-image-close>Close</button>
          <div class="post-image-dialog-scroll" data-post-image-scroll>
            <img class="post-image-dialog-img" alt="Meaningful alt"
              data-full-src="/image.png" draggable="false" decoding="async"
              data-post-image-expanded-img>
          </div>
        </div>
      </div>
    </figure>`,
  'post-video': `
    <figure class="post-video" data-post-video data-markdown-adapter="post-video">
      <video controls loop playsinline preload="none" poster="https://example.com/poster.jpg"
        width="720" height="548" aria-label="Meaningful video label">
        <source src="https://example.com/video.mp4" type="video/mp4">
        <a href="https://example.com/video.mp4">Open the original MP4 video</a>
      </video>
    </figure>`,
  'diff-block': `
    <div class="diff-block" data-markdown-adapter="diff-block">
      <div class="diff-panel diff-before">
        <div class="diff-header diff-header--before">
          <span class="diff-icon">x</span>
          <span class="diff-label">Before</span>
        </div>
        <div class="diff-body">Old</div>
      </div>
      <div class="diff-panel diff-after">
        <div class="diff-header diff-header--after">
          <span class="diff-icon">yes</span>
          <span class="diff-label">After</span>
        </div>
        <div class="diff-body">New</div>
      </div>
    </div>`,
  'feel-diff': `
    <figure class="feel-diff" data-markdown-adapter="feel-diff" data-scenario="coyote"
      data-lang="zh" data-astro-cid-fixture>
      <figcaption class="feel-diff-head">
        <span class="feel-diff-title">Knows <code>coyote time</code>?</span>
        <button type="button" class="feel-diff-switch" role="switch" aria-checked="false">
          <span class="feel-diff-off">No</span><span class="feel-diff-on">Yes</span>
        </button>
      </figcaption>
      <canvas class="feel-diff-canvas" tabindex="0" aria-label="Tap" data-start="Start"></canvas>
      <p class="feel-diff-hint">Tap to jump.</p>
    </figure>`,
  'web-lab': `
    <figure class="web-lab" data-markdown-adapter="web-lab" data-scenario="read" data-lang="zh">
      <figcaption class="web-lab-head">
        <span class="web-lab-title">Read</span><span class="web-lab-hint">Press play</span>
      </figcaption>
      <div class="web-lab-route"><div class="web-lab-stage"></div><button>Play</button></div>
      <ol class="web-lab-text" hidden>
        <li data-edges="phone-gate -gate-fn" data-color="blue"><strong>Page</strong> Knock <code>/api/data</code>.</li>
        <li data-pulse="fn" data-color="gold"><strong>Function</strong> Wakes up.</li>
      </ol>
    </figure>`,
};

for (const [adapter, markup] of Object.entries(FIXTURES)) {
  test(`${adapter} accepts its legal minimal DOM fixture`, () => {
    assert.doesNotThrow(() =>
      assertRenderedAdapterDomContract(fixture(markup), {
        sourceName: `${adapter}.html`,
      })
    );
  });

  test(`${adapter} rejects an unknown direct child`, () => {
    const root = fixture(markup);
    root.children.push(fixture('<div class="new-visible-semantic">drift</div>'));
    assert.throws(
      () =>
        assertRenderedAdapterDomContract(root, {
          sourceName: `${adapter}.html`,
        }),
      /unknown direct child <div\.new-visible-semantic>/
    );
  });

  test(`${adapter} rejects an unknown attribute`, () => {
    const root = fixture(markup);
    root.properties.dataUnknownSemantic = 'drift';
    assert.throws(
      () =>
        assertRenderedAdapterDomContract(root, {
          sourceName: `${adapter}.html`,
        }),
      /unknown attribute dataUnknownSemantic/
    );
  });
}

test('level-up-quiz text nodes accept inline code but no other markup', () => {
  const withCode = FIXTURES['level-up-quiz']
    .replace(
      '<p class="quiz-question">Question?</p>',
      '<p class="quiz-question">Why <code>--json</code>?</p>'
    )
    .replace(
      '<span class="option-text">Answer</span>',
      '<span class="option-text"><code>Key</code></span>'
    )
    .replaceAll(
      '<p class="result-explanation">Explanation</p>',
      '<p class="result-explanation">Pipe it to <code>jq</code>.</p>'
    );
  assert.doesNotThrow(() =>
    assertRenderedAdapterDomContract(fixture(withCode), { sourceName: 'quiz-code.html' })
  );

  const withEmphasis = FIXTURES['level-up-quiz'].replace(
    '<p class="quiz-question">Question?</p>',
    '<p class="quiz-question">Why <em>this</em>?</p>'
  );
  assert.throws(
    () => assertRenderedAdapterDomContract(fixture(withEmphasis), { sourceName: 'quiz-em.html' }),
    /unknown direct child <em>/
  );
});

test('the four authored content roots stay opaque to their adapter contract', () => {
  const cases = [
    ['mogu-note', 'mogu-note-content'],
    ['shroomdog-note', 'shroomdog-note-content'],
    ['toggle', 'toggle-content'],
    ['analogy-box', 'analogy-content'],
  ];

  for (const [adapter, className] of cases) {
    const root = fixture(FIXTURES[adapter]);
    const queue = [root];
    let contentRoot;
    while (queue.length > 0) {
      const candidate = queue.shift();
      if (candidate.properties?.className?.includes(className)) {
        contentRoot = candidate;
        break;
      }
      queue.push(...(candidate.children ?? []).filter((child) => child.type === 'element'));
    }
    assert.ok(contentRoot);
    contentRoot.children.push(
      fixture('<div class="new-visible-semantic" surprise="allowed-here"></div>')
    );
    assert.doesNotThrow(() => assertRenderedAdapterDomContract(root, { sourceName: adapter }));
  }
});

test('mogu-note accepts the complete optional summary and toggle branch', () => {
  const root = fixture(FIXTURES['mogu-note']);
  root.properties.dataHasSummary = 'true';
  const contentIndex = root.children.findIndex(
    (child) =>
      child.type === 'element' && child.properties?.className?.includes('mogu-note-content')
  );
  root.children.splice(
    contentIndex,
    0,
    fixture(
      '<div class="mogu-note-summary" hidden><span class="mogu-note-summary-label">Short</span><p>Summary</p></div>'
    )
  );
  root.children.push(
    fixture(
      '<button class="mogu-note-toggle" type="button" aria-expanded="false" aria-controls="mogu-note-content-1" data-label-expand="Expand full note" data-label-collapse="Collapse" hidden><span class="mogu-note-toggle-icon" aria-hidden="true">v</span><span class="mogu-note-toggle-label">Expand full note</span></button>'
    )
  );
  assert.doesNotThrow(() => assertRenderedAdapterDomContract(root));
});

test('Toggle rejects the review evidence inserted at the adapter root', () => {
  const root = fixture(FIXTURES.toggle);
  root.children.splice(1, 0, fixture('<div class="new-visible-semantic">visible drift</div>'));
  assert.throws(
    () => assertRenderedAdapterDomContract(root, { sourceName: 'toggle-review.html' }),
    /toggle-review\.html: rendered adapter DOM contract violation/
  );
});

test('structured adapter nodes reject unregistered visible direct text', () => {
  const root = fixture(FIXTURES.toggle);
  root.children.splice(1, 0, { type: 'text', value: 'IMPORTANT LOST TEXT' });
  assert.throws(
    () => assertRenderedAdapterDomContract(root, { sourceName: 'toggle-text-review.html' }),
    /unknown direct text "IMPORTANT LOST TEXT"/
  );
  root.children.splice(1, 1);

  const wrapper = root.children.find(
    (child) => child.type === 'element' && child.properties?.className?.includes('toggle-wrapper')
  );
  wrapper.children.unshift({ type: 'text', value: 'WRAPPER TEXT WOULD BE LOST' });
  assert.throws(
    () => assertRenderedAdapterDomContract(root, { sourceName: 'toggle-wrapper-review.html' }),
    /unknown direct text "WRAPPER TEXT WOULD BE LOST"/
  );
});

test('feel-diff accepts the button panel in place of the canvas, and its controls stay opaque', () => {
  const panel = FIXTURES['feel-diff'].replace(
    /<canvas[^>]*><\/canvas>/,
    '<div class="feel-diff-panel"><button data-act="send">Send</button><ol></ol></div>'
  );
  assert.doesNotThrow(() =>
    assertRenderedAdapterDomContract(fixture(panel), { sourceName: 'feel-diff-panel.html' })
  );
});

test('web-lab draws the body its scenario asks for, and its step list stays plain text', () => {
  const css = FIXTURES['web-lab']
    .replace('data-scenario="read"', 'data-scenario="css"')
    .replace('class="web-lab-route"', 'class="web-lab-css"');
  assert.doesNotThrow(() =>
    assertRenderedAdapterDomContract(fixture(css), { sourceName: 'web-lab-css.html' })
  );

  const mismatch = FIXTURES['web-lab'].replace('data-scenario="read"', 'data-scenario="css"');
  assert.throws(
    () => assertRenderedAdapterDomContract(fixture(mismatch), { sourceName: 'web-lab-mix.html' }),
    /web-lab body disagrees with data-scenario/
  );

  const link = FIXTURES['web-lab'].replace('Wakes up.', '<a href="/x">Wakes</a> up.');
  assert.throws(
    () => assertRenderedAdapterDomContract(fixture(link), { sourceName: 'web-lab-link.html' }),
    /unknown direct child <a>/
  );
});
