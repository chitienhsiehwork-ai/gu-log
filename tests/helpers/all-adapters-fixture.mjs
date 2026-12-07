// 「每一個登記過的 adapter 都投影得出來」那個測試用的 MDX 原文和 rendered HTML。
// 元件一多，這兩大段放在測試檔裡會讓測試檔超過檔案大小門檻，所以搬來這裡。
// 新增 MDX 元件時，三段都要補：MDX 裡用一次、HTML 裡放一份 rendered 的樣子、預期的 Markdown。

export const ALL_ADAPTERS_MDX = `
import MoguNote from '../../components/MoguNote.astro';
import ShroomDogNote from '../../components/ShroomDogNote.astro';
import Toggle from '../../components/Toggle.astro';
import LevelUpProgress from '../../components/LevelUpProgress.astro';
import LevelUpQuiz from '../../components/LevelUpQuiz.astro';
import AnalogyBox from '../../components/AnalogyBox.astro';
import Mermaid from '../../components/Mermaid.astro';
import PostImage from '../../components/PostImage.astro';
import PostVideo from '../../components/PostVideo.astro';
import DiffBlock from '../../components/DiffBlock.astro';
import FeelDiff from '../../components/FeelDiff.astro';
import WebLab from '../../components/WebLab.astro';
import fixtureImage from '../../assets/posts/fixture.png';

<MoguNote>Mogu body</MoguNote>
<ShroomDogNote>Dog body</ShroomDogNote>
<Toggle title="Details">Toggle body</Toggle>
<LevelUpProgress current={2} total={4} title="Course" />
<LevelUpQuiz question="Question?" options={[{ label: "A", text: "Option" }]} answer="A" explanation="Because." />
<AnalogyBox title="Analogy">Analogy body</AnalogyBox>
<Mermaid chart={\`graph TD\nA-->B\`} caption="Diagram" />
<PostImage src={fixtureImage} alt="Fixture image" caption="Caption" />
<PostVideo src="https://example.com/video.mp4" poster="https://example.com/poster.jpg" label="Fixture video" width={720} height={548} />
<DiffBlock before="old" after="new" />
<FeelDiff scenario="coyote" />
<WebLab scenario="read" />

<a class="artifact-callout" href="/artifacts/demo/">
  <span class="artifact-callout__icon-wrap">
    <span class="artifact-callout__icon" aria-hidden="true">↗</span>
    <span class="artifact-callout__tap">open</span>
  </span>
  <span class="artifact-callout__body">
    <span class="artifact-callout__label">demo</span>
    <strong>Artifact title</strong>
    <span class="artifact-callout__meta">no API</span>
    <span class="artifact-callout__cta">
      <span>open it</span>
      <span aria-hidden="true">→</span>
    </span>
  </span>
</a>
`;

