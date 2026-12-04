import assert from 'node:assert/strict';
import test from 'node:test';

import { serializeMarkdownArtifact } from '../scripts/lib/post-markdown-exporter.mjs';
import { pageHtml, postJson, rawPost } from './helpers/post-markdown-fixtures.mjs';

test('quiz inline code survives as Markdown code spans while plain text stays escaped', () => {
  const raw = rawPost(`
import LevelUpQuiz from '../../components/LevelUpQuiz.astro';

<LevelUpQuiz question="Why \`--json\`?" options={[{ label: "A", text: "\`Key\` or *star*" }]} answer="A" explanation="Pipe to \`jq\`." />
`);
  const html = pageHtml(`
    <div class="levelup-quiz" data-quiz-id="quiz-code" data-markdown-adapter="level-up-quiz" data-answer="A">
      <div class="quiz-header"><span class="quiz-label">Quiz</span></div>
      <p class="quiz-question">Why <code>--json</code>?</p>
      <div class="quiz-options"><button class="quiz-option" data-label="A" type="button"><span class="option-label">A</span><span class="option-text"> <code>Key</code> or *star* </span></button></div>
      <div class="quiz-result" aria-live="polite">
        <div class="result-correct" hidden><strong>Correct</strong><p class="result-explanation">Pipe to <code>jq</code>.</p></div>
        <div class="result-wrong" hidden><strong>Wrong</strong><p class="result-answer">Answer: <strong>A</strong></p><p class="result-explanation">Pipe to <code>jq</code>.</p></div>
      </div>
    </div>
  `);
  const { markdown } = serializeMarkdownArtifact({
    rawMdx: raw,
    postJson: postJson(raw),
    html,
    sourceName: 'quiz-inline-code',
  });

  assert.ok(markdown.includes('**Quiz:** Why `--json`?'), markdown);
  assert.ok(markdown.includes('- A. `Key` or \\*star\\*'), markdown);
  assert.ok(markdown.includes('**Answer:** A — Pipe to `jq`.'), markdown);
});