export const ALL_ADAPTERS_HTML = `
    <blockquote class="mogu-note" data-mogu-note data-markdown-adapter="mogu-note" data-has-summary="true">
      <strong class="mogu-prefix">
        <a href="/glossary#mogu" class="mogu-prefix-link" aria-label="Mogu glossary">
          <img src="/mogu-picks-icon.png" alt="" class="mogu-prefix-icon" width="20" height="20">
          <span>Mogu</span>
        </a>
        <span>:</span>
      </strong>
      <div class="mogu-note-summary" hidden><span class="mogu-note-summary-label">Short</span><p>duplicate summary</p></div>
      <div class="mogu-note-content" id="mogu-note-content-all"><p>Mogu body</p></div>
      <button class="mogu-note-toggle" type="button" aria-expanded="false" aria-controls="mogu-note-content-all" data-label-expand="Expand full note" data-label-collapse="Collapse" hidden>
        <span class="mogu-note-toggle-icon" aria-hidden="true">v</span>
        <span class="mogu-note-toggle-label">Expand full note</span>
      </button>
    </blockquote>
    <blockquote class="shroomdog-note" data-shroomdog-note data-markdown-adapter="shroomdog-note"
      data-auto-fold="false" data-collapse-threshold="260" data-min-expandable-overflow="72">
      <strong class="shroomdog-prefix">
        <img src="/shroomdog-icon-128.png" alt="ShroomDog" class="shroomdog-prefix-icon" width="22" height="22">
        ShroomDog:
      </strong>
      <div class="shroomdog-note-content" id="shroomdog-note-content-all"><p>Dog body</p></div>
    </blockquote>
    <div class="toggle-container" data-open="false" data-markdown-adapter="toggle">
      <button class="toggle-header" aria-expanded="false">
        <span class="toggle-icon"></span><span class="toggle-title">Details</span>
      </button>
      <div class="toggle-wrapper"><div class="toggle-inner"><div class="toggle-content"><p>Toggle body</p></div></div></div>
    </div>
    <div class="levelup-progress" data-markdown-adapter="level-up-progress">
      <div class="progress-header"><span class="progress-level">Level 2 / 4</span><span class="progress-title">Course</span></div>
      <div class="progress-bar-track" role="progressbar" aria-valuenow="2" aria-valuemin="0" aria-valuemax="4">
        <div class="progress-bar-fill" style="width: 50%"></div>
      </div>
      <div class="progress-percentage">50%</div>
    </div>
    <div class="levelup-quiz" data-quiz-id="quiz-all" data-markdown-adapter="level-up-quiz" data-answer="A">
      <div class="quiz-header"><span class="quiz-label">Quiz</span></div>
      <p class="quiz-question">Question?</p>
      <div class="quiz-options"><button class="quiz-option" data-label="A" type="button"><span class="option-label">A</span><span class="option-text">Option</span></button></div>
      <div class="quiz-result" aria-live="polite">
        <div class="result-correct" hidden><strong>Correct</strong><p class="result-explanation">Because.</p></div>
        <div class="result-wrong" hidden><strong>Wrong</strong><p class="result-answer">Answer: <strong>A</strong></p><p class="result-explanation">duplicate explanation</p></div>
      </div>
    </div>
    <aside class="analogy-box" role="note" data-markdown-adapter="analogy-box">
      <div class="analogy-header"><span class="analogy-title">Analogy</span><span class="analogy-badge">Badge</span></div>
      <div class="analogy-content"><p>Analogy body</p></div>
    </aside>
    <div class="mermaid-wrapper" data-markdown-adapter="mermaid">
      <div class="mermaid-scroll"><div class="mermaid-source" style="display:none;" data-mermaid>graph TD\nA--&gt;B</div><div class="mermaid-render" data-loading-label="Loading diagram..."></div></div>
      <p class="mermaid-caption">Diagram</p>
      <button type="button" class="mermaid-expand-btn" aria-label="Expand" aria-haspopup="dialog" title="Zoom"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path></svg></button>
    </div>
    <div class="mermaid-overlay"><button class="mermaid-close-btn">hidden close</button></div>
    <figure class="post-image" data-post-image data-markdown-adapter="post-image">
      <button type="button" class="post-image-open" aria-label="Enlarge" aria-haspopup="dialog" aria-controls="post-image-all-dialog" data-post-image-open>
        <img src="/_astro/fixture.hash.png" alt="Fixture image" loading="lazy" decoding="async" width="1200" height="520" aria-describedby="post-image-all-caption">
        <span class="post-image-zoom-hint" aria-hidden="true">Zoom</span>
      </button>
      <figcaption id="post-image-all-caption">Caption</figcaption>
      <div id="post-image-all-dialog" class="post-image-dialog" role="dialog" aria-modal="true" aria-label="Enlarge" aria-describedby="post-image-all-caption" hidden data-post-image-dialog>
        <div class="post-image-dialog-surface" data-post-image-surface>
          <button type="button" class="post-image-close" aria-label="Close" data-post-image-close>Close</button>
          <div class="post-image-dialog-scroll" data-post-image-scroll><img class="post-image-dialog-img" alt="Fixture image" data-full-src="/duplicate.png" draggable="false" decoding="async" aria-describedby="post-image-all-caption" data-post-image-expanded-img></div>
          <p class="post-image-dialog-caption">Caption</p>
        </div>
      </div>
    </figure>
    <figure class="post-video" data-post-video data-markdown-adapter="post-video">
      <video controls loop playsinline preload="none" poster="https://example.com/poster.jpg" width="720" height="548" aria-label="Fixture video">
        <source src="https://example.com/video.mp4" type="video/mp4">
        <a href="https://example.com/video.mp4">Open the original MP4 video</a>
      </video>
    </figure>
    <div class="diff-block" data-markdown-adapter="diff-block">
      <div class="diff-panel diff-before"><div class="diff-header diff-header--before"><span class="diff-icon">x</span><span class="diff-label">Before</span></div><div class="diff-body">old</div></div>
      <div class="diff-panel diff-after"><div class="diff-header diff-header--after"><span class="diff-icon">yes</span><span class="diff-label">After</span></div><div class="diff-body">new</div></div>
    </div>
    <figure class="feel-diff" data-markdown-adapter="feel-diff" data-scenario="coyote" data-lang="zh">
      <figcaption class="feel-diff-head">
        <span class="feel-diff-title">Knows <code>coyote time</code>?</span>
        <button type="button" class="feel-diff-switch" role="switch" aria-checked="false"><span class="feel-diff-off">No</span><span class="feel-diff-on">hidden on</span></button>
      </figcaption>
      <canvas class="feel-diff-canvas" tabindex="0" aria-label="Tap" data-start="Start"></canvas>
      <p class="feel-diff-hint">Tap to jump.</p>
    </figure>
    <figure class="web-lab" data-markdown-adapter="web-lab" data-scenario="read" data-lang="zh">
      <figcaption class="web-lab-head"><span class="web-lab-title">Read /api/data</span><span class="web-lab-hint">hidden hint</span></figcaption>
      <div class="web-lab-route"><button type="button">hidden play</button></div>
      <ol class="web-lab-text" hidden>
        <li data-edges="phone-gate gate-fn" data-color="blue"><strong>Page: new?</strong> Knock on <code>/api/data</code>.</li>
        <li data-pulse="fn" data-color="gold"><strong>Function</strong> Wakes up.</li>
      </ol>
    </figure>
    <a class="artifact-callout" href="/artifacts/demo/">
      <span class="artifact-callout__label">demo</span>
      <strong>Artifact title</strong>
      <span class="artifact-callout__meta">no API</span>
      <span class="artifact-callout__cta">hidden CTA →</span>
    </a>
  `;

export const ALL_ADAPTERS_EXPECTED = [
  'Mogu body',
  'Dog body',
  'Toggle body',
  'Level 2 / 4',
  '**Quiz:** Question?',
  'Analogy body',
  '```mermaid',
  '![Fixture image](https://gu-log.vercel.app/_astro/fixture.hash.png)',
  '[![Fixture video](https://example.com/poster.jpg)](https://example.com/video.mp4)',
  '**Before:** old',
  '> **Knows `coyote time`?** Tap to jump.',
  '**Read /api/data**\n\n1. **Page: new?** Knock on `/api/data`.\n2. **Function** Wakes up.',
  '[Artifact title](https://gu-log.vercel.app/artifacts/demo/)',
];
